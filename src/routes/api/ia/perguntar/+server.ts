import { json } from '@sveltejs/kit';
import { and, count, eq, gte } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { aiInteractionLog } from '$server/db/schema';
import { autenticarAtor, flagAtiva } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { dataLocal } from '$server/eventos/recorrencia';
import {
	AJUDA,
	Pseudonimos,
	TOPICOS,
	classificarPergunta,
	coletarContexto,
	responderDeterministico
} from '$server/ia/perguntas';
import { perguntarAoLlm } from '$server/ia/provedor';
import { carregarConfigIa } from '$server/ia/config';
import type { ProvedorIa } from '$shared/integracoes';

/**
 * Pergunta em linguagem natural ao assistente (ESCOPO §20, Onda 4).
 *
 * Exige a flag `ia_assistente` (RN-29) e `ai.use_basic` (RN-26). O que o
 * assistente pode usar é recolhido com o RBAC de quem pergunta: cada tópico
 * sem permissão vira "sem permissão" e nenhum dado dele é lido.
 *
 * Com `IA_PROVEDOR=anthropic`, a pergunta e esse contexto (pseudonimizado)
 * vão ao Claude; qualquer falha cai no motor determinístico. Sem provedor,
 * só o determinístico — nada sai do servidor.
 *
 * Limite: 30 perguntas por pessoa por dia (custo e abuso).
 */

const LIMITE_DIARIO = 30;

const schema = z
	.object({
		pergunta: z.string().trim().min(3, 'Escreva a pergunta.').max(500, 'Pergunta longa demais.')
	})
	.strict();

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

	const parsed = schema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		return json({ erro: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }, { status: 400 });
	}
	const { pergunta } = parsed.data;

	const inicioDoDia = new Date(`${dataLocal(new Date())}T00:00:00-03:00`);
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
	if (Number(uso?.total ?? 0) >= LIMITE_DIARIO) {
		return json(
			{ erro: `Limite de ${LIMITE_DIARIO} perguntas por dia atingido. Volte amanhã.` },
			{ status: 429 }
		);
	}

	const config = await carregarConfigIa(banco, actor.teamId);
	const classificados = classificarPergunta(pergunta);

	// Sem tópico reconhecido: o determinístico explica o que sabe; o LLM recebe
	// todos os tópicos (cada um já filtrado pela permissão) para responder livre.
	if (classificados.length === 0 && !config.ativo) {
		await registrar(banco, actor, 'deterministico', [], 0);
		return json({
			ok: true,
			resposta: AJUDA,
			topicos: [],
			semPermissao: [],
			provedor: 'deterministico'
		});
	}
	const topicos = config.ativo
		? classificados.length > 0
			? classificados
			: [...TOPICOS]
		: classificados;

	const pseudonimos = new Pseudonimos();
	const contexto = await coletarContexto(banco, actor, topicos, pseudonimos);
	const semPermissao = topicos.filter((t) => contexto.topicos[t] === 'sem_permissao');

	let provedor: ProvedorIa = 'deterministico';
	let modeloUsado: string | null = null;
	let aviso: string | null = null;
	let tokens = 0;
	let texto: string;

	if (config.ativo) {
		const r = await perguntarAoLlm(pergunta, contexto, { config });
		if (r.ok) {
			provedor = config.IA_PROVEDOR;
			modeloUsado = r.modelo;
			texto = r.texto;
			tokens = r.tokens;
		} else {
			aviso =
				r.motivo === 'recusa'
					? 'O assistente externo não respondeu a esta pergunta; segue a resposta direta dos dados.'
					: 'O assistente externo está indisponível agora; segue a resposta direta dos dados.';
			texto = responderDeterministico({
				...contexto,
				topicos: Object.fromEntries(
					Object.entries(contexto.topicos).filter(([k]) => classificados.includes(k as never))
				)
			});
		}
	} else {
		texto = responderDeterministico(contexto);
	}

	await registrar(banco, actor, provedor, topicos, tokens);

	return json({
		ok: true,
		resposta: pseudonimos.revelar(texto),
		topicos,
		semPermissao,
		provedor,
		modelo: modeloUsado,
		aviso
	});
};

/** Log de uso da IA: quais tópicos, nunca o texto da pergunta (pode ter dado pessoal). */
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
