import { describe, expect, it } from 'vitest';
import {
	alcanceDoAviso,
	avisoDaMudanca,
	mudouInicio,
	mudouLocal,
	recadoDaMudanca,
	recadoDeQuemFalta,
	recadoParaPessoa,
	type MudancaDoEncontro
} from '../../src/lib/shared/recados-do-encontro';

/** Sexta-feira, 11/12, 19h30 em Brasília. */
const SEXTA = '2026-12-11T22:30:00Z';
const LINK = 'https://app.exemplo.test/eventos/018f0000-0000-7000-8000-000000000001';

describe('recado para o grupo', () => {
	it('diz quantas respostas faltam, quando é o encontro e onde responder', () => {
		expect(recadoDeQuemFalta({ titulo: 'PG de sexta', inicio: SEXTA, total: 8, link: LINK })).toBe(
			[
				'Oi, águias! Ainda faltam 8 respostas para *PG de sexta* (sexta-feira, 11/12, às 19h30).',
				`Você vai? Responda por aqui: ${LINK}`
			].join('\n')
		);
	});

	it('uma resposta só', () => {
		expect(recadoDeQuemFalta({ titulo: 'PG', inicio: SEXTA, total: 1, link: LINK })).toMatch(
			/^Oi, águias! Ainda falta 1 resposta para \*PG\* /
		);
	});

	it('o dia e a hora são os de Brasília', () => {
		// 02h UTC de sábado = 23h de sexta em Brasília.
		expect(
			recadoDeQuemFalta({ titulo: 'PG', inicio: '2026-12-12T02:00:00Z', total: 2, link: LINK })
		).toContain('(sexta-feira, 11/12, às 23h)');
	});
});

describe('recado para uma pessoa', () => {
	it('quem usa o app responde pelo link', () => {
		expect(
			recadoParaPessoa({ nome: 'Fulano', titulo: 'PG de sexta', inicio: SEXTA, link: LINK })
		).toBe(
			[
				'Oi, Fulano! Você vai participar de *PG de sexta* (sexta-feira, 11/12, às 19h30)?',
				`Responda por aqui: ${LINK}`
			].join('\n')
		);
	});

	it('quem ainda não tem acesso responde na conversa, sem link que não abre', () => {
		expect(
			recadoParaPessoa({ nome: 'Beltrano', titulo: 'PG de sexta', inicio: SEXTA, link: null })
		).toBe(
			[
				'Oi, Beltrano! Você vai participar de *PG de sexta* (sexta-feira, 11/12, às 19h30)?',
				'Pode responder por esta conversa mesmo.'
			].join('\n')
		);
	});
});

/** Sábado, 12/12, 20h em Brasília. */
const SABADO = '2026-12-12T23:00:00Z';
const RUA = { local: 'Rua Exemplo, 100', mapa: null };
const NOVA = { local: 'Rua Nova, 20', mapa: null };

function mudanca(dados: Partial<MudancaDoEncontro> = {}): MudancaDoEncontro {
	return {
		eventoId: '018f0000-0000-7000-8000-000000000001',
		tipo: 'alterado',
		titulo: 'PG de sexta',
		antes: { inicio: SEXTA, ...RUA },
		depois: { inicio: SEXTA, ...RUA },
		motivo: null,
		seguintes: 0,
		recebeRespostas: true,
		avisados: null,
		semAcesso: 0,
		...dados
	};
}
const OUTRO_DIA = mudanca({ depois: { inicio: SABADO, ...RUA } });
const OUTRO_LUGAR = mudanca({ depois: { inicio: SEXTA, ...NOVA } });
const CANCELADO = mudanca({ tipo: 'cancelado', motivo: 'chuva forte', recebeRespostas: false });

describe('recado de mudança para o grupo', () => {
	it('mudou tudo: como ficou e como era', () => {
		const tudo = mudanca({ depois: { inicio: SABADO, ...NOVA } });
		expect(recadoDaMudanca(tudo, LINK)).toBe(
			[
				'Atenção, águias! O encontro *PG de sexta* mudou.',
				'📅 Data: Sábado, 12/12 (era sexta-feira, 11/12)',
				'⏰ Horário: 20h (era 19h30)',
				'📍 Local: Rua Nova, 20 (era Rua Exemplo, 100)',
				`✅ Confirme sua presença: ${LINK}`
			].join('\n')
		);
	});

	it('mudou só uma coisa: o resto vai sem comparação', () => {
		const texto = recadoDaMudanca(OUTRO_LUGAR, null);
		expect(texto.split('\n')).toEqual([
			'Atenção, águias! O encontro *PG de sexta* mudou de lugar.',
			'📅 Data: Sexta-feira, 11/12',
			'⏰ Horário: 19h30',
			'📍 Local: Rua Nova, 20 (era Rua Exemplo, 100)'
		]);
		expect(recadoDaMudanca(OUTRO_DIA, null)).toContain('*PG de sexta* mudou de data.');
		const outraHora = mudanca({ depois: { inicio: '2026-12-11T23:00:00Z', ...RUA } });
		expect(recadoDaMudanca(outraHora, null)).toContain('*PG de sexta* mudou de horário.');
	});

	it('o local que faltava foi definido, ou deixou de estar', () => {
		const semLocal = { local: null, mapa: null };
		const definido = mudanca({ antes: { inicio: SEXTA, ...semLocal } });
		expect(recadoDaMudanca(definido, null)).toContain('*PG de sexta* já tem local.');
		expect(recadoDaMudanca(definido, null)).toContain('📍 Local: Rua Exemplo, 100');
		expect(recadoDaMudanca(definido, null)).not.toContain('(era');
		const saiu = mudanca({ depois: { inicio: SEXTA, ...semLocal } });
		expect(recadoDaMudanca(saiu, null)).toContain('📍 Local: a definir (era Rua Exemplo, 100)');
	});

	it('leva o mapa do lugar novo', () => {
		const mapa = 'https://maps.app.goo.gl/exemplo';
		const comMapa = mudanca({ depois: { inicio: SEXTA, local: 'Rua Nova, 20', mapa } });
		expect(recadoDaMudanca(comMapa, null)).toContain(`\n🗺️ Mapa: ${mapa}`);
		// Só o link, sem endereço escrito: ele é o local.
		const soMapa = mudanca({ depois: { inicio: SEXTA, local: null, mapa } });
		expect(recadoDaMudanca(soMapa, null)).toContain(`📍 Local: ${mapa} (era Rua Exemplo, 100)`);
		expect(recadoDaMudanca(soMapa, null)).not.toContain('🗺️');
		// O link antigo não diz nada a quem lê: fica de fora do "(era …)".
		const eraMapa = mudanca({ antes: { inicio: SEXTA, local: null, mapa } });
		expect(recadoDaMudanca(eraMapa, null)).toContain('*PG de sexta* mudou de lugar.');
		expect(recadoDaMudanca(eraMapa, null)).toContain('📍 Local: Rua Exemplo, 100');
		expect(recadoDaMudanca(eraMapa, null)).not.toContain('(era');
	});

	it('cancelado: quando seria e o motivo, sem pedir confirmação', () => {
		expect(recadoDaMudanca(CANCELADO, LINK)).toBe(
			[
				'Atenção, águias! O encontro *PG de sexta* foi cancelado.',
				'📅 Seria sexta-feira, 11/12, às 19h30.',
				'Motivo: chuva forte.'
			].join('\n')
		);
		// O motivo que já termina com pontuação não ganha outra.
		expect(recadoDaMudanca({ ...CANCELADO, motivo: 'Choveu demais! ' }, null)).toMatch(
			/\nMotivo: Choveu demais!$/
		);
		expect(recadoDaMudanca({ ...CANCELADO, motivo: null }, null)).not.toContain('Motivo');
	});

	it('reativado: os dados de agora', () => {
		expect(recadoDaMudanca(mudanca({ tipo: 'reativado' }), LINK).split('\n')).toEqual([
			'Atenção, águias! O encontro *PG de sexta* vai acontecer.',
			'📅 Data: Sexta-feira, 11/12',
			'⏰ Horário: 19h30',
			'📍 Local: Rua Exemplo, 100',
			`✅ Confirme sua presença: ${LINK}`
		]);
	});

	it.each([
		['cancelado', 1, 'O encontro seguinte também foi cancelado.'],
		['cancelado', 4, 'Os 4 encontros seguintes também foram cancelados.'],
		['reativado', 4, 'Os 4 encontros seguintes também voltam.'],
		['reativado', 1, 'O encontro seguinte também volta.'],
		['alterado', 1, 'O encontro seguinte também mudou.'],
		['alterado', 3, 'Os 3 encontros seguintes também mudaram.']
	] as const)('série, %s e mais %i', (tipo, seguintes, frase) => {
		const linhas = recadoDaMudanca({ ...OUTRO_DIA, tipo, seguintes }, null).split('\n');
		expect(linhas.at(-1)).toBe(frase);
	});
});

describe('aviso de mudança no app', () => {
	it('o título diz o que mudou e o texto diz como ficou', () => {
		expect(avisoDaMudanca(OUTRO_DIA)).toEqual({
			titulo: 'Mudou de data: PG de sexta',
			corpo:
				'Agora é sábado, 12/12, às 20h (era sexta-feira, 11/12, às 19h30). Confira sua resposta.'
		});
		expect(avisoDaMudanca(OUTRO_LUGAR)).toEqual({
			titulo: 'Mudou de lugar: PG de sexta',
			corpo:
				'Local: Rua Nova, 20 (era Rua Exemplo, 100). O encontro é sexta-feira, 11/12, às 19h30.'
		});
		expect(avisoDaMudanca(mudanca({ depois: { inicio: SABADO, ...NOVA } })).corpo).toBe(
			'Agora é sábado, 12/12, às 20h (era sexta-feira, 11/12, às 19h30). Local: Rua Nova, 20 (era Rua Exemplo, 100). Confira sua resposta.'
		);
	});

	it('o que mudou junto vai num título só, e o link do mapa não entra no aviso', () => {
		expect(avisoDaMudanca(mudanca({ depois: { inicio: SABADO, ...NOVA } })).titulo).toBe(
			'Mudou: PG de sexta'
		);
		const mapa = 'https://maps.app.goo.gl/exemplo';
		const soMapa = mudanca({ depois: { inicio: SEXTA, local: null, mapa } });
		expect(avisoDaMudanca(soMapa).corpo).toBe(
			'Local: no mapa (era Rua Exemplo, 100). O encontro é sexta-feira, 11/12, às 19h30.'
		);
		const semLocal = mudanca({ depois: { inicio: SEXTA, local: null, mapa: null } });
		expect(avisoDaMudanca(semLocal).corpo).toContain('Local: a definir (era Rua Exemplo, 100).');
	});

	it('série: diz quantos mudaram junto', () => {
		expect(avisoDaMudanca({ ...OUTRO_DIA, seguintes: 3 }).corpo).toMatch(
			/às 19h30\)\. Os 3 encontros seguintes também mudaram\. Confira sua resposta\.$/
		);
	});

	it('sem confirmação de presença, não fala em resposta', () => {
		expect(avisoDaMudanca({ ...OUTRO_DIA, recebeRespostas: false }).corpo).not.toContain(
			'resposta'
		);
	});

	it('cancelado e reativado', () => {
		expect(avisoDaMudanca({ ...CANCELADO, seguintes: 2 })).toEqual({
			titulo: 'Foi cancelado: PG de sexta',
			corpo:
				'Seria sexta-feira, 11/12, às 19h30. Motivo: chuva forte. Os 2 encontros seguintes também foram cancelados.'
		});
		expect(avisoDaMudanca(mudanca({ tipo: 'reativado' }))).toEqual({
			titulo: 'Vai acontecer: PG de sexta',
			corpo: 'O encontro é sexta-feira, 11/12, às 19h30. Local: Rua Exemplo, 100.'
		});
	});
});

describe('até onde o aviso do app chegou', () => {
	it.each([
		[null, 0, 'O app não avisou ninguém: as notificações estão desligadas.'],
		[0, 0, 'O app não avisou ninguém.'],
		[1, 0, 'O app avisou 1 pessoa.'],
		[12, 0, 'O app avisou 12 pessoas.'],
		[5, 3, 'O app avisou 5 pessoas; 3 ainda não têm acesso a ele.'],
		[1, 1, 'O app avisou 1 pessoa; 1 ainda não tem acesso a ele.'],
		[0, 1, 'O app não avisou ninguém; 1 ainda não tem acesso a ele.']
	])('avisados %j e %i sem acesso', (avisados, semAcesso, frase) => {
		expect(alcanceDoAviso({ avisados, semAcesso })).toBe(frase);
	});
});

describe('mudou de lugar?', () => {
	it.each([
		['só maiúsculas e espaços', RUA, { local: ' rua  exemplo, 100 ', mapa: null }, false],
		['só o link do mapa', RUA, { ...RUA, mapa: 'https://maps.app.goo.gl/x' }, false],
		['outro endereço', RUA, NOVA, true],
		[
			'escreveu o endereço do mesmo link',
			{ local: null, mapa: 'https://a' },
			{ local: 'Rua Nova, 20', mapa: 'https://a' },
			false
		],
		['tirou o local', RUA, { local: null, mapa: null }, true],
		['continua sem local', { local: null, mapa: null }, { local: '', mapa: '' }, false],
		[
			'sem endereço, outro link',
			{ local: null, mapa: 'https://a' },
			{ local: '', mapa: 'https://b' },
			true
		]
	])('%s', (_caso, antes, depois, esperado) => {
		expect(mudouLocal(antes, depois)).toBe(esperado);
	});
});

describe('mudou de hora?', () => {
	it('só o que aparece para as pessoas conta: os segundos, não', () => {
		expect(mudouInicio(SEXTA, SABADO)).toBe(true);
		expect(mudouInicio(SEXTA, '2026-12-11T22:31:00Z')).toBe(true);
		expect(mudouInicio('2026-12-11T22:30:41.120Z', new Date(SEXTA))).toBe(false);
	});
});
