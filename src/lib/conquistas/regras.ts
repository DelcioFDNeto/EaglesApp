/**
 * Conquistas: um aviso curto com a águia da estrela, uma vez por pessoa neste
 * aparelho, em três momentos. Regras puras (sem DOM), testadas em unidade.
 */
import type { AtributosPessoa } from '$shared/atributos';

export type ChaveConquista = 'primeiros-passos' | 'presenca' | 'ficha-draft';

export const CONQUISTAS: Record<ChaveConquista, { titulo: string; texto: string }> = {
	'primeiros-passos': {
		titulo: 'Primeiros passos completos',
		texto: 'Os Eagles estão prontos para voar. Agora é viver os encontros.'
	},
	presenca: {
		titulo: 'Presença confirmada',
		texto: 'Você confirmou presença pelo app. Nos vemos lá!'
	},
	'ficha-draft': {
		titulo: 'Ficha do Draft completa',
		texto: 'Altura, peso, lado dominante e camiseta: a liderança já pode contar com você nos times.'
	}
};

/**
 * O `personId` do meio do JWT da sessão, ou `null` para qualquer outra coisa
 * (sem token, corrompido, sem o campo). Nunca lança.
 *
 * Só separa as conquistas de cada pessoa no aparelho: o servidor nunca confia
 * nisso, e a assinatura não é conferida aqui.
 */
export function pessoaDoToken(token: string | null | undefined): string | null {
	const partes = token?.split('.');
	if (!partes || partes.length !== 3 || !partes[1]) return null;
	try {
		const base64 = partes[1].replace(/-/g, '+').replace(/_/g, '/');
		const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
		const payload: unknown = JSON.parse(new TextDecoder().decode(bytes));
		const personId = (payload as { personId?: unknown } | null)?.personId;
		return typeof personId === 'string' && personId !== '' ? personId : null;
	} catch {
		return null;
	}
}

/**
 * Marca a conquista e diz se é a primeira vez. Sem pessoa, ou com o
 * armazenamento bloqueado ou cheio, responde `false`: melhor nenhuma conquista
 * do que a mesma toda vez.
 */
export function reivindicar(
	armazenamento: Pick<Storage, 'getItem' | 'setItem'>,
	personId: string | null,
	chave: ChaveConquista
): boolean {
	if (!personId) return false;
	const item = `eagles:conquista:${personId}:${chave}`;
	try {
		if (armazenamento.getItem(item) !== null) return false;
		armazenamento.setItem(item, '1');
		return true;
	} catch {
		return false;
	}
}

/** Altura, peso, lado dominante e camiseta: os quatro dados de que o Draft precisa. */
export function fichaDraftCompleta(
	a:
		| Pick<AtributosPessoa, 'alturaCm' | 'pesoKg' | 'lateralidade' | 'tamanhoCamiseta'>
		| null
		| undefined
): boolean {
	return Boolean(
		a && a.alturaCm != null && a.pesoKg != null && a.lateralidade && a.tamanhoCamiseta
	);
}
