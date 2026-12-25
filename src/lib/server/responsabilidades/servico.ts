import { and, desc, eq, ne, not, or, sql, type SQL } from 'drizzle-orm';
import type { Database } from '$server/db';
import {
	escala,
	event as eventTable,
	eventRegistration,
	featureFlag,
	presence,
	responsabilidade as responsabilidadeTable
} from '$server/db/schema';
import { terminouAntesDe } from '$server/eventos/regras';
import { intervaloDoDiaSaoPaulo, notificarPessoa } from '$server/notificacoes/motor';
import { carregarPessoasAtivasDaEquipe } from '$server/pessoas/ativas';
import { can, type Actor } from '$server/policy/policy';
import type { Servico } from '$shared/escala';
import { naoVaiFazer, presencaDeQuemEstaNaEscala } from './resposta';

/** Onde a pessoa serviu: o obrigado depois do encontro e o histórico do perfil, que só ela vê. */

const DIA_MS = 86_400_000;
/** Por quantos dias o Início agradece. */
const DIAS_DE_OBRIGADO = 7;
/** Encontros no perfil. Os mais antigos continuam em Escalas. */
const MAX_NO_PERFIL = 50;

/** Numa chamada feita, quem não está marcado não veio, como na Frequência. Sem chamada, vale a escala. */
const veioOuSemChamada = sql`coalesce((
	select bool_or(${presence.personId} = ${escala.personId} and ${presence.status} in ('present', 'late'))
	from ${presence} where ${presence.eventId} = ${escala.eventId}
), true)`;

/**
 * Mais estrito que o rodízio (`quemJaServiu`), que só evita repetir gente: aqui, agradecer a quem não
 * serviu seria pior do que não dizer nada. O "Cumprida" da liderança decide.
 */
const serviu = or(
	eq(escala.status, 'cumprida'),
	and(eq(escala.status, 'confirmada'), not(naoVaiFazer), veioOuSemChamada)
);

/** Os encontros que terminaram no período, um por pessoa que serviu, do mais recente ao mais antigo. */
export function encontrosServidos(
	banco: Database,
	teamId: string,
	{ desde, ate }: { desde?: Date; ate: Date },
	quem?: SQL
) {
	return banco
		.select({
			personId: escala.personId,
			eventoId: eventTable.id,
			titulo: eventTable.title,
			inicio: eventTable.startsAt,
			funcoes: sql<
				string[]
			>`json_agg(${responsabilidadeTable.nome} order by ${escala.ordem}, ${responsabilidadeTable.nome})`
		})
		.from(escala)
		.innerJoin(eventTable, eq(eventTable.id, escala.eventId))
		.innerJoin(responsabilidadeTable, eq(responsabilidadeTable.id, escala.responsabilidadeId))
		.leftJoin(eventRegistration, presencaDeQuemEstaNaEscala)
		.where(
			and(
				eq(eventTable.teamId, teamId),
				ne(eventTable.status, 'cancelled'),
				terminouAntesDe(ate),
				desde && not(terminouAntesDe(desde)),
				serviu,
				quem
			)
		)
		.groupBy(escala.personId, eventTable.id)
		.orderBy(desc(eventTable.startsAt), desc(eventTable.id));
}

async function daPropriaPessoa(
	banco: Database,
	{ personId, teamId }: Actor,
	periodo: { desde?: Date; ate: Date },
	limite: number
): Promise<Servico[]> {
	const encontros = await encontrosServidos(
		banco,
		teamId,
		periodo,
		eq(escala.personId, personId)
	).limit(limite);
	return encontros.map(({ eventoId, titulo, inicio, funcoes }) => ({
		eventoId,
		titulo,
		inicio: inicio.toISOString(),
		funcoes
	}));
}

const veAPropriaEscala = (actor: Actor) =>
	can(actor, 'responsibility.view', { personId: actor.personId });

/** O último encontro em que a pessoa serviu, enquanto o Início agradece. */
export async function obrigadoDaPessoa(
	banco: Database,
	actor: Actor,
	agora: Date
): Promise<Servico | null> {
	if (!veAPropriaEscala(actor)) return null;
	const desde = new Date(agora.getTime() - DIAS_DE_OBRIGADO * DIA_MS);
	const [ultimo] = await daPropriaPessoa(banco, actor, { desde, ate: agora }, 1);
	return ultimo ?? null;
}

export async function ondeServiu(banco: Database, actor: Actor): Promise<Servico[]> {
	return veAPropriaEscala(actor)
		? daPropriaPessoa(banco, actor, { ate: new Date() }, MAX_NO_PERFIL)
		: [];
}

/**
 * O aviso do dia seguinte, quando a chamada já foi feita: um por encontro, só no app e nos alertas do
 * aparelho. Quem serviu anteontem ainda recebe, para um dia de servidor parado não engolir o obrigado.
 */
export async function agradecerQuemServiu(
	banco: Database,
	agora: Date = new Date()
): Promise<number> {
	const { inicio: hoje } = intervaloDoDiaSaoPaulo(agora);
	const periodo = { desde: new Date(hoje.getTime() - 2 * DIA_MS), ate: hoje };
	const equipes = await banco
		.select({ teamId: featureFlag.teamId })
		.from(featureFlag)
		.where(and(eq(featureFlag.key, 'notificacoes_ativas'), eq(featureFlag.enabled, true)));

	let total = 0;
	for (const { teamId } of equipes) {
		const servidos = await encontrosServidos(banco, teamId, periodo);
		if (servidos.length === 0) continue;
		const ativas = new Set((await carregarPessoasAtivasDaEquipe(banco, teamId)).todosIds);
		for (const { personId, eventoId, titulo, funcoes } of servidos) {
			if (!personId || !ativas.has(personId)) continue;
			const { criada } = await notificarPessoa(banco, {
				teamId,
				personId,
				kind: 'escala',
				title: 'Obrigado por servir',
				body: `${titulo}: ${new Intl.ListFormat('pt-BR').format(funcoes)}.`,
				href: `/eventos/${eventoId}`,
				dedupeKey: `obrigado:${eventoId}`,
				recalculado: true,
				skipWhatsapp: true,
				flagJaVerificada: true,
				agora
			});
			if (criada) total++;
		}
	}
	return total;
}
