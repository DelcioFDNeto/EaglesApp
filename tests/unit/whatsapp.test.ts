import { describe, expect, it } from 'vitest';
import { linkWhatsapp } from '../../src/lib/shared/whatsapp';

describe('linkWhatsapp', () => {
	it('monta o link do wa.me com o texto aparado e codificado', () => {
		expect(linkWhatsapp('  Oi, PG! ')).toBe('https://wa.me/?text=Oi%2C%20PG!');
	});

	it('mantém quebras de linha e emojis codificados', () => {
		expect(linkWhatsapp('A\nB 🙏')).toBe(`https://wa.me/?text=${encodeURIComponent('A\nB 🙏')}`);
	});
});
