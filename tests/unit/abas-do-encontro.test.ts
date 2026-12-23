import { describe, expect, it } from 'vitest';
import { abaAberta, chegouAHora, type AbaDoEncontro } from '../../src/lib/eventos/abas-do-encontro';

const TODAS: AbaDoEncontro[] = ['encontro', 'escala', 'respostas', 'chamada'];

const abrir = (endereco: string, extra: Partial<Parameters<typeof abaAberta>[1]> = {}) =>
	abaAberta(new URL(endereco, 'https://app.teste'), {
		abas: TODAS,
		checkin: false,
		horaDaChamada: false,
		...extra
	});

describe('página do encontro em abas', () => {
	it('abre em Encontro e, na hora da chamada, em Chamada', () => {
		expect(abrir('/eventos/1')).toBe('encontro');
		expect(abrir('/eventos/1', { horaDaChamada: true })).toBe('chamada');
	});

	it('a aba do endereço vale mais que a hora', () => {
		expect(abrir('/eventos/1?aba=respostas')).toBe('respostas');
		expect(abrir('/eventos/1?aba=encontro', { horaDaChamada: true })).toBe('encontro');
	});

	it('não abre aba que não existe nem a que a pessoa não tem', () => {
		expect(abrir('/eventos/1?aba=qualquer')).toBe('encontro');
		expect(abrir('/eventos/1?aba=qualquer', { horaDaChamada: true })).toBe('chamada');
		const semChamada = { abas: TODAS.slice(0, 3) };
		expect(abrir('/eventos/1?aba=chamada', semChamada)).toBe('encontro');
		expect(abrir('/eventos/1', { ...semChamada, horaDaChamada: true })).toBe('encontro');
	});

	it('o link das fotos abre onde elas estão, mesmo na hora da chamada', () => {
		expect(abrir('/eventos/1#momentos', { horaDaChamada: true })).toBe('encontro');
	});

	it('o link do QR Code abre o check-in, se ele estiver ligado', () => {
		expect(abrir('/eventos/1?checkin=codigo', { checkin: true })).toBe('chamada');
		expect(abrir('/eventos/1?checkin=codigo')).toBe('encontro');
	});

	it('a hora chega 60 minutos antes do começo e não passa mais', () => {
		const inicio = '2026-12-23T22:30:00.000Z';
		const faltando = (minutos: number) => Date.parse(inicio) - minutos * 60_000;
		expect(chegouAHora(inicio, faltando(61))).toBe(false);
		expect(chegouAHora(inicio, faltando(60))).toBe(true);
		expect(chegouAHora(inicio, faltando(-3 * 24 * 60))).toBe(true);
	});
});
