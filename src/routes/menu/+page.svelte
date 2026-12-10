<script lang="ts">
	import { page } from '$app/state';
	import MapaModulos from '$ui/nav/MapaModulos.svelte';
	import { itensNavegacao } from '$lib/navegacao';
	import { sessao } from '$lib/sessao.svelte';
	import { tour } from '$lib/tour/estado.svelte';

	/**
	 * Tela "Menu": a mesma grade de módulos da gaveta do celular, para quem
	 * abre o link direto (ou sem JavaScript na barra). Sem cascata de entrada:
	 * aqui é uma tela, não um painel que se abre.
	 */
	const itens = $derived(itensNavegacao(sessao.dados?.permissoes ?? []));

	let saindo = $state(false);
	async function sair() {
		saindo = true;
		await sessao.sair();
		saindo = false;
	}
</script>

<svelte:head>
	<title>Menu · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<header class="cabecalho-tela">
			<h1>Menu</h1>
			<p class="sub">Todos os módulos, a sua conta e a aparência do app.</p>
		</header>

		<MapaModulos
			{itens}
			caminho={page.url.pathname}
			pendencias={sessao.dados?.pendencias ?? null}
			nome={sessao.dados?.nome ?? null}
			proximoEvento={sessao.dados?.proximoEvento ?? null}
			{saindo}
			animarEntrada={false}
			nivelTitulo={2}
			aoTour={() => tour.iniciar()}
			aoSair={sair}
		/>
	</div>
</main>
