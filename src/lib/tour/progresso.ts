/** O que o tour guarda neste aparelho para a pessoa continuar de onde parou (TG-05). */
export type ProgressoTour = {
	/** Módulos explicados até o fim. */
	vistos: string[];
	/** O passo em que ela estava. */
	onde: string | null;
};

const VAZIO: ProgressoTour = { vistos: [], onde: null };

export const chaveDoProgresso = (pessoaId: string | null | undefined): string =>
	`eagles:tour-progresso:${pessoaId || 'atual'}`;

export function lerProgresso(pessoaId: string | null | undefined): ProgressoTour {
	try {
		const lido = JSON.parse(localStorage.getItem(chaveDoProgresso(pessoaId)) ?? 'null');
		if (!lido || typeof lido !== 'object') return { ...VAZIO };
		return {
			vistos: Array.isArray(lido.vistos)
				? lido.vistos.filter((v: unknown): v is string => typeof v === 'string')
				: [],
			onde: typeof lido.onde === 'string' ? lido.onde : null
		};
	} catch {
		return { ...VAZIO };
	}
}

export function guardarProgresso(
	pessoaId: string | null | undefined,
	progresso: ProgressoTour
): void {
	try {
		localStorage.setItem(chaveDoProgresso(pessoaId), JSON.stringify(progresso));
	} catch {
		// Armazenamento bloqueado: o tour segue, só não lembra depois.
	}
}

export function marcarVisto(progresso: ProgressoTour, modulo: string): ProgressoTour {
	if (progresso.vistos.includes(modulo)) return progresso;
	return { ...progresso, vistos: [...progresso.vistos, modulo] };
}
