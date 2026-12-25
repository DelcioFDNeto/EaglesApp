<script lang="ts">
	import { onMount } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Folhear from '$ui/Folhear.svelte';
	import { voarDe } from '$ui/voar';
	import { lideraHoje, textoDoPeriodo } from '$shared/hall/lideres';
	import type { LiderApi } from '$shared/hall/tipos';
	import { deslize, type Direcao } from '../gestos';
	import { cronologia, primeiroAno, trechosNaRegua } from './eras';
	import Quadro from './Quadro.svelte';

	/**
	 * O retrato de perto. Sai da parede, vem para a frente e a luminária acende; embaixo, a régua
	 * dos anos mostra em que parte da história da equipe aquela liderança cai. As setas e o dedo
	 * percorrem a história, do primeiro líder até quem lidera hoje.
	 */
	let {
		lideres,
		inicial,
		origem = null,
		calmo = false,
		inclinacao = 9,
		aoEditar = undefined,
		aoFechar
	}: {
		lideres: LiderApi[];
		/** A chave de quem abriu. */
		inicial: string;
		/** O quadro tocado, de onde o retrato sai. */
		origem?: HTMLElement | null;
		calmo?: boolean;
		inclinacao?: number;
		/** Só para quem cuida do mural. */
		aoEditar?: (lider: LiderApi) => void;
		aoFechar: () => void;
	} = $props();

	let voo: HTMLElement | undefined = $state();
	// svelte-ignore state_referenced_locally
	let chave = $state(inicial);
	/** De que lado o retrato seguinte entra; vazio quando a troca é na hora. */
	let entra = $state<'' | 'da-direita' | 'da-esquerda'>('');
	// Aberto pelo teclado, não voa. Visto aqui, antes de o diálogo tomar o foco.
	// svelte-ignore state_referenced_locally
	const voa = !calmo && !!origem && !origem.matches(':focus-visible');
	/** Só a primeira luz espera o retrato chegar. */
	let chegando = $state(voa);

	const fila = $derived(cronologia(lideres));
	const posicao = $derived(
		Math.max(
			0,
			fila.findIndex((l) => l.chave === chave)
		)
	);
	const lider = $derived(fila[posicao]!);
	const desde = $derived(primeiroAno(lideres));
	const trechos = $derived(trechosNaRegua(lider.periodos, desde));

	function ir(direcao: Direcao, comMovimento = true) {
		const proximo = fila[posicao + (direcao === 'proximo' ? 1 : -1)];
		if (!proximo) return;
		chegando = false;
		entra = !comMovimento || calmo ? '' : direcao === 'proximo' ? 'da-direita' : 'da-esquerda';
		chave = proximo.chave;
	}

	onMount(() => {
		// O retrato na parede é o alvo do voo sem a luminária, que fica acima da moldura.
		const de = origem?.querySelector('[data-moldura]')?.getBoundingClientRect();
		if (voa && de) voarDe(voo, de);
	});
</script>

<Folhear
	total={fila.length}
	{posicao}
	tituloId="nome-do-lider"
	rotuloAnterior="Líder anterior"
	rotuloProximo="Próximo líder"
	{calmo}
	fundo="radial-gradient(ellipse 80% 56% at 50% 22%, color-mix(in srgb, var(--hall-cortina, #7d1824) 72%, transparent), transparent 74%), var(--hall-fundo-1, #14070a)"
	aoIr={ir}
	{aoFechar}
>
	{#key lider.chave}
		<div class="corpo {entra}" class:voa={chegando} class:calmo>
			<div class="palco" use:deslize={(d) => ir(d)}>
				<div class="voo" bind:this={voo}>
					<Quadro
						{lider}
						grande
						aceso
						imediata
						{calmo}
						{inclinacao}
						atraso={chegando ? 420 : entra ? 120 : 0}
					/>
				</div>
			</div>

			<div class="texto">
				<h2 id="nome-do-lider">{lider.nome}</h2>
				<p class="periodos">
					{#each lider.periodos as p, i (i)}
						<span>
							{p.fim === null ? 'Lidera a equipe, ' : ''}{textoDoPeriodo(p, { extenso: true })}
						</span>
					{/each}
				</p>
				<div class="regua" aria-hidden="true">
					<span class="trilho">
						{#each trechos as t, i (i)}
							<span
								class="trecho"
								style="left: {t.inicio * 100}%; width: max(6px, {t.largura * 100}%)"
							></span>
						{/each}
					</span>
					<span>{desde}</span>
					<span class:agora={lideraHoje(lider.periodos)}>hoje</span>
				</div>
				{#if lider.frase}
					<p class="frase">{lider.frase}</p>
				{/if}
				{#if lider.legado}
					<p class="legado">{lider.legado}</p>
				{/if}
				{#if aoEditar}
					<div class="acoes">
						<Botao variante="secundario" onclick={() => aoEditar(lider)}>
							{lider.frase || lider.legado ? 'Editar' : 'Contar esta história'}
						</Botao>
					</div>
				{/if}
			</div>
		</div>
	{/key}
</Folhear>

<style>
	.corpo {
		display: grid;
		justify-items: center;
		gap: var(--esp-5);
		max-width: 880px;
		margin-inline: auto;
	}

	.palco {
		display: grid;
		justify-items: center;
		width: 100%;
		padding-top: var(--esp-2);
		touch-action: pan-y;
	}

	.voo {
		display: grid;
		justify-items: center;
		width: min(68vw, 280px, calc((100dvh - 330px) * 4 / 5));
		min-width: 190px;
	}

	.voo :global(.quadro) {
		max-width: none;
	}

	.da-direita .voo {
		animation: da-direita 280ms var(--ease-saida) both;
	}

	.da-esquerda .voo {
		animation: da-esquerda 280ms var(--ease-saida) both;
	}

	@keyframes da-direita {
		from {
			opacity: 0;
			transform: translateX(72px);
		}
	}

	@keyframes da-esquerda {
		from {
			opacity: 0;
			transform: translateX(-72px);
		}
	}

	.texto {
		display: grid;
		gap: var(--esp-3);
		width: 100%;
		max-width: 460px;
	}

	/* O texto entra quando o retrato já está quase no lugar. */
	.voa .texto {
		animation: chegar 420ms var(--ease-saida) 300ms both;
	}

	@keyframes chegar {
		from {
			opacity: 0;
			transform: translateY(14px);
		}
	}

	h2 {
		margin: 0;
		color: var(--hall-brilho, #fff1b8);
		font-size: clamp(1.625rem, 7vw, 2.125rem);
		letter-spacing: -0.03em;
		line-height: 1.1;
		text-wrap: balance;
		overflow-wrap: anywhere;
	}

	.periodos {
		display: grid;
		margin: 0;
		color: #ead7c8;
	}

	/* --- A régua dos anos ------------------------------------------------------ */

	.regua {
		display: grid;
		grid-template-columns: auto auto;
		justify-content: space-between;
		gap: 6px;
		padding-top: 4px;
		color: #c9b3a4;
		font-size: var(--texto-sm);
		font-variant-numeric: tabular-nums;
	}

	.trilho {
		grid-column: 1 / -1;
		position: relative;
		width: 100%;
		min-width: 0;
		height: 6px;
		border-radius: 3px;
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.18);
	}

	.trecho {
		position: absolute;
		inset-block: 0;
		max-width: 100%;
		border-radius: 3px;
		background: linear-gradient(
			180deg,
			var(--hall-brilho, #fff1b8),
			var(--hall-ouro, #f2c14e) 45%,
			var(--hall-ouro-medio, #c8902a)
		);
		transform-origin: 0 50%;
		animation: estender 620ms var(--ease-saida) 160ms both;
	}

	.voa .trecho {
		animation-delay: 620ms;
	}

	@keyframes estender {
		from {
			transform: scaleX(0);
		}
	}

	.agora {
		color: var(--hall-brilho, #fff1b8);
		font-weight: 700;
	}

	.frase {
		margin: var(--esp-2) 0 0;
		font-family: var(--fonte-titulo);
		font-size: clamp(1.125rem, 5vw, 1.375rem);
		font-weight: 600;
		letter-spacing: -0.015em;
		line-height: 1.32;
		text-wrap: pretty;
		overflow-wrap: anywhere;
	}

	.frase::before {
		content: '“';
	}

	.frase::after {
		content: '”';
	}

	.legado {
		margin: 0;
		color: #ead7c8;
		line-height: 1.55;
		white-space: pre-line;
		overflow-wrap: anywhere;
	}

	.acoes {
		margin-top: var(--esp-2);
	}

	.calmo .trecho {
		animation: none;
	}

	@media (min-width: 820px) {
		.corpo {
			grid-template-columns: auto minmax(0, 1fr);
			align-items: center;
			gap: var(--esp-7, 48px);
			min-height: calc(100dvh - 120px);
		}

		.voo {
			width: min(340px, calc((100dvh - 230px) * 4 / 5));
		}

		h2 {
			font-size: 2.75rem;
		}
	}
</style>
