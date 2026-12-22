/**
 * Como o apresentador conduz a cerimônia: as teclas (do teclado ou do passador de slides) e o
 * bloqueio que impede um toque duplo de pular uma etapa enquanto ela ainda entra.
 */
import { REACOES_PALCO, type ReacaoPalcoId } from '$shared/hall/aguias-awards';
import type { TemposHall } from '$shared/hall/visual';
import { indiceAnterior, type Etapa } from './sequencia';

export type Comando = 'avancar' | 'voltar' | 'tela_cheia' | 'sair';

/** Quanto a etapa leva para entrar. Até lá, avançar não faz nada. */
export const DURACAO_ETAPA_MS: Record<Etapa['tipo'], number> = {
	abertura: 1200,
	introducao: 2000,
	categorias: 2000,
	trofeus: 2200,
	trofeu: 1800,
	categoria: 1800,
	indicados: 1400,
	suspense: 3800,
	vencedor: 1600,
	encerramento: 1600,
	creditos: 2000
};

/** Com movimento reduzido, o suspense ainda dura um instante, sem o foco de luz. */
export const SUSPENSE_CALMO_MS = 800;

/**
 * Com movimento reduzido a etapa troca na hora, mas fica ao menos este tempo antes de aceitar o
 * próximo toque: o toque duplo do passador não pula uma etapa que ninguém viu.
 */
export const TOQUE_CALMO_MS = 600;

export function comandoDaTecla(e: { key: string; repeat: boolean }): Comando | null {
	// Segurar a tecla não pode atravessar a cerimônia.
	if (e.repeat) return null;
	switch (e.key) {
		case 'ArrowRight':
		case ' ':
		case 'PageDown':
			return 'avancar';
		case 'ArrowLeft':
		case 'PageUp':
			return 'voltar';
		case 'f':
		case 'F':
			return 'tela_cheia';
		case 'Escape':
			return 'sair';
		default:
			return null;
	}
}

/** Atalhos numéricos `1`–`8` da mesa de reações ao vivo no palco. */
export function reacaoDaTecla(e: { key: string; repeat: boolean }): ReacaoPalcoId | null {
	if (e.repeat) return null;
	const achada = REACOES_PALCO.find((r) => r.tecla === e.key);
	return achada ? achada.id : null;
}

export type EstadoCerimonia = { indice: number; bloqueadoAte: number };

/** Contexto opcional para ajustar o bloqueio ao número de cards, troca de cortina e tempos customizados. */
export type ContextoBloqueio = {
	/** Quantidade de indicados ou troféus que entram em cascata na etapa. */
	itens?: number;
	/** Verdadeiro quando a cortina fecha antes de a próxima etapa entrar. */
	trocaCortina?: boolean;
	/** Tempos personalizados no Estúdio Visual (quando omitidos, valem os padrões da cerimônia). */
	tempos?: Partial<TemposHall>;
};

function duracaoBaseEtapa(tipo: Etapa['tipo'], tempos?: Partial<TemposHall>): number {
	if (!tempos) return DURACAO_ETAPA_MS[tipo];
	switch (tipo) {
		case 'abertura':
			return tempos.aberturaMs ?? DURACAO_ETAPA_MS.abertura;
		case 'introducao':
			return DURACAO_ETAPA_MS.introducao;
		case 'categorias':
			return DURACAO_ETAPA_MS.categorias;
		case 'trofeus':
			return tempos.trofeusMs ?? DURACAO_ETAPA_MS.trofeus;
		case 'trofeu':
			return tempos.trofeusMs !== undefined
				? Math.round(tempos.trofeusMs * 0.82)
				: DURACAO_ETAPA_MS.trofeu;
		case 'categoria':
			return tempos.categoriaMs ?? DURACAO_ETAPA_MS.categoria;
		case 'indicados':
			return tempos.indicadosMs ?? DURACAO_ETAPA_MS.indicados;
		case 'suspense':
			return tempos.suspenseMs ?? DURACAO_ETAPA_MS.suspense;
		case 'vencedor':
			return tempos.vencedorMs ?? DURACAO_ETAPA_MS.vencedor;
		case 'encerramento':
			return tempos.encerramentoMs ?? DURACAO_ETAPA_MS.encerramento;
		case 'creditos':
			return DURACAO_ETAPA_MS.creditos;
	}
}

/** Até quando a etapa que acaba de entrar ignora o avançar. */
export function bloqueioDaEtapa(
	etapa: Etapa,
	agora: number,
	calmo: boolean,
	contexto?: ContextoBloqueio
): number {
	const tempos = contexto?.tempos;
	const velocidade = Math.max(0.5, Math.min(2, tempos?.velocidadeGeral ?? 1));
	if (!calmo) {
		let duracao = duracaoBaseEtapa(etapa.tipo, tempos);
		const intervaloInd = tempos?.intervaloIndicadoMs ?? 450;
		const extraCortina = tempos?.cortinaMs ? Math.round(tempos.cortinaMs * 0.78) : 1400;
		if (etapa.tipo === 'indicados' && contexto?.itens && contexto.itens > 2) {
			duracao += (contexto.itens - 2) * intervaloInd;
		} else if (etapa.tipo === 'trofeus' && contexto?.itens && contexto.itens > 3) {
			duracao += (contexto.itens - 3) * 250;
		} else if (
			(etapa.tipo === 'categoria' || etapa.tipo === 'encerramento') &&
			contexto?.trocaCortina
		) {
			duracao += extraCortina;
		}
		return agora + Math.round(duracao / velocidade);
	}
	if (etapa.tipo === 'suspense') return agora + SUSPENSE_CALMO_MS;
	// O vencedor é a revelação: fica na tela o mesmo tempo que com movimento.
	if (etapa.tipo === 'vencedor') return agora + DURACAO_ETAPA_MS.vencedor;
	return agora + TOQUE_CALMO_MS;
}

/**
 * `dadoEm` é a hora em que o toque foi dado, e `agora`, a hora em que ele é tratado. Com a página
 * travada, as duas se afastam.
 */
export function aplicarComando(
	seq: Etapa[],
	estado: EstadoCerimonia,
	comando: 'avancar' | 'voltar',
	agora: number,
	calmo: boolean,
	contextoDaEtapa?: (etapa: Etapa, anterior: Etapa) => ContextoBloqueio | undefined,
	dadoEm = agora
): EstadoCerimonia {
	if (comando === 'voltar') {
		// Voltar nunca espera, e a etapa a que se volta não fica bloqueada.
		const indice = indiceAnterior(seq, estado.indice);
		return indice === estado.indice ? estado : { indice, bloqueadoAte: agora };
	}
	const atual = seq[estado.indice];
	const proxima = seq[estado.indice + 1];
	// O suspense termina sozinho (concluirSuspense); apertar durante ele não pula a revelação.
	if (!atual || !proxima || atual.tipo === 'suspense' || dadoEm < estado.bloqueadoAte)
		return estado;
	return {
		indice: estado.indice + 1,
		bloqueadoAte: bloqueioDaEtapa(proxima, agora, calmo, contextoDaEtapa?.(proxima, atual))
	};
}

/**
 * O fim do suspense, que a página agenda para `bloqueadoAte`: leva ao vencedor. Se o
 * apresentador voltou antes, não muda nada.
 */
export function concluirSuspense(
	seq: Etapa[],
	estado: EstadoCerimonia,
	agora: number,
	calmo: boolean,
	tempos?: Partial<TemposHall>
): EstadoCerimonia {
	const proxima = seq[estado.indice + 1];
	if (seq[estado.indice]?.tipo !== 'suspense' || !proxima) return estado;
	return {
		indice: estado.indice + 1,
		bloqueadoAte: bloqueioDaEtapa(proxima, agora, calmo, tempos ? { tempos } : undefined)
	};
}
