<!--
	O conteúdo da tela não veio. Fica no lugar dele, e não ao lado: com a lista vazia embaixo, a tela
	diria que não há nada, e isso ela não sabe.
-->
<script lang="ts">
	import Botao from './Botao.svelte';
	import type { NomeIcone } from './Icone.svelte';
	import Vazio from './Vazio.svelte';

	let {
		icone,
		oQue,
		motivo,
		aoTentar
	}: {
		icone: NomeIcone;
		/** Com o artigo: "as tarefas". */
		oQue: string;
		motivo?: string;
		aoTentar: () => Promise<unknown>;
	} = $props();

	let tentando = $state(false);

	async function tentar() {
		tentando = true;
		await aoTentar();
		tentando = false;
	}
</script>

<Vazio {icone} role="alert" titulo={`Não foi possível carregar ${oQue}`} texto={motivo}>
	<Botao variante="secundario" carregando={tentando} onclick={tentar}>Tentar de novo</Botao>
</Vazio>
