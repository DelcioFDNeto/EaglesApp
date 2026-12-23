import { json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '$server/db';
import { userAccount } from '$server/db/schema';
import { renewSession } from '$server/auth/session';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { gerarToken } from '$lib/server/auth/jwt';

/**
 * Estende a sessão de quem está usando o app e devolve o token com o novo
 * prazo. O app chama no máximo uma vez por dia em cada aparelho.
 *
 * PERMISSÃO: autenticado. O alvo é sempre a sessão do próprio token.
 *
 * `token: null` quer dizer "siga com o que você tem": é o caso da senha
 * provisória. Um 401 aqui faria o app desconectar a pessoa.
 */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { sessionId, personId } = auth.payload;
	const [conta] = await banco
		.select({ email: userAccount.email, provisoria: userAccount.mustChangePassword })
		.from(userAccount)
		.where(eq(userAccount.personId, personId))
		.limit(1);
	if (!sessionId || !conta || conta.provisoria) {
		return json({ token: null });
	}

	const renovada = await renewSession(banco, sessionId);
	if (!renovada) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	return json({
		token: gerarToken({ personId, email: conta.email ?? undefined, sessionId }, renovada.expiresAt)
	});
};
