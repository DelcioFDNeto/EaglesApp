/** O áudio que o Asa ouve: o formato que a tela manda e o servidor confere. */
import { describe, expect, it } from 'vitest';
import {
	MAX_BYTES_DO_AUDIO,
	MAX_SEGUNDOS,
	TAXA,
	lerWav,
	montarWav,
	temSom
} from '$shared/audio-ia';
import { paraWav } from '$lib/assistente/gravador';

/** Um tom, do silêncio (0) ao mais alto que cabe (1). */
const tom = (segundos: number, altura: number, taxa = TAXA) =>
	Float32Array.from(
		{ length: Math.round(segundos * taxa) },
		(_, i) => altura * Math.sin((2 * Math.PI * 220 * i) / taxa)
	);
const inteiras = (som: Float32Array) => Int16Array.from(som, (x) => Math.round(x * 32767));
const texto = (bytes: Uint8Array, de: number, ate: number) =>
	String.fromCharCode(...bytes.slice(de, ate));

describe('o WAV', () => {
	it('mono, 16 bits, 16 mil amostras por segundo', () => {
		const wav = montarWav(new Int16Array([1, -2, 300]));
		const v = new DataView(wav.buffer);
		expect(wav.byteLength).toBe(44 + 6);
		expect([texto(wav, 0, 4), texto(wav, 8, 16), texto(wav, 36, 40)]).toEqual([
			'RIFF',
			'WAVEfmt ',
			'data'
		]);
		expect(v.getUint32(4, true)).toBe(wav.byteLength - 8);
		expect(v.getUint16(20, true)).toBe(1); // PCM
		expect(v.getUint16(22, true)).toBe(1);
		expect(v.getUint32(24, true)).toBe(16_000);
		expect(v.getUint32(28, true)).toBe(32_000);
		expect(v.getUint16(34, true)).toBe(16);
		expect(v.getUint32(40, true)).toBe(6);
	});

	it('o que a tela monta, o servidor lê de volta', () => {
		const amostras = inteiras(tom(0.1, 0.5));
		expect(lerWav(montarWav(amostras))).toEqual(amostras);
	});

	it('lê também quando os bytes não começam no início da memória', () => {
		const wav = montarWav(new Int16Array([5, 6, 7]));
		const maior = new Uint8Array(wav.byteLength + 3);
		maior.set(wav, 3);
		expect(lerWav(maior.subarray(3))).toEqual(new Int16Array([5, 6, 7]));
	});

	it('qualquer coisa além do som é recusada', () => {
		const wav = montarWav(new Int16Array(100));
		const com = (mudar: (b: Uint8Array) => void) => {
			const outro = wav.slice();
			mudar(outro);
			return lerWav(outro);
		};
		expect(lerWav(new Uint8Array())).toBeNull();
		expect(lerWav(wav.slice(0, 43))).toBeNull();
		expect(lerWav(wav.slice(0, -1))).toBeNull(); // meia amostra
		expect(lerWav(wav.slice(0, -2))).toBeNull(); // menos do que o cabeçalho diz
		expect(lerWav(new Uint8Array([...wav, 0, 0]))).toBeNull(); // sobra escondida no fim
		expect(com((b) => (b[0] = 0x4f))).toBeNull(); // outro arquivo
		expect(com((b) => (b[20] = 3))).toBeNull(); // outro formato de amostra
		expect(com((b) => (b[22] = 2))).toBeNull(); // dois canais
		expect(com((b) => (b[24] = 0))).toBeNull(); // outra taxa
		expect(com((b) => (b[34] = 8))).toBeNull(); // 8 bits
	});

	it('30 segundos cabem no limite, e nada mais', () => {
		expect(montarWav(new Int16Array(MAX_SEGUNDOS * TAXA)).byteLength).toBe(MAX_BYTES_DO_AUDIO);
	});
});

describe('há voz para ouvir?', () => {
	it('silêncio e chiado baixo, não', () => {
		expect(temSom(new Int16Array(TAXA * 3))).toBe(false);
		expect(temSom(inteiras(tom(3, 0.003)))).toBe(false);
	});

	it('um estalo no meio do silêncio, não', () => {
		const som = new Int16Array(TAXA * 2);
		som.set(inteiras(tom(0.1, 0.8)), 8000);
		expect(temSom(som)).toBe(false);
	});

	it('um "sim" dito baixo, sim', () => {
		const som = new Int16Array(TAXA * 2);
		som.set(inteiras(tom(0.35, 0.02)), 8000);
		expect(temSom(som)).toBe(true);
	});
});

describe('do microfone para o WAV', () => {
	const altura = (amostras: Int16Array) => Math.max(...amostras) / 32767;

	it('48 mil amostras viram 16 mil, com a mesma altura e o mesmo tempo', () => {
		const amostras = lerWav(paraWav([tom(1, 0.5, 48_000)], 48_000))!;
		expect(amostras.length).toBe(TAXA);
		expect(altura(amostras)).toBeCloseTo(0.5, 1);
	});

	it('taxa que não é múltipla (44.100) também', () => {
		const amostras = lerWav(paraWav([tom(2, 0.5, 44_100)], 44_100))!;
		expect(amostras.length).toBe(2 * TAXA);
		expect(altura(amostras)).toBeCloseTo(0.5, 1);
	});

	it('dois canais viram um, pela média', () => {
		const amostras = lerWav(paraWav([tom(1, 0.8), new Float32Array(TAXA)], TAXA))!;
		expect(altura(amostras)).toBeCloseTo(0.4, 1);
	});

	it('som que estoura fica no teto, sem virar ao contrário', () => {
		const amostras = lerWav(paraWav([new Float32Array([2, -2, 1, -1])], TAXA))!;
		expect([...amostras]).toEqual([32767, -32768, 32767, -32768]);
	});

	it('o que passa de 30 segundos fica de fora', () => {
		expect(paraWav([new Float32Array(TAXA * 31)], TAXA).byteLength).toBe(MAX_BYTES_DO_AUDIO);
	});
});
