/** As respostas da própria pessoa: se vai ao encontro e se pode servir, com o motivo que ela der. */
import { Frase, noComeco, noFim, normalizar, re } from '../frase';
import { gentileza, type Leitura } from '../leitura';
import { NUMEROS } from '../periodos';
import {
	CONFIRMA,
	NAO,
	NUMERO,
	SEM_PESO,
	citaEncontro,
	comFoco,
	encontroEm,
	preparar,
	type ContextoDoPedido,
	type OpcaoPedida,
	type PedidoDeAcao,
	type Presenca,
	type Servir
} from './pedido';

// ---------------------------------------------------------------------------
// A escala
// ---------------------------------------------------------------------------

const NAO_CONSIGO = `(?:que )?(?:eu )?(?:acho que )?(?:eu )?${NAO} (?:vou|irei|posso|consigo|poderei|tenho como|(?:vai )?dar?(?: (?:pra|para)(?: (?:mim|eu))?)?)(?: mais)?(?: (?:poder|conseguir))?`;
const CONSIGO = '(?:que )?(?:eu )?(?:posso|consigo|topo|aceito|vou poder|vou conseguir)(?: sim)?';
/** Servir mesmo, e o verbo que só diz isso com uma função ao lado: "fazer a dinâmica". */
const SERVIR = 'servir|(?:estar|participar) (?:n|d)a escala|cumprir a escala';
const FAZER = 'fazer|ficar(?= (?:n[oa]|com) )|assumir|cuidar|conduzir|dirigir|ajudar';
const DE_FUNCAO = 'pregar|tocar|cantar|louvar|orar|recepcionar|receber|ministrar|levar|trazer';

/** "Pode deixar a dinâmica comigo". */
const DEIXA = noComeco('deixar?(?: que)?');
const COMIGO = noFim('comigo');

const A_ESCALA = '(?: (?:a|minha|a minha))? (?:escala|funcao)';
const RESPOSTAS_A_ESCALA: ReadonlyArray<[posso: boolean, solto: boolean, RegExp]> = [
	[
		false,
		false,
		noComeco(
			`(?:me )?(?:tir[ae]|tirar|remov[ae]|remove|remover|retir[ae]|cancel[ae]|cancelar)(?: eu| meu nome)?(?: d[ao])?(?: a)?(?: minha)? escala`
		)
	],
	[false, true, noComeco('me (?:tir[ae]|remov[ae]|remove|retir[ae]) d[eoa]s?')],
	[false, false, re(`${NAO_CONSIGO} (?:${SERVIR})|recuso${A_ESCALA}|${NAO} aceito${A_ESCALA}`)],
	[false, true, re(`${NAO_CONSIGO}(?: (?:${FAZER})|(?= (?:${DE_FUNCAO}) ))`)],
	[true, false, re(`${CONFIRMA}${A_ESCALA}|aceito(?: sim)?${A_ESCALA}`)],
	[true, false, re(`(?:${CONSIGO}|(?:que )?(?:eu )?vou) (?:${SERVIR})`)],
	[
		true,
		true,
		re(
			`${CONSIGO}(?: (?:${FAZER})|(?= (?:${DE_FUNCAO}) ))|(?:que )?(?:eu )?(?:vou (?:${FAZER})|faco|assumo|cuido|fico com)`
		)
	]
];
const SO_NAO_POSSO = re(
	`${NAO_CONSIGO.replace('vou|irei|', '')}(?! (?:ir|comparecer|participar|estar|aparecer) )`
);
const SO_POSSO = re('(?:eu )?(?:posso|aceito|topo)(?: sim)?');

/** O que se lê de uma frase sobre a escala ou a presença, antes de separar o motivo. */
type Dita = { pedido: Presenca | Servir; l: Leitura; solto: boolean };

function lerServir(frase: Frase, ctx: ContextoDoPedido): Dita | null {
	const muda = frase.tirar(MUDA_NA_ESCALA) !== null;
	const explicito = frase.tirar(noComeco(`${CONFIRMA}(?= que )`)) !== null || muda;
	for (const [posso, solto, expressao] of RESPOSTAS_A_ESCALA) {
		if (frase.tirar(expressao)) return dita(posso, solto, !solto);
	}
	if (frase.tem(DEIXA) && frase.tem(COMIGO)) {
		frase.tirar(DEIXA);
		frase.tirar(COMIGO);
		return dita(true, true, false);
	}
	if (frase.tirar(SO_NAO_POSSO)) return dita(false, true, false);
	if (frase.tirar(SO_POSSO)) return dita(true, true, false);
	return null;

	function dita(posso: boolean, solto: boolean, daEscala: boolean): Dita {
		frase.tirarTodas(SEM_PESO);
		const l = encontroEm(frase, ctx.agora);
		const temRef = citaEncontro(l) || l.sobra.length > 0;
		return {
			pedido: { acao: 'servir', posso, motivo: '', explicito: explicito || daEscala },
			l: comFoco(l, citaEncontro(l), ctx),
			solto: solto && !explicito && !temRef
		};
	}
}

// ---------------------------------------------------------------------------
// A presença
// ---------------------------------------------------------------------------

const IR = 'ir|comparecer|participar|aparecer|estar(?: la| presente)?';
const POUCO = '(?:um pouco |um pouquinho |bem |mais )?';
const ATRASADO = re(
	`(?:que )?(?:(?:talvez|acho que|provavelmente) )?(?:eu )?(?:(?:vou|irei|devo|posso) )?(?:(?:me )?atrasar|chegar ${POUCO}(?:atrasad[oa]|tarde|depois))|(?:que )?(?:eu )?(?:vou|cheg[ou]e?|chegarei|estou|to) ${POUCO}(?:atrasad[oa]|tarde)`
);
const QUANTO_ATRASA = re(
	`(?:uns |umas |cerca de |mais ou menos )?(?:${NUMERO}) (?:minutos?|minutinhos|min)|(?:uma )?meia hora|uma hora`
);
const GENTE =
	'(?:amig[oa]s?|convidad[oa]s?|visitantes?|pessoas?|colegas?|irmaos?|irmas?|prim[oa]s?|vizinh[oa]s?|namorad[oa]|espos[oa]|marido|mae|pai|filh[oa]s?|cunhad[oa]s?|sobrinh[oa]s?)';
const QUANTOS = `${NUMERO}|(?:(?:o|a|os|as) )?(?:meus?|minhas?)|uns|umas|alguns|algumas|outr[oa]s?`;
const LEVADO = `(?:(?:${QUANTOS}) )?${GENTE}`;
const LEVADOS = `${LEVADO}(?: (?:e )?${LEVADO})*`;
const LEVO = re(
	`(?:e )?(?:(?:que )?(?:eu )?(?:vou|irei) )?(?:levar|levo|levarei|levando|trago|com)(?: comigo)?(?: mais)? ${LEVADOS}|` +
		`vamos eu (?:e )?${LEVADOS}|eu (?:e )?${LEVADOS} (?:vamos|iremos)`
);
const CADA_LEVADO = new RegExp(`(?:(${QUANTOS}) )?(${GENTE})(?= |$)`, 'g');
const NAO_VOU = re(
	`${NAO_CONSIGO}(?: (?:${IR}))?|(?:que )?(?:eu )?vou (?:(?:ter que )?faltar|nao)|(?:${NAO} cont[ae]|${NAO} contem) comigo|(?:to|estou) fora`
);
const TALVEZ = re(
	`(?:que )?(?:talvez(?: eu)?(?: (?:va|vou|apareca|consiga ir))?|(?:eu )?acho que (?:eu )?vou|(?:eu )?(?:ainda )?${NAO} sei(?: ainda)? se (?:eu )?(?:vou|posso|consigo)(?: ir)?|(?:eu )?vou (?:tentar|ver se (?:consigo|posso|da))(?: (?:${IR}))?|(?:to|estou) (?:na|em) duvida)`
);
const VOU = re(
	`(?:que )?(?:eu )?(?:vou(?: sim)?(?: (?:${IR}))?|irei|estarei(?: la| presente)?|(?:posso|consigo|quero|pretendo|vou poder|vou conseguir) (?:${IR})|(?:podem? )?cont(?:ar?|em|e) comigo|(?:to|estou) dentro|(?:minha )?presenca confirmada|confirmad[oa]|confirmo|confirm[ae]r?)`
);
/** Dito assim, sem mais nada, pode ser resposta a qualquer pergunta: só vale com um encontro. */
const SOLTO =
	/^(?:que |eu )*(?:vou(?: sim| nao)?|irei|(?:nao|n|num) (?:vou|irei|posso|consigo|(?:vai )?dar?)|talvez|confirmad[oa]|confirm[aeo]r?)$/;

const MINHA_PRESENCA = '(?:(?:a|na) )?(?:minha )?(?:presenca|participacao|ida|confirmacao)';
const CONFIRMA_PRESENCA = re(`${CONFIRMA} ${MINHA_PRESENCA}`);
const CANCELA_PRESENCA = re(
	`(?:cancel[ae]|cancelar|desmarca|desmarque|desmarcar|desconfirm[ae]|desconfirmar|tir[ae]|tirar|retir[ae]) (?:a )?minha (?:presenca|participacao|ida|confirmacao)`
);
const MUDA_RESPOSTA =
	'(?:mud[ae]|mudar|troca|troque|trocar|alter[ae]|alterar|corrig[ei]r?|corrija) (?:a )?minha (?:resposta|presenca|participacao|confirmacao)';
const MUDA_PRESENCA = noComeco(MUDA_RESPOSTA);
const MUDA_NA_ESCALA = noComeco(`${MUDA_RESPOSTA} (?:da|na) escala`);
/** "Me coloca no PG" e "bota meu nome no PG" são presença; "no louvor", escala. */
const INSCREVE =
	'(?:confirm[ae]|inscrev[ae]|inclu[ia]|adicion[ae]|coloca|coloque|poe|bot[ae]|anot[ae])';
const ME_INSCREVE = noComeco(
	`me ${INSCREVE}|${INSCREVE} (?:eu|(?:o )?meu nome)(?: ai)?(?: na lista)?`
);
const DE_ESCALA = re('escalas?|funcao|funcoes|servir');

/** "Dois amigos e minha irmã" são três; "uns amigos", ninguém sabe quantos. */
function quantosLeva(dito: string): number | null {
	let soma = 0;
	for (const [, quantos = '', gente = ''] of dito.matchAll(CADA_LEVADO)) {
		const n = NUMEROS[quantos] ?? Number(quantos || NaN);
		if (Number.isInteger(n)) soma += n;
		else if (quantos && !gente.endsWith('s')) soma += 1;
		else return null;
	}
	return soma >= 1 && soma <= 50 ? soma : null;
}

function lerPresenca(frase: Frase, ctx: ContextoDoPedido): Dita | null {
	const p: Presenca = {
		acao: 'presenca',
		opcao: 'vou',
		convidados: null,
		obs: '',
		explicito: true
	};
	let casou = '';
	const achar = (expressao: RegExp, opcao: OpcaoPedida) => {
		const m = frase.tirar(expressao);
		if (!m) return null;
		casou = m[0];
		p.opcao = opcao;
		return m;
	};
	const inscreve = frase.tirar(ME_INSCREVE) !== null;
	if (inscreve && frase.tem(DE_ESCALA)) return null;
	if (!inscreve && achar(CANCELA_PRESENCA, 'nao_vou')) p.deAntes = 'confirmou';
	else if (!inscreve) {
		if (frase.tirar(MUDA_PRESENCA)) {
			p.deAntes = 'respondeu';
			p.opcao = null;
		}
		const confirma = frase.tirar(CONFIRMA_PRESENCA) !== null;
		const que = !confirma && frase.tirar(noComeco(`${CONFIRMA}(?= (?:que|eu|nao|talvez) )`));
		// "Vou chegar uns 20 minutos atrasado": sem o tempo no meio, a frase se junta.
		const semTempo = frase.copia();
		const tempo = semTempo.tirarEscrito(QUANTO_ATRASA);
		if (tempo && semTempo.tem(ATRASADO)) {
			frase.tirar(QUANTO_ATRASA);
			p.obs = tempo;
		}
		const levo = !achar(ATRASADO, 'atrasado') && achar(LEVO, 'convidado');
		if (levo) p.convidados = quantosLeva(levo[0]);
		const disse =
			casou !== '' ||
			achar(NAO_VOU, 'nao_vou') ||
			achar(TALVEZ, 'talvez') ||
			achar(VOU, 'vou') ||
			confirma ||
			p.deAntes;
		if (!disse) return null;
		p.explicito = confirma || !!que || !!p.deAntes;
		// "Vou no PG e levo um visitante", "vou, mas chego atrasado".
		if (p.opcao !== 'nao_vou') frase.tirar(VOU);
		// "Não vou no PG, mas vou no culto": são dois pedidos.
		else if (frase.tem(VOU)) return null;
	}
	frase.tirarTodas(SEM_PESO);
	const l = encontroEm(frase, ctx.agora);
	const citou = citaEncontro(l) || l.sobra.length > 0;
	if (inscreve && !citaEncontro(l)) return null;
	// "Não vou mais no culto" é assunto de conversa; "não vou mais no sábado", não.
	const nuncaMais = p.opcao === 'nao_vou' && / mais\b/.test(casou);
	if (nuncaMais && !l.periodo && !l.este && !ctx.naPagina) return null;
	const solto = SOLTO.test(casou) && !p.explicito && !citou;
	return { pedido: p, l: comFoco(l, citou, ctx), solto };
}

// ---------------------------------------------------------------------------
// O motivo
// ---------------------------------------------------------------------------

const SEPARA =
	/\s*[,;:]\s*|\s+[-–—]\s+|\s+(?=(?:porque|pq|pois|por causa|que (?:estou|to|tenho|vou))\s)/giu;

/** A frase inteira e, depois, cada jeito de separar o que se pede do motivo. */
function separarMotivo(texto: string): Array<[dito: string, motivo: string]> {
	const cortes = [...texto.matchAll(SEPARA)].filter((m) => m.index > 0);
	return [
		[texto, ''],
		...cortes.map((m): [string, string] => [
			texto.slice(0, m.index),
			texto.slice(m.index + m[0].length)
		])
	];
}

/** O que vem depois da vírgula é outro pedido, e não o motivo: "vou pregar, me dá ideias". */
const OUTRO_PEDIDO =
	/^ (?:e |mas |entao )?(?:me|or[ae]|orem|ajud[ae]|suger[ae]|sugira|mand[ae]|faz|faca|escrev[ae]|cri[ae]|marca|marque|coloca|da|qual|quais|como|onde|quando|quem|quant[oa]s?|o que|que tal|pode|poderia|consegue|quero|queria|preciso|precisava|gostaria|tem|cade|sera|por que) /;

const limparMotivo = (texto: string) =>
	new Frase(texto.replace(/^\s*(?:porque|pq|pois|que|mas|e|é que)\s+/i, '')).escrito();

/** Sobre a escala ou a presença: o que se responde, o encontro e o motivo. */
export function lerResposta(texto: string, outras: readonly string[], ctx: ContextoDoPedido) {
	if (preparar(texto).pergunta) return [];
	const lidas: PedidoDeAcao[] = [];
	for (const ler of [lerServir, lerPresenca]) {
		for (const [dito, depois] of separarMotivo(texto)) {
			const lida = ler(preparar(dito).frase, ctx);
			if (!lida || (lida.solto && !temFoco(ctx))) continue;
			const { pedido, l } = lida;
			const resto = [depois, ...outras].filter((t) => normalizar(t) && !gentileza(t));
			const mais = resto.some((t) => ehOutroPedido(t, ctx));
			if (mais && !pedido.explicito) continue;
			const motivo = mais ? '' : resto.map(limparMotivo).filter(Boolean).join('. ');
			lidas.push({
				...(pedido.acao === 'servir'
					? { ...pedido, motivo }
					: { ...pedido, obs: [pedido.obs, motivo].filter(Boolean).join('. ') }),
				l,
				...(mais ? { mais } : {})
			});
		}
	}
	// Quanto menos palavras sem dono, mais certa é a leitura; no empate, a escala antes da presença.
	const ordem = (x: PedidoDeAcao) => (x.acao === 'servir' ? 0 : 100) + x.l.sobra.length;
	return lidas.sort((a, b) => ordem(a) - ordem(b));
}

/** "Me dá ideias", "quem mais vai?" ou "mas vou no culto": não é o motivo do que veio antes. */
function ehOutroPedido(texto: string, ctx: ContextoDoPedido): boolean {
	if (texto.includes('?') || OUTRO_PEDIDO.test(` ${normalizar(texto)} `)) return true;
	const lida = lerPresenca(preparar(texto).frase, { ...ctx, foco: null, naPagina: false });
	return lida !== null && lida.l.sobra.length === 0 && citaEncontro(lida.l);
}

const temFoco = ({ foco }: ContextoDoPedido) => !!foco && !foco.passado && !foco.ultimo;
