import { createHash, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { limparImagem } from './imagem';
import { Recusa } from './recusa';

/**
 * Serviço de mídias: o único lugar que abre arquivo enviado nos fluxos de
 * convite e momentos. Roda num container sem internet e sem banco; só a API
 * fala com ele, sempre com o cabeçalho `x-midias-chave`.
 */
export type ConfigServico = {
	/** Pasta com `quarentena/` e `acervo/` (o volume do container). */
	raiz: string;
	/** Segredo compartilhado com a API (32+ caracteres). */
	chave: string;
	/** Lado menor máximo do vídeo convertido, em px. */
	ladoMenorVideo: number;
	/** Duração máxima do vídeo, em segundos. */
	maxSegundosVideo: number;
	/** Tempo máximo de uma conversão, em milissegundos. */
	tempoMaxMs: number;
};

/** Corpo de cada pedido até 8 MB (imagem a limpar ou parte de um envio). */
export const MAX_CORPO = 8 * 1024 * 1024;
/** Além disso, nem vale a pena ler o resto do corpo: fecha a conexão. */
const MAX_DESCARTE = 64 * 1024 * 1024;

function inteiro(valor: string | undefined, padrao: number, nome: string): number {
	if (valor === undefined || valor.trim() === '') return padrao;
	const n = Number(valor);
	if (!Number.isInteger(n) || n <= 0)
		throw new Error(`${nome} precisa ser um número inteiro maior que zero.`);
	return n;
}

export function configDoAmbiente(env: NodeJS.ProcessEnv = process.env): ConfigServico {
	const chave = env.MIDIAS_CHAVE ?? '';
	if (chave.length < 32) {
		throw new Error(
			'MIDIAS_CHAVE precisa ter pelo menos 32 caracteres (use openssl rand -hex 32).'
		);
	}
	return {
		raiz: env.MIDIAS_RAIZ?.trim() || '/dados',
		chave,
		ladoMenorVideo: inteiro(env.MIDIAS_VIDEO_ALTURA, 720, 'MIDIAS_VIDEO_ALTURA'),
		maxSegundosVideo: inteiro(env.MIDIAS_VIDEO_MAX_SEGUNDOS, 180, 'MIDIAS_VIDEO_MAX_SEGUNDOS'),
		tempoMaxMs: inteiro(env.MIDIAS_TEMPO_MAX_SEGUNDOS, 900, 'MIDIAS_TEMPO_MAX_SEGUNDOS') * 1000
	};
}

const resumo = (texto: string) => createHash('sha256').update(texto).digest();

export function responderJson(res: ServerResponse, status: number, corpo: unknown): void {
	const texto = JSON.stringify(corpo);
	res.writeHead(status, {
		'Content-Type': 'application/json; charset=utf-8',
		'Content-Length': Buffer.byteLength(texto),
		'Cache-Control': 'no-store'
	});
	res.end(texto);
}

class CorpoGrande extends Error {}

/**
 * Lê o corpo até `max` bytes. Acima disso descarta o resto (para a resposta
 * 413 chegar inteira) e falha com `CorpoGrande`; muito acima, corta a conexão.
 */
export function lerCorpo(req: IncomingMessage, max = MAX_CORPO): Promise<Buffer> {
	return new Promise((ok, falha) => {
		const declarado = Number(req.headers['content-length'] ?? 0);
		if (declarado > MAX_DESCARTE) {
			req.destroy();
			falha(new CorpoGrande());
			return;
		}
		const partes: Buffer[] = [];
		let total = 0;
		let grande = declarado > max;
		req.on('data', (pedaco: Buffer) => {
			total += pedaco.length;
			if (total > MAX_DESCARTE) {
				req.destroy();
				falha(new CorpoGrande());
				return;
			}
			if (total > max) grande = true;
			if (!grande) partes.push(pedaco);
		});
		req.on('end', () => (grande ? falha(new CorpoGrande()) : ok(Buffer.concat(partes, total))));
		req.on('error', falha);
	});
}

export function criarServidorMidias(cfg: ConfigServico): Server {
	const chaveCerta = resumo(cfg.chave);

	/** Comparação em tempo constante, sobre o resumo (tamanhos iguais sempre). */
	function chaveConfere(req: IncomingMessage): boolean {
		const recebida = req.headers['x-midias-chave'];
		if (typeof recebida !== 'string' || recebida.length === 0) return false;
		return timingSafeEqual(resumo(recebida), chaveCerta);
	}

	async function rota(req: IncomingMessage, res: ServerResponse): Promise<void> {
		if (!chaveConfere(req)) {
			req.resume();
			responderJson(res, 401, { erro: 'nao_autorizado' });
			return;
		}
		const url = new URL(req.url ?? '/', 'http://midias');

		if (req.method === 'GET' && url.pathname === '/saude') {
			res.writeHead(200, {
				'Content-Type': 'text/plain; charset=utf-8',
				'Cache-Control': 'no-store'
			});
			res.end('ok');
			return;
		}

		if (req.method === 'POST' && url.pathname === '/limpar-imagem') {
			const destino = url.searchParams.get('destino');
			if (destino !== 'arte' && destino !== 'anexo') {
				req.resume();
				responderJson(res, 400, { erro: 'destino_invalido' });
				return;
			}
			const limpa = await limparImagem(await lerCorpo(req), destino);
			res.writeHead(200, {
				'Content-Type': limpa.mime,
				'Content-Length': limpa.bytes.length,
				'X-Content-Type-Options': 'nosniff',
				'Cache-Control': 'no-store'
			});
			res.end(limpa.bytes);
			return;
		}

		req.resume();
		responderJson(res, 404, { erro: 'nao_encontrado' });
	}

	return createServer((req, res) => {
		rota(req, res).catch((e: unknown) => {
			if (res.headersSent) {
				res.destroy();
				return;
			}
			if (e instanceof CorpoGrande) {
				responderJson(res, 413, { erro: 'corpo_grande' });
			} else if (e instanceof Recusa) {
				responderJson(res, 422, { codigo: e.codigo, mensagem: e.message });
			} else {
				console.error('[midias] erro inesperado:', e);
				responderJson(res, 500, { erro: 'interno' });
			}
		});
	});
}
