import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { Recusa } from './recusa';

/**
 * Vídeo da galeria com ffmpeg e ffprobe, sempre sem shell, só com arquivo
 * local (`-protocol_whitelist file,pipe`: nada de http, listas HLS etc.).
 */

/** `format_name` do ffprobe aceito como vídeo: MP4/MOV e MKV/WebM. */
export const FORMATOS_VIDEO = ['mov,mp4,m4a,3gp,3g2,mj2', 'matroska,webm'];

const SO_ARQUIVO = ['-protocol_whitelist', 'file,pipe'];
const LADO_CAPA = 480;
/** ffprobe e capa não precisam de mais que isso, mesmo com conversão longa. */
const TEMPO_SONDA_MS = 60_000;

export function argsProbe(entrada: string): string[] {
	return [
		'-v',
		'error',
		...SO_ARQUIVO,
		'-print_format',
		'json',
		'-show_format',
		'-show_streams',
		entrada
	];
}

export function argsConverter(entrada: string, saida: string, ladoMenorMax: number): string[] {
	const a = ladoMenorMax;
	return [
		'-hide_banner',
		'-nostdin',
		...SO_ARQUIVO,
		'-i',
		entrada,
		'-map',
		'0:v:0',
		'-map',
		'0:a:0?',
		'-map_metadata',
		'-1',
		'-map_chapters',
		'-1',
		'-sn',
		'-dn',
		'-vf',
		`scale='if(gte(iw,ih),-2,trunc(min(${a},iw)/2)*2)':'if(gte(iw,ih),trunc(min(${a},ih)/2)*2,-2)'`,
		'-c:v',
		'libx264',
		'-preset',
		'veryfast',
		'-crf',
		'23',
		'-pix_fmt',
		'yuv420p',
		'-c:a',
		'aac',
		'-b:a',
		'128k',
		'-movflags',
		'+faststart',
		'-y',
		saida
	];
}

export function argsCapa(entrada: string, saida: string, segundo: number): string[] {
	return [
		'-hide_banner',
		'-nostdin',
		...SO_ARQUIVO,
		'-ss',
		String(segundo),
		'-i',
		entrada,
		'-frames:v',
		'1',
		'-map_metadata',
		'-1',
		'-y',
		saida
	];
}

type Execucao = { codigo: number | null; saida: string; estourou: boolean };

/** Roda o programa sem shell; passou do tempo, mata o processo. */
function executar(programa: string, args: string[], tempoMaxMs: number): Promise<Execucao> {
	return new Promise((ok, falha) => {
		const filho = spawn(programa, args, { stdio: ['ignore', 'pipe', 'pipe'] });
		let saida = '';
		let estourou = false;
		const limite = setTimeout(() => {
			estourou = true;
			filho.kill('SIGKILL');
		}, tempoMaxMs);
		filho.stdout.setEncoding('utf8');
		filho.stdout.on('data', (pedaco: string) => {
			if (saida.length < 2_000_000) saida += pedaco;
		});
		// O ffmpeg escreve muito no stderr: ler e descartar, para ele não travar.
		filho.stderr.resume();
		filho.on('error', (e) => {
			clearTimeout(limite);
			falha(e);
		});
		filho.on('close', (codigo) => {
			clearTimeout(limite);
			ok({ codigo, saida, estourou });
		});
	});
}

type Sonda = {
	format?: { format_name?: string; duration?: string };
	streams?: Array<{
		codec_type?: string;
		width?: number;
		height?: number;
		duration?: string;
		disposition?: { attached_pic?: number };
	}>;
};

async function sondar(arquivo: string): Promise<Sonda> {
	const r = await executar('ffprobe', argsProbe(arquivo), TEMPO_SONDA_MS);
	if (r.estourou || r.codigo !== 0) throw new Recusa('nao_e_midia');
	try {
		return JSON.parse(r.saida) as Sonda;
	} catch {
		throw new Recusa('nao_e_midia');
	}
}

const faixaDeVideo = (s: Sonda) =>
	(s.streams ?? []).find((f) => f.codec_type === 'video' && f.disposition?.attached_pic !== 1);

/** Capa do vídeo já convertido: quadro do segundo 1 (ou 0), em WebP de até 480 px. */
async function gerarCapa(video: string, destino: string): Promise<void> {
	const png = join(tmpdir(), `capa-${randomUUID()}.png`);
	try {
		for (const segundo of [1, 0]) {
			const r = await executar('ffmpeg', argsCapa(video, png, segundo), TEMPO_SONDA_MS);
			const quadro = await stat(png).catch(() => null);
			if (r.codigo === 0 && quadro && quadro.size > 0) {
				await sharp(png, { limitInputPixels: 50_000_000 })
					.resize({ width: LADO_CAPA, height: LADO_CAPA, fit: 'inside', withoutEnlargement: true })
					.webp()
					.toFile(destino);
				return;
			}
		}
		throw new Recusa('falhou');
	} finally {
		await rm(png, { force: true });
	}
}

/**
 * Converte o vídeo para MP4 H.264/AAC sem metadados, em pé se foi gravado
 * em pé (o ffmpeg aplica a rotação antes da escala) e com o lado menor até
 * `ladoMenorMax`; depois gera a capa. Recusa com o código certo.
 */
export async function processarVideo(
	entrada: string,
	pastaSaida: string,
	o: { ladoMenorMax: number; maxSegundos: number; tempoMaxMs: number }
): Promise<{ largura: number; altura: number; duracaoSegundos: number; bytes: number }> {
	const sonda = await sondar(entrada);
	if (!FORMATOS_VIDEO.includes(sonda.format?.format_name ?? '')) throw new Recusa('nao_e_midia');
	const faixa = faixaDeVideo(sonda);
	if (!faixa) throw new Recusa('sem_video');
	const duracao = Number.parseFloat(sonda.format?.duration ?? faixa.duration ?? '');
	if (Number.isFinite(duracao) && duracao > o.maxSegundos) {
		throw new Recusa('video_longo', o.maxSegundos);
	}

	const video = join(pastaSaida, 'video.mp4');
	const conversao = await executar(
		'ffmpeg',
		argsConverter(entrada, video, o.ladoMenorMax),
		o.tempoMaxMs
	);
	if (conversao.estourou) throw new Recusa('tempo_esgotado');
	if (conversao.codigo !== 0) throw new Recusa('falhou');

	// A duração vem da saída: arquivo sem duração no cabeçalho também é conferido.
	const final = await sondar(video);
	const convertida = faixaDeVideo(final);
	const duracaoFinal = Number.parseFloat(final.format?.duration ?? '');
	if (!convertida?.width || !convertida.height || !Number.isFinite(duracaoFinal)) {
		throw new Recusa('falhou');
	}
	if (duracaoFinal > o.maxSegundos + 1) throw new Recusa('video_longo', o.maxSegundos);

	const capa = join(pastaSaida, 'capa.webp');
	await gerarCapa(video, capa);
	return {
		largura: convertida.width,
		altura: convertida.height,
		duracaoSegundos: Math.round(duracaoFinal),
		bytes: (await stat(video)).size + (await stat(capa)).size
	};
}
