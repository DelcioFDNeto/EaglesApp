import { mkdir, open, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Armazenamento } from './armazenamento';
import { processarFoto } from './imagem';
import { Recusa } from './recusa';
import type { ConfigServico } from './servidor';
import { detectarTipo } from './tipos';
import { processarVideo } from './video';

/**
 * Fila de preparo: um arquivo por vez (o container tem CPU limitada). Cada
 * item junta as partes, confere o tipo pelos bytes, gera as versões no
 * acervo e grava a situação; a quarentena sai sempre, no `finally`.
 */
export type Fila = ReturnType<typeof criarFila>;

export function criarFila(cfg: ConfigServico, armazenamento: Armazenamento) {
	let pendentes: string[] = [];
	let atual: string | null = null;
	/** Apagados enquanto eram preparados: o resultado vai fora no fim. */
	const apagados = new Set<string>();

	async function preparar(id: string): Promise<void> {
		const pedido = await armazenamento.lerPedido(id);
		if (!pedido) return;
		const destino = armazenamento.pastaAcervo(id);
		try {
			const original = await armazenamento.juntarPartes(id, pedido.partes);
			const cabeca = new Uint8Array(await lerInicio(original));
			const tipo = detectarTipo(cabeca);
			await rm(destino, { recursive: true, force: true });
			await mkdir(destino, { recursive: true });

			if (pedido.tipo === 'foto') {
				if (tipo === 'heif') throw new Recusa('formato');
				if (tipo !== 'jpeg' && tipo !== 'png' && tipo !== 'webp') throw new Recusa('nao_e_midia');
				const foto = await processarFoto(await readFile(original));
				await writeFile(join(destino, 'grande.jpg'), foto.grande);
				await writeFile(join(destino, 'miniatura.webp'), foto.miniatura);
				await armazenamento.gravarSituacao(id, {
					situacao: 'pronta',
					largura: foto.largura,
					altura: foto.altura,
					bytes: foto.grande.length + foto.miniatura.length
				});
			} else {
				if (tipo !== 'video-iso' && tipo !== 'matroska') throw new Recusa('nao_e_midia');
				const video = await processarVideo(original, destino, {
					ladoMenorMax: cfg.ladoMenorVideo,
					maxSegundos: cfg.maxSegundosVideo,
					tempoMaxMs: cfg.tempoMaxMs
				});
				await armazenamento.gravarSituacao(id, { situacao: 'pronta', ...video });
			}
		} catch (e) {
			if (!(e instanceof Recusa)) console.error(`[midias] erro ao preparar ${id}:`, e);
			const recusa = e instanceof Recusa ? e : new Recusa('falhou');
			await rm(destino, { recursive: true, force: true });
			await armazenamento.gravarSituacao(id, { situacao: 'recusada', motivo: recusa.message });
		} finally {
			await armazenamento.apagarQuarentena(id);
			if (apagados.delete(id)) await armazenamento.apagarAcervo(id);
		}
	}

	async function proximo(): Promise<void> {
		if (atual !== null) return;
		const id = pendentes.shift();
		if (!id) return;
		atual = id;
		try {
			await preparar(id);
		} catch (e) {
			console.error(`[midias] falha na fila (${id}):`, e);
		} finally {
			atual = null;
			void proximo();
		}
	}

	return {
		adicionar(id: string): void {
			if (atual === id || pendentes.includes(id)) return;
			pendentes.push(id);
			void proximo();
		},
		/** Tira da fila; se já estiver sendo preparado, o resultado é apagado no fim. */
		esquecer(id: string): void {
			pendentes = pendentes.filter((p) => p !== id);
			if (atual === id) apagados.add(id);
		}
	};
}

async function lerInicio(arquivo: string): Promise<Buffer> {
	const descritor = await open(arquivo, 'r');
	try {
		const { buffer, bytesRead } = await descritor.read({ buffer: Buffer.alloc(64), position: 0 });
		return buffer.subarray(0, bytesRead);
	} finally {
		await descritor.close();
	}
}
