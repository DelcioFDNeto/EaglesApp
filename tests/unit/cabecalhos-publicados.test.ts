/** O app publicado (Firebase) e a API mandam os mesmos cabeçalhos de proteção. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const { hosting } = JSON.parse(readFileSync('firebase.json', 'utf8')) as {
	hosting: { headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }> };
};
const doApp = Object.fromEntries(
	hosting.headers.find((h) => h.source === '**')!.headers.map(({ key, value }) => [key, value])
);
const daApi = readFileSync('src/hooks.server.ts', 'utf8');

it('o microfone abre só no próprio app; localização, pagamento e USB, em lugar nenhum', () => {
	const permitido = doApp['Permissions-Policy']!;
	expect(permitido.split(', ').sort()).toEqual([
		'geolocation=()',
		'microphone=(self)',
		'payment=()',
		'usb=()'
	]);
	expect(daApi).toContain(`'${permitido}'`);
});
