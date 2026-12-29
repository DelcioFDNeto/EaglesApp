/**
 * As partes do app que baixam depois trazem o próprio estilo. O Vite guarda que já pediu cada um, dê
 * certo ou não: sem o conserto de `deploy/estilo-de-novo.ts`, a parte cujo estilo falhou uma vez
 * abriria crua até a página recarregar. Aqui, um app mínimo passa pelo mesmo empacotador.
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build, type Rollup } from 'vite';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { estiloDeNovo } from '../../deploy/estilo-de-novo';

type Parte = { titulo: string };
type App = { abrir: () => Promise<Parte>; abrirOutra: () => Promise<Parte> };

/** Um `<link>` da página, que baixa ou falha quando o teste manda. */
class Link extends EventTarget {
	rel = '';
	href = '';
	as = '';
	crossOrigin = '';
	baixou = () => this.dispatchEvent(new Event('load'));
	falhou = () => this.dispatchEvent(new Event('error'));
	remove = () => void (links = links.filter((link) => link !== this));
}
let links: Link[] = [];
const estilos = () => links.filter((link) => link.rel === 'stylesheet');

/** O `import()` do Vitest só lê o que está no projeto. O de um módulo que ele não toca é o do Node. */
const doNode = 'data:text/javascript,export const importar = (url) => import(url)';
const { importar } = await import(/* @vite-ignore */ doNode);

let pasta: string;
let partes: Rollup.OutputChunk[];
let app: App;

/** O app mínimo: duas partes com o mesmo estilo. */
async function empacotar(): Promise<Rollup.OutputChunk[]> {
	const fonte = join(pasta, 'fonte');
	await mkdir(fonte);
	const arquivos = {
		'app.js': `export const abrir = () => import('./parte.js');
			export const abrirOutra = () => import('./outra.js');`,
		'parte.js': `import './comum.css'; export const titulo = 'Parte';`,
		'outra.js': `import './comum.css'; export const titulo = 'Outra';`,
		'comum.css': `h1 { color: red }`
	};
	for (const [nome, codigo] of Object.entries(arquivos)) {
		await writeFile(join(fonte, nome), codigo);
	}
	const saida = (await build({
		root: fonte,
		configFile: false,
		logLevel: 'silent',
		// Como no app: os endereços são relativos a quem pede.
		base: './',
		plugins: [estiloDeNovo()],
		build: {
			write: false,
			modulePreload: { polyfill: false },
			rollupOptions: {
				input: join(fonte, 'app.js'),
				preserveEntrySignatures: 'strict',
				output: { entryFileNames: 'app.mjs', chunkFileNames: '[name].mjs' }
			}
		}
	})) as Rollup.RollupOutput;
	return saida.output.filter((arquivo) => arquivo.type === 'chunk');
}

beforeAll(async () => {
	pasta = await mkdtemp(join(tmpdir(), 'estilo-de-novo-'));
	partes = await empacotar();
});
afterAll(() => rm(pasta, { recursive: true, force: true }));

beforeEach(async () => {
	links = [];
	vi.stubGlobal('document', {
		createElement: () => new Link(),
		getElementsByTagName: () => links,
		querySelector: () => null,
		head: { appendChild: (link: Link) => links.push(link) }
	});
	vi.stubGlobal('window', new EventTarget());
	// Outra pasta a cada teste: como quem recarrega a página, nada do anterior fica na memória.
	const pagina = await mkdtemp(join(pasta, 'pagina-'));
	await Promise.all(partes.map(({ fileName, code }) => writeFile(join(pagina, fileName), code)));
	app = await importar(pathToFileURL(join(pagina, 'app.mjs')).href);
	return () => vi.unstubAllGlobals();
});

/** Diz se uma promessa já terminou, sem esperar por ela. */
async function terminou(promessa: Promise<unknown>): Promise<boolean> {
	const pendente = Symbol();
	await new Promise((pronto) => setTimeout(pronto, 5));
	return (await Promise.race([promessa, Promise.resolve(pendente)])) !== pendente;
}

describe('a parte que baixa depois', () => {
	it('abre quando o estilo dela chega, e não pede o mesmo estilo duas vezes', async () => {
		const pedido = app.abrir();
		expect(estilos()).toHaveLength(1);
		expect(await terminou(pedido)).toBe(false);
		estilos()[0]!.baixou();
		expect((await pedido).titulo).toBe('Parte');
		expect((await app.abrir()).titulo).toBe('Parte');
		expect((await app.abrirOutra()).titulo).toBe('Outra');
		expect(estilos()).toHaveLength(1);
	});

	it('quando o estilo falha, não abre; na tentativa seguinte, ele é pedido de novo', async () => {
		const primeira = app.abrir();
		const [link] = estilos();
		link!.falhou();
		await expect(primeira).rejects.toThrow(/CSS/);

		const segunda = app.abrir();
		expect(estilos()).toHaveLength(1);
		expect(estilos()[0]).not.toBe(link);
		expect(await terminou(segunda)).toBe(false);
		estilos()[0]!.baixou();
		expect((await segunda).titulo).toBe('Parte');
	});

	it('quem pede enquanto o estilo ainda vem também espera por ele', async () => {
		const adiantado = app.abrir();
		const toque = app.abrirOutra();
		expect(await terminou(toque)).toBe(false);
		expect(estilos()).toHaveLength(1);
		estilos()[0]!.baixou();
		expect((await toque).titulo).toBe('Outra');
		await adiantado;
	});
});

it('se uma versão nova do Vite mudar o ajudante dele, o empacotamento para e diz onde olhar', () => {
	const { transform } = estiloDeNovo() as { transform: (codigo: string, id: string) => unknown };
	const aoFalhar = {
		error(motivo: string) {
			throw new Error(motivo);
		}
	};
	expect(() => transform.call(aoFalhar, 'outro código', '\0vite/preload-helper.js')).toThrow(
		/deploy\/estilo-de-novo\.ts/
	);
});
