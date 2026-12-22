<script lang="ts">
	import { tick } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Marca from '$ui/Marca.svelte';
	import VistoDesenhado from '$ui/VistoDesenhado.svelte';
	import { api } from '$lib/api';
	import { errosDoPedido, type DadosDoPedido, type ErrosDoPedido } from '$lib/cadastro/pedidos';
	import { formatarTelefone } from '$shared/telefone';

	let dados = $state<DadosDoPedido>({ nome: '', email: '', telefone: '', maior: false });
	let site = $state('');
	let erros = $state<ErrosDoPedido>({});
	let erro = $state<string | undefined>();
	let enviando = $state(false);
	let enviado = $state(false);
	let titulo: HTMLElement | undefined = $state();

	/** Os ids dos campos são os nomes deles em `DadosDoPedido`. */
	async function apontar(novos: ErrosDoPedido) {
		erros = novos;
		await tick();
		document.getElementById(Object.keys(novos)[0]!)?.focus();
	}

	async function enviar(e: SubmitEvent) {
		e.preventDefault();
		if (enviando) return;
		erro = undefined;
		erros = {};

		const faltas = errosDoPedido(dados);
		if (Object.keys(faltas).length > 0) return apontar(faltas);

		enviando = true;
		try {
			const res = await api.post('/api/auth/solicitar-cadastro', {
				...dados,
				telefone: dados.telefone.trim() || undefined,
				site
			});
			const corpo = await res.json().catch(() => ({}));
			if (res.ok) {
				enviado = true;
				await tick();
				titulo?.focus();
			} else if (corpo.campo && corpo.campo in dados) {
				await apontar({ [corpo.campo]: corpo.erro });
			} else {
				erro = corpo.erro ?? 'Não foi possível enviar o pedido. Tente de novo.';
			}
		} catch {
			erro = 'Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.';
		} finally {
			enviando = false;
		}
	}
</script>

<svelte:head>
	<title>Solicitar acesso · Eagles</title>
</svelte:head>

<main>
	<div class="cartao">
		<header>
			<Marca tamanho={56} comNome />
			<h1 tabindex="-1" bind:this={titulo}>
				{#if enviado}<VistoDesenhado tamanho={28} />{/if}
				{enviado ? 'Pedido enviado' : 'Solicitar acesso'}
			</h1>
			<p class="sub">
				{#if enviado}
					A liderança vai falar com você por
					{#if dados.telefone.trim()}
						<strong class="telefone">{formatarTelefone(dados.telefone)}</strong> ou
					{/if}
					<strong>{dados.email.trim()}</strong>.
				{:else}
					A entrada no app é por convite. Deixe seu contato, e a liderança fala com você.
				{/if}
			</p>
		</header>

		{#if !enviado}
			{#if erro}
				<Aviso tom="erro">{erro}</Aviso>
			{/if}

			<form onsubmit={enviar} novalidate>
				<Campo
					id="nome"
					rotulo="Nome completo"
					bind:valor={dados.nome}
					erro={erros.nome}
					autocomplete="name"
					maxlength={120}
					obrigatorio
				/>

				<Campo
					id="email"
					rotulo="E-mail"
					tipo="email"
					inputmode="email"
					bind:valor={dados.email}
					erro={erros.email}
					autocomplete="email"
					maxlength={200}
					obrigatorio
				/>

				<Campo
					id="telefone"
					rotulo="WhatsApp (opcional)"
					tipo="tel"
					inputmode="tel"
					bind:valor={dados.telefone}
					erro={erros.telefone}
					ajuda="Com DDD. Sem ele, a resposta vai por e-mail."
					autocomplete="tel"
				/>

				<div class="idade">
					<label>
						<input
							id="maior"
							type="checkbox"
							bind:checked={dados.maior}
							onchange={() => {
								delete erros.maior;
							}}
							aria-required="true"
							aria-invalid={erros.maior ? 'true' : undefined}
							aria-describedby={erros.maior ? 'maior-erro maior-ajuda' : 'maior-ajuda'}
						/>
						<span>
							Tenho 18 anos ou mais <span class="obrigatorio" aria-hidden="true">*</span>
						</span>
					</label>
					<p id="maior-ajuda" class="ajuda">
						Tem 16 ou 17? Peça a um responsável para enviar, com o nome e o contato dele.
					</p>
					{#if erros.maior}
						<p id="maior-erro" class="erro surgir" role="alert">
							<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
								<circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.5" />
								<path
									d="M8 4.5v4.2M8 11.2v.6"
									stroke="currentColor"
									stroke-width="1.6"
									stroke-linecap="round"
								/>
							</svg>
							{erros.maior}
						</p>
					{/if}
				</div>

				<!-- Armadilha para robôs: ninguém vê este campo nem chega a ele pelo teclado. -->
				<div class="visualmente-oculto" aria-hidden="true">
					<label for="site">Deixe em branco</label>
					<input id="site" bind:value={site} tabindex="-1" autocomplete="off" />
				</div>

				<Botao tipo="submit" largura="cheia" carregando={enviando}>Enviar pedido</Botao>

				<p class="ajuda">Só a liderança vê o pedido. Depois de 90 dias, ele é apagado.</p>
			</form>
		{/if}

		<footer>
			<Botao variante="texto" href="/entrar">
				{enviado ? 'Voltar para a entrada' : 'Já tenho acesso. Entrar'}
			</Botao>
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

	h1 {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		font-size: var(--texto-3xl);
		font-weight: 800;
		letter-spacing: -0.04em;
	}

	/* O foco chega aqui só para o leitor de tela; o texto que mudou já chama a atenção. */
	h1:focus {
		outline: none;
	}

	.sub {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		max-width: 34ch;
	}

	.sub strong {
		color: var(--cor-texto);
		overflow-wrap: anywhere;
	}

	.sub .telefone {
		white-space: nowrap;
	}

	form {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.idade label {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-height: var(--toque-min);
		font-weight: 600;
		cursor: pointer;
	}

	/* Como a caixa do consentimento, no fim do cadastro pelo link. */
	.idade input {
		appearance: none;
		-webkit-appearance: none;
		flex: none;
		width: 24px;
		height: 24px;
		margin: 0;
		border: 1.5px solid var(--cor-linha-forte);
		border-radius: 7px;
		background: center / 16px no-repeat;
		transition:
			background-color var(--transicao),
			border-color var(--transicao);
	}

	.idade input:checked {
		border-color: #c8202f;
		background-color: #c8202f;
		background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='white' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3.5 8.5l3 3 6-7'/%3E%3C/svg%3E");
	}

	.idade input[aria-invalid='true'] {
		border-color: var(--cor-erro);
	}

	.obrigatorio {
		color: var(--cor-marca);
	}

	.ajuda,
	.erro {
		font-size: var(--texto-sm);
	}

	.ajuda {
		color: var(--cor-texto-2);
	}

	.erro {
		display: flex;
		align-items: center;
		gap: var(--esp-1);
		margin-top: var(--esp-2);
		color: var(--cor-erro);
		font-weight: 500;
	}

	.erro svg {
		flex: none;
	}

	footer {
		text-align: center;
	}
</style>
