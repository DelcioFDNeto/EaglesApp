import { linhasDeTexto } from './alvo';
import {
	abracar,
	comFolga,
	crescer,
	escolherLugar,
	faixas,
	lugaresDoNumero,
	recortar,
	type Caixa,
	type Ponto
} from './geometria';

/**
 * A luz do tour: escurece a tela em volta do botão, marca os cantos dele e
 * acompanha a rolagem.
 *
 * Desenha direto no DOM, só com `transform` e `opacity`, e nada passa pelo
 * Svelte a cada quadro. A posição é sempre a do botão AGORA, mais um desvio que
 * some: mudar de alvo no meio do caminho não dá tranco, e rolar a tela não
 * atrasa a luz. Parada a tela, o laço dorme.
 */

export type Partes = {
	faixas: HTMLElement[];
	quinas: HTMLElement[];
	cantos: HTMLElement[];
	/** O grupo dos quatro cantos, que some quando não há alvo. */
	moldura: HTMLElement;
	toque: HTMLElement;
};

export type Marca = { el: Element; marca: HTMLElement };

type Numerada = Marca & {
	fixa: boolean;
	/** Onde o botão estava quando o texto em volta dele foi lido, e esse texto. */
	origem: Caixa;
	linhas: Caixa[];
	/** A parte do botão que estava à vista, e onde o número cabe nela. */
	parte: Caixa | null;
	lugares: [Ponto, ...Ponto[]];
};

/** As barras do app não rolam e ficam por cima do conteúdo: a luz pode ir à tela toda. */
const FIXOS = '.barra-inferior, .topo-movel, .lateral';
/** O que está em uma destas partes não se mistura com o texto das outras, que passa por trás. */
const PARTES = `main, .gaveta, ${FIXOS}`;

const FOLGA = 7;
const RAIO = 13;
const CANTO = 22;
/** Quanto os cantos passam da luz, e a sobra até o número do vizinho. */
const TRACO = 3;
const VAO = TRACO + 2;
/** Com menos do que isto à vista, na borda da tela, o número sairia cortado. */
const SOBRA = 12;
/** O número fica no máximo a esta distância do botão: o texto mais longe não importa. */
const PERTO = 40;
/** Os cantos chegam de fora e travam no botão. */
const TRAVA = 9;
const ACORDADA = 450;

const saida = (p: number) => 1 - (1 - p) ** 4;
const entre = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
const caixaDe = (el: Element): Caixa => {
	const r = el.getBoundingClientRect();
	return { x: r.x, y: r.y, largura: r.width, altura: r.height };
};
const mesma = (a: Caixa, b: Caixa) =>
	Math.abs(a.y - b.y) < 0.5 &&
	Math.abs(a.x - b.x) < 0.5 &&
	Math.abs(a.altura - b.altura) < 0.5 &&
	Math.abs(a.largura - b.largura) < 0.5;

/** O que passa da área vira uma linha na borda dela: a luz entra junto com o botão. */
function prender(c: Caixa, area: Caixa): Caixa {
	const direita = area.x + area.largura;
	const baixo = area.y + area.altura;
	const x = entre(c.x, area.x, direita);
	const y = entre(c.y, area.y, baixo);
	return {
		x,
		y,
		largura: entre(c.x + c.largura, area.x, direita) - x,
		altura: entre(c.y + c.altura, area.y, baixo) - y
	};
}

export class Mira {
	readonly #partes: Partes;
	readonly #area: () => Caixa;
	readonly #aoDesenhar: (alvo: Caixa | null) => void;
	#alvos: Element[] = [];
	#fixo = false;
	#marcas: Numerada[] = [];
	#desenhada: Caixa | null = null;
	#acesa = false;
	/** De onde a luz vem, em relação a onde o alvo está. */
	#desvio: { caixa: Caixa; desde: number; dura: number } | null = null;
	#quadro = 0;
	#ate = 0;
	#vigia: ResizeObserver;

	constructor(
		partes: Partes,
		opcoes: {
			/** Onde o conteúdo aparece: entre o topo e o cartão do tour. */
			area: () => Caixa;
			/** A cada quadro, onde o alvo está: o balão anda junto. */
			aoDesenhar: (alvo: Caixa | null) => void;
		}
	) {
		this.#partes = partes;
		this.#area = opcoes.area;
		this.#aoDesenhar = opcoes.aoDesenhar;
		addEventListener('scroll', this.acordar, { capture: true, passive: true });
		addEventListener('resize', this.#refazer, { passive: true });
		this.#vigia = new ResizeObserver(this.acordar);
		this.#vigia.observe(document.body);
	}

	destruir(): void {
		cancelAnimationFrame(this.#quadro);
		removeEventListener('scroll', this.acordar, { capture: true });
		removeEventListener('resize', this.#refazer);
		this.#vigia.disconnect();
	}

	/** Ilumina estes elementos juntos. Sem nenhum, a luz fecha. */
	apontar(alvos: Element[], animado: boolean): void {
		const antes = this.#desenhada;
		this.#alvos = alvos;
		this.#fixo = Boolean(alvos[0]?.closest(FIXOS));
		const agora = this.#medir();
		this.#acesa = agora !== null;
		if (!animado) this.#desvio = null;
		else {
			// Sem luz antes, ela abre do meio do alvo; sem alvo agora, fecha no meio de onde estava.
			const ate = agora ?? this.#centro(antes);
			const de = antes && antes.largura > 1 ? antes : this.#centro(ate);
			if (de && ate) {
				const caixa = {
					x: de.x - ate.x,
					y: de.y - ate.y,
					largura: de.largura - ate.largura,
					altura: de.altura - ate.altura
				};
				const longe = Math.hypot(caixa.x, caixa.y);
				this.#desvio = {
					caixa,
					desde: performance.now(),
					dura: 260 + Math.min(200, longe * 0.3)
				};
			}
			if (!agora && antes) this.#desenhada = this.#centro(antes);
		}
		this.#partes.moldura.style.opacity = this.#acesa ? '1' : '0';
		this.acordar();
	}

	marcar(marcas: Marca[]): void {
		const lidas = new Map<Element, Caixa[]>();
		this.#marcas = marcas.map(({ el, marca }) => {
			const pedaco = el.closest(PARTES) ?? document.body;
			const linhas = lidas.get(pedaco) ?? linhasDeTexto(pedaco);
			lidas.set(pedaco, linhas);
			const origem = caixaDe(el);
			const volta = crescer(origem, PERTO);
			return {
				el,
				marca,
				fixa: Boolean(el.closest(FIXOS)),
				origem,
				linhas: linhas.filter((l) => recortar(l, volta)),
				parte: null,
				lugares: [{ x: 0, y: 0 }]
			};
		});
		this.acordar();
	}

	/**
	 * Onde o número cabe na parte do botão que está à vista: com ele pela metade, embaixo do topo
	 * do app, o canto dessa parte pode cair em cima do nome. Só refaz a conta quando ela muda.
	 */
	#lugaresDe(m: Numerada, inteira: Caixa, aVista: Caixa): [Ponto, ...Ponto[]] {
		// O texto anda junto com o botão: a conta é feita no lugar em que os dois foram lidos.
		const parte = {
			...aVista,
			x: aVista.x - inteira.x + m.origem.x,
			y: aVista.y - inteira.y + m.origem.y
		};
		if (!m.parte || !mesma(m.parte, parte)) {
			m.parte = parte;
			m.lugares = lugaresDoNumero(parte, m.linhas, { largura: innerWidth, altura: innerHeight });
		}
		return m.lugares;
	}

	/** Com o aparelho deitado, o texto muda de linha: os números procuram lugar de novo. */
	#refazer = (): void => this.marcar(this.#marcas);

	/** O toque que o tour dá em uma aba, para mostrar onde ela fica. */
	tocar(): void {
		const c = this.#desenhada;
		if (!c) return;
		const meio = `translate(${c.x + c.largura / 2}px, ${c.y + c.altura / 2}px)`;
		this.#partes.toque.animate(
			[
				{ transform: `${meio} scale(0.35)`, opacity: 0.95 },
				{ transform: `${meio} scale(1.15)`, opacity: 0 }
			],
			{ duration: 380, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
		);
	}

	/** A tela pode ter mexido: volta a acompanhar por um instante. */
	acordar = (): void => {
		this.#ate = performance.now() + ACORDADA;
		if (!this.#quadro) this.#quadro = requestAnimationFrame(this.#desenhar);
	};

	#centro(c: Caixa | null): Caixa | null {
		return c && { x: c.x + c.largura / 2, y: c.y + c.altura / 2, largura: 0, altura: 0 };
	}

	#medir(): Caixa | null {
		const vivos = this.#alvos.filter((el) => el.isConnected);
		const junto = abracar(vivos.map(caixaDe).filter((c) => c.largura > 0));
		if (!junto) return null;
		const area = this.#area();
		// As barras vão até o fim da tela, ou até o cartão, quando ele está do lado.
		const tela = { x: 0, y: 0, largura: area.x + area.largura, altura: innerHeight };
		return prender(comFolga(junto, FOLGA, tela), this.#fixo ? tela : area);
	}

	#desenhar = (agora: number): void => {
		const viva = this.#medir();
		let c = viva ?? this.#centro(this.#desenhada) ?? this.#meioDaTela();
		let k = 0;
		if (this.#desvio) {
			const p = entre((agora - this.#desvio.desde) / this.#desvio.dura, 0, 1);
			k = 1 - saida(p);
			const d = this.#desvio.caixa;
			c = {
				x: c.x + d.x * k,
				y: c.y + d.y * k,
				largura: Math.max(0, c.largura + d.largura * k),
				altura: Math.max(0, c.altura + d.altura * k)
			};
			if (p >= 1) this.#desvio = null;
		}
		this.#desenhada = c;
		// Em pixels inteiros: a borda sai nítida, e as faixas não deixam fresta entre elas.
		const x = Math.round(c.x);
		const y = Math.round(c.y);
		const inteira = {
			x,
			y,
			largura: Math.round(c.x + c.largura) - x,
			altura: Math.round(c.y + c.altura) - y
		};
		this.#escurecer(inteira);
		this.#cantear(inteira, k * TRAVA);
		this.#numerar(viva);
		this.#aoDesenhar(viva);

		const continua = this.#desvio || agora < this.#ate;
		this.#quadro = continua ? requestAnimationFrame(this.#desenhar) : 0;
	};

	#meioDaTela(): Caixa {
		return { x: innerWidth / 2, y: innerHeight / 2, largura: 0, altura: 0 };
	}

	#escurecer(c: Caixa) {
		const tela = { largura: innerWidth, altura: innerHeight };
		faixas(c, tela).forEach((f, i) => {
			this.#partes.faixas[i]!.style.transform =
				`translate(${f.x}px, ${f.y}px) scale(${f.largura}, ${f.altura})`;
		});
		const escala = Math.min(1, c.largura / 2 / RAIO, c.altura / 2 / RAIO);
		const r = RAIO * escala;
		this.#nosCantos(c, r, (i, x, y) => {
			this.#partes.quinas[i]!.style.transform = `translate(${x}px, ${y}px) scale(${escala})`;
		});
	}

	#cantear(c: Caixa, fora: number) {
		const maior = crescer(c, fora + TRACO);
		const escala = Math.min(1, maior.largura / 2.3 / CANTO, maior.altura / 2.3 / CANTO);
		this.#nosCantos(maior, CANTO * escala, (i, x, y) => {
			this.#partes.cantos[i]!.style.transform = `translate(${x}px, ${y}px) scale(${escala})`;
		});
	}

	/** Os quatro cantos de dentro da caixa: cima-esquerda, cima-direita, baixo-direita, baixo-esquerda. */
	#nosCantos(c: Caixa, lado: number, por: (i: number, x: number, y: number) => void) {
		const direita = c.x + c.largura - lado;
		const baixo = c.y + c.altura - lado;
		por(0, c.x, c.y);
		por(1, direita, c.y);
		por(2, direita, baixo);
		por(3, c.x, baixo);
	}

	/** As etiquetas dos outros botões acompanham cada um, e dão lugar à luz do vizinho. */
	#numerar(luz: Caixa | null) {
		if (this.#marcas.length === 0) return;
		const tela = { x: 0, y: 0, largura: innerWidth, altura: innerHeight };
		const area = this.#area();
		const quadro = luz && comFolga(luz, VAO, tela);
		for (const m of this.#marcas) {
			const { marca } = m;
			const inteira = caixaDe(m.el);
			const v = prender(inteira, m.fixa ? tela : area);
			const some = v.largura < SOBRA || v.altura < SOBRA;
			marca.style.visibility = some ? 'hidden' : 'visible';
			if (some) continue;
			marca.style.transform = `translate(${v.x}px, ${v.y}px)`;
			const lugar = escolherLugar(this.#lugaresDe(m, inteira, v), v, quadro);
			// No topo da tela, o número entra em vez de ficar cortado.
			marca.style.setProperty('--numero', `${lugar.x}px ${Math.max(lugar.y, 3 - v.y)}px`);
			marca.style.width = `${v.largura}px`;
			marca.style.height = `${v.altura}px`;
			// A menor fica por cima: o botão ganha da parte da tela em que ele está.
			marca.style.zIndex = String(Math.max(1, 9999 - Math.round(v.largura * v.altura * 0.01)));
		}
	}
}
