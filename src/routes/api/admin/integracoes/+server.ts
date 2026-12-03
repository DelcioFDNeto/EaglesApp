import { json } from '@sveltejs/kit';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { db } from '$server/db';
import { group as groupTable } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { ehMaster } from '$server/lideranca/regras';
import { lerResumoConfigIaMaster } from '$server/ia/config';
import { lerResumoConfigWhatsappMaster } from '$server/whatsapp/config';
import { listarLogsWhatsapp } from '$server/whatsapp/servico';
import { lerResumoPushMaster } from '$server/notificacoes/push';

/**
 * Painel de integrações do sistema (IA multi-provedor, WhatsApp direto e Web Push).
 * Exclusivo do administrador do sistema (Master). Nunca devolve chaves em aberto.
 */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	if (!can(actor, 'settings.manage') || !ehMaster(actor)) {
		return json(
			{
				erro: 'Configurações de IA, WhatsApp e Web Push são exclusivas do administrador do sistema.'
			},
			{ status: 403 }
		);
	}

	const [ia, whatsapp, push, logsWhatsapp, grupos] = await Promise.all([
		lerResumoConfigIaMaster(banco, actor.teamId),
		lerResumoConfigWhatsappMaster(banco, actor.teamId),
		lerResumoPushMaster(banco, actor.teamId),
		listarLogsWhatsapp(banco, actor.teamId, 20),
		banco
			.select({ id: groupTable.id, name: groupTable.name })
			.from(groupTable)
			.where(and(eq(groupTable.teamId, actor.teamId), isNull(groupTable.archivedAt)))
			.orderBy(asc(groupTable.name))
	]);

	return json({
		ok: true,
		ia,
		whatsapp,
		push,
		logsWhatsapp,
		grupos
	});
};
