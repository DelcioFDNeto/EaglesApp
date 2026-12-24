<script lang="ts">
	import Gaveta from '$ui/Gaveta.svelte';
	import Icone from '$ui/Icone.svelte';
	import {
		PRIMEIRO_ANO,
		PRIMEIRO_ANO_COM_FACULTATIVOS,
		descreverFeriado,
		feriadosDoAno,
		tipoDoFeriado,
		type Feriado
	} from '$shared/feriados';
	import MarcaFeriado from './MarcaFeriado.svelte';

	/** Os feriados de um ano, com troca de ano. Tocar numa data devolve o dia a quem abriu. */
	let {
		aberta = $bindable(),
		ano = $bindable(),
		aoEscolher
	}: { aberta: boolean; ano: number; aoEscolher: (dia: string) => void } = $props();

	const feriados = $derived(feriadosDoAno(ano));
	const temPrevisto = $derived(feriados.some((f) => f.previsto));

	const data = (f: Feriado) => new Date(`${f.dia}T12:00:00`);
	const parte = (f: Feriado, opcoes: Intl.DateTimeFormatOptions) =>
		data(f).toLocaleDateString('pt-BR', opcoes).replace('.', '');
	const porExtenso = (f: Feriado) =>
		`${parte(f, { day: 'numeric', month: 'long' })}, ${parte(f, { weekday: 'long' })}`;
</script>

{#snippet trocarDeAno()}
	<button
		type="button"
		class="passo"
		aria-label="Ano anterior"
		disabled={ano <= PRIMEIRO_ANO}
		onclick={() => (ano -= 1)}
	>
		<Icone nome="chevron_esquerda" tamanho={18} />
	</button>
	<button type="button" class="passo" aria-label="Próximo ano" onclick={() => (ano += 1)}>
		<Icone nome="chevron_direita" tamanho={18} />
	</button>
{/snippet}

<Gaveta bind:aberta titulo="Feriados de {ano}" acoes={trocarDeAno}>
	<p class="visualmente-oculto" role="status">{feriados.length} datas em {ano}</p>
	<p class="nota">
		{#if temPrevisto}
			O governo confirma os pontos facultativos de cada ano por portaria. Até lá, eles aparecem como
			previstos.
		{:else if ano >= PRIMEIRO_ANO_COM_FACULTATIVOS}
			A lista do governo federal para {ano}. Cada empresa ou escola decide se segue os pontos
			facultativos.
		{:else}
			Antes de {PRIMEIRO_ANO_COM_FACULTATIVOS}, só aparecem os feriados nacionais.
		{/if}
	</p>
	<ul>
		{#each feriados as f (f.dia + f.nome)}
			<li>
				<button
					type="button"
					class="data"
					aria-label="{porExtenso(f)}: {descreverFeriado(f)}"
					onclick={() => aoEscolher(f.dia)}
				>
					<span class="dia tabular">
						<strong>{parte(f, { day: 'numeric' })}</strong>
						{parte(f, { month: 'short' })}
						<MarcaFeriado feriado={f} />
					</span>
					<span class="texto">
						<strong>{f.nome}</strong>
						{parte(f, { weekday: 'long' })}, {tipoDoFeriado(f)}
					</span>
				</button>
			</li>
		{/each}
	</ul>
</Gaveta>

<style>
	.nota {
		margin: 0 0 var(--esp-3);
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	li + li {
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.data {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		width: 100%;
		min-height: 56px;
		padding: var(--esp-2) var(--esp-1);
		border: 0;
		border-radius: var(--raio-sm);
		background: none;
		color: var(--cor-texto);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition: background-color var(--transicao);
	}

	.dia {
		flex: none;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: 4px;
		width: 56px;
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.dia strong {
		min-width: 2ch;
		font-family: var(--fonte-titulo);
		font-size: var(--texto-lg);
		color: var(--cor-texto);
	}

	.texto {
		min-width: 0;
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.texto strong {
		display: block;
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto);
	}

	.passo {
		display: inline-grid;
		place-items: center;
		width: var(--toque-min);
		height: var(--toque-min);
		border: 0;
		border-radius: var(--raio);
		background: transparent;
		color: var(--cor-texto-2);
		cursor: pointer;
		transition: background-color var(--transicao);
	}

	.passo:disabled {
		opacity: 0.4;
		cursor: default;
	}

	@media (hover: hover) and (pointer: fine) {
		.data:hover,
		.passo:hover:not(:disabled) {
			background: var(--cor-superficie-2);
		}
	}
</style>
