<script lang="ts">
	/**
	 * Escolhas do cadastro, para tocar em vez de digitar. Mesma semântica do
	 * `Chips` (que segue igual nas telas da liderança):
	 *
	 *   - `multiplo`: várias (botões com `aria-pressed`);
	 *   - senão: uma (grupo de rádio, setas movem e escolhem). Tocar de novo na
	 *     escolhida desmarca, quando `podeLimpar`.
	 *
	 * Formatos: `cartoes` (ícone em cima), `linhas` (ícone ao lado, duas colunas;
	 * com número ímpar de opções, a primeira ocupa a linha toda), `redondos` (dias
	 * da semana) e `pilulas`.
	 *
	 * Movimento: comprime no toque e volta, e o visto se desenha no canto. É
	 * transição, não animação: um toque no meio parte de onde está. O visto fica
	 * por cima da borda, então marcar nunca empurra as outras opções.
	 */
	type Opcao = { chave: string; rotulo: string };
	type Formato = 'cartoes' | 'linhas' | 'redondos' | 'pilulas';

	let {
		id,
		rotulo,
		opcoes,
		multiplo = false,
		selecionadas = $bindable<string[]>([]),
		selecionada = $bindable<string | null>(null),
		formato = 'pilulas',
		icones = undefined,
		minimo = 140,
		ajuda = undefined,
		erro = undefined,
		podeLimpar = true
	}: {
		id: string;
		rotulo: string;
		opcoes: ReadonlyArray<Opcao>;
		multiplo?: boolean;
		selecionadas?: string[];
		selecionada?: string | null;
		formato?: Formato;
		icones?: Record<string, string>;
		minimo?: number;
		ajuda?: string;
		erro?: string;
		podeLimpar?: boolean;
	} = $props();

	const ativo = (chave: string) =>
		multiplo ? selecionadas.includes(chave) : selecionada === chave;

	function tocar(chave: string) {
		if (multiplo) {
			selecionadas = ativo(chave)
				? selecionadas.filter((c) => c !== chave)
				: [...selecionadas, chave];
		} else {
			selecionada = ativo(chave) && podeLimpar ? null : chave;
		}
	}

	/** Setas movem o foco e a escolha entre as opções (padrão de grupo de rádio). */
	function teclar(e: KeyboardEvent, i: number) {
		if (multiplo) return;
		const passo =
			e.key === 'ArrowRight' || e.key === 'ArrowDown'
				? 1
				: e.key === 'ArrowLeft' || e.key === 'ArrowUp'
					? -1
					: 0;
		if (!passo) return;
		e.preventDefault();
		const proximo = (i + passo + opcoes.length) % opcoes.length;
		const botoes = (e.currentTarget as HTMLElement).parentElement?.querySelectorAll('button');
		botoes?.[proximo]?.focus();
		tocar(opcoes[proximo]!.chave);
	}
</script>

<fieldset
	{id}
	class="escolhas {formato}"
	aria-describedby={[ajuda && `${id}-ajuda`, erro && `${id}-erro`].filter(Boolean).join(' ') ||
		undefined}
	style="--minimo: {minimo}px"
>
	<legend>{rotulo}</legend>
	{#if ajuda}<p id={`${id}-ajuda`} class="ajuda">{ajuda}</p>{/if}
	<div
		class="lista"
		role={multiplo ? 'group' : 'radiogroup'}
		aria-label={rotulo}
		aria-invalid={erro && !multiplo ? 'true' : undefined}
	>
		{#each opcoes as o, i (o.chave)}
			{@const marcado = ativo(o.chave)}
			{@const icone = icones?.[o.chave]}
			<button
				type="button"
				class="opcao"
				role={multiplo ? undefined : 'radio'}
				aria-pressed={multiplo ? marcado : undefined}
				aria-checked={multiplo ? undefined : marcado}
				tabindex={multiplo ? undefined : marcado || (selecionada === null && i === 0) ? 0 : -1}
				onclick={() => tocar(o.chave)}
				onkeydown={(e) => teclar(e, i)}
			>
				{#if icone}
					<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d={icone} /></svg>
				{/if}
				<span class="texto">{o.rotulo}</span>
				{#if formato !== 'redondos'}
					<svg class="selo" viewBox="0 0 20 20" aria-hidden="true">
						<circle cx="10" cy="10" r="10" />
						<path d="M6 10.5l2.6 2.6L14 7.8" />
					</svg>
				{/if}
			</button>
		{/each}
	</div>
	{#if erro}<p id={`${id}-erro`} class="erro surgir" role="alert">{erro}</p>{/if}
</fieldset>

<style>
	.escolhas {
		border: 0;
		padding: 0;
		margin: 0;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	legend {
		padding: 0;
		margin-bottom: var(--esp-2);
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.ajuda {
		font-size: var(--texto-sm);
		color: var(--cor-texto-3);
		margin-top: calc(-1 * var(--esp-1));
	}

	.erro {
		font-size: var(--texto-sm);
		font-weight: 500;
		color: var(--cor-erro);
	}

	.opcao {
		position: relative;
		min-height: var(--toque-min);
		border: 1px solid var(--cor-linha-forte);
		background: rgb(244 238 238 / 0.03);
		color: var(--cor-texto);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		transition:
			background-color var(--transicao),
			border-color var(--transicao),
			color var(--transicao),
			transform 160ms var(--ease-saida);
	}

	.opcao:active {
		transform: scale(0.97);
	}

	@media (hover: hover) and (pointer: fine) {
		.opcao:hover {
			border-color: #ef5a66;
		}
	}

	.opcao:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	.opcao[aria-pressed='true'],
	.opcao[aria-checked='true'] {
		border-color: #ef5a66;
		background: rgb(200 32 47 / 0.18);
	}

	.icone {
		flex: none;
		width: 24px;
		height: 24px;
		fill: none;
		stroke: var(--cor-texto-2);
		stroke-width: 1.75;
		stroke-linecap: round;
		stroke-linejoin: round;
		transition: stroke var(--transicao);
	}

	[aria-pressed='true'] .icone,
	[aria-checked='true'] .icone {
		stroke: #ef5a66;
	}

	/* --- O visto, no canto da opção: aparece e se desenha ao marcar -------- */
	.selo {
		position: absolute;
		top: -6px;
		right: -4px;
		width: 20px;
		height: 20px;
		opacity: 0;
		transform: scale(0.9);
		transition:
			opacity 160ms var(--ease-saida),
			transform 160ms var(--ease-saida);
		pointer-events: none;
	}

	.selo circle {
		fill: #c8202f;
	}

	.selo path {
		fill: none;
		stroke: #ffffff;
		stroke-width: 2.2;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-dasharray: 14;
		stroke-dashoffset: 14;
	}

	[aria-pressed='true'] .selo,
	[aria-checked='true'] .selo {
		opacity: 1;
		transform: none;
	}

	/* Só na ida: ao desmarcar, o visto some junto com o selo. */
	[aria-pressed='true'] .selo path,
	[aria-checked='true'] .selo path {
		stroke-dashoffset: 0;
		transition: stroke-dashoffset var(--dur-indicador) var(--ease-saida) 40ms;
	}

	/* --- Cartões: ícone em cima --------------------------------------------- */
	.cartoes .lista {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(var(--minimo), 100%), 1fr));
		gap: var(--esp-2);
	}

	.cartoes .opcao {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 6px;
		min-height: 72px;
		padding: var(--esp-2);
		border-radius: var(--raio-lg);
		font-size: var(--texto-sm);
		line-height: 1.3;
	}

	/* --- Linhas: ícone ao lado do texto, duas colunas ----------------------- */
	.linhas .lista {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--esp-2);
	}

	.linhas .opcao {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 54px;
		padding: 6px var(--esp-3);
		border-radius: var(--raio-lg);
		text-align: left;
		font-size: var(--texto-sm);
		line-height: 1.25;
	}

	.linhas .opcao:first-child:nth-last-child(odd) {
		grid-column: 1 / -1;
	}

	/* --- Redondos: os 7 dias numa linha (≥ 44 px mesmo em 360 px) ----------- */
	.redondos .lista {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 3px;
	}

	.redondos .opcao {
		justify-self: center;
		width: 100%;
		max-width: 56px;
		aspect-ratio: 1;
		padding: 0;
		border-radius: var(--raio-cheio);
		font-size: var(--texto-sm);
	}

	.redondos .opcao[aria-pressed='true'] {
		background: #c8202f;
		border-color: #c8202f;
		color: #ffffff;
	}

	/* --- Pílulas ------------------------------------------------------------ */
	.pilulas .lista {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.pilulas .opcao {
		min-width: 50px;
		padding: 0 var(--esp-4);
		border-radius: var(--raio-cheio);
		font-size: var(--texto-sm);
	}

	@media (prefers-reduced-motion: reduce) {
		.opcao:active,
		.selo {
			transform: none;
		}

		[aria-pressed='true'] .selo path,
		[aria-checked='true'] .selo path {
			transition: none;
		}
	}
</style>
