import { json } from '@sveltejs/kit';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { db } from '$server/db';
import { session, userAccount } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { descreverAparelho } from '$server/auth/aparelho';

/**
 * Lista sessões ativas da conta autenticada.
 */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor, payload } = auth;
	// Os aparelhos são da conta, e o visitante, que só vê eventos, também tem uma.
	const proprio = { personId: actor.personId };
	if (!can(actor, 'event.view', proprio) && !can(actor, 'person.view', proprio)) {
		return json({ erro: 'Sem permissão para consultar dispositivos.' }, { status: 403 });
	}

	const [conta] = await banco
		.select({ id: userAccount.id })
		.from(userAccount)
		.where(eq(userAccount.personId, actor.personId))
		.limit(1);

	if (!conta) {
		return json([]);
	}

	const sessoes = await banco
		.select({
			id: session.id,
			userAgent: session.userAgent,
			createdAt: session.createdAt,
			renewedAt: session.renewedAt
		})
		.from(session)
		.where(
			and(
				eq(session.accountId, conta.id),
				isNull(session.revokedAt),
				gt(session.expiresAt, new Date())
			)
		)
		.orderBy(desc(sql`coalesce(${session.renewedAt}, ${session.createdAt})`));

	const atualId = payload.sessionId ?? locals?.session?.id ?? sessoes[0]?.id;

	return json(
		sessoes.map((s) => ({
			id: s.id,
			aparelho: descreverAparelho(s.userAgent),
			criadaEm: s.createdAt,
			/** Último dia de uso: a sessão se renova no máximo uma vez por dia. */
			usadaEm: s.renewedAt ?? s.createdAt,
			atual: s.id === atualId
		}))
	);
};
