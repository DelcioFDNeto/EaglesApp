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
	expect(esquemaConversa.safeParse({ conversa: C, mensagens: [pessoa('Oi')] }).success).toBe(true);
	const erro = (b: unknown) => {
		const r = esquemaConversa.safeParse(b);
		return r.success ? null : r.error.issues[0]?.message;
	};
	expect(erro({ conversa: C, mensagens: [pessoa('o')] })).toBe('Escreva a mensagem.');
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
		['Ideia de presente para o aniversariante', ['aniversarios']],
		['Ideias para o próximo feriado', ['feriados']],
		['O que é ponto facultativo?', ['feriados']]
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
				'O bloco <conversa> traz o que já foi dito. Responda à pergunta do fim.',
				'O bloco <dados> traz o que o app sabe da equipe. "Você", nos dados, é quem está perguntando.',
				'O bloco <telas> traz as telas do app que a pessoa pode abrir. Indique a tela pelo nome e não invente botão nem caminho.',
				'Nomes e contatos estão em código: [P1]. Escreva o código igual, com os colchetes, e nenhum outro.',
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

	it('as instruções não trazem código nem passagem de exemplo: o modelo pequeno copia', () => {
		expect(INSTRUCOES).not.toMatch(/\[[PC]\d/);
		expect(INSTRUCOES).not.toMatch(/\d+:\d+/);
	});

	it('as instruções não citam os blocos: sem eles, o modelo pequeno escreve um na resposta', () => {
		expect(INSTRUCOES).not.toMatch(/[<>]/);
		expect(montar({})).not.toMatch(/[<>]/);
	});

	it('as instruções não falam do app: sem a lista de telas, o modelo inventa uma', () => {
		expect(INSTRUCOES).not.toMatch(/\b(?:apps?|aplicativo|telas?|bot[aã]o)\b/i);
	});

	it('o modelo sabe que não faz nada: sem isso, responde "Registrado" ao que ninguém registrou', () => {
		expect(INSTRUCOES).toContain('não anota, não cria, não marca e não envia nada de verdade');
	});

	describe('fato daqui que o app não guarda: o modelo é avisado, em vez de inventar', () => {
		const AVISO = 'O app não tem dados sobre isso.';

		it.each([
			'Qual foi o tema da pregação de domingo passado?',
			'Qual passagem estudamos no último PG?',
			'Quem é o pastor da nossa igreja?',
			'O que combinamos ontem?'
		])('%s', (mensagem) => {
			const texto = montar({ mensagem });
			expect(texto).toContain(`\n\n${AVISO}`);
			expect(texto.endsWith(`Pergunta: ${mensagem}`)).toBe(true);
		});

		it.each([
			'Quem construiu o templo em Jerusalém?',
			'Onde está a história de Davi e Golias?',
			'O que a Bíblia diz sobre ansiedade?',
			'Ideias para o nosso louvor',
			'Como melhorar a nossa comunhão?'
		])('não avisa em: %s', (mensagem) => {
			expect(montar({ mensagem })).not.toContain(AVISO);
		});

		it('com dados da equipe, não precisa', () => {
			const mensagem = 'Quem falta na nossa escala?';
			expect(montar({ mensagem, dados: 'Escala: [P1]' })).not.toContain(AVISO);
		});
	});

	describe('o rei que tem o nome do assistente: vai junto onde está a história dele', () => {
		const PASSAGENS = '1 Reis 15 e 2 Crônicas 14 a 16';

		it.each([
			'Quem foi o rei Asa?',
			'quem foi asa',
			'Asa foi um bom rei?',
			'O que Asa fez de errado?',
			'Me conta a história de Asa',
			'Como foi o reinado do Asa?',
			'Asa, me fala sobre Asa'
		])('%s', (mensagem) => expect(montar({ mensagem })).toContain(PASSAGENS));

		it.each([
			'Asa, quem foi o rei Davi?',
			'Asa, foi bom o culto. O que faço agora?',
			'Oi Asa, me ajuda com uma dinâmica?',
			'Como reformar a casa? A casa foi pintada.',
			'O que quer dizer subir com asas como águias?'
		])('não vai em: %s', (mensagem) => expect(montar({ mensagem })).not.toContain(PASSAGENS));
	});

	it('os códigos citados são os que foram, uma vez cada, na ordem do texto', () => {
		const texto = montar({ dados: 'Louvor: [P7]\nRecepção: [P2] e [P7]', mensagem: 'Chamo [C1]?' });
		expect(texto).toContain('\n\nNomes e contatos estão em código: [P7], [P2], [C1]. ');
	});
});
