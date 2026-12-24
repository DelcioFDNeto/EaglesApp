/**
 * Versões leves das águias para as telas internas (vazio, conquista, carta) e do Asa, o assistente.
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
	'aguia-logo': [56],
	asa: [320],
	// O que mexe no Asa, cada parte na mesma tela dele: uma vai por cima da outra.
	'asa-corpo': [240],
	'asa-braco': [240],
	'asa-olhos': [320]
};

/**
 * O rosto do Asa, do topete ao pescoço, no lado do quadrado e na sobra para a esquerda. Embaixo ele
 * termina num arco, e o topete fica solto: sobre um círculo, a cabeça sai por cima. O bico fechado
 * tem o mesmo recorte.
 */
const ROSTO = { deEsquerda: 300, lado: 598, exibido: 54 };
const ROSTOS = { asa: 'asa-rosto', 'asa-bico': 'asa-bico' };
const ARCO = '<path d="M24 332A266 266 0 0 0 556 332L672 0H-92Z"/>';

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

for (const [nome, pequeno] of Object.entries(ROSTOS)) {
	const { deEsquerda: left, lado, exibido } = ROSTO;
	const saida = join(DESTINO, `${pequeno}-${exibido * 3}.webp`);
	const rosto = await sharp(join(ORIGEM, `${nome}.webp`))
		.extract({ left, top: 0, width: lado, height: lado })
		.composite([
			{
				input: Buffer.from(
					`<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}">${ARCO}</svg>`
				),
				blend: 'dest-in'
			}
		])
		.png()
		.toBuffer();
	const info = await sharp(rosto)
		.resize({ width: exibido * 3 })
		.webp({ quality: 80, alphaQuality: 90, effort: 6 })
		.toFile(saida);
	console.log(`${saida}: ${info.width}×${info.height}, ${(info.size / 1024).toFixed(1)} KB`);
}
