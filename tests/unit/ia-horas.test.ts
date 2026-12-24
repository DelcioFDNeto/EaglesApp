/** A hora e o prazo que um pedido cita. O relógio é quarta, 23/12/2026, meio-dia em Brasília. */
import { describe, expect, it } from 'vitest';
import { Frase, re } from '$server/ia/frase';
import { lerHora } from '$server/ia/horas';
import { lerDiaNaPonta, lerPeriodo, numeroDoDia, type Periodo } from '$server/ia/periodos';

const agora = new Date('2026-12-23T15:00:00Z');
const quando = { hoje: numeroDoDia(agora), agora, passado: false };

function hora(texto: string): [hora: string | null, sobrou: string] {
	const f = new Frase(texto);
	const h = lerHora(f);
	return [h && ('hora' in h ? h.hora : `? ${h.duvida}`), f.escrito()];
}

describe('hora', () => {
	it.each([
		['PG às 19h30', '19:30', 'PG'],
		['PG às 19:30', '19:30', 'PG'],
		['PG 19h', '19:00', 'PG'],
		['PG às 19hs', '19:00', 'PG'],
		['PG às 19 horas', '19:00', 'PG'],
		['PG às 19', '19:00', 'PG'],
		['PG às 7 da noite', '19:00', 'PG'],
		['PG às sete e meia da noite', '19:30', 'PG'],
		['PG às onze da noite', '23:00', 'PG'],
		['PG para as 20h em ponto', '20:00', 'PG'],
		['PG às 8h15 da noite', '20:15', 'PG'],
		['culto às 9h', '09:00', 'culto'],
		['culto às 10', '10:00', 'culto'],
		['culto às 8 da manhã', '08:00', 'culto'],
		['almoço às 2 da tarde', '14:00', 'almoço'],
		['almoço ao meio-dia', '12:00', 'almoço'],
		['almoço ao meio dia e meia', '12:30', 'almoço'],
		['vigília à meia-noite', '00:00', 'vigília'],
		['PG a partir das 19h na casa do Zé', '19:00', 'PG na casa do Zé']
	])('%s', (texto, esperada, sobrou) => {
		expect(hora(texto)).toEqual([esperada, sobrou]);
	});

	it('de 1 a 8, sem dizer manhã nem noite, fica a dúvida', () => {
		expect(hora('PG às 7')[0]).toBe('? 7h');
		expect(hora('PG às 7h')[0]).toBe('? 7h');
		expect(hora('PG às sete e meia')[0]).toBe('? 7h30');
		expect(hora('PG às 8 horas')[0]).toBe('? 8h');
	});

	it.each([
		'comprar 20 pães',
		'dia 26',
		'PG Norte',
		'às vezes',
		'sala 19',
		'25h de oração',
		'26/12'
	])('não é hora: %s', (texto) => {
		expect(hora(texto)).toEqual([null, texto]);
	});

	it.each([
		['levar as 3 mesas ao salão', null],
		['pensar em uma reunião a uma semana do retiro', null],
		['vigília de 12 horas', null],
		['3 horas de oração', null],
		['estudo de João 3:16 na sexta às 19h30', '19:30']
	])('não confunde: %s', (texto, esperada) => {
		expect(hora(texto)[0]).toBe(esperada);
	});

	it('a segunda hora continua na frase, para quem quiser o término', () => {
		const f = new Frase('PG das 19h às 21h30');
		expect([lerHora(f), lerHora(f), f.escrito()]).toEqual([
			{ hora: '19:00' },
			{ hora: '21:30' },
			'PG'
		]);
	});
});

describe('dia na ponta da frase', () => {
	const ponta = (texto: string, qual: 'comeco' | 'fim', tirar?: string) => {
		const f = new Frase(texto);
		if (tirar) f.tirar(re(tirar));
		const p = lerDiaNaPonta(f, quando, qual);
		return [p?.rotulo ?? null, f.escrito()];
	};

	it.each([
		['para sábado: comprar pão', 'no sábado, 26/12', 'comprar pão'],
		['até sexta comprar pão', 'na sexta, 25/12', 'comprar pão'],
		['com prazo até amanhã: comprar pão', 'amanhã', 'comprar pão'],
		['para o dia 30/12 comprar pão', 'na quarta, 30/12', 'comprar pão']
	])('no começo: %s', (texto, rotulo, sobrou) => {
		expect(ponta(texto, 'comeco')).toEqual([rotulo, sobrou]);
	});

	it.each([
		['comprar pão até sexta-feira', 'na sexta, 25/12', 'comprar pão'],
		['comprar pão sábado', 'no sábado, 26/12', 'comprar pão'],
		['comprar pão para o sábado', 'no sábado, 26/12', 'comprar pão'],
		['comprar pão depois de amanhã', 'depois de amanhã', 'comprar pão'],
		['comprar pão, prazo 30/12', 'na quarta, 30/12', 'comprar pão'],
		['comprar pão com prazo para o dia 30', 'na quarta, 30/12', 'comprar pão']
	])('no fim: %s', (texto, rotulo, sobrou) => {
		expect(ponta(texto, 'fim')).toEqual([rotulo, sobrou]);
	});

	it('o dia que faz parte do nome fica no nome', () => {
		expect(ponta('comprar pão para o café de domingo', 'fim')).toEqual([
			null,
			'comprar pão para o café de domingo'
		]);
		expect(ponta('fazer a escala do próximo sábado', 'fim')[1]).toBe(
			'fazer a escala do próximo sábado'
		);
	});

	it('mais de um dia não é prazo', () => {
		expect(ponta('ligar para o Zé semana que vem', 'fim')[0]).toBeNull();
		expect(ponta('no fim de semana comprar pão', 'comeco')[0]).toBeNull();
	});

	it('o dia no meio não é prazo', () => {
		expect(ponta('abrir a igreja no sábado de manhã', 'fim')[0]).toBeNull();
		expect(ponta('comprar pão sábado cedo', 'comeco')[0]).toBeNull();
	});

	it('em qualquer lugar da frase, como nas perguntas', () => {
		const f = new Frase('marca um PG sexta na casa do Zé');
		expect((lerPeriodo(f, quando) as Periodo).rotulo).toBe('na sexta, 25/12');
		expect(f.escrito()).toBe('marca um PG na casa do Zé');
	});
});
