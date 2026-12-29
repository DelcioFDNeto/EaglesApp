<script lang="ts">
	import type { Snippet } from 'svelte';
	import { emAndamento, jaTerminou } from '$lib/inicio/contagem';
	import type { ProximoEvento } from '$lib/sessao.svelte';
	import { holofote } from '../holofote';
	import Icone from '../Icone.svelte';

	/**
	 * Cartão de saudação: usado compacto no menu lateral/gaveta e como banner principal
	 * da tela inicial (`comoTitulo`). Quando `comoTitulo`, recebe iluminação atmosférica,
	 * holofote sutil no cursor (desktop), selo de papel opcional e atalhos rápidos.
	 */
	let {
		nome,
		proximoEvento = null,
		comoTitulo = false,
		papel = null,
		acoes = undefined,
		esperando = false
	}: {
		nome: string;
		proximoEvento?: ProximoEvento | null;
		comoTitulo?: boolean;
		papel?: string | null;
		acoes?: Snippet;
		/** A sessão ainda não chegou: o próximo encontro já tem o lugar guardado. */
		esperando?: boolean;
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

<section
	class="saudacao"
	class:titulo={comoTitulo}
	aria-label="Saudação"
	use:holofote={{ ativo: comoTitulo }}
>
	{#if comoTitulo}
		<span class="holofote-hero" data-holofote aria-hidden="true"></span>
		<span class="varredura-hero" aria-hidden="true"></span>
	{/if}
	<img
		class="marca"
		src="/arte/aguia-marca-dagua.svg"
		alt=""
		width="742"
		height="779"
		decoding="async"
	/>
	<div class="corpo-hero">
		<div class="texto-hero">
			<div class="topo-meta">
				<p class="dia">{hoje}</p>
				{#if comoTitulo && papel}
					<span class="selo-papel">{papel}</span>
				{/if}
			</div>
			<svelte:element this={comoTitulo ? 'h1' : 'p'} class="ola">
				{cumprimento}{primeiroNome ? `, ${primeiroNome}` : ''}
			</svelte:element>
		</div>
		{#if comoTitulo && acoes}
			<div class="acoes-hero">
				{@render acoes()}
			</div>
		{/if}
	</div>
	{#if proximoEvento && !jaTerminou(proximoEvento.inicio, proximoEvento.fim)}
		{@const acontecendo = emAndamento(proximoEvento.inicio, proximoEvento.fim)}
		<a href="/eventos/{proximoEvento.id}" class="proximo">
			<Icone nome="calendario" tamanho={14} />
			<span class="proximo-titulo">
				<span class="visualmente-oculto">
					{acontecendo ? 'Encontro acontecendo' : 'Próximo encontro'}:
				</span>
				{proximoEvento.titulo}
			</span>
			<span class="proximo-quando">{acontecendo ? 'agora' : quando(proximoEvento.inicio)}</span>
		</a>
	{:else if esperando}
		<div class="proximo"></div>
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
		padding: var(--esp-3);
		border-radius: var(--raio-lg);
		background: linear-gradient(140deg, var(--cor-destaque-de), var(--cor-destaque-ate));
		color: var(--cor-sobre-destaque);
	}

	.saudacao.titulo {
		padding: var(--esp-4);
		border: 1px solid rgb(255 255 255 / 0.14);
		background:
			radial-gradient(ellipse 70% 95% at 96% 12%, rgb(242 193 78 / 0.2), transparent 64%),
			linear-gradient(135deg, var(--cor-destaque-de) 0%, var(--cor-destaque-ate) 100%);
		box-shadow:
			inset 0 1px 0 rgb(255 255 255 / 0.2),
			var(--sombra-2);
	}

	.holofote-hero {
		position: absolute;
		left: 0;
		top: 0;
		z-index: -1;
		width: 300px;
		height: 300px;
		margin: -150px 0 0 -150px;
		border-radius: 50%;
		opacity: 0;
		pointer-events: none;
		background: radial-gradient(
			circle,
			rgb(255 241 184 / 0.22) 0%,
			rgb(255 255 255 / 0.08) 42%,
			transparent 72%
		);
		transition: opacity 220ms var(--ease-saida);
	}

	/* Um único brilho diagonal ao chegar na tela inicial (sem loop). */
	.varredura-hero {
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		background: linear-gradient(
			112deg,
			transparent 30%,
			rgb(255 241 184 / 0.14) 50%,
			transparent 70%
		);
		transform: translateX(120%);
		animation: brilho-chegada 950ms var(--ease-saida) 120ms both;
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

	.saudacao.titulo .marca {
		right: -12px;
		bottom: -34px;
		width: 150px;
		opacity: 0.16;
	}

	.corpo-hero {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.texto-hero {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}

	.topo-meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
	}

	.dia {
		font-size: var(--texto-xs);
		font-weight: 600;
		opacity: 0.88;
	}

	/* "terça-feira, 1 de dezembro" → só a primeira letra maiúscula. */
	.dia::first-letter {
		text-transform: uppercase;
	}

	.selo-papel {
		display: inline-flex;
		align-items: center;
		padding: 2px 9px;
		border-radius: var(--raio-cheio);
		border: 1px solid rgb(255 255 255 / 0.24);
		background: rgb(255 255 255 / 0.14);
		font-size: 0.6875rem;
		font-weight: 700;
		letter-spacing: 0.03em;
		line-height: 1.3;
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
		font-size: clamp(1.5rem, 5.2vw, 2rem);
		line-height: 1.15;
		letter-spacing: -0.03em;
	}

	.acoes-hero {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
	}

	@media (min-width: 720px) {
		.saudacao.titulo {
			padding: var(--esp-5) var(--esp-6);
		}

		.saudacao.titulo .marca {
			right: 8px;
			bottom: -44px;
			width: 196px;
			opacity: 0.14;
		}

		.corpo-hero {
			flex-direction: row;
			align-items: center;
			justify-content: space-between;
			gap: var(--esp-5);
		}

		.acoes-hero {
			flex: none;
			justify-content: flex-end;
		}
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

	@keyframes brilho-chegada {
		from {
			transform: translateX(-120%);
		}
		to {
			transform: translateX(120%);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.varredura-hero {
			display: none;
		}

		.holofote-hero {
			display: none;
		}

		.proximo:active {
			transform: none;
		}
	}
</style>
