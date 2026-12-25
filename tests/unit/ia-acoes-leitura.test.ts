/** O pedido que o Asa entende sem modelo. O relógio é quarta, 23/12/2026, meio-dia em Brasília. */
import { describe, expect, it } from 'vitest';
import { lerAcao, type PedidoDeAcao } from '$server/ia/acoes/leitura';
import { semChamar } from '$server/ia/apresentacao';
import { contextoDaUltima } from '$server/ia/leitura';
import { palavrasDe } from '$server/ia/frase';

const agora = new Date('2026-12-23T15:00:00Z');
const PESSOAS = ['Fulano de Tal', 'Beltrana Lima', 'Beltrana Souza', 'Ciclano Souza'].map(
	(nome) => ({
		id: nome,
		palavras: new Set(palavrasDe(nome))
	})
);

/** `naPagina`: com a página de um encontro aberta. `antes`: o que a pessoa já perguntou. */
function ler(texto: string, { naPagina = false, antes = [] as string[] } = {}): PedidoDeAcao[] {
	const contexto = contextoDaUltima([...antes, texto], agora, naPagina ? 1 : 0);
	return lerAcao(semChamar(texto), { ...contexto, agora, pessoas: PESSOAS });
}
const PG = { naPagina: true };

/** O encontro citado: "pg no sábado, 26/12 +jogo". */
const citado = ({ l }: { l: PedidoDeAcao['l'] }) =>
	[...l.tipos, l.periodo?.rotulo, ...l.sobra.map((w) => `+${w}`)].filter(Boolean).join(' ');

describe('presença', () => {
	const presenca = (texto: string, contexto?: Parameters<typeof ler>[1]) => {
		const p = ler(texto, contexto).find((x) => x.acao === 'presenca');
		return p && [p.opcao, citado(p), p.obs || p.convidados].filter((x) => x);
	};

	it.each([
		['confirma que eu vou', ['vou']],
		['Asa, confirma minha presença no culto de sábado', ['vou', 'culto no sábado, 26/12']],
		['vou no PG', ['vou', 'pg']],
		['Oi! Eu vou no PG sim', ['vou', 'pg']],
		['no sábado eu vou', ['vou', 'no sábado, 26/12']],
		['quero confirmar minha presença', ['vou']],
		['Confirmar minha presença', ['vou']],
		['pode confirmar que eu vou no PG?', ['vou', 'pg']],
		['confirma aí que eu vou amanhã, por favor', ['vou', 'amanhã']],
		['me inscreve no retiro', ['vou', 'retiro']],
		['confirma eu no PG', ['vou', 'pg']],
		['bota meu nome no culto', ['vou', 'culto']],
		['põe meu nome na lista do PG', ['vou', 'pg']],
		['marca presença pra mim no culto', ['vou', 'culto']],
		['vou na noite de jogos', ['vou', '+noite +jogo']],
		['vou sim, se Deus quiser, no próximo PG', ['vou', 'pg']],
		['vou poder ir no PG', ['vou', 'pg']],
		['vou conseguir participar do culto sim', ['vou', 'culto']],
		['não vou no PG', ['nao_vou', 'pg']],
		['n vou poder ir ao culto', ['nao_vou', 'culto']],
		['ñ vou no PG', ['nao_vou', 'pg']],
		['vou não no PG', ['nao_vou', 'pg']],
		['não vai dar pra eu ir no culto', ['nao_vou', 'culto']],
		['não consigo ir sábado', ['nao_vou', 'no sábado, 26/12']],
		['cancela minha presença no PG', ['nao_vou', 'pg']],
		['desconfirma minha presença no PG', ['nao_vou', 'pg']],
		['vou faltar no PG', ['nao_vou', 'pg']],
		['avisa que eu não vou no culto', ['nao_vou', 'culto']],
		['avisa a liderança que eu não vou no culto', ['nao_vou', 'culto']],
		['fala pra Beltrana Lima que eu vou atrasar no PG', ['atrasado', 'pg']],
		['avisa o pessoal que eu vou atrasar no PG', ['atrasado', 'pg']],
		['talvez eu vá no PG', ['talvez', 'pg']],
		['não sei se vou no PG', ['talvez', 'pg']],
		['não sei se vou no PG ainda', ['talvez', 'pg']],
		['acho que vou no culto', ['talvez', 'culto']],
		['vou tentar ir no PG', ['talvez', 'pg']],
		['vou chegar atrasado', ['atrasado']],
		['vou atrasar uns 15 minutos no PG', ['atrasado', 'pg', 'uns 15 minutos']],
		['vou chegar uns 20 minutos atrasado no PG', ['atrasado', 'pg', 'uns 20 minutos']],
		['chego meia hora mais tarde no culto', ['atrasado', 'culto', 'meia hora']],
		['vou no PG, mas chego atrasado', ['atrasado', 'pg']],
		['vou levar 2 amigos', ['convidado', 2]],
		['vou no PG e levo um visitante', ['convidado', 'pg', 1]],
		['vou com mais três pessoas no culto', ['convidado', 'culto', 3]],
		['vou levar minha irmã', ['convidado', 1]],
		['vou levar uns amigos no PG', ['convidado', 'pg']],
		['vou levar uma amiga e um primo no culto', ['convidado', 'culto', 2]],
		['eu e minha esposa vamos no culto', ['convidado', 'culto', 1]],
		['vamos eu, minha esposa e dois amigos no PG', ['convidado', 'pg', 3]],
		['muda minha resposta do PG para talvez', ['talvez', 'pg']],
		['muda minha resposta pra não vou no PG', ['nao_vou', 'pg']],
		['quero mudar minha resposta do PG', ['pg']],
		['quero me inscrever no retiro', ['vou', 'retiro']],
		['dá pra confirmar eu no culto?', ['vou', 'culto']],
		['na verdade eu vou no PG sim', ['vou', 'pg']],
		['tá confirmado, eu vou no PG', ['vou', 'pg']],
		['hj não vou no PG', ['nao_vou', 'pg hoje']],
		['fico de fora do PG de sábado', ['nao_vou', 'pg no sábado, 26/12']],
		['vou ficar de fora do PG', ['nao_vou', 'pg']],
		['mudei de ideia, não vou mais no PG', ['nao_vou', 'pg']],
		['mudei de ideia, vou no PG sim', ['vou', 'pg']],
		// Se é atraso, depende da hora do encontro: a pessoa vai, e diz quando chega.
		['vou chegar às 20h no PG', ['vou', 'pg', 'Chego às 20h']],
		['chego depois das 20:30 no PG', ['vou', 'pg', 'Chego depois das 20:30']],
		['só consigo chegar lá pelas 8 da noite no PG', ['vou', 'pg', 'Chego lá pelas 8 da noite']],
		['só chego 21h30 no PG', ['vou', 'pg', 'Chego 21h30']],
		['chego no PG às 20h', ['vou', 'pg', 'Chego às 20h']],
		['no PG das 19h30 eu só chego às 21h', ['vou', 'pg', 'Chego às 21h']],
		['vou no PG, mas chego só lá pras 21h', ['vou', 'pg', 'Chego lá pras 21h']],
		['chego à meia-noite no retiro', ['vou', 'retiro', 'Chego à meia-noite']],
		['vou atrasar no PG por 10 minutos', ['atrasado', 'pg', 'por 10 minutos']],
		['chego uns 20 minutos depois no PG', ['atrasado', 'pg', 'uns 20 minutos']],
		['vou chegar atrasado no PG, lá pelas 20h', ['atrasado', 'pg', 'lá pelas 20h']],
		['chego 1h atrasado no PG', ['atrasado', 'pg', '1h']],
		['vou chegar 2 horas atrasado no PG', ['atrasado', 'pg', '2 horas']],
		// A hora é a do PG, e não a de chegar.
		['vou me atrasar no PG das 20h', ['atrasado', 'pg']],
		['mudei de ideia sobre o PG, não vou', ['nao_vou', 'pg']],
		['tá confirmada a minha presença no PG', ['vou', 'pg']]
	])('%s', (texto, esperado) => {
		expect(presenca(texto)).toEqual(esperado);
	});

	it('o motivo vai junto, como a pessoa escreveu', () => {
		expect(presenca('Não vou no PG, estou com Febre')).toEqual([
			'nao_vou',
			'pg',
			'estou com Febre'
		]);
		expect(presenca('não vou no culto porque vou viajar')).toEqual([
			'nao_vou',
			'culto',
			'vou viajar'
		]);
		expect(presenca('Estou doente. Não vou no PG.')).toEqual(['nao_vou', 'pg', 'Estou doente']);
		// O título do encontro também é dito antes da vírgula.
		expect(presenca('não vou na noite de jogos, tenho prova')).toEqual([
			'nao_vou',
			'+noite +jogo',
			'tenho prova'
		]);
	});

	it('quem chega mais tarde também leva gente', () => {
		expect(ler('chego com 2 amigos às 20h no PG')[0]).toMatchObject({
			opcao: 'convidado',
			convidados: 2,
			obs: 'Chego às 20h'
		});
	});

	it('a hora não parte a frase em duas', () => {
		const lidas = ler('chego às 20:15 no culto de domingo');
		expect(lidas).toHaveLength(1);
		expect(lidas[0]).toMatchObject({ opcao: 'vou', obs: 'Chego às 20:15' });
	});

	it('"por eu trabalhar" não é "pôr eu"', () => {
		const lidas = ler('por eu trabalhar no sábado, não posso ir no PG');
		expect(lidas.filter((x) => x.acao === 'presenca' && x.opcao === 'vou')).toEqual([]);
	});

	it('o pedido claro vale mesmo com outra pergunta junto', () => {
		const [p] = ler('Confirma minha presença no PG. Quem mais vai?');
		expect(p).toMatchObject({ acao: 'presenca', opcao: 'vou', obs: '', mais: true });
		expect(ler('Vou no PG. Quem mais vai?')).toEqual([]);
		expect(ler('Não vou no PG, mas vou no culto')).toEqual([]);
	});

	it('"não, vou sim" é sim', () => {
		expect(presenca('não, vou sim no PG')).toEqual(['vou', 'pg']);
		expect(presenca('não, não vou no PG')).toEqual(['nao_vou', 'pg']);
	});

	it('solto, só vale quando se fala de um encontro', () => {
		const soltas = ['vou', 'Vou sim!', 'não vou', 'talvez', 'confirmo', 'não posso', 'tô dentro'];
		const duvida = ['vou tentar', 'acho que vou', 'não sei se vou', 'tô em dúvida', 'quero ir'];
		for (const texto of [...soltas, ...duvida, 'tô fora', 'tá confirmado']) {
			expect(ler(texto), texto).toEqual([]);
			expect(ler(texto, PG).length, texto).toBeGreaterThan(0);
		}
		expect(presenca('vou', { antes: ['quando é o próximo culto?'] })).toEqual(['vou', 'culto']);
		expect(presenca('não vou', { antes: ['quem vai no PG de sábado?'] })).toEqual([
			'nao_vou',
			'pg no sábado, 26/12'
		]);
		// Do que já passou não há o que confirmar.
		expect(ler('vou', { antes: ['quem foi no último PG?'] })).toEqual([]);
	});

	it('quem cancela ou muda fala do que já respondeu', () => {
		const cancela = { opcao: 'nao_vou', deAntes: 'confirmou' };
		expect(ler('cancela minha presença')[0]).toMatchObject(cancela);
		const muda = { opcao: null, deAntes: 'respondeu' };
		expect(ler('mudar minha resposta')[0]).toMatchObject(muda);
		expect(ler('avisa que eu não vou')[0]).not.toHaveProperty('deAntes');
		expect(ler('muda minha resposta: chego às 20h')[0]).toMatchObject({
			opcao: 'vou',
			obs: 'Chego às 20h',
			deAntes: 'respondeu'
		});
		expect(ler('mudei de ideia, não vou mais no PG')[0]).toMatchObject(cancela);
		// Sem dizer de que encontro, pode ser qualquer ideia.
		expect(ler('mudei de ideia, não vou mais')).toEqual([]);
		expect(ler('mudei de ideia, não vou mais', PG)[0]).toMatchObject(cancela);
	});

	it('"não vou mais" sem dizer quando é assunto de conversa', () => {
		expect(ler('não vou mais no culto')).toEqual([]);
		expect(presenca('não vou mais no sábado')).toEqual(['nao_vou', 'no sábado, 26/12']);
	});

	it('o da página aberta', () => {
		const [p] = ler('não vou', PG);
		expect(p!.l).toMatchObject({ daTela: true, tipos: [], periodo: null });
		expect(ler('não vou no PG', PG)[0]!.l).toMatchObject({ daTela: true, tipos: ['pg'] });
		expect(ler('não vou no sábado', PG)[0]!.l.daTela).toBe(false);
	});
});

describe('escala da pessoa', () => {
	const servir = (texto: string, contexto?: Parameters<typeof ler>[1]) => {
		const p = ler(texto, contexto).find((x) => x.acao === 'servir');
		return p && [p.posso ? 'posso' : 'não posso', citado(p), p.motivo].filter((x) => x);
	};

	it.each([
		['posso servir no sábado', ['posso', 'no sábado, 26/12']],
		['posso fazer a dinâmica do PG', ['posso', 'pg +dinamica']],
		['vou servir no culto', ['posso', 'culto']],
		['aceito a escala', ['posso']],
		['confirma que eu posso servir no culto', ['posso', 'culto']],
		['confirma minha escala do PG', ['posso', 'pg']],
		['não posso servir no sábado', ['não posso', 'no sábado, 26/12']],
		['não posso fazer o louvor, vou viajar', ['não posso', '+louvor', 'vou viajar']],
		['não vou poder tocar no culto', ['não posso', 'culto +tocar']],
		['me tira da escala de sábado', ['não posso', 'no sábado, 26/12']],
		['me tira do louvor do PG', ['não posso', 'pg +louvor']],
		['não consigo servir', ['não posso']],
		['eu faço a dinâmica do PG', ['posso', 'pg +dinamica']],
		['pode deixar a dinâmica comigo', ['posso', '+dinamica']],
		['muda minha resposta da escala para não posso', ['não posso']],
		['deixa comigo a dinâmica', ['posso', '+dinamica']],
		['me troca na escala de sábado', ['não posso', 'no sábado, 26/12']],
		['alguém pode me substituir na recepção?', ['não posso', '+recepcao']],
		['preciso de alguém no meu lugar na escala', ['não posso']],
		[
			'acha alguém pra me substituir na recepção de sábado, vou viajar',
			['não posso', 'no sábado, 26/12 +recepcao', 'vou viajar']
		],
		['alguém pode ficar no meu lugar na recepção?', ['não posso', '+recepcao']],
		[
			'preciso que alguém me substitua na recepção de sábado',
			['não posso', 'no sábado, 26/12 +recepcao']
		],
		['preciso de um substituto na recepção', ['não posso', '+recepcao']],
		['troca eu na escala de sábado', ['não posso', 'no sábado, 26/12']]
	])('%s', (texto, esperado) => {
		expect(servir(texto)).toEqual(esperado);
	});

	it('"não posso" serve à escala e à presença: quem decide é a escala da pessoa', () => {
		const lidas = ler('não posso no sábado, tenho prova');
		expect([...new Set(lidas.map((x) => x.acao))]).toEqual(['servir', 'presenca']);
		expect(servir('não posso', PG)).toEqual(['não posso']);
		expect(servir('posso', PG)).toEqual(['posso']);
		expect(ler('posso')).toEqual([]);
	});
});

describe('tarefa concluída', () => {
	it.each([
		['terminei a tarefa comprar gelo', ['comprar', 'gelo']],
		['Já terminei a tarefa do som', ['som']],
		['marca a tarefa do som como feita', ['som']],
		['marca como concluída a tarefa do som', ['som']],
		['dá baixa na tarefa comprar gelo', ['comprar', 'gelo']],
		['a tarefa do som está pronta', ['som']],
		['concluir a tarefa comprar gelo', ['comprar', 'gelo']],
		['terminei uma tarefa', []]
	])('%s', (texto, palavras) => {
		expect(ler(texto)[0]).toMatchObject({ acao: 'concluir', palavras, explicito: true });
	});

	it.each([
		['terminei de comprar o gelo', ['comprar', 'gelo']],
		['já comprei o gelo', ['comprei', 'gelo']],
		['Comprei o gelo!', ['comprei', 'gelo']],
		['já fiz a arte do convite', ['fiz', 'arte', 'convite']],
		['gelo comprado', ['gelo', 'comprado']],
		['o gelo já está comprado', ['gelo', 'comprado']],
		['o som está pronto', ['som']],
		['Pronto, já liguei pro bufê', ['liguei', 'bufe']]
	])('sem dizer "tarefa", só vale se houver uma: %s', (texto, palavras) => {
		expect(ler(texto)[0]).toMatchObject({ acao: 'concluir', palavras, explicito: false });
	});
});

describe('tarefa nova', () => {
	const tarefa = (texto: string, contexto?: Parameters<typeof ler>[1]) => {
		const p = ler(texto, contexto)[0];
		if (p?.acao !== 'tarefa') return p?.acao;
		const quem = p.quem && (p.quem.eu ? 'eu' : p.quem.ids.join('|'));
		return [p.titulo, p.prazo?.rotulo, quem, citado(p)].map((x) => x || '-');
	};

	it.each([
		['cria uma tarefa para sábado: comprar pão', ['Comprar pão', 'no sábado, 26/12', '-', '-']],
		['Criar uma tarefa', ['-', '-', '-', '-']],
		['nova tarefa: Levar o som (caixa e cabos)', ['Levar o som (caixa e cabos)', '-', '-', '-']],
		['cria uma tarefa comprar pão até sexta', ['Comprar pão', 'na sexta, 25/12', '-', '-']],
		[
			'cria uma tarefa para o Fulano comprar gelo até sexta',
			['Comprar gelo', 'na sexta, 25/12', 'Fulano de Tal', '-']
		],
		[
			'pode criar uma tarefa pra Beltrana: comprar gelo?',
			['Comprar gelo', '-', 'Beltrana Lima|Beltrana Souza', '-']
		],
		['anota uma tarefa pra mim: ligar pro Zé', ['Ligar pro Zé', '-', 'eu', '-']],
		['cria uma tarefa para montar o som', ['Montar o som', '-', '-', '-']],
		[
			'cria uma tarefa para o PG de sábado: levar o som',
			['Levar o som', '-', '-', 'pg no sábado, 26/12']
		],
		['cria uma tarefa urgente: comprar pão', ['Urgente: comprar pão', '-', '-', '-']],
		['me lembra de comprar gelo amanhã', ['Comprar gelo', 'amanhã', 'eu', '-']],
		[
			'me lembra que sábado tem ensaio',
			['Sábado tem ensaio', 'no sábado, 26/12', 'eu', 'ensaio no sábado, 26/12']
		],
		['não me deixa esquecer de ligar para o Zé', ['Ligar para o Zé', '-', 'eu', '-']],
		['Lembrete: comprar copos amanhã', ['Comprar copos', 'amanhã', 'eu', '-']],
		['pede pro Fulano levar o som amanhã', ['Levar o som', 'amanhã', 'Fulano de Tal', '-']],
		['manda o Fulano de Tal comprar gelo', ['Comprar gelo', '-', 'Fulano de Tal', '-']],
		['anota aí: comprar pilha pro microfone', ['Comprar pilha pro microfone', '-', 'eu', '-']],
		['anota: 30 copos e gelo', ['30 copos e gelo', '-', 'eu', '-']],
		['anota que eu preciso comprar gelo amanhã', ['Comprar gelo', 'amanhã', 'eu', '-']],
		[
			'Tarefa pro Fulano: comprar pão até sábado',
			['Comprar pão', 'no sábado, 26/12', 'Fulano de Tal', '-']
		],
		['tarefa para sábado: comprar pão', ['Comprar pão', 'no sábado, 26/12', '-', '-']],
		['põe na lista de tarefas comprar copo', ['Comprar copo', '-', '-', '-']],
		['adiciona nas tarefas: comprar copo', ['Comprar copo', '-', '-', '-']],
		['põe nas tarefas do Fulano comprar gelo', ['Comprar gelo', '-', 'Fulano de Tal', '-']],
		['coloca nas minhas tarefas comprar gelo', ['Comprar gelo', '-', 'eu', '-']],
		['anota aqui: comprar gelo', ['Comprar gelo', '-', 'eu', '-']],
		['bota nas tarefas de sábado comprar gelo', ['Comprar gelo', 'no sábado, 26/12', '-', '-']],
		['Tarefa: comprar pão, ok?', ['Comprar pão', '-', '-', '-']],
		['tarefa do som: testar os microfones', ['Som: testar os microfones', '-', '-', '-']],
		['me lembra que eu preciso comprar gelo', ['Eu preciso comprar gelo', '-', 'eu', '-']],
		['me lembra que falta comprar gelo', ['Falta comprar gelo', '-', 'eu', '-']],
		['me lembra que tem ensaio', ['Tem ensaio', '-', 'eu', 'ensaio']],
		['me lembra de ir ao banco amanhã', ['Ir ao banco', 'amanhã', 'eu', '-']],
		['me lembra de pôr gelo no isopor', ['Pôr gelo no isopor', '-', 'eu', '-']],
		['pede pro Fulano ir buscar o bolo', ['Ir buscar o bolo', '-', 'Fulano de Tal', '-']]
	])('%s', (texto, esperado) => {
		expect(tarefa(texto)).toEqual(esperado);
	});

	it('"tarefa do som: feita" é uma que acabou', () => {
		expect(ler('tarefa do som: feita')[0]).toMatchObject({ acao: 'concluir', palavras: ['som'] });
	});

	it('o dia e o encontro do título ficam nele, e viram sugestão', () => {
		expect(tarefa('nova tarefa comprar pão para o café de domingo')).toEqual([
			'Comprar pão para o café de domingo',
			'no domingo, 27/12',
			'-',
			'-'
		]);
		expect(tarefa('cria uma tarefa: levar o som para o PG')).toEqual([
			'Levar o som para o PG',
			'-',
			'-',
			'pg'
		]);
	});

	it.each(['me lembra do versículo', 'me lembra quem vai', 'me lembra o que combinamos'])(
		'lembrar também é contar de novo: %s',
		(texto) => {
			expect(ler(texto)).toEqual([]);
		}
	);
});

describe('escalar alguém', () => {
	const escalar = (texto: string) => {
		const p = ler(texto).find((x) => x.acao === 'escalar');
		if (!p) return undefined;
		const quem = p.quem && (p.quem.eu ? 'eu' : p.quem.ids.join('|') || `"${p.quem.nome}"`);
		return [quem || '-', citado(p) || '-'];
	};

	it.each([
		['coloca o Fulano na dinâmica do PG', ['Fulano de Tal', 'pg +dinamica']],
		['escala a Beltrana Lima no louvor de sábado', ['Beltrana Lima', 'no sábado, 26/12 +louvor']],
		['escala a Beltrana para a recepção', ['Beltrana Lima|Beltrana Souza', '+recepcao']],
		['me coloca no louvor', ['eu', '+louvor']],
		['pode me escalar na recepção do culto?', ['eu', 'culto +recepcao']],
		['escala o Zé da Silva na recepção do culto', ['"Zé da Silva"', 'culto +recepcao']],
		['Colocar alguém na escala', ['-', '-']],
		['escalar alguém para a dinâmica do PG', ['-', 'pg +dinamica']],
		['me coloca para servir no PG', ['eu', 'pg']],
		['coloca meu nome na escala do PG', ['eu', 'pg']]
	])('%s', (texto, esperado) => {
		expect(escalar(texto)).toEqual(esperado);
	});

	it('dois nomes: um de cada vez', () => {
		const p = ler('escala o Fulano e a Beltrana Lima na recepção do PG')[0];
		expect(p).toMatchObject({ acao: 'escalar', quem: { ids: ['Fulano de Tal'] }, mais: true });
		expect(citado(p!)).toBe('pg +recepcao');
	});

	it('"me coloca no PG" é presença', () => {
		expect(ler('me coloca no PG de sábado')[0]).toMatchObject({ acao: 'presenca', opcao: 'vou' });
	});
});

describe('marcar encontro', () => {
	const marcar = (texto: string) => {
		const p = ler(texto)[0];
		if (p?.acao !== 'encontro') return p?.acao;
		const { titulo, dia, hora, fim, local } = p;
		const h = hora && ('hora' in hora ? hora.hora : `? ${hora.duvida}`);
		return [p.tipo ?? '-', titulo || '-', dia?.rotulo ?? '-', h ?? '-', fim ?? '-', local || '-'];
	};

	it.each([
		[
			'marca um PG sexta às 19h30 na casa do Fulano',
			['pg', 'PG', 'na sexta, 25/12', '19:30', '-', 'Casa do Fulano']
		],
		[
			'cria um encontro noite de jogos dia 30 às 20h',
			['-', 'Noite de jogos', 'na quarta, 30/12', '20:00', '-', '-']
		],
		['Marcar um encontro', ['-', '-', '-', '-', '-', '-']],
		['agenda um culto domingo às 7', ['culto', 'Culto', 'no domingo, 27/12', '? 7h', '-', '-']],
		[
			'agenda uma reunião de líderes amanhã das 19h às 21h',
			['reuniao', 'Reunião de líderes', 'amanhã', '19:00', '21:00', '-']
		],
		// Depois da noite, "5h" só pode ser de manhã. Depois do almoço, não dá para saber.
		[
			'marca uma vigília sexta das 22h às 5h',
			['vigilia', 'Vigília', 'na sexta, 25/12', '22:00', '05:00', '-']
		],
		[
			'marca uma vigília sexta das 22h às 6h30 da manhã na sede',
			['vigilia', 'Vigília', 'na sexta, 25/12', '22:00', '06:30', 'Sede']
		],
		[
			'agenda uma reunião amanhã das 14h às 5h',
			['reuniao', 'Reunião', 'amanhã', '14:00', '-', '-']
		],
		[
			'marca um PG de oração no salão da igreja, sábado, 19:30',
			['pg', 'PG de oração', 'no sábado, 26/12', '19:30', '-', 'Salão da igreja']
		],
		[
			'marca um PG sexta: estudo de Mateus 22:37',
			['pg', 'Estudo de Mateus 22:37', 'na sexta, 25/12', '-', '-', '-']
		],
		['marca o próximo PG para sexta às 19h30', ['pg', 'PG', 'na sexta, 25/12', '19:30', '-', '-']],
		['põe na agenda um PG terça', ['pg', 'PG', 'na terça, 29/12', '-', '-', '-']],
		[
			'coloca um culto na agenda domingo às 18h',
			['culto', 'Culto', 'no domingo, 27/12', '18:00', '-', '-']
		],
		[
			'marca um futebol sábado às 16h na quadra',
			['futebol', 'Futebol', 'no sábado, 26/12', '16:00', '-', 'Quadra']
		],
		['marca futebol sábado às 16h', ['futebol', 'Futebol', 'no sábado, 26/12', '16:00', '-', '-']],
		['bora marcar um churrasco', ['churrasco', 'Churrasco', '-', '-', '-', '-']],
		['marca um PG para o dia 10 às 20h', ['pg', 'PG', 'no domingo, 10/01', '20:00', '-', '-']],
		['marca um PG no feriado às 19h', ['pg', 'PG', 'na sexta, 25/12 (Natal)', '19:00', '-', '-']],
		[
			'marca um culto no Natal às 10h na sede',
			['culto', 'Culto', 'na sexta, 25/12 (Natal)', '10:00', '-', 'Sede']
		],
		[
			'marca um culto na Páscoa às 9h',
			['culto', 'Culto', 'no domingo, 28/03 (Páscoa)', '09:00', '-', '-']
		],
		[
			'marca um PG na sexta-feira santa às 19h',
			['pg', 'PG', 'na sexta, 26/03 (Paixão de Cristo)', '19:00', '-', '-']
		],
		// O Carnaval são vários dias: quem marca escolhe.
		['marca um retiro no Carnaval', ['retiro', 'Retiro', '-', '-', '-', '-']],
		[
			'marca um culto de Natal dia 24 às 19h',
			['culto', 'Culto de Natal', 'na quinta, 24/12', '19:00', '-', '-']
		],
		[
			'coloca na agenda: culto domingo às 18h',
			['culto', 'Culto', 'no domingo, 27/12', '18:00', '-', '-']
		],
		['marca aí: PG sábado às 19h', ['pg', 'PG', 'no sábado, 26/12', '19:00', '-', '-']]
	])('%s', (texto, esperado) => {
		expect(marcar(texto)).toEqual(esperado);
	});
});

describe('o que ele ainda não faz', () => {
	it.each([
		['cancela o PG de sábado', 'encontro', 'pg no sábado, 26/12'],
		['adia o culto para domingo', 'encontro', 'culto'],
		['muda o horário do PG para 20h', 'encontro', 'pg'],
		['apaga a tarefa do som', 'tarefa', ''],
		['troca o Fulano pela Beltrana na dinâmica do PG', 'escala', 'pg'],
		['tira o Fulano da escala', 'escala', ''],
		['manda um aviso para todo mundo', 'aviso', ''],
		['lança uma despesa de 50 reais', 'dinheiro', ''],
		['cadastra um visitante', 'pessoa', ''],
		['confirma a presença do Fulano no PG', 'presenca', 'pg'],
		['confirma que o Fulano vai no PG', 'presenca', 'pg'],
		['confirma o Fulano no PG', 'presenca', 'pg'],
		['faz a chamada do PG', 'chamada', 'pg'],
		['muda minha senha', 'conta', ''],
		['cria um grupo novo chamado Águias', 'subgrupo', ''],
		['cria um subgrupo de louvor', 'subgrupo', ''],
		['aprova o pedido de acesso do Fulano', 'acesso', ''],
		['posta as fotos do PG nos momentos', 'fotos', 'pg'],
		['coloca um vídeo do culto', 'fotos', 'culto'],
		['me mostra as fotos do culto', 'fotos', 'culto'],
		['dá um troféu para o Fulano', 'trofeu', ''],
		['dá um emblema para o Fulano', 'emblema', ''],
		['entrega o emblema Mão estendida para a Beltrana', 'emblema', ''],
		['cria um emblema do louvor', 'emblema', ''],
		['ativa as notificações para mim', 'alertas', ''],
		['desliga os alertas', 'alertas', ''],
		['troca o tema do app para escuro', 'aparencia', ''],
		['coloca no modo escuro', 'aparencia', ''],
		['manda um convite do culto para a minha amiga', 'convite', 'culto'],
		['convida a Beltrana para o PG', 'convite', 'pg'],
		['avisa o Fulano por mim', 'recado', ''],
		['agora avisa a Beltrana também, por favor', 'recado', ''],
		['manda uma mensagem para o Fulano', 'recado', ''],
		['liga para o Fulano e fala que o PG mudou', 'recado', ''],
		['me troca com o Fulano na escala', 'escala', '']
	])('%s', (texto, oque, encontro) => {
		const p = ler(texto)[0];
		expect([p?.acao, p?.acao === 'nao_faz' && p.oque]).toEqual(['nao_faz', oque]);
		expect(
			p!.l.tipos.join() + (oque === 'encontro' && p!.l.periodo ? ` ${p!.l.periodo.rotulo}` : '')
		).toContain(encontro.split(' ')[0]);
	});
});

describe('não é pedido', () => {
	it.each([
		'eu vou no PG?',
		'posso servir no sábado?',
		'posso levar um amigo no PG?',
		'terminei a tarefa do som?',
		'vou orar por isso',
		'vou bem, e você?',
		'vou pensar',
		'estou cansado',
		'fui convidado para um casamento',
		'eu e minha esposa brigamos',
		'manda um abraço para o Fulano',
		'vou pregar no culto, me dá ideias?',
		'vou fazer uma prova sábado, ora por mim',
		'não vou desistir',
		'não posso mais viver assim',
		'como eu crio um evento?',
		'como confirmo minha presença?',
		'onde eu marco um encontro?',
		'quem vai no PG?',
		'quem está na escala?',
		'escala do PG de sábado',
		'escala de sábado',
		'agenda da semana',
		'minhas tarefas',
		'tarefas do PG',
		'cria uma oração para o culto',
		'cria um convite para o PG',
		'escreve um aviso sobre o PG de sábado',
		'me ajuda a preparar o PG de sábado',
		'me coloca em oração',
		'me coloca na lista de oração',
		'cria um grupo no WhatsApp com a turma do PG',
		'cria um grupo de perguntas sobre João 3',
		'troca o tema do estudo por amizade',
		'coloca uma foto bonita nesse convite',
		'chama a atenção para o que João 3 diz',
		'escreve um convite do culto para a minha amiga',
		'confirma pra mim se o culto é sábado',
		'marca de roupa cristã',
		'abre o PG da semana',
		'cria um jogo para o PG',
		'marca um horário com o pastor sexta às 15h',
		'marca uma passagem sobre fé para domingo',
		'tá confirmado o PG de sábado',
		'mudei de ideia, não vou mais viajar',
		'fico de fora das conversas da escola',
		'vou chegar às 20h em casa',
		'alguém pode orar por mim?',
		'alguém pode me ajudar com um versículo?',
		'anota o pedido de oração da minha mãe',
		'anota o pedido de oração: minha mãe vai operar',
		'tarefas do PG: quem faz o quê?',
		'me troca essa oração por outra',
		'me substitui essa palavra por outra',
		'um substituto para Judas foi escolhido?',
		'me lembra de por que Jesus chorou',
		'me lembra que Deus me ama',
		'me lembra que Deus tem um plano para mim',
		'me lembra que eu tenho valor',
		'quero marcar um encontro com Deus',
		'coloca na agenda do celular',
		'Abrir encontro',
		'obrigado!',
		'oi, tudo bem?',
		'João 3:16',
		'qual a diferença entre PG e culto?'
	])('%s', (texto) => {
		const lidas = ler(texto, { naPagina: false });
		// Palavra que não é de encontro nenhum: quem confere é o banco, e ele não acha.
		const estranhas = lidas.every((x) => x.l.sobra.length > 0 && x.acao !== 'tarefa');
		expect(lidas.length === 0 || estranhas, JSON.stringify(lidas)).toBe(true);
	});

	it('mensagem longa é assunto de conversa', () => {
		expect(ler(`vou no PG. ${'Quero contar como foi a minha semana. '.repeat(15)}`)).toEqual([]);
	});
});
