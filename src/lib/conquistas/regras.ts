/**
 * O que este aparelho guarda que a pessoa fez, com o dia da primeira vez, e as conquistas: um aviso
 * curto com a águia da estrela, em quatro momentos, para quem não coleciona emblemas. Regras puras
 * (sem DOM), testadas em unidade.
 */
import { lerToken } from '$lib/token';
import type { AtributosPessoa } from '$shared/atributos';
import type { ChaveConquista, MarcaDoAparelho } from '$shared/conquistas';

export const CONQUISTAS: Record<ChaveConquista, { titulo: string; texto: string }> = {
	'primeiros-passos': {
		titulo: 'Primeiros passos completos',
		texto: 'Os Eagles estão prontos para voar. Agora é viver os encontros.'
	},
	chegada: {
		titulo: 'Tudo pronto',
		texto: 'Você completou os primeiros passos. Agora é viver os encontros.'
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

/** De quem é a sessão deste aparelho: só separa o que cada pessoa fez nele. */
export function pessoaDoToken(token: string | null | undefined): string | null {
	const personId = lerToken(token)?.personId;
	return typeof personId === 'string' && personId !== '' ? personId : null;
}

/** Onde o aparelho guarda o dia da primeira vez. */
export const marcaDaConquista = (personId: string, chave: MarcaDoAparelho) =>
	`eagles:conquista:${personId}:${chave}`;

/**
 * Guarda o dia e diz se é a primeira vez. Sem pessoa, ou com o armazenamento
 * bloqueado ou cheio, responde `false`: melhor nenhum aviso do que o mesmo toda
 * vez.
 */
export function reivindicar(
	armazenamento: Pick<Storage, 'getItem' | 'setItem'>,
	personId: string | null,
	chave: MarcaDoAparelho,
	agora = new Date()
): boolean {
	if (!personId) return false;
	const item = marcaDaConquista(personId, chave);
	try {
		if (armazenamento.getItem(item) !== null) return false;
		armazenamento.setItem(item, agora.toISOString());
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
