import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { ehMaster } from '$server/lideranca/regras';
import { audit } from '$server/audit/log';
import { lerResumoConfigIaMaster, salvarConfigIa, salvarConfigIaSchema } from '$server/ia/config';

/**
 * Salva a configuração de provedor de IA (exclusivo Master).
 * A chave é cifrada em AES-256-GCM e nunca vai para a auditoria nem resposta.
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
			{ erro: 'Somente o administrador do sistema pode configurar provedores de IA.' },
			{ status: 403 }
		);
	}

	const parsed = salvarConfigIaSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		return json(
			{
				erro: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
				detalhes: parsed.error.flatten().fieldErrors
			},
			{ status: 400 }
		);
	}

	const antes = await lerResumoConfigIaMaster(banco, actor.teamId);
	const resultado = await salvarConfigIa(banco, {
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
		action: 'integracao.ia_alterada',
		entity: 'setting',
		before: {
			provedor: antes.provedor,
			modelo: antes.modelo,
			temChave: antes.temChave
		},
		after: {
			provedor: resultado.resumo.provedor,
			modelo: resultado.resumo.modelo,
			temChave: resultado.resumo.temChave,
			timeoutMs: resultado.resumo.timeoutMs
		},
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	return json({
		ok: true,
		ia: resultado.resumo,
		mensagem:
			resultado.resumo.provedor === 'deterministico'
				? 'Assistente definido para o motor local (sem IA externa).'
				: 'Configuração de IA salva com segurança.'
	});
};
