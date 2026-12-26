import { json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { notificationPreference } from '$server/db/schema';
import { autenticarAtor, flagAtiva } from '$lib/server/auth/middleware';
import { can, type Actor } from '$server/policy/policy';
import { obterChavePublicaVapid } from '$server/notificacoes/push';
import { lerStatusPublicoWhatsapp } from '$server/whatsapp/config';

const preferenciasSchema = z.object({
	announcementsEnabled: z.boolean(),
	eventRemindersEnabled: z.boolean(),
	rsvpRemindersEnabled: z.boolean(),
	responsibilityRemindersEnabled: z.boolean(),
	quietStartHour: z.number().int().min(0).max(23),
	quietEndHour: z.number().int().min(0).max(23),
	pushEnabled: z.boolean().optional(),
	whatsappEnabled: z.boolean().optional()
});

/** Quem recebe avisos escolhe quais: vale também para o visitante, que só vê eventos. */
function podeCuidarDosAvisos(actor: Actor): boolean {
	const proprio = { personId: actor.personId };
	return can(actor, 'event.view', proprio) || can(actor, 'person.view', proprio);
}

/**
 * Consulta as preferências de notificação da pessoa autenticada (RF-09.4 / F6 / RN-29).
 */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	if (!podeCuidarDosAvisos(actor)) {
		return json({ erro: 'Sem permissão para consultar preferências.' }, { status: 403 });
	}

	const [[pref], notificacoesAtivasNoSistema, vapidPublicKey, statusWpp] = await Promise.all([
		banco
			.select()
			.from(notificationPreference)
			.where(eq(notificationPreference.personId, actor.personId))
			.limit(1),
		flagAtiva(banco, actor.teamId, 'notificacoes_ativas'),
		obterChavePublicaVapid(banco, actor.teamId),
		lerStatusPublicoWhatsapp(banco, actor.teamId)
	]);

	return json({
		notificacoesAtivasNoSistema,
		pushDisponivel: Boolean(vapidPublicKey),
		whatsappDisponivel: statusWpp.enviarLembretes,
		preferencias: {
			announcementsEnabled: pref?.announcementsEnabled ?? true,
			eventRemindersEnabled: pref?.eventRemindersEnabled ?? true,
			rsvpRemindersEnabled: pref?.rsvpRemindersEnabled ?? true,
			responsibilityRemindersEnabled: pref?.responsibilityRemindersEnabled ?? true,
			quietStartHour: pref?.quietStartHour ?? 22,
			quietEndHour: pref?.quietEndHour ?? 7,
			pushEnabled: pref?.pushEnabled ?? true,
			whatsappEnabled: pref?.whatsappEnabled ?? true
		}
	});
};

/**
 * Salva as preferências de notificação e janela de silêncio da própria pessoa (RF-09.4 / F6).
 */
export const PUT = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	if (!podeCuidarDosAvisos(actor)) {
		return json({ erro: 'Sem permissão para atualizar preferências.' }, { status: 403 });
	}

	let corpo: unknown;
	try {
		corpo = await request.json();
	} catch {
		return json({ erro: 'Corpo da requisição inválido.' }, { status: 400 });
	}

	const resultado = preferenciasSchema.safeParse(corpo);
	if (!resultado.success) {
		return json(
			{ erro: 'Dados inválidos.', detalhes: resultado.error.flatten().fieldErrors },
			{ status: 400 }
		);
	}

	const dados = resultado.data;
	const [existente] = await banco
		.select()
		.from(notificationPreference)
		.where(eq(notificationPreference.personId, actor.personId))
		.limit(1);

	const gravar = {
		announcementsEnabled: dados.announcementsEnabled,
		eventRemindersEnabled: dados.eventRemindersEnabled,
		rsvpRemindersEnabled: dados.rsvpRemindersEnabled,
		responsibilityRemindersEnabled: dados.responsibilityRemindersEnabled,
		quietStartHour: dados.quietStartHour,
		quietEndHour: dados.quietEndHour,
		pushEnabled: dados.pushEnabled ?? existente?.pushEnabled ?? true,
		whatsappEnabled: dados.whatsappEnabled ?? existente?.whatsappEnabled ?? true
	};

	if (existente) {
		await banco
			.update(notificationPreference)
			.set({ ...gravar, updatedAt: new Date() })
			.where(eq(notificationPreference.id, existente.id));
	} else {
		await banco.insert(notificationPreference).values({
			personId: actor.personId,
			...gravar
		});
	}

	return json({
		ok: true,
		preferencias: gravar,
		mensagem: 'Preferências de notificação salvas.'
	});
};
