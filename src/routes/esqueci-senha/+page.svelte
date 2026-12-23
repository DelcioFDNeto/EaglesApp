<script lang="ts">
	import { tick } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Marca from '$ui/Marca.svelte';
	import { api } from '$lib/api';
	import { entrada } from '$lib/entrada.svelte';

	/** O que aconteceu com o pedido; preenchido, a tela troca o formulário por ele. */
	let resposta = $state<string | undefined>(undefined);
	let erro = $state<string | undefined>(undefined);
	let enviando = $state(false);
	let titulo: HTMLElement | undefined = $state();

	/** O formulário e a resposta trocam de lugar: o foco vai para o título. */
	async function mostrar(nova: string | undefined) {
		resposta = nova;
		await tick();
		titulo?.focus();
	}

	async function pedir(e: SubmitEvent) {
		e.preventDefault();
		erro = undefined;
		enviando = true;

		const identificador = entrada.identificador.trim();
		try {
			// A API anterior só conhece `email`.
			const res = await api.post('/api/auth/esqueci-senha', {
				identificador,
				email: identificador
			});
			const corpo = await res.json().catch(() => ({}));
			if (res.ok) {
				await mostrar(corpo.mensagem ?? 'Se esse contato tiver uma conta, você recebe o link.');
			} else {
				erro = corpo.erro ?? 'Não foi possível fazer o pedido. Tente de novo.';
			}
		} catch {
			erro = 'Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.';
		} finally {
			enviando = false;
		}
	}
</script>

<svelte:head>
	<title>Esqueci minha senha · Eagles</title>
</svelte:head>

<main>
	<div class="cartao">
		<header>
			<Marca tamanho={56} comNome />
			<h1 tabindex="-1" bind:this={titulo}>
				{resposta ? 'Pedido enviado' : 'Esqueci minha senha'}
			</h1>
			<p class="sub">
				{resposta ??
					'Digite o e-mail ou o telefone que você usa para entrar. Você recebe um link para criar outra senha.'}
			</p>
		</header>

		{#if resposta}
			<div class="acoes">
				<Botao largura="cheia" href="/entrar">Voltar para a entrada</Botao>
				<Botao variante="texto" largura="cheia" onclick={() => mostrar(undefined)}>
					Não chegou? Tentar de novo
				</Botao>
			</div>
		{:else}
			{#if erro}
				<Aviso tom="erro">{erro}</Aviso>
			{/if}

			<form onsubmit={pedir}>
				<Campo
					id="identificador"
					rotulo="E-mail ou telefone"
					bind:valor={entrada.identificador}
					autocomplete="username"
					obrigatorio
				/>

				<Botao tipo="submit" largura="cheia" carregando={enviando}>Pedir o link</Botao>
			</form>

			<Botao variante="texto" href="/entrar">Voltar para a entrada</Botao>
		{/if}
	</div>
</main>

<style>
	main {
		min-height: 100dvh;
		display: grid;
		place-items: center;
		padding: var(--esp-4);
	}

	.cartao {
		width: 100%;
		max-width: 400px;
		display: flex;
		flex-direction: column;
		gap: var(--esp-5);
	}

	header {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--esp-2);
		text-align: center;
	}

	h1 {
		font-size: var(--texto-3xl);
		font-weight: 800;
		letter-spacing: -0.04em;
	}

	h1:focus {
		outline: none;
	}

	.sub {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		max-width: 38ch;
		text-wrap: pretty;
	}

	form {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.acoes {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
</style>
