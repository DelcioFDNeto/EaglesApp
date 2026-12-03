import { describe, expect, it } from 'vitest';
import {
	aplicarCabecalhosCors,
	bloquearCsrfFormulario,
	origensPermitidas
} from '../../src/lib/server/http/cors';

describe('CORS e validação CSRF de uploads cross-origin', () => {
	const envProd = {
		NODE_ENV: 'production',
		FRONTEND_URL: 'https://eagles-app-pg.web.app/',
		CORS_ORIGINS: 'https://eagles-app-pg.firebaseapp.com, https://localhost'
	} as unknown as NodeJS.ProcessEnv;

	const apiOrigin = 'https://api.164-152-195-199.sslip.io';

	it('libera upload multipart/form-data vindo de FRONTEND_URL e CORS_ORIGINS', () => {
		const permitidas = origensPermitidas(envProd);

		const reqFirebase = new Request(`${apiOrigin}/api/arquivos`, {
			method: 'POST',
			headers: {
				Origin: 'https://eagles-app-pg.web.app',
				'Content-Type': 'multipart/form-data; boundary=----WebKitFormBoundary123'
			}
		});
		expect(bloquearCsrfFormulario(reqFirebase, apiOrigin, permitidas)).toBe(false);

		const reqCapacitor = new Request(`${apiOrigin}/api/arquivos`, {
			method: 'POST',
			headers: {
				Origin: 'https://localhost',
				'Content-Type': 'multipart/form-data; boundary=----abc'
			}
		});
		expect(bloquearCsrfFormulario(reqCapacitor, apiOrigin, permitidas)).toBe(false);

		const headers = new Headers();
		aplicarCabecalhosCors(headers, 'https://eagles-app-pg.web.app', permitidas);
		expect(headers.get('Access-Control-Allow-Origin')).toBe('https://eagles-app-pg.web.app');
		expect(headers.get('Vary')).toContain('Origin');
	});

	it('bloqueia upload multipart/form-data vindo de origem não confiável (CSRF)', () => {
		const permitidas = origensPermitidas(envProd);

		const reqMaliciosa = new Request(`${apiOrigin}/api/arquivos`, {
			method: 'POST',
			headers: {
				Origin: 'https://evil.example',
				'Content-Type': 'multipart/form-data; boundary=----evil'
			}
		});
		expect(bloquearCsrfFormulario(reqMaliciosa, apiOrigin, permitidas)).toBe(true);

		const headers = new Headers();
		aplicarCabecalhosCors(headers, 'https://evil.example', permitidas);
		expect(headers.get('Access-Control-Allow-Origin')).toBeNull();
	});

	it('libera mesma origem e requisições JSON sem bloqueio de formulário', () => {
		const permitidas = origensPermitidas(envProd);

		const reqMesmaOrigem = new Request(`${apiOrigin}/api/arquivos`, {
			method: 'POST',
			headers: {
				Origin: apiOrigin,
				'Content-Type': 'multipart/form-data; boundary=----local'
			}
		});
		expect(bloquearCsrfFormulario(reqMesmaOrigem, apiOrigin, permitidas)).toBe(false);

		const reqJson = new Request(`${apiOrigin}/api/pessoas/me`, {
			method: 'PUT',
			headers: {
				Origin: 'https://evil.example',
				'Content-Type': 'application/json'
			}
		});
		expect(bloquearCsrfFormulario(reqJson, apiOrigin, permitidas)).toBe(false);
	});
});
