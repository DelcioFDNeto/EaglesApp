/**
 * Efeitos sonoros opcionais da cerimônia sintetizados via Web Audio API.
 * Começa desligado por padrão; zero arquivos externos ou rede.
 */

export type SomCerimonia = {
	cortina: () => void;
	suspense: (duracaoMs: number) => void;
	vencedor: () => void;
	parar: () => void;
	destruir: () => void;
};

type AudioWindow = Window & {
	webkitAudioContext?: typeof AudioContext;
};

export function criarSomCerimonia(): SomCerimonia {
	let ctx: AudioContext | null = null;
	let timers: ReturnType<typeof setTimeout>[] = [];

	function contexto(): AudioContext | null {
		if (typeof window === 'undefined') return null;
		const Ctor = window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
		if (!Ctor) return null;
		ctx ??= new Ctor();
		if (ctx.state === 'suspended') {
			void ctx.resume().catch(() => {});
		}
		return ctx;
	}

	function parar() {
		for (const t of timers) clearTimeout(t);
		timers = [];
	}

	function nota(
		c: AudioContext,
		freq: number,
		inicio: number,
		duracao: number,
		ganhoPico: number,
		tipo: OscillatorType = 'sine'
	) {
		const osc = c.createOscillator();
		const ganho = c.createGain();
		osc.type = tipo;
		osc.frequency.setValueAtTime(freq, inicio);
		ganho.gain.setValueAtTime(0.0001, inicio);
		ganho.gain.exponentialRampToValueAtTime(ganhoPico, inicio + Math.min(0.04, duracao * 0.25));
		ganho.gain.exponentialRampToValueAtTime(0.0001, inicio + duracao);
		osc.connect(ganho);
		ganho.connect(c.destination);
		osc.start(inicio);
		osc.stop(inicio + duracao + 0.02);
	}

	function cortina() {
		const c = contexto();
		if (!c) return;
		const t0 = c.currentTime + 0.02;
		// Acorde grave e quente subindo de leve ao abrir a cortina.
		nota(c, 196, t0, 0.75, 0.055, 'triangle');
		nota(c, 293.66, t0 + 0.08, 0.7, 0.04, 'sine');
	}

	function suspense(duracaoMs: number) {
		parar();
		const c = contexto();
		if (!c) return;
		const pulsos = duracaoMs >= 2000 ? 7 : 2;
		const intervalo = Math.max(220, Math.floor((duracaoMs - 300) / pulsos));
		for (let i = 0; i < pulsos; i++) {
			const timer = setTimeout(() => {
				const audio = contexto();
				if (!audio) return;
				const t0 = audio.currentTime;
				const progresso = (i + 1) / pulsos;
				// Pulso grave suave (timpano sutil) crescendo levemente até a revelação.
				const osc = audio.createOscillator();
				const ganho = audio.createGain();
				osc.type = 'sine';
				osc.frequency.setValueAtTime(110 + progresso * 24, t0);
				osc.frequency.exponentialRampToValueAtTime(64, t0 + 0.18);
				ganho.gain.setValueAtTime(0.0001, t0);
				ganho.gain.exponentialRampToValueAtTime(0.06 + progresso * 0.05, t0 + 0.02);
				ganho.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
				osc.connect(ganho);
				ganho.connect(audio.destination);
				osc.start(t0);
				osc.stop(t0 + 0.24);
			}, i * intervalo);
			timers.push(timer);
		}
	}

	function vencedor() {
		parar();
		const c = contexto();
		if (!c) return;
		const t0 = c.currentTime + 0.02;
		// Fanfarra curta e brilhante em Ré maior 9 (calorosa e solene).
		const notas = [293.66, 369.99, 440, 587.33, 659.25];
		notas.forEach((f, i) => {
			nota(
				c,
				f,
				t0 + i * 0.055,
				1.35 - i * 0.08,
				i === 3 ? 0.075 : 0.055,
				i < 2 ? 'triangle' : 'sine'
			);
		});
	}

	function destruir() {
		parar();
		if (ctx) {
			void ctx.close().catch(() => {});
			ctx = null;
		}
	}

	return { cortina, suspense, vencedor, parar, destruir };
}
