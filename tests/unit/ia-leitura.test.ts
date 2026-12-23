/**
 * Assistente — entender a pergunta sem modelo de linguagem. O app só responde direto do banco
 * quando entende cada palavra; o que sobra diz que a pergunta é aberta.
 */
import { describe, expect, it } from 'vitest';
import { continuar, ler, type Leitura } from '../../src/lib/server/ia/leitura';

/** Quarta-feira, 23/12/2026, 12h em Brasília. */
const AGORA = new Date('2026-12-23T15:00:00.000Z');
const lendo = (texto: string, agora = AGORA) => ler(texto, agora);

/** O período como `AAAA-MM-DD..AAAA-MM-DD` (o fim não entra), no relógio de Brasília. */
function dias(l: Leitura): string | null {
	const dia = (d: Date) => new Date(d.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
	return l.periodo ? `${dia(l.periodo.de)}..${dia(l.periodo.ate)}` : null;
}

describe('o assunto da pergunta', () => {
	const casos: Array<[pergunta: string, assuntos: string[]]> = [
		['Quais são os próximos eventos?', ['agenda']],
		['Quando é o próximo PG?', ['agenda']],
		['Que horas começa o culto de domingo?', ['agenda']],
		['Onde vai ser o próximo encontro?', ['agenda']],
		['O que tem essa semana?', ['agenda']],
		['Tem alguma coisa marcada para amanhã?', ['agenda']],
		['Vai ter PG sexta?', ['agenda']],
		['Quando foi o último PG?', ['agenda']],
		['Estou escalado?', ['escalas']],
		['Quando eu sirvo?', ['escalas']],
		['Minhas escalas', ['escalas']],
		['Quem está na escala de sábado?', ['escalas']],
		['Quem vai servir no próximo culto?', ['escalas']],
		['Falta alguém na escala?', ['escalas']],
		['Quais são as minhas tarefas?', ['tarefas']],
		['Tenho alguma tarefa pendente?', ['tarefas']],
		['O que eu tenho que fazer essa semana?', ['tarefas']],
		['Tem tarefa atrasada?', ['tarefas']],
		['Qual é a minha frequência?', ['frequencia']],
		['Quantas vezes eu vim esse mês?', ['frequencia']],
		['Quantas pessoas vieram no último PG?', ['frequencia']],
		['Quem está sumido?', ['atencao']],
		['Quem precisa de atenção?', ['atencao']],
		['Qual o saldo do caixa?', ['financeiro']],
		['Quanto temos em caixa?', ['financeiro']],
		['Quanto gastamos esse mês?', ['financeiro']],
		['Quanto arrecadamos em novembro?', ['financeiro']],
		['Quantos membros temos?', ['pessoas']],
		['Quem faz aniversário este mês?', ['aniversarios']],
		['Aniversariantes de janeiro', ['aniversarios']],
		['Quem confirmou presença no próximo PG?', ['confirmacoes']],
		['Quantos confirmaram para sábado?', ['confirmacoes']],
		['Quem vai no próximo PG?', ['confirmacoes']],
		['Quem ainda não respondeu?', ['confirmacoes']],
		['Como está minha semana?', ['semana']],
		['O que eu tenho hoje?', ['semana']],
		['Quais as minhas tarefas e o saldo do caixa?', ['tarefas', 'financeiro']],
		['Onde vejo a escala?', ['telas', 'escalas']],
		['Como faço para ver minhas tarefas?', ['telas', 'tarefas']],
		['Que dia é hoje?', ['relogio']],
		['Que horas são?', ['relogio']],
		['Quantos dias faltam para o retiro?', ['agenda']],
		['Quem é o responsável pelo próximo PG?', ['agenda']],
		['A igreja tem culto domingo?', ['agenda']],
		['Quantas pessoas vão no retiro?', ['confirmacoes']],
		['Eu já confirmei presença no próximo PG?', ['confirmacoes']],
		['Tem alguém sem responder para o próximo encontro?', ['confirmacoes']],
		['Quais tarefas vencem essa semana?', ['tarefas']],
		['Quem veio no PG passado?', ['frequencia']],
		['Quem eu preciso acompanhar?', ['atencao']],
		['Quem eu devia procurar essa semana?', ['atencao']],
		['Estou em dia com a contribuição?', ['financeiro']],
		['Tem despesa para aprovar?', ['financeiro']],
		['Quantos somos?', ['pessoas']],
		['Quero ver a escala de sábado', ['escalas']],
		['Queria a escala de sábado', ['escalas']]
	];
	it.each(casos)('%s', (pergunta, assuntos) => {
		const l = lendo(pergunta);
		expect(l.assuntos).toEqual(assuntos);
		expect(l.sobra).toEqual([]);
	});
});

describe('pergunta aberta: sobra o que o app não entende', () => {
	const casos: Array<[pergunta: string, sobra: string[]]> = [
		['O que a Bíblia diz sobre ansiedade?', ['biblia', 'sobre', 'ansiedade']],
		['Escreva um aviso do próximo PG', ['escreva', 'aviso']],
		['Me dê uma ideia de quebra-gelo para o PG de sexta', ['ideia', 'quebra', 'gelo']],
		['O que a Bíblia diz sobre dinheiro?', ['biblia', 'sobre']],
		['Como cuidar de quem está afastado?', ['como', 'cuidar']],
		['Por que a frequência caiu?', ['porque', 'caiu']],
		['Quem foi Davi?', ['davi']],
		['Quantos visitantes vieram no último PG?', ['visitante']],
		['Qual o próximo passo para ser membro?', ['passo']],
		['Quanto entrou de oferta em dezembro?', ['oferta']],
		['O que é o PG?', ['definicao']],
		['O que significa culto?', ['definicao']],
		['Quem precisa saber da escala?', ['precisa']],
		// Desabafo ou pedido de cuidado nunca vira lista de gente.
		['Preciso de atenção', ['preciso', 'atencao']],
		['Estou afastado', ['afastado']],
		['Ando sumida', ['sumida', 'ando']],
		['Quero servir', ['quero']],
		['Não posso servir sexta', ['nao', 'posso']],
		['Quando o Bruno serve?', ['bruno']],
		['O que o Bruno tem que fazer?', ['bruno']]
	];
	it.each(casos)('%s', (pergunta, sobra) => {
		expect(lendo(pergunta).sobra).toEqual(sobra);
	});

	it('uma pergunta não deixa rastro na seguinte', () => {
		expect(lendo('Como mudo minha senha?').telas).toEqual(['/conta/senha']);
		expect(lendo('Quando é o próximo PG?').telas).toEqual([]);
	});

	it('saudação não é pergunta de dados nem deixa sobra', () => {
		for (const t of ['Bom dia!', 'Oi, tudo bem?', 'Obrigado!']) {
			expect(lendo(t).assuntos).toEqual([]);
			expect(lendo(t).periodo).toBeNull();
		}
	});
});

describe('os períodos, no relógio de Brasília', () => {
	const casos: Array<[pergunta: string, periodo: string | null, rotulo?: string]> = [
		['O que tem hoje?', '2026-12-23..2026-12-24', 'hoje'],
		['O que tem hoje à noite?', '2026-12-23..2026-12-24', 'hoje'],
		['O que tem amanhã?', '2026-12-24..2026-12-25', 'amanhã'],
		['O que tem depois de amanhã?', '2026-12-25..2026-12-26', 'depois de amanhã'],
		['O que tem esta semana?', '2026-12-21..2026-12-28', 'esta semana'],
		['O que tem na semana que vem?', '2026-12-28..2027-01-04', 'na semana que vem'],
		['O que tem na próxima semana?', '2026-12-28..2027-01-04', 'na semana que vem'],
		['O que tem no fim de semana?', '2026-12-26..2026-12-28', 'no fim de semana'],
		['O que tem neste mês?', '2026-12-01..2027-01-01', 'neste mês'],
		['O que tem no mês que vem?', '2027-01-01..2027-02-01', 'no mês que vem'],
		['Agenda de janeiro', '2027-01-01..2027-02-01', 'em janeiro'],
		['Agenda de março', '2027-03-01..2027-04-01', 'em março'],
		['Agenda de dezembro', '2026-12-01..2027-01-01', 'em dezembro'],
		['Vai ter PG sexta?', '2026-12-25..2026-12-26', 'na sexta, 25/12'],
		['Vai ter PG sexta-feira, dia 25?', '2026-12-25..2026-12-26', 'na sexta, 25/12'],
		['Vai ter PG no próximo sábado?', '2026-12-26..2026-12-27', 'no sábado, 26/12'],
		['O que tem na quarta?', '2026-12-23..2026-12-24', 'na quarta, 23/12'],
		['O que tem na quarta que vem?', '2026-12-30..2026-12-31', 'na quarta, 30/12'],
		['O que tem no dia 30?', '2026-12-30..2026-12-31', 'na quarta, 30/12'],
		['O que tem no dia 5?', '2027-01-05..2027-01-06', 'na terça, 05/01'],
		['O que tem em 25/12?', '2026-12-25..2026-12-26', 'na sexta, 25/12'],
		['O que tem dia 25 de dezembro?', '2026-12-25..2026-12-26', 'na sexta, 25/12'],
		['Eventos dos próximos 15 dias', '2026-12-23..2027-01-07', 'nos próximos 15 dias'],
		['Eventos das próximas duas semanas', '2026-12-23..2027-01-06', 'nas próximas 2 semanas'],
		['Quando é o próximo PG?', null]
	];
	it.each(casos)('%s', (pergunta, periodo, rotulo) => {
		const l = lendo(pergunta);
		expect(dias(l)).toBe(periodo);
		if (rotulo) expect(l.periodo!.rotulo).toBe(rotulo);
	});

	it('dinheiro e presença olham para trás', () => {
		expect(dias(lendo('Quanto gastamos em janeiro?'))).toBe('2026-01-01..2026-02-01');
		expect(dias(lendo('Quanto gastamos no mês passado?'))).toBe('2026-11-01..2026-12-01');
		expect(dias(lendo('Quanto arrecadamos no dia 5?'))).toBe('2026-12-05..2026-12-06');
		expect(dias(lendo('Quantos vieram na sexta?'))).toBe('2026-12-18..2026-12-19');
		expect(dias(lendo('Quanto gastamos nos últimos 30 dias?'))).toBe('2026-11-24..2026-12-24');
		expect(dias(lendo('Quanto gastamos esse ano?'))).toBe('2026-01-01..2027-01-01');
	});

	it('no domingo, "esta semana" vai até sábado', () => {
		const domingo = new Date('2026-12-27T15:00:00.000Z');
		expect(dias(lendo('O que tem esta semana?', domingo))).toBe('2026-12-21..2027-01-03');
		expect(dias(lendo('O que tem na semana que vem?', domingo))).toBe('2026-12-28..2027-01-04');
	});

	it('meia-noite é a de Brasília, não a do servidor', () => {
		// 23h30 de quarta em Brasília já é quinta em UTC.
		const noite = new Date('2026-12-24T02:30:00.000Z');
		expect(dias(lendo('O que tem amanhã?', noite))).toBe('2026-12-24..2026-12-25');
	});

	it('dois períodos diferentes na mesma pergunta: não arrisca', () => {
		expect(lendo('O que tem sexta e no mês que vem?').sobra).toEqual(['periodo']);
	});

	it('Marco é nome, março é mês', () => {
		expect(lendo('Quando o Marco serve?').periodo).toBeNull();
		expect(lendo('Quando o Marco serve?').sobra).toEqual(['marco']);
	});
});

describe('os detalhes da pergunta', () => {
	it('de quem: a própria pessoa ou a equipe', () => {
		expect(lendo('Estou escalado?').minhas).toBe(true);
		expect(lendo('Quais são as minhas tarefas?').minhas).toBe(true);
		expect(lendo('Quais tarefas estão abertas?').minhas).toBe(false);
		expect(lendo('Quem está na escala de sábado?').minhas).toBe(false);
	});
	it('um encontro ou a lista', () => {
		expect(lendo('Quando é o próximo PG?')).toMatchObject({ um: true, tipos: ['pg'] });
		expect(lendo('Onde é o PG de sexta?')).toMatchObject({ um: true, tipos: ['pg'] });
		expect(lendo('Quais os próximos eventos?')).toMatchObject({ um: false, tipos: [] });
		expect(lendo('Quando foi o último culto?')).toMatchObject({ ultimo: true, tipos: ['culto'] });
	});
	it('atrasadas, quantidade, quem e o que falta', () => {
		expect(lendo('Tenho tarefa atrasada?').atrasadas).toBe(true);
		expect(lendo('Quantos confirmaram?').quantos).toBe(true);
		expect(lendo('Quem confirmou?').quem).toBe(true);
		expect(lendo('Quem não respondeu a escala?')).toMatchObject({
			assuntos: ['escalas'],
			semResposta: true
		});
		expect(lendo('Quem ainda não respondeu?').semResposta).toBe(true);
		expect(lendo('Falta alguém na escala?')).toMatchObject({
			assuntos: ['escalas'],
			faltaGente: true
		});
		expect(lendo('Quem não vai no próximo PG?')).toMatchObject({
			assuntos: ['confirmacoes'],
			naoVai: true
		});
		expect(lendo('Quem faltou no último PG?')).toMatchObject({ faltas: true, ultimo: true });
		expect(lendo('Quem veio no último PG?').faltas).toBe(false);
	});
	it('contagem regressiva, responsável, aprovação e o que já passou', () => {
		expect(lendo('Quantos dias faltam para o retiro?')).toMatchObject({
			um: true,
			tipos: ['retiro']
		});
		expect(lendo('Quem é o responsável pelo próximo PG?').responsavel).toBe(true);
		expect(lendo('Tem despesa para aprovar?').aprovar).toBe(true);
		expect(lendo('Quando foi o retiro?')).toMatchObject({ passado: true, um: true });
	});
	it('telas citadas', () => {
		expect(lendo('Onde troco minha foto?')).toMatchObject({
			assuntos: ['telas'],
			telas: ['/perfil']
		});
		expect(lendo('Onde fica a escala?').assuntos).toEqual(['telas', 'escalas']);
		expect(lendo('Onde fica o retiro?')).toMatchObject({ assuntos: ['agenda'], um: true });
	});
	it('escala de um encontro: a palavra do encontro vira filtro, não outro assunto', () => {
		expect(lendo('Quem está na escala do próximo PG?')).toMatchObject({
			assuntos: ['escalas'],
			tipos: ['pg'],
			um: true
		});
		expect(lendo('Quanto gastamos no retiro?')).toMatchObject({
			assuntos: ['financeiro'],
			tipos: ['retiro']
		});
	});
});

describe('continuação', () => {
	const seguir = (...textos: string[]) => continuar(textos, AGORA);

	it('"e na semana que vem?" mantém o assunto e troca o período', () => {
		const l = seguir('O que tem essa semana?', 'E na semana que vem?');
		expect(l.assuntos).toEqual(['agenda']);
		expect(dias(l)).toBe('2026-12-28..2027-01-04');
	});
	it('mantém de quem era a pergunta', () => {
		const l = seguir('Minhas escalas desta semana', 'E no mês que vem?');
		expect(l).toMatchObject({ assuntos: ['escalas'], minhas: true });
		expect(dias(l)).toBe('2027-01-01..2027-02-01');
	});
	it('assunto novo vale sozinho', () => {
		expect(seguir('Quando é o próximo PG?', 'E o saldo?').assuntos).toEqual(['financeiro']);
	});
	it('o período volta a ser lido no sentido do assunto anterior', () => {
		const l = seguir('Quanto gastamos esse mês?', 'E em novembro?');
		expect(l.assuntos).toEqual(['financeiro']);
		expect(dias(l)).toBe('2026-11-01..2026-12-01');
	});
	it('sem assunto antes, período sozinho é agenda', () => {
		expect(seguir('Amanhã?').assuntos).toEqual(['agenda']);
	});
	it('conversa aberta antes não vira pergunta de dados', () => {
		expect(seguir('O que a Bíblia diz sobre ansiedade?', 'E sobre medo?').sobra).toEqual([
			'sobre',
			'medo'
		]);
	});
});
