<script lang="ts">
	import { untrack } from 'svelte';
	import { enquadramentoInicial, recorte, type FotoEmUso } from '$lib/foto/enquadrar';
	import QuadroDaFoto from '$lib/foto/QuadroDaFoto.svelte';
	import { FOTO_NAO_ABRE, abrirFoto, abrirRecorte, recortarFoto } from '$lib/imagem';
	import type { Erros, Ficha } from '../estado';
	import { ICONES } from '../icones';

	/**
	 * A foto da pessoa, enquadrada por ela. O recorte vai para a ficha quando o dedo solta, e é ele
	 * que o servidor recebe.
	 */
	let {
		ficha = $bindable(),
		foto = $bindable(null),
		erros
	}: { ficha: Ficha; foto: FotoEmUso | null; erros: Erros } = $props();

	let lendo = $state(false);
	let erroAbrir = $state('');

	const erro = $derived(erroAbrir || erros.foto);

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
			foto = { aberta, quadro: enquadramentoInicial(aberta) };
			guardar();
		} catch {
			erroAbrir = FOTO_NAO_ABRE;
		} finally {
			lendo = false;
		}
	}

	/** O que está no quadro vai para a ficha. */
	function guardar() {
		if (foto) ficha.foto = recortarFoto(foto.aberta, recorte(foto.quadro, foto.aberta));
	}
</script>

{#if foto}
	<QuadroDaFoto bind:foto aoAjustar={guardar} />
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
		.botao-foto {
			transition: none;
		}

		.botao-foto:active {
			transform: none;
		}
	}
</style>
