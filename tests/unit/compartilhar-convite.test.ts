import { afterEach, describe, expect, it, vi } from 'vitest';
import { enviarConvite } from '../../src/lib/eventos/compartilhar-convite';

const TEXTO = 'Boa noite minhas águias!\n📅 Data: Sexta-feira, 11/12';

const novaArte = () =>
	new File([new Uint8Array([1, 2, 3])], 'arte-do-convite.jpg', { type: 'image/jpeg' });

function navegador(o: { canShare?: boolean; share?: () => Promise<void> } = {}) {
	const share = vi.fn(o.share ?? (async () => {}));
	const canShare = vi.fn(() => o.canShare ?? true);
	vi.stubGlobal('navigator', { canShare, share });
	return { share, canShare };
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('enviarConvite', () => {
	it('arte e texto juntos → compartilhado', async () => {
		const { share, canShare } = navegador();
		const arte = novaArte();
		expect(await enviarConvite({ texto: TEXTO, arte })).toBe('compartilhado');
		expect(canShare).toHaveBeenCalledWith({ files: [arte] });
		expect(share).toHaveBeenCalledWith({ files: [arte], text: TEXTO });
	});

	it('AbortError (a pessoa fechou) → cancelado', async () => {
		navegador({
			share: async () => {
				throw new DOMException('cancelado', 'AbortError');
			}
		});
		expect(await enviarConvite({ texto: TEXTO, arte: novaArte() })).toBe('cancelado');
	});

	it('NotAllowedError → sem-suporte', async () => {
		navegador({
			share: async () => {
				throw new DOMException('fora do toque', 'NotAllowedError');
			}
		});
		expect(await enviarConvite({ texto: TEXTO, arte: novaArte() })).toBe('sem-suporte');
	});

	it('canShare falso → sem-suporte sem chamar share', async () => {
		const { share } = navegador({ canShare: false });
		expect(await enviarConvite({ texto: TEXTO, arte: novaArte() })).toBe('sem-suporte');
		expect(share).not.toHaveBeenCalled();
	});

	it('navegador sem compartilhamento → sem-suporte', async () => {
		vi.stubGlobal('navigator', {});
		expect(await enviarConvite({ texto: TEXTO, arte: novaArte() })).toBe('sem-suporte');
	});

	it('sem arte → window.open com o link do WhatsApp', async () => {
		const open = vi.fn();
		vi.stubGlobal('window', { open });
		const { share } = navegador();
		expect(await enviarConvite({ texto: TEXTO, arte: null })).toBe('compartilhado');
		expect(open).toHaveBeenCalledWith(
			`https://wa.me/?text=${encodeURIComponent(TEXTO)}`,
			'_blank',
			'noopener,noreferrer'
		);
		expect(share).not.toHaveBeenCalled();
	});
});
