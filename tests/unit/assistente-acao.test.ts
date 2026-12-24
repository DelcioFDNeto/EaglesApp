/** O cartão do Asa: o que falta preencher, o que o toque grava e o que fica escrito depois. */
import { describe, expect, it } from 'vitest';
import {
	faltaNaAcao,
	pedidosDaAcao,
	respostaEscrita,
	resultadoDaAcao
} from '../../src/lib/assistente/acao';
import type {
	AcaoProposta,
	PropostaDeEncontro,
	PropostaDeEscala,
	PropostaDePresenca,
	PropostaDeServir,
	PropostaDeTarefa
} from '../../src/lib/shared/acoes-ia';

const PG = { id: 'pg', titulo: 'PG da Semana', inicio: '2026-12-26T22:30:00.000Z' };
const CULTO = { id: 'culto', titulo: 'Culto', inicio: '2026-12-24T22:00:00.000Z' };
const VER_ENCONTRO = [{ rotulo: 'Ver encontro', href: '/eventos/pg' }];

/** O único pedido que o toque faz. */
function pedido(acao: AcaoProposta) {
	const pedidos = pedidosDaAcao(acao);
	expect(pedidos).toHaveLength(1);
	return pedidos[0]!;
}

describe('presença', () => {
	const presenca = (
		opcao: string | null,
		resto: Partial<PropostaDePresenca> = {}
	): PropostaDePresenca => ({
		tipo: 'presenca',
		encontros: [
			{ ...CULTO, opcoes: [], opcao: 'confirmado', obs: 'do culto', funcoes: [] },
			{
				...PG,
				opcoes: [
					{ key: 'confirmado', label: 'Confirmado' },
					{ key: 'nao_vou', label: 'Não vou' },
					{ key: 'atrasado', label: 'Chegarei atrasado' },
					{ key: 'convidado', label: 'Vou levar convidado' }
				],
				opcao,
				obs: ' chego às 20h ',
				funcoes: []
			}
		],
		encontroId: 'pg',
		convidados: 2,
		...resto
	});

	it('grava a resposta do encontro escolhido, com a observação que está no cartão', () => {
		expect(pedido(presenca('confirmado'))).toEqual({
			metodo: 'post',
			caminho: '/api/eventos/pg/inscricoes',
			corpo: { option: 'confirmado', guests: 0, notes: 'chego às 20h' }
		});
		// Só quem leva alguém diz quantos.
		expect(pedido(presenca('convidado')).corpo).toMatchObject({ guests: 2 });
	});

	it('sem observação, manda vazia: é o que apaga a antiga', () => {
		const acao = presenca('confirmado');
		acao.encontros[1]!.obs = '';
		expect(pedido(acao).corpo).toMatchObject({ notes: '' });
	});

	it('sem resposta escolhida, não grava', () => {
		expect(faltaNaAcao(presenca(null))).toEqual({
			campo: 'opcao',
			texto: 'Escolha a sua resposta.'
		});
		expect(faltaNaAcao(presenca('confirmado'))).toBeNull();
		// O campo de número apagado vale `null`, e só importa para quem leva alguém.
		const semQuantos = { convidados: null as unknown as number };
		expect(faltaNaAcao(presenca('convidado', semQuantos))).toEqual({
			campo: 'convidados',
			texto: 'Diga quantos convidados você leva.'
		});
		expect(faltaNaAcao(presenca('confirmado', semQuantos))).toBeNull();
	});

	it('depois: a resposta como ficou, e se é um "vou"', () => {
		expect(resultadoDaAcao(presenca('confirmado'), {})).toMatchObject({
			texto: 'Resposta enviada. PG da Semana: você vai.',
			atalhos: VER_ENCONTRO,
			confirmou: true
		});
		expect(resultadoDaAcao(presenca('nao_vou'), {})).toMatchObject({
			texto: 'Resposta enviada. PG da Semana: você não vai.',
			confirmou: false
		});
		expect(resultadoDaAcao(presenca('atrasado'), {}).texto).toBe(
			'Resposta enviada. PG da Semana: Chegarei atrasado.'
		);
		expect(resultadoDaAcao(presenca('convidado'), {}).texto).toBe(
			'Resposta enviada. PG da Semana: Vou levar convidado (2).'
		);
	});

	it('quem vai e está na escala ainda diz se pode', () => {
		const funcao = {
			escalaId: 'e1',
			funcao: 'Louvor',
			status: 'confirmada',
			resposta: null,
			motivo: null,
			situacao: 'sem_resposta' as const,
			podeResponder: true
		};
		const minhasFuncoes = [
			funcao,
			{ ...funcao, escalaId: 'e2', situacao: 'pode' as const, resposta: 'posso' as const },
			{ ...funcao, escalaId: 'e3', podeResponder: false }
		];
		const depois = (opcao: string) => resultadoDaAcao(presenca(opcao), { minhasFuncoes }).funcoes;
		expect(depois('confirmado')).toEqual([funcao]);
		expect(depois('nao_vou')).toEqual([]);
	});
});

describe('escala: posso ou não posso', () => {
	const servir = (resto: Partial<PropostaDeServir> = {}): PropostaDeServir => ({
		tipo: 'servir',
		encontros: [
			{
				...PG,
				funcoes: [
					{ id: 'e1', nome: 'Dinâmica' },
					{ id: 'e2', nome: 'Recepção' },
					{ id: 'e3', nome: 'Lanche' }
				]
			}
		],
		encontroId: 'pg',
		funcoes: ['e1', 'e2'],
		posso: false,
		motivo: ' vou viajar ',
		...resto
	});

	it('uma resposta por função marcada', () => {
		expect(pedidosDaAcao(servir())).toEqual([
			{
				metodo: 'post',
				caminho: '/api/escalas/e1/resposta',
				corpo: { resposta: 'nao_posso', motivo: 'vou viajar' }
			},
			{
				metodo: 'post',
				caminho: '/api/escalas/e2/resposta',
				corpo: { resposta: 'nao_posso', motivo: 'vou viajar' }
			}
		]);
		expect(pedido(servir({ funcoes: ['e3'], posso: true })).corpo).toEqual({ resposta: 'posso' });
	});

	it('sem função marcada, não grava', () => {
		expect(faltaNaAcao(servir({ funcoes: [] }))).toEqual({
			campo: 'funcoes',
			texto: 'Marque a função.'
		});
		// As marcadas de outro encontro não contam.
		expect(faltaNaAcao(servir({ funcoes: ['outra'] }))).not.toBeNull();
		expect(pedidosDaAcao(servir({ funcoes: ['outra', 'e1'] }))).toHaveLength(1);
	});

	it('depois', () => {
		expect(resultadoDaAcao(servir(), {})).toEqual({
			texto:
				'Resposta enviada. PG da Semana: você não pode fazer Dinâmica e Recepção. A liderança procura outra pessoa.',
			atalhos: VER_ENCONTRO
		});
		expect(resultadoDaAcao(servir({ funcoes: ['e1'], posso: true }), {}).texto).toBe(
			'Resposta enviada. PG da Semana: você pode fazer Dinâmica.'
		);
	});
});

describe('tarefa feita', () => {
	const concluir = (tarefaId: string | null): AcaoProposta => ({
		tipo: 'concluir',
		tarefas: [{ id: 't1', titulo: 'Comprar o gelo', prazo: null, quem: null }],
		tarefaId
	});

	it('conclui a escolhida', () => {
		expect(faltaNaAcao(concluir(null))).toEqual({ campo: 'tarefaId', texto: 'Escolha a tarefa.' });
		expect(pedido(concluir('t1'))).toEqual({
			metodo: 'patch',
			caminho: '/api/tarefas/t1',
			corpo: { status: 'concluida' }
		});
		expect(resultadoDaAcao(concluir('t1'), {})).toEqual({
			texto: 'Tarefa concluída: Comprar o gelo.',
			atalhos: [{ rotulo: 'Ver tarefas', href: '/tarefas' }]
		});
	});
});

describe('tarefa nova', () => {
	const tarefa = (resto: Partial<PropostaDeTarefa> = {}): PropostaDeTarefa => ({
		tipo: 'tarefa',
		titulo: ' Comprar pão ',
		prazo: '2026-12-26',
		responsavelId: 'p1',
		homonimos: [],
		encontros: [PG],
		eventoId: 'pg',
		grupos: [],
		semGrupo: true,
		grupoId: null,
		...resto
	});

	it('cria com o que está no cartão', () => {
		expect(pedido(tarefa())).toEqual({
			metodo: 'post',
			caminho: '/api/tarefas',
			corpo: {
				titulo: 'Comprar pão',
				prazo: '2026-12-26',
				responsavelId: 'p1',
				eventoId: 'pg',
				grupoId: null
			}
		});
		expect(faltaNaAcao(tarefa({ titulo: ' pã ' }))).toEqual({
			campo: 'titulo',
			texto: 'Escreva o que precisa ser feito.'
		});
		expect(resultadoDaAcao(tarefa(), {}).texto).toBe('Tarefa criada: Comprar pão.');
		expect(resultadoDaAcao(tarefa({ titulo: 'Ligar para o bufê!' }), {}).texto).toBe(
			'Tarefa criada: Ligar para o bufê!'
		);
	});
});

describe('alguém na escala', () => {
	const escalar = (resto: Partial<PropostaDeEscala> = {}): PropostaDeEscala => ({
		tipo: 'escalar',
		encontros: [{ ...PG, funcoes: [{ id: 'f1', nome: 'Dinâmica' }] }],
		encontroId: 'pg',
		funcaoId: 'f1',
		pessoaId: 'p1',
		homonimos: [],
		nome: '',
		...resto
	});

	it('pessoa do app ou só o nome', () => {
		expect(pedido(escalar())).toEqual({
			metodo: 'post',
			caminho: '/api/escalas',
			corpo: { eventoId: 'pg', responsabilidadeId: 'f1', personId: 'p1' }
		});
		expect(pedido(escalar({ pessoaId: null, nome: '  Tia   Lu ' })).corpo).toEqual({
			eventoId: 'pg',
			responsabilidadeId: 'f1',
			nomeLivre: 'Tia Lu'
		});
	});

	it('função de outro encontro não vale', () => {
		expect(faltaNaAcao(escalar({ funcaoId: 'outra' }))).toEqual({
			campo: 'funcaoId',
			texto: 'Escolha a função.'
		});
		expect(faltaNaAcao(escalar({ pessoaId: null }))).toEqual({
			campo: 'pessoaId',
			texto: 'Escolha a pessoa.'
		});
	});

	it('depois, sem o nome de ninguém na conversa', () => {
		expect(resultadoDaAcao(escalar({ pessoaId: null, nome: 'Tia Lu' }), {})).toEqual({
			texto: 'Escala atualizada: Dinâmica em PG da Semana.',
			atalhos: [{ rotulo: 'Ver escala', href: '/responsabilidades?eventoId=pg' }]
		});
	});
});

describe('encontro novo', () => {
	const encontro = (resto: Partial<PropostaDeEncontro> = {}): PropostaDeEncontro => ({
		tipo: 'encontro',
		titulo: ' PG de sexta ',
		tipos: [{ id: 'tipo-pg', nome: 'PG' }],
		tipoId: 'tipo-pg',
		dia: '2026-12-25',
		hora: '19:30',
		fim: null,
		local: '',
		grupos: [{ id: 'norte', nome: 'PG Norte' }],
		semGrupo: true,
		grupoId: null,
		...resto
	});
	const instante = (local: string) => new Date(local).toISOString();

	it('o que ficou vazio não vai', () => {
		expect(pedido(encontro())).toEqual({
			metodo: 'post',
			caminho: '/api/eventos',
			corpo: {
				title: 'PG de sexta',
				eventTypeId: 'tipo-pg',
				startsAt: instante('2026-12-25T19:30')
			}
		});
	});

	it('com término, lugar e subgrupo; o que passa da meia-noite termina no dia seguinte', () => {
		const corpo = pedido(encontro({ fim: '21:00', local: ' Sede ', grupoId: 'norte' })).corpo;
		expect(corpo).toMatchObject({
			endsAt: instante('2026-12-25T21:00'),
			location: 'Sede',
			groupId: 'norte'
		});
		expect(
			pedido(encontro({ dia: '2026-12-31', hora: '22:00', fim: '01:00' })).corpo
		).toMatchObject({
			startsAt: instante('2026-12-31T22:00'),
			endsAt: instante('2027-01-01T01:00')
		});
	});

	it('diz o primeiro que falta, na ordem do cartão', () => {
		const falta = (resto: Partial<PropostaDeEncontro>) => faltaNaAcao(encontro(resto));
		expect(falta({ titulo: ' ', tipoId: null, dia: null, hora: null })).toEqual({
			campo: 'titulo',
			texto: 'Dê um nome ao encontro.'
		});
		expect(falta({ tipoId: null, dia: null })).toEqual({
			campo: 'tipoId',
			texto: 'Escolha o tipo.'
		});
		expect(falta({ dia: null, hora: null })).toEqual({ campo: 'dia', texto: 'Escolha o dia.' });
		expect(falta({ hora: null })).toEqual({ campo: 'hora', texto: 'Diga a que horas começa.' });
		expect(falta({})).toBeNull();
	});

	it('depois, leva ao encontro criado', () => {
		const inicio = instante('2026-12-25T19:30');
		expect(
			resultadoDaAcao(encontro(), {
				evento: { id: 'novo', title: 'PG de sexta', startsAt: inicio }
			})
		).toMatchObject({
			texto: 'Encontro marcado: PG de sexta, sexta-feira, 25/12, às 19:30.',
			atalhos: [{ rotulo: 'Ver encontro', href: '/eventos/novo' }]
		});
	});
});

describe('quem responde escrevendo', () => {
	it.each(['sim', 'Sim!', 'pode', 'pode sim', 'isso mesmo', 'ok', 'confirma', 'pode gravar', '👍'])(
		'"%s" é um sim',
		(texto) => expect(respostaEscrita(texto)).toBe('sim')
	);
	it.each(['não', 'Não.', 'agora não', 'deixa pra lá', 'cancela', 'não precisa', 'esquece'])(
		'"%s" é um não',
		(texto) => expect(respostaEscrita(texto)).toBe('nao')
	);
	it.each(['já foi?', 'foi?', 'deu certo?', 'gravou', 'já confirmou?', 'tá feito?', 'Confirmado?'])(
		'"%s" pergunta se já gravou',
		(texto) => expect(respostaEscrita(texto)).toBe('ja')
	);
	it.each([
		'não vou',
		'sim, mas muda o dia',
		'confirma que eu vou no culto',
		'cancela o PG de sábado',
		'não, para domingo',
		'Quem vai?',
		'já foi no retiro?',
		'quem confirmou?',
		'pode mudar a hora?'
	])('"%s" segue para o Asa', (texto) => expect(respostaEscrita(texto)).toBeNull());
});
