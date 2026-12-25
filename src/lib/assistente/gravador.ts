/** O microfone do aparelho: grava a voz e entrega o WAV que o servidor aceita. */
import { MAX_SEGUNDOS, TAXA, montarWav } from '$shared/audio-ia';

export type Gravacao = {
	/** A altura da voz agora, de 0 a 1. */
	altura(): number;
	/** Fecha o microfone e entrega o que foi dito. */
	terminar(): Promise<Uint8Array<ArrayBuffer>>;
	/** Fecha o microfone e joga fora. */
	cancelar(): void;
};

/** Fora de HTTPS o navegador não oferece o microfone. */
export const daParaGravar = (): boolean =>
	Boolean(navigator.mediaDevices?.getUserMedia) &&
	typeof MediaRecorder !== 'undefined' &&
	typeof OfflineAudioContext !== 'undefined';

/**
 * `aoCair`: não dá para continuar gravando. A pessoa saiu do app, ou o sistema fechou o microfone,
 * por uma ligação ou pela permissão retirada.
 */
export async function gravar(aoCair: () => void): Promise<Gravacao> {
	const microfone = await navigator.mediaDevices.getUserMedia({
		audio: {
			channelCount: 1,
			echoCancellation: true,
			noiseSuppression: true,
			autoGainControl: true
		}
	});
	const contexto = new AudioContext();
	const aoEsconder = () => {
		if (document.hidden) aoCair();
	};
	const fechar = () => {
		document.removeEventListener('visibilitychange', aoEsconder);
		for (const faixa of microfone.getTracks()) {
			faixa.onended = null;
			faixa.stop();
		}
		void contexto.close().catch(() => {});
	};
	try {
		const pedacos: Blob[] = [];
		const gravador = new MediaRecorder(microfone);
		gravador.ondataavailable = (e) => pedacos.push(e.data);
		const parou = new Promise<void>((ok) => (gravador.onstop = () => ok()));

		const medidor = contexto.createAnalyser();
		medidor.fftSize = 1024;
		contexto.createMediaStreamSource(microfone).connect(medidor);
		void contexto.resume().catch(() => {});
		const onda = new Float32Array(medidor.fftSize);

		for (const faixa of microfone.getTracks()) faixa.onended = aoCair;
		document.addEventListener('visibilitychange', aoEsconder);
		gravador.start();
		return {
			altura() {
				medidor.getFloatTimeDomainData(onda);
				const media = Math.sqrt(onda.reduce((soma, x) => soma + x * x, 0) / onda.length);
				// De -50 dB, o quarto em silêncio, a -15 dB, a voz perto do aparelho.
				return Math.max(0, Math.min(1, (20 * Math.log10(media || 1e-9) + 50) / 35));
			},
			async terminar() {
				if (gravador.state !== 'inactive') gravador.stop();
				await parou;
				fechar();
				return decodificar(await new Blob(pedacos, { type: gravador.mimeType }).arrayBuffer());
			},
			cancelar: fechar
		};
	} catch (erro) {
		fechar();
		throw erro;
	}
}

/** O navegador já entrega em 16 mil amostras. O que só trabalha em 44,1 mil deixa a conta para nós. */
async function decodificar(gravado: ArrayBuffer): Promise<Uint8Array<ArrayBuffer>> {
	let contexto: OfflineAudioContext;
	try {
		contexto = new OfflineAudioContext(1, 1, TAXA);
	} catch {
		contexto = new OfflineAudioContext(1, 1, 44_100);
	}
	const som = await contexto.decodeAudioData(gravado);
	return paraWav(
		Array.from({ length: som.numberOfChannels }, (_, i) => som.getChannelData(i)),
		som.sampleRate
	);
}

/** Junta os canais, leva para 16 mil amostras por segundo e corta no limite. */
export function paraWav(canais: Float32Array[], taxa: number): Uint8Array<ArrayBuffer> {
	const passo = taxa / TAXA;
	const total = Math.min(Math.round(canais[0]!.length / passo), MAX_SEGUNDOS * TAXA);
	const amostras = new Int16Array(total);
	for (let i = 0; i < total; i++) {
		const de = Math.floor(i * passo);
		const ate = Math.min(Math.max(de + 1, Math.floor((i + 1) * passo)), canais[0]!.length);
		let soma = 0;
		for (const canal of canais) for (let j = de; j < ate; j++) soma += canal[j]!;
		const x = Math.max(-1, Math.min(1, soma / ((ate - de) * canais.length)));
		amostras[i] = Math.round(x < 0 ? x * 32_768 : x * 32_767);
	}
	return montarWav(amostras);
}

const PORQUES: Record<string, string> = {
	NotAllowedError:
		'O microfone está bloqueado para o app. Libere nas permissões do navegador e tente de novo.',
	NotFoundError: 'Não há microfone neste aparelho.',
	NotReadableError: 'Outro programa está usando o microfone. Feche e tente de novo.'
};
export const porqueNaoGravou = (erro: unknown): string =>
	PORQUES[(erro as Error | null)?.name ?? ''] ??
	'Não deu para abrir o microfone. Tente de novo ou escreva.';
