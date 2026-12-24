import { json } from '@sveltejs/kit';
import { and, count, eq, gte } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { aiInteractionLog } from '$server/db/schema';
import { autenticarAtor, flagAtiva } from '$lib/server/auth/middleware';
import { can, groupsWhere, type Actor } from '$server/policy/policy';
import { dataLocal } from '$server/eventos/recorrencia';
import { emEventos } from '$server/http/eventos';
import { esquemaConversa } from '$server/ia/conversa';
import { responderComCuidado } from '$server/ia/cuidado';
import {
	responderConversa,
	respostaPronta,
	type Escuta,
	type PaginaAberta,
	type Respondida,
	type SemResposta
} from '$server/ia/responder';
import { LIMITE_DIARIO_MENSAGENS, type RespostaConversa } from '$shared/conversa-ia';

/**
 * Chat do Assistente (desenhos: docs/superpowers/specs/2026-12-07-chat-ia-design.md e
 * 2026-12-23-ia-local-design.md). Quem responde a quê está em `$server/ia/responder`.
 *
 * Exige a flag `ia_assistente` (RN-29) e `ai.use_basic` (RN-26). Nada da conversa é gravado: o
 * registro de uso guarda só os assuntos.
 *
 * Com `Accept: text/event-stream`, a resposta do modelo sai enquanto ele escreve, e quem fecha a
 * tela para o modelo também. Com `?encontro=`, a pergunta foi feita na página dele: "quem vai?".
 * Com `?acoes=1`, um pedido ("confirma que eu vou") volta preenchido em `acao`. Esta rota não
 * grava nada dele: quem grava é a pessoa, no cartão, pelas rotas das telas.
 */
export const POST = async ({ request, locals, url }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	if (!(await flagAtiva(banco, actor.teamId, 'ia_assistente'))) {
		return json(
			{ erro: 'O assistente de IA está desligado nas configurações da equipe.' },
			{ status: 403 }
		);
	}
	const podeUsar =
		can(actor, 'ai.use_basic', { personId: actor.personId }) ||
		groupsWhere(actor, 'ai.use_basic').length > 0;
	if (!podeUsar) {
		return json({ erro: 'Você não tem permissão para usar o assistente.' }, { status: 403 });
	}

	const parsed = esquemaConversa.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		return json({ erro: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }, { status: 400 });
	}
	const entrada = parsed.data;

	const agora = new Date();
	const usadas = await usadasHoje(banco, actor, agora);
	// Pedido de socorro tem resposta mesmo depois do limite do dia.
	const cuidado = responderComCuidado(entrada.mensagens.at(-1)!.texto);
	if (!cuidado && usadas >= LIMITE_DIARIO_MENSAGENS) {
		return json(
			{ erro: `Limite de ${LIMITE_DIARIO_MENSAGENS} mensagens por dia atingido. Volte amanhã.` },
			{ status: 429 }
		);
	}

	const responder = async (escuta: Escuta = {}): Promise<RespostaConversa | SemResposta> => {
		const r = cuidado
			? respostaPronta(cuidado.texto, cuidado.atalhos)
			: await responderConversa(banco, actor, entrada, {
					agora,
					aberta: paginaAberta(url),
					acoes: url.searchParams.get('acoes') === '1',
					...escuta
				});
		if ('erro' in r) {
			// A falha não gasta o limite do dia. Parar no meio gasta: o modelo já trabalhou.
			if (r.motivo === 'cancelada') await registrar(banco, actor, respostaPronta('', []));
			return r;
		}
		await registrar(banco, actor, r);
		const { tokens: _, pedido: __, ...resposta } = r;
		const restantes = Math.max(0, LIMITE_DIARIO_MENSAGENS - usadas - 1);
		return { ok: true, ...resposta, restantes };
	};

	// O app antigo não pede eventos e recebe a resposta de uma vez.
	if (!request.headers.get('accept')?.includes('text/event-stream')) {
		const r = await responder();
		return 'erro' in r ? json({ erro: r.erro }, { status: 503 }) : json(r);
	}
	return emEventos(async (enviar, sinal) => {
		const r = await responder({
			aoEsperar: (naFrente) => enviar({ tipo: 'espera', naFrente }),
			aoReceber: (texto) => enviar({ tipo: 'pedaco', texto }),
			sinal
		});
		enviar('erro' in r ? { tipo: 'erro', erro: r.erro } : { tipo: 'fim', resposta: r });
	});
};

const esquemaPagina = z.object({
	encontro: z.string().uuid(),
	/** Quantas das últimas mensagens da pessoa foram feitas nela, com a nova. */
	nela: z.coerce.number().int().min(1).catch(1)
});

/** Vai no endereço porque é só contexto: o que vier estranho é ignorado, não recusado. */
function paginaAberta(url: URL): PaginaAberta | null {
	const lida = esquemaPagina.safeParse(Object.fromEntries(url.searchParams));
	return lida.success ? { encontroId: lida.data.encontro, perguntas: lida.data.nela } : null;
}

type Banco = ReturnType<typeof db>;

async function usadasHoje(banco: Banco, actor: Actor, agora: Date): Promise<number> {
	const inicioDoDia = new Date(`${dataLocal(agora)}T00:00:00-03:00`);
	const [uso] = await banco
		.select({ total: count() })
		.from(aiInteractionLog)
		.where(
			and(
				eq(aiInteractionLog.actorPersonId, actor.personId),
				eq(aiInteractionLog.kind, 'pergunta'),
				gte(aiInteractionLog.createdAt, inicioDoDia)
			)
		);
	return Number(uso?.total ?? 0);
}

/** Log de uso da IA: que assuntos ou pedido, nunca o texto da conversa (pode ter dado pessoal). */
async function registrar(
	banco: Banco,
	actor: Actor,
	{ provedor, topicos, tokens, pedido }: Respondida
) {
	await banco.insert(aiInteractionLog).values({
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		kind: 'pergunta',
		permissionUsed: 'ai.use_basic',
		provider: provedor,
		promptSummary: pedido
			? `Pedido: ${pedido}`
			: topicos.length > 0
				? `Pergunta sobre: ${topicos.join(', ')}`
				: 'Pergunta fora dos tópicos',
		tokensEstimated: tokens
	});
}
