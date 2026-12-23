<script lang="ts">
	import { onMount, tick } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Icone from '$ui/Icone.svelte';
	import { buscarAlertasDaPessoa, lerAparelho, ligarAlertas } from './aparelho';
	import { instalacao } from './instalacao.svelte';
	import { lembretesChegam, ofertaAdiada, proximaOferta, type Oferta } from './oferta';
	import PassosNoIphone from './PassosNoIphone.svelte';

	/**
	 * Aparece depois do "Vou" ou do "Posso" e escolhe sozinha o que oferecer, ou nada. Quem decide a
	 * hora é a tela que a mostra.
	 */

	const DISPENSADA = 'eagles:oferta-dispensada';
	const id = $props.id();

	let oferta = $state<Oferta | null>(null);
	let chave = $state<string | null>(null);
	let comLembretes = $state(false);
	let fazendo = $state(false);
	let erro = $state<string | undefined>(undefined);

	/** Como terminou: a frase fica no lugar da oferta, com o foco de quem tocou no botão. */
	let desfecho = $state<'ligado' | 'bloqueado' | 'instalando' | 'depois' | null>(null);
	let frase = $state<HTMLElement>();

	// Quem instala pelo Menu com a oferta aberta não precisa mais dela.
	const aberta = $derived(oferta !== 'instalar' || fazendo || instalacao.comUmToque);

	onMount(async () => {
		if (ofertaAdiada(localStorage.getItem(DISPENSADA), Date.now())) return;
		const [aparelho, pessoa] = await Promise.all([lerAparelho(), buscarAlertasDaPessoa()]);
		chave = pessoa?.chave ?? null;
		comLembretes = lembretesChegam(pessoa);
		oferta = proximaOferta(aparelho, pessoa, instalacao.comUmToque);
	});

	async function terminar(como: typeof desfecho) {
		desfecho = como;
		await tick();
		frase?.focus();
	}

	function agoraNao() {
		localStorage.setItem(DISPENSADA, String(Date.now()));
		return terminar('depois');
	}

	async function ligar() {
		fazendo = true;
		erro = undefined;
		try {
			await terminar(await ligarAlertas(chave!));
		} catch (e) {
			erro = e instanceof Error ? e.message : 'Não foi possível ativar os alertas.';
		} finally {
			fazendo = false;
		}
	}

	async function instalar() {
		fazendo = true;
		const aceitou = await instalacao.instalar();
		await (aceitou ? terminar('instalando') : agoraNao());
		fazendo = false;
	}
</script>

{#if desfecho}
	<p class="desfecho" tabindex="-1" bind:this={frase}>
		{#if desfecho === 'ligado'}
			<Icone nome="check" tamanho={18} class="visto-da-oferta" /> Os lembretes vão chegar neste aparelho.
		{:else if desfecho === 'instalando'}
			<Icone nome="check" tamanho={18} class="visto-da-oferta" /> O Eagles está sendo instalado neste
			aparelho.
		{:else if desfecho === 'bloqueado'}
			O navegador bloqueou os alertas do Eagles. Para receber, libere nas configurações dele e ative
			em
			<a href="/notificacoes#alertas">Notificações</a>.
		{:else if oferta === 'alertas'}
			Tudo bem. Para ativar depois, abra <a href="/notificacoes#alertas">Notificações</a>.
		{:else}
			Tudo bem. “Instalar o app” fica no Menu.
		{/if}
	</p>
{:else if oferta && aberta}
	<section class="oferta surgir" aria-labelledby="{id}-titulo">
		{#if oferta === 'alertas'}
			<h2 id="{id}-titulo">Receba os lembretes neste aparelho</h2>
			<p>O Eagles avisa antes do encontro e da sua função, mesmo com o app fechado.</p>
		{:else if oferta === 'instalar'}
			<h2 id="{id}-titulo">Instale o Eagles neste aparelho</h2>
			<p>Ele abre pelo ícone, sem a barra do navegador.</p>
		{:else}
			<h2 id="{id}-titulo">Deixe o Eagles na tela de início</h2>
			<p>
				{comLembretes
					? 'Neste aparelho, os lembretes só chegam com o app na tela de início:'
					: 'Ele abre pelo ícone, sem a barra do navegador:'}
			</p>
			<PassosNoIphone />
		{/if}

		{#if erro}
			<Aviso tom="erro">{erro}</Aviso>
		{/if}

		<div class="acoes">
			{#if oferta === 'alertas'}
				<Botao carregando={fazendo} onclick={ligar}>Ativar alertas</Botao>
			{:else if oferta === 'instalar'}
				<Botao carregando={fazendo} onclick={instalar}>Instalar</Botao>
			{/if}
			<Botao variante="texto" desabilitado={fazendo} onclick={agoraNao}>Agora não</Botao>
		</div>
	</section>
{/if}

<style>
	.oferta {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-4);
		border: 1px solid var(--cor-marca-borda);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
	}

	h2 {
		font-size: var(--texto-lg);
		text-wrap: balance;
	}

	p {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		text-wrap: pretty;
	}

	.acoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.desfecho {
		padding-inline: var(--esp-1);
	}

	/* O foco vem para cá só para o leitor de tela ler a frase: não é um controle. */
	.desfecho:focus {
		outline: none;
	}

	.desfecho :global(.visto-da-oferta) {
		display: inline-block;
		vertical-align: -0.25em;
		color: var(--cor-sucesso);
	}
</style>
