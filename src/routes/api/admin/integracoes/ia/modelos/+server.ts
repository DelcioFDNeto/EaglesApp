import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { ehMaster } from '$server/lideranca/regras';
import { resolverConfigIaParaTeste, salvarConfigIaSchema } from '$server/ia/config';
import { listarModelosIa } from '$server/ia/provedor';

/**
 * Consulta em tempo real os modelos disponíveis na conta/servidor de IA
 * informado pelo Master (Gemini, Groq, OpenAI, OpenRouter, Anthropic, Ollama).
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
			{ erro: 'Somente o administrador do sistema pode listar modelos de IA.' },
			{ status: 403 }
		);
	}

	const parsed = salvarConfigIaSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		return json({ erro: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }, { status: 400 });
	}

	const resolvido = await resolverConfigIaParaTeste(banco, actor.teamId, parsed.data);
	if (!resolvido.ok) {
		return json({ ok: false, modelos: [], erro: resolvido.erro }, { status: 400 });
	}

	const lista = await listarModelosIa(resolvido.config);
	return json(lista, { status: lista.ok ? 200 : 502 });
};
