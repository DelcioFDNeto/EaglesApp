import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { TipoMidia, VarianteMidia } from '../lib/shared/midias';

/**
 * Pastas do serviço (no volume do container):
 * - `quarentena/<id>/<n>.parte` e `pedido.json`: o que chegou e ainda não foi aberto;
 * - `acervo/<id>/`: só o que o serviço gerou (`grande.jpg`, `miniatura.webp`,
 *   `video.mp4`, `capa.webp`) e `situacao.json`.
 */
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const ARQUIVO_DA_VARIANTE: Record<VarianteMidia, string> = {
	grande: 'grande.jpg',
	miniatura: 'miniatura.webp',
	video: 'video.mp4',
	capa: 'capa.webp'
};

export type Pedido = { tipo: TipoMidia; partes: number };

export type Situacao =
	| { situacao: 'processando' }
	| {
			situacao: 'pronta';
			largura: number;
			altura: number;
			duracaoSegundos?: number;
			bytes: number;
	  }
	| { situacao: 'recusada'; motivo: string }
	| { situacao: 'desconhecida' };

/** Quarentena sem pedido (envio abandonado) some depois de 24 h. */
export const IDADE_MAX_QUARENTENA_MS = 24 * 60 * 60 * 1000;

async function gravarAtomico(caminho: string, conteudo: string | Uint8Array): Promise<void> {
	const temporario = `${caminho}.tmp`;
	await writeFile(temporario, conteudo);
	await rename(temporario, caminho);
}

export type Armazenamento = ReturnType<typeof criarArmazenamento>;

export function criarArmazenamento(raiz: string) {
	const quarentena = (id: string) => join(raiz, 'quarentena', id);
	const acervo = (id: string) => join(raiz, 'acervo', id);
	const pedidoDe = (id: string) => join(quarentena(id), 'pedido.json');

	return {
		pastaQuarentena: quarentena,
		pastaAcervo: acervo,

		async gravarParte(id: string, n: number, bytes: Uint8Array): Promise<void> {
			await mkdir(quarentena(id), { recursive: true });
			await gravarAtomico(join(quarentena(id), `${n}.parte`), bytes);
		},

		faltaParte(id: string, partes: number): boolean {
			for (let n = 0; n < partes; n++) {
				if (!existsSync(join(quarentena(id), `${n}.parte`))) return true;
			}
			return false;
		},

		temPedido(id: string): boolean {
			return existsSync(pedidoDe(id));
		},

		async gravarPedido(id: string, pedido: Pedido): Promise<void> {
			await gravarAtomico(pedidoDe(id), JSON.stringify(pedido));
		},

		async lerPedido(id: string): Promise<Pedido | null> {
			try {
				return JSON.parse(await readFile(pedidoDe(id), 'utf8')) as Pedido;
			} catch {
				return null;
			}
		},

		/** Ids com pedido na quarentena: o que ficou na fila quando o serviço parou. */
		async pedidosPendentes(): Promise<string[]> {
			const nomes = await readdir(join(raiz, 'quarentena')).catch(() => [] as string[]);
			return nomes.filter((id) => UUID.test(id) && existsSync(pedidoDe(id)));
		},

		/** Junta as partes num arquivo só (`original`), na quarentena. */
		async juntarPartes(id: string, partes: number): Promise<string> {
			const original = join(quarentena(id), 'original');
			const saida = createWriteStream(original);
			for (let n = 0; n < partes; n++) {
				await pipeline(createReadStream(join(quarentena(id), `${n}.parte`)), saida, {
					end: false
				});
			}
			await new Promise<void>((ok, falha) =>
				saida.end((e?: Error | null) => (e ? falha(e) : ok()))
			);
			return original;
		},

		async situacao(id: string): Promise<Situacao> {
			try {
				return JSON.parse(await readFile(join(acervo(id), 'situacao.json'), 'utf8')) as Situacao;
			} catch {
				return existsSync(pedidoDe(id))
					? { situacao: 'processando' }
					: { situacao: 'desconhecida' };
			}
		},

		async gravarSituacao(id: string, situacao: Situacao): Promise<void> {
			await mkdir(acervo(id), { recursive: true });
			await gravarAtomico(join(acervo(id), 'situacao.json'), JSON.stringify(situacao));
		},

		arquivoDaVariante(id: string, variante: VarianteMidia): string {
			return join(acervo(id), ARQUIVO_DA_VARIANTE[variante]);
		},

		async apagarQuarentena(id: string): Promise<void> {
			await rm(quarentena(id), { recursive: true, force: true });
		},

		async apagarAcervo(id: string): Promise<void> {
			await rm(acervo(id), { recursive: true, force: true });
		},

		/** Apaga envios abandonados: quarentena sem pedido, parada há mais de 24 h. */
		async limparQuarentenaAntiga(agora = Date.now()): Promise<void> {
			const nomes = await readdir(join(raiz, 'quarentena')).catch(() => [] as string[]);
			for (const id of nomes) {
				if (existsSync(pedidoDe(id))) continue;
				const info = await stat(quarentena(id)).catch(() => null);
				if (info && agora - info.mtimeMs > IDADE_MAX_QUARENTENA_MS) {
					await rm(quarentena(id), { recursive: true, force: true });
				}
			}
		}
	};
}

/**
 * Pedaço pedido no cabeçalho `Range` (`bytes=a-b`, `bytes=a-`, `bytes=-n`).
 * `null`: sem Range, malformado ou com vários pedaços (vai o arquivo inteiro);
 * `'fora'`: não dá para atender (416).
 */
export function intervaloPedido(
	cabecalho: string | undefined,
	total: number
): { inicio: number; fim: number } | 'fora' | null {
	const m = /^bytes=(\d*)-(\d*)$/.exec(cabecalho?.trim() ?? '');
	if (!m || (m[1] === '' && m[2] === '')) return null;
	if (m[1] === '') {
		const ultimos = Number(m[2]);
		if (ultimos === 0 || total === 0) return 'fora';
		return { inicio: Math.max(0, total - ultimos), fim: total - 1 };
	}
	const inicio = Number(m[1]);
	// Fim antes do começo: Range inválido, ignorado (RFC 9110).
	if (m[2] !== '' && Number(m[2]) < inicio) return null;
	if (inicio >= total) return 'fora';
	const fim = m[2] === '' ? total - 1 : Math.min(Number(m[2]), total - 1);
	return { inicio, fim };
}
