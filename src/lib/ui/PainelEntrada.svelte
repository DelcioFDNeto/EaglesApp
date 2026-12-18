<script lang="ts">
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';
	import Arena from '$lib/arena/Arena.svelte';

	let { children }: { children: Snippet } = $props();

	let aguia: HTMLImageElement | undefined = $state();
	let chegou = $state(false);

	// A águia entra quando a imagem carrega, e não no vazio. Sem `onload` nem `use:`
	// na <img>: no HTML do servidor eles viram código embutido, que a CSP bloqueia.
	onMount(() => {
		if (aguia?.complete) chegou = true;
		else aguia?.addEventListener('load', () => (chegou = true), { once: true });
	});
</script>

<!--
	Telas sem sessão (entrar, convite, esqueci/nova senha, pedir acesso) no
	cenário Arena, o mesmo do cadastro pelo link: quem chega aos Eagles vê a
	mesma casa do começo ao fim. Desktop: a águia das estrelas (2 de ouro e 2 de prata) à esquerda.
-->
<Arena cena="entrada">
	<div class="entrada">
		<aside class="painel-marca" aria-hidden="true">
			<div class="marca-grande">
				<!-- lazy: no celular este painel não aparece e a imagem nem é baixada. -->
				<img
					class="aguia"
					class:chegou
					src="/arte/aguia-tres-estrelas.webp"
					alt=""
					width="1240"
					height="833"
					loading="lazy"
					decoding="async"
					bind:this={aguia}
				/>
				<p class="nome">Eagles</p>
				<p class="frase">Encontros, PGs e escalas dos Eagles num só lugar.</p>
			</div>
		</aside>
		<div class="lado-formulario">
			{@render children()}
		</div>
	</div>
</Arena>

<style>
	.painel-marca {
		display: none;
	}

	@media (min-width: 960px) {
		.entrada {
			display: grid;
			grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
			min-height: 100dvh;
		}

		.painel-marca {
			position: relative;
			display: grid;
			place-items: center;
			padding: var(--esp-7);
		}

		.marca-grande {
			position: relative;
			display: flex;
			flex-direction: column;
			align-items: center;
			text-align: center;
			gap: var(--esp-2);
			max-width: 44rem;
		}

		.aguia {
			width: 100%;
			height: auto;
			opacity: 0;
		}

		/* Entra uma vez, quando a imagem chega, e fica. */
		.chegou {
			opacity: 1;
			animation: aguia-chega 900ms var(--ease-saida) both;
		}

		@keyframes aguia-chega {
			from {
				opacity: 0;
				transform: translateY(36px) scale(0.92);
			}
		}

		.nome {
			position: relative;
			font-family: var(--fonte-titulo);
			font-size: 3.5rem;
			font-weight: 800;
			letter-spacing: -0.04em;
			line-height: 1;
			color: #ffffff;
		}

		.frase {
			position: relative;
			font-size: var(--texto-lg);
			color: #e4d8d8;
			text-wrap: balance;
			max-width: 30ch;
		}

		.lado-formulario {
			display: grid;
			background: rgb(29 13 17 / 0.74);
			border-left: 1px solid rgb(239 90 102 / 0.14);
		}

		/* No desktop a marca já está no painel: o formulário não repete. */
		.lado-formulario :global(header .marca),
		.lado-formulario :global(header .brasao) {
			display: none;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.chegou {
			animation: none;
		}
	}
</style>
