import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { ehMaster } from '$server/lideranca/regras';
import { resolverConfigIaParaTeste, salvarConfigIaSchema } from '$server/ia/config';
import { situacaoLocal } from '$server/ia/local';

/**
 * O modelo do nosso servidor (exclusivo Master): a máquina, os modelos baixados e o download em
 * curso. Servidor desligado também é resposta: a tela mostra o motivo.
 */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	if (!can(actor, 'settings.manage') || !ehMaster(actor)) {
		return json(
			{ erro: 'Somente o administrador do sistema pode ver o servidor da IA.' },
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
	return json(await situacaoLocal(resolvido.config));
};
