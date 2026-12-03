import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { ehMaster } from '$server/lideranca/regras';
import { audit } from '$server/audit/log';
import {
	gerarChavesVapid,
	salvarConfigVapid,
	salvarConfigVapidSchema
} from '$server/notificacoes/push';

const pushAdminSchema = z.discriminatedUnion('acao', [
	z.object({
		acao: z.literal('gerar'),
		subject: z
			.string()
			.trim()
			.max(200)
			.refine(
				(s) => !s || s.startsWith('mailto:') || s.startsWith('https://'),
				'Use mailto:contato@dominio ou https://dominio.'
			)
			.optional()
	}),
	salvarConfigVapidSchema.extend({
		acao: z.literal('salvar')
	})
]);

/**
 * Gera ou atualiza chaves VAPID de Web Push para a equipe (exclusivo Master).
 */
export const POST = async ({ request, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	if (!can(actor, 'settings.manage') || !ehMaster(actor)) {
		return json(
			{ erro: 'Somente o administrador do sistema pode gerenciar chaves Web Push (VAPID).' },
			{ status: 403 }
		);
	}

	const parsed = pushAdminSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		return json({ erro: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }, { status: 400 });
	}

	const dados = parsed.data;
	if (dados.acao === 'gerar') {
		const resumo = await gerarChavesVapid(banco, {
			teamId: actor.teamId,
			actorPersonId: actor.personId,
			subject: dados.subject
		});
		await audit(banco, {
			teamId: actor.teamId,
			actorPersonId: actor.personId,
			action: 'integracao.push_alterada',
			entity: 'setting',
			after: { acao: 'gerar_vapid', subject: resumo.subject },
			ip: getClientAddress(),
			userAgent: request.headers.get('user-agent')
		});
		return json({
			ok: true,
			push: resumo,
			mensagem: 'Chaves Web Push (VAPID) geradas e salvas com segurança.'
		});
	}

	const salvo = await salvarConfigVapid(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		subject: dados.subject,
		publicKey: dados.publicKey,
		privateKey: dados.privateKey
	});
	if (!salvo.ok) {
		return json({ erro: salvo.erro }, { status: 400 });
	}

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'integracao.push_alterada',
		entity: 'setting',
		after: { acao: 'atualizar_vapid', subject: salvo.resumo.subject },
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	return json({
		ok: true,
		push: salvo.resumo,
		mensagem: 'Configuração de Web Push salva.'
	});
};
