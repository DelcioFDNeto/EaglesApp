/** Onde este aparelho guarda que a pessoa fez o tour completo. */
export const chaveDoTour = (pessoaId: string | null | undefined): string =>
	`eagles:tour-visto:${pessoaId || 'atual'}`;
