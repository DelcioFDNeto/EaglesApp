import type { Handle, HandleServerError, ServerInit } from '@sveltejs/kit';
import { json } from '@sveltejs/kit';
import { sequence } from '@sveltejs/kit/hooks';
import { building } from '$app/environment';
import { iniciarManutencao } from '$server/manutencao';
import { randomUUID } from 'node:crypto';
import { db } from '$server/db';
import { person, session, userAccount } from '$server/db/schema';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { clearSessionCookie, SESSION_COOKIE, validateSession } from '$server/auth/session';
import { autenticar, isUuid, rotaLiberadaComSenhaProvisoria } from '$lib/server/auth/middleware';
import { loadActor } from '$server/policy/actor';
import { PolicyDenied } from '$server/policy/policy';
import {
	aplicarCabecalhosCors,
	bloquearCsrfFormulario,
	origensPermitidas
} from '$server/http/cors';
import { decidirSomenteApi } from '$server/http/somente-api';

/**
 * Ponto por onde passa toda requisição.
 *
 * Responsabilidades, nesta ordem:
 *   1. Identificar a requisição (para correlacionar log e mensagem de erro)
 *   2. Resolver a sessão do cookie
 *   3. Montar o Actor com papéis e permissões
 *   4. Aplicar cabeçalhos de segurança
 *
 * O que este arquivo NÃO faz: decidir se a rota é permitida. Isso é de cada
 * rota, que declara sua permissão e chama `authorize`. Um guarda genérico aqui
 * daria a falsa sensação de proteção sem saber o contexto (qual grupo? qual
 * pessoa?), e contexto é metade da decisão neste modelo.
 */

/**
 * No servidor da VPS (build da API), o endereço da API responde só /api/*.
 * Uma tela aberta nele vai para o mesmo caminho no app (FRONTEND_URL), sem
 * passar por sessão nem banco. Em desenvolvimento e nos testes, nada muda.
 */
const handleSomenteApi: Handle = async ({ event, resolve }) => {
	if (typeof __EAGLES_SOMENTE_API__ === 'undefined' || !__EAGLES_SOMENTE_API__) {
		return resolve(event);
	}
	const decisao = decidirSomenteApi(
		event.request.method,
		event.url,
		process.env.FRONTEND_URL || process.env.PUBLIC_ORIGIN
	);
	if (decisao.tipo === 'seguir') return resolve(event);
	if (decisao.tipo === 'redirecionar') {
		return new Response(null, { status: 307, headers: { Location: decisao.para } });
	}
	return json({ erro: 'Este endereço é só da API dos Eagles.' }, { status: 404 });
};

const handleSessao: Handle = async ({ event, resolve }) => {
	event.locals.requestId = randomUUID();
	event.locals.actor = null;
	event.locals.session = null;
	event.locals.displayName = null;

	const token = event.cookies.get(SESSION_COOKIE);

	if (token) {
		const banco = db();
		const sessao = await validateSession(banco, token);

		if (sessao) {
			event.locals.session = sessao.session;
			event.locals.actor = await loadActor(banco, sessao.personId);

			const [pessoa] = await banco
				.select({ nome: person.fullName })
				.from(person)
				.where(eq(person.id, sessao.personId))
				.limit(1);
			event.locals.displayName = pessoa?.nome ?? null;
		} else {
			// Cookie apontando para sessão morta: limpa, para o navegador parar
			// de mandar e o usuário ver a tela de entrada em vez de um erro.
			clearSessionCookie(event.cookies);
		}
	}

	return resolve(event);
};

/**
 * Enquanto a conta estiver com senha provisória (`must_change_password = true`),
 * bloqueia qualquer chamada à API fora das rotas necessárias para trocar a
 * senha ou sair — retorna 403 específico em vez de derrubar a sessão.
 */
const handleSenhaProvisoria: Handle = async ({ event, resolve }) => {
	const { pathname } = event.url;
	if (
		!pathname.startsWith('/api/') ||
		pathname.startsWith('/api/auth/') ||
		rotaLiberadaComSenhaProvisoria(pathname)
	) {
		return resolve(event);
	}

	let personId: string | null = event.locals.actor?.personId ?? null;
	let sessionId: string | null = event.locals.session?.id ?? null;

	if (!personId) {
		try {
			const payload = autenticar(event.request);
			if (isUuid(payload.personId) && isUuid(payload.sessionId)) {
				personId = payload.personId;
				sessionId = payload.sessionId;
			}
		} catch {
			return resolve(event);
		}
	}

	if (!personId || !sessionId) return resolve(event);

	const banco = db();
	const [pendente] = await banco
		.select({ trocaObrigatoria: userAccount.mustChangePassword })
		.from(session)
		.innerJoin(userAccount, eq(session.accountId, userAccount.id))
		.where(
			and(
				eq(session.id, sessionId),
				eq(userAccount.personId, personId),
				isNull(session.revokedAt),
				gt(session.expiresAt, new Date()),
				isNull(userAccount.disabledAt)
			)
		)
		.limit(1);

	if (pendente?.trocaObrigatoria) {
		return json(
			{
				erro: 'Troque sua senha provisória antes de continuar.',
				codigo: 'trocar_senha_obrigatoria'
			},
			{ status: 403 }
		);
	}

	return resolve(event);
};

const handleSeguranca: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);

	// CSP é gerada pelo SvelteKit via `kit.csp` (svelte.config.js) em modo
	// auto: adiciona nonce aos scripts inline do SvelteKit e permite hidratação,
	// use:enhave e service worker. Não duplicar aqui para evitar conflito.
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	response.headers.set('X-Frame-Options', 'DENY');
	// O microfone é só para falar com o Asa; o mesmo valor está no firebase.json, que serve o app.
	response.headers.set(
		'Permissions-Policy',
		'geolocation=(), microphone=(self), payment=(), usb=()'
	);

	// HSTS só sob HTTPS — em desenvolvimento (http://localhost) prenderia o
	// navegador a um esquema que a máquina local não serve.
	if (event.url.protocol === 'https:') {
		response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
	}

	return response;
};

const ORIGENS = origensPermitidas();

const handleCors: Handle = async ({ event, resolve }) => {
	const origin = event.request.headers.get('origin');
	const permitidas = process.env.NODE_ENV === 'test' ? origensPermitidas() : ORIGENS;

	if (event.request.method === 'OPTIONS') {
		const headers = new Headers();
		aplicarCabecalhosCors(headers, origin, permitidas);
		return new Response(null, { status: 204, headers });
	}

	if (bloquearCsrfFormulario(event.request, event.url.origin, permitidas)) {
		return json(
			{ erro: 'Origem não autorizada para envio de formulário.' },
			{ status: 403, headers: { Vary: 'Origin' } }
		);
	}

	const response = await resolve(event);
	aplicarCabecalhosCors(response.headers, origin, permitidas);
	return response;
};

export const handle: Handle = sequence(
	handleSomenteApi,
	handleCors,
	handleSessao,
	handleSenhaProvisoria,
	handleSeguranca
);

/**
 * Roda uma vez quando o servidor sobe. Durante o `vite build` (análise e
 * geração do SPA) não há servidor de verdade, então nada é agendado.
 */
export const init: ServerInit = () => {
	if (building) return;
	iniciarManutencao(db);
};

/**
 * Erros que escapam viram uma resposta sem detalhe interno.
 * O detalhe vai para o log do servidor, correlacionado pelo requestId.
 */
export const handleError: HandleServerError = ({ error, event, status }) => {
	const requestId = event.locals.requestId ?? 'sem-id';

	if (error instanceof PolicyDenied) {
		console.warn('[ACESSO NEGADO]', {
			requestId,
			permission: error.permission,
			context: error.context,
			personId: event.locals.actor?.personId ?? null,
			path: event.url.pathname
		});
		return {
			message: 'Você não tem permissão para acessar isto.',
			code: 'acesso_negado',
			requestId
		};
	}

	if (status !== 404) {
		console.error('[ERRO]', { requestId, path: event.url.pathname, error });
	}

	return {
		message: 'Algo deu errado do nosso lado. Tente de novo em instantes.',
		code: 'erro_interno',
		requestId
	};
};
