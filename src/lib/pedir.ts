export const SEM_CONEXAO = 'Sem conexão. Tente de novo quando a internet voltar.';
export const SEM_RESPOSTA =
	'O servidor não conseguiu responder. Tente de novo em alguns instantes.';

/**
 * Espera a resposta da API e devolve o corpo dela. O que dá errado vira um `Error` com a frase para a
 * tela: a do servidor, quando ele diz o motivo, ou `falha`.
 */
export async function pedir<T = unknown>(
	pedido: Promise<Response>,
	falha = SEM_RESPOSTA
): Promise<T> {
	const res = await pedido.catch(() => null);
	if (!res) throw new Error(SEM_CONEXAO);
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

/** Para a tela de uma coisa só, como um encontro: a do endereço que não existe volta `null`. */
export async function pedirSeExistir<T = unknown>(pedido: Promise<Response>): Promise<T | null> {
	const status = (await pedido.catch(() => null))?.status;
	// 400: o endereço nem é de algo assim.
	if (status === 404 || status === 400) return null;
	return pedir<T>(pedido);
}

/** Uma parte que a tela dispensa: o que não veio volta `undefined`, e fica a que já estava nela. */
export const pedirParte = <T = unknown>(pedido: Promise<Response>): Promise<T | null | undefined> =>
	pedirSePuder<T>(pedido).catch(() => undefined);
