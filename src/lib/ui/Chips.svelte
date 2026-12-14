<script lang="ts">
	/**
	 * Grupo de opções em "pílulas", para tocar em vez de digitar.
	 *
	 *   - `multiplo`: escolhe várias (botões com `aria-pressed`);
	 *   - senão: escolhe uma (rádio). Tocar de novo na escolhida desmarca,
	 *     quando `podeLimpar`.
	 *
	 * Movimento: só cor e borda na troca (160 ms) e o toque afunda um pouco.
	 * São dezenas de toques por formulário: nada além disso.
	 */
	type Opcao = { chave: string; rotulo: string };

	let {
		rotulo,
		opcoes,
		multiplo = false,
		selecionadas = $bindable<string[]>([]),
		selecionada = $bindable<string | null>(null),
		podeLimpar = true,
		ajuda = undefined,
		erro = undefined,
		id
	}: {
		rotulo: string;
		opcoes: ReadonlyArray<Opcao>;
		multiplo?: boolean;
		selecionadas?: string[];
		selecionada?: string | null;
		podeLimpar?: boolean;
		ajuda?: string;
		erro?: string;
		id: string;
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

	/** Setas movem o foco entre as opções (padrão de grupo de rádio). */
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
	const temSelecionada = $derived(!multiplo && opcoes.some((o) => o.chave === selecionada));
	const descritoPor = $derived(
		[erro ? `${id}-erro` : null, ajuda ? `${id}-ajuda` : null].filter(Boolean).join(' ') ||
			undefined
	);
</script>

<fieldset class="chips" aria-describedby={descritoPor}>
	<legend id={`${id}-legenda`}>{rotulo}</legend>
	{#if ajuda}<p id={`${id}-ajuda`} class="ajuda">{ajuda}</p>{/if}
	<div class="lista" role={multiplo ? 'group' : 'radiogroup'} aria-labelledby={`${id}-legenda`}>
		{#each opcoes as o, i (o.chave)}
			{#if multiplo}
				<button
					type="button"
					class="chip"
					aria-pressed={ativo(o.chave)}
					onclick={() => tocar(o.chave)}
				>
					<span class="marca" aria-hidden="true">
						<svg viewBox="0 0 16 16" width="14" height="14">
							<path
								d="M3.5 8.5l3 3 6-7"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
							/>
						</svg>
					</span>
					{o.rotulo}
				</button>
			{:else}
				<button
					type="button"
					class="chip"
					role="radio"
					aria-checked={ativo(o.chave)}
					tabindex={ativo(o.chave) || (!temSelecionada && i === 0) ? 0 : -1}
					onclick={() => tocar(o.chave)}
					onkeydown={(e) => teclar(e, i)}
				>
					{#if ativo(o.chave)}
						<span class="marca" aria-hidden="true">
							<svg viewBox="0 0 16 16" width="14" height="14">
								<path
									d="M3.5 8.5l3 3 6-7"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
								/>
							</svg>
						</span>
					{/if}
					{o.rotulo}
				</button>
			{/if}
		{/each}
	</div>
	{#if erro}<p id={`${id}-erro`} class="erro" role="alert">{erro}</p>{/if}
</fieldset>

<style>
	.chips {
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

	.lista {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: var(--toque-min);
		padding: 0 var(--esp-4);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		transition:
			background-color var(--transicao),
			border-color var(--transicao),
			color var(--transicao),
			transform 100ms var(--ease-saida);
	}

	.chip:active {
		transform: scale(0.97);
	}

	@media (hover: hover) and (pointer: fine) {
		.chip:hover {
			border-color: var(--cor-marca);
		}
	}

	.chip[aria-pressed='true'],
	.chip[aria-checked='true'] {
		background: var(--cor-marca-suave);
		border-color: var(--cor-marca);
		color: var(--cor-marca);
	}

	/* O "visto" só ocupa espaço quando marcado: o texto não pula de lugar. */
	.marca {
		display: inline-grid;
		width: 0;
		overflow: hidden;
		opacity: 0;
		/* Largura muda na hora (animar largura recalcula o layout); só a opacidade anima. */
		transition: opacity var(--transicao);
	}

	.chip[aria-pressed='true'] .marca,
	.chip[aria-checked='true'] .marca {
		width: 14px;
		opacity: 1;
	}

	.erro {
		font-size: var(--texto-sm);
		font-weight: 500;
		color: var(--cor-erro);
	}

	@media (prefers-reduced-motion: reduce) {
		.chip:active {
			transform: none;
		}
	}
</style>
