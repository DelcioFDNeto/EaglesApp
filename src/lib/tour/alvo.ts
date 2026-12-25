import type { AcaoAbaTour, BotaoTour, PlataformaTour } from './roteiro/tipos';

/**
 * Onde cada botão do roteiro está na tela, agora.
 *
 * O roteiro guarda o que está ESCRITO no botão, e é por esse texto que ele é
 * achado: se alguém muda o nome de um botão, o teste do tour acusa na hora, em
 * vez de a luz apontar para o lugar errado.
 */

const CLICAVEIS =
	'a[href], button, summary, label, select, input, textarea, [role="tab"], [role="switch"], [role="radio"]';
const TITULOS = 'h1, h2, h3, h4, legend';
const NAO_SE_LE = '[aria-hidden="true"], .visualmente-oculto, svg, style, script';

const limpar = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim();

/**
 * 2 quando o texto é o próprio rótulo, 1 quando começa por ele ("Feriados"
 * acha "Feriados de 2026", mas "Mês" não acha "Mesa"), 0 quando não é.
 */
export function casa(texto: string, rotulo: string): 0 | 1 | 2 {
	if (texto === rotulo) return 2;
	if (!texto.startsWith(rotulo)) return 0;
	return /[\p{L}\p{N}]/u.test(texto.charAt(rotulo.length)) ? 0 : 1;
}

/** O que se lê no elemento, sem ícones nem o que é só para o leitor de tela. */
function textoVisivel(el: Element): string {
	let texto = '';
	for (const no of el.childNodes) {
		if (no.nodeType === Node.TEXT_NODE) texto += no.nodeValue;
		else if (no instanceof Element && !no.matches(NAO_SE_LE)) texto += ` ${textoVisivel(no)} `;
	}
	return texto;
}

/** Está na tela e dá para apontar: tem tamanho e não está fechado nem escondido. */
export function visivel(el: Element): boolean {
	if (el.closest('[inert], .tour')) return false;
	const { width, height } = el.getBoundingClientRect();
	if (width <= 2 || height <= 2) return false;
	return el.checkVisibility?.({ visibilityProperty: true, contentVisibilityAuto: true }) ?? true;
}

type Candidato = { el: Element; textos: string[]; titulo: boolean };

/**
 * Tudo o que tem nome dentro de cada parte da tela, lido uma vez só: o tour
 * procura vários botões de uma vez, e a leitura é a parte cara.
 */
export class Leitura {
	#partes = new Map<Element, Candidato[]>();

	constructor(private readonly raiz: string) {}

	#candidatos(parte: Element): Candidato[] {
		let lidos = this.#partes.get(parte);
		if (!lidos) {
			lidos = [...parte.querySelectorAll(`${CLICAVEIS}, ${TITULOS}`)].map((el) => ({
				el,
				textos: [limpar(el.getAttribute('aria-label')), limpar(textoVisivel(el))].filter(Boolean),
				titulo: el.matches(TITULOS)
			}));
			this.#partes.set(parte, lidos);
		}
		return lidos;
	}

	/** O primeiro com aquele texto: o nome inteiro ganha de um começo igual, e o botão, do título. */
	porTexto(rotulo: string, dentro?: string): Element | null {
		let melhor: { el: Element; nota: number } | null = null;
		for (const parte of document.querySelectorAll(dentro ?? this.raiz)) {
			for (const c of this.#candidatos(parte)) {
				const grau = Math.max(0, ...c.textos.map((t) => casa(t, rotulo)));
				if (grau === 0) continue;
				const nota = grau * 2 + (c.titulo ? 0 : 1);
				if ((melhor && nota <= melhor.nota) || !visivel(c.el)) continue;
				melhor = { el: c.el, nota };
				if (nota === 5) return inteiro(c.el, parte);
			}
			if (melhor) return inteiro(melhor.el, parte);
		}
		return null;
	}

	/** Os elementos de um botão do roteiro; vazio quando ele não está na tela. */
	doBotao(botao: Pick<BotaoTour, 'rotulos' | 'alvo' | 'todos' | 'dentro'>): Element[] {
		if (botao.alvo) {
			if (botao.todos) return [...document.querySelectorAll(botao.alvo)].filter(visivel);
			const el = primeiroVisivel(botao.alvo);
			return el ? [el] : [];
		}
		const [primeiro, ...outros] = botao.rotulos.flatMap(
			(rotulo) => this.porTexto(rotulo, botao.dentro) ?? []
		);
		if (!primeiro) return [];
		// Dois botões do mesmo assunto acendem juntos quando estão lado a lado.
		const caixa = primeiro.parentElement?.parentElement;
		return [primeiro, ...outros.filter((o) => o !== primeiro && caixa?.contains(o))];
	}
}

export function primeiroVisivel(seletor: string): Element | null {
	for (const el of document.querySelectorAll(seletor)) if (visivel(el)) return el;
	return null;
}

/** Do nome para a coisa: o título leva à seção, e o rótulo, ao campo inteiro. */
function inteiro(el: Element, parte: Element): Element {
	if (el.matches(TITULOS)) {
		const secao = el.closest('section, fieldset, details, form, article');
		return secao && secao !== parte && parte.contains(secao) ? secao : el;
	}
	if (el instanceof HTMLLabelElement && el.control && !el.contains(el.control)) {
		const campo = el.parentElement;
		return campo?.contains(el.control) ? campo : el;
	}
	if (el.matches('input, select, textarea')) {
		return el.closest('label') ?? el;
	}
	return el;
}

/** O primeiro texto que se lê no elemento, e onde ele começa. */
function comecoDoTexto(el: Element): DOMRect | null {
	const textos = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, (no) =>
		no.nodeValue?.trim() && !no.parentElement?.closest(NAO_SE_LE)
			? NodeFilter.FILTER_ACCEPT
			: NodeFilter.FILTER_SKIP
	);
	const primeiro = textos.nextNode();
	if (!primeiro) return null;
	const trecho = document.createRange();
	trecho.selectNodeContents(primeiro);
	return trecho.getBoundingClientRect();
}

/**
 * O número fica no canto do botão. Quando o nome começa bem ali, sem respiro (o
 * rótulo de um campo, o título de uma seção), ele cobriria a primeira letra: vai
 * para o lado, ou para cima quando há outra coisa ao lado.
 */
export function lugarDoNumero(el: Element): 'no-canto' | 'ao-lado' | 'acima' {
	const texto = comecoDoTexto(el);
	const caixa = el.getBoundingClientRect();
	if (!texto || texto.left - caixa.left >= 9 || texto.top - caixa.top >= 9) return 'no-canto';
	const fora = el.parentElement?.getBoundingClientRect().left ?? 0;
	// À esquerda só há a margem da tela ou o respiro do cartão.
	return caixa.left >= 28 && caixa.left - fora < 28 ? 'ao-lado' : 'acima';
}

/** A aba (ou o modo de ver) que a tela abre antes de explicar. */
export const acharAba = ({ tipo, valor }: AcaoAbaTour): HTMLElement | null =>
	primeiroVisivel(
		tipo === 'aba' ? `main [role="tab"][data-aba="${valor}"]` : `main [data-segmento="${valor}"]`
	) as HTMLElement | null;

export const estaAberta = (aba: Element): boolean =>
	['aria-selected', 'aria-checked', 'aria-pressed'].some((a) => aba.getAttribute(a) === 'true');

/** Por onde se chega ao módulo: o item do menu, ou o botão "Menu" do celular. */
export function acharNoMenu(modulo: string, href: string, plataforma: PlataformaTour) {
	if (plataforma === 'desktop') {
		if (modulo === 'menu') return primeiroVisivel('#menu-principal');
		// A marca no topo também leva ao Início: o item do menu vem antes dela.
		return (
			primeiroVisivel(`#menu-principal a[href="${href}"]`) ??
			primeiroVisivel(`.lateral a[href="${href}"]`)
		);
	}
	if (modulo === 'menu') return primeiroVisivel('.barra-inferior');
	return (
		primeiroVisivel(`.barra-inferior a[href="${href}"]`) ??
		primeiroVisivel(`.topo-movel a[href="${href}"]`) ??
		primeiroVisivel('.barra-inferior a[href="/menu"]')
	);
}
