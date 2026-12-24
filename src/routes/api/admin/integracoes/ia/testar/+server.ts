import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { ehMaster } from '$server/lideranca/regras';
import { resolverConfigIaParaTeste, salvarConfigIaSchema } from '$server/ia/config';
import { medirModeloLocal } from '$server/ia/local';
import { testarConexaoIa } from '$server/ia/provedor';

/**
 * Testa conectividade e credenciais do provedor de IA (exclusivo Master).
 * Aceita dados não salvos do formulário e reaproveita a chave salva quando omitida.
 * O modelo do nosso servidor responde a uma pergunta de verdade: o tempo depende da máquina.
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
			{ erro: 'Somente o administrador do sistema pode testar provedores de IA.' },
			{ status: 403 }
		);
	}

	const parsed = salvarConfigIaSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		return json({ erro: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }, { status: 400 });
	}

	const resolvido = await resolverConfigIaParaTeste(banco, actor.teamId, parsed.data);
	if (!resolvido.ok) {
		return json({ ok: false, erro: resolvido.erro }, { status: 400 });
	}

	const teste =
		resolvido.config.IA_PROVEDOR === 'ollama'
			? await medirModeloLocal(resolvido.config)
			: await testarConexaoIa(resolvido.config);
	return json(teste, { status: teste.ok ? 200 : 502 });
};
