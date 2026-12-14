<script lang="ts">
	/**
	 * Texto em ouro, como nos protótipos da cerimônia. O brilho que corre pelas letras (o
	 * `ouroCorrendo` do protótipo anima `background-position`) aqui anda só por `transform`: uma
	 * janela com o texto claro corre para um lado e o texto dentro dela para o outro, na mesma
	 * medida, então as letras ficam paradas e só a faixa clara (a máscara da janela) passa.
	 */
	let {
		texto,
		atraso = 0,
		brilhar = true,
		sombra = false
	}: {
		texto: string;
		/** Segundos até o primeiro brilho. */
		atraso?: number;
		brilhar?: boolean;
		/** A sombra embaixo das letras, só no texto parado (o brilho passa por cima sem ela). */
		sombra?: boolean;
	} = $props();
</script>

<span class="texto-ouro" style="--atraso: {atraso}s">
	<span class="ouro" class:sombra>{texto}</span>
	{#if brilhar}
		<!-- A cópia clara vem do CSS (`::before`): o texto existe uma vez só na página. -->
		<span class="corte" aria-hidden="true"
			><span class="janela"><span class="reflexo" data-texto={texto}></span></span></span
		>
	{/if}
</span>

<style>
	.texto-ouro {
		position: relative;
		display: inline-block;
		max-width: 100%;
	}

	.ouro,
	.reflexo {
		display: block;
		-webkit-background-clip: text;
		background-clip: text;
		color: transparent;
		-webkit-text-fill-color: transparent;
	}

	.ouro {
		background-image: linear-gradient(
			100deg,
			var(--hall-ouro-medio, #c8902a) 0%,
			var(--hall-ouro, #f2c14e) 28%,
			var(--hall-brilho, #fff1b8) 50%,
			var(--hall-ouro, #f2c14e) 72%,
			var(--hall-ouro-medio, #c8902a) 100%
		);
	}

	.ouro.sombra {
		filter: drop-shadow(0 4px 14px rgba(0, 0, 0, 0.6));
	}

	/* Parado, no tamanho do texto: corta a janela que corre, para ela não sair do texto e fazer a
	   página rolar de lado (onde o texto não tem letra, a janela não mostra nada mesmo). */
	.corte {
		position: absolute;
		inset: 0;
		overflow: hidden;
	}

	/* A janela e o texto claro dentro dela têm a largura do texto (100%, sem conta que arredonde
	   para menos e faça o texto quebrar em outra linha). A janela corre para a direita levando a
	   faixa clara da máscara; o texto dentro dela corre o mesmo para a esquerda. A soma dos dois
	   deslocamentos é zero. */
	.janela {
		position: absolute;
		inset: 0;
		overflow: hidden;
		-webkit-mask-image: linear-gradient(90deg, transparent 30%, #000 50%, transparent 70%);
		mask-image: linear-gradient(90deg, transparent 30%, #000 50%, transparent 70%);
		transform: translateX(-70%);
		animation: janela calc(5s / var(--hall-velocidade, 1)) linear var(--atraso) infinite;
	}

	.reflexo {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		background-image: linear-gradient(#ffffff, var(--hall-brilho, #fff1b8));
		transform: translateX(70%);
		animation: reflexo calc(5s / var(--hall-velocidade, 1)) linear var(--atraso) infinite;
	}

	.reflexo::before {
		content: attr(data-texto);
	}

	/* O brilho passa nos primeiros 45% do ciclo e descansa no resto. A faixa (de 30% a 70% da
	   janela) sai de antes da primeira letra e termina depois da última. */
	@keyframes janela {
		from {
			transform: translateX(-70%);
		}
		45%,
		to {
			transform: translateX(70%);
		}
	}

	@keyframes reflexo {
		from {
			transform: translateX(70%);
		}
		45%,
		to {
			transform: translateX(-70%);
		}
	}

	:global(.calmo) .corte {
		display: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.corte {
			display: none;
		}
	}
</style>
