import { describe, expect, it } from 'vitest';
import { OPCOES_PADRAO } from '../../src/lib/eventos/formulario';
import { respostaRapida, textoDaResposta } from '../../src/lib/shared/rsvp';

describe('responder num toque', () => {
	it('nas opções de sempre, "Vou" é o Confirmado', () => {
		expect(respostaRapida(OPCOES_PADRAO)).toEqual({
			vou: { key: 'confirmado', texto: 'Vou' },
			naoVou: { key: 'nao_vou', texto: 'Não vou' }
		});
	});

	it('com o texto trocado pela liderança, o botão usa esse texto', () => {
		const opcoes = [
			{ key: 'confirmado', label: 'Estarei lá' },
			{ key: 'nao_vou', label: 'Desta vez não' }
		];
		expect(respostaRapida(opcoes)).toEqual({
			vou: { key: 'confirmado', texto: 'Estarei lá' },
			naoVou: { key: 'nao_vou', texto: 'Desta vez não' }
		});
	});

	it('sem o Confirmado, vale a única opção que conta como "vou"', () => {
		const opcoes = [
			{ key: 'vou_de_carona', label: 'Vou de carona' },
			{ key: 'talvez', label: 'Talvez' }
		];
		expect(respostaRapida(opcoes)).toEqual({
			vou: { key: 'vou_de_carona', texto: 'Vou de carona' },
			naoVou: null
		});
	});

	it('com mais de uma que conta como "vou", não escolhe pela pessoa', () => {
		const opcoes = [
			{ key: 'vou_de_carona', label: 'Vou de carona' },
			{ key: 'vou_de_onibus', label: 'Vou de ônibus' },
			{ key: 'nao_vou', label: 'Não vou' }
		];
		expect(respostaRapida(opcoes)).toEqual({
			vou: null,
			naoVou: { key: 'nao_vou', texto: 'Não vou' }
		});
	});

	it('levar convidado não é resposta de um toque: falta dizer quantos', () => {
		const opcoes = [
			{ key: 'convidado', label: 'Levarei convidado' },
			{ key: 'nao_vou', label: 'Não vou' }
		];
		expect(respostaRapida(opcoes).vou).toBeNull();
	});

	it('respeita a marca "Conta como vou" do evento', () => {
		const opcoes = [
			{ key: 'confirmado', label: 'Confirmado', confirma: false },
			{ key: 'na_mesa', label: 'Na mesa', confirma: true }
		];
		expect(respostaRapida(opcoes).vou).toEqual({ key: 'na_mesa', texto: 'Na mesa' });
	});
});

describe('o que a pessoa respondeu', () => {
	it.each([
		['confirmado', 'Você vai'],
		['nao_vou', 'Você não vai'],
		['talvez', 'Talvez'],
		['atrasado', 'Chegarei atrasado']
	])('%s: %s', (chave, texto) => {
		expect(textoDaResposta(OPCOES_PADRAO, chave)).toBe(texto);
	});

	it('com o texto trocado, mostra o que a pessoa escolheu', () => {
		const opcoes = [{ key: 'confirmado', label: 'Estarei lá' }];
		expect(textoDaResposta(opcoes, 'confirmado')).toBe('Estarei lá');
	});
});
