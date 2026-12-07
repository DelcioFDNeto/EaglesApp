/**
 * Como o apresentador conduz a cerimônia: as teclas (do teclado ou do passador de slides) e o
 * bloqueio que impede um toque duplo de pular uma etapa enquanto ela ainda entra.
 */
import { indiceAnterior, type Etapa } from './sequencia';

export type Comando = 'avancar' | 'voltar' | 'tela_cheia' | 'sair';

/** Quanto a etapa leva para entrar. Até lá, avançar não faz nada. */
export const DURACAO_ETAPA_MS: Record<Etapa['tipo'], number> = {
	abertura: 1200,
	trofeus: 2200,
	categoria: 1800,
	indicados: 1400,
	suspense: 3800,
	vencedor: 1600,
	encerramento: 1600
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

export type EstadoCerimonia = { indice: number; bloqueadoAte: number };

/** Até quando a etapa que acaba de entrar ignora o avançar. */
export function bloqueioDaEtapa(etapa: Etapa, agora: number, calmo: boolean): number {
	if (!calmo) return agora + DURACAO_ETAPA_MS[etapa.tipo];
	if (etapa.tipo === 'suspense') return agora + SUSPENSE_CALMO_MS;
	// O vencedor é a revelação: fica na tela o mesmo tempo que com movimento.
	if (etapa.tipo === 'vencedor') return agora + DURACAO_ETAPA_MS.vencedor;
	return agora + TOQUE_CALMO_MS;
}

export function aplicarComando(
	seq: Etapa[],
	estado: EstadoCerimonia,
	comando: 'avancar' | 'voltar',
	agora: number,
	calmo: boolean
): EstadoCerimonia {
	if (comando === 'voltar') {
		// Voltar nunca espera, e a etapa a que se volta não fica bloqueada.
		const indice = indiceAnterior(seq, estado.indice);
		return indice === estado.indice ? estado : { indice, bloqueadoAte: agora };
	}
	const atual = seq[estado.indice];
	const proxima = seq[estado.indice + 1];
	// O suspense termina sozinho (concluirSuspense); apertar durante ele não pula a revelação.
	if (!atual || !proxima || atual.tipo === 'suspense' || agora < estado.bloqueadoAte) return estado;
	return { indice: estado.indice + 1, bloqueadoAte: bloqueioDaEtapa(proxima, agora, calmo) };
}

/**
 * O fim do suspense, que a página agenda para `bloqueadoAte`: leva ao vencedor. Se o
 * apresentador voltou antes, não muda nada.
 */
export function concluirSuspense(
	seq: Etapa[],
	estado: EstadoCerimonia,
	agora: number,
	calmo: boolean
): EstadoCerimonia {
	const proxima = seq[estado.indice + 1];
	if (seq[estado.indice]?.tipo !== 'suspense' || !proxima) return estado;
	return { indice: estado.indice + 1, bloqueadoAte: bloqueioDaEtapa(proxima, agora, calmo) };
}
