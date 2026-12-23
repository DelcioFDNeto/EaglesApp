<script lang="ts">
	import Icone from '$ui/Icone.svelte';

	/** No iPhone não há botão de instalar: a pessoa mesma põe o app na tela de início, pelo Safari. */
</script>

<ol>
	<li>
		No Safari, toque em <b>Compartilhar</b>
		<Icone nome="compartilhar" tamanho={16} class="passo-icone" />. Se ele não aparecer, está dentro
		do botão de três pontos.
	</li>
	<li>Escolha <b>Adicionar à Tela de Início</b>.</li>
	<li>Abra o Eagles pelo ícone novo. Ele pode pedir para você entrar de novo.</li>
</ol>

<style>
	ol {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding-left: 1.4em;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	li {
		text-wrap: pretty;
	}

	li::marker {
		color: var(--cor-texto-2);
		font-weight: 700;
	}

	b {
		color: var(--cor-texto);
		font-weight: 700;
	}

	:global(.passo-icone) {
		display: inline-block;
		vertical-align: -0.2em;
		color: var(--cor-texto);
	}
</style>
