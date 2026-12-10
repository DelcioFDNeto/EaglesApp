import { describe, expect, it } from 'vitest';
import { argsCapa, argsConverter, argsProbe, FORMATOS_VIDEO } from '../../src/midias/video';
import { intervaloPedido } from '../../src/midias/armazenamento';

const ENTRADA = '/dados/quarentena/x/original';

/** `-protocol_whitelist file,pipe` vem antes da entrada (o ffmpeg só lê arquivo local). */
function soArquivoLocal(args: string[]) {
	const i = args.indexOf('-protocol_whitelist');
	expect(i).toBeGreaterThanOrEqual(0);
	expect(args[i + 1]).toBe('file,pipe');
	expect(i).toBeLessThan(args.indexOf(ENTRADA));
}

describe('argumentos do ffmpeg e do ffprobe', () => {
	it('as três listas só aceitam arquivo local', () => {
		soArquivoLocal(argsProbe(ENTRADA));
		soArquivoLocal(argsConverter(ENTRADA, '/dados/acervo/x/video.mp4', 720));
		soArquivoLocal(argsCapa(ENTRADA, '/tmp/capa.png', 1));
	});

	it('a conversão tira metadados, capítulos, legendas e dados e põe o índice no começo', () => {
		const args = argsConverter(ENTRADA, '/dados/acervo/x/video.mp4', 720).join(' ');
		expect(args).toContain('-map_metadata -1');
		expect(args).toContain('-map_chapters -1');
		expect(args).toContain('-sn');
		expect(args).toContain('-dn');
		expect(args).toContain('-movflags +faststart');
		expect(args).toContain(
			"scale='if(gte(iw,ih),-2,trunc(min(720,iw)/2)*2)':'if(gte(iw,ih),trunc(min(720,ih)/2)*2,-2)'"
		);
		expect(args).toContain('-c:v libx264 -preset veryfast -crf 23 -pix_fmt yuv420p');
		expect(args).toContain('-c:a aac -b:a 128k');
	});

	it('só MP4/MOV e MKV/WebM contam como vídeo', () => {
		expect(FORMATOS_VIDEO).toEqual(['mov,mp4,m4a,3gp,3g2,mj2', 'matroska,webm']);
	});
});

describe('intervaloPedido (cabeçalho Range)', () => {
	it('sem Range, o arquivo inteiro', () => {
		expect(intervaloPedido(undefined, 1000)).toBeNull();
	});

	it('bytes=0-1, como o Safari pede', () => {
		expect(intervaloPedido('bytes=0-1', 1000)).toEqual({ inicio: 0, fim: 1 });
	});

	it('bytes=100- vai até o fim', () => {
		expect(intervaloPedido('bytes=100-', 1000)).toEqual({ inicio: 100, fim: 999 });
	});

	it('bytes=-50 são os últimos 50', () => {
		expect(intervaloPedido('bytes=-50', 1000)).toEqual({ inicio: 950, fim: 999 });
	});

	it('fim além do arquivo é cortado no último byte', () => {
		expect(intervaloPedido('bytes=990-5000', 1000)).toEqual({ inicio: 990, fim: 999 });
	});

	it('começo fora do arquivo não dá para atender', () => {
		expect(intervaloPedido('bytes=1000-', 1000)).toBe('fora');
		expect(intervaloPedido('bytes=-0', 1000)).toBe('fora');
	});

	it('Range malformado ou com vários pedaços é ignorado', () => {
		expect(intervaloPedido('bytes=5-2', 1000)).toBeNull();
		expect(intervaloPedido('bytes=0-1,5-9', 1000)).toBeNull();
		expect(intervaloPedido('itens=0-1', 1000)).toBeNull();
	});
});
