import { describe, expect, it } from 'vitest';
import type { Actor } from '../../src/lib/server/policy/policy';
import type { Permission, ScopeType } from '../../src/lib/server/policy/permissions';
import { podeVerFotoDePerfil } from '../../src/lib/server/arquivos/fotos';

const ator = (
	scopeType: ScopeType,
	permissoes: Permission[],
	scopeId: string | null = null
): Actor => ({
	personId: 'p1',
	teamId: 't1',
	assignments: [{ roleKey: 'x', scopeType, scopeId, permissions: new Set(permissoes) }]
});

const membro = ator('self', ['person.view']);
const nascidoHa17Anos = `${new Date().getFullYear() - 17}-01-01`;

describe('foto de perfil', () => {
	it('adulto: o membro vê a foto', () => {
		expect(
			podeVerFotoDePerfil(membro, { personId: 'p2', nascimento: '1990-05-10', grupoId: null })
		).toBe(true);
	});
	it('menor: o membro não vê', () => {
		expect(
			podeVerFotoDePerfil(membro, { personId: 'p2', nascimento: nascidoHa17Anos, grupoId: 'g1' })
		).toBe(false);
	});
	it('menor: ele mesmo vê', () => {
		expect(
			podeVerFotoDePerfil(membro, { personId: 'p1', nascimento: nascidoHa17Anos, grupoId: 'g1' })
		).toBe(true);
	});
	it('menor: quem vê dados sensíveis vê', () => {
		const lider = ator('global', ['person.view', 'person.view_sensitive']);
		expect(
			podeVerFotoDePerfil(lider, { personId: 'p2', nascimento: nascidoHa17Anos, grupoId: 'g1' })
		).toBe(true);
	});
});
