<!--
	Traço cheio para feriado, tracejado para ponto facultativo: a diferença não depende da cor. É
	borda, e não fundo, para continuar visível no modo de alto contraste.
-->
<script lang="ts">
	import type { Feriado } from '$shared/feriados';

	let { feriado }: { feriado: Feriado } = $props();
</script>

<span class="marca" class:facultativo={feriado.tipo === 'facultativo'} aria-hidden="true"></span>

<style>
	.marca {
		flex: none;
		display: inline-block;
		width: 16px;
		border-top: 3px solid var(--cor-aviso);
	}

	.facultativo {
		border-top-style: dashed;
		border-top-width: 2px;
	}
</style>
