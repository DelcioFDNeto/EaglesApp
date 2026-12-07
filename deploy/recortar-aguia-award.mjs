/**
 * Recorta o fundo de uma ilustração de águia do Eagles Awards e gera as versões WebP
 * otimizadas (telão 512px + miniatura 160px) em `static/arte/awards/`.
 *
 * Suporta dois modos automáticos conforme os cantos da imagem:
 * 1. Fundo preto com contorno brilhante / glow (padrão do pacote Eagles Awards):
 *    - Fechamento morfológico (dilatação separável O(W*H) -> flood-fill externo -> recuperação
 *      exata da fronteira) que sela linhas pretas internas (Bíblia, capelo, penas, dobras)
 *      sem deixar o recorte vazar para dentro do mascote.
 *    - Unpremultiply exato sobre preto fora da silhueta selada: remove 100% do preto e
 *      preserva glows externos (sirene, fogo, brilho da Bíblia, Zzz) como luz translúcida.
 * 2. Fundo colorido/claro sólido (verde, ciano, branco, cinza):
 *    - Flood-fill conectado às bordas com suavização anti-aliased na fronteira.
 *
 * Uso:
 *   node deploy/recortar-aguia-award.mjs <imagem> <slug> [--limiar-parede=125] [--raio=10] [--ruido=10] [--sem-remocao]
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const args = process.argv.slice(2);
const posicionais = args.filter((a) => !a.startsWith('--'));
const flags = Object.fromEntries(
	args
		.filter((a) => a.startsWith('--'))
		.map((a) => {
			const [k, v] = a.slice(2).split('=');
			return [k, v ?? 'true'];
		})
);

const [entrada, slug] = posicionais;
if (!entrada || !slug || !/^[a-z0-9-]+$/.test(slug)) {
	console.error(
		'Uso: node deploy/recortar-aguia-award.mjs <imagem> <slug-kebab> [--limiar-parede=125] [--raio=10] [--ruido=10]'
	);
	process.exit(1);
}

const tolerancia = Number(flags.tolerancia ?? 38);
const suavizacao = Number(flags.suavizacao ?? 24);
const limiarParede = Number(flags['limiar-parede'] ?? 125);
const limiarCorpo = Number(flags['limiar-corpo'] ?? 52);
const ruido = Number(flags.ruido ?? 10);
const limparBolsoes = flags.bolsoes !== 'false';
const semRemocao = flags['sem-remocao'] === 'true';

const DESTINO = 'static/arte/awards';
const DESTINO_P = join(DESTINO, 'p');
mkdirSync(DESTINO_P, { recursive: true });

const { data, info } = await sharp(entrada)
	.ensureAlpha()
	.raw()
	.toBuffer({ resolveWithObject: true });

const { width, height } = info;
const px = new Uint8Array(data);
const total = width * height;
const raio = Number(flags.raio ?? Math.max(6, Math.round(Math.min(width, height) * 0.0085)));

function distanciaCor(i, r0, g0, b0) {
	const dr = px[i] - r0;
	const dg = px[i + 1] - g0;
	const db = px[i + 2] - b0;
	return Math.sqrt(dr * dr + dg * dg + db * db);
}

/** Dilatação binária separável em O(W * H). */
function dilatar(mascara, w, h, r) {
	if (r <= 0) return new Uint8Array(mascara);
	const tmp = new Uint8Array(w * h);
	for (let y = 0; y < h; y++) {
		const row = y * w;
		let soma = 0;
		for (let x = 0; x <= Math.min(r, w - 1); x++) soma += mascara[row + x];
		for (let x = 0; x < w; x++) {
			tmp[row + x] = soma > 0 ? 1 : 0;
			if (x - r >= 0) soma -= mascara[row + x - r];
			if (x + r + 1 < w) soma += mascara[row + x + r + 1];
		}
	}
	const out = new Uint8Array(w * h);
	for (let x = 0; x < w; x++) {
		let soma = 0;
		for (let y = 0; y <= Math.min(r, h - 1); y++) soma += tmp[y * w + x];
		for (let y = 0; y < h; y++) {
			out[y * w + x] = soma > 0 ? 1 : 0;
			if (y - r >= 0) soma -= tmp[(y - r) * w + x];
			if (y + r + 1 < h) soma += tmp[(y + r + 1) * w + x];
		}
	}
	return out;
}

const cantos = [
	[2, 2],
	[width - 3, 2],
	[2, height - 3],
	[width - 3, height - 3]
].filter(([x, y]) => x >= 0 && y >= 0 && x < width && y < height);

const jaTransparente = cantos.every(([x, y]) => px[(y * width + x) * 4 + 3] < 20);
const fundoPreto =
	!jaTransparente &&
	cantos.every(([x, y]) => {
		const i = (y * width + x) * 4;
		return Math.max(px[i], px[i + 1], px[i + 2]) <= 18;
	});

if (!semRemocao && !jaTransparente && fundoPreto) {
	// ---- Modo 1: Fundo preto com fechamento morfológico + black matting nos glows ----
	// 1) Marca pixels claramente visíveis (não fundo escuro) e dilata para selar frestas/linhas pretas internas.
	const visivel = new Uint8Array(total);
	for (let p = 0; p < total; p++) {
		const i = p * 4;
		if (Math.max(px[i], px[i + 1], px[i + 2]) >= limiarCorpo) visivel[p] = 1;
	}
	const barreiraSelada = dilatar(visivel, width, height, raio);

	// 2) Flood-fill externo nas áreas fora da barreira selada.
	const extSelado = new Uint8Array(total);
	const fila = new Int32Array(total);
	let ini = 0;
	let fim = 0;

	const enfileirarSelado = (x, y) => {
		const p = y * width + x;
		if (extSelado[p] || barreiraSelada[p]) return;
		extSelado[p] = 1;
		fila[fim++] = p;
	};

	for (let x = 0; x < width; x++) {
		enfileirarSelado(x, 0);
		enfileirarSelado(x, height - 1);
	}
	for (let y = 0; y < height; y++) {
		enfileirarSelado(0, y);
		enfileirarSelado(width - 1, y);
	}

	while (ini < fim) {
		const p = fila[ini++];
		const x = p % width;
		const y = (p - x) / width;
		if (x > 0) enfileirarSelado(x - 1, y);
		if (x + 1 < width) enfileirarSelado(x + 1, y);
		if (y > 0) enfileirarSelado(x, y - 1);
		if (y + 1 < height) enfileirarSelado(x, y + 1);
	}

	// 3) Expande o exterior de volta pelo mesmo raio `raio` (fechamento completo) +
	//    encosta até a parede de brilho real (`limiarParede`) SEM atravessar o contorno fechado do mascote!
	const zonaPermitida = dilatar(extSelado, width, height, raio + 2);
	const exterior = new Uint8Array(total);
	ini = 0;
	fim = 0;

	const tentarExterior = (x, y) => {
		const p = y * width + x;
		if (exterior[p]) return;
		const i = p * 4;
		const maxC = Math.max(px[i], px[i + 1], px[i + 2]);
		// Só caminha dentro da zona permitida (fora do interior selado) ou sobre pixels de glow fraco.
		if (!zonaPermitida[p] && !extSelado[p]) return;
		if (px[i + 3] < 16 || maxC < limiarParede) {
			exterior[p] = 1;
			fila[fim++] = p;
		}
	};

	for (let p = 0; p < total; p++) {
		if (extSelado[p]) {
			exterior[p] = 1;
			fila[fim++] = p;
		}
	}

	while (ini < fim) {
		const p = fila[ini++];
		const x = p % width;
		const y = (p - x) / width;
		if (x > 0) tentarExterior(x - 1, y);
		if (x + 1 < width) tentarExterior(x + 1, y);
		if (y > 0) tentarExterior(x, y - 1);
		if (y + 1 < height) tentarExterior(x, y + 1);
	}

	// 4) Detecta eventuais glows suaves que ficaram logo fora da borda vermelha (ex.: sirene/fogo/Bíblia)
	//    caminhando apenas em regiões onde não há interior sólido de cor neutra/escura.
	//    (Qualquer pixel com `maxC < limiarParede` adjacente ao exterior dentro de zonaPermitida já entrou acima;
	//     para glows largos como a sirene de `resgatada`, expande também pixels com saturação de luz sobre preto
	//     que tocam o exterior sem entrar no contorno vermelho!)
	const ehBordaVermelha = (i) => px[i] >= 135 && px[i] > px[i + 1] * 2.2 && px[i] > px[i + 2] * 2.2;
	if (limparBolsoes) {
		const visBolsao = new Uint8Array(total);
		const comp = new Int32Array(total);

		for (let p0 = 0; p0 < total; p0++) {
			if (exterior[p0] || visBolsao[p0]) continue;
			const i0 = p0 * 4;
			if (Math.max(px[i0], px[i0 + 1], px[i0 + 2]) > ruido) continue;

			let cIni = 0;
			let cFim = 0;
			visBolsao[p0] = 1;
			comp[cFim++] = p0;
			let fronteiraTotal = 0;
			let fronteiraVermelha = 0;

			while (cIni < cFim) {
				const p = comp[cIni++];
				const x = p % width;
				const y = (p - x) / width;
				const viz = [
					x > 0 ? p - 1 : -1,
					x + 1 < width ? p + 1 : -1,
					y > 0 ? p - width : -1,
					y + 1 < height ? p + width : -1
				];
				for (const q of viz) {
					if (q < 0 || exterior[q]) continue;
					const qi = q * 4;
					const qMax = Math.max(px[qi], px[qi + 1], px[qi + 2]);
					if (qMax < limiarCorpo) {
						if (!visBolsao[q]) {
							visBolsao[q] = 1;
							comp[cFim++] = q;
						}
					} else {
						fronteiraTotal++;
						if (ehBordaVermelha(qi)) fronteiraVermelha++;
					}
				}
			}

			// Só abre o bolsão se for grande o suficiente e >= 78% cercado pela borda vermelha externa.
			if (cFim >= 400 && fronteiraTotal > 0 && fronteiraVermelha / fronteiraTotal >= 0.78) {
				for (let k = 0; k < cFim; k++) exterior[comp[k]] = 1;
			}
		}
	}

	// 5) Unpremultiply exato sobre preto em todo pixel marcado como exterior.
	for (let p = 0; p < total; p++) {
		if (!exterior[p]) continue;
		const i = p * 4;
		const r = px[i];
		const g = px[i + 1];
		const b = px[i + 2];
		const maxC = Math.max(r, g, b);
		if (maxC <= ruido) {
			px[i] = 0;
			px[i + 1] = 0;
			px[i + 2] = 0;
			px[i + 3] = 0;
			continue;
		}
		const a = Math.max(0, Math.min(1, (maxC - ruido) / (255 - ruido)));
		const fator = 1 / Math.max(a, 0.001);
		px[i] = Math.min(255, Math.round(r * fator));
		px[i + 1] = Math.min(255, Math.round(g * fator));
		px[i + 2] = Math.min(255, Math.round(b * fator));
		px[i + 3] = Math.round(a * 255);
	}
} else if (!semRemocao && !jaTransparente && cantos.length > 0) {
	// ---- Modo 2: Fundo colorido/claro sólido (verde, ciano, branco, cinza) ----
	let rBg = 0;
	let gBg = 0;
	let bBg = 0;
	for (const [x, y] of cantos) {
		const idx = (y * width + x) * 4;
		rBg += px[idx];
		gBg += px[idx + 1];
		bBg += px[idx + 2];
	}
	rBg /= cantos.length;
	gBg /= cantos.length;
	bBg /= cantos.length;

	const visitado = new Uint8Array(total);
	const fundo = new Uint8Array(total);
	const fila = new Int32Array(total);
	let ini = 0;
	let fim = 0;

	const enfileirar = (x, y) => {
		const p = y * width + x;
		if (visitado[p]) return;
		const i = p * 4;
		if (px[i + 3] < 16 || distanciaCor(i, rBg, gBg, bBg) <= tolerancia) {
			visitado[p] = 1;
			fundo[p] = 1;
			fila[fim++] = p;
		}
	};

	for (let x = 0; x < width; x++) {
		enfileirar(x, 0);
		enfileirar(x, height - 1);
	}
	for (let y = 0; y < height; y++) {
		enfileirar(0, y);
		enfileirar(width - 1, y);
	}

	while (ini < fim) {
		const p = fila[ini++];
		const x = p % width;
		const y = (p - x) / width;
		if (x > 0) enfileirar(x - 1, y);
		if (x + 1 < width) enfileirar(x + 1, y);
		if (y > 0) enfileirar(x, y - 1);
		if (y + 1 < height) enfileirar(x, y + 1);
	}

	for (let p = 0; p < total; p++) {
		const i = p * 4;
		if (fundo[p]) {
			px[i + 3] = 0;
			continue;
		}
		const x = p % width;
		const y = (p - x) / width;
		const vizinhoFundo =
			(x > 0 && fundo[p - 1]) ||
			(x + 1 < width && fundo[p + 1]) ||
			(y > 0 && fundo[p - width]) ||
			(y + 1 < height && fundo[p + width]);
		if (vizinhoFundo) {
			const dist = distanciaCor(i, rBg, gBg, bBg);
			if (dist < tolerancia + suavizacao) {
				const t = Math.max(
					0,
					Math.min(1, (dist - tolerancia * 0.65) / (suavizacao + tolerancia * 0.35))
				);
				px[i + 3] = Math.round(px[i + 3] * t);
			}
		}
	}
}

// Trim usando limite de alfa > 12 para ignorar resquícios imperceptíveis na borda.
let minX = width;
let minY = height;
let maxX = -1;
let maxY = -1;
for (let y = 0; y < height; y++) {
	for (let x = 0; x < width; x++) {
		if (px[(y * width + x) * 4 + 3] > 12) {
			if (x < minX) minX = x;
			if (x > maxX) maxX = x;
			if (y < minY) minY = y;
			if (y > maxY) maxY = y;
		}
	}
}

const margem = 8;
const left = Math.max(0, minX - margem);
const top = Math.max(0, minY - margem);
const cropW = maxX >= minX ? Math.min(width - left, maxX - left + 1 + margem) : width;
const cropH = maxY >= minY ? Math.min(height - top, maxY - top + 1 + margem) : height;

const recortada = await sharp(px, { raw: { width, height, channels: 4 } })
	.extract({ left, top, width: cropW, height: cropH })
	.png()
	.toBuffer();

const saidaGrande = join(DESTINO, `${slug}.webp`);
const saidaPequena = join(DESTINO_P, `${slug}.webp`);

const infoG = await sharp(recortada)
	.resize({ width: 512, height: 512, fit: 'inside', withoutEnlargement: true })
	.webp({ quality: 92, alphaQuality: 100, effort: 6 })
	.toFile(saidaGrande);

const infoP = await sharp(recortada)
	.resize({ width: 160, height: 160, fit: 'inside', withoutEnlargement: true })
	.webp({ quality: 84, alphaQuality: 96, effort: 6 })
	.toFile(saidaPequena);

console.log(
	`OK ${slug} (${fundoPreto ? 'preto+glow' : jaTransparente ? 'alfa' : 'solido'}, r=${raio}): ${infoG.width}×${infoG.height} (${(infoG.size / 1024).toFixed(1)} KB) / p: ${infoP.width}×${infoP.height} (${(infoP.size / 1024).toFixed(1)} KB)`
);
