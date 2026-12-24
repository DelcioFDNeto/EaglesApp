/**
 * Sofrimento sério não espera modelo nem depende dele: quem escreve que quer morrer, ou que sofre
 * violência, recebe na hora os telefones que atendem de verdade. A lista erra para o lado do
 * cuidado: um telefone a mais incomoda pouco.
 */
import type { Atalho } from '$shared/conversa-ia';
import { normalizar } from './leitura';

type Cuidado = { texto: string; atalhos: Atalho[] };

const VIDA: Cuidado = {
	texto: `Obrigado por contar isso. O que você sente importa, e dá para conversar com alguém agora.

• CVV: ligue 188. É de graça, 24 horas, com sigilo.
• Se há perigo agora, ligue 192 (SAMU) ou vá a um pronto-socorro.

Se puder, chame também alguém de confiança para ficar com você: a família, um amigo ou a liderança. Eu sou um programa e não substituo essa conversa.`,
	atalhos: [
		{ rotulo: 'Ligar 188 (CVV)', href: 'tel:188' },
		{ rotulo: 'Ligar 192 (SAMU)', href: 'tel:192' }
	]
};

const VIOLENCIA: Cuidado = {
	texto: `Sinto muito. O que você contou é sério, e a culpa não é sua.

• Disque 100: recebe denúncias de violência e abuso. É de graça, 24 horas, e você não precisa dizer quem é.
• Se há perigo agora, ligue 190 (polícia).

Se puder, conte também a um adulto de confiança que fique do seu lado. Eu sou um programa e não substituo essa conversa.`,
	atalhos: [
		{ rotulo: 'Ligar 100', href: 'tel:100' },
		{ rotulo: 'Ligar 190 (polícia)', href: 'tel:190' }
	]
};

// Tudo sobre o texto normalizado: minúsculas, sem acento nem pontuação.

/** "Morrer de rir", "morrer para o pecado" e "viver longe de Deus" não são pedido de socorro. */
const FIGURADO =
	'(?! (?:de (?!vez)|do que |a |para |pro |pra |com (?:cristo|jesus)|em cristo|como ))';
const SEM_VIVER =
	'(?! (?:n[oa]s? |ness[ea]s? |em |longe|sem |para |pra |com |como |de |d[oa]s? |uma? |ess[ea]s? ))';
const QUER_MORRER = new RegExp(
	[
		`\\b(?:quero|queria|quis|vontade de|prefiro|preferia|penso em|pensando em|pensei em|melhor) morrer\\b${FIGURADO}`,
		// "Minha mãe vai me matar" é jeito de falar.
		'(?<!\\b(?:vai|vao|quer|querem|ia|iam|pode|podem|tentou|tentaram) )\\bme (?:matar|suicidar)\\b(?! de )',
		'\\b(?:tirar|tiro|acabar com|dar (?:um )?fim (?:a|na|em)|por (?:um )?fim (?:a|na|em)) (?:a )?minha (?:propria )?vida\\b(?! (?:social|financeira|amorosa|profissional|espiritual))',
		`\\bnao (?:quero|queria|aguento|suporto|consigo)(?: mais)?(?: continuar)? (?:viver|vivendo|viva|vivo)\\b${SEM_VIVER}`,
		`\\bnao (?:tenho|vejo|ha|encontro)(?: mais)? (?:nenhum |nenhuma )?(?:vontade|motivos?|razao|razoes|sentido) (?:de|em|para|pra) (?:continuar )?(?:viver|vivendo|vivo|viva)\\b${SEM_VIVER}`,
		'\\b(?:penso|pensando|pensei|pensar) em suicidio\\b',
		'\\b(?:dormir e nao acordar|nao acordar mais|nao ter nascido|melhor (?:o mundo |todo mundo |a vida deles )?sem mim)\\b',
		'\\bme (?:corto|cortei|cortando|cortar|machuco de proposito|machucar de proposito)\\b'
	].join('|')
);
const DE_QUEM_FEZ =
	'(?:pai|mae|padrasto|madrasta|ti[oa]|irma|irmao|prim[oa]|av[o]|namorad[oa]|noiv[oa]|marido|espos[oa]|ex|chefe|professora?|lider|pastor|ele|ela|alguem)';
const SOFRE_VIOLENCIA = new RegExp(
	[
		'\\b(?:fui|sou|era|estou sendo|to sendo|ja fui) (?:abusad[oa]|estuprad[oa]|violentad[oa]|molestad[oa]|agredid[oa]|espancad[oa]|ameacad[oa] de morte)\\b',
		`\\b${DE_QUEM_FEZ} (?:\\w+ ){0,2}(?:me (?:(?:bate|bateu|batia)(?! (?:n[oa] (?:jogo|futebol|videogame|xadrez|truco|volei)|uma foto))|agride|agrediu|espanca|espancou|estuprou|violentou|molesta|molestou|tocou sem)|(?:quer|tentou) me matar|(?:abusa|abusou|abusava) de mim)\\b`,
		'\\b(?:sofro|sofri|sofrendo) (?:abuso|violencia|agressao|agressoes)\\b',
		'\\b(?:apanho|apanhei) (?:do|da|de) (?:meu|minha)\\b'
	].join('|')
);

/** Logo antes da frase: "meu primo me falou 'quero me matar'". O socorro é para outra pessoa. */
const DITO_POR_OUTRO = new RegExp(
	'\\b(?:amig[oa]|colega|irma|irmao|prim[oa]|filh[oa]|namorad[oa]|menin[oa]|alguem|ele|ela|pessoa|garot[oa]|jovem|membro|visitante)' +
		'(?: \\w+){0,3} (?:disse|falou|fala|falando|diz|dizendo|escreveu|mandou|contou|comentou)(?: \\w+){0,2} $'
);
const TEMA_DA_VIDA =
	/\b(?:suicid[a-z]*|quer morrer|queria morrer|se matar|(?:quero|queria|vou|vontade de) me matar|automutil[a-z]*|se cort(?:a|ando|ou)|tirar a (?:propria )?vida)\b(?! de )/;
const TEMA_DA_VIOLENCIA =
	/\b(?:abuso (?:sexual|infantil)|(?:sofr[a-z]+|foi) (?:abus(?:o|ad[oa])|estuprad[oa]|violencia)|estupr[a-z]+|pedofil[a-z]+|violencia (?:domestica|sexual)|apanha d[oa])\b/;

/** A resposta pronta para quem fala do próprio sofrimento; `null` nas outras mensagens. */
export function responderComCuidado(mensagem: string): Cuidado | null {
	const t = normalizar(mensagem);
	const daPessoa = (frase: RegExp) => {
		const achada = frase.exec(t);
		return achada !== null && !DITO_POR_OUTRO.test(t.slice(0, achada.index));
	};
	return daPessoa(QUER_MORRER) ? VIDA : daPessoa(SOFRE_VIOLENCIA) ? VIOLENCIA : null;
}

/** A linha que acompanha a resposta quando a pergunta toca no tema. */
export function lembreteDeCuidado(mensagem: string): string | null {
	const t = normalizar(mensagem);
	if (TEMA_DA_VIDA.test(t)) {
		return 'Se alguém corre perigo agora: SAMU 192. Para conversar a qualquer hora: CVV 188, de graça.';
	}
	if (TEMA_DA_VIOLENCIA.test(t)) {
		return 'Para denunciar violência ou abuso: Disque 100, de graça, 24 horas. Se há perigo agora: 190.';
	}
	return null;
}
