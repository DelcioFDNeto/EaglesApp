/**
 * Guarda de peso do CI (RNF-03): o JS que a tela de Início baixa ao abrir
 * tem de ficar abaixo de 100 KB comprimido.
 *
 * Soma a entrada do SvelteKit, o layout e a página, com tudo que eles importam.
 * Os arquivos de `entry/` sozinhos têm 5 KB: o peso fica nos pedaços que eles
 * puxam. Rode depois do build: node deploy/peso-inicial.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const LIMITE_KB = 100;
const PAGINA = 'src/routes/inicio/+page.svelte';
const NOS = '.svelte-kit/generated/client-optimized/nodes';
const SAIDA = '.svelte-kit/output/client/_app/immutable';

const noDaPagina = readdirSync(NOS).find((f) =>
	readFileSync(join(NOS, f), 'utf8').includes(PAGINA)
);
if (!noDaPagina) throw new Error(`Página não encontrada no build: ${PAGINA}`);

const nos = readdirSync(join(SAIDA, 'nodes'));
/** Arquivo final de um nó: `23.js` vira `23.CbX1k9aZ.js`. */
const arquivoDoNo = (no) => {
	const nome = nos.find((f) => f.startsWith(no.replace('js', '')) && f.endsWith('.js'));
	if (!nome) throw new Error(`Nó sem arquivo no build: ${no}`);
	return join(SAIDA, 'nodes', nome);
};

const vistos = new Set();
function seguir(arquivo) {
	const caminho = resolve(arquivo);
	if (vistos.has(caminho)) return;
	vistos.add(caminho);
	const codigo = readFileSync(caminho, 'utf8');
	// Só imports estáticos: `import("…")` é carregado depois, sob demanda.
	for (const [, alvo] of codigo.matchAll(/(?:from|import)\s*["']([^"']+\.js)["']/g)) {
		seguir(join(dirname(caminho), alvo));
	}
}

for (const f of readdirSync(join(SAIDA, 'entry'))) {
	if (f.endsWith('.js')) seguir(join(SAIDA, 'entry', f));
}
seguir(arquivoDoNo('0.js'));
seguir(arquivoDoNo(noDaPagina));

const kb = [...vistos].reduce((soma, f) => soma + gzipSync(readFileSync(f)).length, 0) / 1024;
console.log(`JS inicial do Início, comprimido: ${kb.toFixed(1)} KB em ${vistos.size} arquivos`);

if (kb > LIMITE_KB) {
	console.log(`::error::JS inicial do Início passou de ${LIMITE_KB} KB comprimido (RNF-03).`);
	process.exit(1);
}
