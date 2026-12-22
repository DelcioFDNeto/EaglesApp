import { and, eq, inArray, isNotNull, notInArray } from 'drizzle-orm';
import { flagAtiva } from '$lib/server/auth/middleware';
import type { Database } from '$server/db';
import { escala, eventRegistration, userAccount, type event } from '$server/db/schema';
import { cancelarEnviosQueComecamCom } from '$server/notificacoes/fila';
import { notificarPessoa, refazerLembretes } from '$server/notificacoes/motor';
import {
	avisoDaMudanca,
	mudouInicio,
	mudouLocal,
	type MudancaDoEncontro
} from '$shared/recados-do-encontro';
import { carregarEquipeAtiva, convidadosDoEncontro } from './convidados';
import { carregarPublicos } from './publico';
import { eventoEncerrado } from './regras';

/**
 * Cancelar, reativar ou mudar o início ou o local de um encontro avisa quem precisa saber e
 * devolve a mudança, para a tela montar o recado do grupo.
 */

type Encontro = Pick<
	typeof event.$inferSelect,
	| 'id'
	| 'title'
	| 'startsAt'
	| 'endsAt'
	| 'location'
	| 'locationUrl'
	| 'status'
	| 'cancelReason'
	| 'rsvpEnabled'
	| 'audienceScope'
>;
/** Um encontro como estava e como ficou. */
type Alteracao = { antes: Encontro; depois: Encontro };

/** Quanto dura o silêncio padrão (22h às 7h): mais perto que isso, o aviso não espera. */
const EM_CIMA_DA_HORA_MS = 9 * 3_600_000;

const lugar = (e: Encontro) => ({ local: e.location, mapa: e.locationUrl });

function tipoDaMudanca({ antes, depois }: Alteracao): MudancaDoEncontro['tipo'] | null {
	const estavaCancelado = antes.status === 'cancelled';
	if (depois.status === 'cancelled') return estavaCancelado ? null : 'cancelado';
	if (estavaCancelado) return 'reativado';
	return mudouInicio(antes.startsAt, depois.startsAt) || mudouLocal(lugar(antes), lugar(depois))
		? 'alterado'
		: null;
}

const acabou = (e: Encontro, agora: Date) => e.status === 'completed' || eventoEncerrado(e, agora);

/**
 * `alteracoes` vem em ordem de início: o encontro mudado e, em "este e os próximos", os
 * seguintes. É um aviso só, do primeiro que ainda vai acontecer. `null` quando nada do que mudou
 * interessa a quem vai.
 */
export async function avisarMudanca(
	banco: Database,
	params: { teamId: string; autorId: string; alteracoes: Alteracao[]; agora: Date }
): Promise<MudancaDoEncontro | null> {
	const { alteracoes, agora } = params;
	const interessam = alteracoes.filter((a) => tipoDaMudanca(a) && !acabou(a.depois, agora));
	const primeira = interessam[0];
	const tipo = primeira && tipoDaMudanca(primeira);
	const mudanca: MudancaDoEncontro | null = tipo
		? {
				eventoId: primeira.depois.id,
				tipo,
				titulo: primeira.depois.title,
				antes: { inicio: primeira.antes.startsAt, ...lugar(primeira.antes) },
				depois: { inicio: primeira.depois.startsAt, ...lugar(primeira.depois) },
				motivo: primeira.depois.cancelReason,
				seguintes: interessam.length - 1,
				recebeRespostas: primeira.depois.rsvpEnabled && tipo !== 'cancelado',
				avisados: 0,
				semAcesso: 0
			}
		: null;

	try {
		await refazerLembretes(
			banco,
			alteracoes
				.filter((a) => mudouInicio(a.antes.startsAt, a.depois.startsAt))
				.map((a) => a.depois),
			agora
		);
		if (mudanca) {
			Object.assign(mudanca, await avisarPessoas(banco, params, mudanca, interessam));
		}
	} catch (erro) {
		// O encontro já está salvo: a tela mostra o recado do grupo e diz que o app não avisou.
		console.error('[EVENTOS] falha ao avisar a mudança:', erro);
	}
	return mudanca;
}

/**
 * Avisa e conta. Quem ainda não tem acesso ao app entra como nos lembretes (o WhatsApp direto pode
 * alcançar), mas não conta como avisado: quem lidera decide por esse número.
 */
async function avisarPessoas(
	banco: Database,
	{ teamId, autorId, agora }: { teamId: string; autorId: string; agora: Date },
	mudanca: MudancaDoEncontro,
	alteracoes: Alteracao[]
): Promise<Pick<MudancaDoEncontro, 'avisados' | 'semAcesso'>> {
	if (!(await flagAtiva(banco, teamId, 'notificacoes_ativas'))) {
		return { avisados: null, semAcesso: 0 };
	}

	const destinatarios = await quemPrecisaSaber(banco, teamId, mudanca, alteracoes);
	destinatarios.delete(autorId);
	const contas = await banco
		.select({ personId: userAccount.personId })
		.from(userAccount)
		.where(
			and(
				inArray(userAccount.personId, [...destinatarios.keys()]),
				isNotNull(userAccount.passwordHash)
			)
		);
	const comAcesso = new Set(contas.map((c) => c.personId));

	const { antes, depois } = alteracoes[0]!;
	const ignorarSilencio = [antes, depois].some(
		(e) => !eventoEncerrado(e, agora) && e.startsAt.getTime() - agora.getTime() < EM_CIMA_DA_HORA_MS
	);

	// Mudou de novo antes de o aviso anterior sair: no celular chega só o último.
	const chave = `mudanca:${mudanca.eventoId}:`;
	await cancelarEnviosQueComecamCom(banco, teamId, chave);

	const { titulo, corpo } = avisoDaMudanca(mudanca);
	let avisados = 0;
	for (const [personId, kind] of destinatarios) {
		const { criada } = await notificarPessoa(banco, {
			teamId,
			personId,
			kind,
			title: titulo,
			body: corpo,
			href: `/eventos/${mudanca.eventoId}`,
			dedupeKey: `${chave}${agora.getTime()}`,
			ignorarSilencio,
			agora,
			flagJaVerificada: true
		});
		if (criada && comAcesso.has(personId)) avisados++;
	}
	return { avisados, semAcesso: destinatarios.size - comAcesso.size };
}

/**
 * O público, quem respondeu e quem está na escala, cada um com o tipo de aviso que decide a
 * preferência que vale para ele. No cancelamento, quem já não ia a nenhum dos encontros fica de
 * fora, a não ser que esteja na escala.
 */
async function quemPrecisaSaber(
	banco: Database,
	teamId: string,
	{ tipo }: MudancaDoEncontro,
	alteracoes: Alteracao[]
): Promise<Map<string, 'evento' | 'escala'>> {
	const encontros = alteracoes.map((a) => a.depois);
	const ids = encontros.map((e) => e.id);
	const [equipe, publicos, respostas, itensDaEscala] = await Promise.all([
		carregarEquipeAtiva(banco, teamId),
		carregarPublicos(banco, encontros),
		banco
			.select({ personId: eventRegistration.personId, option: eventRegistration.option })
			.from(eventRegistration)
			.where(inArray(eventRegistration.eventId, ids)),
		banco
			.select({ personId: escala.personId })
			.from(escala)
			.where(
				and(
					inArray(escala.eventId, ids),
					// Quem só está numa proposta ainda não foi escalado (RN-18).
					notInArray(escala.status, ['trocada', 'proposta']),
					isNotNull(escala.personId)
				)
			)
	]);

	const pessoas = new Map<string, 'evento' | 'escala'>();
	for (const publico of publicos.values()) {
		for (const id of convidadosDoEncontro(equipe, publico)) pessoas.set(id, 'evento');
	}
	const naoIa = new Map<string, number>();
	for (const r of respostas) {
		pessoas.set(r.personId, 'evento');
		if (r.option === 'nao_vou') naoIa.set(r.personId, (naoIa.get(r.personId) ?? 0) + 1);
	}
	if (tipo === 'cancelado') {
		for (const [id, vezes] of naoIa) if (vezes === ids.length) pessoas.delete(id);
	}
	for (const { personId } of itensDaEscala) if (personId) pessoas.set(personId, 'escala');

	const ativas = new Set(equipe.todosIds);
	for (const id of pessoas.keys()) if (!ativas.has(id)) pessoas.delete(id);
	return pessoas;
}
