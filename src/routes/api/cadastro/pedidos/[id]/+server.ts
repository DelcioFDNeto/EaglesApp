import { json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '$server/db';
import { cadastroPendente } from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { audit } from '$server/audit/log';

/**
 * Tira um pedido de acesso da lista (respondido, engano, desconhecido). Nome, e-mail e telefone
 * são apagados na hora; a auditoria guarda só quem tirou.
 */
export const DELETE = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	if (!can(actor, 'person.create') && groupsWhere(actor, 'person.create').length === 0) {
		return json({ erro: 'Sem permissão para responder pedidos de acesso.' }, { status: 403 });
	}
	if (!isUuid(params.id)) return json({ erro: 'Identificador inválido.' }, { status: 400 });

	const [apagado] = await banco
		.delete(cadastroPendente)
		.where(eq(cadastroPendente.id, params.id))
		.returning({ id: cadastroPendente.id });
	if (!apagado) return json({ erro: 'Este pedido já saiu da lista.' }, { status: 404 });

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'cadastro.pedido_removido',
		entity: 'cadastro_pendente',
		entityId: apagado.id
	});

	return json({ ok: true });
};
