/**
 * Envio de fotos e vídeos dos momentos: o arquivo sobe em partes, com até três
 * tentativas por parte, e o aparelho recusa antes vídeo mais longo que o limite.
 */

import { describe, expect, it } from 'vitest';
import {
	ErroDeEnvio,
	enviarEmPartes,
	recusaDeDuracao,
	tipoDoArquivo
} from '../../src/lib/eventos/envio-midia';

const MB = 1024 * 1024;

describe('enviarEmPartes', () => {
	it('11 MB em partes de 5 MB → 3 chamadas com 5, 5 e 1 MB, e o progresso termina em 1', async () => {
		const total = new Blob([new Uint8Array(11 * MB)]);
		const chamadas: Array<[number, number]> = [];
		const progresso: number[] = [];
		await enviarEmPartes({
			total,
			tamanhoParte: 5 * MB,
			pausaMs: 0,
			enviarParte: async (n, parte) => {
				chamadas.push([n, parte.size]);
			},
			aoProgredir: (fracao) => progresso.push(fracao)
		});
		expect(chamadas).toEqual([
			[0, 5 * MB],
			[1, 5 * MB],
			[2, 1 * MB]
		]);
		expect(progresso.at(-1)).toBe(1);
		expect(progresso).toEqual([...progresso].sort((a, b) => a - b));
		expect(progresso.every((f) => f >= 0 && f <= 1)).toBe(true);
	});

	it('uma parte que falha 2 vezes passa na terceira', async () => {
		let tentativas = 0;
		await enviarEmPartes({
			total: new Blob([new Uint8Array(10)]),
			tamanhoParte: 5 * MB,
			pausaMs: 0,
			enviarParte: async () => {
				tentativas++;
				if (tentativas < 3) throw new Error('a rede caiu');
			}
		});
		expect(tentativas).toBe(3);
	});

	it('falhar 3 vezes rejeita sem chamar as seguintes', async () => {
		const chamadas: number[] = [];
		await expect(
			enviarEmPartes({
				total: new Blob([new Uint8Array(11 * MB)]),
				tamanhoParte: 5 * MB,
				pausaMs: 0,
				enviarParte: async (n) => {
					chamadas.push(n);
					if (n === 1) throw new Error('a rede caiu');
				}
			})
		).rejects.toThrow('a rede caiu');
		expect(chamadas).toEqual([0, 1, 1, 1]);
	});

	it('recusa do servidor não é tentada de novo', async () => {
		const chamadas: number[] = [];
		await expect(
			enviarEmPartes({
				total: new Blob([new Uint8Array(11 * MB)]),
				tamanhoParte: 5 * MB,
				pausaMs: 0,
				enviarParte: async (n) => {
					chamadas.push(n);
					throw new ErroDeEnvio('O espaço para fotos e vídeos acabou.', false);
				}
			})
		).rejects.toThrow('O espaço para fotos e vídeos acabou.');
		expect(chamadas).toEqual([0]);
	});
});

describe('recusaDeDuracao', () => {
	it('vídeo mais longo que o limite é recusado com o limite por extenso', () => {
		expect(recusaDeDuracao(180.4, 180)).toBe('O vídeo passa de 3 minutos.');
		expect(recusaDeDuracao(41, 40)).toBe('O vídeo passa de 40 segundos.');
		expect(recusaDeDuracao(61, 60)).toBe('O vídeo passa de 1 minuto.');
	});

	it('no limite, ou sem conseguir ler a duração, o aparelho deixa subir (o servidor confere)', () => {
		expect(recusaDeDuracao(180, 180)).toBeNull();
		expect(recusaDeDuracao(null, 180)).toBeNull();
	});
});

describe('tipoDoArquivo', () => {
	it('vídeo pelo tipo ou, sem tipo, pela extensão; o resto é foto', () => {
		expect(tipoDoArquivo({ type: 'video/mp4', name: 'a.mp4' })).toBe('video');
		expect(tipoDoArquivo({ type: 'video/quicktime', name: 'IMG_0001.MOV' })).toBe('video');
		expect(tipoDoArquivo({ type: '', name: 'clipe.MOV' })).toBe('video');
		expect(tipoDoArquivo({ type: '', name: 'clipe.webm' })).toBe('video');
		expect(tipoDoArquivo({ type: 'image/jpeg', name: 'foto.jpg' })).toBe('foto');
		expect(tipoDoArquivo({ type: '', name: 'IMG_0002.HEIC' })).toBe('foto');
	});
});
