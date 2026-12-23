import { and, eq, gt, isNull } from 'drizzle-orm';
import type { Database } from '$server/db';
import { featureFlag, person, session, userAccount } from '$server/db/schema';
import { loadActor } from '$server/policy/actor';
import type { Actor } from '$server/policy/policy';
import { validarToken, type JwtPayload } from '$lib/server/auth/jwt';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Rotas que uma conta com senha provisória (`must_change_password = true`)
 * pode chamar antes de definir a própria senha. Todas as outras rotas da API
 * são bloqueadas no servidor (`hooks.server.ts` e `autenticarAtor`).
 */
export const ROTAS_LIBERADAS_TROCA_SENHA = new Set([
	'/api/conta/senha',
	'/api/auth/logout',
	'/api/auth/me',
	'/api/auth/renovar',
	'/api/inicio',
	'/api/health'
]);

export function rotaLiberadaComSenhaProvisoria(pathname: string): boolean {
	return ROTAS_LIBERADAS_TROCA_SENHA.has(pathname);
}

export function isUuid(valor: string | undefined | null): valor is string {
	return typeof valor === 'string' && UUID_RE.test(valor);
}

/**
 * Middleware de autenticação para rotas protegidas da API.
 *
 * Espera o header Authorization: Bearer <token>.
 * Retorna o payload decodificado ou lança erro se inválido/ausente.
 */
export function autenticar(request: Request): JwtPayload {
	const auth = request.headers.get('authorization');

	if (!auth?.startsWith('Bearer ')) {
		throw new Error('Não autenticado');
	}

	const token = auth.slice(7).trim();
	return validarToken(token);
}

/**
 * Resolve o Actor completo (com papéis, escopos e permissões do banco) a partir
 * do JWT no header Authorization ou de um Actor já carregado via cookie em locals.
 */
export async function autenticarAtor(
	request: Request,
	banco: Database,
	localsActor?: Actor | null
): Promise<{ actor: Actor; payload: JwtPayload } | null> {
	if (localsActor) {
		return {
			actor: localsActor,
			payload: { personId: localsActor.personId }
		};
	}

	let payload: JwtPayload;
	try {
		payload = autenticar(request);
	} catch {
		return null;
	}

	if (!isUuid(payload.personId) || !isUuid(payload.sessionId)) {
		return null;
	}

	// A assinatura prova que o token foi emitido por nós; só a linha da sessão
	// prova que ele ainda vale. Sem esta consulta, "sair" e "desconectar outros
	// aparelhos" não teriam efeito até o JWT expirar.
	const [viva] = await banco
		.select({ id: session.id, trocaObrigatoria: userAccount.mustChangePassword })
		.from(session)
		.innerJoin(userAccount, eq(session.accountId, userAccount.id))
		.innerJoin(person, eq(person.id, userAccount.personId))
		.where(
			and(
				eq(session.id, payload.sessionId),
				eq(userAccount.personId, payload.personId),
				isNull(session.revokedAt),
				gt(session.expiresAt, new Date()),
				isNull(userAccount.disabledAt),
				isNull(person.deletedAt)
			)
		)
		.limit(1);

	if (!viva) return null;

	// Garante bloqueio também em chamadas diretas (fora de hooks.server.ts)
	// quando a conta entrou com senha provisória e ainda não a trocou.
	if (viva.trocaObrigatoria) {
		const caminho = new URL(request.url).pathname;
		if (!rotaLiberadaComSenhaProvisoria(caminho)) return null;
	}

	const actor = await loadActor(banco, payload.personId);
	if (!actor) return null;

	return { actor, payload };
}

/**
 * Verifica se uma feature flag está explicitamente ligada para a equipe (RN-29).
 * Ausência de linha = desligada por padrão.
 */
export async function flagAtiva(banco: Database, teamId: string, key: string): Promise<boolean> {
	const [flag] = await banco
		.select({ enabled: featureFlag.enabled })
		.from(featureFlag)
		.where(and(eq(featureFlag.teamId, teamId), eq(featureFlag.key, key)))
		.limit(1);

	return flag?.enabled === true;
}
