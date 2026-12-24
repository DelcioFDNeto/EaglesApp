import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { metadadoProvedorIa } from '../../src/lib/shared/integracoes';

/**
 * A API só enxerga as variáveis que o compose repassa, e são dois arquivos: o da raiz (o que o
 * Easypanel usa, ver DEPLOY.md) e o de deploy/. Aqui eles ficam iguais entre si e completos em
 * relação ao código, e o modelo de IA fica isolado.
 */
const RAIZ = resolve(__dirname, '../..');
const ler = (arquivo: string) => readFileSync(join(RAIZ, arquivo), 'utf8');

/** Sem comentários e sem linhas vazias. */
const semComentarios = (yaml: string) =>
	yaml
		.split('\n')
		.filter((l) => l.trim() !== '' && !l.trimStart().startsWith('#'))
		.join('\n');

const COMPOSE = semComentarios(ler('docker-compose.yml'));
const EXEMPLO = ler('deploy/.env.example');

/** O bloco de uma chave YAML, com o recuo dado, até a próxima do mesmo nível. */
function bloco(yaml: string, chave: string, recuo: number): string {
	const linhas = yaml.split('\n');
	const inicio = linhas.findIndex((l) => l.startsWith(`${' '.repeat(recuo)}${chave}:`));
	expect(inicio, `chave ${chave}`).toBeGreaterThanOrEqual(0);
	const fim = linhas.findIndex((l, i) => i > inicio && l.length - l.trimStart().length <= recuo);
	return linhas.slice(inicio, fim === -1 ? undefined : fim).join('\n');
}

const servico = (nome: string) => bloco(bloco(COMPOSE, 'services', 0), nome, 2);
const lista = (yaml: string, chave: string) =>
	[...bloco(yaml, chave, 4).matchAll(/^ {6}- (.+)$/gm)].map((m) => m[1]);

function arquivos(pasta: string): string[] {
	return readdirSync(pasta).flatMap((nome) => {
		const caminho = join(pasta, nome);
		if (statSync(caminho).isDirectory()) return arquivos(caminho);
		return nome.endsWith('.ts') ? [caminho] : [];
	});
}

/** As variáveis que o servidor da API lê, por qualquer um dos jeitos usados no código. */
function lidasPelaApi(): string[] {
	const fontes = [...arquivos(join(RAIZ, 'src/lib/server')), join(RAIZ, 'src/hooks.server.ts')];
	const nomes = fontes.flatMap((f) => {
		const codigo = readFileSync(f, 'utf8').replace(/^\s*\/\/.*$/gm, '');
		return [
			...codigo.matchAll(/(?:process\.env|\bambiente)\.([A-Z][A-Z0-9_]+)/g),
			...codigo.matchAll(/^\t([A-Z][A-Z0-9_]+): (?:z\.|opcional\()/gm)
		].map((m) => m[1]!);
	});
	return [...new Set(nomes)].sort();
}

/** Têm padrão no código e não precisam mudar em produção; vazias, algumas impediriam a API de subir. */
const SO_NO_CODIGO = ['INVITE_TTL_DAYS', 'MAX_LOGIN_ATTEMPTS', 'SESSION_TTL_DAYS'];
/** Outro nome para uma variável que já vai. */
const APELIDOS = ['GOOGLE_API_KEY', 'OLLAMA_API_KEY'];

describe('os dois compose', () => {
	it('são iguais, fora os comentários e a pasta do build', () => {
		const deDeploy = semComentarios(ler('deploy/docker-compose.yml'));
		expect(deDeploy.replaceAll('context: ..', 'context: .')).toBe(COMPOSE);
	});

	it('repassam à API toda variável que o código lê', () => {
		const passadas = [...servico('api').matchAll(/^ {6}([A-Z][A-Z0-9_]+):/gm)].map((m) => m[1]);
		const faltam = lidasPelaApi().filter(
			(v) => !passadas.includes(v) && ![...SO_NO_CODIGO, ...APELIDOS].includes(v)
		);
		expect(faltam).toEqual([]);
	});

	it('não escolhem o modelo de um provedor para outro', () => {
		expect(servico('api')).toContain('IA_MODELO: ${IA_MODELO:-}');
	});

	it('toda variável que o painel preenche aparece no modelo do .env', () => {
		const pedidas = [...COMPOSE.matchAll(/\$\{([A-Z][A-Z0-9_]+)/g)].map((m) => m[1]!);
		const faltam = [...new Set(pedidas)].filter(
			(v) => !new RegExp(`^(?:# )?${v}=`, 'm').test(EXEMPLO)
		);
		expect(faltam).toEqual([]);
	});
});

describe('o modelo de IA no servidor', () => {
	const ollama = () => servico('ollama');

	it('só sobe quando a equipe liga, e a API não depende dele', () => {
		expect(ollama()).toMatch(/^ {4}profiles: \['ia'\]$/m);
		expect(servico('api')).not.toMatch(/^ {6}ollama:$/m);
		expect(EXEMPLO).toMatch(/^COMPOSE_PROFILES=$/m);
	});

	it('fica no endereço que o app procura', () => {
		expect(metadadoProvedorIa('ollama').baseUrlPadrao).toBe('http://ollama:11434');
		expect(lista(servico('api'), 'networks')).toContain('ia');
	});

	it('não tem porta aberta nem enxerga o banco', () => {
		expect(ollama()).not.toMatch(/^ {4}(?:ports|expose|network_mode):/m);
		expect(lista(ollama(), 'networks')).toEqual(['ia']);
		for (const outro of ['db', 'midias', 'backup']) {
			expect(servico(outro)).not.toMatch(/^ {6}- ia$/m);
		}
	});

	it('não manda mensagem para a nuvem da Ollama', () => {
		expect(ollama()).toMatch(/^ {6}OLLAMA_NO_CLOUD: '1'$/m);
	});

	it('cede a vez ao banco e à API, e é o primeiro a cair se faltar memória', () => {
		expect(ollama()).toMatch(/^ {4}mem_limit: \$\{IA_MEMORIA:-\d+g\}$/m);
		expect(Number(/^ {4}cpu_shares: (\d+)$/m.exec(ollama())?.[1])).toBeLessThan(1024);
		expect(Number(/^ {4}oom_score_adj: (\d+)$/m.exec(ollama())?.[1])).toBeGreaterThan(0);
	});

	it('limita a memória das conversas recentes, que cresceria até 8 GB além do modelo', () => {
		expect(ollama()).toMatch(/^ {6}LLAMA_ARG_CACHE_RAM: '512'$/m);
	});

	it('usa uma versão fixa e sem privilégios', () => {
		expect(ollama()).toMatch(/^ {4}image: ollama\/ollama:\d+\.\d+\.\d+$/m);
		expect(lista(ollama(), 'cap_drop')).toEqual(['ALL']);
		expect(lista(ollama(), 'security_opt')).toEqual(['no-new-privileges:true']);
	});
});
