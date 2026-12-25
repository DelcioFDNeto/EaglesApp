<script lang="ts">
	import {
		ZOOM_MAX,
		aproximar,
		centralizarEm,
		levarPara,
		mover,
		posicaoNaFoto,
		tamanhoBase,
		transformacao,
		type Enquadramento,
		type FotoEmUso,
		type Ponto
	} from './enquadrar';

	/**
	 * A foto com o rosto onde a pessoa quiser: arrastar move, dois dedos ou o controle aproximam,
	 * tocar centraliza. Pelo teclado, três controles. O quadrado é o que fica guardado; a mira, o que
	 * aparece no app: o círculo do perfil ou o retrato (4:5) do Hall dos Líderes.
	 *
	 * A foto segue o dedo sem transição; só o toque que centraliza anima.
	 */
	let {
		foto = $bindable(),
		comPrevia = false,
		mira = 'circulo',
		descricao = 'Prévia da sua foto',
		aoAjustar = undefined
	}: {
		foto: FotoEmUso;
		/** Mostra também a foto no tamanho das listas. */
		comPrevia?: boolean;
		mira?: 'circulo' | 'retrato';
		descricao?: string;
		/** O dedo soltou, ou o controle parou. */
		aoAjustar?: () => void;
	} = $props();

	const id = $props.id();
	/** O quadro anda animado: só depois de um toque ou pelo teclado. */
	let suave = $state(false);
	let quadroEl: HTMLElement | undefined = $state();

	const base = $derived(tamanhoBase(foto.aberta));
	const posicao = $derived(posicaoNaFoto(foto.quadro, foto.aberta));
	const parada = $derived(posicao.x === null && posicao.y === null);
	const estilo = $derived(
		`width: ${base.largura}%; height: ${base.altura}%; transform: ${transformacao(foto.quadro, foto.aberta)}`
	);

	function ajustar(quadro: Enquadramento) {
		foto = { ...foto, quadro };
	}

	// --- Dedos e mouse --------------------------------------------------------
	/** Cada dedo no quadro, em fração do lado a partir do centro. */
	const dedos = new Map<number, Ponto>();
	let percorrido = 0;
	let usouDois = false;

	const distancia = (a: Ponto, b: Ponto) => Math.hypot(a.x - b.x, a.y - b.y);
	const meio = (a: Ponto, b: Ponto): Ponto => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

	function pontoDe(e: PointerEvent): Ponto {
		const c = quadroEl!.getBoundingClientRect();
		return { x: (e.clientX - c.left) / c.width - 0.5, y: (e.clientY - c.top) / c.height - 0.5 };
	}

	function encostar(e: PointerEvent) {
		if (dedos.size === 2) return;
		quadroEl!.setPointerCapture(e.pointerId);
		if (dedos.size === 0) {
			percorrido = 0;
			usouDois = false;
		} else {
			usouDois = true;
		}
		suave = false;
		dedos.set(e.pointerId, pontoDe(e));
	}

	function arrastar(e: PointerEvent) {
		const antes = dedos.get(e.pointerId);
		if (!antes) return;
		const agora = pontoDe(e);
		const outro = [...dedos].find(([dedo]) => dedo !== e.pointerId)?.[1];
		const [de, para] = outro ? [meio(antes, outro), meio(agora, outro)] : [antes, agora];
		let quadro = mover(foto.quadro, { x: para.x - de.x, y: para.y - de.y }, 1, foto.aberta);
		if (outro) {
			const abertura = distancia(agora, outro) / Math.max(0.01, distancia(antes, outro));
			quadro = aproximar(quadro, quadro.zoom * abertura, foto.aberta, para);
		}
		ajustar(quadro);
		percorrido += distancia(antes, agora);
		dedos.set(e.pointerId, agora);
	}

	function soltar(e: PointerEvent) {
		const ponto = dedos.get(e.pointerId);
		if (!ponto) return;
		dedos.delete(e.pointerId);
		if (dedos.size > 0) return;
		// Tocou sem arrastar: aquele ponto vem para o centro.
		if (e.type === 'pointerup' && !usouDois && percorrido < 0.02) {
			suave = true;
			ajustar(centralizarEm(foto.quadro, ponto, foto.aberta));
		}
		aoAjustar?.();
	}

	/** Os controles do teclado: 0 a 100 em cada eixo. */
	function deslizar(eixo: 'x' | 'y', valor: string) {
		suave = true;
		ajustar(levarPara(foto.quadro, { [eixo]: Number(valor) / 100 }, foto.aberta));
	}
</script>

<div class="ajuste">
	<!-- O gesto é um atalho: os controles logo abaixo fazem o mesmo. -->
	<div
		class="quadro"
		data-pousa
		role="presentation"
		bind:this={quadroEl}
		onpointerdown={encostar}
		onpointermove={arrastar}
		onpointerup={soltar}
		onpointercancel={soltar}
	>
		<img
			class="foto-previa"
			class:suave
			src={foto.aberta.url}
			alt={descricao}
			draggable="false"
			style={estilo}
		/>
		<span class="mira {mira}" aria-hidden="true"></span>
	</div>
	<div class="so-teclado">
		{#if posicao.x !== null}
			<label class="visualmente-oculto" for="{id}-x">Mover a foto para os lados</label>
			<input
				id="{id}-x"
				type="range"
				min="0"
				max="100"
				value={Math.round(posicao.x * 100)}
				oninput={(e) => deslizar('x', e.currentTarget.value)}
				onchange={aoAjustar}
			/>
		{/if}
		{#if posicao.y !== null}
			<label class="visualmente-oculto" for="{id}-y">Mover a foto para cima ou para baixo</label>
			<input
				id="{id}-y"
				type="range"
				min="0"
				max="100"
				value={Math.round(posicao.y * 100)}
				oninput={(e) => deslizar('y', e.currentTarget.value)}
				onchange={aoAjustar}
			/>
		{/if}
	</div>
	<p class="dica">
		{parada
			? 'Aproxime para escolher a parte que aparece.'
			: 'Arraste a foto para centralizar o rosto.'}
	</p>
	<div class="linha">
		{#if comPrevia}
			<span class="pequena" title="Como ela aparece nas listas">
				<img src={foto.aberta.url} alt="" style={estilo} />
			</span>
		{/if}
		<label class="zoom">
			<span>Aproximar</span>
			<input
				type="range"
				min="1"
				max={ZOOM_MAX}
				step="0.05"
				value={foto.quadro.zoom}
				style="--pct: {((foto.quadro.zoom - 1) / (ZOOM_MAX - 1)) * 100}%"
				aria-valuetext="{foto.quadro.zoom.toFixed(1).replace('.', ',')} vezes"
				oninput={(e) => {
					suave = false;
					ajustar(aproximar(foto.quadro, Number(e.currentTarget.value), foto.aberta));
				}}
				onchange={aoAjustar}
			/>
		</label>
	</div>
</div>

<style>
	.ajuste {
		--lado: min(100%, var(--lado-do-quadro, 288px));
		position: relative;
		display: grid;
		justify-items: center;
		gap: var(--esp-2);
	}

	.quadro {
		position: relative;
		width: var(--lado);
		aspect-ratio: 1;
		overflow: hidden;
		border-radius: 24px;
		background: var(--cor-superficie-3);
		cursor: grab;
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
	}

	.quadro:active {
		cursor: grabbing;
	}

	/* Pelo teclado, o foco está no controle escondido: o contorno vai no quadro. */
	.ajuste:has(.so-teclado input:focus-visible) .quadro {
		outline: 2px solid var(--cor-foco);
		outline-offset: 3px;
	}

	.quadro img,
	.pequena img {
		position: absolute;
		left: 0;
		top: 0;
		max-width: none;
		transform-origin: 0 0;
		pointer-events: none;
	}

	.quadro img.suave {
		transition: transform 200ms var(--ease-saida);
	}

	.mira {
		position: absolute;
		inset: 0;
		border: 3px solid var(--cor-marca);
		border-radius: 50%;
		box-shadow: 0 0 0 80px rgb(20 8 11 / 0.62);
		pointer-events: none;
	}

	/* A moldura mostra os quatro quintos do meio. */
	.mira.retrato {
		inset: 0 10%;
		border-radius: 4px;
	}

	.so-teclado input {
		position: absolute;
		top: 0;
		width: 1px;
		height: 1px;
		margin: -1px;
		padding: 0;
		overflow: hidden;
		clip-path: inset(50%);
	}

	.dica {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.linha {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		width: var(--lado);
	}

	.pequena {
		position: relative;
		flex: none;
		width: 40px;
		height: 40px;
		overflow: hidden;
		border-radius: 50%;
		box-shadow: 0 0 0 1px var(--cor-linha-forte);
	}

	.zoom {
		flex: 1;
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-width: 0;
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.zoom input {
		--trilho: color-mix(in srgb, var(--cor-texto) 18%, transparent);
		flex: 1;
		min-width: 0;
		height: var(--toque-min);
		margin: 0;
		appearance: none;
		-webkit-appearance: none;
		background: transparent;
		cursor: pointer;
	}

	.zoom input::-webkit-slider-runnable-track {
		height: 6px;
		border-radius: var(--raio-cheio);
		background: linear-gradient(90deg, var(--cor-marca) var(--pct), var(--trilho) var(--pct));
	}

	.zoom input::-moz-range-track {
		height: 6px;
		border-radius: var(--raio-cheio);
		background: var(--trilho);
	}

	.zoom input::-moz-range-progress {
		height: 6px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca);
	}

	.zoom input::-webkit-slider-thumb {
		-webkit-appearance: none;
		width: 26px;
		height: 26px;
		margin-top: -10px;
		border: 0;
		border-radius: 50%;
		background: var(--cor-texto);
	}

	.zoom input::-moz-range-thumb {
		width: 26px;
		height: 26px;
		border: 0;
		border-radius: 50%;
		background: var(--cor-texto);
	}

	.zoom input:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
		border-radius: var(--raio);
	}

	@media (prefers-reduced-motion: reduce) {
		.quadro img.suave {
			transition: none;
		}
	}
</style>
