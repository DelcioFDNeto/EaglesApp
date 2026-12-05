/**
 * As águias das telas internas usam versões pequenas da arte do cadastro: o
 * dobro do tamanho exibido (telas de alta densidade) e no máximo 30 KB cada,
 * para não pesar no celular com rede fraca.
 */
import { statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { ARTE } from '../../src/lib/ui/arte';

describe('arte leve das telas internas', () => {
	for (const [nome, a] of Object.entries(ARTE)) {
		it(`${nome}: 2× o tamanho exibido, com transparência, até 30 KB`, async () => {
			const arquivo = join('static', a.src);
			expect(statSync(arquivo).size).toBeLessThanOrEqual(30 * 1024);
			const meta = await sharp(arquivo).metadata();
			expect(meta.format).toBe('webp');
			expect(meta.width).toBe(a.largura * 2);
			expect(Math.abs(meta.height! - a.altura * 2)).toBeLessThanOrEqual(1);
			expect(meta.hasAlpha).toBe(true);
		});
	}
});
