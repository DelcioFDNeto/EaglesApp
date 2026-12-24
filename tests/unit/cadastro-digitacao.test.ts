import { describe, expect, it } from 'vitest';
import {
	alturaEmCm,
	campoDaData,
	contarDigitos,
	cursorDepoisDe,
	dataDoCampo,
	mascararAltura,
	mascararCelular,
	mascararCep,
	mascararData,
	mascararPeso
} from '../../src/lib/cadastro/digitacao';

/** Digita número a número, como a pessoa faz: a máscara age a cada tecla. */
const digitar = (mascara: (v: string) => string, teclas: string) =>
	[...teclas].reduce((valor, tecla) => mascara(valor + tecla), '');

/** Apaga do fim até ficar vazio: nenhuma máscara pode prender a pessoa. */
function apagarTudo(mascara: (v: string, apagando?: boolean) => string, valor: string) {
	let toques = 0;
	while (valor && toques < 40) {
		const menor = mascara(valor.slice(0, -1), true);
		expect(menor.length, `apagar "${valor}" não andou`).toBeLessThan(valor.length);
		valor = menor;
		toques++;
	}
	return valor;
}

describe('digitação da ficha', () => {
	describe('data de nascimento', () => {
		it('põe as barras enquanto a pessoa digita só números', () => {
			expect(mascararData('1')).toBe('1');
			expect(mascararData('100')).toBe('10/0');
			expect(digitar(mascararData, '10052002')).toBe('10/05/2002');
			expect(digitar(mascararData, '100520029')).toBe('10/05/2002');
		});

		it('quem digita a barra não precisa do zero', () => {
			expect(digitar(mascararData, '5/3/2001')).toBe('05/03/2001');
			expect(mascararData('5/3/2001')).toBe('05/03/2001');
			expect(mascararData('10.05.2002')).toBe('10/05/2002');
		});

		it('aceita a data do preenchimento automático', () => {
			expect(mascararData('2002-05-10')).toBe('10/05/2002');
		});

		it('apagar no meio não inventa zero', () => {
			// De 10/05/2002, a pessoa apaga o 0 do dia para escrever 15.
			const semZero = mascararData('1/05/2002', true);
			expect(semZero).toBe('10/52/002');
			expect(mascararData('150/52/002')).toBe('15/05/2002');
		});

		it('a ficha guarda AAAA-MM-DD; incompleta, guarda o que foi digitado', () => {
			expect(dataDoCampo('10/05/2002')).toBe('2002-05-10');
			expect(dataDoCampo('10/05')).toBe('10/05');
			expect(dataDoCampo('')).toBe('');
			expect(campoDaData('2002-05-10')).toBe('10/05/2002');
			expect(campoDaData('10/05')).toBe('10/05');
		});
	});

	describe('celular', () => {
		it('mostra (91) 98888-7766 sem pular no último número', () => {
			expect(mascararCelular('91')).toBe('(91');
			expect(mascararCelular('9198')).toBe('(91) 98');
			expect(mascararCelular('9198888776')).toBe('(91) 98888-776');
			expect(digitar(mascararCelular, '91988887766')).toBe('(91) 98888-7766');
		});

		it('fixo, com 10 números', () => {
			expect(mascararCelular('9133334444')).toBe('(91) 3333-4444');
		});

		it('aceita colar com +55, com zero na frente e com espaços', () => {
			for (const colado of ['+55 (91) 98888-7766', '5591988887766', '091 98888 7766'])
				expect(mascararCelular(colado)).toBe('(91) 98888-7766');
			expect(digitar(mascararCelular, '5591988887766')).toBe('(91) 98888-7766');
		});
	});

	it('CEP com o traço', () => {
		expect(mascararCep('66035')).toBe('66035');
		expect(mascararCep('660351409')).toBe('66035-140');
	});

	describe('altura', () => {
		it('175 e 1,75 são a mesma altura', () => {
			expect(digitar(mascararAltura, '175')).toBe('1,75');
			expect(digitar(mascararAltura, '1,75')).toBe('1,75');
			expect(mascararAltura('1.75 m')).toBe('1,75');
		});

		it('vai em centímetros', () => {
			expect(alturaEmCm('1,75')).toBe(175);
			expect(alturaEmCm('1,7')).toBe(170);
			// Do Perfil e dos rascunhos antigos.
			expect(alturaEmCm('168')).toBe(168);
			expect(alturaEmCm('')).toBeNull();
			expect(alturaEmCm('abc')).toBeNaN();
		});
	});

	it('peso: só números e uma casa depois da vírgula, como o Draft mostra', () => {
		expect(mascararPeso('72.5')).toBe('72,5');
		expect(mascararPeso('72,')).toBe('72,');
		expect(mascararPeso('72,5,3')).toBe('72,5');
		expect(mascararPeso('72 kg')).toBe('72');
		expect(mascararPeso('1234567')).toBe('123');
	});

	it('nenhuma máscara prende quem apaga', () => {
		expect(apagarTudo(mascararData, '10/05/2002')).toBe('');
		expect(apagarTudo(mascararCelular, '(91) 98888-7766')).toBe('');
		expect(apagarTudo(mascararCep, '66035-140')).toBe('');
		expect(apagarTudo(mascararAltura, '1,75')).toBe('');
		expect(apagarTudo(mascararPeso, '72,5')).toBe('');
	});

	it('o cursor fica depois do mesmo número, mesmo com barras e parênteses no meio', () => {
		expect(contarDigitos('(91) 98', 7)).toBe(4);
		expect(cursorDepoisDe('(91) 98888-7766', 4)).toBe(7);
		expect(cursorDepoisDe('10/05/2002', 0)).toBe(0);
		expect(cursorDepoisDe('10/05/2002', 8)).toBe(10);
		expect(cursorDepoisDe('10', 5)).toBe(2);
	});
});
