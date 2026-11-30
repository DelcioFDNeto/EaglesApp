<script lang="ts">
	import '$lib/styles/app.css';
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { onNavigate } from '$app/navigation';
	import IndicadorConexao from '$lib/ui/IndicadorConexao.svelte';
	import Moldura from '$lib/ui/Moldura.svelte';
	import PainelEntrada from '$lib/ui/PainelEntrada.svelte';
	import { usaMoldura } from '$lib/navegacao';

	let { children }: { children: Snippet } = $props();

	// Entrada, convite e senha ficam sem menu; o resto do app vive na moldura.
	const comMoldura = $derived(usaMoldura(page.url.pathname));

	/*
	 * Troca de tela com View Transitions, nativo do navegador: um esmaecer de
	 * 150 ms (ver app.css). Sem suporte, a tela só troca, como antes. Nenhuma
	 * biblioteca: custo zero no celular.
	 */
	onNavigate((navegacao) => {
		if (!document.startViewTransition) return;
		// Só entre telas diferentes: trocar ?filtro= na mesma tela não esmaece.
		if (navegacao.from?.url.pathname === navegacao.to?.url.pathname) return;
		return new Promise((resolver) => {
			document.startViewTransition(async () => {
				resolver();
				await navegacao.complete;
			});
		});
	});

	onMount(() => {
		if ('serviceWorker' in navigator) {
			navigator.serviceWorker
				.register('/service-worker.js')
				// eslint-disable-next-line no-console
				.catch((err) => console.warn('[SW] Falha ao registrar:', err));
		}
	});
</script>

<svelte:head>
	<meta name="color-scheme" content="light dark" />
	<meta name="apple-mobile-web-app-capable" content="yes" />
	<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
	<meta name="apple-mobile-web-app-title" content="Eagles" />
</svelte:head>

<IndicadorConexao />

{#if comMoldura}
	<Moldura>
		{@render children()}
	</Moldura>
{:else if page.url.pathname === '/' || page.url.pathname.startsWith('/cadastro/')}
	<!-- A raiz só redireciona; o cadastro pelo link tem o próprio layout (ficha + cartão). -->
	{@render children()}
{:else}
	<PainelEntrada>
		{@render children()}
	</PainelEntrada>
{/if}
