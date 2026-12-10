import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * O serviço de mídias (src/midias/) roda num container isolado: o app não o
 * importa, e ele só usa módulos do Node, o sharp e código puro de
 * src/lib/shared/ por caminho relativo (o esbuild não conhece os apelidos).
 */
const RAIZ = resolve(__dirname, '../..');
const SRC = join(RAIZ, 'src');
const MIDIAS = join(SRC, 'midias');
const SHARED = join(SRC, 'lib', 'shared');

const APELIDOS: Record<string, string> = {
	$lib: join(SRC, 'lib'),
	$server: join(SRC, 'lib', 'server'),
	$shared: SHARED,
	$ui: join(SRC, 'lib', 'ui')
};

function arquivos(pasta: string): string[] {
	return readdirSync(pasta).flatMap((nome) => {
		const caminho = join(pasta, nome);
		if (statSync(caminho).isDirectory()) return arquivos(caminho);
		return /\.(ts|js|svelte)$/.test(nome) ? [caminho] : [];
	});
}

const IMPORT =
	/(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

function importsDe(arquivo: string): string[] {
	const texto = readFileSync(arquivo, 'utf8');
	return [...texto.matchAll(IMPORT)].map((m) => m[1] ?? m[2] ?? '');
}

/** Caminho do arquivo importado, ou null para pacote (ou módulo do Node). */
function resolver(origem: string, especificador: string): string | null {
	let base: string | null = null;
	if (especificador.startsWith('.')) base = resolve(dirname(origem), especificador);
	for (const [apelido, pasta] of Object.entries(APELIDOS)) {
		if (especificador === apelido || especificador.startsWith(`${apelido}/`)) {
			base = join(pasta, especificador.slice(apelido.length));
		}
	}
	if (base === null) return null;
	for (const candidato of [base, `${base}.ts`, `${base}.js`, join(base, 'index.ts')]) {
		if (existsSync(candidato) && statSync(candidato).isFile()) return candidato;
	}
	return base;
}

const dentro = (pasta: string, caminho: string) =>
	caminho === pasta || caminho.startsWith(pasta + sep);

describe('isolamento do serviço de mídias', () => {
	it('o serviço existe', () => {
		expect(existsSync(join(MIDIAS, 'principal.ts'))).toBe(true);
		expect(existsSync(join(MIDIAS, 'servidor.ts'))).toBe(true);
	});

	it('nada fora de src/midias/ importa de lá', () => {
		const violacoes = arquivos(SRC)
			.filter((a) => !dentro(MIDIAS, a))
			.flatMap((a) =>
				importsDe(a)
					.filter((esp) => {
						const alvo = resolver(a, esp);
						return (alvo !== null && dentro(MIDIAS, alvo)) || esp.includes('src/midias');
					})
					.map((esp) => `${relative(RAIZ, a)} → ${esp}`)
			);
		expect(violacoes).toEqual([]);
	});

	it('src/midias/ só usa Node, sharp e código puro de src/lib/shared/, sem apelidos', () => {
		const violacoes: string[] = [];
		const vistos = new Set<string>();
		const fila = existsSync(MIDIAS) ? arquivos(MIDIAS) : [];
		while (fila.length > 0) {
			const arquivo = fila.pop()!;
			if (vistos.has(arquivo)) continue;
			vistos.add(arquivo);
			for (const esp of importsDe(arquivo)) {
				const onde = `${relative(RAIZ, arquivo)} → ${esp}`;
				if (esp.startsWith('$')) {
					violacoes.push(`${onde} (apelido)`);
					continue;
				}
				const alvo = resolver(arquivo, esp);
				if (alvo === null) {
					if (!esp.startsWith('node:') && esp !== 'sharp') violacoes.push(`${onde} (pacote)`);
					continue;
				}
				if (!dentro(MIDIAS, alvo) && !dentro(SHARED, alvo)) {
					violacoes.push(`${onde} (fora de src/midias e src/lib/shared)`);
					continue;
				}
				fila.push(alvo);
			}
		}
		expect(vistos.size).toBeGreaterThan(0);
		expect(violacoes).toEqual([]);
	});
});
