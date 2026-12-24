import { and, eq, isNotNull, isNull, lt, ne, or } from 'drizzle-orm';
import type { Database } from './db';
import {
	aiInteractionLog,
	aiSuggestion,
	cadastroPendente,
	cadastroRecebido,
	eventoMidia,
	fileAsset,
	senhaReset
} from './db/schema';
import { apagarArquivosOrfaos, apagarFotosSemUso } from './arquivos/fotos';
import { limparFotosGuardadas } from './arquivos/limpar-foto';
import { NOME_CADASTRO_ANONIMIZADO, apagarCopiasAntigas } from './pessoas/copias';
import { pruneSessions } from './auth/session';
import { pruneRateLimits } from './auth/ratelimit';
import { conferirTodasAsEquipes } from './emblemas/conferir';
import { conferirMidiasEmPreparo } from './midias/momentos';
import { iniciarFila, pararFila } from './notificacoes/fila';
import { gerarLembretesAniversario, gerarLembretesAutomaticos } from './notificacoes/motor';
import { horaEmSaoPaulo } from './notificacoes/silencio';
import { avisarQuemProcurar } from './presenca/acompanhamento';
import { agradecerQuemServiu } from './responsabilidades/servico';
import { estenderSeriesAtivas } from './eventos/recorrencia';

/**
 * Limpeza periódica da API.
 *
 * Sem isto, cinco coisas só cresciam enquanto a API estivesse no ar:
 *   - o mapa do rate limit em memória (uma entrada por IP e por e-mail
 *     tentado — um ataque de força bruta o faria crescer sem limite);
 *   - as tabelas de sessões e de links de redefinição de senha;
 *   - as fotos de perfil que ninguém usa mais;
 *   - os pedidos de acesso ("Solicitar acesso") e o nome em fichas descartadas
 *     com mais de 90 dias (LGPD: minimização e retenção limitada);
 *   - o que passou pela IA: as sugestões vencidas (7 dias) e o registro de uso
 *     com mais de 90 dias. A decisão sobre cada sugestão continua na auditoria.
 *
 * Ela também apaga o nome que ficou nos registros de quem foi excluído
 * definitivamente antes da migração 0028, e tira o lugar, a data e o aparelho
 * das fotos de comprovantes, termos e anexos guardadas antes da 0048.
 *
 * Roda dentro do próprio processo da API (iniciado em `hooks.server.ts`): para
 * uma VPS com uma instância, uma fila externa (pg-boss) seria peça a mais para
 * operar sem ganho. Cada tarefa é idempotente — duas instâncias rodando a mesma
 * limpeza não causam problema.
 */

const A_CADA_10_MIN = 10 * 60_000;
const A_CADA_30_MIN = 30 * 60_000;
const A_CADA_6_H = 6 * 60 * 60_000;
const DIAS_GUARDAR_RESET = 7;
const DIAS_GUARDAR_CADASTROS = 90;
const DIAS_GUARDAR_SUGESTOES = 7;
const DIAS_GUARDAR_USO_DA_IA = 90;

export type ResultadoLimpeza = {
	sessoes: number;
	linksDeSenha: number;
	fotos: number;
	arquivosOrfaos: number;
	nomes: number;
	pedidosDeAcesso: number;
	fichasDescartadas: number;
	/** Fotos e vídeos que ficaram em `enviando` por mais de 24 h (o envio parou no meio). */
	midiasAbandonadas: number;
	/** Avisos, atas e análises da IA que já venceram, decididos ou não. */
	sugestoesDaIa: number;
	/** Linhas do registro de quem usou a IA. */
	usosDaIa: number;
};

/** Remove o que já não serve a ninguém no banco. */
export async function limparBanco(db: Database): Promise<ResultadoLimpeza> {
	const sessoes = await pruneSessions(db);

	// Link de redefinição usado ou vencido há mais de 7 dias: só ocupa espaço.
	const corte = new Date(Date.now() - DIAS_GUARDAR_RESET * 86_400_000);
	const links = await db
		.delete(senhaReset)
		.where(
			or(
				lt(senhaReset.expiresAt, corte),
				and(isNotNull(senhaReset.usedAt), lt(senhaReset.usedAt, corte))
			)
		)
		.returning({ id: senhaReset.id });

	// Um dia de folga: uploads recém-enviados ainda podem estar sendo salvos no formulário.
	const corte24h = new Date(Date.now() - 86_400_000);
	const fotos = await apagarFotosSemUso(db, lt(fileAsset.createdAt, corte24h));
	const arquivosOrfaos = await apagarArquivosOrfaos(db, corte24h);

	// Envio de foto ou vídeo que parou no meio: a quarentena do serviço some sozinha em 24 h.
	const abandonadas = await db
		.delete(eventoMidia)
		.where(and(eq(eventoMidia.situacao, 'enviando'), lt(eventoMidia.createdAt, corte24h)))
		.returning({ id: eventoMidia.id });

	const nomes = await apagarCopiasAntigas(db);

	// Pedidos de "Solicitar acesso" e nomes em fichas descartadas vencem em 90 dias (LGPD).
	const corteCadastros = new Date(Date.now() - DIAS_GUARDAR_CADASTROS * 86_400_000);
	const pedidos = await db
		.delete(cadastroPendente)
		.where(lt(cadastroPendente.criadoEm, corteCadastros))
		.returning({ id: cadastroPendente.id });

	const descartadas = await db
		.update(cadastroRecebido)
		.set({ nome: NOME_CADASTRO_ANONIMIZADO })
		.where(
			and(
				eq(cadastroRecebido.status, 'descartado'),
				ne(cadastroRecebido.nome, NOME_CADASTRO_ANONIMIZADO),
				lt(cadastroRecebido.decididoEm, corteCadastros)
			)
		)
		.returning({ id: cadastroRecebido.id });

	const agora = Date.now();
	const sugestoes = await db
		.delete(aiSuggestion)
		.where(
			or(
				lt(aiSuggestion.expiresAt, new Date(agora)),
				and(
					isNull(aiSuggestion.expiresAt),
					lt(aiSuggestion.createdAt, new Date(agora - DIAS_GUARDAR_SUGESTOES * 86_400_000))
				)
			)
		)
		.returning({ id: aiSuggestion.id });
	const usos = await db
		.delete(aiInteractionLog)
		.where(lt(aiInteractionLog.createdAt, new Date(agora - DIAS_GUARDAR_USO_DA_IA * 86_400_000)))
		.returning({ id: aiInteractionLog.id });

	return {
		sessoes,
		linksDeSenha: links.length,
		fotos,
		arquivosOrfaos,
		nomes,
		pedidosDeAcesso: pedidos.length,
		fichasDescartadas: descartadas.length,
		midiasAbandonadas: abandonadas.length,
		sugestoesDaIa: sugestoes.length,
		usosDaIa: usos.length
	};
}

let timers: ReturnType<typeof setInterval>[] = [];

/**
 * Agenda as limpezas. Chamar de novo não duplica os agendamentos.
 * Os timers não seguram o processo vivo (`unref`): parar a API é imediato.
 */
export function iniciarManutencao(banco: () => Database): void {
	if (timers.length > 0) return;

	iniciarFila(banco);
	// O servidor avisa que vai desligar: termina o envio em curso e para.
	process.once('sveltekit:shutdown', pararFila);

	const memoria = setInterval(() => {
		const removidos = pruneRateLimits();
		if (removidos > 0)
			console.log(`[MANUTENÇÃO] rate limit: ${removidos} entradas ociosas removidas`);
	}, A_CADA_10_MIN);

	// Foto que ficou pronta depois de fechada a tela de quem enviou: sem isto, só apareceria no
	// Início dos outros quando alguém abrisse aquele encontro.
	const midias10m = setInterval(async () => {
		try {
			const mudaram = await conferirMidiasEmPreparo(banco());
			if (mudaram > 0)
				console.log(`[MANUTENÇÃO] ${mudaram} fotos e vídeos terminaram de ser preparados`);
		} catch (erro) {
			console.error('[MANUTENÇÃO] falha ao conferir as fotos e os vídeos em preparo', erro);
		}
	}, A_CADA_10_MIN);

	const rodarBanco = async () => {
		try {
			const r = await limparBanco(banco());
			if (Object.values(r).some((n) => n > 0)) {
				console.log(
					`[MANUTENÇÃO] removidos: ${r.sessoes} sessões, ${r.linksDeSenha} links de senha, ${r.fotos} fotos sem uso, ${r.arquivosOrfaos} arquivos órfãos, ${r.nomes} nomes de pessoas excluídas, ${r.pedidosDeAcesso} pedidos de acesso, ${r.fichasDescartadas} nomes de fichas descartadas, ${r.midiasAbandonadas} envios de fotos e vídeos abandonados, ${r.sugestoesDaIa} sugestões vencidas e ${r.usosDaIa} registros de uso da IA`
				);
			}
		} catch (erro) {
			console.error('[MANUTENÇÃO] falha na limpeza do banco', erro);
		}
		// Séries recorrentes sem fim ganham as ocorrências da janela de 90 dias.
		try {
			const r = await estenderSeriesAtivas(banco());
			if (r.ocorrencias > 0) {
				console.log(
					`[MANUTENÇÃO] ${r.ocorrencias} ocorrências novas em ${r.series} séries recorrentes`
				);
			}
		} catch (erro) {
			console.error('[MANUTENÇÃO] falha ao estender séries recorrentes', erro);
		}
		try {
			const novos = await conferirTodasAsEquipes(banco());
			if (novos > 0) console.log(`[MANUTENÇÃO] ${novos} emblemas entregues`);
		} catch (erro) {
			console.error('[MANUTENÇÃO] falha ao conferir os emblemas', erro);
		}
		// Por último: na primeira rodada depois da 0048 pode levar alguns minutos.
		try {
			const r = await limparFotosGuardadas(banco());
			if (r.limpas + r.naoAbriram + r.esperando > 0) {
				console.log(
					`[MANUTENÇÃO] fotos guardadas: ${r.limpas} limpas dos dados do celular, ${r.naoAbriram} que não abriram e ficaram como estavam e ${r.esperando} de anexos esperando o serviço de mídias`
				);
			}
		} catch (erro) {
			console.error('[MANUTENÇÃO] falha ao limpar as fotos guardadas', erro);
		}
	};

	// Primeira rodada um minuto depois de subir: não disputa com as migrações
	// nem atrasa as primeiras requisições.
	const primeira = setTimeout(rodarBanco, 60_000);
	const banco6h = setInterval(rodarBanco, A_CADA_6_H);

	const rodarLembretes = async () => {
		try {
			const r = await gerarLembretesAutomaticos(banco());
			if (r.total > 0) {
				console.log(
					`[MANUTENÇÃO] ${r.total} lembretes gerados (${r.eventos} encontros, ${r.rsvp} RSVP, ${r.escalas} escalas, ${r.tarefas} tarefas)`
				);
			}
		} catch (erro) {
			console.error('[MANUTENÇÃO] falha ao gerar lembretes automáticos', erro);
		}
		// Aniversariantes do dia, obrigado a quem serviu ontem e quem vale a pena procurar: a partir das
		// 8h (BRT), uma vez só.
		if (horaEmSaoPaulo() >= 8) {
			try {
				const totalAniv = await gerarLembretesAniversario(banco());
				if (totalAniv > 0) {
					console.log(`[MANUTENÇÃO] ${totalAniv} lembrete(s) de aniversário gerado(s)`);
				}
			} catch (erro) {
				console.error('[MANUTENÇÃO] falha ao gerar lembretes de aniversário', erro);
			}
			try {
				const obrigados = await agradecerQuemServiu(banco());
				if (obrigados > 0) console.log(`[MANUTENÇÃO] ${obrigados} obrigado(s) a quem serviu`);
			} catch (erro) {
				console.error('[MANUTENÇÃO] falha ao agradecer quem serviu', erro);
			}
			try {
				const avisos = await avisarQuemProcurar(banco());
				if (avisos > 0) console.log(`[MANUTENÇÃO] ${avisos} aviso(s) de quem vale a pena procurar`);
			} catch (erro) {
				console.error('[MANUTENÇÃO] falha ao avisar quem vale a pena procurar', erro);
			}
		}
	};

	// Primeira checagem de lembretes 90 s depois de subir (evita esperar 30 min após deploy).
	const primeiroLembrete = setTimeout(rodarLembretes, 90_000);
	const lembretes30m = setInterval(rodarLembretes, A_CADA_30_MIN);

	for (const t of [memoria, midias10m, primeira, banco6h, primeiroLembrete, lembretes30m])
		t.unref?.();
	timers = [
		memoria,
		midias10m,
		primeira as unknown as ReturnType<typeof setInterval>,
		banco6h,
		primeiroLembrete as unknown as ReturnType<typeof setInterval>,
		lembretes30m
	];
}

/** Apenas para testes. */
export function pararManutencao(): void {
	pararFila();
	for (const t of timers) clearInterval(t);
	timers = [];
}
