/**
 * Guarda: toda funcionalidade que o código consulta existe no catálogo que a
 * Administração mostra e que a semente cria. Já divergiu uma vez — a semente
 * criava `notificacoes_push` e o código lia `notificacoes_ativas`, então a
 * chave que a equipe via em Administração não ligava nada.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATALOGO_FEATURE_FLAGS } from '../../src/lib/server/admin/flags';
import { FUNCIONALIDADES } from '../../src/lib/server/bootstrap/catalogo';
import { FLAG_CAMPOS } from '../../src/lib/server/cadastro/campos';

function arquivosTs(dir: string, acc: string[] = []): string[] {
	for (const nome of readdirSync(dir)) {
		const caminho = join(dir, nome);
		if (statSync(caminho).isDirectory()) arquivosTs(caminho, acc);
		else if (nome.endsWith('.ts')) acc.push(caminho);
	}
	return acc;
}

const catalogo = new Set(CATALOGO_FEATURE_FLAGS.map((f) => f.key));

describe('catálogo de funcionalidades', () => {
	it('toda chave consultada com flagAtiva(...) está no catálogo', () => {
		const usadas = new Set<string>([FLAG_CAMPOS]);
		for (const arquivo of arquivosTs(join(process.cwd(), 'src'))) {
			const fonte = readFileSync(arquivo, 'utf8');
			for (const m of fonte.matchAll(/flagAtiva\([^)]*?'([a-z_]+)'\)/g)) usadas.add(m[1]!);
		}
		expect(usadas.size).toBeGreaterThanOrEqual(5);
		const fora = [...usadas].filter((k) => !catalogo.has(k));
		expect(fora, `Chaves usadas no código e ausentes do catálogo: ${fora.join(', ')}`).toEqual([]);
	});

	it('a semente cria exatamente o catálogo da Administração', () => {
		expect(FUNCIONALIDADES.map(([k]) => k).sort()).toEqual([...catalogo].sort());
	});
});
