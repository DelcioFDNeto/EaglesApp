<script lang="ts">
	import '$lib/styles/app.css';
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { onNavigate } from '$app/navigation';
	import IndicadorConexao from '$lib/ui/IndicadorConexao.svelte';
	import Moldura from '$lib/ui/Moldura.svelte';
	import PainelEntrada from '$lib/ui/PainelEntrada.svelte';
	import Toaster from '$lib/ui/Toaster.svelte';
	import { usaMoldura } from '$lib/navegacao';
	import { tema } from '$lib/tema.svelte';

	let { children }: { children: Snippet } = $props();

	const comMoldura = $derived(usaMoldura(page.url.pathname));

	onNavigate((navegacao) => {
		if (!document.startViewTransition) return;
		if (navegacao.from?.url.pathname === navegacao.to?.url.pathname) return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		return new Promise((resolver) => {
			document.startViewTransition(async () => {
				resolver();
				await navegacao.complete;
			});
		});
	});

	onMount(() => {
		tema.iniciar();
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
	{@render children()}
{:else}
	<PainelEntrada>
		{@render children()}
	</PainelEntrada>
{/if}

<Toaster />
