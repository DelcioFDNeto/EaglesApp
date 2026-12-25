<script module lang="ts">
	// O Início baixa uma coisa só: o cartão, com o que decide se ele aparece.
	export { prepararChegada } from './preparo';
</script>

<script lang="ts">
	import { tick, untrack } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import AvatarFoto from '$ui/AvatarFoto.svelte';
	import BarraProgresso from '$ui/BarraProgresso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Icone, { type NomeIcone } from '$ui/Icone.svelte';
	import { ligarAlertas } from '$lib/alertas/aparelho';
	import { instalacao } from '$lib/alertas/instalacao.svelte';
	import { lembretesChegam } from '$lib/alertas/oferta';
	import PassosNoIphone from '$lib/alertas/PassosNoIphone.svelte';
	import Emblema from '$lib/emblemas/Emblema.svelte';
	import { emblemas } from '$lib/emblemas/estado.svelte';
	import { FORMATOS_DA_FOTO } from '$lib/foto/de-perfil';
	import FolhaDaFoto from '$lib/foto/FolhaDaFoto.svelte';
	import { tour } from '$lib/tour/estado.svelte';
	import { movimentoReduzido } from '$lib/transicoes';
	import { dispensarChegada, type Preparo } from './preparo';
	import {
		depoisDaRecusa,
		emblemasGanhosAqui,
		passosDaChegada,
		valeEmblema,
		type Chegada,
		type ChavePasso
	} from './regras';

	/**
	 * Primeiros passos de quem acabou de criar o acesso. Cada linha é o próprio botão, e o que não dá
	 * para fazer neste aparelho não aparece.
	 */
	let {
		chegada,
		preparo,
		pessoaId,
		nome,
		acessoCriado = false,
		encontro = undefined,
		aoColocarFoto
	}: {
		chegada: Chegada;
		preparo: Preparo;
		pessoaId: string;
		nome: string;
		/** A pessoa acabou de aceitar o convite. */
		acessoCriado?: boolean;
		/** O cartão do próximo encontro, onde ela responde. */
		encontro?: HTMLElement;
		aoColocarFoto: () => void;
	} = $props();

	const id = $props.id();
	const { aparelho, pessoa } = untrack(() => preparo);

	const TEXTOS: Record<ChavePasso, { titulo: string; texto: string; icone: NomeIcone }> = {
		resposta: {
			titulo: 'Dizer se vai ao próximo encontro',
			texto: 'Responda no cartão acima, com um toque.',
			icone: 'calendario'
		},
		foto: {
			titulo: 'Colocar sua foto',
			texto: 'Ela ajuda a reconhecer você nos encontros.',
			icone: 'perfil'
		},
		instalar: {
			titulo: aparelho.iphone
				? 'Deixar o Eagles na tela de início'
				: 'Instalar o Eagles neste aparelho',
			texto:
				aparelho.iphone && lembretesChegam(pessoa)
					? 'Neste aparelho, os lembretes só chegam assim.'
					: 'Ele abre pelo ícone, sem a barra do navegador.',
			icone: 'baixar'
		},
		alertas: {
			titulo: 'Receber os lembretes neste aparelho',
			texto: 'O Eagles avisa antes do encontro, mesmo com o app fechado.',
			icone: 'sino'
		}
	};

	let fazendo = $state<ChavePasso | null>(null);
	/** Feitos agora, neste cartão. */
	let feitos = $state<ChavePasso[]>([]);
	/** O navegador recusou: o passo sai da lista, e uma frase diz onde ele fica. */
	let recusados = $state<ChavePasso[]>([]);
	let erro = $state<{ chave: ChavePasso; texto: string } | null>(null);
	let foto = $state<string | null>(null);
	let folhaDaFoto = $state<FolhaDaFoto>();
	let passosAbertos = $state(false);

	const passos = $derived(
		passosDaChegada(
			chegada,
			aparelho,
			pessoa,
			// Durante a pergunta do navegador, e depois do sim, o convite dele já foi gasto.
			instalacao.comUmToque || fazendo === 'instalar' || feitos.includes('instalar')
		)
			.filter((p) => !recusados.includes(p.chave))
			.map((p) => ({ ...p, feito: p.feito || feitos.includes(p.chave) }))
	);
	const faltam = $derived(passos.filter((p) => !p.feito).map((p) => p.chave));
	const contagem = $derived(`${passos.length - faltam.length} de ${passos.length}`);

	const valem = $derived(chegada.emblemas ?? {});
	/** Os que ganham cor aqui pousam; os de antes já chegam coloridos. */
	const deAntes = untrack(() => passos.filter((p) => p.feito).map((p) => p.chave));

	/** Como terminou: a frase fica no lugar do cartão. */
	let desfecho = $state<'completo' | 'depois' | 'recusado' | null>(null);
	let titulo = $state<HTMLElement>();
	let frase = $state<HTMLElement>();

	$effect(() => {
		if (!desfecho) return emblemas.naTela(emblemasGanhosAqui(passos, valem));
	});

	async function encerrar(como: typeof desfecho, levarFoco: boolean) {
		desfecho = como;
		dispensarChegada(pessoaId, [...recusados, ...faltam]);
		if (como === 'completo') emblemas.fez('chegada');
		if (!levarFoco) return;
		await tick();
		frase?.focus();
	}

	// O último passo também vem de fora: a resposta no cartão do encontro, ou o Menu. O foco fica lá.
	$effect(() => {
		if (faltam.length === 0 && !desfecho) untrack(() => encerrar('completo', false));
	});

	/** O botão tocado deixou de existir: o foco vai para o que mudou. */
	async function concluir(chave: ChavePasso) {
		feitos.push(chave);
		if (faltam.length === 0) return encerrar('completo', true);
		await tick();
		titulo?.focus({ preventScroll: true });
	}

	async function recusar(chave: ChavePasso) {
		recusados.push(chave);
		if (faltam.length === 0) return encerrar('recusado', true);
		await tick();
		frase?.focus();
	}

	/** Uma coisa por vez. */
	async function tentar(chave: ChavePasso, acao: () => Promise<void>) {
		if (fazendo) return;
		fazendo = chave;
		erro = null;
		try {
			await acao();
		} catch (e) {
			erro = { chave, texto: e instanceof Error ? e.message : 'Não deu certo. Tente de novo.' };
		} finally {
			fazendo = null;
		}
	}

	function irAoEncontro() {
		encontro?.scrollIntoView({
			behavior: movimentoReduzido() ? 'auto' : 'smooth',
			block: 'center'
		});
		encontro?.querySelector<HTMLElement>('button, a')?.focus({ preventScroll: true });
	}

	function colocarFoto(e: Event) {
		const campo = e.currentTarget as HTMLInputElement;
		const arquivo = campo.files?.[0];
		campo.value = '';
		if (!arquivo) return;
		const problema = folhaDaFoto!.abrir(arquivo);
		erro = problema ? { chave: 'foto', texto: problema } : null;
	}

	async function fotoNoPerfil(url: string) {
		foto = url;
		aoColocarFoto();
		await concluir('foto');
	}

	function instalar() {
		if (!instalacao.comUmToque) {
			passosAbertos = !passosAbertos;
			return;
		}
		void tentar('instalar', async () => {
			await ((await instalacao.instalar()) ? concluir('instalar') : recusar('instalar'));
		});
	}

	function ligar() {
		void tentar('alertas', async () => {
			const como = await ligarAlertas(pessoa!.chave!);
			await (como === 'ligado' ? concluir('alertas') : recusar('alertas'));
		});
	}
</script>

{#snippet conteudo(chave: ChavePasso)}
	{@const emblema = valem[chave]}
	<span class="marcador" aria-hidden="true"></span>
	<span class="texto">
		<strong>{TEXTOS[chave].titulo}</strong>
		<span>{TEXTOS[chave].texto}</span>
		{#if emblema}<span class="visualmente-oculto">Vale o emblema {emblema.nome}.</span>{/if}
	</span>
	{#if fazendo === chave}
		<span class="giro" aria-hidden="true"></span>
	{:else if emblema}
		<span class="por-ganhar"><Emblema {emblema} tamanho={40} apagado /></span>
	{:else}
		<Icone nome={TEXTOS[chave].icone} tamanho={18} class="icone-do-passo" />
	{/if}
{/snippet}

{#snippet recusa()}
	{#if recusados.at(-1) === 'alertas'}
		O navegador bloqueou os alertas do Eagles. Para receber, libere nas configurações dele e ative
		em
		<a href="/notificacoes#alertas">Notificações</a>.
	{:else}
		Tudo bem. “Instalar o app” fica no Menu.
	{/if}
{/snippet}

{#if desfecho}
	<p class="frase" tabindex="-1" bind:this={frase}>
		{#if desfecho === 'completo'}
			<Icone nome="check" tamanho={18} class="visto-da-chegada" /> Primeiros passos completos.
		{:else if desfecho === 'recusado'}
			{@render recusa()}
		{:else}
			{depoisDaRecusa(faltam)}
		{/if}
	</p>
{:else}
	<section class="chegada surgir" aria-labelledby="{id}-titulo">
		<div class="topo">
			{#if acessoCriado}
				<p class="acesso">
					<Icone nome="check" tamanho={16} class="visto-da-chegada" /> Acesso criado, {nome}.
				</p>
			{/if}
			<div class="cabecalho">
				<h2 id="{id}-titulo" aria-describedby="{id}-contagem" tabindex="-1" bind:this={titulo}>
					Primeiros passos
				</h2>
				<span id="{id}-contagem" class="contagem tabular">{contagem}</span>
			</div>
			{#if valeEmblema(passos, valem)}<p class="vale">{valeEmblema(passos, valem)}</p>{/if}
			<BarraProgresso
				valor={passos.length - faltam.length}
				maximo={passos.length}
				rotulo="Progresso dos primeiros passos"
				textoValor={contagem}
				altura="fina"
			/>
		</div>

		<ol>
			{#each passos as { chave, feito } (chave)}
				{@const emblema = valem[chave]}
				<li class:feito class:atual={chave === faltam[0]}>
					{#if feito}
						<div class="linha">
							<span class="marcador" aria-hidden="true"><Icone nome="check" tamanho={13} /></span>
							<span class="texto">
								<strong>{TEXTOS[chave].titulo}</strong>
								<span>{emblema ? `Emblema “${emblema.nome}” ganho` : 'Feito'}</span>
							</span>
							{#if chave === 'foto' && foto}
								<AvatarFoto src={foto} {nome} tamanho={40} />
							{/if}
							{#if emblema}
								<span class:pousar={!deAntes.includes(chave)}>
									<Emblema {emblema} tamanho={40} />
								</span>
							{/if}
						</div>
					{:else if chave === 'foto'}
						<label class="linha acao">
							<input
								type="file"
								class="visualmente-oculto"
								accept={FORMATOS_DA_FOTO}
								aria-disabled={fazendo !== null || undefined}
								onclick={(e) => fazendo && e.preventDefault()}
								onchange={colocarFoto}
							/>
							{@render conteudo(chave)}
						</label>
					{:else}
						<button
							type="button"
							class="linha acao"
							aria-disabled={fazendo !== null || undefined}
							aria-expanded={chave === 'instalar' && aparelho.iphone ? passosAbertos : undefined}
							onclick={chave === 'resposta'
								? irAoEncontro
								: chave === 'instalar'
									? instalar
									: ligar}
						>
							{@render conteudo(chave)}
						</button>
						{#if chave === 'instalar' && passosAbertos}
							<div class="detalhe"><PassosNoIphone /></div>
						{/if}
					{/if}
					{#if erro?.chave === chave}
						<div class="detalhe">
							<Aviso tom="erro">
								{erro.texto}
								{#if chave === 'foto'}<a href="/perfil">Tentar pelo perfil</a>{/if}
							</Aviso>
						</div>
					{/if}
				</li>
			{/each}
		</ol>

		{#if recusados.length > 0}
			<p class="frase recusa" tabindex="-1" bind:this={frase}>{@render recusa()}</p>
		{:else if valem.completo}
			<p class="linha premio">
				<span class="texto">
					<span>
						Com todos feitos, você ganha o emblema <b>{valem.completo.nome}</b>.
					</span>
				</span>
				<span class="por-ganhar"><Emblema emblema={valem.completo} tamanho={40} apagado /></span>
			</p>
		{/if}

		<div class="pe">
			<Botao variante="secundario" onclick={() => tour.iniciar({ curto: true })}>
				<Icone nome="bussola" tamanho={16} /> Tour rápido
			</Botao>
			<Botao
				variante="texto"
				desabilitado={fazendo !== null}
				onclick={() => encerrar('depois', true)}
			>
				Agora não
			</Botao>
		</div>
	</section>
{/if}

<FolhaDaFoto bind:this={folhaDaFoto} aoEnviar={fotoNoPerfil} />

<style>
	.chegada {
		display: flex;
		flex-direction: column;
		border: 1px solid var(--cor-marca-borda);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		overflow: hidden;
	}

	.topo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding: var(--esp-4);
	}

	.acesso {
		font-weight: 700;
	}

	.cabecalho {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	h2 {
		font-size: var(--texto-lg);
	}

	.contagem {
		font-size: var(--texto-xs);
		font-weight: 700;
		color: var(--cor-texto-2);
	}

	.vale {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	ol {
		list-style: none;
		padding: 0;
	}

	li {
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.linha {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		width: 100%;
		min-height: 54px;
		padding: var(--esp-3) var(--esp-4);
		border: 0;
		background: none;
		color: var(--cor-texto);
		font: inherit;
		text-align: left;
	}

	.acao {
		position: relative;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			opacity var(--transicao);
	}

	.acao:active {
		background: var(--cor-superficie-2);
	}

	.acao:focus-visible,
	.acao:has(:focus-visible) {
		outline: 2px solid var(--cor-foco);
		outline-offset: -2px;
	}

	@media (hover: hover) and (pointer: fine) {
		.acao:hover {
			background: var(--cor-superficie-2);
		}
	}

	.marcador {
		flex: none;
		display: grid;
		place-items: center;
		width: 22px;
		height: 22px;
		border-radius: var(--raio-cheio);
		border: 2px solid var(--cor-linha-forte);
	}

	.feito .marcador {
		border-color: var(--cor-sucesso);
		background: var(--cor-sucesso);
		color: var(--cor-superficie);
	}

	.atual .marcador {
		border-color: var(--cor-marca);
	}

	.texto {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.texto strong {
		font-size: var(--texto-sm);
		font-weight: 700;
	}

	.atual .texto strong {
		color: var(--cor-marca);
	}

	.feito .texto strong {
		font-weight: 600;
		color: var(--cor-texto-2);
		text-decoration: line-through;
		text-decoration-color: var(--cor-linha-forte);
	}

	.texto span {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
		text-wrap: pretty;
	}

	.acao :global(.icone-do-passo),
	.por-ganhar {
		flex: none;
		color: var(--cor-texto-3);
	}

	.premio {
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.giro {
		flex: none;
		width: 18px;
		height: 18px;
		border: 2px solid var(--cor-marca);
		border-top-color: transparent;
		border-radius: 50%;
		animation: girar 650ms linear infinite;
	}

	@keyframes girar {
		to {
			transform: rotate(360deg);
		}
	}

	.detalhe {
		padding: 0 var(--esp-4) var(--esp-4);
	}

	.pe {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
		padding: var(--esp-3) var(--esp-4);
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.frase {
		padding-inline: var(--esp-1);
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		text-wrap: pretty;
	}

	.recusa {
		padding: var(--esp-3) var(--esp-4);
		border-top: 1px solid var(--cor-linha-sutil);
	}

	/* O foco vem para cá só para o leitor de tela ler o que mudou: não é um controle. */
	.frase:focus,
	h2:focus {
		outline: none;
	}

	.acesso :global(.visto-da-chegada),
	.frase :global(.visto-da-chegada) {
		display: inline-block;
		vertical-align: -0.2em;
		color: var(--cor-sucesso);
	}

	@media (prefers-reduced-motion: reduce) {
		.giro {
			animation: none;
		}
	}
</style>
