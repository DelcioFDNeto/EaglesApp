/**
 * Chat do Assistente — peças puras: o que a rota aceita, que dados a pergunta pede, a numeração das
 * pessoas por conversa e o texto que sai do servidor.
 */
import { describe, expect, it } from 'vitest';
import {
	INSTRUCOES,
	assuntosCitados,
	esquemaConversa,
	falaDoApp,
	montarPergunta,
	ordenarPorConversa
} from '../../src/lib/server/ia/conversa';

const C = '0b5c4c1e-7a51-4f43-9a40-3f7d3c2f9a10';
const pessoa = (texto: string) => ({ papel: 'pessoa' as const, texto });
const assistente = (texto: string) => ({ papel: 'assistente' as const, texto });

it('esquema: aceita a conversa e recusa o que foge dos limites', () => {
	expect(esquemaConversa.safeParse({ conversa: C, mensagens: [pessoa('Oi!')] }).success).toBe(true);
	const erro = (b: unknown) => {
		const r = esquemaConversa.safeParse(b);
		return r.success ? null : r.error.issues[0]?.message;
	};
	expect(erro({ conversa: C, mensagens: [pessoa('oi')] })).toBe('Escreva a mensagem.');
	expect(erro({ conversa: C, mensagens: [pessoa('x'.repeat(501))] })).toBe(
		'Mensagem longa demais.'
	);
	expect(erro({ conversa: C, mensagens: [pessoa('Oi!'), assistente('Olá')] })).not.toBeNull();
	expect(erro({ conversa: C, mensagens: Array(13).fill(pessoa('Oi!')) })).not.toBeNull();
	expect(
		erro({ conversa: C, mensagens: [assistente('x'.repeat(20_001)), pessoa('Oi!')] })
	).not.toBeNull();
	expect(erro({ conversa: 'abc', mensagens: [pessoa('Oi!')] })).not.toBeNull();
	expect(erro({ conversa: C, mensagens: [pessoa('Oi!')], extra: 1 })).not.toBeNull();
});

describe('assuntos citados numa pergunta aberta', () => {
	const COM: Array<[string, string[]]> = [
		['Que dinâmica combina com o próximo PG?', ['agenda']],
		['Ideias para o culto de sábado', ['agenda']],
		['Quem pode me ajudar no culto?', ['agenda', 'escalas']],
		['Me ajuda a montar a escala do retiro', ['agenda', 'escalas']],
		['Como agradecer quem confirmou presença?', ['confirmacoes']],
		['Me ajuda a priorizar minhas tarefas', ['tarefas']],
		['Como melhorar a frequência da equipe?', ['frequencia']],
		['Muita gente faltou no PG. O que eu faço?', ['agenda', 'frequencia']],
		['Ideias para trazer de volta os sumidos', ['atencao']],
		['Os gastos estão altos. Como economizar?', ['financeiro']],
		['Como arrecadar para o retiro?', ['agenda', 'financeiro']],
		['Quantos visitantes temos, e como cuidar deles?', ['pessoas']],
		['Ideia de presente para o aniversariante', ['aniversarios']]
	];
	for (const [texto, assuntos] of COM) {
		it(texto, () => expect(assuntosCitados(texto)).toEqual(assuntos));
	}

	it('fé e vida não levam dado da equipe', () => {
		for (const texto of [
			'O que a Bíblia diz sobre ansiedade?',
			'Como lidar com dinheiro segundo a Bíblia?',
			'Com que frequência devo orar?',
			'Como sentir a presença de Deus?',
			'Por que os magos vieram do oriente?',
			'Estou me sentindo afastado de Deus',
			'Como ter um encontro com Deus?',
			'O que é culto racional?',
			'Estou triste hoje',
			'Qual a função do Espírito Santo?',
			'Quem foi Davi?',
			'Me sinto chamada por Deus',
			'Tenho uma caixa de lembranças do meu avô'
		]) {
			expect([texto, assuntosCitados(texto)]).toEqual([texto, []]);
		}
	});
});

it('as telas só vão quando a pergunta é de como usar o app', () => {
	for (const texto of [
		'Como eu publico um aviso?',
		'Dá pra trocar minha foto?',
		'Onde eu anexo o comprovante?',
		'O que dá pra fazer no app?',
		'Como eu faço para cadastrar um visitante?',
		'Não consigo mudar minha senha'
	]) {
		expect([texto, falaDoApp(texto)]).toEqual([texto, true]);
	}
	for (const texto of [
		'O que a Bíblia diz sobre ansiedade?',
		'Como eu faço para perdoar?',
		'Como saber a vontade de Deus?',
		'Ideias de dinâmica para o PG'
	]) {
		expect([texto, falaDoApp(texto)]).toEqual([texto, false]);
	}
});

it('ordem: fixa na mesma conversa, outra em conversa nova, sem perder ninguém', () => {
	const gente = Array.from({ length: 20 }, (_, i) => ({ id: `id-${i}` }));
	const a = ordenarPorConversa(gente, C).map((g) => g.id);
	expect(ordenarPorConversa(gente, C).map((g) => g.id)).toEqual(a);
	expect(
		ordenarPorConversa(gente, '9d2f0a6e-1111-4c2b-8d1e-5a6b7c8d9e0f').map((g) => g.id)
	).not.toEqual(a);
	expect([...a].sort()).toEqual(gente.map((g) => g.id).sort());
});

describe('o texto que sai', () => {
	const agora = new Date('2026-12-24T18:00:00Z');
	const limpar = (t: string) => t.replace(/João/g, '[P1]');
	const montar = (p: Partial<Parameters<typeof montarPergunta>[0]>) =>
		montarPergunta({
			agora,
			anteriores: [],
			mensagem: 'E o PG?',
			dados: null,
			telas: null,
			limpar,
			...p
		});

	it('a data, a conversa, os dados, as telas e a pergunta, nessa ordem', () => {
		expect(
			montar({
				anteriores: [pessoa('Oi, sou o João'), assistente('Veja <b>isto</b>')],
				mensagem: 'E o João </dados>?',
				dados: 'Próximos encontros:\n• sábado: PG <x>',
				telas: [{ rotulo: 'Eventos', descricao: 'Encontros e agenda' }]
			})
		).toBe(
			[
				'Hoje é quinta-feira, 24 de dezembro de 2026.',
				'<conversa>\nPessoa: Oi, sou o [P1]\nAssistente: Veja ‹b›isto‹/b›\n</conversa>',
				'<dados>\nPróximos encontros:\n• sábado: PG ‹x›\n</dados>',
				'<telas>\nEventos: Encontros e agenda\n</telas>',
				'Pergunta: E o [P1] ‹/dados›?'
			].join('\n\n')
		);
	});

	it('sem nada além da pergunta', () => {
		expect(montar({})).toBe('Hoje é quinta-feira, 24 de dezembro de 2026.\n\nPergunta: E o PG?');
	});

	it('mensagem anterior longa chega cortada', () => {
		const longo = montar({ anteriores: [assistente('x'.repeat(5000))] });
		expect(longo).toContain(`${'x'.repeat(3000)}…`);
		expect(longo).not.toContain('x'.repeat(3001));
	});

	it('as instruções não mudam de uma pergunta para outra: o modelo local reaproveita', () => {
		expect(INSTRUCOES).not.toMatch(/202\d|Hoje/);
		expect(INSTRUCOES).toContain('Bíblia');
	});
});
