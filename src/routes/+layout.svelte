<script lang="ts">
	import '$lib/styles/app.css';
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { onNavigate } from '$app/navigation';
	import IndicadorConexao from '$lib/ui/IndicadorConexao.svelte';
	import IlhaNotificacao from '$lib/ui/IlhaNotificacao.svelte';
	import Moldura from '$lib/ui/Moldura.svelte';
	import PainelEntrada from '$lib/ui/PainelEntrada.svelte';
	import SplashScreen from '$lib/ui/SplashScreen.svelte';
	import Toaster from '$lib/ui/Toaster.svelte';
	import { instalacao } from '$lib/alertas/instalacao.svelte';
	import Avisos from '$lib/emblemas/Avisos.svelte';
	import { ambienteIos } from '$lib/ios/ambiente.svelte';
	import { itensNavegacao, telaCheia, usaMoldura } from '$lib/navegacao';
	import { sessao } from '$lib/sessao.svelte';
	import { tema } from '$lib/tema.svelte';
	import {
		consumirPuloTransicao,
		direcaoDaNavegacao,
		marcarTransicao,
		movimentoReduzido,
		suportaTransicao
	} from '$lib/transicoes';
	import { entraVersaoNova } from '$lib/versao-nova';

	let { children }: { children: Snippet } = $props();

	const comMoldura = $derived(usaMoldura(page.url.pathname));

	// Troca de tela: o conteúdo entra na direção em que a pessoa andou (ver
	// transicoes.ts e app.css). Menu e barra ficam parados.
	let trocas = 0;
	onNavigate((navegacao) => {
		if (entraVersaoNova(navegacao)) {
			// O endereço já é o da tela nova. Ela não chega a abrir na versão que está saindo.
			location.reload();
			return new Promise(() => {});
		}
		const esta = ++trocas;
		const pular = consumirPuloTransicao();
		const de = navegacao.from?.url.pathname;
		const para = navegacao.to?.url.pathname;
		// Em `popstate`, o iOS Safari/PWA já aplica o gesto nativo de deslizar pela borda.
		if (pular || navegacao.type === 'popstate' || !de || !para || de === para) return;
		if (!suportaTransicao() || movimentoReduzido()) return;

		const tipo = direcaoDaNavegacao(de, para, itensNavegacao(sessao.dados?.permissoes ?? []));
		return new Promise((resolver) => {
			// O tipo vai no <html> antes da foto do "antes".
			document.documentElement.dataset.vt = tipo;
			const transicao = document.startViewTransition(async () => {
				// Voltou antes de a troca começar: a tela certa já está aberta, e o SvelteKit, que só
				// esperava por nós, poria esta por cima.
				if (esta !== trocas) return;
				resolver();
				await navegacao.complete;
			});
			marcarTransicao(tipo, transicao);
		});
	});

	onMount(() => {
		tema.iniciar();
		instalacao.ouvir();
		const limparIos = ambienteIos.iniciar();
		if ('serviceWorker' in navigator) {
			navigator.serviceWorker
				.register('/service-worker.js')
				// eslint-disable-next-line no-console
				.catch((err) => console.warn('[SW] Falha ao registrar:', err));
		}
		const limparNotificacoes = sessao.iniciarSincronizacaoNotificacoes();
		return () => {
			limparIos();
			limparNotificacoes();
		};
	});
</script>

<svelte:head>
	<meta name="color-scheme" content="light dark" />
	<meta name="mobile-web-app-capable" content="yes" />
	<meta name="apple-mobile-web-app-capable" content="yes" />
	<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
	<meta name="apple-mobile-web-app-title" content="Eagles" />
</svelte:head>

<IndicadorConexao />

{#if comMoldura}
	<Moldura>
		<!--
			De um encontro direto para outro (o "Próximo encontro" do menu), o SvelteKit reaproveita a
			página e só troca o endereço. Com a chave, cada um abre a sua, sem nada do anterior.
		-->
		{#key page.params.id}
			{@render children()}
		{/key}
	</Moldura>
{:else if page.url.pathname === '/' || page.url.pathname.startsWith('/cadastro/') || telaCheia(page.url.pathname)}
	{@render children()}
{:else}
	<PainelEntrada>
		{@render children()}
	</PainelEntrada>
{/if}

<IlhaNotificacao />
<Toaster />
<Avisos />
<SplashScreen />
