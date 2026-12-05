<script lang="ts">
	import Icone from '../Icone.svelte';

	/**
	 * Cartão de saudação do menu: o dia de hoje, um "boa tarde" com o nome da
	 * pessoa e, se houver, o próximo encontro a um toque. Dá ao menu um lugar
	 * de chegada (e não só uma lista), sem pedir nenhuma chamada a mais: os
	 * dados vêm da sessão, que já veio do /api/inicio.
	 *
	 * Parado de propósito: é visto toda vez que o menu aparece.
	 *
	 * `comoTitulo`: no Início o cumprimento é o título da tela (`h1`).
	 */
	let {
		nome,
		proximoEvento = null,
		comoTitulo = false
	}: {
		nome: string;
		proximoEvento?: { id: string; titulo: string; inicio: string } | null;
		comoTitulo?: boolean;
	} = $props();

	const agora = new Date();
	const hora = agora.getHours();
	const cumprimento =
		hora >= 5 && hora < 12 ? 'Bom dia' : hora >= 12 && hora < 18 ? 'Boa tarde' : 'Boa noite';
	const hoje = new Intl.DateTimeFormat('pt-BR', {
		weekday: 'long',
		day: 'numeric',
		month: 'long'
	}).format(agora);

	const primeiroNome = $derived(nome.trim().split(/\s+/)[0] ?? '');

	function quando(iso: string): string {
		const data = new Date(iso);
		const horas =
			data.getMinutes() === 0
				? `${data.getHours()}h`
				: `${data.getHours()}h${String(data.getMinutes()).padStart(2, '0')}`;
		const dia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
		const diferenca = Math.round((dia(data) - dia(agora)) / 86_400_000);
		if (diferenca === 0) return `hoje, ${horas}`;
		if (diferenca === 1) return `amanhã, ${horas}`;
		if (diferenca > 1 && diferenca < 7) {
			const semana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' })
				.format(data)
				.replace('.', '');
			return `${semana}, ${horas}`;
		}
		return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' }).format(data);
	}
</script>

<section class="saudacao" class:titulo={comoTitulo} aria-label="Saudação">
	<img
		class="marca"
		src="/arte/aguia-marca-dagua.svg"
		alt=""
		width="742"
		height="779"
		decoding="async"
	/>
	<p class="dia">{hoje}</p>
	<svelte:element this={comoTitulo ? 'h1' : 'p'} class="ola">
		{cumprimento}{primeiroNome ? `, ${primeiroNome}` : ''}
	</svelte:element>
	{#if proximoEvento}
		<a href="/eventos/{proximoEvento.id}" class="proximo">
			<Icone nome="calendario" tamanho={14} />
			<span class="proximo-titulo">
				<span class="visualmente-oculto">Próximo encontro: </span>{proximoEvento.titulo}
			</span>
			<span class="proximo-quando">{quando(proximoEvento.inicio)}</span>
		</a>
	{/if}
</section>

<style>
	.saudacao {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: var(--esp-3) var(--esp-3) var(--esp-3);
		border-radius: var(--raio-lg);
		background: linear-gradient(140deg, var(--cor-destaque-de), var(--cor-destaque-ate));
		color: var(--cor-sobre-destaque);
	}

	/* A cabeça da águia em marca-d'água, cortada pela borda, atrás do texto. */
	.marca {
		position: absolute;
		right: -16px;
		bottom: -28px;
		z-index: -1;
		width: 128px;
		height: auto;
		opacity: 0.18;
		pointer-events: none;
	}

	.saudacao.titulo {
		padding: var(--esp-4);
	}

	.dia {
		font-size: var(--texto-xs);
		font-weight: 600;
		opacity: 0.86;
	}

	/* "terça-feira, 1 de dezembro" → só a primeira letra maiúscula. */
	.dia::first-letter {
		text-transform: uppercase;
	}

	.ola {
		font-family: var(--fonte-titulo);
		font-size: var(--texto-lg);
		font-weight: 800;
		line-height: 1.25;
		letter-spacing: -0.015em;
		overflow-wrap: anywhere;
	}

	.titulo .ola {
		font-size: var(--texto-2xl);
		letter-spacing: -0.025em;
	}

	.proximo {
		margin-top: var(--esp-2);
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border-radius: var(--raio);
		background: rgb(255 255 255 / 0.14);
		color: inherit;
		font-size: var(--texto-xs);
		font-weight: 600;
		text-decoration: none;
		transition:
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.proximo :global(svg) {
		flex: none;
	}

	.proximo-titulo {
		flex: 1;
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.proximo-quando {
		flex: none;
		opacity: 0.9;
		font-variant-numeric: tabular-nums;
	}

	.proximo:active {
		transform: scale(0.98);
	}

	.proximo:focus-visible {
		outline-color: var(--cor-sobre-destaque);
	}

	@media (hover: hover) and (pointer: fine) {
		.proximo:hover {
			background: rgb(255 255 255 / 0.22);
			opacity: 1;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.proximo:active {
			transform: none;
		}
	}
</style>
