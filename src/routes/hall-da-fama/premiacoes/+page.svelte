<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import Aviso from '$ui/Aviso.svelte';
	import BadgeStatus from '$ui/BadgeStatus.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Gaveta from '$ui/Gaveta.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { ErroHall, criarEdicao, listarEdicoes } from '$lib/hall/api';
	import { anoAtual, erroDoAno } from '$shared/hall/regras';
	import type { ResumoEdicaoApi } from '$shared/hall/tipos';

	let estado = $state<'carregando' | 'pronto' | 'sem-permissao' | 'erro'>('carregando');
	let edicoes = $state<ResumoEdicaoApi[]>([]);
	let erroCarga = $state('');

	async function carregar() {
		estado = 'carregando';
		try {
			edicoes = await listarEdicoes();
			estado = 'pronto';
		} catch (e) {
			if (e instanceof ErroHall && e.status === 403) {
				estado = 'sem-permissao';
				return;
			}
			erroCarga = e instanceof ErroHall ? e.message : 'Não foi possível carregar as premiações.';
			estado = 'erro';
		}
	}

	onMount(carregar);

	// ---- Criar premiação ---------------------------------------------------------------
	let gavetaAberta = $state(false);
	let anoTexto = $state('');
	let copiar = $state(true);
	let erroAno = $state<string | undefined>(undefined);
	let erroCriar = $state<string | null>(null);
	let criando = $state(false);

	const anoNumero = $derived(/^\d{4}$/.test(anoTexto.trim()) ? Number(anoTexto.trim()) : null);
	/** A premiação mais recente antes do ano escolhido: é dela que as categorias vêm. */
	const anterior = $derived.by(() => {
		if (anoNumero === null) return null;
		const antes = edicoes.map((e) => e.ano).filter((a) => a < anoNumero);
		return antes.length > 0 ? Math.max(...antes) : null;
	});

	function abrirCriacao() {
		anoTexto = String(anoAtual());
		copiar = true;
		erroAno = undefined;
		erroCriar = null;
		gavetaAberta = true;
	}

	$effect(() => {
		// Trocar o ano tira o erro do ano anterior.
		void anoTexto;
		erroAno = undefined;
	});

	async function criar(e: SubmitEvent) {
		e.preventDefault();
		if (criando) return;
		erroCriar = null;
		const ano = anoNumero;
		const problema = ano === null ? 'Ano inválido.' : erroDoAno(ano);
		if (problema || ano === null) {
			erroAno = problema ?? 'Ano inválido.';
			document.getElementById('premiacao-ano')?.focus();
			return;
		}
		criando = true;
		try {
			await criarEdicao(ano, anterior !== null && copiar);
			await goto(`/hall-da-fama/premiacoes/${ano}`);
		} catch (err) {
			if (err instanceof ErroHall && (err.status === 409 || err.detalhes.ano)) {
				erroAno = err.detalhes.ano?.[0] ?? err.message;
				document.getElementById('premiacao-ano')?.focus();
			} else {
				erroCriar =
					err instanceof ErroHall ? err.message : 'Não foi possível criar. Tente de novo.';
			}
		} finally {
			criando = false;
		}
	}

	const plural = (n: number, um: string, varios: string) =>
		n === 1 ? `1 ${um}` : `${n} ${varios}`;
</script>

<svelte:head>
	<title>Eagles Awards · Eagles</title>
</svelte:head>

{#snippet botaoCriar()}
	<Botao onclick={abrirCriacao}>
		<Icone nome="plus" tamanho={16} />
		Criar premiação
	</Botao>
{/snippet}

<main class="conteudo">
	<div class="pilha">
		<a href="/hall-da-fama?aba=premios" class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>Hall da Fama</span>
		</a>

		<header class="cabecalho-tela">
			<h1>Eagles Awards</h1>
			<p class="sub">Uma premiação por ano: as categorias, os indicados e os vencedores.</p>
			{#if estado === 'pronto'}
				<div class="acoes">
					{#if edicoes.length > 0}
						{@render botaoCriar()}
					{/if}
					<Botao variante="secundario" href="/hall-da-fama/premiacoes/audios">
						<Icone nome="som" tamanho={16} />
						Áudios da cerimônia
					</Botao>
				</div>
			{/if}
		</header>

		{#if estado === 'carregando'}
			<Esqueleto variante="cartoes" rotulo="Carregando premiações" />
		{:else if estado === 'sem-permissao'}
			<Vazio icone="cadeado" titulo="Só líderes e conselheiros cuidam do Eagles Awards." />
		{:else if estado === 'erro'}
			<Aviso tom="erro">{erroCarga}</Aviso>
			<div>
				<Botao variante="secundario" onclick={carregar}>Tentar de novo</Botao>
			</div>
		{:else if edicoes.length === 0}
			<Vazio
				aguia="mergulho"
				titulo="Nenhuma premiação ainda"
				descricao="Crie a premiação do ano para cadastrar as categorias e os indicados. Anos passados também entram."
				acao={botaoCriar}
			/>
		{:else}
			<ul class="edicoes">
				{#each edicoes as e (e.ano)}
					<li>
						<a class="edicao" href="/hall-da-fama/premiacoes/{e.ano}">
							<span class="ano">{e.ano}</span>
							<span class="resumo">
								<BadgeStatus
									texto={e.situacao === 'publicada' ? 'Publicada' : 'Rascunho'}
									tom={e.situacao === 'publicada' ? 'sucesso' : 'aviso'}
									tamanho="compacto"
								/>
								<span>{plural(e.categorias, 'categoria', 'categorias')}</span>
								{#if e.tema}
									<span class="tema-pill" title="Tema visual exclusivo de {e.ano}">
										<span class="tema-dots" aria-hidden="true">
											{#each e.tema.amostras as cor, idx (idx)}
												<span style:background={cor}></span>
											{/each}
										</span>
										<span>{e.tema.nome}</span>
									</span>
								{/if}
								{#if e.semVencedor > 0}
									<span class="falta">falta vencedor em {e.semVencedor}</span>
								{/if}
							</span>
							<Icone nome="chevron_direita" tamanho={18} />
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</main>

<Gaveta bind:aberta={gavetaAberta} titulo="Criar premiação">
	<form class="criar" novalidate onsubmit={criar}>
		<Campo
			id="premiacao-ano"
			rotulo="Ano"
			bind:valor={anoTexto}
			inputmode="numeric"
			maxlength={4}
			autocomplete="off"
			erro={erroAno}
			ajuda="Anos passados também entram, para registrar quem já ganhou."
		/>
		{#if anterior !== null}
			<label class="copiar">
				<input type="checkbox" bind:checked={copiar} />
				<span>Copiar as categorias de {anterior}</span>
			</label>
		{/if}
		{#if erroCriar}
			<p class="erro" role="alert">{erroCriar}</p>
		{/if}
		<Botao tipo="submit" largura="cheia" carregando={criando}>Criar</Botao>
	</form>
</Gaveta>

<style>
	.edicoes {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.edicao {
		display: flex;
		align-items: center;
		gap: var(--esp-4);
		min-height: 72px;
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg, 14px);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		text-decoration: none;
	}

	.edicao:hover {
		border-color: color-mix(in srgb, var(--mod-hall) 55%, var(--cor-linha));
	}

	.edicao:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	/* O ano é o que a pessoa procura na lista: grande, no dourado do Hall. */
	.ano {
		flex: none;
		font-family: var(--fonte-titulo);
		font-size: 1.75rem;
		font-weight: 700;
		letter-spacing: -0.02em;
		font-variant-numeric: tabular-nums;
		color: var(--mod-hall);
	}

	.resumo {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-1) var(--esp-3);
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.falta {
		color: var(--cor-texto);
		font-weight: 600;
	}

	.tema-pill {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 2px 8px;
		border-radius: 999px;
		border: 1px solid color-mix(in srgb, var(--mod-hall) 35%, var(--cor-linha));
		background: color-mix(in srgb, var(--mod-hall) 10%, var(--cor-superficie-2));
		color: var(--cor-texto);
		font-size: 12px;
		font-weight: 600;
	}

	.tema-dots {
		display: inline-flex;
		align-items: center;
		gap: 2px;
	}

	.tema-dots span {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		border: 1px solid rgba(255, 255, 255, 0.28);
	}

	.edicao :global(svg:last-child) {
		flex: none;
		color: var(--cor-texto-3);
	}

	.criar {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.copiar {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-height: var(--toque-min);
		font-weight: 600;
		color: var(--cor-texto);
		cursor: pointer;
	}

	.copiar input {
		width: 20px;
		height: 20px;
		flex: none;
	}

	.erro {
		margin: 0;
		font-size: var(--texto-sm);
		color: var(--cor-erro);
	}
</style>
