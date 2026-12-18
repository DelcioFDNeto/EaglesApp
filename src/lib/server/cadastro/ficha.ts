import { z } from 'zod';
import {
	ANO_ENTRADA_MINIMO,
	COMO_CONHECEU,
	DIAS,
	TALENTOS,
	TURNOS,
	anoDeEntradaValido,
	anoEntradaMaximo,
	normalizarCep
} from '$shared/cadastro';
import {
	ALTURA_MAX_CM,
	ALTURA_MIN_CM,
	LATERALIDADES,
	NOTA_MAX,
	NOTA_MIN,
	PESO_MAX_KG,
	PESO_MIN_KG,
	TAMANHOS_CAMISETA
} from '$shared/atributos';
import { normalizarTelefone, telefoneValido } from '$shared/telefone';
import { IDADE_MINIMA, MAIORIDADE, dataDeNascimentoValida, idadeEm } from '$server/pessoas/menores';

/**
 * A ficha que a pessoa envia pelo link, e as regras que valem antes de ela
 * entrar na fila de revisão.
 *
 * Idade (ADR 0003):
 *   - menos de 16 anos: não entra;
 *   - 16 e 17: ficha mínima — nome, nascimento e o nome e telefone de um
 *     responsável. Contato próprio, CEP, extras e Draft NÃO são guardados,
 *     mesmo que cheguem: o consentimento do responsável é colhido em pessoa;
 *   - 18 ou mais: ficha completa, com foto e o aceite do uso dos dados e da foto.
 */

const chaves = <T extends ReadonlyArray<{ chave: string }>>(lista: T) =>
	lista.map((i) => i.chave) as [T[number]['chave'], ...T[number]['chave'][]];

const telefone = (mensagem: string) =>
	z
		.string()
		.trim()
		.refine((v) => telefoneValido(v), mensagem)
		.transform((v) => normalizarTelefone(v));

const texto = (max: number) =>
	z
		.string()
		.trim()
		.max(max, `Use no máximo ${max} caracteres.`)
		.optional()
		.nullable()
		.transform((v) => v || null);

const nota = z.number().int().min(NOTA_MIN).max(NOTA_MAX).nullable().optional();

export const fichaSchema = z.object({
	nome: z.string().trim().min(3, 'Escreva seu nome completo.').max(120, 'Nome longo demais.'),
	apelido: texto(80),
	nascimento: z.string().trim().min(1, 'Informe sua data de nascimento.'),
	email: z
		.union([z.string().trim().toLowerCase().email('Informe um e-mail válido.'), z.literal('')])
		.optional()
		.nullable()
		.transform((v) => v || null),
	telefone: z.string().trim().optional().nullable(),
	responsavel: z
		.object({
			nome: z.string().trim().min(3, 'Escreva o nome do responsável.').max(120),
			telefone: telefone('Informe o telefone do responsável com DDD.')
		})
		.optional()
		.nullable(),
	cep: z.string().trim().optional().nullable(),
	comoConheceu: z.enum(chaves(COMO_CONHECEU)).optional().nullable(),
	convidadoPor: texto(120),
	entradaAno: z.number().int().optional().nullable(),
	entradaOutsideId: z.string().uuid('Escolha uma edição do Outside válida.').optional().nullable(),
	aindaSemOutside: z.boolean().optional().nullable(),
	dias: z
		.array(z.enum(chaves(DIAS)))
		.max(7)
		.optional(),
	turnos: z
		.array(z.enum(chaves(TURNOS)))
		.max(3)
		.optional(),
	temConducao: z.boolean().optional().nullable(),
	podeDarCarona: z.boolean().optional().nullable(),
	talentos: z
		.array(z.enum(chaves(TALENTOS)))
		.max(TALENTOS.length)
		.optional(),
	draft: z
		.object({
			alturaCm: z.number().int().min(ALTURA_MIN_CM).max(ALTURA_MAX_CM).nullable().optional(),
			pesoKg: z.number().min(PESO_MIN_KG).max(PESO_MAX_KG).nullable().optional(),
			lateralidade: z.enum(LATERALIDADES).nullable().optional(),
			tamanhoCamiseta: z.enum(TAMANHOS_CAMISETA).nullable().optional(),
			pontosFortes: texto(280),
			autoavaliacao: z
				.object({ fisico: nota, biblico: nota, mental: nota, coordenacaoMotora: nota })
				.optional()
		})
		.optional(),
	/** Foto da pessoa em data URL (só maior de idade). 3 MB em base64, com o prefixo. */
	foto: z.string().max(4_500_000, 'A foto passou do limite de 3 MB.').optional().nullable(),
	aceite: z.boolean().optional(),
	/** Armadilha para robôs: campo escondido que gente não preenche. */
	site: z.string().optional()
});

export type FichaRecebida = z.infer<typeof fichaSchema>;

/** O que vai para `cadastro_recebido.respostas`. */
export type RespostasFicha = {
	cep: string | null;
	bairro: string | null;
	cidade: string | null;
	uf: string | null;
	apelido: string | null;
	comoConheceu: string | null;
	convidadoPor: string | null;
	entradaAno: number | null;
	entradaOutsideId: string | null;
	entradaOutsideNome: string | null;
	aindaSemOutside: boolean | null;
	dias: string[];
	turnos: string[];
	temConducao: boolean | null;
	podeDarCarona: boolean | null;
	talentos: string[];
	draft: {
		alturaCm: number | null;
		pesoKg: number | null;
		lateralidade: string | null;
		tamanhoCamiseta: string | null;
		pontosFortes: string | null;
		autoavaliacao: {
			fisico: number | null;
			biblico: number | null;
			mental: number | null;
			coordenacaoMotora: number | null;
		};
	} | null;
	responsavel: { nome: string; telefone: string } | null;
};

export type FichaNormalizada = {
	nome: string;
	apelido: string | null;
	nascimento: string;
	menor: boolean;
	email: string | null;
	telefone: string | null;
	respostas: RespostasFicha;
	aceite: boolean;
	/** Data URL da foto, como veio; null para menor. */
	foto: string | null;
};

export type ErroFicha = { erro: string; campo?: string };

/**
 * Valida a ficha e aplica a regra de idade. O CEP vem só normalizado: bairro e
 * cidade são preenchidos depois, pela consulta ao ViaCEP.
 */
export function normalizarFicha(
	entrada: FichaRecebida,
	hoje: Date = new Date()
): FichaNormalizada | ErroFicha {
	if (!dataDeNascimentoValida(entrada.nascimento, hoje)) {
		return { erro: 'Data de nascimento inválida.', campo: 'nascimento' };
	}
	const idade = idadeEm(entrada.nascimento, hoje);
	if (idade < IDADE_MINIMA) {
		return {
			erro: `A idade mínima para participar dos Eagles é ${IDADE_MINIMA} anos.`,
			campo: 'nascimento'
		};
	}
	const menor = idade < MAIORIDADE;

	if (menor) {
		if (!entrada.responsavel) {
			return {
				erro: 'Para quem tem 16 ou 17 anos, informe o nome e o telefone de um responsável.',
				campo: 'responsavel'
			};
		}
		// Ficha mínima: o resto da entrada é descartado aqui, antes de ser guardado.
		return {
			nome: entrada.nome,
			apelido: entrada.apelido ?? null,
			nascimento: entrada.nascimento,
			menor: true,
			email: null,
			telefone: null,
			aceite: false,
			foto: null,
			respostas: {
				cep: null,
				bairro: null,
				cidade: null,
				uf: null,
				apelido: null,
				comoConheceu: null,
				convidadoPor: null,
				entradaAno: null,
				entradaOutsideId: null,
				entradaOutsideNome: null,
				aindaSemOutside: null,
				dias: [],
				turnos: [],
				temConducao: null,
				podeDarCarona: null,
				talentos: [],
				draft: null,
				responsavel: entrada.responsavel
			}
		};
	}

	if (!entrada.telefone || !telefoneValido(entrada.telefone)) {
		return { erro: 'Informe seu celular com DDD, ex.: (91) 99999-0001.', campo: 'telefone' };
	}
	const cep = entrada.cep ? normalizarCep(entrada.cep) : null;
	if (!cep) return { erro: 'Informe um CEP com 8 números.', campo: 'cep' };
	if (!entrada.foto) return { erro: 'Envie uma foto sua para continuar.', campo: 'foto' };
	if (entrada.aceite !== true) {
		return {
			erro: 'Para enviar, confirme que está de acordo com o uso dos dados.',
			campo: 'aceite'
		};
	}

	if (entrada.entradaAno !== null && entrada.entradaAno !== undefined) {
		if (!anoDeEntradaValido(entrada.entradaAno, hoje)) {
			return {
				erro: `Informe um ano de entrada entre ${ANO_ENTRADA_MINIMO} e ${anoEntradaMaximo(hoje)}.`,
				campo: 'entradaAno'
			};
		}
	}

	const d = entrada.draft;
	const a = d?.autoavaliacao;
	const unicos = <T>(lista: T[] | undefined) => [...new Set(lista ?? [])];
	const entradaOutsideId = entrada.entradaOutsideId ?? null;
	const aindaSemOutside = entradaOutsideId
		? false
		: entrada.aindaSemOutside === true
			? true
			: entrada.entradaAno !== null && entrada.entradaAno !== undefined
				? false
				: null;

	return {
		nome: entrada.nome,
		apelido: entrada.apelido ?? null,
		nascimento: entrada.nascimento,
		menor: false,
		email: entrada.email ?? null,
		telefone: normalizarTelefone(entrada.telefone),
		aceite: true,
		foto: entrada.foto,
		respostas: {
			cep,
			bairro: null,
			cidade: null,
			uf: null,
			apelido: entrada.apelido ?? null,
			comoConheceu: entrada.comoConheceu ?? null,
			convidadoPor: entrada.convidadoPor ?? null,
			entradaAno: entrada.entradaAno ?? null,
			entradaOutsideId,
			entradaOutsideNome: null,
			aindaSemOutside,
			dias: unicos(entrada.dias),
			turnos: unicos(entrada.turnos),
			temConducao: entrada.temConducao ?? null,
			podeDarCarona: entrada.temConducao === false ? false : (entrada.podeDarCarona ?? null),
			talentos: unicos(entrada.talentos),
			draft: d
				? {
						alturaCm: d.alturaCm ?? null,
						pesoKg: d.pesoKg ?? null,
						lateralidade: d.lateralidade ?? null,
						tamanhoCamiseta: d.tamanhoCamiseta ?? null,
						pontosFortes: d.pontosFortes ?? null,
						autoavaliacao: {
							fisico: a?.fisico ?? null,
							biblico: a?.biblico ?? null,
							mental: a?.mental ?? null,
							coordenacaoMotora: a?.coordenacaoMotora ?? null
						}
					}
				: null,
			responsavel: null
		}
	};
}

/** Lê uma foto em data URL (`data:image/jpeg;base64,...`). Null se não for uma. */
export function lerFotoDataUrl(dataUrl: string): { bytes: Uint8Array; mime: string } | null {
	const m = /^data:([\w.+-]+\/[\w.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
	if (!m) return null;
	const bytes = new Uint8Array(Buffer.from(m[2]!, 'base64'));
	return bytes.length > 0 ? { bytes, mime: m[1]! } : null;
}
