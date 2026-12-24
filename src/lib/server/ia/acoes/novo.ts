/** Os pedidos que criam alguma coisa: uma tarefa, um encontro, um nome na escala. */
import { comMaiuscula } from '$shared/convite';
import { trechosCitados } from '../biblia';
import { Frase, noComeco, raiz, re } from '../frase';
import { deNoite, lerHora } from '../horas';
import { SEM_NOME, lerEncontro, type Leitura } from '../leitura';
import { DIAS, ehUmDia, lerDiaNaPonta, lerNoFeriado, lerPeriodo, type Periodo } from '../periodos';
import {
	INFINITIVO,
	NAO,
	REGISTRA,
	TIPO,
	citaEncontro,
	comFoco,
	encontroEm,
	quandoDe,
	semLigacao,
	tomarPessoa,
	tomarResponsavel,
	type ContextoDoPedido,
	type PedidoDeAcao,
	type Preparada,
	type Quem
} from './pedido';

// ---------------------------------------------------------------------------
// Tarefa
// ---------------------------------------------------------------------------

const TAREFA = '(?:tarefas?|pendencias?|lembretes?)';
const NOVA_TAREFA = noComeco(
	`(?:${REGISTRA}|abr[ae]|abrir|faz|faca|fazer|bota|poe)(?: ai| pra mim| para mim)?(?: (?:uma|outra|mais uma|um|nova|novo))+ ${TAREFA}(?: nova)?|` +
		`(?:cri[ae]|criar|anot[ae]|adicion[ae])(?: a)? tarefa|(?:nova|novo) ${TAREFA}`
);
/** "Põe na lista de tarefas", "adiciona nas tarefas". */
const NAS_TAREFAS = noComeco(
	`(?:${REGISTRA}|bot[ae]|poe)(?: ai)? n(?:as|a (?:minha )?lista d[ae]s?)(?: minhas)? tarefas`
);
const ANOTA = 'anot(?:a|e|ar)(?: (?:ai|la|aqui|isso|(?:pra|para) mim))*';
const ME_LEMBRA = noComeco(
	`(?:me (?:lembr[ae]|lembrar)|lembr[ae](?:r)?(?: eu| me)?)(?: de(?= (?:${INFINITIVO}|por(?! que)) )|(?: que)(?! (?:dia|horas?) )|(?: d[oa]))|` +
		`${NAO} (?:me deix[ae]|deix[ae] eu) esquecer(?: d[eoa])|` +
		`${ANOTA}(?: que (?:eu )?(?:preciso|tenho (?:que|de)|devo))?(?: de)?(?= ${INFINITIVO} )`
);
/** O que se quer lembrar de fazer; "Deus tem um plano para mim", não. */
const PRATICO = re(
	`preciso|tenho (?:que|de)|devo|falta(?= ${INFINITIVO} )|(?:tem|vai ter)(?: um| uma)?(?= ${TIPO} )`
);
/** "Anota aí: 30 copos". "Anota o pedido de oração: …" não é tarefa. */
const ANOTA_ISTO =
	/^[^:]{0,30}\banot(?:a|e|ar)(?:\s+(?:a[ií]|l[áa]|aqui|isso|(?:pra|para) mim|por favor))*\s*:(?!\d)/i;
/**
 * "Lembrete: comprar copos", "tarefa pro Fulano: comprar pão". "Tarefa do som: feita" já acabou, e
 * "tarefas do PG: quem faz o quê?" é pergunta.
 */
const SO_O_NOME =
	/^\s*(?:tarefa|lembrete|pend[êe]ncia)(?:\s+(?:para|pra|pro|d[eoa])\s[^:?]{1,60}(?=:[^?]*$))?\s*:(?!\s*(?:feit|conclu[íi]d|pront|terminad|ok\b))/i;
const PEDE = noComeco(
	'(?:pede|peca|pedir|fal[ae]|diz|diga|mand[ae]|avis[ae])(?: (?:para|pra|pro|ao))?'
);
const LIGA_AO_TITULO = noComeco(
	'(?:de|para|pra|pro|que|sobre|chamad[oa]|com o (?:nome|titulo)(?: de)?)(?: [oa](?= ))?'
);

/** "Para o PG de sábado": de que encontro é a tarefa. */
function tomarEncontro(frase: Frase, agora: Date): Leitura | null {
	const teste = frase.copia();
	const m = teste.tirar(
		noComeco(`(?:para|pra|pro|n[oa]|d[oa]|ao)(?: [oa])?(?: proxim[oa])? ${TIPO}`)
	);
	if (!m) return null;
	const comDia = teste.copia();
	comDia.tirar(noComeco('d[eo]'));
	const periodo = lerDiaNaPonta(comDia, quandoDe(agora), 'comeco');
	frase.tomar(frase.resto().length - (periodo ? comDia : teste).resto().length);
	return { ...lerEncontro(new Frase(m[0]), agora), periodo };
}

/** "Pede pro Fulano levar o som" é uma tarefa para ele. */
function tomarEncarregado(frase: Frase, ctx: ContextoDoPedido): Quem | null {
	const teste = frase.copia();
	if (!teste.tirar(PEDE)) return null;
	const quem = tomarPessoa(teste, ctx.pessoas);
	teste.tirar(noComeco('para|pra'));
	if (!quem || !teste.tem(noComeco(INFINITIVO))) return null;
	frase.tomar(frase.resto().length - teste.resto().length);
	return quem;
}

export function lerTarefa({ texto, frase }: Preparada, ctx: ContextoDoPedido): PedidoDeAcao | null {
	const { agora } = ctx;
	const quando = quandoDe(agora);
	const soONome = SO_O_NOME.test(texto) && frase.tirar(noComeco(TAREFA));
	const nasTarefas = soONome ? null : frase.tirar(NAS_TAREFAS);
	const nova = soONome || nasTarefas || frase.tirar(NOVA_TAREFA) !== null;
	const lembrete = soONome
		? soONome[0] === 'lembrete' && soONome
		: !nova &&
			(frase.tirar(ME_LEMBRA) ?? (ANOTA_ISTO.test(texto) ? frase.tirar(noComeco(ANOTA)) : null));
	const encarregado = nova || lembrete ? null : tomarEncarregado(frase, ctx);
	if (!nova && !lembrete && !encarregado) return null;
	// "Me lembra do versículo" pede para contar de novo; "da reunião de sábado", para avisar.
	const semVerbo = lembrete && / d[oa]$/.test(lembrete[0]) && !/esquecer/.test(lembrete[0]);
	if (semVerbo && !lerPeriodo(frase.copia(), quando)) return null;

	// "Me lembra que Deus me ama" pede uma palavra; "que sábado tem ensaio", um lembrete.
	const inteira = !!lembrete && / que$/.test(lembrete[0]);
	if (inteira && !frase.tem(PRATICO) && !lerPeriodo(frase.copia(), quando)) return null;

	let quem: Quem | null = lembrete ? { eu: true } : encarregado;
	let prazo: Periodo | null = null;
	let l: Leitura | null = null;
	if (nasTarefas) {
		// "Nas minhas tarefas", "nas tarefas do Fulano", "nas tarefas de sábado".
		quem = / minhas? /.test(nasTarefas[0])
			? { eu: true }
			: tomarResponsavel(frase, ctx.pessoas, 'd[eoa]');
		const teste = frase.copia();
		if (teste.tirar(noComeco('d[eo]'))) prazo = lerDiaNaPonta(teste, quando, 'comeco');
		if (prazo) frase.tomar(frase.resto().length - teste.resto().length);
	}
	const lerComeco = (parte: Frase) => {
		for (;;) {
			const antes = parte.resto().length;
			quem ??= tomarResponsavel(parte, ctx.pessoas);
			l ??= tomarEncontro(parte, agora);
			prazo ??= lerDiaNaPonta(parte, quando, 'comeco');
			if (parte.resto().length === antes) return;
		}
	};

	const doisPontos = texto.search(/:(?!\d)/);
	const [antes, depois] = doisPontos < 0 ? [frase, null] : frase.partir(doisPontos);
	if (!inteira) lerComeco(antes);
	if (depois) {
		prazo ??= lerDiaNaPonta(antes, quando, 'fim');
		prazo ??= lerDiaNaPonta(depois, quando, 'comeco');
		antes.tirar(noComeco('d[eoa]'));
	} else if (!inteira) antes.tirar(LIGA_AO_TITULO);
	if (!inteira) prazo ??= lerDiaNaPonta(depois ?? antes, quando, 'fim');
	const escrito = [antes, depois].flatMap((x) =>
		x && semLigacao(x).length > 0 ? x.escrito() : []
	);
	const titulo = comMaiuscula(escrito.join(': ')).slice(0, 200);

	// O que ficou no título também diz o dia e o encontro: vira sugestão no cartão.
	const doTitulo = lerEncontro(new Frase(titulo), agora);
	const { periodo } = doTitulo;
	if (periodo && ehUmDia(periodo) && periodo.ate > agora) prazo ??= periodo;
	const citado: Leitura = l ?? {
		...doTitulo,
		periodo: doTitulo.tipos.length > 0 ? periodo : null,
		sobra: []
	};
	return {
		acao: 'tarefa',
		titulo,
		prazo,
		quem,
		...(lembrete && { lembrete: true }),
		l: comFoco(citado, true, ctx)
	};
}

// ---------------------------------------------------------------------------
// Encontro
// ---------------------------------------------------------------------------

const NOVO = '(?: (?:um|uma|novo|nova|outro|outra|mais um|mais uma|o|a|proxim[oa]))';
/** O que se marca sem dizer "encontro". "Um café" e "um horário" costumam ser de duas pessoas. */
const ATIVIDADE =
	'(?:futebol|volei|basquete|pelada|jogos?|campeonato|torneio|gincana|churrasco|jantar|almoco|lanche|pizza|cinema|passeio|piquenique|luau|sarau|festa|treino|viagem|trilha|mutirao|palestra|batismo)';
const MARCAR = noComeco(
	`(?:(?:marca|marque|marcar|cri[ae]|criar|cadastr[ae]|cadastrar|organiz[ae]|organizar|adicion[ae]|adicionar|inclu[ia]|incluir|faz|faca|fazer|novo|nova)(?: ai| pra mim| para mim)?${NOVO}*|` +
		`(?:agend[ae]|agendar|program[ae]|programar)(?: ai| pra mim| para mim)?${NOVO}+|agendar)(?= ${TIPO} )|` +
		`(?:marca|marque|marcar|agend[ae]|agendar)(?: ai| pra mim| para mim)?${NOVO}*(?= ${ATIVIDADE} )`
);
const NA_AGENDA = re('na (?:nossa )?agenda');
/** "Marcar um encontro com Deus" é da vida da pessoa. */
const COM_DEUS = re('com (?:o )?(?:deus|jesus|cristo|senhor|espirito santo)');
const MEXE_NO_TEXTO = /^(?:adicion|inclu).* [oa]$/;
const POE_NA_AGENDA = noComeco(
	`(?:${REGISTRA}|bot[ae]|poe)(?: ai)?${NOVO}*(?= (?:${TIPO}|${ATIVIDADE}) )`
);
const DITO = re('chamad[oa]|com o (?:nome|titulo)(?: de)?');
const NO_LUGAR = re('(?:la )?(?:n[oa]s?|em)|(?=casa d[eoa] )');
/** O "para" que sobrou de "para sexta, na casa do Fulano". */
const SOLTA =
	'(?:para|pra|pro|n[oa]|em|d[eoa]|[oa]|ao|as|ate|e)(?= (?:$|(?:n[oa]s?|em|para|pra|com) ))';

export function lerMarcar(
	{ texto, frase }: Preparada,
	{ agora }: ContextoDoPedido
): PedidoDeAcao | null {
	const naAgenda = frase.tirar(NA_AGENDA) !== null;
	const marca = frase.tirar(MARCAR);
	if (!marca && !(naAgenda && frase.tirar(POE_NA_AGENDA))) return null;
	if (frase.tem(COM_DEUS)) return null;
	frase.esconder(trechosCitados(texto));
	// Em "marca aí: PG no sábado", os dois-pontos vêm antes do tipo: não separam o nome dele.
	const doisPontos = texto.search(/:(?!\d)/);
	const separa = doisPontos > 0 && frase.partir(doisPontos)[0].resto().length > 0;
	const palavra = frase.resto()[0]!;
	const generico = new RegExp(`^(?:${SEM_NOME})$`).test(palavra);
	const escrita = frase.tomar(1);

	const doFeriado = lerNoFeriado(frase, quandoDe(agora));
	const periodo = lerPeriodo(frase, quandoDe(agora)) ?? doFeriado;
	const dia = periodo && periodo !== 'conflito' && ehUmDia(periodo) ? periodo : null;
	const hora = lerHora(frase);
	const ate = hora && lerHora(frase);
	const comecaDeNoite = hora !== null && 'hora' in hora && deNoite(hora.hora);
	// "Cria um PG sobre amizade" pede ideias, não um encontro na agenda.
	if (!dia && !hora && frase.tem(re('sobre'))) return null;
	// "Inclui o culto na explicação" fala de um texto.
	if (!dia && !hora && !naAgenda && marca && MEXE_NO_TEXTO.test(marca[0])) return null;
	frase.tirarTodas(re(SOLTA));

	const [antes, depois] = separa ? frase.partir(doisPontos) : [frase, null];
	const comNome = depois ?? antes;
	const lugar = separarEm(comNome, NO_LUGAR) ?? (depois && separarEm(antes, NO_LUGAR));
	const dito = !depois && separarEm(antes, DITO);

	const tipo = generico ? null : raiz(palavra);
	const nome = /^pgs?$/i.test(escrita) ? 'PG' : escrita;
	const resto = (dito || comNome).escrito();
	const ligado = antes.tem(noComeco('d[eoa]s?|com|para|pra|sobre'));
	const titulo =
		depois || dito ? resto : generico && !ligado ? resto : [nome, resto].filter(Boolean).join(' ');
	return {
		acao: 'encontro',
		tipo,
		titulo: comMaiuscula(titulo === escrita && generico ? '' : titulo).slice(0, 200),
		dia,
		hora,
		fim: ate && ('hora' in ate ? ate.hora : comecaDeNoite ? ate.deManha : null),
		local: comMaiuscula(lugar?.escrito() ?? '').slice(0, 200),
		l: lerEncontro(new Frase(''), agora)
	};
}

/** Corta a frase na expressão: o que vem depois sai dela e volta à parte. */
function separarEm(frase: Frase, expressao: RegExp): Frase | null {
	const m = ` ${frase.resto().join(' ')} `.match(expressao);
	if (!m) return null;
	const antes = m.input!.slice(0, m.index).split(' ').length - 2;
	const depois = frase.copia();
	depois.tomar(antes);
	if (m[0]) depois.tirar(expressao);
	frase.manter(antes);
	return depois;
}

// ---------------------------------------------------------------------------
// Alguém na escala
// ---------------------------------------------------------------------------

const POE =
	'(?:escal[ae]|escalar|coloca|coloque|colocar|poe|ponha|bot[ae]|botar|inclu[ia]|incluir|adicion[ae]|adicionar|convoca|convoque)';
const ME_POE = noComeco(`me ${POE}|${POE} (?:eu|me|(?:o )?meu nome)`);
const POE_ALGUEM = noComeco(
	`${POE} (?:alguem|gente|(?:uma|mais uma|outra) pessoa|mais alguem|outro)`
);
const POE_OUTRO = noComeco(
	`${POE}(?! (?:que|uma?|d[eoa]s?|n[oa]s?|em|para|pra|pro|minhas?|meus?|ess[ae]|isso|mais|tudo|${DIAS.join('|')}|${TIPO}) )`
);
const LIGA_A_FUNCAO = '(?:n[oa]s?|em|para|pra|pr[oa]s?|como)';

export function lerEscalar({ frase }: Preparada, ctx: ContextoDoPedido): PedidoDeAcao | null {
	// "Me coloca em oração", "na lista de oração": pede oração. "No grupo" é do WhatsApp.
	if (frase.tem(re('(?:em|suas?|lista de|pedidos? de) orac(?:ao|oes)'))) return null;
	if (frase.tem(re('n(?:o|um|esse) (?!pequeno )(?:[a-z]+ )?(?:sub)?grupos?'))) return null;
	let quem: Quem | null = null;
	const eu = frase.tirar(ME_POE);
	if (eu) quem = { eu: true };
	else if (!frase.tirar(POE_ALGUEM)) {
		if (!frase.tirar(POE_OUTRO)) return null;
		quem = tomarPessoa(frase, ctx.pessoas) ?? tomarNome(frase);
		if (!quem) return null;
	}
	const mais = tomarOutros(frase, ctx);
	const naEscala =
		frase.tirarTodas(re('escalas?|funcao|funcoes|servir')).length > 0 ||
		/ escal/.test(` ${eu?.[0]}`);
	const l = encontroEm(frase, ctx.agora);
	return {
		acao: 'escalar',
		quem,
		naEscala,
		l: comFoco(l, citaEncontro(l), ctx),
		...(mais && { mais })
	};
}

/** "O Fulano e a Beltrana": o cartão é de um; os outros ficam para depois. */
function tomarOutros(frase: Frase, ctx: ContextoDoPedido): true | null {
	let achou: true | null = null;
	for (;;) {
		const teste = frase.copia();
		teste.tirar(noComeco('e'));
		if (!tomarPessoa(teste, ctx.pessoas)) return achou;
		frase.tomar(frase.resto().length - teste.resto().length);
		achou = true;
	}
}

/** Quem não é da equipe: o nome vai até "na recepção", como foi escrito. */
function tomarNome(frase: Frase): Quem | null {
	const palavras = frase.resto();
	const inicio = /^[oa]$/.test(palavras[0] ?? '') ? 1 : 0;
	const ate = palavras.findIndex((w) => new RegExp(`^${LIGA_A_FUNCAO}$`).test(w));
	if (ate <= inicio || ate - inicio > 5) return null;
	frase.tomar(inicio);
	return { eu: false, ids: [], nome: frase.tomar(ate - inicio) };
}
