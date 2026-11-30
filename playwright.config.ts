import fs from 'node:fs';
import { chromium, defineConfig } from '@playwright/test';

const PORT = 4185;
const BASE_URL = `http://127.0.0.1:${PORT}`;

/**
 * Usa o Chromium baixado pelo Playwright quando presente (ex.: CI).
 * Caso contrário, reaproveita o Chrome ou Edge já instalado no sistema
 * para que `npm run test:e2e` rode sem downloads extras.
 */
function resolverChannel(): 'chrome' | 'msedge' | undefined {
	if (process.env.PLAYWRIGHT_CHANNEL === 'chrome' || process.env.PLAYWRIGHT_CHANNEL === 'msedge') {
		return process.env.PLAYWRIGHT_CHANNEL;
	}
	try {
		if (fs.existsSync(chromium.executablePath())) return undefined;
	} catch {
		// fallback para navegador do sistema
	}
	const candidatosChrome = [
		'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
		'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
		'/usr/bin/google-chrome',
		'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
	];
	if (candidatosChrome.some((p) => fs.existsSync(p))) return 'chrome';
	return 'msedge';
}

const channel = resolverChannel();

export default defineConfig({
	testDir: './tests/e2e',
	fullyParallel: false,
	workers: 1,
	forbidOnly: Boolean(process.env.CI),
	retries: process.env.CI ? 1 : 0,
	timeout: 45_000,
	expect: { timeout: 10_000 },
	reporter: process.env.CI ? 'list' : [['list'], ['html', { open: 'never' }]],
	use: {
		baseURL: BASE_URL,
		trace: 'on-first-retry',
		screenshot: 'only-on-failure',
		viewport: { width: 1280, height: 800 },
		...(channel ? { channel } : {})
	},
	projects: [
		{
			name: 'chromium',
			use: { browserName: 'chromium' }
		}
	],
	webServer: {
		command: `npx vite dev --config tests/e2e/vite.e2e.config.mjs --port ${PORT} --host 127.0.0.1 --strictPort`,
		url: `${BASE_URL}/entrar`,
		reuseExistingServer: !process.env.CI,
		timeout: 60_000,
		env: {
			...process.env,
			DATABASE_URL: 'postgres://unused:unused@127.0.0.1:5432/eagles',
			SESSION_SECRET: 'segredo-e2e-playwright-com-mais-de-32-caracteres-seguros',
			PUBLIC_ORIGIN: BASE_URL,
			PUBLIC_SITE_URL: BASE_URL,
			ORIGIN: BASE_URL
		}
	}
});
