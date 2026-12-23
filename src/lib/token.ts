/**
 * O meio do JWT da sessão, ou `null` para qualquer outra coisa (sem token, corrompido). Nunca
 * lança.
 *
 * Só serve ao que acontece neste aparelho, como separar o que cada pessoa guardou nele: a
 * assinatura não é conferida aqui, e o servidor nunca confia nisso.
 */
export type ConteudoDoToken = { personId?: unknown; iat?: unknown };

export function lerToken(token: string | null | undefined): ConteudoDoToken | null {
	const partes = token?.split('.');
	if (!partes || partes.length !== 3 || !partes[1]) return null;
	try {
		const base64 = partes[1].replace(/-/g, '+').replace(/_/g, '/');
		const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
		const conteudo: unknown = JSON.parse(new TextDecoder().decode(bytes));
		return conteudo && typeof conteudo === 'object' ? conteudo : null;
	} catch {
		return null;
	}
}
