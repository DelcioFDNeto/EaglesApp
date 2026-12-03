import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { ehMaster } from '$server/lideranca/regras';
import { audit } from '$server/audit/log';
import {
	lerResumoConfigWhatsappMaster,
	salvarConfigWhatsapp,
	salvarConfigWhatsappSchema
} from '$server/whatsapp/config';

/**
 * Salva a configuração da conexão direta com WhatsApp (exclusivo Master).
 */
export const PUT = async ({ request, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	if (!can(actor, 'settings.manage') || !ehMaster(actor)) {
		return json(
			{ erro: 'Somente o administrador do sistema pode configurar a conexão com o WhatsApp.' },
			{ status: 403 }
		);
	}

	const parsed = salvarConfigWhatsappSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		return json(
			{
				erro: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
				detalhes: parsed.error.flatten().fieldErrors
			},
			{ status: 400 }
		);
	}

	const antes = await lerResumoConfigWhatsappMaster(banco, actor.teamId);
	const resultado = await salvarConfigWhatsapp(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		entrada: parsed.data
	});

	if (!resultado.ok) {
		return json({ erro: resultado.erro }, { status: 400 });
	}

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'integracao.whatsapp_alterada',
		entity: 'setting',
		before: {
			provedor: antes.provedor,
			ativo: antes.ativo,
			enviarLembretes: antes.enviarLembretes,
			enviarAvisos: antes.enviarAvisos,
			enviarConvitesESenha: antes.enviarConvitesESenha,
			enviarModelos: antes.enviarModelos
		},
		after: {
			provedor: resultado.resumo.provedor,
			ativo: resultado.resumo.ativo,
			enviarLembretes: resultado.resumo.enviarLembretes,
			enviarAvisos: resultado.resumo.enviarAvisos,
			enviarConvitesESenha: resultado.resumo.enviarConvitesESenha,
			enviarModelos: resultado.resumo.enviarModelos,
			gruposMapeados: Object.keys(resultado.resumo.gruposPorSubgrupo).length
		},
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	return json({
		ok: true,
		whatsapp: resultado.resumo,
		mensagem:
			resultado.resumo.provedor === 'desativado'
				? 'Conexão direta com WhatsApp desativada.'
				: 'Configuração do WhatsApp salva com segurança.'
	});
};
