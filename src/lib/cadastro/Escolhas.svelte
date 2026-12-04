<script lang="ts">
	/**
	 * Escolhas do cadastro, para tocar em vez de digitar. Mesma semântica do
	 * `Chips` (que segue igual nas telas da liderança):
	 *
	 *   - `multiplo`: várias (botões com `aria-pressed`);
	 *   - senão: uma (grupo de rádio, setas movem e escolhem). Tocar de novo na
	 *     escolhida desmarca, quando `podeLimpar`.
	 *
	 * Formatos: `cartoes` (com ícone; `minimo` ≥ 200 px deixa o ícone ao lado do
	 * texto, para frases longas), `redondos` (dias da semana) e `pilulas`.
	 *
	 * Movimento: ao marcar, o cartão dá um "pop" e o visto se desenha. Ao
	 * desmarcar, só a cor volta. São dezenas de toques: nada além disso.
	 */
	type Opcao = { chave: string; rotulo: string };
	type Formato = 'cartoes' | 'redondos' | 'pilulas';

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
	class="escolhas {formato}"
	class:largo={minimo >= 200}
	aria-describedby={ajuda ? `${id}-ajuda` : undefined}
	style="--minimo: {minimo}px"
>
	<legend>{rotulo}</legend>
	{#if ajuda}<p id={`${id}-ajuda`} class="ajuda">{ajuda}</p>{/if}
	<div class="lista" role={multiplo ? 'group' : 'radiogroup'} aria-label={rotulo}>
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
				{#if icone && formato === 'cartoes'}
					<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d={icone} /></svg>
				{/if}
				<span class="texto">{o.rotulo}</span>
				{#if formato !== 'redondos'}
					<span class="selo" aria-hidden="true">
						<svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7" /></svg>
					</span>
				{/if}
			</button>
		{/each}
	</div>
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
			transform 100ms var(--ease-saida);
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
		animation: pop 260ms var(--ease-saida);
	}

	/* "Pop" só ao marcar: a animação vale enquanto o estado marcado vale. */
	@keyframes pop {
		0% {
			transform: scale(0.96);
		}
		55% {
			transform: scale(1.03);
		}
		100% {
			transform: scale(1);
		}
	}

	/* --- Selo com o visto: desenha-se ao marcar ---------------------------- */
	.selo {
		display: inline-grid;
		place-items: center;
		flex: none;
		width: 20px;
		height: 20px;
		border-radius: var(--raio-cheio);
		border: 1.5px solid var(--cor-linha-forte);
		transition:
			background-color var(--transicao),
			border-color var(--transicao);
	}

	.selo svg {
		width: 13px;
		height: 13px;
		fill: none;
		stroke: #ffffff;
		stroke-width: 2.2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.selo path {
		stroke-dasharray: 14;
		stroke-dashoffset: 14;
		transition: stroke-dashoffset 240ms var(--ease-saida) 60ms;
	}

	[aria-pressed='true'] .selo,
	[aria-checked='true'] .selo {
		background: #c8202f;
		border-color: #c8202f;
	}

	[aria-pressed='true'] .selo path,
	[aria-checked='true'] .selo path {
		stroke-dashoffset: 0;
	}

	/* --- Cartões com ícone -------------------------------------------------- */
	.cartoes .lista {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(var(--minimo), 100%), 1fr));
		gap: var(--esp-2);
	}

	.cartoes .opcao {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--esp-2);
		min-height: 84px;
		padding: var(--esp-3) var(--esp-3) var(--esp-3);
		padding-right: 36px;
		border-radius: var(--raio-lg);
		text-align: left;
		font-size: var(--texto-sm);
		line-height: 1.3;
	}

	.cartoes .selo {
		position: absolute;
		top: 10px;
		right: 10px;
	}

	.icone {
		width: 26px;
		height: 26px;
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

	/* Frases longas: ícone ao lado do texto. */
	.largo .opcao {
		flex-direction: row;
		align-items: center;
		min-height: 60px;
		gap: var(--esp-3);
	}

	.largo .icone {
		flex: none;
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
		font-weight: 800;
	}

	/* --- Pílulas ------------------------------------------------------------ */
	.pilulas .lista {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.pilulas .opcao {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 0 var(--esp-4);
		border-radius: var(--raio-cheio);
		font-size: var(--texto-sm);
	}

	/* O selo só ocupa espaço quando marcado: o texto não pula (largura muda na hora). */
	.pilulas .selo {
		order: -1;
		width: 0;
		height: 18px;
		border: 0;
		overflow: hidden;
		opacity: 0;
		transition: opacity var(--transicao);
	}

	.pilulas [aria-pressed='true'] .selo,
	.pilulas [aria-checked='true'] .selo {
		width: 18px;
		opacity: 1;
	}

	@media (prefers-reduced-motion: reduce) {
		.opcao:active {
			transform: none;
		}

		.opcao[aria-pressed='true'],
		.opcao[aria-checked='true'] {
			animation: none;
		}

		.selo path {
			transition: none;
		}
	}
</style>
