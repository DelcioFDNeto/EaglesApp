import { json } from '@sveltejs/kit';
import { and, count, eq, gte } from 'drizzle-orm';
import { db } from '$server/db';
import { aiInteractionLog } from '$server/db/schema';
import { autenticarAtor, flagAtiva } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { dataLocal } from '$server/eventos/recorrencia';
import {
	AJUDA,
	coletarContexto,
	hojeEmBrasilia,
	responderDeterministico,
	type Contexto
} from '$server/ia/perguntas';
import { Pseudonimos, nomesConhecidos } from '$server/ia/pseudonimos';
import {
	assuntosDaConversa,
	codigosEnviados,
	esquemaConversa,
	instrucoesDoChat,
	montarTextoDaConversa,
	ordenarPorConversa
} from '$server/ia/conversa';
import { responderDireto } from '$server/ia/direto';
import { gerarRespostaLlm } from '$server/ia/provedor';
import { carregarConfigIa } from '$server/ia/config';
import { itensNavegacao } from '$lib/navegacao';
import { LIMITE_DIARIO_MENSAGENS, type RespostaConversa } from '$shared/conversa-ia';
import type { ProvedorIa } from '$shared/integracoes';

/**
 * Chat do Assistente (desenhos: docs/superpowers/specs/2026-12-07-chat-ia-design.md e
 * 2026-12-23-ia-local-design.md).
 *
 * Exige a flag `ia_assistente` (RN-29) e `ai.use_basic` (RN-26). A pergunta sobre a equipe é
 * respondida pelo banco, na hora e com o número exato; ao provedor vai só a pergunta aberta.
 * Ela leva só o que a pessoa vê nas telas, e só dos assuntos que ela citou: sem assunto, nenhum
 * dado da equipe sai. Todo texto troca nomes por códigos (ADR 0003), e só os códigos que o
 * servidor enviou voltam como nome. Sem provedor, ou com falha, responde o motor determinístico.
 *
 * Nada da conversa é gravado: o registro de uso guarda só os assuntos.
 */

const SEM_PROVEDOR =
	'Perguntas sobre a Bíblia e outros assuntos precisam de um provedor de IA, que o Master configura no Assistente.';

export const POST = async ({ request, locals }) => {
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
	const { conversa, mensagens } = parsed.data;

	const agora = new Date();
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
	const usadas = Number(uso?.total ?? 0);
	if (usadas >= LIMITE_DIARIO_MENSAGENS) {
		return json(
			{ erro: `Limite de ${LIMITE_DIARIO_MENSAGENS} mensagens por dia atingido. Volte amanhã.` },
			{ status: 429 }
		);
	}

	const restantes = LIMITE_DIARIO_MENSAGENS - usadas - 1;

	// A equipe inteira, numa ordem que só esta conversa usa: o mesmo código é a
	// mesma pessoa a conversa toda, e nome digitado em qualquer mensagem vira código.
	const equipe = ordenarPorConversa(await nomesConhecidos(banco, actor.teamId), conversa);
	const p = new Pseudonimos();
	p.conhecer(equipe);

	const direta = await responderDireto(
		banco,
		actor,
		mensagens.filter((m) => m.papel === 'pessoa').map((m) => m.texto),
		{ agora, p, equipe }
	);
	if (direta) {
		await registrar(banco, actor, 'deterministico', direta.topicos, 0);
		const corpo: RespostaConversa = {
			ok: true,
			resposta: direta.texto,
			topicos: direta.topicos,
			semPermissao: direta.semPermissao,
			provedor: 'deterministico',
			modelo: null,
			aviso: null,
			restantes,
			atalhos: direta.atalhos
		};
		return json(corpo);
	}

	const config = await carregarConfigIa(banco, actor.teamId);
	const topicos = assuntosDaConversa(mensagens);
	const contexto: Contexto | null =
		topicos.length > 0 ? await coletarContexto(banco, actor, topicos, p) : null;
	const semPermissao = topicos.filter((t) => contexto?.topicos[t] === 'sem_permissao');

	let provedor: ProvedorIa = 'deterministico';
	let modelo: string | null = null;
	let aviso: string | null = null;
	let tokens = 0;
	let resposta: string | null = null;

	if (config.ativo) {
		const user = montarTextoDaConversa({
			anteriores: mensagens.slice(0, -1),
			mensagem: mensagens[mensagens.length - 1]!.texto.trim(),
			contexto,
			limpar: (t) => p.limparTexto(t)
		});
		const permissoes = [...new Set(actor.assignments.flatMap((a) => [...a.permissions]))];
		const telas = itensNavegacao(permissoes).map((i) => ({
			rotulo: i.rotulo,
			descricao: i.descricao
		}));
		const r = await gerarRespostaLlm({
			system: instrucoesDoChat({ hoje: hojeEmBrasilia(), telas }),
			user,
			config,
			maxTokens: 2500
		});
		if (r.ok) {
			provedor = config.IA_PROVEDOR;
			modelo = r.modelo;
			tokens = r.tokens;
			resposta = p.revelar(r.texto, codigosEnviados(user));
		} else {
			const base =
				r.motivo === 'recusa'
					? 'O assistente externo não respondeu a esta mensagem'
					: 'O assistente externo está indisponível agora';
			aviso = contexto ? `${base}; segue a resposta direta dos dados.` : `${base}.`;
		}
	}

	if (resposta === null) {
		resposta = contexto
			? p.revelar(responderDeterministico(contexto))
			: `${AJUDA}\n\n${SEM_PROVEDOR}`;
	}

	await registrar(banco, actor, provedor, topicos, tokens);

	const corpo: RespostaConversa = {
		ok: true,
		resposta,
		topicos,
		semPermissao,
		provedor,
		modelo,
		aviso,
		restantes
	};
	return json(corpo);
};

/** Log de uso da IA: quais tópicos, nunca o texto da conversa (pode ter dado pessoal). */
async function registrar(
	banco: ReturnType<typeof db>,
	actor: { teamId: string; personId: string },
	provedor: string,
	topicos: readonly string[],
	tokens: number
) {
	await banco.insert(aiInteractionLog).values({
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		kind: 'pergunta',
		permissionUsed: 'ai.use_basic',
		provider: provedor,
		promptSummary:
			topicos.length > 0 ? `Pergunta sobre: ${topicos.join(', ')}` : 'Pergunta fora dos tópicos',
		tokensEstimated: tokens
	});
}
