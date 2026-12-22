/**
 * A prévia de links (WhatsApp) mostra `og-eagles.jpg`. A página declara a medida da imagem nas
 * metatags, e o DESIGN.md pede menos de 100 KB: o arquivo precisa cumprir os dois.
 */
import { readFileSync, statSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

const pagina = readFileSync('src/app.html', 'utf8');

function metatag(propriedade: string): string {
	const valor = pagina.match(new RegExp(`<meta property="${propriedade}" content="([^"]*)"`))?.[1];
	if (!valor) throw new Error(`src/app.html não declara ${propriedade}`);
	return valor;
}

describe('prévia de links', () => {
	const arquivo = metatag('og:image').replace('%sveltekit.env.PUBLIC_SITE_URL%', 'static');

	it('a imagem tem o formato e a medida que a página declara', async () => {
		const imagem = await sharp(arquivo).metadata();
		expect(`image/${imagem.format}`).toBe(metatag('og:image:type'));
		expect({ largura: imagem.width, altura: imagem.height }).toEqual({
			largura: Number(metatag('og:image:width')),
			altura: Number(metatag('og:image:height'))
		});
	});

	it('a imagem pesa menos de 100 KB', () => {
		expect(statSync(arquivo).size).toBeLessThan(100 * 1024);
	});
});
