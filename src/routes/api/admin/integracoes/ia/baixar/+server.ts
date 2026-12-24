import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { ehMaster } from '$server/lideranca/regras';
import { audit } from '$server/audit/log';
import { resolverConfigIaParaTeste, salvarConfigIaSchema } from '$server/ia/config';
import { baixarModelo, pararBaixa } from '$server/ia/local';

/**
 * Baixa um modelo para o nosso servidor (exclusivo Master). Responde na hora: o download segue no
 * servidor, e o andamento vem da rota `local`.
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
			{ erro: 'Somente o administrador do sistema pode baixar modelos de IA.' },
			{ status: 403 }
		);
	}

	const parsed = salvarConfigIaSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success || parsed.data.provedor !== 'ollama') {
		return json({ erro: 'Dados inválidos.' }, { status: 400 });
	}

	const resolvido = await resolverConfigIaParaTeste(banco, actor.teamId, parsed.data);
	if (!resolvido.ok) {
		return json({ erro: resolvido.erro }, { status: 400 });
	}

	const baixa = baixarModelo(resolvido.config);
	if (!baixa.ok) {
		return json({ ok: false, erro: baixa.erro }, { status: baixa.ocupado ? 409 : 400 });
	}

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'integracao.modelo_baixado',
		entity: 'setting',
		after: { modelo: resolvido.config.IA_MODELO },
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});
	return json({ ok: true });
};

/** Para o download. O que já veio fica guardado, e baixar de novo segue de onde parou. */
export const DELETE = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	if (!can(actor, 'settings.manage') || !ehMaster(actor)) {
		return json(
			{ erro: 'Somente o administrador do sistema pode parar o download.' },
			{ status: 403 }
		);
	}

	pararBaixa();
	return json({ ok: true });
};
