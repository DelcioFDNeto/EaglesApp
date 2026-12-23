/**
 * Espera a resposta da API e devolve o corpo dela. O que dá errado vira um `Error` com a frase para a
 * tela: a do servidor, quando ele diz o motivo, ou `falha`.
 */
export async function pedir<T = unknown>(pedido: Promise<Response>, falha: string): Promise<T> {
	const res = await pedido.catch(() => null);
	if (!res) throw new Error('Sem conexão. Tente de novo quando a internet voltar.');
	const corpo = await res.json().catch(() => null);
	if (!res.ok) throw new Error(corpo?.erro ?? falha);
	return corpo;
}
