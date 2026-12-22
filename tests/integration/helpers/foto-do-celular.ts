import sharp from 'sharp';

/** O que a foto de teste leva escondido, para procurar no arquivo guardado. */
export const APARELHO = 'APARELHO-DE-TESTE';

/**
 * Uma foto como a do celular: 64×48, com o aparelho e um lugar inventado (GPS) nos dados
 * escondidos. `em-pe`: o arquivo está deitado e leva o aviso de que é para mostrar em pé.
 */
export function fotoDoCelular(
	formato: 'jpeg' | 'png' | 'webp' = 'jpeg',
	tirada: 'em-pe' | 'deitada' = 'em-pe'
): Promise<Buffer> {
	return sharp({ create: { width: 64, height: 48, channels: 3, background: '#a91825' } })
		.withMetadata({
			orientation: tirada === 'em-pe' ? 6 : 1,
			exif: {
				IFD0: { Make: APARELHO },
				IFD3: {
					GPSLatitudeRef: 'S',
					GPSLatitude: '1/1 2/1 3/1',
					GPSLongitudeRef: 'W',
					GPSLongitude: '4/1 5/1 6/1'
				}
			}
		})
		.toFormat(formato)
		.toBuffer();
}

/**
 * A mesma foto com um defeito que os programas toleram: um parâmetro errado no começo do
 * desenho (o aviso "Invalid SOS parameters", relatado em celulares Samsung: lovell/sharp#1578).
 */
export async function fotoComDefeitoTolerado(): Promise<Buffer> {
	const foto = await fotoDoCelular();
	const desenho = foto.indexOf(Buffer.from([0xff, 0xda]));
	const fimDoCabecalho = desenho + 2 + foto.readUInt16BE(desenho + 2);
	foto[fimDoCabecalho - 2] = 0;
	return foto;
}

/** O que sobrou na foto guardada: dados escondidos, tamanho em pé e formato. */
export async function lerFoto(bytes: Buffer) {
	const meta = await sharp(bytes).metadata();
	return {
		formato: meta.format,
		largura: meta.width,
		altura: meta.height,
		dadosEscondidos: Boolean(meta.exif || meta.xmp || meta.iptc) || bytes.includes(APARELHO)
	};
}
