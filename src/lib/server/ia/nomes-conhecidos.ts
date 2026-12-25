/**
 * Os nomes que o app conhece, para nenhum ir à IA (ADR 0003): quem está na equipe ou saiu dela e
 * quem é só citado nela, como o responsável de um menor e a pessoa da fila de cadastro.
 */
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import type { Database } from '$server/db';
import {
	awardCategory,
	awardEdition,
	awardEntry,
	awardEntryMember,
	cadastroPendente,
	cadastroRecebido,
	consent,
	escala,
	event,
	liderHall,
	person,
	personProfile
} from '$server/db/schema';
import type { RespostasFicha } from '$server/cadastro/ficha';
import { NOME_CADASTRO_ANONIMIZADO } from '$server/pessoas/copias';
import { nascimentoQueVale } from '$server/pessoas/nascimento';
import { semAcento } from './grafia';
import type { PessoaConhecida } from './pseudonimos';

export async function nomesConhecidos(banco: Database, teamId: string): Promise<PessoaConhecida[]> {
	const [equipe, autorizacoes, pedidos, fichas, naEscala, premiados, noMural] = await Promise.all([
		banco
			.select({
				id: person.id,
				nome: person.fullName,
				nascimento: nascimentoQueVale,
				apelido: personProfile.apelido,
				responsavel: personProfile.responsavelNome,
				convidadoPor: personProfile.convidadoPor,
				irmaos: personProfile.siblings,
				familia: personProfile.familyTies
			})
			.from(person)
			.leftJoin(personProfile, eq(personProfile.personId, person.id))
			.where(and(eq(person.teamId, teamId), isNull(person.anonymizedAt))),
		banco
			.selectDistinct({ responsavel: consent.guardianName })
			.from(consent)
			.innerJoin(person, eq(person.id, consent.personId))
			.where(and(eq(person.teamId, teamId), isNotNull(consent.guardianName))),
		banco.select({ nome: cadastroPendente.nome }).from(cadastroPendente),
		banco
			.select({
				nome: cadastroRecebido.nome,
				nascimento: cadastroRecebido.nascimento,
				status: cadastroRecebido.status,
				respostas: cadastroRecebido.respostas
			})
			.from(cadastroRecebido)
			.where(eq(cadastroRecebido.teamId, teamId)),
		banco
			.selectDistinct({ nome: escala.nomeLivre })
			.from(escala)
			.innerJoin(event, eq(event.id, escala.eventId))
			.where(and(eq(event.teamId, teamId), isNotNull(escala.nomeLivre))),
		banco
			.selectDistinct({ nome: awardEntryMember.typedName })
			.from(awardEntryMember)
			.innerJoin(awardEntry, eq(awardEntry.id, awardEntryMember.entryId))
			.innerJoin(awardCategory, eq(awardCategory.id, awardEntry.categoryId))
			.innerJoin(awardEdition, eq(awardEdition.id, awardCategory.editionId))
			.where(and(eq(awardEdition.teamId, teamId), isNotNull(awardEntryMember.typedName))),
		banco
			.select({ nome: liderHall.nome })
			.from(liderHall)
			.where(and(eq(liderHall.teamId, teamId), isNotNull(liderHall.nome)))
	]);

	const respostas = fichas.map((f) => (f.respostas ?? {}) as Partial<RespostasFicha>);
	const deFora: Citado[] = [
		...fichas.map(({ nome, nascimento, status }, i) => {
			const apelido = respostas[i]!.apelido;
			if (status !== 'descartado') return { nome, nascimento, apelido };
			// Pode ser brincadeira: ficha de "Igreja" não faz a palavra virar código.
			return { nome: /\s/.test(nome.trim()) ? nome : null, nascimento, digitado: true };
		}),
		...pedidos,
		...[
			...equipe.map((x) => x.responsavel),
			...autorizacoes.map((x) => x.responsavel),
			...respostas.map((x) => x.responsavel?.nome)
		].map((nome) => ({ nome: semParentesco(nome) })),
		...[...naEscala, ...premiados, ...noMural].map(({ nome }) => ({ nome, digitado: true })),
		...[
			...equipe.flatMap((x) => [x.convidadoPor, x.irmaos, x.familia]),
			...respostas.map((x) => x.convidadoPor)
		]
			.flatMap(nomesNoTexto)
			.map((nome) => ({ nome, digitado: true }))
	];

	const conhecidos: PessoaConhecida[] = equipe.map(({ id, nome, nascimento, apelido }) => ({
		id,
		nome,
		nascimento,
		apelido
	}));
	const vistos = new Set([...equipe.map((x) => chave(x.nome)), chave(NOME_CADASTRO_ANONIMIZADO)]);
	// O mesmo nome em dois lugares: primeiro o do cadastro, que diz mais.
	deFora.sort((a, b) => Number(a.digitado ?? false) - Number(b.digitado ?? false));
	for (const { nome, nascimento = null, apelido = null, digitado } of deFora) {
		const id = chave(nome ?? '');
		if (!id || vistos.has(id)) continue;
		vistos.add(id);
		conhecidos.push({
			id: `fora:${id}`,
			nome: nome!.trim(),
			nascimento,
			apelido,
			deFora: true,
			...(digitado && { digitado: true as const })
		});
	}
	return conhecidos;
}

type Citado = {
	nome: string | null | undefined;
	nascimento?: string | null;
	apelido?: string | null;
	digitado?: boolean;
};

const chave = (nome: string) => semAcento(nome).trim().replace(/\s+/g, ' ');

/** "Beltrana Rocha (mãe)" → "Beltrana Rocha": "mãe" é de todo mundo. */
const PARENTESCO =
	/\([^)]*\)|(?<!\p{L})(?:m[ãa]e|pai|av[óôo]|ti[ao]|irm[ãa]o?|madrasta|padrasto|respons[áa]vel)(?!\p{L})\s*[:,-]?/giu;
const semParentesco = (nome: string | null | undefined) => nome?.replace(PARENTESCO, ' ').trim();

/** Duas ou mais palavras seguidas com inicial maiúscula: "foi a Beltrana Rocha, da escola". */
const NOME_NO_TEXTO = /\p{Lu}\p{L}+(?:\s+(?:(?:d[aeo]s?|del)\s+)?\p{Lu}\p{L}+)+/gu;
/** Também têm maiúscula e não são gente. */
const NAO_E_GENTE =
	/^(?:igreja|assembleia|comunidade|ministerio|congregacao|celula|rede|escola|colegio|faculdade|universidade|instituto|grupo|pequeno|equipe|projeto|retiro|acampamento|congresso|culto|outside|eagles|bairro|cidade|rua|avenida|sao|santa|espirito santo|jesus cristo|cristo jesus|senhor jesus|deus)(?!\p{L})/u;
const nomesNoTexto = (texto: string | null | undefined): string[] =>
	(texto?.match(NOME_NO_TEXTO) ?? []).filter((nome) => !NAO_E_GENTE.test(chave(nome)));
