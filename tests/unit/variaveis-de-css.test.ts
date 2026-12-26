import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const RAIZ = path.resolve(import.meta.dirname, '../../src');

const arquivos = fs
	.readdirSync(RAIZ, { recursive: true, encoding: 'utf8' })
	.filter((a) => /\.(svelte|css|html|ts)$/.test(a) && !a.startsWith(`lib${path.sep}server`))
	.map((a) => ({ nome: a, texto: fs.readFileSync(path.join(RAIZ, a), 'utf8') }));

describe('variáveis de CSS', () => {
	it('toda variável usada sem reserva existe: a que não existe é ignorada, e ninguém avisa', () => {
		const definidas = new Set(
			arquivos.flatMap(({ texto }) => [
				...[...texto.matchAll(/(--[\w-]+)['"]?\s*[:=]/g)].map((m) => m[1]!),
				...[...texto.matchAll(/setProperty\(\s*['"`](--[\w-]+)/g)].map((m) => m[1]!)
			])
		);
		const faltam = arquivos.flatMap(({ nome, texto }) =>
			[...texto.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)]
				.filter((m) => !definidas.has(m[1]!))
				.map((m) => `${nome}: ${m[1]}`)
		);
		expect(faltam).toEqual([]);
	});
});
