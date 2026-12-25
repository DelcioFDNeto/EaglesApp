/** O que os leitores de pedido dividem: a forma do pedido, a frase limpa, o encontro e as pessoas. */
import { Frase, noComeco, noFim, raiz, re } from '../frase';
import { lerHora, type Hora } from '../horas';
import { COM_NOME, SEM_NOME, lerEncontro, type Leitura } from '../leitura';
import { NUMEROS, numeroDoDia, type Periodo, type Quando } from '../periodos';

export type PessoaCitavel = { id: string; palavras: ReadonlySet<string> };
/** `ids`: todos os que têm esse nome; nenhum quando ele não é de ninguém da equipe. */
export type Quem = { eu: true } | { eu: false; ids: readonly string[]; nome: string };

export type OpcaoPedida = 'vou' | 'nao_vou' | 'talvez' | 'atrasado' | 'convidado';
export type NaoFaz =
	| 'encontro'
	| 'tarefa'
	| 'escala'
	| 'presenca'
	| 'chamada'
	| 'aviso'
	| 'dinheiro'
	| 'pessoa'
	| 'conta'
	| 'subgrupo'
	| 'acesso'
	| 'convite'
	| 'recado'
	| 'fotos'
	| 'trofeu'
	| 'emblema'
	| 'alertas'
	| 'aparencia';

export type Presenca = {
	acao: 'presenca';
	/** Nula em "muda minha resposta": a pessoa escolhe. */
	opcao: OpcaoPedida | null;
	convidados: number | null;
	obs: string;
	explicito: boolean;
	/** "Cancela minha presença", "muda minha resposta": fala de um encontro que ela já respondeu. */
	deAntes?: 'confirmou' | 'respondeu';
};
export type Servir = { acao: 'servir'; posso: boolean; motivo: string; explicito: boolean };
/** `explicito`: a pessoa disse "tarefa". Sem isso, só vale se houver uma com essas palavras. */
export type Concluir = { acao: 'concluir'; palavras: string[]; explicito: boolean };
export type Tarefa = {
	acao: 'tarefa';
	titulo: string;
	prazo: Periodo | null;
	quem: Quem | null;
	/** "Me lembra de…": ela não disse "tarefa". */
	lembrete?: true;
};
/** `naEscala`: a pessoa disse "escala", então o pedido é este mesmo sem dizer a função. */
export type Escalar = { acao: 'escalar'; quem: Quem | null; naEscala: boolean };
export type EncontroNovo = {
	acao: 'encontro';
	/** "pg", "culto"; `null` em "um encontro". */
	tipo: string | null;
	titulo: string;
	dia: Periodo | null;
	hora: Hora | null;
	fim: string | null;
	local: string;
};
/** `l`: o encontro citado. Em `l.sobra`, o que pode ser título dele, função ou nada disso. */
export type PedidoDeAcao = (
	Presenca | Servir | Concluir | Tarefa | Escalar | EncontroNovo | { acao: 'nao_faz'; oque: NaoFaz }
) & {
	l: Leitura;
	/** A mensagem tem outra pergunta ou outro pedido, que fica para depois. */
	mais?: true;
};

export type ContextoDoPedido = {
	agora: Date;
	/** O encontro de que se falava ou o da página aberta. */
	foco?: Leitura | null;
	naPagina?: boolean;
	pessoas: readonly PessoaCitavel[];
};

// ---------------------------------------------------------------------------
// Palavras
// ---------------------------------------------------------------------------

/** Ligam a frase e não dizem nada sobre o pedido. "Bem" e "orar" não estão aqui: mudam o sentido. */
export const LIGACAO = new Set(
	(
		'a o as os um uma uns umas no na nos nas ao aos pro pra pros pras para de do da dos das em la ai ' +
		'sim tambem eu me mim que e mas ja so ainda mesmo gente pessoal viu'
	).split(' ')
);
export const semLigacao = (frase: Frase) =>
	frase
		.resto()
		.filter((w) => !LIGACAO.has(w))
		.map(raiz);

const ABRE = noComeco(
	'oi+e*|ola|opa|ei|e ai|bom dia|boa (?:tarde|noite)|tudo bem|por (?:favor|gentileza)|pf|pfvr?|entao|ok|beleza|blz|certo|show|sim|isso|olha|ah|agora|pronto|na verdade|pensando bem'
);
const FECHA = noFim(
	'por (?:favor|gentileza)|pf|pfvr?|obrigad[oa]|valeu|vlw|viu|ta(?: bom)?|ok|beleza|blz|hein|certo'
);
/** "Pode confirmar…?" é pedido, mesmo com a interrogação. */
const PODE = noComeco(
	'(?:(?:voce|vc|tu) )?(?:pode|poderia|podia|consegue|conseguiria|tem como|(?:da|daria)(?= (?:pra|para) ))(?: ai| voce| vc)?(?: (?:para|pra)(?: (?:voce|vc|eu))?)?'
);
const QUERO = noComeco(
	'(?:eu )?(?:quero|queria|preciso|precisava|gostaria|vamos(?! eu )|bora)(?: de)?(?: que (?:voce|vc|o asa)| que(?= alguem ))?(?! (?:ir|sair|participar|servir|muito|entrar) )|me (?:ajuda|ajude)(?: a)?(?= (?:cri|marc|agend|escal|confirm)[a-z]+ )'
);
/** Não muda a resposta: "vou sim, se Deus quiser". */
export const SEM_PESO = re(
	'se deus quiser|gracas a deus|com (?:certeza|prazer|alegria)|infelizmente|dess?a vez|desta vez|queria (?:muito )?ir'
);
export const PERGUNTA = noComeco(
	'(?:e )?(?:quem|qual|quais|quant[oa]s?|quando|onde|como|por ?que|o que|que|cade|sera|se)'
);

export const NUMERO = `\\d{1,3}|${Object.keys(NUMEROS).join('|')}`;
export const NAO = '(?:nao|n|num)';
/** "Comprar", "ir", "repor". "Pôr" fica de fora: sem o acento, é "avisa o Fulano por mim". */
export const INFINITIVO = '(?:[a-z]*[aei]r|(?:re|com|ex|pro|dis)por)';
export const TIPO = `(?:${COM_NOME}|${SEM_NOME})`;
export const REGISTRA =
	'(?:lanca|lance|lancar|registr[ae]|registrar|anot[ae]|anotar|adicion[ae]|adicionar|cadastr[ae]|cadastrar|inclu[ia]|incluir|cri[ae]|criar|coloca|coloque|colocar)';
export const CONFIRMA =
	'(?:confirm[aeo]|confirmar|marca|marque|marcar|registr[ae]|registrar|anot[ae]|anotar|avis[ae]|avisar|diz|diga|dizer|fal[ae]|falar|respond[ae]|responder|coloca|coloque|colocar|bot[ae]|poe)(?: ai| la| pra mim| para mim| por mim| (?:para|pra|pro|ao|a|o)(?: [a-z]+){1,3}(?= que ))*';

// ---------------------------------------------------------------------------
// A frase
// ---------------------------------------------------------------------------

export type Preparada = { texto: string; frase: Frase; pergunta: boolean };

/** Sem o cumprimento, o "por favor" e o "você pode": sobra o pedido. */
export function preparar(cru: string): Preparada {
	// "Não, vou sim": o primeiro "não" responde a outra coisa.
	const texto = cru.replace(/^\s*(?:n[ãa]o|ñ)\s*,\s*/i, '');
	const frase = new Frase(texto);
	let pede = false;
	for (let mais = true; mais;) {
		const pode = frase.tirar(PODE) !== null;
		pede ||= pode;
		mais = pode || [ABRE, FECHA, QUERO].some((x) => frase.tirar(x) !== null);
	}
	return { texto, frase, pergunta: texto.includes('?') && !pede };
}

export const quandoDe = (agora: Date): Quando => ({
	hoje: numeroDoDia(agora),
	agora,
	passado: false
});
export const citaEncontro = (l: Leitura) =>
	l.tipos.length > 0 || l.periodo !== null || l.proximo || l.este;

/** Sem dizer de qual encontro, é daquele de que se falava ou do da página aberta. */
export function comFoco(l: Leitura, citou: boolean, { foco, naPagina }: ContextoDoPedido): Leitura {
	if (citou) return { ...l, daTela: !!naPagina && !l.periodo && !l.proximo };
	// Do que já passou não há o que responder.
	if (!foco || foco.passado || foco.ultimo) return l;
	const { tipos, periodo, proximo, este, daTela } = foco;
	return { ...l, tipos, periodo, proximo, este, daTela, sobra: [...l.sobra, ...foco.sobra] };
}

/** O encontro citado e, em `sobra`, as palavras que o app não reconheceu. */
export function encontroEm(frase: Frase, agora: Date): Leitura {
	const l = lerEncontro(frase, agora);
	lerHora(frase);
	return { ...l, sobra: [...l.sobra, ...semLigacao(frase)] };
}

// ---------------------------------------------------------------------------
// Pessoas
// ---------------------------------------------------------------------------

const LIGA_NOMES = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);

/** Tira o nome que começa a frase: o maior pedaço que ainda é o nome de alguém da equipe. */
export function tomarPessoa(frase: Frase, pessoas: readonly PessoaCitavel[]): Quem | null {
	const palavras = frase.resto();
	const inicio = /^[oa]$/.test(palavras[0] ?? '') ? 1 : 0;
	let servem = pessoas;
	let achadas: readonly PessoaCitavel[] = [];
	let ate = inicio;
	for (let i = inicio; i < palavras.length; i++) {
		const palavra = raiz(palavras[i]!);
		servem = servem.filter((x) => x.palavras.has(palavra));
		if (servem.length === 0) break;
		if (LIGA_NOMES.has(palavra)) continue;
		[achadas, ate] = [servem, i + 1];
	}
	if (achadas.length === 0) return null;
	frase.tomar(inicio);
	return { eu: false, ids: achadas.map((x) => x.id), nome: frase.tomar(ate - inicio) };
}

/** "Para o Fulano", "pra mim": de quem é a tarefa. */
export function tomarResponsavel(
	frase: Frase,
	pessoas: readonly PessoaCitavel[],
	ligacao = 'para|pra|pro|ao'
): Quem | null {
	if (frase.tirar(noComeco('(?:para|pra) (?:mim|eu)(?: mesm[oa])?'))) return { eu: true };
	const teste = frase.copia();
	if (!teste.tirar(noComeco(ligacao))) return null;
	const quem = tomarPessoa(teste, pessoas);
	if (quem) frase.tomar(frase.resto().length - teste.resto().length);
	return quem;
}
