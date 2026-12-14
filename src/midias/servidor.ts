import { createHash, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import {
	CONTENT_TYPE_DA_VARIANTE,
	MAX_PARTES,
	type TipoMidia,
	type VarianteMidia
} from '../lib/shared/midias';
import { criarArmazenamento, intervaloPedido, UUID } from './armazenamento';
import { criarFila } from './fila';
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
/** Limpeza de envios abandonados na quarentena: de hora em hora. */
const INTERVALO_LIMPEZA_MS = 60 * 60 * 1000;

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

const VARIANTES = Object.keys(CONTENT_TYPE_DA_VARIANTE) as VarianteMidia[];

function pedidoValido(corpo: unknown): { tipo: TipoMidia; partes: number } | null {
	if (typeof corpo !== 'object' || corpo === null) return null;
	const { tipo, partes } = corpo as { tipo?: unknown; partes?: unknown };
	if (tipo !== 'foto' && tipo !== 'video') return null;
	if (
		typeof partes !== 'number' ||
		!Number.isInteger(partes) ||
		partes < 1 ||
		partes > MAX_PARTES
	) {
		return null;
	}
	return { tipo, partes };
}

/** Uma versão pronta, inteira ou o pedaço pedido em `Range` (206/416). */
async function servirVariante(
	req: IncomingMessage,
	res: ServerResponse,
	caminho: string,
	variante: VarianteMidia
): Promise<void> {
	const info = await stat(caminho).catch(() => null);
	if (!info?.isFile()) {
		responderJson(res, 404, { erro: 'nao_encontrado' });
		return;
	}
	const total = info.size;
	const pedaco = intervaloPedido(req.headers.range, total);
	const comuns = {
		'Content-Type': CONTENT_TYPE_DA_VARIANTE[variante],
		'Accept-Ranges': 'bytes',
		'X-Content-Type-Options': 'nosniff',
		'Cache-Control': 'no-store'
	};
	if (pedaco === 'fora') {
		res.writeHead(416, { ...comuns, 'Content-Range': `bytes */${total}` });
		res.end();
		return;
	}
	const { inicio, fim } = pedaco ?? { inicio: 0, fim: total - 1 };
	res.writeHead(pedaco ? 206 : 200, {
		...comuns,
		'Content-Length': total === 0 ? 0 : fim - inicio + 1,
		...(pedaco ? { 'Content-Range': `bytes ${inicio}-${fim}/${total}` } : {})
	});
	if (total === 0) {
		res.end();
		return;
	}
	const leitura = createReadStream(caminho, { start: inicio, end: fim });
	leitura.on('error', () => res.destroy());
	leitura.pipe(res);
}

export function criarServidorMidias(cfg: ConfigServico): Server {
	const chaveCerta = resumo(cfg.chave);
	const armazenamento = criarArmazenamento(cfg.raiz);
	const fila = criarFila(cfg, armazenamento);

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
			if (destino !== 'arte' && destino !== 'anexo' && destino !== 'retrato') {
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

		const [raizDaRota, id = '', acao, numero, ...sobra] = url.pathname.split('/').filter(Boolean);
		if ((raizDaRota === 'envios' || raizDaRota === 'midias') && !UUID.test(id)) {
			req.resume();
			responderJson(res, 400, { erro: 'id_invalido' });
			return;
		}

		// PUT /envios/:id/partes/:n — uma parte do arquivo (até 8 MB).
		if (req.method === 'PUT' && raizDaRota === 'envios' && acao === 'partes' && !sobra.length) {
			const n = /^\d{1,3}$/.test(numero ?? '') ? Number(numero) : -1;
			if (n < 0 || n >= MAX_PARTES) {
				req.resume();
				responderJson(res, 400, { erro: 'parte_invalida' });
				return;
			}
			if (armazenamento.temPedido(id)) {
				req.resume();
				responderJson(res, 409, { erro: 'ja_concluido' });
				return;
			}
			await armazenamento.gravarParte(id, n, await lerCorpo(req));
			res.writeHead(204).end();
			return;
		}

		// POST /envios/:id/concluir — { tipo, partes }: entra na fila de preparo.
		if (req.method === 'POST' && raizDaRota === 'envios' && acao === 'concluir' && !numero) {
			let corpo: unknown = null;
			try {
				corpo = JSON.parse((await lerCorpo(req, 4096)).toString('utf8'));
			} catch (e) {
				if (e instanceof CorpoGrande) throw e;
			}
			const pedido = pedidoValido(corpo);
			if (!pedido) {
				responderJson(res, 400, { erro: 'pedido_invalido' });
				return;
			}
			if (armazenamento.faltaParte(id, pedido.partes)) {
				responderJson(res, 400, { erro: 'falta_parte' });
				return;
			}
			if (!armazenamento.temPedido(id)) await armazenamento.gravarPedido(id, pedido);
			fila.adicionar(id);
			responderJson(res, 202, { situacao: 'processando' });
			return;
		}

		if (raizDaRota === 'midias' && !numero) {
			// GET /midias/:id — situação; GET /midias/:id/:variante — o arquivo.
			if (req.method === 'GET' && !acao) {
				responderJson(res, 200, await armazenamento.situacao(id));
				return;
			}
			if (req.method === 'GET' && acao) {
				if (!VARIANTES.includes(acao as VarianteMidia)) {
					responderJson(res, 400, { erro: 'variante_invalida' });
					return;
				}
				const variante = acao as VarianteMidia;
				if ((await armazenamento.situacao(id)).situacao !== 'pronta') {
					responderJson(res, 404, { erro: 'nao_pronta' });
					return;
				}
				await servirVariante(req, res, armazenamento.arquivoDaVariante(id, variante), variante);
				return;
			}
			// DELETE /midias/:id — apaga tudo (idempotente).
			if (req.method === 'DELETE' && !acao) {
				fila.esquecer(id);
				await armazenamento.apagarQuarentena(id);
				await armazenamento.apagarAcervo(id);
				res.writeHead(204).end();
				return;
			}
		}

		req.resume();
		responderJson(res, 404, { erro: 'nao_encontrado' });
	}

	const servidor = createServer((req, res) => {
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

	// Ao subir: retoma o que ficou na fila e passa a limpar envios abandonados.
	let limpeza: NodeJS.Timeout | undefined;
	servidor.on('listening', () => {
		void armazenamento
			.pedidosPendentes()
			.then((ids) => ids.forEach((id) => fila.adicionar(id)))
			.catch((e) => console.error('[midias] não foi possível retomar a fila:', e));
		limpeza = setInterval(() => {
			armazenamento
				.limparQuarentenaAntiga()
				.catch((e) => console.error('[midias] limpeza da quarentena falhou:', e));
		}, INTERVALO_LIMPEZA_MS);
		limpeza.unref();
	});
	servidor.on('close', () => clearInterval(limpeza));
	return servidor;
}
