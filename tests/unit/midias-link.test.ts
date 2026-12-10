import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { assinarLink, urlDaMidia, verificarLink } from '../../src/lib/server/midias/link';

const SEGREDO = 'segredo-de-teste-dos-links-de-midia-0123456789';
const MIDIA = '6f1c2a4e-1111-4c2d-9e8f-0123456789ab';
const PESSOA = '0a9b8c7d-2222-4e5f-8a1b-abcdef012345';
const AGORA = Date.UTC(2026, 11, 10, 15, 0, 0);
const TRINTA_MIN = 30 * 60 * 1000;

const assinadoComSegredo = (payload: string) =>
	`${payload}.${createHmac('sha256', SEGREDO).update(payload).digest('base64url')}`;

describe('link assinado das mídias', () => {
	it('ida e volta', () => {
		const t = assinarLink(
			{ midiaId: MIDIA, variante: 'grande', personId: PESSOA, expiraEm: AGORA + 1000 },
			SEGREDO
		);
		expect(verificarLink(t, SEGREDO, AGORA)).toEqual({
			midiaId: MIDIA,
			variante: 'grande',
			personId: PESSOA
		});
	});

	it('vencido dá null', () => {
		const t = assinarLink(
			{ midiaId: MIDIA, variante: 'capa', personId: PESSOA, expiraEm: AGORA },
			SEGREDO
		);
		expect(verificarLink(t, SEGREDO, AGORA - 1)).not.toBeNull();
		expect(verificarLink(t, SEGREDO, AGORA)).toBeNull();
		expect(verificarLink(t, SEGREDO, AGORA + 1)).toBeNull();
	});

	it('variante trocada no payload dá null', () => {
		const t = assinarLink(
			{ midiaId: MIDIA, variante: 'miniatura', personId: PESSOA, expiraEm: AGORA + TRINTA_MIN },
			SEGREDO
		);
		const [payload, assinatura] = t.split('.');
		const json = Buffer.from(payload!, 'base64url').toString('utf8');
		const trocado = Buffer.from(json.replace('miniatura', 'grande')).toString('base64url');
		expect(trocado).not.toBe(payload);
		expect(verificarLink(`${trocado}.${assinatura}`, SEGREDO, AGORA)).toBeNull();
	});

	it('segredo diferente dá null', () => {
		const t = assinarLink(
			{ midiaId: MIDIA, variante: 'video', personId: PESSOA, expiraEm: AGORA + TRINTA_MIN },
			SEGREDO
		);
		expect(verificarLink(t, 'outro-segredo-de-teste-com-mais-de-32-caracteres', AGORA)).toBeNull();
	});

	it('lixo dá null', () => {
		for (const lixo of ['', '.', 'abc', 'a.b', 'a.b.c', '%%%.###', 'eyJ4IjoxfQ.']) {
			expect(verificarLink(lixo, SEGREDO, AGORA), lixo).toBeNull();
		}
		// Assinatura certa sobre conteúdo que não é um link válido.
		const semJson = Buffer.from('não é json').toString('base64url');
		const varianteInvalida = Buffer.from(
			JSON.stringify({
				midiaId: MIDIA,
				variante: 'original',
				personId: PESSOA,
				expiraEm: AGORA + 1
			})
		).toString('base64url');
		expect(verificarLink(assinadoComSegredo(semJson), SEGREDO, AGORA)).toBeNull();
		expect(verificarLink(assinadoComSegredo(varianteInvalida), SEGREDO, AGORA)).toBeNull();
	});

	it('urlDaMidia monta o caminho com t=', () => {
		const url = urlDaMidia(MIDIA, 'video', PESSOA, SEGREDO, AGORA);
		const partes = /^\/api\/midias\/([0-9a-f-]{36})\/video\?t=([A-Za-z0-9_.-]+)$/.exec(url);
		expect(partes?.[1]).toBe(MIDIA);
		const token = partes![2]!;
		expect(verificarLink(token, SEGREDO, AGORA + TRINTA_MIN - 1)).toEqual({
			midiaId: MIDIA,
			variante: 'video',
			personId: PESSOA
		});
		expect(verificarLink(token, SEGREDO, AGORA + TRINTA_MIN)).toBeNull();
	});
});
