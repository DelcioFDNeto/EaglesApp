import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { temDadosEscondidos } from '../../src/lib/server/arquivos/limpar-foto';

const FORMATOS = ['jpeg', 'png', 'webp'] as const;
const lisa = () => sharp({ create: { width: 64, height: 48, channels: 3, background: '#a91825' } });

/** Põe um bloco logo no começo do JPEG, como fazem os programas de foto. */
function comBloco(jpeg: Buffer, marcador: number, conteudo: Buffer): Buffer {
	const cabecalho = Buffer.from([0xff, marcador, 0, 0]);
	cabecalho.writeUInt16BE(conteudo.length + 2, 2);
	return Buffer.concat([jpeg.subarray(0, 2), cabecalho, conteudo, jpeg.subarray(2)]);
}

describe('dados escondidos na foto', () => {
	it.each(FORMATOS)('%s sem nada escondido', async (formato) => {
		expect(temDadosEscondidos(await lisa().toFormat(formato).toBuffer())).toBe(false);
	});

	it.each(FORMATOS)('%s com EXIF (é onde o celular põe o lugar)', async (formato) => {
		const foto = await lisa()
			.withExif({ IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '1/1 2/1 3/1' } })
			.toFormat(formato)
			.toBuffer();
		expect(temDadosEscondidos(foto)).toBe(true);
	});

	it.each(FORMATOS)('%s com XMP', async (formato) => {
		const xmp =
			'<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:exif="http://ns.adobe.com/exif/1.0/" exif:GPSLatitude="1,2.0S"/></rdf:RDF></x:xmpmeta>';
		const foto = await lisa().withXmp(xmp).toFormat(formato).toBuffer();
		expect(temDadosEscondidos(foto)).toBe(true);
	});

	it('JPEG com IPTC (cidade e país dos programas de foto)', async () => {
		const jpeg = await lisa().jpeg().toBuffer();
		const iptc = Buffer.from('Photoshop 3.0\x008BIM\x04\x04' + '\x00'.repeat(6), 'latin1');
		expect(temDadosEscondidos(comBloco(jpeg, 0xed, iptc))).toBe(true);
	});
});
