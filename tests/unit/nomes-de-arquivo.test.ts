import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const arquivosDe = (pasta: string) =>
	readdirSync(pasta, { recursive: true, withFileTypes: true })
		.filter((item) => item.isFile())
		.map((item) => join(item.parentPath, item.name).replaceAll('\\', '/'));

/**
 * O Windows não diferencia maiúsculas nos nomes, e o app é publicado de um computador com Windows.
 * Lá, `import './estado-conversa.svelte'` achava `Conversa.svelte` no lugar de `conversa.svelte.ts`, e o
 * build parava. O CI roda em Linux e não vê isso.
 */
it('nenhum nome leva a dois arquivos no Windows, nem sem a extensão .ts', () => {
	const porNome = new Map<string, Set<string>>();
	for (const arquivo of ['src', 'static', 'tests'].flatMap(arquivosDe)) {
		for (const nome of [arquivo, arquivo.replace(/\.[jt]s$/, '')]) {
			const chave = nome.toLowerCase();
			porNome.set(chave, (porNome.get(chave) ?? new Set()).add(arquivo));
		}
	}

	const repetidos = [...porNome.values()].filter((a) => a.size > 1).map((a) => [...a].sort());
	expect(repetidos).toEqual([]);
});
