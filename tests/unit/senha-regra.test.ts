import { describe, expect, it } from 'vitest';
import { validatePassword } from '../../src/lib/server/auth/password';
import { sugerirSenhaProvisoria } from '../../src/lib/shared/contas';
import {
	faltaNaSenha,
	PASSWORD_PROBLEM_MESSAGE,
	requisitosDaSenha
} from '../../src/lib/shared/senha';

describe('regra da senha (6 caracteres, maiúscula e minúscula)', () => {
	it('requisitos marcam o que a senha já cumpre', () => {
		expect(requisitosDaSenha('abc')).toEqual([
			{ chave: 'tamanho', texto: 'Pelo menos 6 caracteres', ok: false },
			{ chave: 'maiuscula', texto: 'Uma letra maiúscula', ok: false },
			{ chave: 'minuscula', texto: 'Uma letra minúscula', ok: true }
		]);
		expect(requisitosDaSenha('Aguia7').every((r) => r.ok)).toBe(true);
	});

	it('espaços nas pontas não contam no tamanho, como no servidor', () => {
		expect(requisitosDaSenha('  Abcd  ')[0]!.ok).toBe(false);
		expect(validatePassword('  Abcd  ')).toBe('curta');
	});

	it('validatePassword segue a regra nova', () => {
		expect(validatePassword('Abcde')).toBe('curta');
		expect(validatePassword('abcdef')).toBe('sem_maiuscula');
		expect(validatePassword('ABCDEF')).toBe('sem_minuscula');
		expect(validatePassword('Aguia7')).toBeNull();
		expect(validatePassword('Minhasenha')).toBe('comum');
		expect(validatePassword('Marcos2024', 'Marcos Lima')).toBe('contem_nome');
	});

	it('letras com acento contam', () => {
		expect(validatePassword('Ágil12')).toBeNull();
		expect(validatePassword('çãoçãoç')).toBe('sem_maiuscula');
	});

	it('senhas comuns curtas, que a regra nova deixaria passar, são recusadas', () => {
		expect(validatePassword('Senha123')).toBe('comum');
		expect(validatePassword('Eagles1')).toBe('comum');
	});

	it('mensagens dizem o que falta', () => {
		expect(PASSWORD_PROBLEM_MESSAGE.curta).toBe('A senha precisa ter pelo menos 6 caracteres.');
		expect(PASSWORD_PROBLEM_MESSAGE.sem_maiuscula).toBe(
			'A senha precisa ter pelo menos uma letra maiúscula.'
		);
		expect(PASSWORD_PROBLEM_MESSAGE.sem_minuscula).toBe(
			'A senha precisa ter pelo menos uma letra minúscula.'
		);
	});

	it('faltaNaSenha diz o primeiro requisito que falta, como o servidor', () => {
		expect(faltaNaSenha('abc')).toBe('curta');
		expect(faltaNaSenha('abcdef')).toBe('sem_maiuscula');
		expect(faltaNaSenha('ABCDEF')).toBe('sem_minuscula');
		expect(faltaNaSenha('Aguia7')).toBeNull();
	});

	it('a senha provisória sugerida segue a regra', () => {
		for (let i = 0; i < 40; i++) expect(validatePassword(sugerirSenhaProvisoria())).toBeNull();
		expect(sugerirSenhaProvisoria(() => 0)).toMatch(/^\p{Lu}/u);
	});
});
