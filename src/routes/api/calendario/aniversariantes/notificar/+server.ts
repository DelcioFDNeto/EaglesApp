import { json, type RequestEvent } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor, flagAtiva } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { gerarLembretesAniversario } from '$server/notificacoes/motor';

/**
 * Dispara manualmente a geração idempotente de lembretes de aniversário do dia
 * atual (hora de São Paulo) para a equipe do ator autenticado.
 *
 * Também é executado automaticamente pelo agendador interno da API (`manutencao.ts`)
 * a partir das 8h em `America/Sao_Paulo`.
 *
 * Restrito a líderes e conselheiros (`announcement.send` ou `event.manage`).
 */
export const POST = async ({ request, locals }: RequestEvent) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const podeGerar =
		can(actor, 'announcement.send') ||
		can(actor, 'event.manage') ||
		groupsWhere(actor, 'announcement.send').length > 0 ||
		groupsWhere(actor, 'event.manage').length > 0;

	if (!podeGerar) {
		return json(
			{ erro: 'Apenas líderes e conselheiros podem disparar notificações de aniversário.' },
			{ status: 403 }
		);
	}

	const ativa = await flagAtiva(banco, actor.teamId, 'notificacoes_ativas');
	if (!ativa) {
		return json(
			{
				erro: 'As notificações automáticas estão desligadas. Ative em Administração para disparar avisos.'
			},
			{ status: 400 }
		);
	}

	const total = await gerarLembretesAniversario(banco, new Date(), {
		teamId: actor.teamId
	});

	return json({
		ok: true,
		mensagem:
			total === 0
				? 'Nenhum aniversariante pendente de notificação hoje.'
				: `${total} notificação(ões) de aniversário criada(s).`,
		total
	});
};
