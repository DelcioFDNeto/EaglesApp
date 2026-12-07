import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { escopoDoHall } from '$server/hall/acesso';
import { lerAnoDaRota } from '$server/hall/respostas';
import { eventosParaTrofeu } from '$server/hall/trofeus';

/** Eventos do ano (`?ano=AAAA`) que o cadastro de troféu oferece. */
export const GET = async ({ request, url, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: 'Só líderes e conselheiros cadastram troféus.' }, { status: 403 });
	}

	const ano = lerAnoDaRota(url.searchParams.get('ano') ?? undefined);
	if (ano === null) return json({ erro: 'Ano inválido.' }, { status: 400 });

	return json({ eventos: await eventosParaTrofeu(banco, actor, ano) });
};
