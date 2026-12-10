import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetEnvCache } from '../../src/lib/server/env';
import { configMidias, limitesMidias } from '../../src/lib/server/midias/config';

const CHAVE = 'chave-do-servico-de-midias-0123456789abcdef';
const SEGREDO = 'segredo-dos-links-das-midias-0123456789abcdef';
const URL_SERVICO = 'http://midias:4000';

let anterior: NodeJS.ProcessEnv;

/** Ambiente mínimo da API mais as variáveis de mídias dadas (o resto some). */
function com(vars: Record<string, string>) {
	for (const nome of Object.keys(process.env)) {
		if (nome.startsWith('MIDIAS_')) delete process.env[nome];
	}
	Object.assign(process.env, {
		DATABASE_URL: 'postgres://usuario:senha@127.0.0.1:5432/eagles',
		PUBLIC_ORIGIN: 'http://127.0.0.1:4185',
		...vars
	});
	resetEnvCache();
}

beforeEach(() => {
	anterior = { ...process.env };
});

afterEach(() => {
	process.env = anterior;
	resetEnvCache();
});

describe('configMidias', () => {
	it('sem MIDIAS_URL → null', () => {
		com({ MIDIAS_CHAVE: CHAVE, MIDIAS_LINK_SEGREDO: SEGREDO });
		expect(configMidias()).toBeNull();
	});

	it('URL sem chave → null', () => {
		com({ MIDIAS_URL: URL_SERVICO, MIDIAS_LINK_SEGREDO: SEGREDO });
		expect(configMidias()).toBeNull();
	});

	it('variáveis vazias, como o compose manda quando não foram preenchidas, contam como ausentes', () => {
		com({ MIDIAS_URL: URL_SERVICO, MIDIAS_CHAVE: '', MIDIAS_LINK_SEGREDO: '' });
		expect(configMidias()).toBeNull();
	});

	it('as três → padrões de 300 MB, 180 s, 25 MB e 10 GB', () => {
		com({ MIDIAS_URL: `${URL_SERVICO}/`, MIDIAS_CHAVE: CHAVE, MIDIAS_LINK_SEGREDO: SEGREDO });
		expect(configMidias()).toEqual({
			url: URL_SERVICO,
			chave: CHAVE,
			segredoLink: SEGREDO,
			videoMaxBytes: 300 * 1024 * 1024,
			videoMaxSegundos: 180,
			fotoMaxBytes: 25 * 1024 * 1024,
			cotaBytes: 10 * 1024 * 1024 * 1024
		});
	});

	it('MIDIAS_COTA_GB=0.5 → 536870912 bytes', () => {
		com({
			MIDIAS_URL: URL_SERVICO,
			MIDIAS_CHAVE: CHAVE,
			MIDIAS_LINK_SEGREDO: SEGREDO,
			MIDIAS_COTA_GB: '0.5'
		});
		expect(configMidias()?.cotaBytes).toBe(536870912);
	});

	it('vídeo nunca passa do que cabe em 100 partes de 5 MB, nem com MIDIAS_VIDEO_MAX_MB maior', () => {
		com({ MIDIAS_VIDEO_MAX_MB: '800' });
		expect(limitesMidias().videoMaxBytes).toBe(500 * 1024 * 1024);
		com({ MIDIAS_VIDEO_MAX_MB: '120' });
		expect(limitesMidias().videoMaxBytes).toBe(120 * 1024 * 1024);
	});

	it('os limites valem também sem o serviço configurado', () => {
		com({});
		expect(configMidias()).toBeNull();
		expect(limitesMidias()).toEqual({
			videoMaxBytes: 300 * 1024 * 1024,
			videoMaxSegundos: 180,
			fotoMaxBytes: 25 * 1024 * 1024,
			cotaBytes: 10 * 1024 * 1024 * 1024
		});
	});
});
