import { describe, expect, it, vi } from 'vitest';

describe('e-mail de nova senha', () => {
	it('sem SMTP configurado falha na hora, para o pedido seguir por outro caminho', async () => {
		vi.stubEnv('SMTP_USER', '');
		vi.resetModules();
		const { enviarEmailReset } = await import('$lib/server/auth/email');
		await expect(enviarEmailReset('fulano@eagles.test', 'https://exemplo.test')).rejects.toThrow(
			'SMTP_USER'
		);
		vi.unstubAllEnvs();
	});
});
