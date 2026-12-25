<script lang="ts">
	import FotoCheia from '$ui/FotoCheia.svelte';
	import { MESES, diasAte, doDia, mesmoMes, semanaDe, semanasDoMes } from './mes';
	import type { Aniversariante, Dia, Mes } from './tipos';

	/**
	 * O calendário em que o dia de aniversário mostra quem faz. Os rostos chegam na ordem do mês;
	 * tocar em um avisa qual dia foi escolhido.
	 */
	let {
		mes,
		hoje,
		lista,
		escolhido,
		aoEscolher
	}: {
		mes: Mes;
		hoje: Dia;
		lista: Aniversariante[];
		escolhido: number | null;
		aoEscolher: (dia: number, evento: MouseEvent) => void;
	} = $props();

	const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
	const nomes = new Intl.ListFormat('pt-BR');

	const dias = $derived.by(() => {
		let ordem = 0;
		return semanasDoMes(mes.ano, mes.mes)
			.flat()
			.map((dia) => {
				const quem = dia === null ? [] : doDia(lista, mes.ano, dia);
				return { dia, quem, ordem: quem.length > 0 ? ordem++ : 0 };
			});
	});
	const ehHoje = (dia: number | null) => mesmoMes(mes, hoje) && dia === hoje.dia;
</script>

<div class="semana" aria-hidden="true">
	{#each SEMANA as dia (dia)}<span>{dia}</span>{/each}
</div>
<div class="grade" role="group" aria-label="Aniversários de {MESES[mes.mes - 1]}, dia a dia">
	{#each dias as { dia, quem, ordem }, i (i)}
		{#if dia !== null && quem.length > 0}
			<button
				type="button"
				class="dia festa"
				class:passou={diasAte(quem[0]!, mes.ano, hoje) < 0}
				class:hoje={ehHoje(dia)}
				class:escolhido={dia === escolhido}
				style="--ordem: {ordem}"
				aria-current={ehHoje(dia) ? 'date' : undefined}
				aria-label="{dia} de {MESES[mes.mes - 1]}, {semanaDe({ ...mes, dia })}: {nomes.format(
					quem.map((a) => a.nome)
				)}"
				onclick={(e) => aoEscolher(dia, e)}
			>
				<span class="fotos">
					{#each quem.slice(0, 2) as a (a.id)}
						<span><FotoCheia src={a.fotoUrl} nome={a.nome} /></span>
					{/each}
				</span>
				<span class="numero">{dia}</span>
				{#if quem.length > 2}<span class="mais">+{quem.length - 2}</span>{/if}
			</button>
		{:else}
			<span class="dia" class:hoje={ehHoje(dia)} aria-hidden="true"><span>{dia ?? ''}</span></span>
		{/if}
	{/each}
</div>

<style>
	.semana,
	.grade {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 5px;
	}

	.semana {
		margin-bottom: 2px;
		font-size: 0.6875rem;
		font-weight: 600;
		text-align: center;
		color: var(--cor-texto-2);
	}

	.dia {
		position: relative;
		display: grid;
		place-items: center;
		aspect-ratio: 1;
		padding: 0;
		border: 0;
		border-radius: 13px;
		background: none;
		font: inherit;
		font-size: var(--texto-sm);
		font-variant-numeric: tabular-nums;
		color: var(--cor-texto-2);
	}

	span.hoje > span {
		display: grid;
		place-items: center;
		width: 32px;
		aspect-ratio: 1;
		border-radius: 50%;
		background: var(--mod-calendario);
		color: var(--mod-sobre);
		font-weight: 800;
	}

	.festa {
		background: color-mix(in srgb, var(--mod-calendario) 20%, var(--cor-superficie));
		color: var(--mod-calendario);
		cursor: pointer;
		animation: chegar 380ms var(--ease-saida) calc(var(--ordem) * 38ms + 60ms) both;
		transition: transform var(--dur-toque) var(--ease-saida);
	}

	.festa:active {
		transform: scale(0.93);
	}

	@keyframes chegar {
		from {
			opacity: 0;
			transform: scale(0.55);
		}
	}

	.fotos {
		position: absolute;
		inset: 0;
		display: flex;
		gap: 2px;
		border-radius: inherit;
		overflow: hidden;
	}

	.fotos > span {
		position: relative;
		flex: 1;
	}

	/* Sem foto, as letras saem de baixo do número. */
	.fotos :global(.letras) {
		font-size: min(34cqi, 1.25rem);
		translate: 14% 26%;
	}

	.passou .fotos::after {
		content: '';
		position: absolute;
		inset: 0;
		background: var(--cor-fundo);
		opacity: 0.5;
	}

	.numero,
	.mais {
		position: absolute;
		min-width: 19px;
		padding: 0 4px;
		border-radius: 6px;
		background: rgb(20 8 11 / 0.74);
		color: #fff;
		font-size: 0.6875rem;
		font-weight: 700;
		line-height: 17px;
		text-align: center;
	}

	.numero {
		left: 3px;
		top: 3px;
	}

	.mais {
		right: 3px;
		bottom: 3px;
	}

	.festa.hoje .numero {
		background: var(--mod-calendario);
		color: var(--mod-sobre);
	}

	.festa.hoje,
	.festa.escolhido {
		box-shadow:
			0 0 0 2px var(--cor-fundo),
			0 0 0 4px var(--mod-calendario);
	}

	@media (hover: hover) and (pointer: fine) {
		.festa:hover {
			transform: scale(1.05);
			z-index: 1;
		}
	}

	@media (min-width: 900px) {
		.semana,
		.grade {
			gap: 7px;
		}

		.numero,
		.mais {
			font-size: var(--texto-xs);
			line-height: 19px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.festa {
			animation: none;
		}
	}
</style>
