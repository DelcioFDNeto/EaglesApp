/**
 * Espera a resposta da API e devolve o corpo dela. O que dá errado vira um `Error` com a frase para a
 * tela: a do servidor, quando ele diz o motivo, ou `falha`.
 */
export async function pedir<T = unknown>(
	pedido: Promise<Response>,
	falha = 'O servidor não conseguiu responder. Tente de novo em alguns instantes.'
): Promise<T> {
	const res = await pedido.catch(() => null);
	if (!res) throw new Error('Sem conexão. Tente de novo quando a internet voltar.');
	const corpo = await res.json().catch(() => null);
	if (!res.ok) throw new Error(corpo?.erro ?? falha);
	return corpo;
}

/**
 * Para a tela que junta vários pedidos: a parte que a pessoa não pode ver volta `null`, e o resto da
 * tela segue sem ela. O que não chegou continua sendo falha.
 */
export async function pedirSePuder<T = unknown>(pedido: Promise<Response>): Promise<T | null> {
	const res = await pedido.catch(() => null);
	if (res?.status === 403) return null;
	return pedir<T>(pedido);
}
