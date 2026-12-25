/** As conquistas que existem. A pessoa ganha cada uma uma vez, e só ela vê as que tem. */
export const CHAVES_CONQUISTA = ['primeiros-passos', 'chegada', 'presenca', 'ficha-draft'] as const;
export type ChaveConquista = (typeof CHAVES_CONQUISTA)[number];

/** `em` é nulo nas que o aparelho já tinha antes de guardar o dia. */
export type ConquistaGuardada = { chave: ChaveConquista; em: string | null };

/** O que só o aparelho da pessoa sabe que ela fez: as conquistas, o tour e o app instalado. */
export const MARCAS_DO_APARELHO = [...CHAVES_CONQUISTA, 'tour', 'instalou'] as const;
export type MarcaDoAparelho = (typeof MARCAS_DO_APARELHO)[number];
