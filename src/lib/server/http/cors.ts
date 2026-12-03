/**
 * Política de CORS e validação CSRF de origem para a API separada
 * (SPA no Firebase Hosting / Capacitor + API Node na VPS).
 *
 * O SvelteKit bloqueia envios cross-origin de formulários (`multipart/form-data`,
 * `application/x-www-form-urlencoded`, `text/plain`) antes dos hooks rodarem e
 * sem cabeçalhos CORS. No alvo API delegamos essa checagem para cá, validando
 * dinamicamente contra `event.url.origin`, `FRONTEND_URL` e `CORS_ORIGINS`.
 */

const METODOS_MUTANTES = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const CONTENT_TYPES_FORM = new Set([
	'application/x-www-form-urlencoded',
	'multipart/form-data',
	'text/plain'
]);

export function origensPermitidas(env: NodeJS.ProcessEnv = process.env): Set<string> {
	const lista = [env.FRONTEND_URL, ...(env.CORS_ORIGINS ?? '').split(',')]
		.map((o) => o?.trim().replace(/\/+$/, ''))
		.filter((o): o is string => Boolean(o));

	if (env.NODE_ENV !== 'production') {
		lista.push('http://localhost:5173', 'http://127.0.0.1:5173');
	}
	return new Set(lista);
}

export function ehEnvioFormulario(request: Request): boolean {
	const raw = request.headers.get('content-type') ?? '';
	const mime = raw.split(';', 1)[0]?.trim().toLowerCase() ?? '';
	return CONTENT_TYPES_FORM.has(mime);
}

export function aplicarCabecalhosCors(
	headers: Headers,
	origin: string | null,
	permitidas: ReadonlySet<string>
): void {
	// A resposta muda conforme a origem: sem Vary, um cache intermediário
	// poderia servir a resposta de uma origem para outra.
	headers.append('Vary', 'Origin');
	if (origin && permitidas.has(origin)) {
		headers.set('Access-Control-Allow-Origin', origin);
		headers.set('Access-Control-Allow-Credentials', 'true');
		headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
		headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
		headers.set('Access-Control-Max-Age', '600');
	}
}

/**
 * Retorna `true` se o envio de formulário mutante deve ser bloqueado por CSRF
 * (origem cross-site fora de `permitidas`).
 */
export function bloquearCsrfFormulario(
	request: Request,
	urlOrigin: string,
	permitidas: ReadonlySet<string>
): boolean {
	if (!METODOS_MUTANTES.has(request.method)) return false;
	if (!ehEnvioFormulario(request)) return false;
	const origin = request.headers.get('origin');
	if (!origin) return false;
	return origin !== urlOrigin && !permitidas.has(origin);
}
