import { json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { aiSuggestion, auditLog } from '$server/db/schema';
import { grupoAtivo, moverPessoa } from '$server/grupos/transferencia';
import { carregarAlvo } from '$server/pessoas/alvo';
import { autenticarAtor, flagAtiva, isUuid } from '$lib/server/auth/middleware';
import { sugestoesVisiveis } from '$server/ia/sugestoes';
import { can } from '$server/policy/policy';

const decidirSchema = z.object({
	decisao: z.enum(['aceitar', 'rejeitar']),
	/** Opcional: para `divisao_grupos`, permite aceitar parcialmente apenas estes `personId`s (RN-09 / F4). */
	personIdsAceitos: z.array(z.string().uuid()).optional()
});

/**
 * Decisão humana obrigatória sobre uma sugestão da IA (RN-09 / RN-27 / F4).
 * Nenhuma alteração administrativa acontece sem este passo explícito.
 */
export const POST = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	if (!(await flagAtiva(banco, actor.teamId, 'ia_assistente'))) {
		return json(
			{ erro: 'O assistente de IA está desligado nas configurações da equipe.' },
			{ status: 403 }
		);
	}

	const id = params.id;
	if (!isUuid(id)) {
		return json({ erro: 'Identificador inválido.' }, { status: 400 });
	}

	let corpo: unknown;
	try {
		corpo = await request.json();
	} catch {
		return json({ erro: 'Corpo da requisição inválido.' }, { status: 400 });
	}

	const resultado = decidirSchema.safeParse(corpo);
	if (!resultado.success) {
		return json(
			{ erro: 'Dados inválidos.', detalhes: resultado.error.flatten().fieldErrors },
			{ status: 400 }
		);
	}

	const [sugestao] = await banco
		.select()
		.from(aiSuggestion)
		.where(and(eq(aiSuggestion.id, id), sugestoesVisiveis(actor)))
		.limit(1);

	if (!sugestao) {
		return json({ erro: 'Sugestão não encontrada.' }, { status: 404 });
	}

	if (sugestao.status !== 'pendente') {
		return json({ erro: 'Esta sugestão já foi decidida.' }, { status: 400 });
	}

	if (sugestao.expiresAt && sugestao.expiresAt < new Date()) {
		await banco.update(aiSuggestion).set({ status: 'expirada' }).where(eq(aiSuggestion.id, id));
		return json({ erro: 'Esta sugestão expirou. Gere uma nova proposta.' }, { status: 400 });
	}

	const { decisao, personIdsAceitos } = resultado.data;

	// Quem vê a sugestão decide sobre ela, menos a divisão, que muda pessoas de grupo.
	if (sugestao.kind === 'divisao_grupos' && !can(actor, 'group.assign_member')) {
		return json(
			{
				erro: 'Apenas líderes com permissão de transferência podem decidir divisões de subgrupos.'
			},
			{ status: 403 }
		);
	}

	const agora = new Date();
	let appliedChanges: Record<string, unknown> | null = null;

	if (decisao === 'aceitar' && sugestao.kind === 'divisao_grupos') {
		const output = sugestao.output as {
			alocacoes?: Array<{ personId: string; grupoSugeridoId: string; mudou: boolean }>;
		};
		const alocacoes = output.alocacoes ?? [];
		const filtro = personIdsAceitos ? new Set(personIdsAceitos) : null;
		let aplicadas = 0;
		let ignoradas = 0;

		// A IA sugeriu; uma pessoa aceitou. Cada mudança passa pelo mesmo
		// caminho da tela, com histórico marcando a origem "ia".
		await banco.transaction(async (tx) => {
			for (const item of alocacoes) {
				if (!item.mudou) continue;
				if (filtro && !filtro.has(item.personId)) continue;

				const destino = await grupoAtivo(tx, actor.teamId, item.grupoSugeridoId);
				const alvo = await carregarAlvo(tx, actor.teamId, item.personId);
				// PG arquivado ou pessoa que saiu depois da sugestão: não aplica.
				if (!destino || !alvo) {
					ignoradas += 1;
					continue;
				}
				if (alvo.groupId === destino.id) continue;

				await moverPessoa(tx, {
					teamId: actor.teamId,
					personId: alvo.id,
					de: alvo.groupId,
					para: destino.id,
					motivo: 'Sugestão de divisão aceita',
					origem: 'ia',
					porPersonId: actor.personId
				});
				aplicadas += 1;
			}
		});
		appliedChanges = { transferenciasAplicadas: aplicadas, ignoradas };
	}

	const novoStatus = decisao === 'aceitar' ? 'aceita' : 'rejeitada';
	const [atualizada] = await banco
		.update(aiSuggestion)
		.set({
			status: novoStatus,
			decidedByPersonId: actor.personId,
			decidedAt: agora,
			appliedChanges
		})
		.where(eq(aiSuggestion.id, id))
		.returning();

	await banco.insert(auditLog).values({
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: decisao === 'aceitar' ? 'ai.suggestion_accepted' : 'ai.suggestion_rejected',
		entity: 'ai_suggestion',
		entityId: id,
		before: { status: 'pendente', kind: sugestao.kind },
		after: { status: novoStatus, appliedChanges }
	});

	return json({
		ok: true,
		sugestao: atualizada,
		mensagem: decisao === 'aceitar' ? 'Sugestão confirmada com sucesso.' : 'Sugestão descartada.'
	});
};
