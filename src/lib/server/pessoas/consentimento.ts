import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { Database } from '../db';
import {
	consent,
	customFieldValue,
	fileAsset,
	invite,
	personAttribute,
	personProfile,
	userAccount
} from '../db/schema';
import { MAIORIDADE, idadeEm } from './menores';

/**
 * Consentimento LGPD (ADR 0003, RN-30 a RN-35) — Onda 3.
 *
 * A tabela `consent` é append-only: cada linha é um ato (conceder ou revogar)
 * e o estado vigente de um tipo é a linha mais recente dele.
 *
 *   - `dados_cadastrais` — tira o menor do cadastro mínimo (RN-30): contato,
 *     família, observações, atributos e campos personalizados.
 *   - `foto` — foto de perfil (RN-31). Vale para todos (RNF-09).
 *   - `compartilhamento_externo` — nome do menor em textos para WhatsApp.
 *     Contato e foto de menor NUNCA vão, mesmo com consentimento (RN-33).
 *   - `uso_ia` — o menor entra (pseudonimizado) nas análises da IA.
 *
 * RN-35: o consentimento dado pelo responsável não migra quando a pessoa
 * completa 18 anos — deixa de valer e o sistema sinaliza a recoleta.
 */

export const TIPOS_CONSENTIMENTO = [
	'dados_cadastrais',
	'foto',
	'compartilhamento_externo',
	'uso_ia'
] as const;
export type TipoConsentimento = (typeof TIPOS_CONSENTIMENTO)[number];

export const ROTULO_CONSENTIMENTO: Record<TipoConsentimento, string> = {
	dados_cadastrais: 'Dados cadastrais (contato, família, observações)',
	foto: 'Foto de perfil',
	compartilhamento_externo: 'Nome em mensagens compartilhadas (WhatsApp)',
	uso_ia: 'Uso nas análises do assistente de IA'
};

export function ehTipoConsentimento(valor: string): valor is TipoConsentimento {
	return (TIPOS_CONSENTIMENTO as readonly string[]).includes(valor);
}

export type LinhaConsentimento = typeof consent.$inferSelect;

export type EstadoConsentimento = {
	kind: TipoConsentimento;
	vigente: boolean;
	/** Último ato registrado, se houver. */
	ultimo: LinhaConsentimento | null;
	/** RN-35: dado pelo responsável e a pessoa já é maior — precisa recolher com o titular. */
	recoletar: boolean;
};

function ehMaior(nascimento: string | null, hoje: Date): boolean {
	return nascimento !== null && idadeEm(nascimento, hoje) >= MAIORIDADE;
}

/**
 * Estado de cada tipo a partir do histórico (qualquer ordem).
 * `nascimento` decide a RN-35.
 */
export function estadoDosConsentimentos(
	historico: readonly LinhaConsentimento[],
	nascimento: string | null,
	hoje: Date = new Date()
): EstadoConsentimento[] {
	const maior = ehMaior(nascimento, hoje);
	return TIPOS_CONSENTIMENTO.map((kind) => {
		const ultimo =
			[...historico]
				.filter((h) => h.kind === kind)
				.sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())[0] ?? null;
		const concedido = ultimo?.action === 'concedido';
		const parentalVencido = concedido && maior && ultimo?.grantedBy === 'responsavel';
		return {
			kind,
			vigente: concedido && !parentalVencido,
			ultimo,
			recoletar: Boolean(parentalVencido)
		};
	});
}

export async function historicoDeConsentimento(
	banco: Database,
	personId: string
): Promise<LinhaConsentimento[]> {
	return banco
		.select()
		.from(consent)
		.where(eq(consent.personId, personId))
		.orderBy(desc(consent.occurredAt));
}

/** Tipos de consentimento vigentes da pessoa. */
export async function consentimentosVigentes(
	banco: Database,
	personId: string,
	nascimento: string | null,
	hoje: Date = new Date()
): Promise<Set<TipoConsentimento>> {
	const historico = await historicoDeConsentimento(banco, personId);
	return new Set(
		estadoDosConsentimentos(historico, nascimento, hoje)
			.filter((e) => e.vigente)
			.map((e) => e.kind)
	);
}

/** O mesmo, para várias pessoas de uma vez (uma consulta). */
export async function consentimentosVigentesDe(
	banco: Database,
	pessoas: ReadonlyArray<{ id: string; birthDate: string | null }>,
	hoje: Date = new Date()
): Promise<Map<string, Set<TipoConsentimento>>> {
	const resultado = new Map<string, Set<TipoConsentimento>>();
	if (pessoas.length === 0) return resultado;

	const linhas = await banco
		.select()
		.from(consent)
		.where(
			inArray(
				consent.personId,
				pessoas.map((p) => p.id)
			)
		);

	for (const p of pessoas) {
		const daPessoa = linhas.filter((l) => l.personId === p.id);
		resultado.set(
			p.id,
			new Set(
				estadoDosConsentimentos(daPessoa, p.birthDate, hoje)
					.filter((e) => e.vigente)
					.map((e) => e.kind)
			)
		);
	}
	return resultado;
}

/** Iniciais ("João da Silva" → "J. S."): como um menor sem consentimento aparece em texto externo. */
export function iniciais(nome: string): string {
	return nome
		.split(/\s+/)
		.filter((p) => p.length > 2 || /^[A-ZÀ-Ý]/.test(p))
		.map((p) => `${p[0]!.toUpperCase()}.`)
		.join(' ');
}

/**
 * Nome como vai para um texto compartilhado fora do app (WhatsApp). Menor sem
 * consentimento `compartilhamento_externo` vigente aparece só pelas iniciais.
 */
export function nomeParaCompartilhar(
	nome: string,
	nascimento: string | null,
	vigentes: ReadonlySet<string> | undefined,
	hoje: Date = new Date()
): string {
	const menor = nascimento !== null && idadeEm(nascimento, hoje) < MAIORIDADE;
	if (!menor || vigentes?.has('compartilhamento_externo')) return nome;
	return iniciais(nome) || 'Participante';
}

/**
 * Nomes que mudam ao sair do app (`nomeParaCompartilhar`), por pessoa. Só traz
 * os menores sem consentimento vigente: os demais vão com o próprio nome.
 */
export async function nomesRestritos(
	banco: Database,
	pessoas: ReadonlyArray<{ id: string; nome: string; nascimento: string | null }>
): Promise<Map<string, string>> {
	const menores = pessoas.filter(
		(p) => p.nascimento !== null && idadeEm(p.nascimento) < MAIORIDADE
	);
	const vigentes = await consentimentosVigentesDe(
		banco,
		menores.map((p) => ({ id: p.id, birthDate: p.nascimento }))
	);
	const restritos = new Map<string, string>();
	for (const p of menores) {
		const nome = nomeParaCompartilhar(p.nome, p.nascimento, vigentes.get(p.id));
		if (nome !== p.nome) restritos.set(p.id, nome);
	}
	return restritos;
}

export type DadosRemovidos = {
	perfil: string[];
	fotos: number;
	atributos: boolean;
	camposPersonalizados: number;
	contaDeAcesso: boolean;
	convitesRevogados: number;
};

const CAMPOS_PERFIL_CADASTRAIS = {
	phone: 'telefone',
	whatsapp: 'whatsapp',
	email: 'email',
	relationshipStatus: 'relacionamento',
	siblings: 'irmaos',
	familyTies: 'vinculosFamiliares',
	notes: 'observacoes',
	photoUrl: 'foto',
	// Cadastro pelo link: região e respostas sobre a pessoa. O contato do
	// responsável NÃO entra: é do adulto que responde pelo menor.
	cep: 'cep',
	bairro: 'bairro',
	cidade: 'cidade',
	uf: 'uf',
	comoConheceu: 'comoConheceu',
	convidadoPor: 'convidadoPor',
	diasDisponiveis: 'diasDisponiveis',
	turnosDisponiveis: 'turnosDisponiveis',
	temConducao: 'temConducao',
	podeDarCarona: 'podeDarCarona',
	talentos: 'talentos'
} as const;

/**
 * RN-34: a revogação REMOVE o dado, não apenas oculta. Roda dentro da mesma
 * transação que grava a linha de revogação — ou tudo acontece, ou nada.
 *
 * Integridade: só apaga o que não tem histórico append-only apontando para
 * ele (arquivos de foto, atributos, valores de campos). Presença, RSVP e
 * históricos de jornada ficam — são o "nome e presença" do cadastro mínimo.
 *
 * `menor` decide se a conta de acesso cai junto ao revogar `dados_cadastrais`:
 * menor sem consentimento não tem login (o contato de login é dado cadastral).
 */
export async function removerDadosCobertos(
	tx: Database,
	args: { personId: string; kind: TipoConsentimento; menor: boolean }
): Promise<DadosRemovidos> {
	const removidos: DadosRemovidos = {
		perfil: [],
		fotos: 0,
		atributos: false,
		camposPersonalizados: 0,
		contaDeAcesso: false,
		convitesRevogados: 0
	};

	if (args.kind !== 'foto' && args.kind !== 'dados_cadastrais') return removidos;

	const [perfil] = await tx
		.select()
		.from(personProfile)
		.where(eq(personProfile.personId, args.personId))
		.limit(1);

	const colunas: (keyof typeof CAMPOS_PERFIL_CADASTRAIS)[] =
		args.kind === 'foto'
			? ['photoUrl']
			: (Object.keys(CAMPOS_PERFIL_CADASTRAIS) as (keyof typeof CAMPOS_PERFIL_CADASTRAIS)[]);

	if (perfil) {
		const limpar: Partial<typeof personProfile.$inferInsert> = {};
		for (const c of colunas) {
			if (perfil[c] !== null) {
				limpar[c] = null;
				removidos.perfil.push(CAMPOS_PERFIL_CADASTRAIS[c]);
			}
		}
		if (Object.keys(limpar).length > 0) {
			await tx
				.update(personProfile)
				.set({ ...limpar, updatedAt: new Date() })
				.where(eq(personProfile.id, perfil.id));
		}
	}

	const fotos = await tx
		.delete(fileAsset)
		.where(and(eq(fileAsset.ownerPersonId, args.personId), eq(fileAsset.scope, 'perfil_foto')))
		.returning({ id: fileAsset.id });
	removidos.fotos = fotos.length;

	if (args.kind === 'foto') return removidos;

	const atributos = await tx
		.delete(personAttribute)
		.where(eq(personAttribute.personId, args.personId))
		.returning({ id: personAttribute.id });
	removidos.atributos = atributos.length > 0;

	const campos = await tx
		.delete(customFieldValue)
		.where(eq(customFieldValue.personId, args.personId))
		.returning({ id: customFieldValue.id });
	removidos.camposPersonalizados = campos.length;

	if (args.menor) {
		// A conta guarda o contato de login; as sessões caem em cascata.
		const contas = await tx
			.delete(userAccount)
			.where(eq(userAccount.personId, args.personId))
			.returning({ id: userAccount.id });
		removidos.contaDeAcesso = contas.length > 0;

		const convites = await tx
			.update(invite)
			.set({ revokedAt: new Date() })
			.where(
				and(eq(invite.personId, args.personId), isNull(invite.usedAt), isNull(invite.revokedAt))
			)
			.returning({ id: invite.id });
		removidos.convitesRevogados = convites.length;
	}

	return removidos;
}
