/**
 * O áudio que o Asa ouve: os limites, o formato e se há voz nele. A tela monta o arquivo, o servidor
 * confere.
 */

/** Um canal, 16 bits e 16 mil amostras por segundo: é o que o modelo lê. */
export const TAXA = 16_000;
export const MAX_SEGUNDOS = 30;
/** Por pessoa por dia, à parte das mensagens. */
export const LIMITE_DIARIO_AUDIOS = 30;

const CABECALHO = 44;
export const MAX_BYTES_DO_AUDIO = CABECALHO + MAX_SEGUNDOS * TAXA * 2;

export type EventoDoAudio =
	/** Quantas pessoas o modelo atende antes desta. */
	| { tipo: 'espera'; naFrente: number }
	/** O que foi dito. */
	| { tipo: 'fim'; texto: string }
	| { tipo: 'erro'; erro: string };

export const NAO_DEU_PARA_OUVIR =
	'Não deu para ouvir. Fale mais perto do microfone e tente de novo.';

function cabecalhoWav(amostras: number): Uint8Array<ArrayBuffer> {
	const bytes = new Uint8Array(CABECALHO);
	const v = new DataView(bytes.buffer);
	const escrever = (onde: number, texto: string) =>
		[...texto].forEach((letra, i) => v.setUint8(onde + i, letra.charCodeAt(0)));
	escrever(0, 'RIFF');
	v.setUint32(4, CABECALHO - 8 + amostras * 2, true);
	escrever(8, 'WAVEfmt ');
	v.setUint32(16, 16, true);
	v.setUint16(20, 1, true); // PCM
	v.setUint16(22, 1, true); // um canal
	v.setUint32(24, TAXA, true);
	v.setUint32(28, TAXA * 2, true); // bytes por segundo
	v.setUint16(32, 2, true); // bytes por amostra
	v.setUint16(34, 16, true); // bits por amostra
	escrever(36, 'data');
	v.setUint32(40, amostras * 2, true);
	return bytes;
}

export function montarWav(amostras: Int16Array): Uint8Array<ArrayBuffer> {
	const wav = new Uint8Array(CABECALHO + amostras.length * 2);
	wav.set(cabecalhoWav(amostras.length));
	const v = new DataView(wav.buffer, CABECALHO);
	amostras.forEach((x, i) => v.setInt16(i * 2, x, true));
	return wav;
}

/**
 * As amostras, só de um arquivo igual ao que `montarWav` faz. Qualquer outro é recusado: assim, nada
 * além de som chega ao programa que abre o áudio.
 */
export function lerWav(bytes: Uint8Array): Int16Array | null {
	const som = bytes.byteLength - CABECALHO;
	if (som < 0 || som % 2 !== 0) return null;
	if (!cabecalhoWav(som / 2).every((b, i) => b === bytes[i])) return null;
	const v = new DataView(bytes.buffer, bytes.byteOffset + CABECALHO, som);
	return Int16Array.from({ length: som / 2 }, (_, i) => v.getInt16(i * 2, true));
}

/** 30 milésimos de segundo. */
const JANELA = (TAXA * 30) / 1000;
/** Fala de verdade passa de -45 dB; o chiado de um microfone sem voz fica abaixo de -50. */
const ALTURA_MINIMA = 32_768 * 10 ** (-50 / 20);
/** Um quarto de segundo: "sim" passa, um estalo não. */
const JANELAS_COM_SOM = 8;

/** Há som bastante para ser voz? Sem isto, um modelo leve responde ao silêncio com invenção. */
export function temSom(amostras: Int16Array): boolean {
	let altas = 0;
	for (let i = 0; i + JANELA <= amostras.length; i += JANELA) {
		let soma = 0;
		for (let j = i; j < i + JANELA; j++) soma += amostras[j]! ** 2;
		if (Math.sqrt(soma / JANELA) > ALTURA_MINIMA && ++altas >= JANELAS_COM_SOM) return true;
	}
	return false;
}
