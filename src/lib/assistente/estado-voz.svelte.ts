/**
 * A pessoa fala em vez de escrever. O que o Asa entendeu volta por `aoOuvir`, para ela conferir no
 * campo: nada é enviado sozinho. O microfone fecha em todo fim, e o áudio só fica na memória
 * enquanto dá para mandar de novo.
 */
import { api, apiFetch } from '$lib/api';
import { NOME_DO_ASSISTENTE } from '$shared/assistente';
import {
	MAX_SEGUNDOS,
	NAO_DEU_PARA_OUVIR,
	lerWav,
	temSom,
	type EventoDoAudio
} from '$shared/audio-ia';
import { daParaGravar, gravar, porqueNaoGravou, type Gravacao } from './gravador';
import { lerEventos } from './ler-eventos';

export class Voz {
	/** `abrindo`: o navegador pede licença. `ouvindo`: o servidor passa a voz para texto. */
	situacao = $state<'parada' | 'abrindo' | 'gravando' | 'ouvindo'>('parada');
	/** O servidor ouve e o aparelho grava. */
	disponivel = $state(false);
	segundos = $state(0);
	/** A altura da voz agora, de 0 a 1. */
	altura = $state(0);
	/** Quantas pessoas o modelo atende antes. */
	naFrente = $state(0);
	erro = $state('');
	/** O áudio que não chegou ao Asa. */
	#guardado = $state.raw<Uint8Array<ArrayBuffer> | null>(null);

	/** Cancelar o aborta: o que terminar depois não vale mais. */
	#andamento: AbortController | null = null;
	#gravacao: Gravacao | null = null;
	#quadro = 0;
	#limite: ReturnType<typeof setTimeout> | undefined;
	#aoOuvir: (dito: string) => void;

	constructor(aoOuvir: (dito: string) => void) {
		this.#aoOuvir = aoOuvir;
	}

	get daParaRepetir(): boolean {
		return this.#guardado !== null;
	}

	async conferir(): Promise<void> {
		if (!daParaGravar()) return;
		try {
			const res = await api.get('/api/ia/ouvir');
			this.disponivel = res.ok && (await res.json()).ouve === true;
		} catch {
			this.disponivel = false;
		}
	}

	async comecar(): Promise<void> {
		if (this.situacao !== 'parada') return;
		const este = this.#andar('abrindo');
		let gravacao: Gravacao;
		try {
			gravacao = await gravar(() => void this.terminar());
		} catch (erro) {
			return this.#falhar(este, porqueNaoGravou(erro));
		}
		// Desistiu enquanto o navegador pedia licença.
		if (este.signal.aborted) return gravacao.cancelar();
		this.#gravacao = gravacao;
		this.situacao = 'gravando';
		this.#acompanhar(gravacao);
		// O modelo carrega enquanto a pessoa fala.
		void api.get('/api/ia/ouvir?preparar=1').catch(() => {});
	}

	#acompanhar(gravacao: Gravacao): void {
		const inicio = performance.now();
		// Os quadros param com a tela apagada; o limite, não.
		this.#limite = setTimeout(() => void this.terminar(), MAX_SEGUNDOS * 1000);
		const quadro = () => {
			if (this.#gravacao !== gravacao) return;
			const passou = (performance.now() - inicio) / 1000;
			this.segundos = Math.min(Math.floor(passou), MAX_SEGUNDOS);
			this.altura = gravacao.altura();
			this.#quadro = requestAnimationFrame(quadro);
		};
		quadro();
	}

	/** Fecha o microfone e manda o que foi dito. */
	async terminar(): Promise<void> {
		const gravacao = this.#gravacao;
		const este = this.#andamento;
		if (!gravacao || !este) return;
		this.#gravacao = null;
		this.situacao = 'ouvindo';
		let wav: Uint8Array<ArrayBuffer>;
		try {
			wav = await gravacao.terminar();
		} catch {
			return this.#falhar(este, 'Este navegador não abriu a gravação. Escreva a mensagem.');
		}
		const amostras = lerWav(wav);
		if (!amostras || !temSom(amostras)) return this.#falhar(este, NAO_DEU_PARA_OUVIR);
		await this.#mandar(este, wav);
	}

	/** Manda de novo o áudio que não chegou, sem a pessoa falar outra vez. */
	async repetir(): Promise<void> {
		const wav = this.#guardado;
		if (wav && this.situacao === 'parada') await this.#mandar(this.#andar('ouvindo'), wav);
	}

	async #mandar(este: AbortController, wav: Uint8Array<ArrayBuffer>): Promise<void> {
		if (este.signal.aborted) return;
		try {
			const res = await apiFetch('/api/ia/ouvir', {
				method: 'POST',
				headers: { 'Content-Type': 'audio/wav' },
				body: new Blob([wav]),
				signal: este.signal
			});
			if (!res.ok || !res.body) {
				const { erro } = (await res.json().catch(() => ({}))) as { erro?: string };
				const padrao = `O ${NOME_DO_ASSISTENTE} não conseguiu ouvir agora. Tente de novo ou escreva.`;
				return this.#falhar(este, erro ?? padrao, res.status >= 500 ? wav : null);
			}
			for await (const e of lerEventos<EventoDoAudio>(res.body)) {
				if (este.signal.aborted) return;
				if (e.tipo === 'espera') this.naFrente = e.naFrente;
				// Áudio que o Asa não entendeu, só falando de novo.
				else if (e.tipo === 'erro') {
					return this.#falhar(este, e.erro, e.erro === NAO_DEU_PARA_OUVIR ? null : wav);
				} else {
					this.#parar();
					return this.#aoOuvir(e.texto);
				}
			}
			throw new Error('acabou antes do fim');
		} catch {
			this.#falhar(este, 'Sem conexão. O áudio continua aqui: tente de novo.', wav);
		}
	}

	/** Fecha o microfone, para o pedido e esquece o áudio. */
	cancelar(): void {
		this.#andamento?.abort();
		this.#gravacao?.cancelar();
		this.#parar();
		this.erro = '';
		this.#guardado = null;
	}

	#andar(situacao: 'abrindo' | 'ouvindo'): AbortController {
		this.erro = '';
		this.#guardado = null;
		this.situacao = situacao;
		return (this.#andamento = new AbortController());
	}

	#parar(): void {
		cancelAnimationFrame(this.#quadro);
		clearTimeout(this.#limite);
		this.#andamento = null;
		this.#gravacao = null;
		this.situacao = 'parada';
		this.segundos = this.altura = this.naFrente = 0;
	}

	#falhar(
		este: AbortController,
		erro: string,
		guardar: Uint8Array<ArrayBuffer> | null = null
	): void {
		if (este.signal.aborted) return;
		this.#parar();
		this.erro = erro;
		this.#guardado = guardar;
	}
}
