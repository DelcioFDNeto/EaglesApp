import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { db } from '$server/db';
import { conquista } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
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
 * Guarda as conquistas de quem está usando o app. Quem diz que a pessoa conquistou é o aparelho dela:
 * só ela vê, e nada no sistema depende disso. A que já está guardada fica com o dia da primeira vez.
 */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { personId } = auth.actor;
	if (!can(auth.actor, 'person.view', { personId })) {
		return json({ erro: 'Sem permissão para guardar conquistas.' }, { status: 403 });
	}

	const lido = guardarSchema.safeParse(await request.json().catch(() => null));
	if (!lido.success) return json({ erro: 'Dados inválidos.' }, { status: 400 });

	const agora = Date.now();
	await banco
		.insert(conquista)
		.values(
			lido.data.conquistas.map(({ chave, em }) => ({
				personId,
				chave,
				// O relógio do aparelho pode estar adiantado.
				conquistadaEm: em === null ? null : new Date(Math.min(Date.parse(em), agora))
			}))
		)
		.onConflictDoNothing();
	return new Response(null, { status: 204 });
};
