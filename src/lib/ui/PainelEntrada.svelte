<script lang="ts">
	import type { Snippet } from 'svelte';
	import Arena from '$lib/arena/Arena.svelte';

	let { children }: { children: Snippet } = $props();
</script>

<!--
	Telas sem sessão (entrar, convite, esqueci/nova senha, pedir acesso) no
	cenário Arena, o mesmo do cadastro pelo link: quem chega aos Eagles vê a
	mesma casa do começo ao fim. Desktop: a águia planando à esquerda.
-->
<Arena cena="entrada">
	<div class="entrada">
		<aside class="painel-marca" aria-hidden="true">
			<div class="marca-grande">
				<span class="luz"></span>
				<img
					class="planando"
					src="/arte/aguia-planando.svg"
					alt=""
					width="400"
					height="200"
					decoding="async"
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
			max-width: 34rem;
		}

		/* A luz que a águia atravessa. */
		.luz {
			position: absolute;
			left: 50%;
			top: 22%;
			width: 120%;
			aspect-ratio: 1;
			transform: translate(-50%, -50%);
			border-radius: 50%;
			background: radial-gradient(circle, rgb(200 32 47 / 0.34), transparent 62%);
			pointer-events: none;
		}

		.planando {
			position: relative;
			width: min(460px, 100%);
			height: auto;
			filter: drop-shadow(0 18px 30px rgb(0 0 0 / 0.45));
			animation: entra-planando 1100ms var(--ease-saida) 100ms both;
		}

		/* Entra uma vez, vinda de baixo à esquerda, e fica. */
		@keyframes entra-planando {
			from {
				opacity: 0;
				transform: translate(-70px, 50px) rotate(-8deg) scale(0.86);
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
		.planando {
			animation: none;
		}
	}
</style>
