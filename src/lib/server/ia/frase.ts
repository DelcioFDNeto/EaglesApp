/**
 * Uma frase em palavras simples, para reconhecer expressões sem depender de acento, maiúscula nem
 * pontuação. Guarda de onde veio cada palavra: o que sobra sai como a pessoa escreveu.
 */

/**
 * Minúsculas, sem acento nem pontuação. "Março" vira `mesdemarco` ("Marco" é nome de gente), e
 * "19:30", `19h30`: um horário é uma palavra só, escrito de um jeito ou de outro.
 */
export function normalizar(texto: string): string {
	return texto
		.normalize('NFC')
		.replace(/março/gi, ' mesdemarco ')
		.replace(/(?<![\p{L}\p{N}])(\d{1,2}):(\d{2})(?!\d)/gu, '$1h$2')
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9/]+/g, ' ')
		.replace(/(?<!\d)\/|\/(?!\d)/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

/** Singular aproximado, igual dos dois lados da comparação ("comidas" e "comida"). */
export function raiz(palavra: string): string {
	if (palavra === 'pgs') return 'pg';
	if (palavra.length <= 3) return palavra;
	return palavra.replace(/oes$/, 'ao').replace(/(?<=[aeiou])s$/, '');
}

/** As palavras de um título ou nome, para comparar com o que sobrou da pergunta. */
export function palavrasDe(texto: string): string[] {
	return normalizar(texto).split(' ').filter(Boolean).map(raiz);
}

/** Uma expressão de palavras inteiras, para tirar da frase: em qualquer lugar, no começo, no fim. */
export const re = (fonte: string) => new RegExp(`(?<= )(?:${fonte})(?= )`);
export const noComeco = (fonte: string) => new RegExp(`(?<=^ )(?:${fonte})(?= )`);
export const noFim = (fonte: string) => new RegExp(`(?<= )(?:${fonte})(?= $)`);

/** `n`: a palavra normalizada; `de` e `ate`: o trecho do texto; `i`: a ordem dela no texto. */
type Palavra = { n: string; de: number; ate: number; i: number };

const lerPalavras = (texto: string): Palavra[] =>
	[...texto.matchAll(/(?<![\p{L}\p{N}])\d{1,2}:\d{2}(?!\d)|[\p{L}\p{M}\p{N}/]+/gu)]
		.flatMap((m) =>
			normalizar(m[0])
				.split(' ')
				.filter(Boolean)
				.map((n) => ({ n, de: m.index, ate: m.index + m[0].length }))
		)
		.map((p, i) => ({ ...p, i }));

const contar = (texto: string, letra: string) => texto.split(letra).length - 1;

export class Frase {
	private palavras: Palavra[];
	/** As palavras que ainda estão na frase, com um espaço em cada ponta. */
	private t = '';

	constructor(
		private readonly texto: string,
		palavras: Palavra[] = lerPalavras(texto)
	) {
		this.palavras = palavras;
		this.juntar();
	}

	copia(): Frase {
		return new Frase(this.texto, [...this.palavras]);
	}

	private juntar() {
		this.t = ` ${this.palavras.map((p) => p.n).join(' ')} `;
	}

	/** Tira a primeira ocorrência e devolve o que casou. */
	tirar(expressao: RegExp): RegExpMatchArray | null {
		const m = this.t.match(expressao);
		if (m) this.recortar(contar(this.t.slice(0, m.index), ' ') - 1, contar(m[0], ' ') + 1);
		return m;
	}

	/** Tira a primeira ocorrência e devolve como a pessoa a escreveu. */
	tirarEscrito(expressao: RegExp): string | null {
		const m = this.t.match(expressao);
		return m
			? this.recortar(contar(this.t.slice(0, m.index), ' ') - 1, contar(m[0], ' ') + 1)
			: null;
	}

	private recortar(de: number, quantas: number): string {
		const tiradas = new Frase(this.texto, this.palavras.splice(de, quantas));
		this.juntar();
		return tiradas.escrito();
	}

	/** Tira a primeira ocorrência só se a leitura dela valer; devolve a leitura. */
	tirarSe<T>(expressao: RegExp, ler: (m: RegExpMatchArray) => T | null): T | null {
		const m = this.t.match(expressao);
		const lido = m && ler(m);
		if (lido) this.tirar(expressao);
		return lido;
	}

	/** Tira todas as ocorrências; diz se havia alguma. */
	tirarTodas(expressao: RegExp): string[] {
		const achadas: string[] = [];
		for (let m = this.tirar(expressao); m; m = this.tirar(expressao)) achadas.push(m[0]);
		return achadas;
	}

	tem(expressao: RegExp): boolean {
		return expressao.test(this.t);
	}

	/** As palavras que sobraram, normalizadas. */
	resto(): string[] {
		return this.palavras.map((p) => p.n);
	}

	/** O que sobrou, como a pessoa escreveu. O que saiu do meio não deixa buraco. */
	escrito(): string {
		let escrito = '';
		this.palavras.forEach((p, k) => {
			const antes = this.palavras[k - 1];
			const vizinha = antes?.i === p.i - 1;
			if (antes?.de === p.de) return;
			if (antes) escrito += vizinha ? this.texto.slice(antes.ate, p.de) : ' ';
			escrito += this.texto.slice(p.de, p.ate);
		});
		const fecha = contar(escrito, '(') > contar(escrito, ')');
		return fecha ? `${escrito})` : escrito;
	}

	/** Tira as primeiras palavras e devolve como a pessoa as escreveu. */
	tomar(quantas: number): string {
		return this.recortar(0, quantas);
	}

	/** Fica só com as primeiras palavras. */
	manter(quantas: number) {
		this.recortar(quantas, this.palavras.length);
	}

	/** Os trechos do texto que não são para reconhecer: continuam em `escrito`. */
	esconder(trechos: ReadonlyArray<readonly [de: number, ate: number]>) {
		this.palavras = this.palavras.map((p) =>
			trechos.some(([de, ate]) => p.de < ate && p.ate > de) ? { ...p, n: '·' } : p
		);
		this.juntar();
	}

	/** Em duas: as palavras de antes e as de depois de um ponto do texto. */
	partir(posicao: number): [antes: Frase, depois: Frase] {
		const lado = (antes: boolean) =>
			new Frase(
				this.texto,
				this.palavras.filter((p) => p.de < posicao === antes)
			);
		return [lado(true), lado(false)];
	}
}
