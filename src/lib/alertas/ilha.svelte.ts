import type { NomeIcone } from '$ui/Icone.svelte';

/**
 * Fila de notificações in-app exibidas na cápsula integrada ao Dynamic Island.
 * Recebe Web Push em primeiro plano e novas notificações detectadas em tempo real,
 * com deduplicação curta para nunca repetir o mesmo alerta duas vezes.
 */

export type TipoIlha =
	| 'evento'
	| 'rsvp'
	| 'escala'
	| 'anuncio'
	| 'financeiro'
	| 'grupo'
	| 'aniversario'
	| 'sistema';

export type AvisoIlha = {
	id: string;
	chave?: string;
	titulo: string;
	texto?: string;
	href?: string | null;
	tipo: TipoIlha;
	duracao: number;
	saindo?: boolean;
};

export type EntradaIlha = {
	chave?: string;
	titulo: string;
	texto?: string;
	href?: string | null;
	tipo?: string | null;
	duracao?: number;
};

export const META_TIPO_ILHA: Record<TipoIlha, { rotulo: string; icone: NomeIcone; cor: string }> = {
	evento: { rotulo: 'Encontro', icone: 'eventos', cor: 'var(--mod-eventos)' },
	rsvp: { rotulo: 'Presença', icone: 'check', cor: 'var(--cor-sucesso)' },
	escala: { rotulo: 'Escala', icone: 'escalas', cor: 'var(--mod-escalas)' },
	anuncio: { rotulo: 'Aviso', icone: 'comunicacao', cor: 'var(--mod-comunicacao)' },
	financeiro: { rotulo: 'Financeiro', icone: 'financeiro', cor: 'var(--mod-financeiro)' },
	grupo: { rotulo: 'Subgrupo', icone: 'grupos', cor: 'var(--mod-grupos)' },
	aniversario: { rotulo: 'Aniversário', icone: 'calendario', cor: 'var(--mod-calendario)' },
	sistema: { rotulo: 'Eagles', icone: 'sino', cor: 'var(--cor-marca)' }
};

export function normalizarTipoIlha(tipo?: string | null): TipoIlha {
	if (tipo && tipo in META_TIPO_ILHA) return tipo as TipoIlha;
	return 'sistema';
}

const JANELA_DEDUPE_MS = 20_000;
const DURACAO_PADRAO_MS = 5_400;
const DURACAO_SAIDA_MS = 260;

let seq = 0;

class FilaIlhaNotificacao {
	atual = $state<AvisoIlha | null>(null);
	private fila: AvisoIlha[] = [];
	private vistos = new Map<string, number>();
	private timer: ReturnType<typeof setTimeout> | undefined;
	private timerSaida: ReturnType<typeof setTimeout> | undefined;
	private pausado = false;

	mostrar(entrada: EntradaIlha): string | null {
		const titulo = entrada.titulo.trim();
		const texto = entrada.texto?.trim() || undefined;
		if (!titulo && !texto) return null;

		const agora = Date.now();
		this.limparVistos(agora);

		const chave = entrada.chave?.trim() || `${titulo}|${texto ?? ''}`;
		const vistoEm = this.vistos.get(chave);
		if (vistoEm && agora - vistoEm < JANELA_DEDUPE_MS) return null;
		this.vistos.set(chave, agora);

		const item: AvisoIlha = {
			id: `ilha-${++seq}`,
			chave,
			titulo: titulo || 'Eagles',
			texto,
			href:
				typeof entrada.href === 'string' && entrada.href.startsWith('/')
					? entrada.href
					: '/notificacoes',
			tipo: normalizarTipoIlha(entrada.tipo),
			duracao: entrada.duracao ?? DURACAO_PADRAO_MS
		};

		if (!this.atual) {
			this.ativar(item);
		} else {
			// Mantém no máximo 3 alertas na fila para nunca prender o topo.
			this.fila = [...this.fila.slice(-2), item];
		}
		return item.id;
	}

	dispensar(): void {
		if (!this.atual || this.atual.saindo) return;
		clearTimeout(this.timer);
		this.timer = undefined;
		this.atual = { ...this.atual, saindo: true };
		clearTimeout(this.timerSaida);
		this.timerSaida = setTimeout(() => {
			const proximo = this.fila.shift() ?? null;
			this.atual = null;
			if (proximo) this.ativar(proximo);
		}, DURACAO_SAIDA_MS);
	}

	pausar(): void {
		this.pausado = true;
		clearTimeout(this.timer);
		this.timer = undefined;
	}

	retomar(): void {
		this.pausado = false;
		if (this.atual && !this.atual.saindo && this.atual.duracao > 0 && !this.timer) {
			this.agendar(Math.min(this.atual.duracao, 3000));
		}
	}

	limpar(): void {
		clearTimeout(this.timer);
		clearTimeout(this.timerSaida);
		this.timer = undefined;
		this.timerSaida = undefined;
		this.fila = [];
		this.atual = null;
		this.vistos.clear();
		this.pausado = false;
	}

	private ativar(item: AvisoIlha): void {
		this.atual = item;
		if (!this.pausado && item.duracao > 0) {
			this.agendar(item.duracao);
		}
	}

	private agendar(ms: number): void {
		clearTimeout(this.timer);
		this.timer = setTimeout(() => {
			this.timer = undefined;
			this.dispensar();
		}, ms);
	}

	private limparVistos(agora: number): void {
		for (const [k, ts] of this.vistos) {
			if (agora - ts >= JANELA_DEDUPE_MS) this.vistos.delete(k);
		}
	}
}

export const ilhaNotificacao = new FilaIlhaNotificacao();
