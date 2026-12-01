<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Icone from '$ui/Icone.svelte';
	import { api } from '$lib/api';
	import { sessao } from '$lib/sessao.svelte';
	import { toasts } from '$lib/toasts.svelte';
	import { MIN_PASSWORD_LENGTH } from '$shared/senha';
	import { dataHoraCurta, tempoRelativo } from '$shared/tempo';

	/**
	 * Trocar a própria senha. Também é aqui que chega quem entrou com uma
	 * senha provisória do suporte: nesse caso a tela pede só a nova senha
	 * (a provisória acabou de ser digitada no login).
	 */
	type Estado = { trocaObrigatoria: boolean; exigeSenhaAtual: boolean; alteradaEm: string | null };

	let estado = $state<Estado | null>(null);
	let carregando = $state(true);
	let erroGeral = $state<string | undefined>(undefined);

	let senhaAtual = $state('');
	let novaSenha = $state('');
	let confirmar = $state('');
	let desconectarOutros = $state(true);
	let enviando = $state(false);
	let erros = $state<{ senhaAtual?: string; novaSenha?: string; confirmar?: string }>({});
	let concluido = $state(false);

	const primeiroNome = $derived((sessao.dados?.nome ?? '').trim().split(/\s+/)[0] ?? '');

	// Força: a política é de comprimento (frase longa > símbolos). O medidor
	// segue a digitação na hora, sem animação — é manipulação direta.
	const forca = $derived.by(() => {
		const n = novaSenha.trim().length;
		if (n === 0) return { nivel: 0, rotulo: '' };
		if (n < MIN_PASSWORD_LENGTH)
			return { nivel: 1, rotulo: `Faltam ${MIN_PASSWORD_LENGTH - n} caracteres` };
		if (n < 14) return { nivel: 2, rotulo: 'Boa' };
		if (n < 20) return { nivel: 3, rotulo: 'Forte' };
		return { nivel: 4, rotulo: 'Excelente' };
	});

	const temNome = $derived(
		primeiroNome.length >= 4 && novaSenha.toLowerCase().includes(primeiroNome.toLowerCase())
	);

	onMount(async () => {
		try {
			const res = await api.get('/api/conta/senha');
			const d = await res.json().catch(() => ({}));
			if (res.ok) estado = d;
			else erroGeral = d.erro ?? 'Não foi possível abrir a troca de senha.';
		} catch (e: any) {
			erroGeral =
				e?.message === 'sem_conexao'
					? 'Você está sem internet. A troca de senha precisa de conexão.'
					: 'Não foi possível abrir a troca de senha.';
		} finally {
			carregando = false;
		}
	});

	function validar(): boolean {
		const e: typeof erros = {};
		if (estado?.exigeSenhaAtual && !senhaAtual) e.senhaAtual = 'Digite a sua senha atual.';
		if (novaSenha.trim().length < MIN_PASSWORD_LENGTH)
			e.novaSenha = `A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`;
		else if (temNome) e.novaSenha = 'A senha não pode conter o seu nome.';
		else if (estado?.exigeSenhaAtual && senhaAtual === novaSenha)
			e.novaSenha = 'A nova senha precisa ser diferente da atual.';
		if (!e.novaSenha && confirmar !== novaSenha) e.confirmar = 'As duas senhas não estão iguais.';
		erros = e;
		return Object.keys(e).length === 0;
	}

	async function enviar(ev: SubmitEvent) {
		ev.preventDefault();
		erroGeral = undefined;
		if (!validar()) return;
		enviando = true;
		try {
			const res = await api.post('/api/conta/senha', {
				senhaAtual: estado?.exigeSenhaAtual ? senhaAtual : undefined,
				novaSenha,
				desconectarOutros
			});
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				if (d.campo === 'senhaAtual' || d.campo === 'novaSenha') erros = { [d.campo]: d.erro };
				else erroGeral = d.erro ?? 'Não foi possível trocar a senha.';
				return;
			}
			sessao.senhaTrocada();
			toasts.sucesso(d.mensagem ?? 'Senha alterada.');
			if (estado?.trocaObrigatoria) {
				await goto('/inicio');
				return;
			}
			concluido = true;
			senhaAtual = novaSenha = confirmar = '';
		} catch {
			erroGeral = 'Sem conexão. Tente de novo quando a internet voltar.';
		} finally {
			enviando = false;
		}
	}
</script>

<svelte:head>
	<title>Alterar senha · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<a href="/perfil" class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			Meu perfil
		</a>

		<header class="cabecalho-tela">
			<h1>{estado?.trocaObrigatoria ? 'Crie a sua senha' : 'Alterar senha'}</h1>
			<p class="sub">
				{#if estado?.trocaObrigatoria}
					Você entrou com uma senha provisória. Escolha agora uma que só você saiba.
				{:else}
					Uma frase longa é mais segura e mais fácil de lembrar do que símbolos.
				{/if}
			</p>
		</header>

		{#if carregando}
			<Esqueleto variante="lista" linhas={3} rotulo="Carregando" />
		{:else if !estado}
			<Aviso tom="erro">{erroGeral}</Aviso>
		{:else if concluido}
			<div class="feito surgir" role="status">
				<span class="selo" aria-hidden="true"><Icone nome="check" tamanho={22} /></span>
				<div>
					<h2>Senha alterada</h2>
					<p>
						{desconectarOutros
							? 'Os outros aparelhos vão pedir a nova senha. Este continua conectado.'
							: 'Use a nova senha da próxima vez que entrar.'}
					</p>
				</div>
				<Botao variante="secundario" href="/perfil">Voltar ao perfil</Botao>
			</div>
		{:else}
			{#if estado.alteradaEm && !estado.trocaObrigatoria}
				<p class="ultima" title={dataHoraCurta(estado.alteradaEm) ?? undefined}>
					<Icone nome="relogio" tamanho={15} />
					Última troca {tempoRelativo(estado.alteradaEm)}.
				</p>
			{/if}

			<form class="formulario" onsubmit={enviar} novalidate>
				{#if estado.exigeSenhaAtual}
					<Campo
						id="senha-atual"
						rotulo={estado.trocaObrigatoria ? 'Senha provisória' : 'Senha atual'}
						tipo="password"
						bind:valor={senhaAtual}
						erro={erros.senhaAtual}
						autocomplete="current-password"
						obrigatorio
					/>
				{/if}

				<div class="nova">
					<Campo
						id="senha-nova"
						rotulo="Nova senha"
						tipo="password"
						bind:valor={novaSenha}
						erro={erros.novaSenha}
						ajuda="Pelo menos {MIN_PASSWORD_LENGTH} caracteres. Pode ser uma frase, com espaços."
						autocomplete="new-password"
						obrigatorio
					/>
					{#if forca.nivel > 0}
						<div class="forca nivel-{forca.nivel}" aria-live="polite">
							<span class="barras" aria-hidden="true">
								{#each [1, 2, 3, 4] as n (n)}
									<span class="barra" class:cheia={n <= forca.nivel}></span>
								{/each}
							</span>
							<span class="forca-rotulo">
								<Icone nome={forca.nivel >= 2 ? 'check' : 'cadeado'} tamanho={13} />
								{forca.rotulo}
							</span>
						</div>
					{/if}
					{#if temNome && !erros.novaSenha}
						<p class="alerta-nome">A senha não pode conter o seu nome.</p>
					{/if}
				</div>

				<Campo
					id="senha-confirmar"
					rotulo="Repita a nova senha"
					tipo="password"
					bind:valor={confirmar}
					erro={erros.confirmar}
					autocomplete="new-password"
					obrigatorio
				/>

				<label class="opcao">
					<input type="checkbox" bind:checked={desconectarOutros} />
					<span>
						<strong>Desconectar os outros aparelhos</strong>
						<small>Recomendado se você acha que alguém sabe a sua senha.</small>
					</span>
				</label>

				{#if erroGeral}<Aviso tom="erro">{erroGeral}</Aviso>{/if}

				<Botao tipo="submit" largura="cheia" carregando={enviando}>
					{estado.trocaObrigatoria ? 'Criar minha senha' : 'Salvar nova senha'}
				</Botao>
			</form>
		{/if}
	</div>
</main>

<style>
	.formulario {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
		padding: var(--esp-5);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
	}

	.ultima {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.nova {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.forca {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		font-size: var(--texto-xs);
		font-weight: 700;
	}

	.barras {
		flex: 1;
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 4px;
		max-width: 220px;
	}

	.barra {
		height: 5px;
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-3);
	}

	.nivel-1 {
		color: var(--cor-aviso);
	}
	.nivel-1 .barra.cheia {
		background: var(--cor-aviso);
	}
	.nivel-2,
	.nivel-3,
	.nivel-4 {
		color: var(--cor-sucesso);
	}
	.nivel-2 .barra.cheia,
	.nivel-3 .barra.cheia,
	.nivel-4 .barra.cheia {
		background: var(--cor-sucesso);
	}

	.forca-rotulo {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		white-space: nowrap;
	}

	.alerta-nome {
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-erro);
	}

	.opcao {
		display: flex;
		align-items: flex-start;
		gap: var(--esp-3);
		min-height: var(--toque-min);
		cursor: pointer;
	}

	.opcao input {
		margin-top: 3px;
		width: 18px;
		height: 18px;
		flex: none;
	}

	.opcao span {
		display: flex;
		flex-direction: column;
		gap: 2px;
		font-size: var(--texto-sm);
	}

	.opcao small {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.feito {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--esp-3);
		padding: var(--esp-5);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
	}

	.feito h2 {
		font-size: var(--texto-lg);
	}

	.feito p {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.selo {
		display: inline-grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border-radius: var(--raio-cheio);
		background: var(--cor-sucesso-suave);
		color: var(--cor-sucesso);
	}
</style>
