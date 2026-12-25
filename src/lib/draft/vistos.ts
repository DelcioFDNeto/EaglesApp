/** Os Drafts que a pessoa já viu neste aparelho: na próxima visita, o time aparece direto. */
const MAXIMO = 30;
const chave = (pessoaId: string) => `eagles:draft-visto:${pessoaId}`;

function ler(guarda: Pick<Storage, 'getItem'>, pessoaId: string): string[] {
	try {
		const lista: unknown = JSON.parse(guarda.getItem(chave(pessoaId)) ?? '[]');
		return Array.isArray(lista) ? lista.filter((id) => typeof id === 'string') : [];
	} catch {
		return [];
	}
}

export function draftsVistos(guarda: Pick<Storage, 'getItem'>, pessoaId: string): Set<string> {
	return new Set(ler(guarda, pessoaId));
}

export function marcarDraftVisto(
	guarda: Pick<Storage, 'getItem' | 'setItem'>,
	pessoaId: string,
	draftId: string
): void {
	const outros = ler(guarda, pessoaId).filter((id) => id !== draftId);
	try {
		guarda.setItem(chave(pessoaId), JSON.stringify([...outros, draftId].slice(-MAXIMO)));
	} catch {
		// Guarda bloqueada ou cheia: a revelação só vai se oferecer de novo.
	}
}
