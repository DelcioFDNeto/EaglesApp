import { goto } from '$app/navigation';
import { api } from '$lib/api';
import { sessao } from '$lib/sessao.svelte';
import { pularProximaTransicao } from '$lib/transicoes';
import { acharAba, acharNoMenu, estaAberta, Leitura, primeiroVisivel } from './alvo';
import { tour } from './estado.svelte';
import type { Motor } from './motor.svelte';
import type { BotaoTour, ModuloTour, PassoTour, RotaTour, TelaTour } from './roteiro';

/**
 * Prepara a tela de cada passo: abre o endereço, a aba e a gaveta, espera a
 * tela assentar e acha os botões. Quem desenha a luz é `mira.ts`.
 *
 * Um passo novo nunca espera o anterior: cada um chega com o seu `sinal`, e o
 * que ficou para trás para no meio.
 */

/** O que a luz mostra, e os outros botões que dá para tocar. */
export type Cena = {
	alvos: Element[];
	pinos: { botao: BotaoTour; el: Element }[];
};

/** Onde fica a página de cada coisa que o tour mostra com um exemplo. */
const PAGINA = {
	encontro: '/eventos',
	subgrupo: '/grupos',
	pessoa: '/pessoas',
	emblema: '/emblemas',
	premiacao: '/hall-da-fama/premiacoes'
} as const;

const ID = '[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}';

export function combina(rota: RotaTour, caminho: string): boolean {
	if (typeof rota === 'string') return rota === caminho;
	// A premiação é achada pelo ano; o resto, pelo id.
	const qual = rota.de === 'premiacao' ? '\\d{4}' : ID;
	return new RegExp(`^${PAGINA[rota.de]}/${qual}$`).test(caminho);
}

type DaLista = {
	id: string;
	estagio?: string;
	cargos?: unknown[];
	ativo?: boolean;
	regra?: unknown;
	ano?: number;
};

async function listar(caminho: string, campo: string): Promise<DaLista[]> {
	const r = await api.get(caminho);
	return r.ok ? ((await r.json())[campo] ?? []) : [];
}

/** Um exemplo de verdade, entre o que a pessoa já pode abrir. */
const EXEMPLOS: Record<keyof typeof PAGINA, () => Promise<string | number | undefined>> = {
	encontro: async () =>
		sessao.dados?.proximoEvento?.id ?? (await listar('/api/eventos', 'eventos'))[0]?.id,
	subgrupo: async () => (await listar('/api/grupos', 'grupos'))[0]?.id,
	pessoa: async () => {
		const outras = (await listar('/api/pessoas', 'pessoas')).filter(
			(p) => p.id !== sessao.dados?.pessoaId
		);
		// Quem ainda não é membro mostra a caminhada inteira, com os botões dela.
		const chegando = outras.find((p) => p.estagio !== 'membro' && !p.cargos?.length);
		return (chegando ?? outras[0])?.id;
	},
	// Um emblema da liderança mostra mais: é ela quem entrega e quem tira.
	emblema: async () => {
		const emUso = (await listar('/api/emblemas', 'emblemas')).filter((e) => e.ativo);
		return (emUso.find((e) => !e.regra) ?? emUso[0])?.id;
	},
	// A lista vem da mais nova para a mais antiga.
	premiacao: async () => (await listar('/api/hall/premiacoes', 'edicoes'))[0]?.ano
};

const raizDe = (tela: TelaTour) => (tela.gaveta ? '.gaveta' : 'main');
const noTour = (no: Node) =>
	Boolean((no instanceof Element ? no : no.parentElement)?.closest('.tour'));

/** Sem mexer por este tempo, a tela assentou. */
const QUIETO = 100;
const LIMITE = 2600;

type Pedido = { animado: boolean; sinal: AbortSignal };

export class Palco {
	readonly #motor: Motor;
	readonly #tocar: (el: Element, sinal: AbortSignal) => Promise<void>;
	#exemplos = new Map<string, Promise<string | number | undefined>>();
	/** A tela que já assentou, com a aba certa: nos passos seguintes dela não se espera nada. */
	#pronta: string | null = null;
	/** Onde os botões estão, até a tela mudar. Vale só para a tela em que foi lido. */
	#achados: { tela: string; onde: Map<string, Element[]> } | null = null;
	/** O que o tour já abriu nesta tela. Se o botão não estava lá dentro, ele não está na tela. */
	#abertas = new Set<string>();
	#indoPara: { endereco: string; chegar: Promise<void> } | null = null;
	#ultimaMudanca = 0;
	#aviso: ReturnType<typeof setTimeout> | undefined;
	#olho: MutationObserver;

	constructor(
		motor: Motor,
		opcoes: {
			/** Leva a luz até ali e mostra o toque, antes de abrir uma aba. */
			tocar: (el: Element, sinal: AbortSignal) => Promise<void>;
			/** A tela mudou enquanto a pessoa lia. */
			aoMudar: () => void;
		}
	) {
		this.#motor = motor;
		this.#tocar = opcoes.tocar;
		this.#olho = new MutationObserver((mudancas) => {
			if (mudancas.every((m) => noTour(m.target))) return;
			this.#mexeu();
			clearTimeout(this.#aviso);
			this.#aviso = setTimeout(opcoes.aoMudar, QUIETO);
		});
		this.#olho.observe(document.body, {
			subtree: true,
			childList: true,
			characterData: true,
			attributes: true,
			attributeFilter: ['hidden', 'inert', 'open', 'aria-busy', 'aria-expanded', 'aria-selected']
		});
	}

	destruir(): void {
		this.#olho.disconnect();
		clearTimeout(this.#aviso);
	}

	#mexeu() {
		this.#ultimaMudanca = performance.now();
		this.#achados = null;
	}

	/** Espera a tela parar de mudar. Se ela já estava parada, segue na hora. */
	#assentar(raiz: string, sinal: AbortSignal): Promise<void> {
		const comeco = performance.now();
		return new Promise((pronto) => {
			const conferir = () => {
				const agora = performance.now();
				const lendo = document.querySelector(
					`${raiz}[aria-busy="true"], ${raiz} [aria-busy="true"], ${raiz} .esqueleto`
				);
				const parou = !lendo && agora - this.#ultimaMudanca >= QUIETO;
				if (parou || sinal.aborted || agora - comeco > LIMITE) pronto();
				else setTimeout(conferir, 35);
			};
			conferir();
		});
	}

	/** O endereço da tela; `null` quando não há nenhum exemplo para mostrar. */
	async #enderecoDe(rota: RotaTour): Promise<string | null> {
		if (typeof rota === 'string') return rota;
		if (combina(rota, location.pathname)) return location.pathname;
		let id = this.#exemplos.get(rota.de);
		if (!id) {
			id = EXEMPLOS[rota.de]().catch(() => {
				// Sem rede agora: da próxima vez, tenta de novo.
				this.#exemplos.delete(rota.de);
				return undefined;
			});
			this.#exemplos.set(rota.de, id);
		}
		const achado = await id;
		return achado ? `${PAGINA[rota.de]}/${achado}` : null;
	}

	/** Abre o endereço da tela. `false` quando não há exemplo ou a pessoa já foi para outro passo. */
	async #abrirEndereco(tela: TelaTour, { animado, sinal }: Pedido): Promise<boolean> {
		const endereco = await this.#enderecoDe(tela.rota);
		if (sinal.aborted || !endereco) return false;
		if (this.#indoPara?.endereco === endereco) {
			await this.#indoPara.chegar;
		} else if (location.pathname !== endereco || this.#indoPara) {
			if (!animado) pularProximaTransicao();
			// Troca o endereço sem encher o histórico: o "voltar" do aparelho sai do tour.
			const chegar = goto(endereco, { keepFocus: true, replaceState: true }).finally(() => {
				if (this.#indoPara?.endereco === endereco) this.#indoPara = null;
				this.#mexeu();
			});
			this.#indoPara = { endereco, chegar };
			await chegar;
		}
		return !sinal.aborted;
	}

	async #clicar(el: Element, tela: TelaTour, { animado, sinal }: Pedido): Promise<boolean> {
		if (animado) await this.#tocar(el, sinal);
		if (sinal.aborted) return false;
		// `detail` 1 é o toque de um dedo: com movimento, a aba entra de lado.
		el.dispatchEvent(
			new MouseEvent('click', { bubbles: true, cancelable: true, detail: animado ? 1 : 0 })
		);
		this.#mexeu();
		await this.#assentar(raizDe(tela), sinal);
		return !sinal.aborted;
	}

	/** Abre a tela do passo e diz o que iluminar. `null` quando a pessoa já foi para outro passo. */
	async montar(passo: PassoTour, pedido: Pedido): Promise<Cena | null> {
		const { tela, modulo } = passo;
		const { sinal } = pedido;
		const abertura = passo.tipo === 'modulo';
		const gaveta = this.#motor.plataforma === 'mobile' && tela.gaveta && !abertura;
		if (tour.menuMovelSolicitado !== gaveta) {
			tour.menuMovelSolicitado = gaveta;
			this.#mexeu();
		}

		if (abertura) {
			// A luz mostra por onde se chega, e a primeira tela já abre por trás.
			this.#pronta = null;
			void this.#abrirEndereco(tela, pedido);
			const item = acharNoMenu(modulo.id, modulo.href, this.#motor.plataforma);
			return { alvos: item ? [item] : [], pinos: [] };
		}
		if (passo.tipo === 'fim') return { alvos: [], pinos: [] };

		if (this.#pronta !== tela.id) {
			this.#pronta = null;
			this.#abertas.clear();
			if (!(await this.#abrirEndereco(tela, pedido))) {
				if (sinal.aborted) return null;
				const todos = tela.botoes.map((b) => b.id);
				this.#motor.definirAusentes(tela.id, todos);
				return { alvos: [], pinos: [] };
			}
			await this.#assentar(raizDe(tela), sinal);
			if (sinal.aborted) return null;
			// Nem todo papel tem as abas: na página do encontro, o membro vê uma tela só.
			const aba = tela.aba && acharAba(tela.aba);
			if (aba && !estaAberta(aba) && !(await this.#clicar(aba, tela, pedido))) return null;
			this.#pronta = tela.id;
		}

		const { botao } = passo;
		if (botao?.abre && !this.#ler(tela).has(botao.id)) {
			const porta = primeiroVisivel(botao.abre);
			this.#abertas.add(botao.abre);
			if (porta && !(await this.#clicar(porta, tela, pedido))) return null;
			this.#achados = null;
		}
		return this.#cena(passo);
	}

	/** Olha a tela de novo, sem abrir nada. `null` se ela ainda não está pronta. */
	reler(passo: PassoTour): Cena | null {
		const olhando = passo.tipo !== 'modulo' && passo.tipo !== 'fim';
		return olhando && this.#pronta === passo.tela.id ? this.#cena(passo) : null;
	}

	/** Onde cada botão está agora. O que falta vai para o "Também aparece aqui" (TG-03). */
	#ler(tela: TelaTour): Map<string, Element[]> {
		if (this.#achados?.tela === tela.id) return this.#achados.onde;
		const leitura = new Leitura(raizDe(tela));
		const achados = new Map<string, Element[]>();
		const ausentes: string[] = [];
		for (const b of tela.botoes) {
			const els = leitura.doBotao(b);
			const daParaAbrir = b.abre && !this.#abertas.has(b.abre) && primeiroVisivel(b.abre);
			if (els.length > 0) achados.set(b.id, els);
			else if (!daParaAbrir) ausentes.push(b.id);
		}
		this.#achados = { tela: tela.id, onde: achados };
		this.#motor.definirAusentes(tela.id, ausentes);
		return achados;
	}

	#cena(passo: PassoTour): Cena {
		const { tela, botao } = passo;
		const achados = this.#ler(tela);
		const pinos = tela.botoes
			.filter((b) => b.id !== botao?.id && achados.has(b.id))
			.map((b) => ({ botao: b, el: achados.get(b.id)![0]! }));
		if (botao) return { alvos: achados.get(botao.id) ?? [], pinos };
		if (passo.tipo === 'mais') return { alvos: [], pinos };
		const alvo = tela.alvo
			? primeiroVisivel(tela.alvo)
			: ((tela.aba && acharAba(tela.aba)) ??
				primeiroVisivel('main .cabecalho-tela, main header, main h1'));
		return { alvos: alvo ? [alvo] : [], pinos };
	}
}

/** A tela do roteiro que está aberta agora, com a aba certa. */
export function telaAberta(modulos: readonly ModuloTour[]): TelaTour | null {
	const aqui = modulos
		.flatMap((m) => m.telas)
		.filter((t) => !t.gaveta && combina(t.rota, location.pathname));
	return (
		aqui.find((t) => {
			const aba = t.aba && acharAba(t.aba);
			return aba && estaAberta(aba);
		}) ??
		aqui.find((t) => !t.aba) ??
		aqui[0] ??
		null
	);
}
