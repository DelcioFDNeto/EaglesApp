import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { criarServidorMidias, type ConfigServico } from '../../../src/midias/servidor';
import { resetEnvCache } from '../../../src/lib/server/env';

const CHAVE = 'chave-de-teste-entre-a-api-e-o-servico-de-midias';
const SEGREDO_LINK = 'segredo-de-teste-dos-links-de-midia-0123456789';

export type ServicoMidiasDeTeste = {
	url: string;
	chave: string;
	raiz: string;
	fechar(): Promise<void>;
};

/** Sobe o serviço de mídias de verdade numa porta livre, com a pasta num diretório temporário. */
export async function subirServicoMidias(
	opcoes: Partial<ConfigServico> = {}
): Promise<ServicoMidiasDeTeste> {
	const raiz = await mkdtemp(join(tmpdir(), 'eagles-midias-teste-'));
	const cfg: ConfigServico = {
		raiz,
		chave: CHAVE,
		ladoMenorVideo: 720,
		maxSegundosVideo: 180,
		tempoMaxMs: 60_000,
		...opcoes
	};
	const servidor = criarServidorMidias(cfg);
	await new Promise<void>((pronto) => servidor.listen(0, '127.0.0.1', () => pronto()));
	const { port } = servidor.address() as AddressInfo;
	let fechado = false;
	return {
		url: `http://127.0.0.1:${port}`,
		chave: cfg.chave,
		raiz,
		async fechar() {
			if (fechado) return;
			fechado = true;
			await new Promise<void>((feito) => {
				servidor.close(() => feito());
				// O fetch mantém conexões abertas; sem isto o close espera o keep-alive.
				servidor.closeAllConnections();
			});
			await rm(raiz, { recursive: true, force: true });
		}
	};
}

/** Liga a API ao serviço (as três variáveis) e descarta o cache do ambiente. */
export function configurarAmbienteMidias(url: string, chave: string): void {
	process.env.MIDIAS_URL = url;
	process.env.MIDIAS_CHAVE = chave;
	process.env.MIDIAS_LINK_SEGREDO = SEGREDO_LINK;
	resetEnvCache();
}

/** Volta ao estado "serviço não configurado". */
export function limparAmbienteMidias(): void {
	delete process.env.MIDIAS_URL;
	delete process.env.MIDIAS_CHAVE;
	delete process.env.MIDIAS_LINK_SEGREDO;
	resetEnvCache();
}
