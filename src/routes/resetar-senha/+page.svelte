<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import CampoLogin from '$ui/CampoLogin.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Marca from '$ui/Marca.svelte';
	import GuiaSenha from '$ui/GuiaSenha.svelte';
	import { api } from '$lib/api';
	import { sessao } from '$lib/sessao.svelte';

	type Link =
		| { estado: 'conferindo' | 'vencido' | 'ausente' }
		// Sem `nome`: a API anterior não confere o link, e o formulário abre assim mesmo.
		| {
				estado: 'aberto';
				nome?: string;
				login?: { tipo: 'telefone' | 'email'; valor: string } | null;
		  };

	const token = page.url.searchParams.get('token') ?? '';

	let link = $state<Link>({ estado: token ? 'conferindo' : 'ausente' });
	let senha = $state('');
	let confirmacao = $state('');
	let erro = $state<string | undefined>(undefined);
	/** Só com a API anterior, que troca a senha e não devolve a sessão. */
	let trocada = $state<string | undefined>(undefined);
	let enviando = $state(false);
	let titulo = $state<HTMLElement>();

	onMount(async () => {
		// Remove o token da barra de endereço assim que a tela abre (evita ficar no histórico/Referer).
		if (window.location.search.includes('token=')) {
			window.history.replaceState(null, '', '/resetar-senha');
		}
		if (!token) return;
		const res = await api
			.post('/api/auth/resetar-senha', { token, conferir: true })
			.catch(() => null);
		const corpo = await res?.json().catch(() => null);
		link =
			corpo?.valido === false
				? { estado: 'vencido' }
				: { estado: 'aberto', nome: corpo?.nome, login: corpo?.login };
	});

	async function salvar(e: SubmitEvent) {
		e.preventDefault();
		erro = undefined;
		if (senha !== confirmacao) {
			erro = 'As senhas não são iguais.';
			return;
		}

		enviando = true;
		try {
			const res = await api.post('/api/auth/resetar-senha', { token, novaSenha: senha });
			const corpo = await res.json().catch(() => ({}));
			if (res.ok && corpo.token) {
				await sessao.entrar(corpo.token);
				await goto('/inicio', { replaceState: true });
			} else if (res.ok) {
				trocada = corpo.mensagem ?? 'Senha redefinida. Entre com a nova senha.';
			} else if (corpo.valido === false) {
				// Venceu com a tela aberta: o formulário sai, e o foco vai para o motivo.
				link = { estado: 'vencido' };
				await tick();
				titulo?.focus();
			} else {
				erro = corpo.erro ?? 'Não foi possível redefinir a senha.';
			}
		} catch {
			erro = 'Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.';
		} finally {
			enviando = false;
		}
	}
</script>

<svelte:head>
	<title>Nova senha · Eagles</title>
</svelte:head>

<main>
	<div class="cartao">
		<header>
			<Marca tamanho={56} comNome />
			{#if link.estado === 'vencido'}
				<h1 tabindex="-1" bind:this={titulo}>Este link não vale mais</h1>
				<p class="sub">Ele tem prazo e só funciona uma vez. Peça outro para criar a sua senha.</p>
			{:else if link.estado === 'ausente'}
				<h1>Abra o link de novo</h1>
				<p class="sub">Toque outra vez no link que você recebeu, ou peça outro.</p>
			{:else if link.estado === 'aberto'}
				<h1>{link.nome ? `Oi, ${link.nome.split(' ')[0]}!` : 'Nova senha'}</h1>
				<p class="sub">Escolha a sua nova senha.</p>
			{:else}
				<h1>Nova senha</h1>
				<p class="sub" role="status">Conferindo o link…</p>
			{/if}
		</header>

		{#if link.estado === 'vencido' || link.estado === 'ausente'}
			<Botao largura="cheia" href="/esqueci-senha">Pedir outro link</Botao>
		{:else if trocada}
			<Aviso tom="sucesso">{trocada}</Aviso>
		{:else if link.estado === 'aberto'}
			{#if erro}
				<Aviso tom="erro">{erro}</Aviso>
			{/if}

			<form onsubmit={salvar}>
				{#if link.login}
					<CampoLogin login={link.login} />
				{/if}

				<Campo
					id="senha"
					rotulo="Nova senha"
					tipo="password"
					bind:valor={senha}
					autocomplete="new-password"
					obrigatorio
				/>
				<GuiaSenha {senha} {confirmacao} />

				<Campo
					id="confirmacao"
					rotulo="Repita a senha"
					tipo="password"
					bind:valor={confirmacao}
					autocomplete="new-password"
					obrigatorio
				/>

				<Botao tipo="submit" largura="cheia" carregando={enviando}>Salvar e entrar</Botao>
			</form>
		{/if}

		<Botao variante="texto" href="/entrar">Voltar para a entrada</Botao>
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
</style>
