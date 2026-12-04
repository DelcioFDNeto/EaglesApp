import { describe, expect, it } from 'vitest';
import { decidirSomenteApi } from '../../src/lib/server/http/somente-api';

const API = 'https://api.164-152-195-199.sslip.io';
const APP = 'https://eagles-app-pg.web.app';
const url = (caminho: string) => new URL(caminho, API);

describe('endereço da API responde só a API', () => {
	it('as rotas /api seguem normalmente', () => {
		expect(decidirSomenteApi('GET', url('/api/health'), APP)).toEqual({ tipo: 'seguir' });
		expect(decidirSomenteApi('POST', url('/api/auth/login'), APP)).toEqual({ tipo: 'seguir' });
		expect(decidirSomenteApi('OPTIONS', url('/api/cadastro/link'), APP)).toEqual({
			tipo: 'seguir'
		});
	});

	it('uma tela aberta no endereço da API vai para o mesmo caminho no app', () => {
		expect(decidirSomenteApi('GET', url('/inicio'), APP)).toEqual({
			tipo: 'redirecionar',
			para: 'https://eagles-app-pg.web.app/inicio'
		});
		// Links já compartilhados com o endereço da API continuam funcionando.
		expect(decidirSomenteApi('GET', url('/cadastro/abc123?x=1'), APP)).toEqual({
			tipo: 'redirecionar',
			para: 'https://eagles-app-pg.web.app/cadastro/abc123?x=1'
		});
		expect(decidirSomenteApi('HEAD', url('/'), APP)).toEqual({
			tipo: 'redirecionar',
			para: 'https://eagles-app-pg.web.app/'
		});
	});

	it('só /api e /api/… contam como API (não /apiqualquer)', () => {
		expect(decidirSomenteApi('GET', url('/apiqualquer'), APP).tipo).toBe('redirecionar');
	});

	it('um caminho começando com // não leva para outro site', () => {
		const decisao = decidirSomenteApi('GET', url('//exemplo-malicioso.com/x'), APP);
		expect(decisao.tipo).toBe('redirecionar');
		if (decisao.tipo === 'redirecionar') {
			expect(new URL(decisao.para).host).toBe('eagles-app-pg.web.app');
		}
	});

	it('sem endereço do app, endereço inválido ou igual ao da API: não encontrado (sem laço)', () => {
		expect(decidirSomenteApi('GET', url('/inicio'), undefined)).toEqual({
			tipo: 'nao_encontrado'
		});
		expect(decidirSomenteApi('GET', url('/inicio'), 'não é endereço')).toEqual({
			tipo: 'nao_encontrado'
		});
		expect(decidirSomenteApi('GET', url('/inicio'), `${API}/`)).toEqual({
			tipo: 'nao_encontrado'
		});
	});

	it('outros métodos fora de /api não são redirecionados', () => {
		expect(decidirSomenteApi('POST', url('/inicio'), APP)).toEqual({ tipo: 'nao_encontrado' });
	});
});
