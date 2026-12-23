<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { tick } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import { api } from '$lib/api';
	import { destinoSeguro, rotaDaTrocaDeSenha } from '$lib/destino';
	import { entrada } from '$lib/entrada.svelte';
	import { sessao } from '$lib/sessao.svelte';

	/** A página que a pessoa queria abrir, ou o Início. */
	const destino = $derived(destinoSeguro(page.url.searchParams.get('destino')));
	const vaiAoEncontro = $derived(/^\/eventos\/[0-9a-f-]{36}/i.test(destino));

	let senha = $state('');
	let erro = $state<string | undefined>(undefined);
	let enviando = $state(false);
	const idErro = 'entrar-erro';

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		erro = undefined;
		enviando = true;

		try {
			const res = await api.post('/api/auth/login', {
				identificador: entrada.identificador.trim(),
				senha
			});
			const data = await res.json().catch(() => ({}));

			if (res.ok && data.token) {
				await sessao.entrar(data.token);
				entrada.identificador = '';
				// Senha provisória do suporte: primeiro, criar a própria.
				await goto(data.trocarSenha ? rotaDaTrocaDeSenha(destino) : destino);
			} else {
				erro = data.erro ?? 'Não foi possível entrar. Confira os dados e tente novamente.';
				void tick().then(() => document.getElementById('identificador')?.focus());
			}
		} catch {
			erro = 'Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.';
		} finally {
			enviando = false;
		}
	}
</script>

<svelte:head>
	<title>Entrar · Eagles</title>
</svelte:head>

<main>
	<div class="cartao cascata">
		<header>
			<!-- Só no celular: no desktop a águia grande está no painel ao lado. -->
			<img
				class="aguia"
				src="/arte/p/aguia-tres-estrelas-640.webp"
				alt=""
				width="640"
				height="430"
				loading="lazy"
				decoding="async"
			/>
			<h1>Entrar</h1>
			<p class="sub">
				Digite seu e-mail ou telefone e senha para {vaiAoEncontro
					? 'abrir o encontro'
					: 'acessar o Eagles'}.
			</p>
		</header>

		{#if erro}
			<Aviso tom="erro" id={idErro} role="alert">{erro}</Aviso>
		{/if}

		<form onsubmit={handleSubmit}>
			<Campo
				id="identificador"
				rotulo="E-mail ou telefone"
				bind:valor={entrada.identificador}
				autocomplete="username"
				obrigatorio
				aria-invalid={erro ? 'true' : undefined}
				aria-describedby={erro ? idErro : undefined}
			/>

			<Campo
				id="senha"
				rotulo="Senha"
				tipo="password"
				bind:valor={senha}
				autocomplete="current-password"
				obrigatorio
				aria-invalid={erro ? 'true' : undefined}
				aria-describedby={erro ? idErro : undefined}
			/>

			<Botao tipo="submit" largura="cheia" carregando={enviando}>Entrar</Botao>
		</form>

		<footer>
			<p class="acoes-rodape">
				<Botao variante="texto" href="/esqueci-senha">Esqueci minha senha</Botao>
				<Botao variante="texto" href="/solicitar-cadastro">Solicitar acesso</Botao>
			</p>
			<p>O acesso aos Eagles é feito por convite do seu conselheiro ou líder.</p>
		</footer>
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

	/* Em tela baixa a águia encolhe, para o botão "Entrar" continuar à vista. */
	.aguia {
		width: min(19rem, 84%, 38vh);
		height: auto;
		margin-block: -0.5rem;
	}

	@media (min-width: 960px) {
		.aguia {
			display: none;
		}
	}

	h1 {
		font-size: var(--texto-3xl);
		font-weight: 800;
		letter-spacing: -0.04em;
	}

	.sub {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		max-width: 28ch;
	}

	form {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	footer {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	footer p {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
		text-align: center;
		text-wrap: pretty;
		margin: 0;
	}

	.acoes-rodape {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--esp-1);
	}
</style>
