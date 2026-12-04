<script lang="ts">
	import { onMount } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import CartaoRevelado from './CartaoRevelado.svelte';
	import type { Ficha } from './estado';

	/**
	 * Fim do cadastro: o título confirma, o cartão é revelado e, quando ele
	 * termina de virar, chegam a mensagem, os próximos passos e as ações.
	 */
	let { ficha, menor, onrecomecar }: { ficha: Ficha; menor: boolean; onrecomecar: () => void } =
		$props();

	const passos = $derived(
		menor
			? [
					'A liderança confere sua ficha',
					'Ela fala com seu responsável',
					'Vocês combinam os próximos passos'
				]
			: [
					'A liderança confere sua ficha',
					'Você recebe o convite no WhatsApp',
					'Você entra no app e encontra seu PG'
				]
	);

	let titulo: HTMLElement | undefined = $state();

	// Leitor de tela e teclado começam pela confirmação.
	onMount(() => titulo?.focus());
</script>

<div class="final">
	<h1 class="titulo" tabindex="-1" bind:this={titulo}>
		<svg class="visto" viewBox="0 0 52 52" width="30" height="30" aria-hidden="true">
			<circle cx="26" cy="26" r="24" />
			<path d="M15 27l7 7 15-16" />
		</svg>
		<span>Ficha enviada!</span>
	</h1>

	<CartaoRevelado {ficha} {menor} />

	<div class="depois">
		<p class="mensagem">
			{menor
				? 'A liderança vai conferir e falar com seu responsável pessoalmente.'
				: 'A liderança vai conferir e te mandar pelo WhatsApp o convite para entrar no app.'}
		</p>

		<section class="proximos" aria-labelledby="titulo-proximos">
			<h2 id="titulo-proximos">O que acontece agora</h2>
			<ol>
				{#each passos as passo, i (passo)}
					<li><span class="numero" aria-hidden="true">{i + 1}</span>{passo}</li>
				{/each}
			</ol>
		</section>

		<div class="acoes">
			<Botao href="/entrar" largura="cheia">Já tenho acesso. Entrar</Botao>
			<Botao variante="texto" largura="cheia" onclick={onrecomecar}>Voltar ao início</Botao>
		</div>
	</div>
</div>

<style>
	.final {
		width: 100%;
		max-width: 420px;
		min-height: 100dvh;
		margin-inline: auto;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--esp-4);
		padding: var(--esp-5) var(--esp-4) var(--esp-6);
		/* Largura da águia que pousa no canto do cartão (CartaoRevelado). */
		--aguia: clamp(140px, 43vw, 176px);
	}

	/* Celular: o título fica à esquerda, em duas linhas, e a águia à direita. */
	.titulo {
		align-self: stretch;
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: calc(var(--aguia) * 0.72);
		padding-right: calc(var(--aguia) * 0.9);
		font-size: clamp(1.75rem, 8.4vw, 2.25rem);
		line-height: 1.05;
		letter-spacing: -0.035em;
		animation: surgir var(--dur-entrada) var(--ease-saida) both;
	}

	.titulo:focus {
		outline: none;
	}

	/* O "visto" se desenha: traço com dasharray. */
	.visto {
		flex: none;
		fill: none;
		stroke: var(--cor-sucesso);
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.visto circle {
		stroke-width: 3;
		stroke-dasharray: 151;
		stroke-dashoffset: 151;
		animation: tracar 500ms var(--ease-saida) forwards;
	}

	.visto path {
		stroke-width: 4.5;
		stroke-dasharray: 40;
		stroke-dashoffset: 40;
		animation: tracar 400ms var(--ease-saida) 250ms forwards;
	}

	@keyframes tracar {
		to {
			stroke-dashoffset: 0;
		}
	}

	/* O resto chega quando o cartão termina de virar, e fica por cima das penas. */
	.depois {
		position: relative;
		z-index: 1;
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
		animation: arena-subir 500ms var(--ease-saida) 1300ms both;
	}

	.mensagem {
		text-align: center;
		color: var(--cor-texto-2);
		max-width: 36ch;
		margin-inline: auto;
	}

	.proximos {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: rgb(244 238 238 / 0.03);
	}

	.proximos h2 {
		font-size: var(--texto-lg);
	}

	.proximos ol {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.proximos li {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		color: var(--cor-texto-2);
	}

	.numero {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: var(--raio-cheio);
		background: rgb(200 32 47 / 0.18);
		border: 1px solid rgb(239 90 102 / 0.45);
		color: #ef5a66;
		font-family: var(--fonte-titulo);
		font-weight: 800;
		font-size: var(--texto-sm);
	}

	.acoes {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	/* Desktop: o cartão com a águia de um lado, a confirmação e os passos do outro. */
	@media (min-width: 960px) {
		.final {
			--aguia: 264px;
			max-width: none;
			display: grid;
			grid-template-columns: 340px 420px;
			grid-template-rows: 1fr auto auto 1fr;
			justify-content: center;
			column-gap: 6rem;
			row-gap: var(--esp-4);
		}

		.final > :global(.palco-carta) {
			grid-area: 1 / 1 / -1 / 2;
			align-self: center;
			margin-top: calc(var(--aguia) * 0.78);
		}

		.titulo {
			grid-area: 2 / 2;
			min-height: 0;
			padding-right: 0;
			font-size: 2.75rem;
		}

		.depois {
			grid-area: 3 / 2;
		}

		.mensagem {
			margin-inline: 0;
			text-align: left;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.visto circle,
		.visto path {
			stroke-dashoffset: 0;
			animation: none;
		}

		.depois {
			animation-delay: 0ms;
		}
	}
</style>
