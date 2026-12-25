/** Entradas da API dos emblemas. O formulário confere com o mesmo esquema antes de enviar. */
import { z } from 'zod';
import { MARCAS_DO_APARELHO } from './conquistas';
import {
	CORES,
	FORMAS,
	MAX_DA_META,
	MAX_NA_CARTA,
	REGRAS,
	SIMBOLOS,
	metaDaRegra,
	type Cor,
	type Forma,
	type Regra,
	type Simbolo
} from './emblemas';

const umaDe = <T extends string>(opcoes: Record<T, unknown>, erro: string) =>
	z.enum(Object.keys(opcoes) as [T, ...T[]], erro);

const texto = (maximo: number) =>
	z
		.string()
		.transform((v) => v.trim().replace(/\s+/g, ' '))
		.pipe(z.string().max(maximo, `Use no máximo ${maximo} caracteres.`));

const campos = {
	nome: texto(40).refine((v) => v.length >= 2, 'Dê um nome ao emblema.'),
	descricao: texto(160).refine((v) => v.length > 0, 'Diga como se ganha.'),
	simbolo: umaDe<Simbolo>(SIMBOLOS, 'Escolha o símbolo.'),
	forma: umaDe<Forma>(FORMAS, 'Escolha a forma.'),
	cor: umaDe<Cor>(CORES, 'Escolha a cor.'),
	regra: umaDe<Regra>(REGRAS, 'Escolha como se ganha.').nullable(),
	meta: z
		.number('Use um número inteiro.')
		.int('Use um número inteiro.')
		.min(1, 'Comece em 1.')
		.max(MAX_DA_META, `Use no máximo ${MAX_DA_META}.`)
		.nullable(),
	/** Desligado, ninguém mais ganha; quem tem continua com ele. */
	ativo: z.boolean().default(true)
};

export const emblemaEntrada = z
	.object(campos)
	.transform((e) => ({ ...e, meta: metaDaRegra(e.regra, e.meta) }));
export type EmblemaEntrada = z.infer<typeof emblemaEntrada>;

export const entregaEntrada = z.object({
	pessoas: z
		.array(z.string().uuid('Pessoa inválida.'))
		.min(1, 'Escolha para quem entregar.')
		.max(200, 'No máximo 200 pessoas por vez.')
		.transform((ids) => [...new Set(ids)]),
	motivo: texto(140)
		.nullish()
		.transform((v) => v || null)
});

/** Os da carta, na ordem. */
export const cartaEntrada = z.object({
	naCarta: z
		.array(z.string().uuid('Emblema inválido.'))
		.max(MAX_NA_CARTA, `No máximo ${MAX_NA_CARTA} na carta.`)
		.transform((ids) => [...new Set(ids)])
});

/** O que só o aparelho da pessoa sabe que ela fez. */
export const marcasEntrada = z.object({
	marcas: z
		.array(
			z.object({
				chave: z.enum(MARCAS_DO_APARELHO),
				em: z.string().datetime().nullable()
			})
		)
		.max(MARCAS_DO_APARELHO.length)
		.default([])
});

/** Os que o aviso mostrou à pessoa. */
export const mostradosEntrada = z.object({
	vistos: z.array(z.string().uuid('Emblema inválido.')).max(500)
});
