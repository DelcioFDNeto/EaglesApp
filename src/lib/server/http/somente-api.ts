/**
 * O servidor da VPS (adapter-node) é o mesmo app SvelteKit do Firebase, com as
 * telas junto. No endereço da API só `/api/*` deve responder: uma tela aberta
 * ali (ex.: api.…sslip.io/inicio) vai para o mesmo caminho no endereço do app
 * (`FRONTEND_URL`). Assim ninguém usa o app pelo endereço da API, e links já
 * copiados com ele (cadastro, check-in) continuam chegando ao lugar certo.
 *
 * Só vale no build da API (ver `handleSomenteApi` em hooks.server.ts).
 */
export type DecisaoSomenteApi =
	{ tipo: 'seguir' } | { tipo: 'redirecionar'; para: string } | { tipo: 'nao_encontrado' };

export function decidirSomenteApi(
	metodo: string,
	url: URL,
	enderecoDoApp: string | undefined
): DecisaoSomenteApi {
	if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return { tipo: 'seguir' };

	let origemDoApp: string | null = null;
	try {
		origemDoApp = enderecoDoApp ? new URL(enderecoDoApp).origin : null;
	} catch {
		origemDoApp = null;
	}
	// Sem destino válido, ou o "app" é a própria API: responder em vez de entrar em laço.
	if (!origemDoApp || origemDoApp === url.origin) return { tipo: 'nao_encontrado' };
	if (metodo !== 'GET' && metodo !== 'HEAD') return { tipo: 'nao_encontrado' };

	// Origem + caminho por concatenação: `new URL('//outro.site', base)` trocaria de site.
	return { tipo: 'redirecionar', para: `${origemDoApp}${url.pathname}${url.search}` };
}
