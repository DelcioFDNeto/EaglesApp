<script lang="ts">
	import { untrack } from 'svelte';
	import { abrirFoto, abrirRecorte, recortarFoto } from '$lib/imagem';
	import {
		ZOOM_MAX,
		aproximar,
		centralizarEm,
		enquadramentoInicial,
		levarPara,
		mover,
		posicaoNaFoto,
		recorte,
		tamanhoBase,
		transformacao,
		type Enquadramento,
		type FotoEmUso,
		type Ponto
	} from '../enquadrar';
	import type { Erros, Ficha } from '../estado';
	import { ICONES } from '../icones';

	/**
	 * A foto da pessoa, com o rosto onde ela quiser: arrastar move, dois dedos ou
	 * o controle aproximam, tocar centraliza. Pelo teclado, três controles.
	 *
	 * A foto segue o dedo sem transição; só o toque que centraliza anima. O
	 * recorte vai para a ficha quando o dedo solta, e é ele que o servidor recebe.
	 */
	let {
		ficha = $bindable(),
		foto = $bindable(null),
		erros
	}: { ficha: Ficha; foto: FotoEmUso | null; erros: Erros } = $props();

	let lendo = $state(false);
	let erroAbrir = $state('');
	/** O quadro anda animado: só depois de um toque ou pelo teclado. */
	let suave = $state(false);
	let quadroEl: HTMLElement | undefined = $state();

	const erro = $derived(erroAbrir || erros.foto);
	const base = $derived(foto ? tamanhoBase(foto.aberta) : null);
	const posicao = $derived(foto ? posicaoNaFoto(foto.quadro, foto.aberta) : null);

	// Voltou à etapa sem a foto original na memória (rascunho): parte do recorte guardado.
	$effect(() => {
		untrack(() => {
			if (foto || !ficha.foto) return;
			abrirRecorte(ficha.foto).then(
				(aberta) => (foto ??= { aberta, quadro: enquadramentoInicial(aberta) }),
				() => {}
			);
		});
	});

	async function escolher(e: Event & { currentTarget: HTMLInputElement }) {
		const entrada = e.currentTarget;
		const arquivo = entrada.files?.[0];
		// Limpa para que escolher a mesma foto de novo também funcione.
		entrada.value = '';
		if (!arquivo) return;
		lendo = true;
		erroAbrir = '';
		try {
			const aberta = await abrirFoto(arquivo);
			foto?.aberta.fechar();
			suave = false;
			foto = { aberta, quadro: enquadramentoInicial(aberta) };
			guardar();
		} catch {
			erroAbrir = 'Não conseguimos abrir essa foto. Tente outra, em JPG ou PNG.';
		} finally {
			lendo = false;
		}
	}

	/** O que está no quadro vai para a ficha. */
	function guardar() {
		if (foto) ficha.foto = recortarFoto(foto.aberta, recorte(foto.quadro, foto.aberta));
	}

	function ajustar(quadro: Enquadramento) {
		if (foto) foto = { ...foto, quadro };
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
		if (!foto || dedos.size === 2) return;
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
		if (!foto || !antes) return;
		const agora = pontoDe(e);
		const outro = [...dedos].find(([id]) => id !== e.pointerId)?.[1];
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
		if (!foto || !ponto) return;
		dedos.delete(e.pointerId);
		if (dedos.size > 0) return;
		// Tocou sem arrastar: aquele ponto vem para o centro.
		if (e.type === 'pointerup' && !usouDois && percorrido < 0.02) {
			suave = true;
			ajustar(centralizarEm(foto.quadro, ponto, foto.aberta));
		}
		guardar();
	}

	/** Os controles do teclado: 0 a 100 em cada eixo. */
	function deslizar(eixo: 'x' | 'y', valor: string) {
		if (!foto) return;
		suave = true;
		ajustar(levarPara(foto.quadro, { [eixo]: Number(valor) / 100 }, foto.aberta));
	}
</script>

{#if foto && base && posicao}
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
				alt="Prévia da sua foto"
				draggable="false"
				style="width: {base.largura}%; height: {base.altura}%; transform: {transformacao(
					foto.quadro,
					foto.aberta
				)}"
			/>
			<span class="mira" aria-hidden="true"></span>
		</div>
		<div class="so-teclado">
			{#if posicao.x !== null}
				<label class="visualmente-oculto" for="foto-x">Mover a foto para os lados</label>
				<input
					id="foto-x"
					type="range"
					min="0"
					max="100"
					value={Math.round(posicao.x * 100)}
					oninput={(e) => deslizar('x', e.currentTarget.value)}
					onchange={guardar}
				/>
			{/if}
			{#if posicao.y !== null}
				<label class="visualmente-oculto" for="foto-y">Mover a foto para cima ou para baixo</label>
				<input
					id="foto-y"
					type="range"
					min="0"
					max="100"
					value={Math.round(posicao.y * 100)}
					oninput={(e) => deslizar('y', e.currentTarget.value)}
					onchange={guardar}
				/>
			{/if}
		</div>
		<p class="dica">Arraste a foto para centralizar o rosto.</p>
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
					if (foto) ajustar(aproximar(foto.quadro, Number(e.currentTarget.value), foto.aberta));
				}}
				onchange={guardar}
			/>
		</label>
	</div>
{:else}
	<div class="vazia">
		<span class="circulo" class:ocupado={lendo} aria-hidden="true">
			<svg viewBox="0 0 24 24"><path d={ICONES.retrato} /></svg>
		</span>
		<ul aria-label="Dicas para a foto">
			<li>Rosto de frente.</li>
			<li>Lugar com boa luz.</li>
			<li>Só você na foto.</li>
		</ul>
	</div>
{/if}

<div class="botoes" class:ocupado={lendo}>
	{#if foto}
		{@render botao('Trocar foto', ICONES.galeria!, false, true)}
	{:else}
		{@render botao('Tirar foto', ICONES.camera!, true, true)}
		{@render botao('Escolher da galeria', ICONES.galeria!, false, false)}
	{/if}
</div>
<div class="recado" aria-live="polite">
	{#if lendo}
		<p>Preparando a foto…</p>
	{:else if erro}
		<p id="foto-erro" class="erro surgir">{erro}</p>
	{/if}
</div>

<!-- `primeiro`: o que recebe o foco quando falta a foto. -->
{#snippet botao(rotulo: string, icone: string, camera: boolean, primeiro: boolean)}
	<label class="botao-foto">
		<input
			type="file"
			accept="image/*"
			capture={camera ? 'user' : undefined}
			disabled={lendo}
			onchange={escolher}
			aria-invalid={erro && primeiro ? 'true' : undefined}
			aria-describedby={erro && primeiro ? 'foto-erro' : undefined}
		/>
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d={icone} /></svg>
		<span>{rotulo}</span>
	</label>
{/snippet}

<style>
	.ajuste {
		position: relative;
		display: grid;
		justify-items: center;
		gap: var(--esp-2);
	}

	/* O quadrado é o que vai para a ficha; o círculo, o que aparece na carta. */
	.quadro {
		position: relative;
		width: min(100%, 288px);
		aspect-ratio: 1;
		overflow: hidden;
		border-radius: 24px;
		background: #1d0d11;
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

	.foto-previa {
		position: absolute;
		left: 0;
		top: 0;
		max-width: none;
		transform-origin: 0 0;
		pointer-events: none;
	}

	.foto-previa.suave {
		transition: transform 200ms var(--ease-saida);
	}

	.mira {
		position: absolute;
		inset: 0;
		border: 3px solid #ef5a66;
		border-radius: 50%;
		box-shadow: 0 0 0 80px rgb(20 8 11 / 0.62);
		pointer-events: none;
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

	.zoom {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		width: min(100%, 288px);
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.zoom input {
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
		background: linear-gradient(90deg, #ef5a66 var(--pct), rgb(244 238 238 / 0.16) var(--pct));
	}

	.zoom input::-moz-range-track {
		height: 6px;
		border-radius: var(--raio-cheio);
		background: rgb(244 238 238 / 0.16);
	}

	.zoom input::-moz-range-progress {
		height: 6px;
		border-radius: var(--raio-cheio);
		background: #ef5a66;
	}

	.zoom input::-webkit-slider-thumb {
		-webkit-appearance: none;
		width: 26px;
		height: 26px;
		margin-top: -10px;
		border: 0;
		border-radius: 50%;
		background: #f4eeee;
	}

	.zoom input::-moz-range-thumb {
		width: 26px;
		height: 26px;
		border: 0;
		border-radius: 50%;
		background: #f4eeee;
	}

	.zoom input:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
		border-radius: var(--raio);
	}

	/* --- Sem foto ainda ----------------------------------------------------- */
	.vazia {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: var(--esp-5);
	}

	.circulo {
		display: grid;
		place-items: center;
		width: 128px;
		height: 128px;
		border: 2px dashed var(--cor-linha-forte);
		border-radius: 50%;
		color: var(--cor-texto-3);
		transition: opacity var(--transicao);
	}

	.circulo.ocupado {
		opacity: 0.5;
	}

	.circulo svg {
		width: 64px;
		height: 64px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	ul {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		margin: 0;
		padding: 0 0 0 1.1em;
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	li::marker {
		color: var(--cor-marca);
	}

	/* --- Botões de arquivo -------------------------------------------------- */
	.botoes {
		display: grid;
		gap: var(--esp-2);
	}

	.botoes.ocupado {
		opacity: 0.6;
		pointer-events: none;
	}

	.botao-foto {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--esp-2);
		min-height: 48px;
		padding: var(--esp-2) var(--esp-4);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		font-weight: 600;
		cursor: pointer;
		transition:
			border-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.botao-foto svg {
		flex: none;
		width: 20px;
		height: 20px;
		fill: none;
		stroke: var(--cor-marca);
		stroke-width: 1.75;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.botao-foto:active {
		transform: scale(0.97);
	}

	.botao-foto:focus-within {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	/* O campo de arquivo fica dentro do botão, fora da vista, mas no teclado. */
	.botao-foto input {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		padding: 0;
		border: 0;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.recado {
		min-height: 1.3rem;
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.erro {
		font-weight: 500;
		color: var(--cor-erro);
	}

	@media (prefers-reduced-motion: reduce) {
		.foto-previa.suave,
		.botao-foto {
			transition: none;
		}

		.botao-foto:active {
			transform: none;
		}
	}
</style>
