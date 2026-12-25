/**
 * Assistente — entender a pergunta sem modelo de linguagem. O app só responde direto do banco
 * quando entende cada palavra; o que sobra diz que a pergunta é aberta.
 */
import { describe, expect, it } from 'vitest';
import { ler, lerConversa, type Leitura } from '../../src/lib/server/ia/leitura';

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
		['Você sabe quando é o próximo PG?', ['agenda']],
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

	it('o fim de semana: o que vem, o que já começou e o que passou', () => {
		const sabado = new Date('2026-12-26T15:00:00.000Z');
		const domingo = new Date('2026-12-27T15:00:00.000Z');
		for (const agora of [sabado, domingo]) {
			const este = '2026-12-26..2026-12-28';
			expect(dias(lendo('O que tem no fim de semana?', agora))).toBe(este);
			expect(dias(lendo('Quantos vieram no fim de semana?', agora))).toBe(este);
			for (const quando of ['próximo fim de semana', 'fim de semana que vem', 'próximo fds']) {
				const l = lendo(`O que tem no ${quando}?`, agora);
				expect([dias(l), l.proximo], quando).toEqual(['2027-01-02..2027-01-04', false]);
				expect(l.periodo!.rotulo).toBe('no fim de semana que vem');
			}
		}
		expect(dias(lendo('O que tem no próximo fim de semana?'))).toBe('2026-12-26..2026-12-28');
		for (const t of ['O que teve no fim de semana?', 'Quantos vieram no fim de semana?']) {
			expect(dias(lendo(t)), t).toBe('2026-12-19..2026-12-21');
		}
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
	it('a hora do encontro não é a hora de agora', () => {
		expect(lendo('Que horas é o PG de sábado?')).toMatchObject({
			assuntos: ['agenda'],
			tipos: ['pg'],
			sobra: []
		});
		expect(lendo('Que horas são os ensaios?').assuntos).toEqual(['agenda']);
		expect(lendo('Que horas são?').assuntos).toEqual(['relogio']);
		expect(lendo('Que horas são agora?').assuntos).toEqual(['relogio']);
	});

	it('título que o leitor não conhece vira agenda com sobra; endereço da igreja, não', () => {
		expect(lendo('Quando é a noite de jogos?')).toMatchObject({
			assuntos: ['agenda'],
			sobra: ['jogo']
		});
		expect(lendo('Qual o endereço da igreja?').assuntos).toEqual([]);
		// Nem depois de falar de um encontro.
		const depois = lerConversa(['Quando é o próximo PG?', 'Qual o endereço da igreja?'], AGORA);
		expect(depois[0]!.sobra).toContain('igreja');
	});

	it('"me confirma o horário" pergunta', () => {
		expect(lendo('me confirma o horário do culto')).toEqual(lendo('horário do culto'));
		expect(lendo('me confirma se tem PG sábado?')).toEqual(lendo('tem PG sábado?'));
	});

	it('"endereço do PG" e "horário do culto" pedem um encontro só', () => {
		for (const q of ['Endereço do PG', 'Horário do culto', 'Data do retiro', 'Local do ensaio']) {
			expect(lendo(q), q).toMatchObject({ assuntos: ['agenda'], um: true, sobra: [] });
		}
		expect(lendo('Faltam quantos dias para o retiro?')).toMatchObject({
			assuntos: ['agenda'],
			um: true,
			sobra: []
		});
	});

	it('pedido de explicação ou de ação não é consulta', () => {
		for (const q of ['Para que serve a escala?', 'Me escala no louvor', 'Me coloca na escala']) {
			expect(lendo(q).sobra, q).not.toEqual([]);
		}
	});

	it('"quem está devendo?" é da contribuição; com "tarefa", não', () => {
		expect(lendo('Quem está devendo?')).toMatchObject({
			assuntos: ['financeiro'],
			contribuicao: true,
			atrasadas: true,
			quem: true
		});
		expect(lendo('Tô devendo alguma coisa?')).toMatchObject({
			assuntos: ['financeiro'],
			meuDinheiro: true
		});
		expect(lendo('Quem está devendo tarefa?').assuntos).toEqual(['tarefas']);
	});

	it('de quem é o dinheiro', () => {
		expect(lendo('Qual o meu saldo?').meuDinheiro).toBe(true);
		expect(lendo('Tô devendo contribuição?').meuDinheiro).toBe(true);
		expect(lendo('Quais as minhas tarefas e o saldo do caixa?').meuDinheiro).toBe(false);
		expect(lendo('Quem está devendo contribuição?').meuDinheiro).toBe(false);
	});

	it('dinheiro: o saldo, o que entrou, o que saiu ou a contribuição', () => {
		expect(lendo('Qual o saldo do caixa?')).toMatchObject({ saldo: true, movimento: null });
		expect(lendo('Quanto gastamos este mês?')).toMatchObject({ saldo: false, movimento: 'saiu' });
		expect(lendo('Quanto arrecadamos em novembro?').movimento).toBe('entrou');
		expect(lendo('Quais as entradas e saídas do mês?').movimento).toBeNull();
		expect(lendo('Quem está devendo contribuição?')).toMatchObject({
			contribuicao: true,
			quem: true,
			atrasadas: true
		});
		expect(lendo('Quem gastou mais?').contribuicao).toBe(false);
	});

	it('telas citadas', () => {
		expect(lendo('Onde troco minha foto?')).toMatchObject({
			assuntos: ['telas'],
			telas: ['/perfil']
		});
		for (const q of ['Onde vejo meus emblemas?', 'Onde ficam as minhas conquistas?']) {
			expect(lendo(q), q).toMatchObject({
				assuntos: ['telas'],
				telas: ['/emblemas'],
				minhas: true,
				sobra: []
			});
		}
		for (const q of ['Onde fica o mural dos líderes?', 'Onde vejo quem já liderou a equipe?']) {
			expect(lendo(q), q).toMatchObject({ assuntos: ['telas'], telas: ['/hall-da-fama'] });
		}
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

describe('feriados', () => {
	const casos: Array<[pergunta: string, citados: string[], periodo: string | null]> = [
		['Quando é o próximo feriado?', [], null],
		['Qual o próximo feriado nacional?', [], null],
		['Quais são os próximos feriados?', [], null],
		['Tem feriado?', [], null],
		['Me mostra a lista de feriados', [], null],
		['Tem feriado em abril?', [], '2027-04-01..2027-05-01'],
		['Vai ter algum feriado na semana que vem?', [], '2026-12-28..2027-01-04'],
		['Quais os feriados de abril de 2028?', [], '2028-04-01..2028-05-01'],
		['Feriados de 2027', [], '2027-01-01..2028-01-01'],
		['Calendário de feriados do ano de 2027', [], '2027-01-01..2028-01-01'],
		['Quantos feriados tem no ano que vem?', [], '2027-01-01..2028-01-01'],
		['Amanhã é feriado?', [], '2026-12-24..2026-12-25'],
		['Dia 21/4 é feriado?', [], '2027-04-21..2027-04-22'],
		['Que feriado é sexta-feira?', [], '2026-12-25..2026-12-26'],
		['Por que sexta é feriado?', [], '2026-12-25..2026-12-26'],
		['Quais são os pontos facultativos de 2027?', ['ponto facultativo'], '2027-01-01..2028-01-01'],
		['Quando é o Carnaval?', ['carnaval'], null],
		['Que dia da semana cai o Natal?', ['natal'], null],
		['Natal cai em que dia?', ['natal'], null],
		['Quando é a Páscoa de 2028?', ['pascoa'], '2028-01-01..2029-01-01'],
		['Quando foi o Carnaval?', ['carnaval'], null],
		['Quantos dias faltam para o Natal?', ['natal'], null],
		['Quanto tempo falta pro Carnaval?', ['carnaval'], null],
		['Quando é a Sexta-feira Santa?', ['sexta feira santa'], null],
		['Que dia é a quarta-feira de cinzas?', ['quarta feira de cinzas'], null],
		['Quando é o feriado de Tiradentes?', ['tiradentes'], null],
		['Carnaval é feriado?', ['carnaval'], null],
		// O do estado e o da cidade não estão no app, e a resposta diz isso.
		['Tem feriado municipal em maio?', ['local'], '2027-05-01..2027-06-01'],
		['Quais são os feriados da cidade?', ['local'], null],
		['Tem feriado aqui na cidade?', ['local'], null],
		['Você sabe quando é o próximo feriado?', [], null],
		['Sabe me dizer se amanhã é feriado?', [], '2026-12-24..2026-12-25'],
		['Quando é o feriado do servidor público?', ['do servidor publico'], null],
		// Só os que ainda vêm.
		['Quantos feriados faltam este ano?', [], '2026-12-23..2027-01-01'],
		['Quais feriados ainda tem este ano?', [], '2026-12-23..2027-01-01'],
		['Quando é a véspera de Ano Novo?', ['vespera de ano novo'], null],
		['Quando é a Páscoa e o Corpus Christi?', ['pascoa', 'corpus christi'], null]
	];
	it.each(casos)('%s', (pergunta, citados, periodo) => {
		const [l, ...outras] = lerConversa([pergunta], AGORA);
		expect(outras).toEqual([]);
		expect(l).toMatchObject({ assuntos: ['feriados'], feriados: citados, sobra: [] });
		expect(dias(l!)).toBe(periodo);
	});

	it('o próximo é um só; os próximos, uma lista', () => {
		expect(lendo('Quando é o próximo feriado?').um).toBe(true);
		expect(lendo('Tem feriado?').um).toBe(true);
		expect(lendo('Quais são os próximos feriados?').um).toBe(false);
		expect(lendo('Quando foi o último feriado?')).toMatchObject({ um: true, ultimo: true });
	});

	it('"no feriado" só diz quando: a pergunta é do encontro, da escala ou de quem vai', () => {
		const natal = '2026-12-25..2026-12-26';
		const casos: Array<[string, string[], string]> = [
			['Vai ter PG no feriado?', ['agenda'], natal],
			['O que tem no feriado?', ['agenda'], natal],
			['Tem culto nesse feriado?', ['agenda'], natal],
			['Quem está escalado no feriado?', ['escalas'], natal],
			['Quem vai no próximo feriado?', ['confirmacoes'], natal],
			['Vai ter PG no Natal?', ['agenda'], natal],
			['Tem culto na véspera de Natal?', ['agenda'], '2026-12-24..2026-12-25'],
			['Vai ter culto na Sexta-feira Santa?', ['agenda'], '2027-03-26..2027-03-27'],
			['Quem serve na Páscoa?', ['escalas'], '2027-03-26..2027-03-29'],
			// Do sábado à terça.
			['Tem alguma coisa marcada no Carnaval?', ['agenda'], '2027-02-06..2027-02-10']
		];
		for (const [pergunta, assuntos, periodo] of casos) {
			const l = lendo(pergunta);
			expect([l.assuntos, dias(l), l.sobra], pergunta).toEqual([assuntos, periodo, []]);
		}
		expect(lendo('Vai ter PG no feriado?').periodo!.rotulo).toBe('na sexta, 25/12 (Natal)');
		expect(lendo('Vai ter PG no Carnaval?').periodo!.rotulo).toBe('de 06/02 a 09/02 (Carnaval)');
	});

	it('quem pergunta do que passou fala do último feriado', () => {
		expect(dias(lendo('Quem veio no feriado?'))).toBe('2026-11-20..2026-11-21');
		expect(dias(lendo('Quem veio no Carnaval?'))).toBe('2026-02-14..2026-02-18');
	});

	it('feriado no nome de um encontro continua sendo do encontro', () => {
		for (const [pergunta, sobra] of [
			['Quando é o culto de Natal?', ['natal']],
			['Quando é a ceia de Natal?', ['ceia', 'natal']],
			['Quando é o PG do feriado?', ['feriado']],
			['Quando é o culto da Sexta-feira Santa?', ['sexta', 'feira', 'santa']]
		] as const) {
			expect(lendo(pergunta), pergunta).toMatchObject({ assuntos: ['agenda'], sobra });
			expect(lendo(pergunta).periodo, pergunta).toBeNull();
		}
	});

	it('o que não é data fica para a conversa', () => {
		for (const q of [
			'Ideias para o feriado',
			'O que é ponto facultativo?',
			'O que a Bíblia diz sobre a Páscoa?',
			'Qual o significado do Natal?',
			'Feliz Natal!',
			'Posso viajar no feriado?',
			'Quem inventou o Carnaval?'
		]) {
			expect(lendo(q).sobra, q).not.toEqual([]);
		}
	});

	it('"onde vejo os feriados?" pede a tela', () => {
		expect(lendo('Onde vejo os feriados?')).toMatchObject({
			assuntos: ['telas'],
			telas: ['/eventos'],
			sobra: []
		});
	});

	it('a continuação troca o ano, o mês ou o feriado', () => {
		const ultima = (...textos: string[]) => lerConversa(textos, AGORA).at(-1)!;
		const outroAno = ultima('Quando é o Carnaval?', 'E em 2028?');
		expect(outroAno).toMatchObject({ assuntos: ['feriados'], feriados: ['carnaval'] });
		expect(dias(outroAno)).toBe('2028-01-01..2029-01-01');
		expect(dias(ultima('Tem feriado em abril?', 'E em maio?'))).toBe('2027-05-01..2027-06-01');
		expect(ultima('Quando é o Carnaval?', 'E a Páscoa?')).toMatchObject({
			assuntos: ['feriados'],
			feriados: ['pascoa']
		});
		expect(ultima('Tem PG no sábado?', 'E no feriado?')).toMatchObject({
			assuntos: ['agenda'],
			tipos: ['pg'],
			periodo: { rotulo: 'na sexta, 25/12 (Natal)' }
		});
	});

	it('na mesma mensagem, cada pergunta com a sua resposta', () => {
		const lidas = lerConversa(['Quando é o próximo PG e o próximo feriado?'], AGORA);
		expect(lidas.map((l) => l.assuntos)).toEqual([['agenda'], ['feriados']]);
	});
});

describe('continuação', () => {
	/** A leitura da última mensagem, quando ela é uma pergunta só. */
	const seguir = (...textos: string[]) => {
		const lidas = lerConversa(textos, AGORA);
		expect(lidas).toHaveLength(1);
		return lidas[0]!;
	};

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
	it('depois do último, "e o próximo?" olha para a frente', () => {
		const [l] = lerConversa(['Quando foi o último PG?', 'E o próximo?'], AGORA);
		expect([l!.tipos, l!.proximo, l!.ultimo, l!.passado]).toEqual([['pg'], true, false, false]);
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
	it('"e quem vai?" e "e quem está na escala?" falam do encontro de antes', () => {
		expect(seguir('Quando é o próximo PG?', 'e quem vai?')).toMatchObject({
			assuntos: ['confirmacoes'],
			tipos: ['pg'],
			um: true
		});
		expect(seguir('O que tem no sábado?', 'E quem está na escala?')).toMatchObject({
			assuntos: ['escalas'],
			periodo: { rotulo: 'no sábado, 26/12' }
		});
		// O título do encontro continua valendo, para o banco achar o mesmo.
		expect(seguir('Quando é o retiro de carnaval?', 'e quem vai?')).toMatchObject({
			assuntos: ['confirmacoes'],
			tipos: ['retiro'],
			sobra: ['carnaval']
		});
	});
});

describe('duas perguntas numa mensagem', () => {
	const assuntos = (texto: string) => lerConversa([texto], AGORA).map((l) => l.assuntos);

	it('cada uma com o seu assunto e os seus filtros', () => {
		const [pg, saldo] = lerConversa(['Quando é o próximo PG e qual o saldo atual?'], AGORA);
		expect(pg).toMatchObject({ assuntos: ['agenda'], tipos: ['pg'], um: true });
		expect(saldo).toMatchObject({ assuntos: ['financeiro'], tipos: [], um: false });
		expect(assuntos('Quais as minhas tarefas? Quem faz aniversário hoje?')).toEqual([
			['tarefas'],
			['aniversarios']
		]);
	});
	it('as partes de uma frase falam do mesmo encontro; as de frases separadas, não', () => {
		const tres = lerConversa(['Qual o próximo PG, quem vai e quem está na escala?'], AGORA);
		expect(tres.map((l) => l.assuntos)).toEqual([['agenda'], ['confirmacoes'], ['escalas']]);
		for (const l of tres) expect(l).toMatchObject({ tipos: ['pg'], um: true });
		expect(assuntos('Me fala dos próximos encontros e das minhas escalas')).toEqual([
			['agenda'],
			['escalas']
		]);
		const [, escalas] = lerConversa(['O que tem hoje? Quais as minhas escalas?'], AGORA);
		expect(escalas!.periodo).toBeNull();
	});
	it('o mesmo assunto com dois encontros ou dois meses', () => {
		const quem = lerConversa(['Quem vai no PG e no culto?'], AGORA);
		expect(quem.map((l) => [l.assuntos, l.tipos])).toEqual([
			[['confirmacoes'], ['pg']],
			[['confirmacoes'], ['culto']]
		]);
		const gastos = lerConversa(['Quanto gastamos em outubro e em novembro?'], AGORA);
		expect(gastos.map((l) => [l.assuntos, dias(l)])).toEqual([
			[['financeiro'], '2026-10-01..2026-11-01'],
			[['financeiro'], '2026-11-01..2026-12-01']
		]);
	});
	it('o próximo e o último do mesmo tipo são duas perguntas', () => {
		const lidas = lerConversa(['Quando é o próximo PG e quando foi o último?'], AGORA);
		expect(lidas.map((l) => [l.tipos, l.proximo, l.ultimo])).toEqual([
			[['pg'], true, false],
			[['pg'], false, true]
		]);
		const inteiras = lerConversa(['Quando foi o último PG e quando é o próximo PG?'], AGORA);
		expect(inteiras.map((l) => l.ultimo)).toEqual([true, false]);
	});

	it('lista de assuntos separada por vírgula: "minhas" vale para todos', () => {
		const [l, ...resto] = lerConversa(['Quais as minhas tarefas, escalas e encontros?'], AGORA);
		expect(resto).toEqual([]);
		expect(l).toMatchObject({ assuntos: ['agenda', 'escalas', 'tarefas'], minhas: true });
	});
	it('cumprimento não conta como parte', () => {
		expect(assuntos('Oi, qual o próximo PG e o saldo?')).toEqual([['agenda'], ['financeiro']]);
	});
	it('depois da escala, "quem não respondeu" é a escala', () => {
		expect(assuntos('Quem está na escala e quem não respondeu?')).toEqual([['escalas']]);
		const [l] = lerConversa(['Como está a escala de sábado?', 'E quem não respondeu?'], AGORA);
		expect(l).toMatchObject({
			assuntos: ['escalas'],
			semResposta: true,
			periodo: { rotulo: 'no sábado, 26/12' }
		});
	});
	it('a mesma pergunta em duas partes continua uma só', () => {
		expect(assuntos('Oi! Quando é o próximo PG?')).toEqual([['agenda']]);
		expect(assuntos('Quem prega e quem canta no culto?')).toHaveLength(1);
		expect(assuntos('Quem vai e quantos confirmaram no PG?')).toEqual([['confirmacoes']]);
	});
	it('desabafo junto da pergunta: a mensagem inteira fica aberta', () => {
		const lidas = lerConversa(['Estou triste. Quando é o próximo PG?'], AGORA);
		expect(lidas).toHaveLength(1);
		expect(lidas[0]!.sobra).toContain('triste');
	});
});

describe('"este", "nesse", "deste"', () => {
	it('antes do dia, só reforça', () => {
		expect(lendo('Quem vai neste sábado?')).toMatchObject({
			assuntos: ['confirmacoes'],
			sobra: []
		});
		expect(dias(lendo('O que tem nesse sábado?'))).toBe('2026-12-26..2026-12-27');
	});

	it('antes do encontro, é o de que se falava', () => {
		const falando = (depois: string) =>
			lerConversa(['Quando é o próximo culto?', depois], AGORA).at(-1)!;
		expect(falando('Quem vai nesse encontro?')).toMatchObject({
			assuntos: ['confirmacoes'],
			tipos: ['culto'],
			proximo: true,
			sobra: []
		});
		expect(falando('Quem é o responsável?')).toMatchObject({
			assuntos: ['agenda'],
			tipos: ['culto'],
			responsavel: true
		});
		expect(lendo('Quem vai nesse PG?')).toMatchObject({
			assuntos: ['confirmacoes'],
			tipos: ['pg'],
			sobra: []
		});
	});

	it('quantas pessoas num encontro são as que vão, não o número de encontros', () => {
		expect(lendo('Quantas pessoas no próximo PG?').assuntos).toEqual(['confirmacoes']);
		expect(lendo('Quantas pessoas neste encontro?').assuntos).toEqual(['confirmacoes']);
		expect(lendo('Quantos encontros temos em janeiro?').assuntos).toEqual(['agenda']);
	});
});

describe('continuar no encontro de que se falava', () => {
	const depois = (...textos: string[]) => lerConversa(textos, AGORA).at(-1)!;

	it('quem prega nele', () => {
		expect(depois('Quando é o próximo culto?', 'E quem prega?')).toMatchObject({
			assuntos: [],
			quem: true,
			tipos: ['culto'],
			proximo: true,
			sobra: ['prega']
		});
	});
	it('quem veio e quem faltou no mesmo', () => {
		for (const faltou of ['E quem faltou?', 'Quem faltou?']) {
			expect(depois('Quem veio no PG de novembro?', faltou)).toMatchObject({
				assuntos: ['frequencia'],
				faltas: true,
				tipos: ['pg'],
				periodo: { rotulo: 'em novembro' }
			});
		}
		expect(depois('Quando foi o último culto?', 'Quem veio?')).toMatchObject({
			assuntos: ['frequencia'],
			tipos: ['culto'],
			ultimo: true
		});
	});
	it('"que horas é?" é a hora dele; "que horas são?", a do relógio', () => {
		expect(depois('Quando é o próximo culto?', 'Que horas é?')).toMatchObject({
			assuntos: ['agenda'],
			tipos: ['culto']
		});
		expect(depois('Quando é o próximo culto?', 'Que horas são?').assuntos).toEqual(['relogio']);
		expect(lendo('Que horas é?').assuntos).toEqual(['relogio']);
	});
	it('quem vai não é do que já passou', () => {
		expect(depois('Quem veio no último PG?', 'E quem vai?').assuntos).toEqual([]);
	});
	it('quantas pessoas no que passou são as que vieram', () => {
		expect(lendo('Quantas pessoas no último PG?').assuntos).toEqual(['frequencia']);
		expect(lendo('Quantas pessoas foram no PG de novembro?').assuntos).toEqual(['frequencia']);
	});
	it.each(['Quantos visitantes no encontro?', 'Quanto gastamos com eventos?'])(
		'%s: sem dizer qual, não há número pronto',
		(pergunta) => {
			expect(lendo(pergunta).sobra).not.toEqual([]);
		}
	);
});

describe('com a página de um encontro aberta', () => {
	/** Todas as perguntas foram feitas nela. */
	const naPagina = (...textos: string[]) => lerConversa(textos, AGORA, textos.length).at(-1)!;

	it.each([
		['Quem vai?', 'confirmacoes'],
		['Quantos vão?', 'confirmacoes'],
		['Quem confirmou?', 'confirmacoes'],
		['Quem ainda não respondeu?', 'confirmacoes'],
		['Eu já confirmei?', 'confirmacoes'],
		['Quem está na escala?', 'escalas'],
		['Falta alguém na escala?', 'escalas'],
		['Que horas começa?', 'agenda'],
		['Onde é?', 'agenda'],
		['Quem é o responsável?', 'agenda'],
		['Quem veio?', 'frequencia'],
		['Quem faltou?', 'frequencia'],
		['Quem vai neste encontro?', 'confirmacoes'],
		['Quando é esse PG?', 'agenda'],
		['Tarefas deste encontro', 'tarefas'],
		['Quanto gastamos neste evento?', 'financeiro'],
		['Quem vai no encontro?', 'confirmacoes'],
		['Me fala deste encontro', 'agenda'],
		['Quanto falta?', 'agenda'],
		['Quantos dias faltam?', 'agenda'],
		['Quantas pessoas neste encontro?', 'confirmacoes']
	])('%s é dele', (pergunta, assunto) => {
		const l = naPagina(pergunta);
		expect([l.assuntos, l.daTela, l.sobra]).toEqual([[assunto], true, []]);
	});

	it.each([
		'Quais são os próximos eventos?',
		'O que tem essa semana?',
		'Quando é o próximo PG?',
		'Quem veio no último PG?',
		'Quem vai no sábado?',
		'Quais eventos temos?',
		'Qual o saldo do caixa?',
		'Quanto gastamos este mês?',
		'Quais são as minhas escalas?',
		'Tenho alguma tarefa pendente?',
		'Quem está sumido?',
		'Como está a frequência?'
	])('%s não é dele', (pergunta) => {
		expect(naPagina(pergunta).daTela).toBe(false);
	});

	it('com o tipo dito, quem responde confere se é ele', () => {
		expect(naPagina('Quem vai no PG?')).toMatchObject({ tipos: ['pg'], daTela: true, este: false });
		expect(naPagina('Quem vai nesse PG?')).toMatchObject({
			tipos: ['pg'],
			daTela: true,
			este: true
		});
		expect(naPagina('Tem PG?').daTela).toBe(false);
	});

	it('o nome de alguém ou de uma função também é dele', () => {
		expect(naPagina('O Fulano vai?')).toMatchObject({
			assuntos: ['confirmacoes'],
			daTela: true,
			sobra: ['fulano']
		});
		expect(naPagina('Quem prega?')).toMatchObject({ daTela: true, quem: true, sobra: ['prega'] });
		expect(naPagina('Quem vai?', 'E o Ciclano?')).toMatchObject({
			assuntos: ['confirmacoes'],
			daTela: true,
			sobra: ['ciclano']
		});
	});

	it('"e neste?", depois de falar de outro, volta para ele', () => {
		const l = naPagina('Quem vai no próximo culto?', 'E neste encontro?');
		expect(l).toMatchObject({
			assuntos: ['confirmacoes'],
			tipos: [],
			proximo: false,
			daTela: true
		});
		expect(naPagina('Quem vai?', 'E no sábado?')).toMatchObject({
			assuntos: ['confirmacoes'],
			daTela: false,
			periodo: { rotulo: 'no sábado, 26/12' }
		});
	});

	it('"obrigado" no meio da conversa não a interrompe', () => {
		const antes = ['Quando é o próximo culto?'];
		const depois = 'E quem vai?';
		for (const gentileza of ['Obrigado!', 'Valeu', 'Oi, tudo bem?']) {
			expect(lerConversa([...antes, gentileza, depois], AGORA)).toEqual(
				lerConversa([...antes, depois], AGORA)
			);
			// Agradeceu já com a página de um encontro aberta: a próxima pergunta é dele.
			expect(lerConversa([...antes, gentileza, 'Quem vai?'], AGORA, 2)).toEqual(
				lerConversa([...antes, 'Quem vai?'], AGORA, 1)
			);
		}
	});

	it('sem a página, a pergunta curta continua aberta', () => {
		expect(lendo('Quem vai?').assuntos).toEqual([]);
		expect(lendo('Que horas começa?').assuntos).toEqual([]);
		expect(lendo('Quem vai no próximo PG?').daTela).toBe(false);
	});

	it('duas perguntas, e a continuação, falam do mesmo', () => {
		const duas = lerConversa(['Que horas começa e quem vai?'], AGORA, 1);
		expect(duas.map((l) => [l.assuntos, l.daTela])).toEqual([
			[['agenda'], true],
			[['confirmacoes'], true]
		]);
		expect(naPagina('Que horas começa?', 'E quem vai?')).toMatchObject({
			assuntos: ['confirmacoes'],
			daTela: true
		});
	});

	it('falando de outro encontro nesta página, a conversa segue nele', () => {
		expect(naPagina('Quando é o próximo culto?', 'Quem vai?')).toMatchObject({
			tipos: ['culto'],
			proximo: true,
			daTela: false
		});
	});

	it('a conversa de outra tela não puxa a pergunta desta', () => {
		const [l] = lerConversa(['Quando é o próximo culto?', 'E quem vai?'], AGORA, 1);
		expect(l).toMatchObject({ assuntos: ['confirmacoes'], tipos: [], daTela: true });
		const [dinheiro] = lerConversa(['Quanto gastamos em outubro?', 'E em novembro?'], AGORA, 1);
		expect(dinheiro).toMatchObject({ assuntos: ['financeiro'], daTela: false });
	});
});
