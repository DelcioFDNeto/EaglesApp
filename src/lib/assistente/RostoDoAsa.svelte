<script lang="ts">
	import { ROSTO_DO_ASA } from '$ui/arte';
	import { conversa } from './estado-conversa.svelte';

	/**
	 * O rosto do Asa dentro da conversa. O bico acompanha a resposta: fechado enquanto ele pensa,
	 * abrindo e fechando enquanto escreve. Ela acaba, ele para.
	 */
	let { tamanho }: { tamanho: number } = $props();
</script>

<span class="rosto" style:width="{tamanho}px" style:height="{tamanho}px">
	<img src={ROSTO_DO_ASA} alt="" width={tamanho} height={tamanho} />
	<img
		class="bico"
		class:pensando={conversa.enviando && !conversa.chegando}
		class:falando={conversa.chegando !== ''}
		src="/arte/p/asa-bico-162.webp"
		alt=""
		width={tamanho}
		height={tamanho}
	/>
</span>

<style>
	.rosto {
		position: relative;
		flex: none;
	}
	img {
		position: absolute;
		inset: 0;
	}
	/* O bico fechado cobre o aberto. */
	.bico {
		opacity: 0;
	}
	.pensando {
		opacity: 1;
	}
	.falando {
		animation: falar 1.1s step-end infinite;
	}
	@keyframes falar {
		0%,
		30%,
		54%,
		90% {
			opacity: 0;
		}
		14%,
		46%,
		78% {
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.falando {
			animation: none;
		}
	}
</style>
