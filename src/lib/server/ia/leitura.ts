/**
 * Entende a pergunta sem modelo de linguagem: o assunto, o período e os filtros.
 *
 * A regra é tirar da frase o que o app reconhece, expressão por expressão. Se não sobra nenhuma
 * palavra, a pergunta é de dados e o banco responde na hora, com o número exato. Se sobra
 * (`sobra`), o app não entendeu tudo: quem responde confere se a palavra é o título de um
 * encontro ou uma função, e o que ninguém reconhece fica para a pergunta aberta.
 *
 * Puro: sem banco e sem rede.
 */
import { NOME_DE_FERIADO } from './feriados-citados';
import { Frase, normalizar, raiz, re } from './frase';
import {
	ESTE,
	NO_FERIADO_CITADO,
	ehUmDia,
	deHojeEmDiante,
	lerAno,
	lerPeriodo,
	numeroDoDia,
	periodoDoFeriado,
	type Periodo
} from './periodos';

export const ASSUNTOS = [
	'relogio',
	'telas',
	'semana',
	'agenda',
	'feriados',
	'escalas',
	'confirmacoes',
	'tarefas',
	'frequencia',
	'atencao',
	'financeiro',
	'pessoas',
	'aniversarios'
] as const;
export type Assunto = (typeof ASSUNTOS)[number];

export type Leitura = {
	assuntos: Assunto[];
	/** Palavras de encontro com nome próprio ("pg", "culto"): filtram pelo tipo ou pelo título. */
	tipos: string[];
	/** Estágios citados ("visitante", "membro"), quando a pergunta é sobre pessoas. */
	estagios: string[];
	/** Telas citadas em "como vejo…", "onde mudo…". */
	telas: string[];
	/** Feriados citados ("carnaval"), "ponto facultativo" ou "local", que é o do estado e da cidade. */
	feriados: string[];
	periodo: Periodo | null;
	/** A pergunta é sobre a própria pessoa ("minhas", "estou", "eu"). */
	minhas: boolean;
	quem: boolean;
	quantos: boolean;
	/** Um encontro só: "o próximo", "quando", "que horas", "onde". */
	um: boolean;
	/** "quando", "que horas", "onde": pergunta do encontro, não de quem vai. */
	quando: boolean;
	proximo: boolean;
	ultimo: boolean;
	/** O verbo olha para trás: "quando foi o retiro?". */
	passado: boolean;
	atrasadas: boolean;
	/** "quem não respondeu". */
	semResposta: boolean;
	/** "falta alguém na escala". */
	faltaGente: boolean;
	/** "quem não vai", "quem não pode". */
	naoVai: boolean;
	/** "quem faltou", "quantas faltas": o contrário de quem veio. */
	faltas: boolean;
	/** "quem é o responsável", "quem organiza". */
	responsavel: boolean;
	/** "despesa para aprovar". */
	aprovar: boolean;
	/** Dinheiro: "saldo", "caixa"; o que entrou ou o que saiu; a contribuição mensal. */
	saldo: boolean;
	movimento: 'entrou' | 'saiu' | null;
	contribuicao: boolean;
	/** "Meu saldo", "minha contribuição": o dinheiro da pessoa, não o da equipe. */
	meuDinheiro: boolean;
	/** Do encontro da página aberta, se ele tiver as palavras da pergunta. */
	daTela: boolean;
	/** "Neste encontro", "esse PG". */
	este: boolean;
	/** Palavras que o app não reconheceu, no singular e sem acento. */
	sobra: string[];
	/** Outra leitura possível, para quando esta não tiver resposta. */
	senao: Leitura | null;
	/** `senao` só vale se esta pergunta, a de antes, teve resposta. */
	seRespondida: Leitura | null;
};

// ---------------------------------------------------------------------------
// Palavras
// ---------------------------------------------------------------------------

/** Palavras que só ligam a frase ou pedem a resposta: não mudam o que foi perguntado. */
const LIGACAO = new Set(
	(
		'a as o os um uma uns umas de da do das dos dai em na no nas nos num numa para pra pro pras pros ' +
		'por pelo pela pelos pelas com e ou que q qual quais se ate ao aos ' +
		'sao era ser sera serao esta estao estamos ta tao fica ficam ficou ' +
		'tem temos teve tivemos tera teremos ha havera haver houve ter vai vao vamos vou foi foram ' +
		'ja ainda agora ai la aqui so tambem mais mesmo entao pf pfv favor gentileza ' +
		'voce vc me nos gente nosso nossa nossos nossas ' +
		'pode poderia consegue sabe sabes saber ver mostrar mostra mostre dizer diz diga ' +
		'fala fale falar lista liste listar informar informa informe cade ' +
		'oi ola opa bom boa bem tudo dia dias manha tarde noite obrigado obrigada valeu ' +
		'algum alguma alguns algumas alguem ninguem nada algo coisa coisas todo toda todos todas cada ' +
		'marcado marcada marcados marcadas agendado agendada previsto prevista programado programada ' +
		'acontece acontecem acontecer acontecendo rola rolar rolando ' +
		'comeca comecar inicia termina terminar acaba acabar ' +
		'hora horas horario horarios data datas local lugar endereco ' +
		'equipe time eagles igreja aberto aberta abertos abertas atual atuais total totais numero quantidade valor ' +
		'vez vezes nome nomes'
	).split(' ')
);

/** O que a pergunta diz além do que o app já tirou dela, no singular. */
const queSobrou = (frase: Frase) =>
	frase
		.resto()
		.filter((p) => !LIGACAO.has(p))
		.map(raiz);

const AGRADECE = /^(?:obrigad[oa]|brigad[oa]|obg|valeu|vlw)$/;
const CUMPRIMENTA = /^(?:oi+e*|ola|opa|ei|hey|alo|salve|fala|paz)$/;
const HORA_DE_CUMPRIMENTAR =
	/\bbom dia\b|\bboa (?:tarde|noite)\b|\be ai\b|^tudo (?:bem|bom|certo|joia)$/;
/** O que acompanha um cumprimento ou um agradecimento sem perguntar nada. */
const CORTESIA = new Set(
	(
		'bom boa dia tarde noite e ai a do senhor graca tudo bem certo joia beleza blz como vai voce vc ' +
		'esta ta com muito mesmo demais por pela pelo ajuda gente pessoal'
	).split(' ')
);

/** "Oi, tudo bem?" e "Muito obrigado pela ajuda!"; `null` se a mensagem diz mais alguma coisa. */
export function gentileza(texto: string): 'cumprimento' | 'agradecimento' | null {
	const t = normalizar(texto);
	const palavras = t.split(' ');
	const agradece = palavras.some((p) => AGRADECE.test(p));
	if (!agradece && !HORA_DE_CUMPRIMENTAR.test(t) && !palavras.some((p) => CUMPRIMENTA.test(p))) {
		return null;
	}
	const soIsso = palavras.every((p) => CORTESIA.has(p) || AGRADECE.test(p) || CUMPRIMENTA.test(p));
	return soIsso ? (agradece ? 'agradecimento' : 'cumprimento') : null;
}

// ---------------------------------------------------------------------------
// Assuntos
// ---------------------------------------------------------------------------

const VERBO_DE_TELA =
	'vejo|encontro|acho|abro|acesso|consulto|confiro|mudo|troco|altero|edito|atualizo';
const INFINITIVO_DE_TELA =
	'ver|encontrar|achar|abrir|acessar|consultar|conferir|mudar|trocar|alterar|editar|atualizar';

const COMO_VEJO = re(
	`(?:onde|como)(?: e)?(?: que)?(?: eu| a gente)? (?:${VERBO_DE_TELA})|` +
		`(?:onde|como)(?: e que)?(?: eu| a gente)? (?:faco|faz|posso|consigo|da)(?: para| pra)?(?: eu)? (?:${INFINITIVO_DE_TELA})`
);
const ONDE_FICA = re('(?:em que |qual )(?:tela|lugar do app)(?: fica| ficam| vejo)?|onde ficam?');

/** Palavras que só valem quando a pergunta é "como vejo…", "onde mudo…". */
const TELAS: Array<[RegExp, string]> = [
	[re('senhas?'), '/conta/senha'],
	[re('aparelhos?|sessoes|dispositivos?'), '/conta/sessoes'],
	[
		re('fotos?(?: de perfil)?|perfil|telefone|celular|cadastro|(?:meus )?dados|email|e mail'),
		'/perfil'
	],
	[re('avisos?|comunicados?|mensagens'), '/comunicacao'],
	[re('subgrupos?|grupos?'), '/grupos'],
	[
		re(
			'hall da fama|hall(?: dos lideres)?|mural(?: d[eo]s? lider(?:es)?)?|' +
				'(?:quem|lideres que) ja lider(?:ou|aram)(?: a equipe)?|trofeus?|premios?|premiacao|awards'
		),
		'/hall-da-fama'
	],
	[re('emblemas?|badges?|medalhas?|insignias?|conquistas?'), '/emblemas'],
	[re('draft|times'), '/draft'],
	[re('feriad(?:os?|ao|oes)|pontos? facultativos?'), '/eventos']
];

type Regra = { assunto: Assunto; expressao: RegExp };

/** Dizem o assunto sozinhas. A ordem importa: a expressão longa vem antes da palavra solta. */
const FORTES: Regra[] = [
	{
		assunto: 'tarefas',
		expressao: re(
			'(?:o que )?(?:eu )?(?:tenho|tem|temos|preciso|precisamos|falta)(?: que| de| pra| para)? fazer|a fazer|tarefas?|pendencias?|prazos?|combinados?|vencem?|vencendo'
		)
	},
	{
		assunto: 'semana',
		expressao: re(
			'(?:como (?:esta|ta|vai|fica) )?(?:a )?minha (?:semana|agenda)|meus compromissos|(?:o )?que (?:e que )?(?:eu )?tenho'
		)
	},
	{
		assunto: 'aniversarios',
		expressao: re('(?:faz|fazem) (?:anos|aniversario)|aniversariantes?|aniversarios?|niver')
	},
	{
		assunto: 'escalas',
		expressao: re(
			'escalas?|escalad[oa]s?|servir|sirvo|serve|servem|servindo|servi|serviu|serviram|servimos|funcao|funcoes|responsabilidades?'
		)
	},
	{
		assunto: 'financeiro',
		expressao: re(
			'saldos?|caixa|dinheiro|gastos?|gastamos|gastou|gastaram|despesas?|arrecad[a-z]+|financeiro|financas|receitas?|' +
				'em conta|contribuicao|contribuicoes|contribui|contribuiu|contribuiram|contribuimos|(?:ja )?entrou|(?:ja )?saiu|entradas?|saidas?|' +
				'recebemos|receberam|pagamos|paguei|pagou|pagaram|quanto (?:que )?(?:deu|rendeu)|rendeu|lucro|lucramos|prejuizo'
		)
	},
	{
		assunto: 'agenda',
		expressao: re(
			'agenda|calendario|programacao|compromissos?|atividades?|e (?:os |meus )?(?:proximos )?(?:encontros|eventos)'
		)
	}
];

/**
 * Quem precisa de cuidado, sempre perguntado sobre os outros. "Estou afastado" e "preciso de
 * atenção" são desabafo de quem escreve: ficam para a conversa, nunca viram lista de gente.
 */
const QUEM_ACOMPANHAR = re(
	'quem (?:e que )?(?:eu |a gente |nos )?(?:precisa|precisam|preciso|precisamos|esta precisando|devo|devia|deveria|deve|posso|vale(?: a pena)?)' +
		'(?: de| da)? (?:atencao|acompanhamento|cuidado|visita|acompanhar|procurar|visitar|cuidar)'
);
const SUMIDOS = re('sumid[oa]s?|sumiu|sumiram|afastad[oa]s?|afastou|afastaram');

/** "Que horas é o PG?" é do encontro; só a frase que acaba aí pergunta a hora de agora. */
const RELOGIO = re(
	'(?:que|qual) (?:dia|data) (?:e|eh) hoje|hoje e que dia|que horas (?:sao|e) agora|que horas sao(?= $)'
);
/** Falando de um encontro, é a hora dele. */
const QUE_HORAS_E = re('que horas e(?= $)');
/** "O que é o PG?" pede explicação. "O que é que tem hoje?", não. */
const DEFINICAO = re(
	'o que (?:(?:e|sao)(?! que)|significam?|quer dizer)|(?:para|pra) que (?:serve|servem)'
);
/** "Me escala no louvor" pede para o app fazer, e ele só responde. */
const PEDE_ACAO = re('me (?:escala|escale|coloca|coloque|poe|bota|tira|tire|inscreve|inscreva)');
const CONTAGEM = re(
	'(?:quant[oa]s? (?:dias |semanas |tempo )?)?faltam?(?: muito| quantos? (?:dias|semanas)| quanto)? (?:para|pra|pro|ate)(?! fazer| responder| confirmar)'
);
/** Sem dizer para o quê: só vale quando se fala de um encontro. */
const QUANTO_FALTA = re(
	'(?:quanto(?: tempo)?|quantos dias|quantas semanas) faltam?(?= $)|faltam? (?:quantos dias|quantas semanas|quanto(?: tempo)?|muito)(?= $)'
);
const RESPONSAVEL = re(
	'responsavel|responsaveis|organiza|organizam|organizando|organizador|coordena|coordenando'
);
const APROVAR = re('aprovar|aprovacao|aprovacoes|aprovad[oa]s?');

/** Quem respondeu, quem falta: só são o assunto quando nada mais é ("não respondeu a escala"). */
const A_PRESENCA = '(?: (?:a |minha )?presencas?)?';
const NAO_RESPONDEU = re(
	`(?:(?:ainda )?nao (?:respondeu|responderam|confirmou|confirmaram)|faltam? (?:responder|confirmar)|sem (?:responder|confirmar|resposta))${A_PRESENCA}`
);
const FALTA_GENTE = re('falta(?:m|ndo)? (?:alguem|gente|pessoas?)');
const NAO_VAI = re('nao (?:vai|vao|pode|podem|poderao|podera|vem|vira|virao)(?: ir| vir)?');
const CONFIRMACOES = re(
	`(?:confirmou|confirmaram|confirmei|confirmad[oa]s?|confirmacao|confirmacoes|respondeu|responderam|respondi)${A_PRESENCA}|rsvp`
);
const FREQUENCIA = re(
	'listas? de presencas?|frequencias?|presencas?|faltas?|faltei|faltou|faltaram|vim|veio|vieram|compareceu|compareceram|presentes?|chamadas?|participei|participou|participaram|assiduidade'
);
/** "Quem mais vai?" pergunta o mesmo que "quem vai?". */
const QUEM_MAIS = re('(?<= quem )mais');
const QUEM_VAI = re(
	'quem (?:e que )?(?:ja )?(?:vai|vao|vem)|quant[oa]s?(?: pessoas)? (?:vai|vao|vem|irao)'
);
const ALGUEM_VAI = re('(?:vai|vao|vem)(?= $)');
const QUANTOS_SOMOS = re('quant[oa]s (?:nos )?somos');
const ATRASADAS = re('atrasad[oa]s?|vencid[oa]s?|(?:em )?atraso');
const DEVENDO = re('devendo');
const PENDENTES = re('pendentes?');
const ESTAGIOS = re('membros?|visitantes?|recorrentes?|integrantes?|conselheiros?|lideres');
const PESSOAS = re('pessoas?|gente|participantes?');

/** Encontros com nome próprio filtram pelo tipo ou pelo título; os genéricos, não. */
export const COM_NOME =
	'pgs?|cultos?|retiros?|reuniao|reunioes|ensaios?|acampamentos?|vigilias?|confraternizac[a-z]+|outsides?|conferencias?|congressos?';
export const SEM_NOME = 'encontros?|eventos?';
const TIPOS_DE_ENCONTRO = re(COM_NOME);
const ENCONTRO = re(SEM_NOME);
const ESTE_ENCONTRO = re(`${ESTE}(?= (?:${COM_NOME}|${SEM_NOME}) )`);
/** "O PG", "no encontro": um só, e quem pergunta sabe qual é. */
const O_ENCONTRO = re(`(?:[oa]|[nd][oa]|ao|pel[oa]|pr[oa]) (?:${COM_NOME}|${SEM_NOME})`);

const PRIMEIRA_PESSOA = re('minhas?|meus?|eu|estou|to|tenho|mim');
const MEU_DINHEIRO =
	/\b(?:meus?|minhas?) (?:saldos?|caixa|dinheiro|financeiro|despesas?|gastos?|entradas?|saidas?)\b/;
const DE_ENCONTRO: ReadonlySet<Assunto> = new Set(['agenda', 'escalas', 'confirmacoes']);
/** Quem veio ou faltou num encontro, e não a frequência da equipe ou a da própria pessoa. */
const deChamada = (l: Leitura) => (l.quem || l.quantos) && !l.minhas;
/** Só faz sentido sobre um encontro: "quem vai?", "quem veio?", "que horas?". */
const pedeUmEncontro = (l: Leitura) =>
	l.assuntos.length > 0 &&
	l.assuntos.every(
		(a) =>
			a === 'confirmacoes' ||
			(a === 'agenda' && (l.um || l.responsavel)) ||
			(a === 'escalas' && !l.minhas) ||
			(a === 'frequencia' && deChamada(l))
	);
/** A pergunta, se ela fala de encontro: "e quem vai?" continua no mesmo. */
const deEncontro = (l: Leitura | null): Leitura | null =>
	l !== null &&
	l.assuntos.length > 0 &&
	l.assuntos.every((a) => DE_ENCONTRO.has(a) || (a === 'frequencia' && deChamada(l)))
		? l
		: null;
const NA_PRIMEIRA_PESSOA =
	/\b(?:sirvo|servi|vim|faltei|participei|confirmei|respondi|paguei|(?:tenho|preciso)(?: que| de| pra| para)? fazer)\b/;
/** "Eu quero saber…" fala de quem pergunta, não do que é perguntado. */
const PEDIDO = re(
	'(?:eu )?(?:quero|queria|gostaria|preciso)(?: de)? (?:saber|ver)|(?:eu )?(?:quero|queria)(?= (?:a|as|o|os|minhas?|meus?) )|(?:me )?(?:mostra|mostre|diz|diga|fala|fale|lista|liste)(?: pra mim)?|me confirm[ae](?= (?:[oa]s?|se|que|quando|onde|qual) )'
);

/** Perguntas que olham para trás: "em janeiro" é o que já passou. */
const OLHAM_PARA_TRAS: ReadonlySet<Assunto> = new Set(['frequencia', 'financeiro']);
const VERBO_NO_PASSADO = re(
	'foi|foram|teve|tivemos|aconteceu|aconteceram|rolou|houve|fizemos|servi|serviu|serviram|servimos'
);

function lerDinheiro(citado: string): Pick<Leitura, 'saldo' | 'movimento' | 'contribuicao'> {
	const entrou = /arrecad|receita|entr|receb/.test(citado);
	const saiu = /gast|despesa|sai|\bpag/.test(citado);
	const contribuicao = /contribui/.test(citado);
	return {
		saldo: /saldo|caixa|dinheiro|em conta/.test(citado),
		movimento: entrou === saiu || contribuicao ? null : entrou ? 'entrou' : 'saiu',
		contribuicao
	};
}

/** Não é palavra de título nenhum: a pergunta fica para a conversa. */
const SEM_RESPOSTA_PRONTA = '?';

/** Listas novas a cada pergunta: compartilhadas, uma pergunta deixaria rastro na outra. */
const vazia = (): Leitura => ({
	assuntos: [],
	tipos: [],
	estagios: [],
	telas: [],
	feriados: [],
	periodo: null,
	minhas: false,
	quem: false,
	quantos: false,
	um: false,
	quando: false,
	proximo: false,
	ultimo: false,
	passado: false,
	atrasadas: false,
	semResposta: false,
	faltaGente: false,
	naoVai: false,
	faltas: false,
	responsavel: false,
	aprovar: false,
	saldo: false,
	movimento: null,
	contribuicao: false,
	meuDinheiro: false,
	daTela: false,
	este: false,
	sobra: [],
	senao: null,
	seRespondida: null
});

// ---------------------------------------------------------------------------
// Feriados
// ---------------------------------------------------------------------------

const FERIADO = re(
	'feriad(?:os?|ao|oes)(?: (?:naciona|federa)(?:l|is))?|pontos? facultativos?(?: federa(?:l|is))?'
);
const FERIADO_CITADO = re(NOME_DE_FERIADO);
/** O app só tem os nacionais, e a resposta diz isso. */
const DO_LUGAR = re(
	'(?:municipa|estadua)(?:l|is)|(?:aqui )?[dn][oa] (?:(?:minha|nossa) )?(?:cidade|estado|municipio|regiao)'
);
const PEDE_A_DATA = re(
	'quando|(?:em )?(?:que|qual)(?: e)?(?: o)? dia(?: da semana)?|dia da semana|cai|caem|cair|caiu|caira|calendario'
);

/**
 * A pergunta inteira é sobre feriado: "quando é o próximo?", "tem em abril?", "que dia cai o
 * Carnaval?". Se sobra uma palavra, ela é de outra coisa: "quando é a ceia de Natal?".
 */
function lerFeriado(texto: string, agora: Date, anterior: Leitura | null): Leitura | null {
	const frase = new Frase(texto);
	if ([DEFINICAO, COMO_VEJO, ONDE_FICA].some((x) => frase.tem(x))) return null;
	const ultimo = frase.tirarTodas(re('ultim[oa]s?|passad[oa]s?')).length > 0;
	const passado = ultimo || frase.tem(VERBO_NO_PASSADO);
	const porque = frase.tirar(re('por ?que')) !== null;
	frase.tirarTodas(PEDIDO);
	frase.tirar(CONTAGEM);
	frase.tirarTodas(PEDE_A_DATA);

	const aindaVem = frase.tirarTodas(re('ainda|faltam?|restam?')).length > 0;

	const ano = lerAno(frase);
	const lido = lerPeriodo(frase, { hoje: numeroDoDia(agora), agora, passado });
	if (lido === 'conflito' || (ano && lido)) return null;
	const inteiro = ano ?? lido;
	const periodo = inteiro && aindaVem ? deHojeEmDiante(inteiro, agora) : inteiro;

	const ditos = frase.tirarTodas(FERIADO);
	// "O que tem no Natal?" pergunta dos encontros daquele dia.
	if (ditos.length === 0 && frase.tem(NO_FERIADO_CITADO)) return null;
	const citados = frase.tirarTodas(FERIADO_CITADO);
	if (ditos.length > 0 && frase.tirarTodas(DO_LUGAR).length > 0) citados.push('local');
	const quantos = frase.tirarTodas(re('quant[oa]s?')).length > 0;
	const plural = frase.tirarTodas(re('proxim[oa]s')).length > 0 || ditos.some((d) => /s\b/.test(d));
	frase.tirarTodas(re('proxim[oa]'));
	if (queSobrou(frase).length > 0) return null;

	if (ditos.length + citados.length === 0) {
		// "E em 2028?", depois de perguntar do Carnaval.
		return ano && anterior?.assuntos.join() === 'feriados' ? { ...anterior, periodo } : null;
	}
	// "Por que sexta é feriado?" se responde com o nome dele.
	if (porque && !(periodo && ehUmDia(periodo))) return null;
	if (citados.length === 0 && ditos.every((d) => d.startsWith('ponto'))) {
		citados.push('ponto facultativo');
	}
	return {
		...vazia(),
		assuntos: ['feriados'],
		feriados: citados,
		periodo,
		um: !plural && !quantos && !periodo,
		quantos,
		ultimo,
		passado
	};
}

export type Contexto = {
	/** A leitura da mensagem de antes, para "e na semana que vem?". */
	anterior?: Leitura | null;
	/** O encontro de que se fala: o da pergunta de antes ou o da página aberta. */
	foco?: Leitura | null;
	/** Continuação da mesma mensagem: "… e quem vai?". */
	naMesmaFrase?: boolean;
	/** Feita com a página de um encontro aberta: sem dizer qual, a pergunta é do foco. */
	naPagina?: boolean;
};

/** O foco de quem está na página de um encontro e ainda não falou de outro. */
export const naPaginaDoEncontro = (): Contexto => ({
	foco: { ...vazia(), assuntos: ['agenda'], um: true, daTela: true },
	naPagina: true
});

/** Lê uma pergunta. */
export function ler(texto: string, agora: Date, contexto: Contexto = {}): Leitura {
	const { anterior = null, naMesmaFrase = false, naPagina = false } = contexto;
	const deFeriado = lerFeriado(texto, agora, anterior);
	if (deFeriado) return deFeriado;
	const foco = contexto.foco === undefined ? deEncontro(anterior) : contexto.foco;
	const frase = new Frase(texto);
	const continua = naMesmaFrase || frase.tem(/^ e /);
	const assuntos = new Set<Assunto>();
	const l = vazia();
	const sobra: string[] = [];

	// "Por que" e "o que é" pedem explicação, não dado.
	if (frase.tirarTodas(re('por ?que|porque')).length > 0) sobra.push('porque');
	if (frase.tirar(RELOGIO) || (!foco && frase.tirar(QUE_HORAS_E)))
		return { ...l, assuntos: ['relogio'], sobra: queSobrou(frase) };
	if (frase.tirar(DEFINICAO)) sobra.push('definicao');
	if (frase.tirar(PEDE_ACAO)) sobra.push('acao');
	l.passado = frase.tem(VERBO_NO_PASSADO);
	frase.tirarTodas(PEDIDO);
	frase.tirar(QUEM_MAIS);
	const contagem =
		frase.tirar(CONTAGEM) !== null || (foco !== null && frase.tirar(QUANTO_FALTA) !== null);

	const comoVejo = frase.tirar(COMO_VEJO) !== null;
	const ondeFica = frase.tirar(ONDE_FICA) !== null;
	if (comoVejo || ondeFica) {
		for (const [expressao, tela] of TELAS) if (frase.tirar(expressao)) l.telas.push(tela);
	}

	// O assunto primeiro: ele diz se "em janeiro" é o que passou ou o que vem.
	const fortes = new Set<Assunto>();
	for (const { assunto, expressao } of FORTES) {
		const achadas = frase.tirarTodas(expressao);
		if (achadas.length > 0) fortes.add(assunto);
		if (assunto === 'financeiro') Object.assign(l, lerDinheiro(achadas.join(' ')));
	}
	for (const a of fortes) assuntos.add(a);

	l.quem = frase.tirar(QUEM_ACOMPANHAR) !== null;
	if (l.quem) assuntos.add('atencao');
	for (const palavra of frase.tirarTodas(SUMIDOS)) {
		// No singular e sem "quem" nem "alguém", fala de uma pessoa só: é conversa.
		const deOutros = l.quem || frase.tem(re('quem|alguem')) || /[oa]s$|am$/.test(palavra);
		if (deOutros) assuntos.add('atencao');
		else sobra.push(raiz(palavra));
	}

	l.semResposta = frase.tirarTodas(NAO_RESPONDEU).length > 0;
	l.faltaGente = frase.tirarTodas(FALTA_GENTE).length > 0;
	l.naoVai = frase.tirarTodas(NAO_VAI).length > 0;
	const confirmacoes = frase.tirarTodas(CONFIRMACOES).length > 0;
	const quemVai = frase.tirar(QUEM_VAI)?.[0] ?? null;
	const daFrequencia = frase.tirarTodas(FREQUENCIA);
	if (daFrequencia.length > 0 && !confirmacoes) assuntos.add('frequencia');
	l.faltas = daFrequencia.some((p) => p.startsWith('falt'));

	const sentido = [...assuntos, ...(assuntos.size === 0 ? (anterior?.assuntos ?? []) : [])];
	const sobreQuando = {
		hoje: numeroDoDia(agora),
		agora,
		passado: l.passado || sentido.some((a) => OLHAM_PARA_TRAS.has(a))
	};
	const [noCitado] = frase.tirar(NO_FERIADO_CITADO) ?? [];
	const periodo = lerPeriodo(frase, sobreQuando);
	const doCitado = noCitado ? (periodoDoFeriado(noCitado, sobreQuando) ?? 'conflito') : null;
	if (periodo === 'conflito' || doCitado === 'conflito' || (periodo && doCitado)) {
		sobra.push('periodo');
	} else l.periodo = periodo ?? doCitado;

	l.este = frase.tirarTodas(ESTE_ENCONTRO).length > 0;
	const citaUm = l.este || frase.tem(O_ENCONTRO);
	l.tipos = frase.tirarTodas(TIPOS_DE_ENCONTRO).map(raiz);
	const temEncontro = frase.tirarTodas(ENCONTRO).length > 0 || l.tipos.length > 0;
	// "Os encontros da igreja" são os da equipe; o endereço e os membros da igreja, não.
	const daIgreja = !temEncontro && !fortes.has('agenda') && frase.tem(re('igreja'));
	if (daIgreja) sobra.push('igreja');
	const devendo = frase.tirarTodas(DEVENDO).length > 0;
	l.atrasadas = frase.tirarTodas(ATRASADAS).length > 0 || devendo;
	const pendentes = frase.tirarTodas(PENDENTES).length > 0;
	const estagios = frase.tirarTodas(ESTAGIOS).map(raiz);
	const somos = frase.tirar(QUANTOS_SOMOS) !== null;
	const pessoas = frase.tirarTodas(PESSOAS).length > 0;
	const responsavel = frase.tirarTodas(RESPONSAVEL);
	l.aprovar = frase.tirarTodas(APROVAR).length > 0;

	l.quem = frase.tirarTodas(re('quem')).length > 0 || l.quem || !!quemVai?.startsWith('quem');
	l.quantos =
		frase.tirarTodas(re('quant[oa]s?')).length > 0 || somos || !!quemVai?.startsWith('quant');
	const plural = frase.tirarTodas(re('proxim[oa]s')).length > 0;
	l.proximo = frase.tirarTodas(re('proxim[oa]')).length > 0;
	l.ultimo = frase.tirarTodas(re('ultim[oa]s?|anterior(?:es)?|passad[oa]')).length > 0;
	l.quando =
		frase.tirarTodas(
			re(
				'quando|(?:a )?que horas|que dia|qual (?:e )?(?:o )?dia|horario|endereco|local|lugar|data|onde'
			)
		).length > 0;
	l.um = !plural && (l.proximo || l.quando || contagem || (ondeFica && temEncontro));
	frase.tirarTodas(re('como (?:esta|estao|estamos|ta|foi|foram|anda|vai|ficou)'));
	l.minhas =
		frase.tirarTodas(PRIMEIRA_PESSOA).length > 0 ||
		NA_PRIMEIRA_PESSOA.test(normalizar(texto)) ||
		(!l.quem && /\bcontribui\b/.test(normalizar(texto)));

	/** "Onde?" e "quem vai?" sozinhos falam do encontro em foco. */
	let incompleta = false;
	// O que só é o assunto quando nada mais é.
	if (assuntos.size === 0) {
		const temQual = temEncontro || l.periodo !== null;
		const daEscala = continua && foco?.assuntos.includes('escalas');
		const jaFoi = l.passado || l.ultimo || (l.periodo !== null && l.periodo.ate <= agora);
		if (daEscala && !temEncontro && (l.semResposta || l.naoVai)) assuntos.add('escalas');
		else if (
			confirmacoes ||
			l.semResposta ||
			l.naoVai ||
			(quemVai && (temQual || (foco && !foco.assuntos.includes('frequencia'))))
		) {
			assuntos.add('confirmacoes');
			incompleta = quemVai !== null;
		} else if (l.faltaGente) assuntos.add('escalas');
		else if (l.aprovar) assuntos.add('financeiro');
		else if (devendo) {
			assuntos.add('financeiro');
			l.contribuicao = true;
		} else if (l.atrasadas || pendentes) assuntos.add('tarefas');
		else if (temEncontro && pessoas && l.quantos) {
			assuntos.add(jaFoi ? 'frequencia' : 'confirmacoes');
		} else if (temEncontro || contagem) assuntos.add('agenda');
		else if (somos || estagios.length > 0 || (pessoas && l.quantos)) assuntos.add('pessoas');
	}
	l.meuDinheiro = (l.contribuicao && l.minhas) || MEU_DINHEIRO.test(normalizar(texto));

	// O app só sabe quem é o responsável por encontro, tarefa e função da escala.
	l.responsavel = responsavel.length > 0;
	if (assuntos.size === 0 && l.responsavel && foco) {
		assuntos.add('agenda');
		incompleta = true;
	}
	if (assuntos.size > 0 && !assuntos.has('agenda') && !assuntos.has('tarefas')) {
		sobra.push(...responsavel.map(raiz));
	}
	if (assuntos.has('pessoas')) l.estagios = estagios;
	else sobra.push(...estagios);
	// "Quantos visitantes no encontro?" e "quanto gastamos com eventos?" não têm número pronto.
	const semQual = temEncontro && l.tipos.length === 0 && !(citaUm && foco);
	if (
		semQual &&
		(assuntos.has('pessoas') || assuntos.has('aniversarios') || fortes.has('financeiro'))
	) {
		sobra.push(SEM_RESPOSTA_PRONTA);
	}

	const telas = comoVejo || (ondeFica && (l.telas.length > 0 || fortes.size > 0));
	if (telas) assuntos.add('telas');

	l.sobra = [...sobra, ...queSobrou(frase)];
	// "Quando é a noite de jogos?": o que sobrou pode ser o título de um encontro.
	if (assuntos.size === 0 && l.quando && !daIgreja && (l.sobra.length > 0 || foco)) {
		assuntos.add('agenda');
		incompleta = l.sobra.length === 0;
	}
	// "O Fulano vai?", ao encontro de que se fala.
	if (assuntos.size === 0 && foco && l.sobra.length > 0 && frase.tem(ALGUEM_VAI)) {
		assuntos.add('confirmacoes');
		incompleta = true;
	}
	l.assuntos = ASSUNTOS.filter((a) => assuntos.has(a));

	// Continuação: sem assunto próprio, ou só com o encontro trocado ("e no culto?").
	const soEncontro = l.assuntos.length === 1 && l.assuntos[0] === 'agenda' && fortes.size === 0;
	// "E quando foi o último?" é do mesmo tipo; "e quando é o culto?" já diz tudo.
	const doMesmo = continua && soEncontro && !(l.quando && temEncontro);
	const semOutro = !l.periodo && !l.proximo && !l.ultimo && !plural;
	const semFiltro = semOutro && !temEncontro;
	if (foco && semOutro) {
		const olhavaParaTras =
			foco.passado ||
			foco.ultimo ||
			foco.assuntos.includes('frequencia') ||
			(foco.periodo !== null && foco.periodo.de <= agora);
		const retoma =
			continua || incompleta || naPagina || (assuntos.has('frequencia') && olhavaParaTras);
		// "Quem prega?": só o banco sabe se é uma função da escala.
		const pedeFuncao = l.assuntos.length === 0 && l.quem && l.sobra.length > 0;
		const dele = temEncontro
			? citaUm &&
				!doMesmo &&
				(l.este || foco.daTela) &&
				(foco.tipos.length === 0 || l.tipos.every((t) => foco.tipos.includes(t)))
			: (retoma && (pedeUmEncontro(l) || pedeFuncao)) ||
				(continua && !foco.daTela && l.assuntos.length > 0 && deEncontro(l) !== null);
		if (dele) {
			return {
				...l,
				tipos: l.tipos.length > 0 ? l.tipos : foco.tipos,
				periodo: foco.periodo,
				um: l.um || foco.um,
				proximo: foco.proximo,
				ultimo: foco.ultimo,
				passado: foco.passado || (foco.daTela && l.passado),
				daTela: foco.daTela,
				este: l.este || foco.este,
				sobra: [...l.sobra, ...foco.sobra]
			};
		}
	}

	const antesEntendida =
		anterior !== null && anterior.sobra.length === 0 && anterior.assuntos.length > 0;
	// "E do Ciclano?", "e a noite de jogos?": a mesma pergunta, com outro nome.
	if (antesEntendida && continua && semFiltro && l.assuntos.length === 0 && l.sobra.length > 0) {
		const comOutroNome: Leitura = { ...anterior, minhas: false, sobra: l.sobra };
		if (anterior.tipos.length === 0) return comOutroNome;
		// O nome pode ser de alguém naquele encontro ou de outro encontro.
		return { ...comOutroNome, senao: { ...comOutroNome, tipos: [] } };
	}

	const algo = l.periodo !== null || temEncontro || l.minhas || l.proximo || l.ultimo;
	if (l.sobra.length === 0 && (l.assuntos.length === 0 || doMesmo)) {
		if (l.periodo) l.assuntos = ['agenda'];
		if (anterior && algo && (anterior.assuntos.length > 0 || continua)) {
			// "E neste encontro?": a mesma pergunta, sobre o da página.
			const aqui = naPagina && l.este;
			const mesmo = !aqui && l.periodo === null && !l.proximo && !l.ultimo;
			return {
				...anterior,
				periodo: l.periodo ?? (mesmo ? anterior.periodo : null),
				tipos: l.tipos.length > 0 || aqui ? l.tipos : anterior.tipos,
				minhas: l.minhas || anterior.minhas,
				um: l.um || aqui || (mesmo && anterior.um),
				daTela: aqui || (mesmo && anterior.daTela),
				este: l.este || (mesmo && anterior.este),
				quando: l.quando || anterior.quando,
				proximo: l.proximo || (mesmo && anterior.proximo),
				ultimo: l.ultimo || (mesmo && anterior.ultimo),
				passado: l.passado || (anterior.passado && !l.proximo),
				// Continuar uma pergunta aberta ("ideias para o culto", "e para o PG?") não é consulta.
				...(antesEntendida ? {} : { senao: l, seRespondida: anterior })
			};
		}
	}
	return l;
}

const FRASES = /[?!;\n]+|\.(?=\s|$)/;
/** Onde uma frase começa outra pergunta: "…, quem vai", "… e qual o saldo", "… e no culto". */
const PARTES =
	/(?:,\s*(?:e\s+)?|\s+e\s+)(?=(?:quem|qual|quais|quant[oa]s?|quando|onde|como|que|d?[oa]s?|n[oa]s?|em|minhas?|meus?)\s)/i;

/** "No sábado, quem prega?": a primeira parte só diz quando. */
function soDizQuando(parte: string, agora: Date): boolean {
	const frase = new Frase(parte);
	const periodo = lerPeriodo(frase, { hoje: numeroDoDia(agora), agora, passado: false });
	return periodo !== null && /^(?:n[oa]s?|em|d[eoa])?$/.test(frase.resto().join(' '));
}

const todosDiferentes = (itens: readonly string[]) =>
	itens.every(Boolean) && new Set(itens).size === itens.length;

/**
 * Uma mensagem com mais de uma pergunta vira uma leitura para cada: assuntos diferentes, ou o
 * mesmo com dois encontros, dois períodos ou o próximo e o último. Se alguma parte não for
 * entendida, vale a inteira.
 */
function lerMensagem(texto: string, agora: Date, contexto: Contexto): Leitura[] {
	const inteira = [ler(texto, agora, contexto)];
	const { foco, naPagina } = contexto;
	const lidas: Leitura[] = [];
	for (const frase of texto.split(FRASES)) {
		let antes: Leitura | null = null;
		const partes = frase.split(PARTES).filter((t) => normalizar(t));
		if (partes.length > 1 && soDizQuando(partes[0]!, agora)) return inteira;
		for (const parte of partes) {
			const l = ler(parte, agora, {
				anterior: antes,
				foco: deEncontro(antes) ?? (naPagina ? foco : null),
				naMesmaFrase: antes !== null,
				naPagina
			});
			// "Oi" e "tudo bem" não perguntam nada.
			if (l.assuntos.length === 0 && l.sobra.length === 0) continue;
			if (l.assuntos.length === 0) return inteira;
			lidas.push(l);
			antes = l;
		}
	}
	if (lidas.length < 2) return inteira;
	const separadas =
		new Set(lidas.map((l) => l.assuntos.join())).size > 1 ||
		todosDiferentes(lidas.map((l) => l.tipos.join())) ||
		todosDiferentes(lidas.map((l) => l.periodo?.rotulo ?? '')) ||
		todosDiferentes(lidas.map((l) => (l.ultimo ? 'último' : l.proximo ? 'próximo' : '')));
	return separadas ? lidas : inteira;
}

/** O que só se entende conhecendo as pessoas e as funções da equipe (`acoes/contexto.ts`). */
export type Conhecidos = {
	/**
	 * O encontro de que fala um pedido ("coloca o Fulano na recepção do PG"): `null` quando ele não é
	 * de encontro nenhum, `undefined` quando a mensagem não pede nada.
	 */
	doPedido: (texto: string, contexto: Contexto) => Leitura | null | undefined;
	/** "Quem faz a recepção no PG?" e, depois, "quem vai?": a recepção não é o nome do encontro. */
	semFuncoes: (l: Leitura) => Leitura;
};

/**
 * De que se falava antes da última das mensagens da pessoa. `naPagina`: quantas delas, das últimas,
 * foram feitas com a página do mesmo encontro aberta.
 */
export function contextoDaUltima(
	textos: readonly string[],
	agora: Date,
	naPagina = 0,
	conhecidos?: Conhecidos
): Contexto {
	let anterior: Leitura | null = null;
	let perguntouNela = false;
	const contexto = (i: number): Contexto => {
		const nela = i >= textos.length - naPagina;
		// Quem abriu o encontro depois da última pergunta fala dele, e não do que perguntou antes.
		const foco = nela && !perguntouNela ? null : deEncontro(anterior);
		const pagina = nela ? naPaginaDoEncontro() : {};
		const deAntes = foco && (conhecidos?.semFuncoes(foco) ?? foco);
		return { ...pagina, anterior, foco: deAntes ?? pagina.foco ?? null };
	};
	textos.slice(0, -1).forEach((texto, i) => {
		// "Obrigado!" no meio não muda de que se falava, nem "terminei a tarefa do gelo".
		if (gentileza(texto)) return;
		const pedido = conhecidos?.doPedido(texto, contexto(i));
		if (pedido === null) return;
		anterior = pedido ?? lerMensagem(texto, agora, contexto(i)).at(-1) ?? null;
		perguntouNela ||= i >= textos.length - naPagina;
	});
	return contexto(textos.length - 1);
}

/** Lê a conversa (as mensagens da pessoa em ordem) e devolve o que a última pergunta. */
export function lerConversa(
	textos: readonly string[],
	agora: Date,
	naPagina = 0,
	conhecidos?: Conhecidos
): Leitura[] {
	const ultima = textos.at(-1);
	return ultima === undefined
		? []
		: lerMensagem(ultima, agora, contextoDaUltima(textos, agora, naPagina, conhecidos));
}

/** O encontro que um pedido cita ("no PG de sábado"). O que sobra na frase pode ser o título dele. */
export function lerEncontro(frase: Frase, agora: Date): Leitura {
	const l: Leitura = { ...vazia(), assuntos: ['agenda'], um: true };
	const periodo = lerPeriodo(frase, { hoje: numeroDoDia(agora), agora, passado: false });
	if (periodo === 'conflito') l.sobra.push(SEM_RESPOSTA_PRONTA);
	else l.periodo = periodo;
	l.este = frase.tirarTodas(ESTE_ENCONTRO).length > 0;
	l.tipos = frase.tirarTodas(TIPOS_DE_ENCONTRO).map(raiz);
	frase.tirarTodas(ENCONTRO);
	l.proximo = frase.tirarTodas(re('proxim[oa]')).length > 0;
	return l;
}
