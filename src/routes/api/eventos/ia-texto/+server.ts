import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { db } from '$server/db';
import { aiInteractionLog } from '$server/db/schema';
import { autenticarAtor, flagAtiva } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { carregarConfigIa } from '$server/ia/config';
import { gerarTextoEventoLocal } from '$server/ia/motor';
import { NomesEscondidos, nomesConhecidos } from '$server/ia/pseudonimos';
import { gerarTextoEventoComLlm } from '$server/ia/redacao';
import { MAX_LOCAL_URL, validarUrlLocal } from '$shared/local-evento';

const gerarTextoEventoSchema = z.object({
	tipo: z.enum(['convite', 'descricao']),
	titulo: z.string().trim().min(1).max(200),
	tipoEvento: z.string().trim().max(100).nullable().optional(),
	ehPg: z.boolean().optional().default(false),
	inicio: z.string().trim().max(64).nullable().optional(),
	local: z.string().trim().max(200).nullable().optional(),
	localUrl: z.string().trim().max(MAX_LOCAL_URL).nullable().optional(),
	descricao: z.string().trim().max(2000).nullable().optional(),
	textoBase: z.string().trim().max(2000).nullable().optional(),
	textoAnterior: z.string().trim().max(2000).nullable().optional(),
	anteriores: z.array(z.string().trim().max(2000)).max(8).optional(),
	tom: z.enum(['acolhedor', 'animado', 'direto']).default('acolhedor'),
	variacao: z.coerce.number().int().min(0).max(999).default(0)
});

/**
 * Gera versões inéditas de texto para convite ou descrição de evento usando a
 * IA configurada na equipe (com fallback automático para variações locais).
 *
 * Exige `event.manage` (global ou de subgrupo) e a flag `ia_assistente` ligada.
 */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const podeGerenciar = can(actor, 'event.manage') || groupsWhere(actor, 'event.manage').length > 0;
	if (!podeGerenciar) {
		return json(
			{ erro: 'Apenas líderes e conselheiros autorizados podem gerar textos de eventos.' },
			{ status: 403 }
		);
	}

	if (!(await flagAtiva(banco, actor.teamId, 'ia_assistente'))) {
		return json(
			{ erro: 'O assistente de IA está desligado em Administração → Funcionalidades.' },
			{ status: 403 }
		);
	}

	let corpo: unknown;
	try {
		corpo = await request.json();
	} catch {
		return json({ erro: 'Corpo da requisição inválido.' }, { status: 400 });
	}

	const parsed = gerarTextoEventoSchema.safeParse(corpo);
	if (!parsed.success) {
		return json(
			{ erro: 'Dados inválidos para gerar texto.', detalhes: parsed.error.flatten().fieldErrors },
			{ status: 400 }
		);
	}

	const d = parsed.data;
	const entrada = {
		...d,
		localUrl: validarUrlLocal(d.localUrl)
	};

	const configIa = await carregarConfigIa(banco, actor.teamId);
	let texto = gerarTextoEventoLocal(entrada);
	let provedor: string = 'deterministico';
	let tokens = Math.ceil((d.titulo.length + (d.textoBase?.length ?? 0) + texto.length) / 4);
	let aviso: string | null = null;

	if (configIa.ativo) {
		const llm = await gerarTextoEventoComLlm(entrada, {
			config: configIa,
			nomes: new NomesEscondidos(await nomesConhecidos(banco, actor.teamId))
		});
		if (llm.ok) {
			texto = llm.texto;
			provedor = configIa.IA_PROVEDOR;
			tokens = llm.tokens || tokens;
		} else {
			aviso =
				'A IA externa não respondeu agora; geramos uma nova variação pelo motor local do app.';
		}
	}

	await banco.insert(aiInteractionLog).values({
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		kind: d.tipo === 'convite' ? 'convite_evento' : 'descricao_evento',
		permissionUsed: 'event.manage',
		provider: provedor,
		promptSummary: `${d.tipo === 'convite' ? 'Convite' : 'Descrição'} de evento (${d.tom}): ${d.titulo.slice(0, 90)}`,
		tokensEstimated: tokens
	});

	return json({ ok: true, texto, provedor, aviso });
};
