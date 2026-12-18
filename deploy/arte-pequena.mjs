/**
 * Versões leves das águias para as telas internas (vazio, conquista, carta).
 *
 * Lê a arte do cadastro em `static/arte/`, reduz para o dobro do tamanho
 * exibido (ver `src/lib/ui/arte.ts`) e grava em `static/arte/p/`. As saídas
 * são versionadas; rode de novo só quando a arte original mudar:
 * node deploy/arte-pequena.mjs
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const ORIGEM = 'static/arte';
const DESTINO = 'static/arte/p';
const LARGURAS = {
	'aguia-asas-abertas': [240],
	'aguia-mergulho': [160],
	'aguia-com-estrela': [176],
	'aguia-tres-estrelas': [240, 640],
	'aguia-logo': [56]
};

mkdirSync(DESTINO, { recursive: true });

for (const [nome, larguras] of Object.entries(LARGURAS)) {
	for (const largura of larguras) {
		const saida = join(DESTINO, `${nome}-${largura}.webp`);
		const info = await sharp(join(ORIGEM, `${nome}.webp`))
			.resize({ width: largura })
			.webp({ quality: 80, alphaQuality: 90, effort: 6 })
			.toFile(saida);
		console.log(`${saida}: ${info.width}×${info.height}, ${(info.size / 1024).toFixed(1)} KB`);
	}
}
