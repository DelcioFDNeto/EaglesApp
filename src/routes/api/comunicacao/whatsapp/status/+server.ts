import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { lerStatusPublicoWhatsapp } from '$server/whatsapp/config';

/**
 * Retorna apenas o estado público (não sensível) da conexão direta com WhatsApp
 * para que telas como Comunicação, Contas e Notificações saibam se podem oferecer
 * envio direto sem expor nenhuma URL, instância ou credencial.
 */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const podeConsultar =
		can(actor, 'event.view', { personId: actor.personId }) ||
		can(actor, 'person.view', { personId: actor.personId }) ||
		can(actor, 'announcement.create') ||
		can(actor, 'account.manage') ||
		groupsWhere(actor, 'announcement.create').length > 0;
	if (!podeConsultar) {
		return json({ erro: 'Sem permissão para consultar o status do WhatsApp.' }, { status: 403 });
	}

	const status = await lerStatusPublicoWhatsapp(banco, actor.teamId);
	return json({ ok: true, whatsapp: status });
};
