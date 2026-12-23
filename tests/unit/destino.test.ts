import { describe, expect, it } from 'vitest';
import { destinoSeguro, rotaDaTrocaDeSenha, rotaDeEntrada } from '../../src/lib/destino';

const EVENTO = '/eventos/018f0000-0000-7000-8000-000000000001';

describe('para onde ir depois de entrar', () => {
	it.each([
		EVENTO,
		`${EVENTO}?checkin=eagles-checkin-abc`,
		'/notificacoes',
		'/hall-da-fama/cerimonia/2026',
		'/perfil?aba=ficha#telefone'
	])('volta para a página do app: %s', (caminho) => {
		expect(destinoSeguro(caminho)).toBe(caminho);
	});

	it.each([
		null,
		undefined,
		'',
		'eventos/abc',
		'https://outro.exemplo.test/eventos',
		'javascript:alert(1)',
		'//outro.exemplo.test',
		'/\\outro.exemplo.test',
		'/\t/outro.exemplo.test',
		'/\n/outro.exemplo.test',
		'/.//outro.exemplo.test',
		'/eventos/..//outro.exemplo.test'
	])('endereço de fora do app vira o Início: %j', (caminho) => {
		expect(destinoSeguro(caminho)).toBe('/inicio');
	});

	it.each([
		'/',
		'/entrar',
		`/entrar?destino=${EVENTO}`,
		'/eventos/../entrar',
		'/esqueci-senha',
		'/convite/abc',
		'/cadastro/abc'
	])('as telas de antes de entrar viram o Início: %s', (caminho) => {
		expect(destinoSeguro(caminho)).toBe('/inicio');
	});
});

describe('o destino acompanha a pessoa até ela entrar', () => {
	const destinoEm = (rota: string) =>
		new URL(rota, 'https://app.exemplo.test').searchParams.get('destino');

	it('a entrada guarda o caminho inteiro', () => {
		const rota = rotaDeEntrada(`${EVENTO}?checkin=abc&x=1`);
		expect(rota).toMatch(/^\/entrar\?destino=/);
		expect(destinoEm(rota)).toBe(`${EVENTO}?checkin=abc&x=1`);
	});

	it('sem página para voltar, a entrada fica como sempre', () => {
		expect(rotaDeEntrada('/inicio')).toBe('/entrar');
		expect(rotaDeEntrada('/')).toBe('/entrar');
		expect(rotaDeEntrada('/cadastro/abc')).toBe('/entrar');
	});

	it('com senha provisória, a troca de senha leva o destino adiante', () => {
		expect(destinoEm(rotaDaTrocaDeSenha(EVENTO))).toBe(EVENTO);
		expect(rotaDaTrocaDeSenha('/inicio')).toBe('/conta/senha');
		expect(rotaDaTrocaDeSenha(null)).toBe('/conta/senha');
	});

	it('quem já estava na troca de senha não dá uma volta a mais', () => {
		expect(rotaDaTrocaDeSenha('/conta/senha')).toBe('/conta/senha');
		const comDestino = rotaDaTrocaDeSenha(EVENTO);
		expect(rotaDaTrocaDeSenha(comDestino)).toBe(comDestino);
	});
});
