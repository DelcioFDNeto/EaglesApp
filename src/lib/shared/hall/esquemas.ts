/**
 * Entradas da API do Hall da Fama. A mesma validação roda na tela antes de enviar.
 */

import { z } from 'zod';
import {
	AGUIA_AWARD_PADRAO,
	AUDIO_CUSTOM_RE,
	CHAVES_AGUIA_AWARD,
	CHAVES_EFEITO_SOM_AWARD,
	CHAVES_SLOT_AUDIO_AWARD,
	CHAVES_TIPO_AUDIO_AWARD,
	EFEITO_SOM_PADRAO,
	type EfeitoSomCategoria
} from './aguias-awards';
import { EMBLEMAS, FORMAS, FORMATOS_ARTE, METAIS } from './colecao';
import {
	LIMITE_FRASE,
	LIMITE_LEGADO,
	LIMITE_NOME_LIDER,
	LIMITE_PERIODOS,
	problemaDoPeriodo
} from './lideres';
import {
	LIMITE_CATEGORIAS,
	LIMITE_FOTOS,
	LIMITE_MEMBROS,
	LIMITE_REGISTROS,
	erroDoAno
} from './regras';

const ano = z.number('Ano inválido.').superRefine((valor, ctx) => {
	const erro = erroDoAno(valor);
	if (erro) ctx.addIssue({ code: 'custom', message: erro });
});

/** Texto opcional: em branco vira `null`. */
const textoOpcional = (maximo: number, mensagem = `Use no máximo ${maximo} caracteres.`) =>
	z
		.string()
		.trim()
		.max(maximo, mensagem)
		.nullable()
		.transform((v) => (v ? v : null));

export const trofeuEntrada = z
	.object({
		nome: z.string().trim().min(1, 'Dê um nome ao troféu.').max(80, 'Use no máximo 80 caracteres.'),
		ano,
		eventoId: z.string().uuid('Evento inválido.').nullable(),
		eventoNome: textoOpcional(120),
		forma: z.enum(FORMAS, 'Escolha a forma.'),
		emblema: z.enum(EMBLEMAS, 'Escolha o emblema.'),
		metal: z.enum(METAIS, 'Escolha o metal.'),
		arte: z
			.object({
				arquivoId: z.string().uuid('Imagem inválida.'),
				formato: z.enum(FORMATOS_ARTE)
			})
			.nullable(),
		texto: textoOpcional(1000),
		fotos: z
			.array(z.string().uuid('Imagem inválida.'))
			.max(LIMITE_FOTOS, `No máximo ${LIMITE_FOTOS} fotos.`)
	})
	// Com um evento da agenda, o nome vem dele; o nome digitado fica de fora.
	.transform((t) => (t.eventoId ? { ...t, eventoNome: null } : t));

export type TrofeuEntrada = z.infer<typeof trofeuEntrada>;

export const membroEntrada = z.union([
	z.object({ pessoaId: z.string().uuid('Pessoa inválida.') }).strict(),
	// Quem não tem cadastro pode ter uma foto enviada à mão (`award_foto`).
	z
		.object({
			nome: z.string().trim().min(1, 'Digite o nome.').max(60, 'Use no máximo 60 caracteres.'),
			fotoId: z.string().uuid('Foto inválida.').optional()
		})
		.strict()
]);

export const registroEntrada = z.object({
	nomeGrupo: textoOpcional(40),
	venceu: z.boolean(),
	membros: z
		.array(membroEntrada)
		.min(1, 'Escolha quem está no registro.')
		.max(LIMITE_MEMBROS, `No máximo ${LIMITE_MEMBROS} pessoas por registro.`)
});

const efeitoSomEntrada = z
	.union([
		z.enum(CHAVES_EFEITO_SOM_AWARD),
		z.string().regex(AUDIO_CUSTOM_RE, 'Áudio personalizado inválido.')
	])
	.default(EFEITO_SOM_PADRAO) as z.ZodType<EfeitoSomCategoria>;

export const categoriaEntrada = z.object({
	nome: z.string().trim().min(1, 'Dê um nome à categoria.').max(60, 'Use no máximo 60 caracteres.'),
	// Sem o campo (app antigo), a categoria fica sem título temático.
	tituloTematico: z.string().trim().max(60, 'Use no máximo 60 caracteres.').default(''),
	// Sem o campo (app antigo), a categoria mostra os indicados.
	revelarDireto: z.boolean().default(false),
	aguia: z.enum(CHAVES_AGUIA_AWARD).default(AGUIA_AWARD_PADRAO),
	efeitoSom: efeitoSomEntrada,
	registros: z
		.array(registroEntrada)
		.max(LIMITE_REGISTROS, `No máximo ${LIMITE_REGISTROS} registros.`)
});

export const edicaoEntrada = z.object({
	revisao: z.number().int().min(0),
	categorias: z
		.array(categoriaEntrada)
		.max(LIMITE_CATEGORIAS, `No máximo ${LIMITE_CATEGORIAS} categorias.`)
});

export type EdicaoEntrada = z.infer<typeof edicaoEntrada>;

/** Publicar, voltar para rascunho e apagar levam a revisão que a pessoa viu. */
export const revisaoEntrada = z.object({ revisao: z.number().int().min(0) });

export const novaEdicaoEntrada = z.object({
	ano,
	copiarAnterior: z.boolean()
});

export const audioAwardCriarEntrada = z.object({
	arquivoId: z.string().uuid('Arquivo de áudio inválido.'),
	nome: z.string().trim().min(1, 'Dê um nome ao áudio.').max(60, 'Use no máximo 60 caracteres.'),
	tipo: z.enum(CHAVES_TIPO_AUDIO_AWARD).default('reacao'),
	padraoDe: z.enum(CHAVES_SLOT_AUDIO_AWARD).nullable().default(null)
});

export type AudioAwardCriarEntrada = z.infer<typeof audioAwardCriarEntrada>;

export const audioAwardEditarEntrada = z.object({
	nome: z
		.string()
		.trim()
		.min(1, 'Dê um nome ao áudio.')
		.max(60, 'Use no máximo 60 caracteres.')
		.optional(),
	tipo: z.enum(CHAVES_TIPO_AUDIO_AWARD).optional(),
	padraoDe: z.enum(CHAVES_SLOT_AUDIO_AWARD).nullable().optional()
});

export type AudioAwardEditarEntrada = z.infer<typeof audioAwardEditarEntrada>;

const quandoEntrada = z.object({
	ano: z.number('Preencha o ano.'),
	mes: z.number().nullable().default(null)
});

/** Um retrato do Hall dos Líderes: alguém do cadastro ou um nome digitado. */
export const liderEntrada = z
	.object({
		pessoaId: z.string().uuid('Pessoa inválida.').nullable().default(null),
		nome: textoOpcional(
			LIMITE_NOME_LIDER,
			`O nome pode ter até ${LIMITE_NOME_LIDER} caracteres.`
		).default(null),
		fotoId: z.string().uuid('Foto inválida.').nullable().default(null),
		frase: textoOpcional(LIMITE_FRASE, `A frase pode ter até ${LIMITE_FRASE} caracteres.`).default(
			null
		),
		legado: textoOpcional(
			LIMITE_LEGADO,
			`A história pode ter até ${LIMITE_LEGADO} caracteres.`
		).default(null),
		oculto: z.boolean().default(false),
		periodos: z
			.array(
				z.object({ inicio: quandoEntrada, fim: quandoEntrada }).superRefine((periodo, ctx) => {
					const problema = problemaDoPeriodo(periodo);
					if (problema) ctx.addIssue({ code: 'custom', message: problema });
				})
			)
			.max(LIMITE_PERIODOS, `São no máximo ${LIMITE_PERIODOS} períodos por pessoa.`)
	})
	.superRefine((lider, ctx) => {
		const erro = (message: string) => ctx.addIssue({ code: 'custom', message });
		if (!lider.pessoaId && !lider.nome) erro('Diga quem liderou.');
		if (lider.pessoaId && lider.nome) {
			erro('Escolha alguém da equipe ou digite um nome, não os dois.');
		}
	});

export type LiderEntrada = z.infer<typeof liderEntrada>;
