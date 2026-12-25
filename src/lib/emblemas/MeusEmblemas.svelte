<!--
	Os emblemas da própria pessoa e os que ela ainda pode ganhar. Cada um abre com o como e o quando,
	e é ali que ela escolhe os da carta.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Gaveta from '$ui/Gaveta.svelte';
	import Interruptor from '$ui/Interruptor.svelte';
	import { api } from '$lib/api';
	import { chegarPeloLink } from '$lib/ir-para-secao';
	import { pedir } from '$lib/pedir';
	import { tour } from '$lib/tour/estado.svelte';
	import {
		MAX_NA_CARTA,
		type Emblema as Dados,
		type EmblemaGanho,
		type EmblemaPorGanhar,
		type MeusEmblemas
	} from '$shared/emblemas';
	import Detalhe from './Detalhe.svelte';
	import Emblema from './Emblema.svelte';
	import Grade from './Grade.svelte';
	import { emblemas } from './estado.svelte';
	import { ondeGanhar } from './onde-ganhar';

	let {
		aoMudarACarta,
		aoEditar
	}: {
		aoMudarACarta: (naCarta: Dados[]) => void;
		/** Abre a edição do perfil neste campo. */
		aoEditar: (campo: string) => void;
	} = $props();

	const ROTA = '/api/pessoas/me/emblemas';

	let meus = $state.raw<MeusEmblemas | null>(null);
	let erroDaLista = $state('');
	let aberta = $state(false);
	let escolhido = $state.raw<EmblemaGanho | EmblemaPorGanhar | null>(null);
	let salvando = $state(false);
	let erro = $state('');

	async function carregar() {
		erroDaLista = '';
		try {
			meus = await pedir<MeusEmblemas>(api.get(ROTA), 'Não foi possível carregar os emblemas.');
			// Quem ainda não escolheu mostra os mais recentes: o que chegou agora entra na carta.
			aoMudarACarta(daCarta);
		} catch (e) {
			if (!meus) erroDaLista = (e as Error).message;
		}
	}
	$effect(() => {
		void emblemas.ganhos;
		untrack(carregar);
	});

	const ganho = $derived(escolhido && 'daLideranca' in escolhido ? escolhido : null);
	const porGanhar = $derived(escolhido && 'regra' in escolhido ? escolhido : null);
	const onde = $derived(ondeGanhar(porGanhar?.regra ?? null));
	const daCarta = $derived(
		(meus?.naCarta ?? []).flatMap((id) => meus!.ganhos.find((g) => g.id === id) ?? [])
	);
	const estaNaCarta = $derived(daCarta.some((e) => e.id === ganho?.id));
	const cartaCheia = $derived(!estaNaCarta && daCarta.length >= MAX_NA_CARTA);

	function abrir(emblema: EmblemaGanho | EmblemaPorGanhar) {
		escolhido = emblema;
		erro = '';
		aberta = true;
	}

	async function guardar(nova: Dados[]) {
		if (!meus || salvando) return;
		const naCarta = nova.map((e) => e.id);
		salvando = true;
		erro = '';
		try {
			await pedir(api.put(ROTA, { naCarta }), 'Não foi possível mudar a carta.');
			meus = { ...meus, naCarta };
			aoMudarACarta(nova);
		} catch (e) {
			erro = (e as Error).message;
		} finally {
			salvando = false;
		}
	}

	function alternar() {
		const outros = daCarta.filter((e) => e.id !== ganho!.id);
		void guardar(estaNaCarta ? outros : [...outros, ganho!]);
	}

	const trocar = (sai: Dados) => guardar(daCarta.map((e) => (e.id === sai.id ? ganho! : e)));
</script>

{#if meus}
	<section id="emblemas" aria-labelledby="titulo-emblemas" {@attach chegarPeloLink}>
		<div class="cabecalho">
			<h2 id="titulo-emblemas" tabindex="-1">Seus emblemas</h2>
			<p class="sub">
				{#if meus.ganhos.length > 0}
					Só você e a liderança veem. Toque em um para colocar na sua carta.
				{:else}
					O primeiro que você ganhar aparece aqui e na sua carta.
				{/if}
			</p>
		</div>
		{#if meus.ganhos.length > 0}
			<Grade emblemas={meus.ganhos} rotulo="Seus emblemas" aoEscolher={abrir} />
		{/if}
		{#if meus.porGanhar.length > 0}
			<div class="cabecalho">
				<h3>Para ganhar</h3>
				<p class="sub">Toque em um para ver como.</p>
			</div>
			<Grade emblemas={meus.porGanhar} rotulo="Para ganhar" apagados aoEscolher={abrir} />
		{/if}
	</section>
{:else if erroDaLista}
	<Aviso tom="erro">
		{erroDaLista}
		<Botao variante="texto" tamanho="compacto" onclick={carregar}>Tentar de novo</Botao>
	</Aviso>
{/if}

<Gaveta bind:aberta titulo={escolhido?.nome ?? ''}>
	{#if escolhido}
		<div class="folha">
			<Detalhe emblema={escolhido} apagado={!ganho} />
			{#if ganho && cartaCheia}
				<div class="troca">
					<p>Sua carta já tem três. Toque no que sai para colocar este no lugar.</p>
					<div>
						{#each daCarta as sai (sai.id)}
							<button
								type="button"
								class="tato"
								aria-label="Trocar {sai.nome} por {ganho.nome}"
								aria-disabled={salvando || undefined}
								onclick={() => trocar(sai)}
							>
								<Emblema emblema={sai} tamanho={56} />
							</button>
						{/each}
					</div>
				</div>
			{:else if ganho}
				<div class="na-carta">
					<Interruptor
						ligado={estaNaCarta}
						ocupado={salvando}
						rotulo="Mostrar na minha carta"
						onclick={alternar}
					/>
				</div>
			{:else if onde && 'href' in onde}
				<Botao href={onde.href} largura="cheia">{onde.rotulo}</Botao>
			{:else if onde}
				<Botao
					largura="cheia"
					onclick={() => {
						aberta = false;
						if ('campo' in onde) aoEditar(onde.campo);
						else void tour.iniciar({ curto: true });
					}}
				>
					{onde.rotulo}
				</Botao>
			{:else if porGanhar && !porGanhar.regra}
				<p class="sub">Quem entrega este é a liderança.</p>
			{/if}
			{#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}
		</div>
	{/if}
</Gaveta>

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		/* Abaixo da barra do topo, no celular. */
		scroll-margin-top: calc(56px + var(--esp-2));
	}

	.cabecalho {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	h2 {
		font-size: var(--texto-lg);
	}

	h2:focus {
		outline: none;
	}

	h3 {
		font-size: var(--texto-base);
	}

	.sub {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		text-wrap: pretty;
	}

	.folha {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.folha .sub {
		text-align: center;
	}

	.na-carta {
		display: flex;
		justify-content: center;
	}

	.troca {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--esp-3);
		padding-top: var(--esp-4);
		border-top: 1px solid var(--cor-linha-sutil);
		text-align: center;
	}

	.troca p {
		max-width: 36ch;
		text-wrap: pretty;
	}

	.troca div {
		display: flex;
		gap: var(--esp-3);
	}

	.troca button {
		padding: var(--esp-2);
		border: 0;
		border-radius: var(--raio);
		background: none;
		cursor: pointer;
	}

	@media (hover: hover) and (pointer: fine) {
		.troca button:hover {
			background: var(--cor-superficie-2);
		}
	}
</style>
