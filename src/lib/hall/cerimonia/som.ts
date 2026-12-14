import {
	idDoAudioCustom,
	type EfeitoSomCategoria,
	type ReacaoPalcoId
} from '$shared/hall/aguias-awards';

/**
 * Motor de áudio da cerimônia e da mesa de reações, sintetizado via Web Audio API com
 * suporte completo a áudios personalizados da equipe (MP3, WAV, OGG, M4A, WebM) pré-carregados
 * em memória para tocar sem latência e 100% offline durante o evento.
 */

export type OpcoesReproducao = {
	duracaoMaxMs?: number;
	fadeOutMs?: number;
	interromper?: boolean;
};

export type SomCerimonia = {
	/** Destrava o AudioContext dentro de um gesto da pessoa (ex.: botão Começar). */
	desbloquear: () => void;
	/** Registra os buffers brutos pré-carregados (mapa `audioId -> ArrayBuffer`). */
	carregarPersonalizados: (buffers: Map<string, ArrayBuffer>) => void;
	/** Registra/atualiza um único áudio em memória (usado na prévia do cadastro). */
	registrarPersonalizado: (id: string, dados: ArrayBuffer) => void;
	/** Observa quando há áudio personalizado tocando (para exibir botão de parar). */
	aoMudarTocando: (cb: ((ativo: boolean) => void) | null) => void;
	cortina: (audioCustomId?: string | null) => void;
	suspense: (duracaoMs: number, audioCustomId?: string | null) => void;
	vencedor: (efeito?: EfeitoSomCategoria, audioPadraoId?: string | null) => void;
	reacao: (id: ReacaoPalcoId) => void;
	tocarPersonalizado: (id: string, opcoes?: OpcoesReproducao) => Promise<boolean>;
	/** Energia sonora instantânea normalizada (`0..1`) para luzes e anéis 3D reativos ao áudio. */
	obterNivelAudio: () => number;
	parar: (fadeMs?: number) => void;
	destruir: () => void;
};

type AudioWindow = Window & {
	webkitAudioContext?: typeof AudioContext;
};

type FonteAtiva = {
	source: AudioBufferSourceNode;
	gain: GainNode;
};

export function criarSomCerimonia(): SomCerimonia {
	let ctx: AudioContext | null = null;
	let saida: AudioNode | null = null;
	let analisador: AnalyserNode | null = null;
	let dadosAudio: Uint8Array<ArrayBuffer> | null = null;
	let bufferRuido: AudioBuffer | null = null;
	let timers: ReturnType<typeof setTimeout>[] = [];

	const brutos = new Map<string, ArrayBuffer>();
	const decodificados = new Map<string, AudioBuffer>();
	const decodificando = new Map<string, Promise<AudioBuffer | null>>();
	const fontesAtivas = new Set<FonteAtiva>();
	let observadorTocando: ((ativo: boolean) => void) | null = null;
	let geracao = 0;

	function notificarTocando() {
		observadorTocando?.(fontesAtivas.size > 0);
	}

	function contexto(): { c: AudioContext; out: AudioNode } | null {
		if (typeof window === 'undefined') return null;
		const Ctor = window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
		if (!Ctor) return null;
		if (!ctx) {
			ctx = new Ctor();
			const comp = ctx.createDynamicsCompressor();
			comp.threshold.setValueAtTime(-14, ctx.currentTime);
			comp.knee.setValueAtTime(18, ctx.currentTime);
			comp.ratio.setValueAtTime(6, ctx.currentTime);
			comp.attack.setValueAtTime(0.005, ctx.currentTime);
			comp.release.setValueAtTime(0.18, ctx.currentTime);
			analisador = ctx.createAnalyser();
			analisador.fftSize = 64;
			analisador.smoothingTimeConstant = 0.78;
			dadosAudio = new Uint8Array(new ArrayBuffer(analisador.frequencyBinCount));
			comp.connect(analisador);
			analisador.connect(ctx.destination);
			saida = comp;
		}
		if (ctx.state === 'suspended') {
			void ctx.resume().catch(() => {});
		}
		return saida ? { c: ctx, out: saida } : null;
	}

	function desbloquear() {
		contexto();
	}

	function ruido(c: AudioContext): AudioBuffer {
		if (bufferRuido && bufferRuido.sampleRate === c.sampleRate) return bufferRuido;
		const tamanho = Math.floor(c.sampleRate * 2.5);
		const buf = c.createBuffer(1, tamanho, c.sampleRate);
		const canal = buf.getChannelData(0);
		for (let i = 0; i < tamanho; i++) {
			canal[i] = Math.random() * 2 - 1;
		}
		bufferRuido = buf;
		return buf;
	}

	function pararTimers() {
		for (const t of timers) clearTimeout(t);
		timers = [];
	}

	function pararFontes(fadeMs = 0) {
		const agora = ctx?.currentTime ?? 0;
		const fadeSeg = Math.max(0, fadeMs / 1000);
		for (const item of [...fontesAtivas]) {
			fontesAtivas.delete(item);
			try {
				if (fadeSeg > 0 && ctx) {
					item.gain.gain.cancelScheduledValues(agora);
					item.gain.gain.setValueAtTime(Math.max(0.0001, item.gain.gain.value), agora);
					item.gain.gain.exponentialRampToValueAtTime(0.0001, agora + fadeSeg);
					item.source.stop(agora + fadeSeg + 0.02);
				} else {
					item.source.stop();
				}
			} catch {
				// Fonte já encerrada.
			}
		}
		notificarTocando();
	}

	function parar(fadeMs = 0) {
		geracao++;
		pararTimers();
		pararFontes(fadeMs);
	}

	function agendar(fn: () => void, ms: number) {
		const id = setTimeout(fn, ms);
		timers.push(id);
	}

	function carregarPersonalizados(buffers: Map<string, ArrayBuffer>) {
		brutos.clear();
		decodificados.clear();
		decodificando.clear();
		for (const [id, dados] of buffers) {
			brutos.set(id, dados);
		}
	}

	function registrarPersonalizado(id: string, dados: ArrayBuffer) {
		brutos.set(id, dados);
		decodificados.delete(id);
		decodificando.delete(id);
	}

	async function obterAudioBuffer(id: string): Promise<AudioBuffer | null> {
		const pronto = decodificados.get(id);
		if (pronto) return pronto;
		const emCurso = decodificando.get(id);
		if (emCurso) return emCurso;
		const bruto = brutos.get(id);
		const a = contexto();
		if (!bruto || !a) return null;

		const promessa = a.c
			.decodeAudioData(bruto.slice(0))
			.then((decoded) => {
				decodificados.set(id, decoded);
				decodificando.delete(id);
				return decoded;
			})
			.catch(() => {
				decodificando.delete(id);
				return null;
			});
		decodificando.set(id, promessa);
		return promessa;
	}

	async function tocarPersonalizado(id: string, opcoes: OpcoesReproducao = {}): Promise<boolean> {
		const a = contexto();
		if (!a) return false;
		const interromper = opcoes.interromper !== false;
		if (interromper) {
			geracao++;
			pararTimers();
			pararFontes(120);
		}
		const minhaGeracao = geracao;
		const buffer = await obterAudioBuffer(id);
		if (!buffer || minhaGeracao !== geracao) return false;

		const { c, out } = a;
		const source = c.createBufferSource();
		source.buffer = buffer;
		const gain = c.createGain();
		const agora = c.currentTime + 0.01;
		gain.gain.setValueAtTime(0.001, agora);
		gain.gain.linearRampToValueAtTime(0.92, agora + 0.02);

		source.connect(gain);
		gain.connect(out);

		const entrada: FonteAtiva = { source, gain };
		fontesAtivas.add(entrada);
		notificarTocando();

		source.onended = () => {
			fontesAtivas.delete(entrada);
			notificarTocando();
		};

		const durMaxSeg = opcoes.duracaoMaxMs ? opcoes.duracaoMaxMs / 1000 : null;
		const fadeOutSeg = (opcoes.fadeOutMs ?? 240) / 1000;

		if (durMaxSeg !== null && durMaxSeg > 0 && buffer.duration > durMaxSeg) {
			const inicioFade = Math.max(agora + 0.05, agora + durMaxSeg - fadeOutSeg);
			gain.gain.setValueAtTime(0.92, inicioFade);
			gain.gain.exponentialRampToValueAtTime(0.0001, agora + durMaxSeg);
			source.start(agora);
			source.stop(agora + durMaxSeg + 0.03);
		} else {
			source.start(agora);
		}
		return true;
	}

	function nota(
		c: AudioContext,
		out: AudioNode,
		freq: number,
		inicio: number,
		duracao: number,
		ganhoPico: number,
		tipo: OscillatorType = 'sine',
		freqFinal?: number
	) {
		const osc = c.createOscillator();
		const ganho = c.createGain();
		osc.type = tipo;
		osc.frequency.setValueAtTime(freq, inicio);
		if (freqFinal !== undefined) {
			osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqFinal), inicio + duracao);
		}
		ganho.gain.setValueAtTime(0.0001, inicio);
		ganho.gain.exponentialRampToValueAtTime(ganhoPico, inicio + Math.min(0.035, duracao * 0.25));
		ganho.gain.exponentialRampToValueAtTime(0.0001, inicio + duracao);
		osc.connect(ganho);
		ganho.connect(out);
		osc.start(inicio);
		osc.stop(inicio + duracao + 0.03);
	}

	function golpeRuido(
		c: AudioContext,
		out: AudioNode,
		inicio: number,
		duracao: number,
		ganhoPico: number,
		freqFiltro: number,
		tipoFiltro: BiquadFilterType = 'bandpass',
		q = 1.4
	) {
		const fonte = c.createBufferSource();
		fonte.buffer = ruido(c);
		const filtro = c.createBiquadFilter();
		filtro.type = tipoFiltro;
		filtro.frequency.setValueAtTime(freqFiltro, inicio);
		filtro.Q.setValueAtTime(q, inicio);
		const ganho = c.createGain();
		ganho.gain.setValueAtTime(0.0001, inicio);
		ganho.gain.exponentialRampToValueAtTime(ganhoPico, inicio + Math.min(0.015, duracao * 0.2));
		ganho.gain.exponentialRampToValueAtTime(0.0001, inicio + duracao);
		fonte.connect(filtro);
		filtro.connect(ganho);
		ganho.connect(out);
		fonte.start(inicio);
		fonte.stop(inicio + duracao + 0.03);
	}

	/** Tambor / surdo grave curto. */
	function tambor(c: AudioContext, out: AudioNode, inicio: number, freqIni: number, pico: number) {
		nota(c, out, freqIni, inicio, 0.2, pico, 'sine', Math.max(46, freqIni * 0.52));
	}

	function tocarFanfarra() {
		const a = contexto();
		if (!a) return;
		const { c, out } = a;
		const t0 = c.currentTime + 0.02;
		const notas = [293.66, 369.99, 440, 587.33, 659.25];
		notas.forEach((f, i) => {
			nota(
				c,
				out,
				f,
				t0 + i * 0.055,
				1.45 - i * 0.08,
				i === 3 ? 0.14 : 0.1,
				i < 2 ? 'triangle' : 'sine'
			);
		});
		tambor(c, out, t0, 125, 0.16);
	}

	function tocarAplausos() {
		const a = contexto();
		if (!a) return;
		const { c, out } = a;
		const t0 = c.currentTime + 0.02;
		for (let i = 0; i < 28; i++) {
			const atraso = i * 0.055 + (i % 3) * 0.017;
			const envoltorio = Math.sin(((i + 1) / 29) * Math.PI);
			const freq = 950 + ((i * 271) % 1300);
			golpeRuido(c, out, t0 + atraso, 0.095, 0.045 + envoltorio * 0.075, freq, 'bandpass', 1.8);
		}
		nota(c, out, 587.33, t0 + 0.08, 0.7, 0.05, 'sine');
		nota(c, out, 880, t0 + 0.16, 0.8, 0.045, 'sine');
	}

	function tocarEpico() {
		const a = contexto();
		if (!a) return;
		const { c, out } = a;
		const t0 = c.currentTime + 0.02;
		tambor(c, out, t0, 140, 0.24);
		tambor(c, out, t0 + 0.18, 120, 0.2);
		nota(c, out, 146.83, t0, 1.8, 0.12, 'sawtooth');
		nota(c, out, 220, t0 + 0.16, 1.6, 0.11, 'triangle');
		nota(c, out, 293.66, t0 + 0.32, 1.7, 0.14, 'sawtooth');
		nota(c, out, 440, t0 + 0.32, 1.7, 0.12, 'triangle');
		nota(c, out, 587.33, t0 + 0.34, 1.8, 0.11, 'sine');
		golpeRuido(c, out, t0 + 0.32, 0.9, 0.08, 5200, 'highpass', 0.8);
	}

	function tocarRisadas() {
		const a = contexto();
		if (!a) return;
		const { c, out } = a;
		const t0 = c.currentTime + 0.02;
		tambor(c, out, t0, 185, 0.2);
		golpeRuido(c, out, t0, 0.09, 0.11, 1800, 'bandpass', 1.5);
		tambor(c, out, t0 + 0.19, 130, 0.24);
		golpeRuido(c, out, t0 + 0.4, 0.65, 0.14, 5800, 'highpass', 0.7);
	}

	function tocarDramatico() {
		const a = contexto();
		if (!a) return;
		const { c, out } = a;
		const t0 = c.currentTime + 0.02;
		const passos: [number, number, number, number][] = [
			[311.13, 0, 0.28, 302],
			[293.66, 0.3, 0.28, 285],
			[277.18, 0.6, 0.28, 268],
			[261.63, 0.9, 0.78, 232]
		];
		for (const [f, atraso, dur, fFim] of passos) {
			const osc = c.createOscillator();
			const filtro = c.createBiquadFilter();
			const ganho = c.createGain();
			osc.type = 'sawtooth';
			osc.frequency.setValueAtTime(f, t0 + atraso);
			osc.frequency.exponentialRampToValueAtTime(fFim, t0 + atraso + dur);
			filtro.type = 'lowpass';
			filtro.frequency.setValueAtTime(920, t0 + atraso);
			filtro.frequency.exponentialRampToValueAtTime(420, t0 + atraso + dur);
			ganho.gain.setValueAtTime(0.0001, t0 + atraso);
			ganho.gain.exponentialRampToValueAtTime(0.16, t0 + atraso + 0.04);
			ganho.gain.exponentialRampToValueAtTime(0.0001, t0 + atraso + dur);
			osc.connect(filtro);
			filtro.connect(ganho);
			ganho.connect(out);
			osc.start(t0 + atraso);
			osc.stop(t0 + atraso + dur + 0.03);
		}
	}

	function tocarMisterio() {
		const a = contexto();
		if (!a) return;
		const { c, out } = a;
		const t0 = c.currentTime + 0.02;
		const golpes: [number, number, number][] = [
			[196, 0, 0.22],
			[185, 0.24, 0.22],
			[138.59, 0.48, 1.15]
		];
		for (const [f, atraso, dur] of golpes) {
			nota(c, out, f, t0 + atraso, dur, 0.16, 'sawtooth');
			nota(c, out, f * 1.5, t0 + atraso, dur, 0.1, 'triangle');
			tambor(c, out, t0 + atraso, f * 0.8, 0.18);
		}
	}

	function tocarHype() {
		const a = contexto();
		if (!a) return;
		const { c, out } = a;
		const t0 = c.currentTime + 0.02;
		const toques: [number, number][] = [
			[0, 0.14],
			[0.18, 0.14],
			[0.36, 0.62]
		];
		for (const [atraso, dur] of toques) {
			for (const mult of [1, 1.008, 1.5]) {
				const osc = c.createOscillator();
				const filtro = c.createBiquadFilter();
				const ganho = c.createGain();
				osc.type = 'sawtooth';
				osc.frequency.setValueAtTime(440 * mult, t0 + atraso);
				osc.frequency.exponentialRampToValueAtTime(466.16 * mult, t0 + atraso + 0.04);
				filtro.type = 'bandpass';
				filtro.frequency.setValueAtTime(1400, t0 + atraso);
				filtro.Q.setValueAtTime(1.1, t0 + atraso);
				ganho.gain.setValueAtTime(0.0001, t0 + atraso);
				ganho.gain.exponentialRampToValueAtTime(0.12, t0 + atraso + 0.02);
				ganho.gain.exponentialRampToValueAtTime(0.0001, t0 + atraso + dur);
				osc.connect(filtro);
				filtro.connect(ganho);
				ganho.connect(out);
				osc.start(t0 + atraso);
				osc.stop(t0 + atraso + dur + 0.03);
			}
		}
	}

	function tocarEmocao() {
		const a = contexto();
		if (!a) return;
		const { c, out } = a;
		const t0 = c.currentTime + 0.02;
		const arpejo = [261.63, 329.63, 392, 493.88, 523.25, 659.25, 783.99];
		arpejo.forEach((f, i) => {
			nota(c, out, f, t0 + i * 0.085, 1.5, 0.085, 'sine');
			nota(c, out, f * 2, t0 + i * 0.085, 0.7, 0.025, 'triangle');
		});
	}

	function tocarRufar(duracaoMs = 2100) {
		parar(120);
		const a = contexto();
		if (!a) return;
		const totalBatidas = Math.max(8, Math.floor(duracaoMs / 85));
		for (let i = 0; i < totalBatidas; i++) {
			agendar(
				() => {
					const audio = contexto();
					if (!audio) return;
					const { c, out } = audio;
					const t0 = c.currentTime;
					const p = (i + 1) / totalBatidas;
					golpeRuido(c, out, t0, 0.065, 0.045 + p * 0.085, 1450 + p * 500, 'bandpass', 1.6);
					if (i % 2 === 0) {
						tambor(c, out, t0, 120 + p * 18, 0.05 + p * 0.06);
					}
				},
				Math.round((i / totalBatidas) * duracaoMs)
			);
		}
	}

	function tocarCortinaSintetizada() {
		const a = contexto();
		if (!a) return;
		const { c, out } = a;
		const t0 = c.currentTime + 0.02;
		nota(c, out, 196, t0, 0.8, 0.09, 'triangle');
		nota(c, out, 293.66, t0 + 0.09, 0.75, 0.07, 'sine');
	}

	function tocarSuspenseSintetizado(duracaoMs: number) {
		const a = contexto();
		if (!a) return;
		const pulsos = duracaoMs >= 2000 ? 9 : 3;
		const intervalo = Math.max(180, Math.floor((duracaoMs - 260) / pulsos));
		for (let i = 0; i < pulsos; i++) {
			agendar(() => {
				const audio = contexto();
				if (!audio) return;
				const { c, out } = audio;
				const t0 = c.currentTime;
				const progresso = (i + 1) / pulsos;
				tambor(c, out, t0, 108 + progresso * 34, 0.09 + progresso * 0.1);
				golpeRuido(c, out, t0 + 0.02, 0.06, 0.025 + progresso * 0.055, 1500, 'bandpass', 1.8);
			}, i * intervalo);
		}
	}

	function cortina(audioCustomId?: string | null) {
		if (audioCustomId && brutos.has(audioCustomId)) {
			const minhaGeracao = geracao + 1;
			void tocarPersonalizado(audioCustomId, { duracaoMaxMs: 3200, fadeOutMs: 300 }).then((ok) => {
				if (!ok && minhaGeracao === geracao) tocarCortinaSintetizada();
			});
			return;
		}
		tocarCortinaSintetizada();
	}

	function suspense(duracaoMs: number, audioCustomId?: string | null) {
		parar(120);
		if (audioCustomId && brutos.has(audioCustomId)) {
			const minhaGeracao = geracao + 1;
			void tocarPersonalizado(audioCustomId, { duracaoMaxMs: duracaoMs, fadeOutMs: 280 }).then(
				(ok) => {
					if (!ok && minhaGeracao === geracao) tocarSuspenseSintetizado(duracaoMs);
				}
			);
			return;
		}
		tocarSuspenseSintetizado(duracaoMs);
	}

	function vencedor(efeito: EfeitoSomCategoria = 'fanfarra', audioPadraoId?: string | null) {
		parar(180);
		const customId = idDoAudioCustom(efeito);
		if (customId) {
			if (brutos.has(customId)) {
				const minhaGeracao = geracao + 1;
				void tocarPersonalizado(customId).then((ok) => {
					if (!ok && minhaGeracao === geracao) tocarFanfarra();
				});
				return;
			}
			tocarFanfarra();
			return;
		}
		if (efeito === 'fanfarra' && audioPadraoId && brutos.has(audioPadraoId)) {
			const minhaGeracao = geracao + 1;
			void tocarPersonalizado(audioPadraoId).then((ok) => {
				if (!ok && minhaGeracao === geracao) tocarFanfarra();
			});
			return;
		}
		switch (efeito) {
			case 'nenhum':
				return;
			case 'aplausos':
				tocarAplausos();
				return;
			case 'epico':
				tocarEpico();
				return;
			case 'risadas':
				tocarRisadas();
				return;
			case 'dramatico':
				tocarDramatico();
				return;
			case 'misterio':
				tocarMisterio();
				return;
			case 'hype':
				tocarHype();
				return;
			case 'emocao':
				tocarEmocao();
				return;
			case 'fanfarra':
			default:
				tocarFanfarra();
		}
	}

	function reacao(id: ReacaoPalcoId) {
		if (id === 'rufar') {
			tocarRufar();
			return;
		}
		vencedor(id);
	}

	function aoMudarTocando(cb: ((ativo: boolean) => void) | null) {
		observadorTocando = cb;
	}

	function obterNivelAudio(): number {
		if (!analisador || !dadosAudio || !ctx || ctx.state !== 'running') return 0;
		analisador.getByteFrequencyData(dadosAudio);
		let soma = 0;
		for (let i = 0; i < dadosAudio.length; i++) soma += dadosAudio[i]!;
		return Math.min(1, soma / (dadosAudio.length * 165));
	}

	function destruir() {
		parar();
		observadorTocando = null;
		brutos.clear();
		decodificados.clear();
		decodificando.clear();
		if (ctx) {
			void ctx.close().catch(() => {});
			ctx = null;
			saida = null;
			analisador = null;
			dadosAudio = null;
			bufferRuido = null;
		}
	}

	return {
		desbloquear,
		carregarPersonalizados,
		registrarPersonalizado,
		aoMudarTocando,
		cortina,
		suspense,
		vencedor,
		reacao,
		tocarPersonalizado,
		obterNivelAudio,
		parar,
		destruir
	};
}
