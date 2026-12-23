/** As conquistas que existem. A pessoa ganha cada uma uma vez, e só ela vê as que tem. */
export const CHAVES_CONQUISTA = ['primeiros-passos', 'chegada', 'presenca', 'ficha-draft'] as const;
export type ChaveConquista = (typeof CHAVES_CONQUISTA)[number];

/** `em` é nulo nas que o aparelho já tinha antes de guardar o dia. */
export type ConquistaGuardada = { chave: ChaveConquista; em: string | null };
