import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { emblemasQueFaltam, ganhosDaPessoa } from '$server/emblemas/da-pessoa';
import { carregarAlvo } from '$server/pessoas/alvo';
import { can } from '$server/policy/policy';
import type { EmblemasDaPessoa } from '$shared/emblemas';

/** Os emblemas de alguém, para quem abre a ficha, e os que ele pode entregar a ela. */
export const GET = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	const alvo = isUuid(params.id) ? await carregarAlvo(banco, actor.teamId, params.id) : null;
	if (!alvo) return json({ erro: 'Pessoa não encontrada.' }, { status: 404 });
	const contexto = { groupId: alvo.groupId, personId: alvo.id };
	if (!can(actor, 'person.view', contexto)) {
		return json({ erro: 'Sem permissão para ver esta pessoa.' }, { status: 403 });
	}

	const ganhos = await ganhosDaPessoa(banco, alvo.id);
	const podeEntregar = can(actor, 'emblem.manage', contexto);
	const faltam = podeEntregar ? await emblemasQueFaltam(banco, actor.teamId, ganhos) : [];
	const resposta: EmblemasDaPessoa = {
		ganhos,
		podeEntregar,
		paraEntregar: faltam.map(({ regra: _, ...e }) => e)
	};
	return json(resposta);
};
