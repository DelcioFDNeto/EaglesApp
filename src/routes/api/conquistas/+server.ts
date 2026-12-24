import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { guardarMarcas } from '$server/emblemas/da-pessoa';
import { can } from '$server/policy/policy';
import { CHAVES_CONQUISTA } from '$shared/conquistas';

const guardarSchema = z.object({
	conquistas: z
		.array(
			z.object({
				chave: z.enum(CHAVES_CONQUISTA),
				em: z.string().datetime().nullable()
			})
		)
		.min(1)
		.max(CHAVES_CONQUISTA.length)
});

/**
 * O que o app de antes dos emblemas manda: as conquistas da pessoa, ditas pelo aparelho dela. Viram
 * emblema na próxima conferência. O app novo usa `/api/emblemas/conferir`.
 */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'person.view', { personId: actor.personId })) {
		return json({ erro: 'Sem permissão para guardar conquistas.' }, { status: 403 });
	}

	const lido = guardarSchema.safeParse(await request.json().catch(() => null));
	if (!lido.success) return json({ erro: 'Dados inválidos.' }, { status: 400 });

	await guardarMarcas(banco, actor, lido.data.conquistas);
	return new Response(null, { status: 204 });
};
