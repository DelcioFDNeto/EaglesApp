import { describe, expect, it } from 'vitest';
import { can, type Actor } from '../../src/lib/server/policy/policy';
import type { Permission, ScopeType } from '../../src/lib/server/policy/permissions';
import { escopoDoHall } from '../../src/lib/server/hall/acesso';

const ator = (
	scopeType: ScopeType,
	permissoes: Permission[],
	scopeId: string | null = null
): Actor => ({
	personId: 'p1',
	teamId: 't1',
	assignments: [{ roleKey: 'x', scopeType, scopeId, permissions: new Set(permissoes) }]
});
const pode = (a: Actor, p: 'hall.view' | 'hall.manage') => can(a, p, escopoDoHall(a, p));

describe('acesso ao Hall', () => {
	it('membro com papel "self" vê o Hall', () => {
		expect(pode(ator('self', ['hall.view']), 'hall.view')).toBe(true);
	});
	it('conselheiro de um PG gerencia o Hall inteiro', () => {
		expect(pode(ator('group', ['hall.view', 'hall.manage'], 'g1'), 'hall.manage')).toBe(true);
	});
	it('ver não é gerenciar', () => {
		expect(pode(ator('global', ['hall.view']), 'hall.manage')).toBe(false);
	});
	it('sem a permissão, nenhum escopo libera', () => {
		expect(pode(ator('global', ['event.view']), 'hall.view')).toBe(false);
	});
});
