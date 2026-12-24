<script module lang="ts">
	import { ARTE } from '$ui/arte';

	const BRACO = '/arte/p/asa-braco-240.webp';
	const CORPO = '/arte/p/asa-corpo-240.webp';
	const OLHOS = '/arte/p/asa-olhos-320.webp';

	/** Baixa o joinha enquanto a pessoa confere o cartão, para o braço subir na hora. */
	export function prepararJoinha(): void {
		for (const src of [BRACO, CORPO, OLHOS]) new Image().src = src;
	}
</script>

<script lang="ts">
	/**
	 * O Asa de corpo inteiro, em camadas do mesmo tamanho: uma vai por cima da outra. Ele só entra
	 * quando o desenho terminou de baixar, e cada gesto acontece uma vez.
	 */
	let {
		gesto,
		parado = false
	}: {
		/** `oi`: entra e pisca. `joinha`: o braço sobe, e ele fecha os olhos, contente. */
		gesto: 'oi' | 'joinha';
		/** Já fez o gesto antes: só aparece. */
		parado?: boolean;
	} = $props();

	let baixadas = $state(0);
	const baixou = () => void baixadas++;
	const pronto = $derived(baixadas === (gesto === 'joinha' ? 2 : 1));
	/** Fechar e abrir o painel recomeça as animações da tela: o joinha é de quando gravou. */
	let fez = $state(false);
</script>

<div class="asa {gesto}" class:pronto class:mexe={pronto && !parado && !fez}>
	{#if gesto === 'joinha'}
		<img class="braco" src={BRACO} alt="" onload={baixou} />
		<img src={CORPO} alt="" onload={baixou} />
	{:else}
		<img src={ARTE.asa.src} alt="" onload={baixou} />
	{/if}
	<img class="olhos" src={OLHOS} alt="" onanimationend={() => (fez = gesto === 'joinha')} />
</div>

<style>
	.asa {
		position: relative;
		aspect-ratio: 1000 / 996;
		opacity: 0;
	}
	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.pronto {
		opacity: 1;
	}
	.olhos {
		opacity: 0;
	}
	/* No ombro. */
	.braco {
		transform-origin: 33.9% 63.6%;
	}

	@media (prefers-reduced-motion: no-preference) {
		.mexe {
			animation: chegar 420ms var(--ease-saida);
		}
		.mexe.oi .olhos {
			animation: fechar-os-olhos 130ms 900ms;
		}
		.mexe.joinha .olhos {
			animation: fechar-os-olhos 520ms 620ms;
		}
		/* Passa um pouco do ponto e volta. */
		.mexe.joinha .braco {
			animation: subir-o-braco 560ms cubic-bezier(0.45, 0, 0.25, 1.35) 180ms backwards;
		}
	}
	@keyframes chegar {
		from {
			opacity: 0;
			transform: translateY(16px) scale(0.96);
		}
	}
	@keyframes fechar-os-olhos {
		from,
		to {
			opacity: 1;
		}
	}
	@keyframes subir-o-braco {
		from {
			transform: rotate(-55deg);
		}
	}
</style>
