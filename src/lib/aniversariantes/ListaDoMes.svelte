<script lang="ts">
	import AvatarFoto from '$ui/AvatarFoto.svelte';
	import { diasAte, festaDe, quandoSera, semanaDe } from './mes';
	import { porSubgrupo } from './festa';
	import type { Aniversariante, Dia, Mes } from './tipos';

	/** Os aniversários do mês, por subgrupo. O que passou fica mais discreto. */
	let {
		mes,
		hoje,
		lista,
		escolhido
	}: { mes: Mes; hoje: Dia; lista: Aniversariante[]; escolhido: number | null } = $props();
</script>

{#each porSubgrupo(lista) as grupo (grupo.nome)}
	<section>
		<h3>{grupo.nome}</h3>
		<ul>
			{#each grupo.pessoas as a (a.id)}
				{@const dia = festaDe(a, mes.ano)}
				{@const faltam = diasAte(a, mes.ano, hoje)}
				<li
					data-dia={dia}
					tabindex="-1"
					class:passou={faltam < 0}
					class:hoje={faltam === 0}
					class:escolhido={dia === escolhido}
				>
					<span class="data">
						<strong>{dia}</strong>
						<span>{semanaDe({ ...mes, dia }, true)}</span>
					</span>
					<AvatarFoto src={a.fotoUrl} nome={a.nome} tamanho={44} />
					<span class="texto">
						{#if a.podeAbrirPerfil}
							<a href="/pessoas/{a.id}">{a.nome}</a>
						{:else}
							<span class="nome">{a.nome}</span>
						{/if}
						{#if a.apelido || a.idade}
							<span class="detalhe">
								{[a.apelido, a.idade && `${a.idade} ${a.idade === 1 ? 'ano' : 'anos'}`]
									.filter(Boolean)
									.join(', ')}
							</span>
						{/if}
					</span>
					{#if faltam >= 0}<span class="quando">{quandoSera(faltam)}</span>{/if}
				</li>
			{/each}
		</ul>
	</section>
{/each}

<style>
	h3 {
		margin: 0 0 var(--esp-2);
		font-size: var(--texto-base);
		font-weight: 700;
	}

	ul {
		margin: 0;
		padding: 0;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		list-style: none;
		overflow: hidden;
	}

	li {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-height: 64px;
		padding: var(--esp-2) var(--esp-4) var(--esp-2) var(--esp-3);
		scroll-margin: 96px 0 calc(var(--altura-barra, 0px) + 96px);
	}

	li + li {
		border-top: 1px solid var(--cor-linha-sutil);
	}

	li:focus-visible {
		outline-offset: -3px;
		border-radius: var(--raio-lg);
	}

	.data {
		flex: none;
		display: grid;
		justify-items: center;
		width: 34px;
		font-size: 0.6875rem;
		line-height: 1.2;
		color: var(--cor-texto-2);
	}

	.data strong {
		font-family: var(--fonte-titulo);
		font-size: var(--texto-xl);
		font-weight: 800;
		font-variant-numeric: tabular-nums;
		letter-spacing: -0.02em;
		line-height: 1.1;
		color: var(--cor-texto);
	}

	.texto {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 1px;
	}

	.texto a,
	.nome {
		font-weight: 600;
		line-height: 1.3;
		color: var(--cor-texto);
		text-decoration: none;
		overflow-wrap: anywhere;
	}

	/* A linha inteira abre o perfil. */
	.texto a::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	.detalhe {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.quando {
		flex: none;
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.hoje .data strong,
	.hoje .quando {
		color: var(--mod-calendario);
	}

	.hoje .quando {
		font-weight: 700;
	}

	.passou .data strong,
	.passou .texto a,
	.passou .nome {
		color: var(--cor-texto-2);
	}

	.passou :global(.avatar-foto) {
		opacity: 0.6;
	}

	.escolhido {
		background: color-mix(in srgb, var(--mod-calendario) 9%, var(--cor-superficie));
	}

	.escolhido::before {
		content: '';
		position: absolute;
		inset: 0;
		background: var(--mod-calendario);
		opacity: 0;
		pointer-events: none;
		animation: piscar 1100ms ease-out 180ms;
	}

	@keyframes piscar {
		25% {
			opacity: 0.26;
		}
	}

	@media (hover: hover) and (pointer: fine) {
		li:has(a:hover) {
			background: var(--cor-superficie-2);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.escolhido::before {
			animation: none;
		}
	}
</style>
