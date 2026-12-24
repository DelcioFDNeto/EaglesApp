import { and, eq, inArray, isNotNull, min, ne, sql } from 'drizzle-orm';
import type { Database } from '$server/db';
import {
	conquista,
	escala,
	event,
	eventoMidia,
	eventRegistration,
	fileAsset,
	personAttribute,
	personProfile,
	presence,
	pushSubscription,
	tarefa
} from '$server/db/schema';
import { dataLocal } from '$server/eventos/recorrencia';
import { encontrosServidos } from '$server/responsabilidades/servico';
import type { MarcaDoAparelho } from '$shared/conquistas';
import type { Regra } from '$shared/emblemas';

/** Uma vez que a pessoa fez o que a regra pede; `em` é nulo quando ninguém anotou o dia. */
type Vez = { personId: string; em: Date | null };
type Pedido = { banco: Database; teamId: string; pessoas: string[]; agora: Date };
type Consulta = (p: Pedido) => Promise<Vez[]>;

const marcada =
	(chave: MarcaDoAparelho): Consulta =>
	({ banco, pessoas }) =>
		banco
			.select({ personId: conquista.personId, em: conquista.conquistadaEm })
			.from(conquista)
			.where(and(inArray(conquista.personId, pessoas), eq(conquista.chave, chave)));

const foto: Consulta = ({ banco, pessoas }) =>
	banco
		.select({ personId: personProfile.personId, em: fileAsset.createdAt })
		.from(personProfile)
		.leftJoin(fileAsset, sql`${personProfile.photoUrl} = '/api/arquivos/' || ${fileAsset.id}::text`)
		.where(and(inArray(personProfile.personId, pessoas), ne(personProfile.photoUrl, '')));

/** Qualquer resposta vale: o emblema é por avisar, não por poder ir. */
const respostas: Consulta = async (p) => {
	const [respondidas, antigas] = await Promise.all([
		p.banco
			.select({ personId: eventRegistration.personId, em: eventRegistration.createdAt })
			.from(eventRegistration)
			.where(inArray(eventRegistration.personId, p.pessoas)),
		// O encontro pode ter sido apagado, e a resposta vai junto com ele.
		marcada('presenca')(p)
	]);
	const comResposta = new Set(respondidas.map((r) => r.personId));
	return [...respondidas, ...antigas.filter((a) => !comResposta.has(a.personId))];
};

const alertas: Consulta = ({ banco, pessoas }) =>
	banco
		.select({ personId: pushSubscription.personId, em: min(pushSubscription.createdAt) })
		.from(pushSubscription)
		.where(inArray(pushSubscription.personId, pessoas))
		.groupBy(pushSubscription.personId);

/** O cartão dos primeiros passos completo, ou os quatro feitos por conta própria. */
const chegada: Consulta = async (p) => {
	const [completou, ...passos] = await Promise.all(
		[marcada('chegada'), foto, respostas, marcada('instalou'), alertas].map(async (consulta) =>
			primeiraVez(await consulta(p))
		)
	);
	return p.pessoas.flatMap((personId) => {
		if (completou!.has(personId)) return { personId, em: completou!.get(personId)! };
		if (!passos.every((passo) => passo.has(personId))) return [];
		return { personId, em: ultimoDia(passos.map((passo) => passo.get(personId)!)) };
	});
};

const fichaDraft: Consulta = async (p) => {
	const [marcadas, cheias] = await Promise.all([
		marcada('ficha-draft')(p),
		p.banco
			.select({ personId: personAttribute.personId, em: personAttribute.updatedAt })
			.from(personAttribute)
			.where(
				and(
					inArray(personAttribute.personId, p.pessoas),
					isNotNull(personAttribute.heightCm),
					isNotNull(personAttribute.weightTenthsKg),
					isNotNull(personAttribute.dominantSide),
					isNotNull(personAttribute.shirtSize)
				)
			)
	]);
	const jaMarcadas = new Set(marcadas.map((m) => m.personId));
	return [...marcadas, ...cheias.filter((c) => !jaMarcadas.has(c.personId))];
};

const presencas: Consulta = ({ banco, teamId, pessoas }) =>
	banco
		.select({ personId: presence.personId, em: event.startsAt })
		.from(presence)
		.innerJoin(event, eq(event.id, presence.eventId))
		.where(
			and(
				inArray(presence.personId, pessoas),
				inArray(presence.status, ['present', 'late']),
				eq(event.teamId, teamId),
				ne(event.status, 'cancelled')
			)
		);

const servicos: Consulta = async ({ banco, teamId, pessoas, agora }) => {
	const encontros = await encontrosServidos(
		banco,
		teamId,
		{ ate: agora },
		inArray(escala.personId, pessoas)
	);
	return encontros.map((e) => ({ personId: e.personId!, em: e.inicio }));
};

/** Conta o encontro, não a foto. */
const momentos: Consulta = async ({ banco, pessoas }) => {
	const linhas = await banco
		.select({ personId: eventoMidia.enviadoPorPersonId, em: min(eventoMidia.createdAt) })
		.from(eventoMidia)
		.where(
			and(inArray(eventoMidia.enviadoPorPersonId, pessoas), eq(eventoMidia.situacao, 'pronta'))
		)
		.groupBy(eventoMidia.enviadoPorPersonId, eventoMidia.eventId);
	return linhas.map(({ personId, em }) => ({ personId: personId!, em }));
};

const tarefas: Consulta = async ({ banco, teamId, pessoas }) => {
	const linhas = await banco
		.select({ personId: tarefa.responsavelPersonId, em: tarefa.concluidaEm })
		.from(tarefa)
		.where(
			and(
				eq(tarefa.teamId, teamId),
				inArray(tarefa.responsavelPersonId, pessoas),
				eq(tarefa.status, 'concluida')
			)
		);
	return linhas.map(({ personId, em }) => ({ personId: personId!, em }));
};

/** O cadastro só guarda o ano em que a pessoa entrou: um para cada ano que virou. */
const anos: Consulta = async ({ banco, pessoas, agora }) => {
	const esteAno = Number(dataLocal(agora).slice(0, 4));
	const linhas = await banco
		.select({ personId: personProfile.personId, entrou: personProfile.entradaAno })
		.from(personProfile)
		.where(and(inArray(personProfile.personId, pessoas), isNotNull(personProfile.entradaAno)));
	return linhas.flatMap(({ personId, entrou }) =>
		Array.from({ length: Math.max(0, esteAno - entrou!) }, () => ({ personId, em: null }))
	);
};

const CONSULTAS: Record<Regra, Consulta> = {
	foto,
	respostas,
	instalou: marcada('instalou'),
	alertas,
	chegada,
	tour: marcada('tour'),
	'ficha-draft': fichaDraft,
	'app-pronto': marcada('primeiros-passos'),
	presencas,
	servicos,
	momentos,
	tarefas,
	anos
};

/** As vezes de cada pessoa, da primeira à última; as sem dia vêm antes, porque ninguém sabe quando foi. */
export async function vezesDaRegra(
	regra: Regra,
	pedido: Pedido
): Promise<Map<string, Array<Date | null>>> {
	const porPessoa = new Map<string, Array<Date | null>>();
	for (const { personId, em } of await CONSULTAS[regra](pedido)) {
		const vezes = porPessoa.get(personId);
		if (vezes) vezes.push(em);
		else porPessoa.set(personId, [em]);
	}
	for (const vezes of porPessoa.values())
		vezes.sort((a, b) => (a?.getTime() ?? 0) - (b?.getTime() ?? 0));
	return porPessoa;
}

function primeiraVez(vezes: Vez[]): Map<string, Date | null> {
	const primeira = new Map<string, Date | null>();
	for (const { personId, em } of vezes) {
		const antes = primeira.get(personId);
		if (antes === undefined || (antes && em && em < antes)) primeira.set(personId, em);
	}
	return primeira;
}

/** O dia do último passo, ou nulo se algum deles não tem dia. */
const ultimoDia = (dias: Array<Date | null>) =>
	dias.reduce((a, b) => (a && b ? (a > b ? a : b) : null));
