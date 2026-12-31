import { onMount } from 'svelte';
import { gravacoes } from '$lib/api';
import { aoMudar } from '$lib/mudancas';
import { SEM_RESPOSTA } from '$lib/pedir';

/** Sem sossegar em três respostas, o que a pessoa está gravando já é o mais novo que existe. */
const TENTATIVAS = 3;

/** As mensagens do navegador vêm em inglês, e não dizem nada a quem usa o app. */
const motivo = (e: unknown): string =>
	e instanceof Error && !(e instanceof TypeError) && e.name !== 'AbortError'
		? e.message
		: SEM_RESPOSTA;

type Tela<T> = {
	/** Pede o que a tela mostra. O que der errado vira um `Error` com a frase para ela (`pedir.ts`). */
	buscar: () => Promise<T>;
	/** Põe na tela, também a cada atualização: não mexe no que a pessoa está preenchendo. */
	mostrar: (dados: T) => void;
	/** O que veio é para editar: depois que entra na tela, não troca mais sozinho. */
	formulario?: boolean;
	/** Falso enquanto trocar os dados atrapalharia: um formulário aberto por cima deles. */
	podeAtualizar?: () => boolean;
};

/**
 * Como uma tela carrega. Para chamar no começo dela, com `onMount(tela.carregar)`:
 *
 *     {#if tela.erro && tela.carregou}<Aviso tom="erro">{tela.erro}</Aviso>{/if}
 *     {#if tela.carregando}<Esqueleto />
 *     {:else if !tela.carregou}<FalhaAoCarregar motivo={tela.erro} aoTentar={tela.carregar} />
 *     {:else}…{/if}
 *
 * Daí em diante, ela se atualiza sozinha quando os dados podem ter mudado (`mudancas.ts`): no lugar e
 * em silêncio. Se a resposta não vier, fica o que já estava, e a tela só diz por quê se ele ficou velho
 * com certeza.
 */
export function carregamento<T>({ buscar, mostrar, formulario, podeAtualizar }: Tela<T>) {
	let carregou = $state(false);
	let erro = $state<string>();
	/** A pessoa pediu, e a resposta ainda não chegou. */
	let pedindo = $state(false);
	let ultimo = 0;

	const ocupada = () => (formulario && carregou) || podeAtualizar?.() === false;

	function entrou(dados: T) {
		mostrar(dados);
		carregou = true;
		erro = undefined;
	}

	/**
	 * A pedido da pessoa: a primeira vez, "Tentar de novo" e depois de gravar algo. Quem gravou põe na
	 * tela o que foi salvo antes de chamar: com sinal fraco a resposta demora, e a próxima edição parte
	 * do que está à vista.
	 */
	async function carregar(): Promise<void> {
		const este = ++ultimo;
		pedindo = true;
		try {
			const dados = await buscar();
			if (este === ultimo) entrou(dados);
		} catch (e) {
			if (este === ultimo) erro = motivo(e);
		} finally {
			if (este === ultimo) pedindo = false;
		}
	}

	/** A pessoa escolheu outro filtro ou mês: o que está na tela não responde mais a ela. */
	function recomecar(): Promise<void> {
		carregou = false;
		erro = undefined;
		return carregar();
	}

	async function atualizar(): Promise<void> {
		if (pedindo || ocupada()) return;
		const este = ++ultimo;
		try {
			for (let vez = 0; vez < TENTATIVAS; vez += 1) {
				const antes = gravacoes();
				const dados = await buscar();
				if (este !== ultimo || ocupada()) return;
				// Se a pessoa gravou algo nesse meio-tempo, a resposta pode ser de antes disso.
				if (gravacoes() === antes) return entrou(dados);
			}
		} catch {
			// Fica o que já estava na tela, e a próxima volta tenta de novo.
		}
	}

	onMount(() => {
		const parar = aoMudar((gravou) => void (gravou && !ocupada() ? carregar() : atualizar()));
		return () => {
			ultimo += 1;
			parar();
		};
	});

	return {
		get carregou() {
			return carregou;
		},
		/** Por que não carregou. A tela também usa para o que der errado nas ações dela. */
		get erro() {
			return erro;
		},
		set erro(frase: string | undefined) {
			erro = frase;
		},
		/** Para a tela que esmaece o que mostra enquanto o filtro novo não responde. */
		get pedindo() {
			return pedindo;
		},
		/** Ainda sem nada para mostrar, nem o motivo. */
		get carregando() {
			return !carregou && !erro;
		},
		carregar,
		recomecar
	};
}
