<script lang="ts">
	import { onMount, tick, type Component } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { toasts } from '$lib/toasts.svelte';
	import { movimentoReduzido } from '$lib/transicoes';
	import type { LiderApi, MuralApi } from '$shared/hall/tipos';
	import { ErroHall, buscarMural, salvarLider } from '../api';
	import { visualHall } from '../visual.svelte';
	import { resumoDoMural } from './eras';
	import { entradaDe } from './formulario';
	import Mural from './Mural.svelte';
	import RetratoAberto from './RetratoAberto.svelte';

	/**
	 * A aba Líderes do Hall da Fama: o mural, o retrato de perto e, para quem cuida do Hall, o
	 * cadastro (que só baixa quando alguém o abre) e a lista dos escondidos.
	 */
	const calmo = movimentoReduzido();
	const FALHA = 'Não foi possível carregar. Tente de novo.';

	let mural = $state.raw<MuralApi | null>(null);
	let erro = $state<string | null>(null);
	/** O servidor ainda não conhece o mural: o app foi publicado antes dele. */
	let porVir = $state(false);
	let raiz: HTMLElement | undefined = $state();

	const inclinacao = $derived(visualHall.config.efeitos3d.inclinacaoMax);
	const podeGerenciar = $derived(mural?.podeGerenciar ?? false);
	const jaNoMural = $derived(
		new Set(
			[...(mural?.lideres ?? []), ...(mural?.ocultos ?? [])].flatMap((l) =>
				l.edicao?.pessoaId ? [l.edicao.pessoaId] : []
			)
		)
	);

	async function carregar() {
		erro = null;
		try {
			mural = await buscarMural();
			porVir = false;
		} catch (e) {
			porVir = e instanceof ErroHall && e.status === 404;
			if (!porVir) erro = e instanceof ErroHall ? e.message : FALHA;
		}
	}

	onMount(carregar);

	// --- O retrato de perto -----------------------------------------------------------------

	let aberto = $state.raw<{ chave: string; origem: HTMLElement } | null>(null);

	// --- O cadastro ---------------------------------------------------------------------------

	let Ficha = $state.raw<Component<any> | null>(null);
	let fichaAberta = $state(false);
	let baixandoFicha = $state(false);
	let emEdicao = $state.raw<{ lider: LiderApi | null; naHistoria: boolean }>({
		lider: null,
		naHistoria: false
	});

	async function abrirFicha(lider: LiderApi | null, naHistoria = false) {
		if (baixandoFicha) return;
		baixandoFicha = true;
		try {
			Ficha ??= (await import('./FichaDoLider.svelte')).default;
			aberto = null;
			emEdicao = { lider, naHistoria };
			await tick();
			fichaAberta = true;
		} catch {
			toasts.erro('Não foi possível abrir. Confira a internet e tente de novo.');
		} finally {
			baixandoFicha = false;
		}
	}

	/** Depois de guardar: mostra o mural novo e leva até o retrato, que acende ao chegar. */
	async function depoisDeMudar(chave: string | null, aviso: string) {
		await carregar();
		if (erro) {
			toasts.aviso('Está guardado, mas o mural não atualizou. Abra o Hall de novo para ver.');
			return;
		}
		toasts.sucesso(aviso);
		if (!chave) return;
		await tick();
		raiz
			?.querySelector(`[data-lider="${CSS.escape(chave)}"]`)
			?.scrollIntoView({ block: 'center', behavior: calmo ? 'auto' : 'smooth' });
	}

	let mostrando = $state<string | null>(null);
	async function mostrarDeNovo(l: LiderApi) {
		if (mostrando) return;
		mostrando = l.chave;
		try {
			await salvarLider(entradaDe(l), l.edicao?.id);
			await depoisDeMudar(l.chave, `${l.nome} voltou ao mural.`);
		} catch (e) {
			toasts.erro(e instanceof ErroHall ? e.message : 'Não foi possível mostrar. Tente de novo.');
		} finally {
			mostrando = null;
		}
	}
</script>

{#snippet botaoAcrescentar()}
	<Botao carregando={baixandoFicha} onclick={() => abrirFicha(null)}>Acrescentar líder</Botao>
{/snippet}

<div class="lideres" bind:this={raiz}>
	{#if erro && !mural}
		<Aviso tom="erro">{erro}</Aviso>
		<div><Botao variante="secundario" onclick={carregar}>Tentar de novo</Botao></div>
	{:else if porVir}
		<Vazio
			aguia="asas"
			titulo="O mural está a caminho"
			descricao="Ele aparece aqui na próxima atualização do Eagles."
		/>
	{:else if !mural}
		<Esqueleto variante="cartoes" rotulo="Carregando o mural" />
	{:else if mural.lideres.length === 0}
		<Vazio
			aguia={podeGerenciar ? 'mergulho' : 'asas'}
			titulo="O mural ainda está vazio"
			descricao={podeGerenciar
				? 'Quem recebe um mandato na tela Liderança entra sozinho. Quem veio antes do app, você acrescenta aqui.'
				: 'Quem lidera a equipe, e quem já liderou, aparece aqui.'}
			acao={podeGerenciar ? botaoAcrescentar : undefined}
		/>
	{:else}
		<div class="barra">
			<span class="resumo">{resumoDoMural(mural.lideres)}</span>
			{#if podeGerenciar}{@render botaoAcrescentar()}{/if}
		</div>
		<Mural
			lideres={mural.lideres}
			{calmo}
			aoAbrir={(chave, origem) => (aberto = { chave, origem })}
			aoAcrescentar={podeGerenciar ? () => abrirFicha(null) : undefined}
		/>
	{/if}

	{#if mural && podeGerenciar && mural.ocultos.length > 0}
		<details class="ocultos">
			<summary>Escondidos do mural ({mural.ocultos.length})</summary>
			<ul>
				{#each mural.ocultos as l (l.chave)}
					<li>
						<span>{l.nome}</span>
						<Botao
							variante="secundario"
							tamanho="compacto"
							carregando={mostrando === l.chave}
							aria-label="Mostrar {l.nome} no mural"
							onclick={() => mostrarDeNovo(l)}
						>
							<Icone nome="olho" tamanho={16} /> Mostrar
						</Botao>
					</li>
				{/each}
			</ul>
		</details>
	{/if}
</div>

{#if aberto && mural}
	<RetratoAberto
		lideres={mural.lideres}
		inicial={aberto.chave}
		origem={aberto.origem}
		{calmo}
		{inclinacao}
		aoEditar={podeGerenciar ? (l) => abrirFicha(l, !l.frase && !l.legado) : undefined}
		aoFechar={() => (aberto = null)}
	/>
{/if}

{#if Ficha}
	<Ficha
		bind:aberta={fichaAberta}
		lider={emEdicao.lider}
		naHistoria={emEdicao.naHistoria}
		{jaNoMural}
		aoMudar={depoisDeMudar}
	/>
{/if}

<style>
	.lideres {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.barra {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
	}

	.resumo {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	.ocultos {
		border-top: 1px solid var(--cor-linha);
	}

	summary {
		min-height: var(--toque-min);
		padding-block: var(--esp-3);
		color: var(--cor-texto-2);
		font-weight: 600;
		cursor: pointer;
	}

	.ocultos ul {
		display: grid;
		gap: var(--esp-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.ocultos li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
	}

	.ocultos li span {
		min-width: 0;
		overflow-wrap: anywhere;
	}
</style>
