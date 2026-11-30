import { and, asc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '../db';
import { customFieldDef, customFieldValue, setting } from '../db/schema';

/**
 * Cadastro configurável (ESCOPO §11 e §21) — Onda 3.
 *
 * Duas coisas, ambas atrás da flag `campos_personalizados` (RN-29: nasce
 * desligada, e desligada o cadastro continua o de sempre):
 *
 *   1. Obrigatoriedade dos campos padrão, guardada em `setting`
 *      (`cadastro.campos_obrigatorios`). Vale no autoatendimento (`/perfil`):
 *      quem cadastra outra pessoa vê as pendências, mas não é barrado —
 *      o cadastro é progressivo (§10) e o primeiro contato tem só o nome.
 *   2. Campos personalizados (`custom_field_def` / `custom_field_value`).
 *
 * Os valores são tratados como dado cadastral: menor sem consentimento de
 * `dados_cadastrais` não guarda nenhum (RN-30).
 */

export const FLAG_CAMPOS = 'campos_personalizados';
export const CHAVE_OBRIGATORIOS = 'cadastro.campos_obrigatorios';

/** Campos padrão cuja obrigatoriedade a liderança escolhe. Nome é sempre obrigatório. */
export const CAMPOS_PADRAO = [
	{ key: 'telefone', rotulo: 'Telefone' },
	{ key: 'whatsapp', rotulo: 'WhatsApp' },
	{ key: 'email', rotulo: 'E-mail' },
	{ key: 'dataNascimento', rotulo: 'Data de nascimento' },
	{ key: 'fotoUrl', rotulo: 'Foto' },
	{ key: 'relacionamento', rotulo: 'Relacionamento' },
	{ key: 'irmaos', rotulo: 'Irmãos' },
	{ key: 'vinculosFamiliares', rotulo: 'Vínculos familiares' }
] as const;
export type CampoPadrao = (typeof CAMPOS_PADRAO)[number]['key'];

/** Campos padrão que um menor sem consentimento não pode ter — não contam como pendência. */
export const PADRAO_RESTRITOS_MENOR: readonly CampoPadrao[] = [
	'telefone',
	'whatsapp',
	'email',
	'fotoUrl',
	'relacionamento',
	'irmaos',
	'vinculosFamiliares'
];

export function ehCampoPadrao(valor: string): valor is CampoPadrao {
	return CAMPOS_PADRAO.some((c) => c.key === valor);
}

export const TIPOS_CAMPO = ['texto', 'numero', 'selecao', 'booleano', 'data'] as const;
export type TipoCampo = (typeof TIPOS_CAMPO)[number];

export const ROTULO_TIPO_CAMPO: Record<TipoCampo, string> = {
	texto: 'Texto',
	numero: 'Número',
	selecao: 'Seleção',
	booleano: 'Sim/Não',
	data: 'Data'
};

/** Opções de um campo de seleção (sem repetição). */
export const opcoesSchema = z
	.array(z.string().trim().min(1).max(80))
	.min(1, 'Informe ao menos uma opção.')
	.max(30)
	.transform((l) => [...new Set(l)]);

export type DefinicaoCampo = typeof customFieldDef.$inferSelect;

export function campoParaApi(d: DefinicaoCampo) {
	return {
		id: d.id,
		key: d.key,
		rotulo: d.label,
		ajuda: d.helpText,
		tipo: d.fieldType as TipoCampo,
		opcoes: Array.isArray(d.options) ? (d.options as string[]) : null,
		obrigatorio: d.required,
		posicao: d.position,
		arquivado: d.archivedAt !== null
	};
}

export async function lerObrigatoriosPadrao(
	banco: Database,
	teamId: string
): Promise<CampoPadrao[]> {
	const [linha] = await banco
		.select({ value: setting.value })
		.from(setting)
		.where(
			and(
				eq(setting.teamId, teamId),
				eq(setting.key, CHAVE_OBRIGATORIOS),
				eq(setting.scopeType, 'global'),
				isNull(setting.scopeId)
			)
		)
		.limit(1);
	const valor = linha?.value;
	return Array.isArray(valor)
		? valor.filter((v): v is CampoPadrao => ehCampoPadrao(String(v)))
		: [];
}

export async function salvarObrigatoriosPadrao(
	banco: Database,
	teamId: string,
	campos: CampoPadrao[],
	porPersonId: string
): Promise<void> {
	const valor = [...new Set(campos)];
	const [existente] = await banco
		.select({ id: setting.id })
		.from(setting)
		.where(
			and(
				eq(setting.teamId, teamId),
				eq(setting.key, CHAVE_OBRIGATORIOS),
				eq(setting.scopeType, 'global'),
				isNull(setting.scopeId)
			)
		)
		.limit(1);

	if (existente) {
		await banco
			.update(setting)
			.set({ value: valor, updatedByPersonId: porPersonId, updatedAt: new Date() })
			.where(eq(setting.id, existente.id));
	} else {
		await banco.insert(setting).values({
			teamId,
			key: CHAVE_OBRIGATORIOS,
			value: valor,
			scopeType: 'global',
			scopeId: null,
			updatedByPersonId: porPersonId
		});
	}
}

export async function listarCampos(
	banco: Database,
	teamId: string,
	opcoes: { incluirArquivados?: boolean } = {}
): Promise<DefinicaoCampo[]> {
	return banco
		.select()
		.from(customFieldDef)
		.where(
			opcoes.incluirArquivados
				? eq(customFieldDef.teamId, teamId)
				: and(eq(customFieldDef.teamId, teamId), isNull(customFieldDef.archivedAt))
		)
		.orderBy(asc(customFieldDef.position), asc(customFieldDef.label));
}

export async function valoresDaPessoa(
	banco: Database,
	personId: string
): Promise<Map<string, unknown>> {
	const linhas = await banco
		.select({ fieldId: customFieldValue.fieldId, value: customFieldValue.value })
		.from(customFieldValue)
		.where(eq(customFieldValue.personId, personId));
	return new Map(linhas.map((l) => [l.fieldId, l.value]));
}

/** Gera a chave interna a partir do rótulo ("Igreja de origem" → `igreja_de_origem`). */
export function chaveDoRotulo(rotulo: string): string {
	const base = rotulo
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '_')
		.replace(/^_+|_+$/g, '')
		.slice(0, 40);
	const comLetra = /^[a-z]/.test(base) ? base : `c_${base}`;
	return comLetra.length >= 2 ? comLetra.slice(0, 40) : `${comLetra}_campo`;
}

export type ResultadoValor = { ok: true; valor: unknown } | { ok: false; erro: string };

/**
 * Normaliza o valor enviado para um campo. `null`, `undefined` e texto vazio
 * limpam o campo (`valor: null`).
 */
export function validarValorCampo(
	def: Pick<DefinicaoCampo, 'label' | 'fieldType' | 'options'>,
	entrada: unknown
): ResultadoValor {
	if (entrada === null || entrada === undefined) return { ok: true, valor: null };
	if (typeof entrada === 'string' && entrada.trim() === '') return { ok: true, valor: null };

	const rotulo = def.label;
	switch (def.fieldType as TipoCampo) {
		case 'texto': {
			if (typeof entrada !== 'string') return { ok: false, erro: `${rotulo}: informe um texto.` };
			const t = entrada.trim();
			if (t.length > 500) return { ok: false, erro: `${rotulo}: no máximo 500 caracteres.` };
			return { ok: true, valor: t };
		}
		case 'numero': {
			const n =
				typeof entrada === 'number'
					? entrada
					: typeof entrada === 'string'
						? Number(entrada.trim().replace(',', '.'))
						: Number.NaN;
			if (!Number.isFinite(n) || Math.abs(n) > 1e9) {
				return { ok: false, erro: `${rotulo}: informe um número válido.` };
			}
			return { ok: true, valor: n };
		}
		case 'selecao': {
			const opcoes = Array.isArray(def.options) ? (def.options as string[]) : [];
			if (typeof entrada !== 'string' || !opcoes.includes(entrada)) {
				return { ok: false, erro: `${rotulo}: escolha uma das opções.` };
			}
			return { ok: true, valor: entrada };
		}
		case 'booleano': {
			if (typeof entrada !== 'boolean')
				return { ok: false, erro: `${rotulo}: responda sim ou não.` };
			return { ok: true, valor: entrada };
		}
		case 'data': {
			if (typeof entrada !== 'string' || !dataValida(entrada.trim())) {
				return { ok: false, erro: `${rotulo}: informe uma data válida (AAAA-MM-DD).` };
			}
			return { ok: true, valor: entrada.trim() };
		}
		default:
			return { ok: false, erro: `${rotulo}: tipo de campo desconhecido.` };
	}
}

/** Data `YYYY-MM-DD` de calendário real (pode ser futura, ao contrário do nascimento). */
function dataValida(valor: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
	const [a, m, d] = valor.split('-').map(Number) as [number, number, number];
	const data = new Date(a, m - 1, d);
	return (
		data.getFullYear() === a &&
		data.getMonth() === m - 1 &&
		data.getDate() === d &&
		a >= 1900 &&
		a <= 2200
	);
}

export type Pendencia = { campo: string; rotulo: string; personalizado: boolean };

/**
 * O que falta preencher: campos padrão marcados como obrigatórios e campos
 * personalizados obrigatórios ativos. `restritoMenor` isenta o que a pessoa
 * nem pode ter (menor sem consentimento).
 */
export function calcularPendencias(args: {
	obrigatoriosPadrao: readonly CampoPadrao[];
	valoresPadrao: Partial<Record<CampoPadrao, unknown>>;
	campos: readonly DefinicaoCampo[];
	valores: ReadonlyMap<string, unknown>;
	restritoMenor: boolean;
}): Pendencia[] {
	const vazio = (v: unknown) => v === null || v === undefined || v === '';
	const pendencias: Pendencia[] = [];

	for (const c of CAMPOS_PADRAO) {
		if (!args.obrigatoriosPadrao.includes(c.key)) continue;
		if (args.restritoMenor && PADRAO_RESTRITOS_MENOR.includes(c.key)) continue;
		if (vazio(args.valoresPadrao[c.key])) {
			pendencias.push({ campo: c.key, rotulo: c.rotulo, personalizado: false });
		}
	}

	if (!args.restritoMenor) {
		for (const d of args.campos) {
			if (!d.required || d.archivedAt) continue;
			if (vazio(args.valores.get(d.id))) {
				pendencias.push({ campo: d.id, rotulo: d.label, personalizado: true });
			}
		}
	}

	return pendencias;
}
