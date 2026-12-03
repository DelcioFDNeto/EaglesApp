import { json, type RequestEvent } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { gerarLembretesAniversario } from '$server/notificacoes/motor';

/**
 * Dispara a geração de lembretes de aniversário para o dia atual.
 *
 * Ideal para ser chamado por um cron diário (ex.: 8h da manhã).
 * Exige `person.view` na equipe.
 */
export const POST = async ({ request, locals }: RequestEvent) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	if (!can(actor, 'person.view', { personId: actor.personId })) {
		return json({ erro: 'Sem permissão para ver pessoas da equipe.' }, { status: 403 });
	}

	const total = await gerarLembretesAniversario(banco);

	return json({
		ok: true,
		mensagem:
			total === 0
				? 'Nenhum aniversariante hoje.'
				: `${total} notificação(ões) de aniversário criada(s).`,
		total
	});
};
