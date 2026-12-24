import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Regras de isolamento do serviço de mídias, conferidas no texto do YAML dos
 * dois compose: o da raiz (o que o Easypanel usa, ver DEPLOY.md) e o de deploy/.
 */
const ARQUIVOS = ['docker-compose.yml', 'deploy/docker-compose.yml'] as const;

/** Bloco de uma chave YAML (com o recuo dado) até a próxima chave do mesmo nível. */
function bloco(texto: string, chave: string, recuo: number): string {
	const linhas = texto.split('\n');
	const prefixo = ' '.repeat(recuo);
	const inicio = linhas.findIndex((l) => l === `${prefixo}${chave}:`);
	expect(inicio, `chave ${chave} no recuo ${recuo}`).toBeGreaterThanOrEqual(0);
	const fim = linhas.findIndex(
		(l, i) =>
			i > inicio &&
			l.trim() !== '' &&
			!l.trimStart().startsWith('#') &&
			l.length - l.trimStart().length <= recuo
	);
	return linhas.slice(inicio, fim === -1 ? undefined : fim).join('\n');
}

/** Itens da lista `chave:` dentro do bloco de um serviço. */
const lista = (texto: string, chave: string) =>
	bloco(texto, chave, 4)
		.split('\n')
		.slice(1)
		.map((l) => l.trim())
		.filter((l) => l.startsWith('- '))
		.map((l) => l.slice(2).trim());

describe.each(ARQUIVOS)('%s: serviço de mídias isolado', (arquivo) => {
	const COMPOSE = readFileSync(resolve(__dirname, '../..', arquivo), 'utf8');
	const servicos = bloco(COMPOSE, 'services', 0);
	const servico = (nome: string) => bloco(servicos, nome, 2);

	it('o serviço midias é construído com deploy/midias/Dockerfile', () => {
		const build = bloco(servico('midias'), 'build', 4);
		expect(build).toMatch(
			arquivo.startsWith('deploy/') ? /^ {6}context: \.\.$/m : /^ {6}context: \.$/m
		);
		expect(build).toContain('dockerfile: deploy/midias/Dockerfile');
	});

	it('o serviço midias roda só leitura, sem capacidades e sem novos privilégios', () => {
		const midias = servico('midias');
		expect(midias).toMatch(/^ {4}read_only: true$/m);
		expect(lista(midias, 'cap_drop')).toEqual(['ALL']);
		expect(lista(midias, 'security_opt')).toEqual(['no-new-privileges:true']);
		expect(lista(midias, 'tmpfs')).toEqual(['/tmp']);
		expect(midias).toMatch(/^ {4}pids_limit: 128$/m);
		expect(midias).toMatch(/^ {4}cpus: 1$/m);
		expect(midias).toMatch(/^ {4}mem_limit: 768m$/m);
	});

	it('o serviço midias fica só na rede midias, e ela é interna', () => {
		expect(lista(servico('midias'), 'networks')).toEqual(['midias']);
		expect(bloco(bloco(COMPOSE, 'networks', 0), 'midias', 2)).toMatch(/^ {4}internal: true$/m);
	});

	it('o volume das mídias é gravável só no serviço midias; o backup só lê', () => {
		expect(lista(servico('midias'), 'volumes')).toEqual(['eagles_midias:/dados']);
		expect(lista(servico('backup'), 'volumes')).toEqual([
			'eagles_backups:/backups',
			'eagles_midias:/midias:ro'
		]);
		expect(servico('backup')).toContain('MIDIAS_DIR: /midias/acervo');
		for (const outro of ['db', 'api']) {
			expect(servico(outro)).not.toContain('eagles_midias');
		}
		expect(bloco(COMPOSE, 'volumes', 0)).toMatch(/^ {2}eagles_midias:$/m);
	});

	it('a API fala com o serviço pela rede midias', () => {
		const api = servico('api');
		expect(api).toContain('MIDIAS_URL: http://midias:4000');
		expect(api).toContain('MIDIAS_CHAVE: ${MIDIAS_CHAVE:-}');
		expect(api).toContain('MIDIAS_LINK_SEGREDO: ${MIDIAS_LINK_SEGREDO:-}');
		expect(lista(api, 'networks').sort()).toEqual(['default', 'ia', 'midias']);
	});

	it('o banco não entra na rede midias', () => {
		expect(servico('db')).not.toContain('midias');
	});
});
