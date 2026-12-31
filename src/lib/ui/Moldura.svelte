<script lang="ts">
	import type { Snippet } from 'svelte';
	import { onMount, tick, untrack } from 'svelte';
	import { page } from '$app/state';
	import { afterNavigate, goto } from '$app/navigation';
	import Marca from './Marca.svelte';
	import Icone from './Icone.svelte';
	import Esqueleto from './Esqueleto.svelte';
	import Gaveta from './Gaveta.svelte';
	import MenuLateral from './nav/MenuLateral.svelte';
	import BarraInferior from './nav/BarraInferior.svelte';
	import { quandoParar } from './quando-parar';
	import BotaoAssistente from '$lib/assistente/BotaoAssistente.svelte';
	import { painel } from '$lib/assistente/estado-painel.svelte';
	import { rotaDaTrocaDeSenha } from '$lib/destino';
	import { ouvirVolta } from '$lib/mudancas';
	import { estaAtivo, itensBarraInferior, itensNavegacao } from '$lib/navegacao';
	import { recentes } from '$lib/recentes.svelte';
	import { sessao } from '$lib/sessao.svelte';
	import { tema } from '$lib/tema.svelte';
	import { toasts } from '$lib/toasts.svelte';
	import { tour } from '$lib/tour/estado.svelte';
	import { comTransicao, trocarTemaComRevelacao } from '$lib/transicoes';
	import { iniciais } from '$shared/nome';

	/**
	 * Moldura das telas com sessão: menu lateral no desktop; faixa da marca,
	 * barra inferior e o "Menu" (grade de módulos numa gaveta) no celular.
	 */
	let { children }: { children: Snippet } = $props();

	const CHAVE_RECOLHIDA = 'eagles:menu-recolhido';

	let saindo = $state(false);
	let paletaAberta = $state(false);
	let gavetaAberta = $state(false);
	let recolhida = $state(
		typeof localStorage !== 'undefined' && localStorage.getItem(CHAVE_RECOLHIDA) === '1'
	);

	const itens = $derived(itensNavegacao(sessao.dados?.permissoes ?? []));
	const naBarra = $derived(itensBarraInferior(itens));
	const caminho = $derived(page.url.pathname);
	const naoLidas = $derived(sessao.notificacoesNaoLidas);
	const pendencias = $derived(sessao.dados?.pendencias ?? null);
	const proximoEvento = $derived(sessao.dados?.proximoEvento ?? null);
	const trocarSenha = $derived(sessao.dados?.trocarSenha === true && caminho !== '/conta/senha');

	// Na tela do Assistente a conversa já está aberta; no tour, o canto é do cartão dele.
	const comAssistente = $derived(
		sessao.dados?.assistente === true &&
			!sessao.dados.trocarSenha &&
			!tour.ativo &&
			!estaAtivo(caminho, '/assistente')
	);
	const TelaPainel = $derived(comAssistente ? painel.tela : null);

	const menuAtivo = $derived(
		caminho === '/menu' ||
			gavetaAberta ||
			(!naBarra.some((i) => estaAtivo(caminho, i.href)) &&
				itens.some((i) => estaAtivo(caminho, i.href)))
	);

	const rotuloSino = $derived(
		naoLidas > 0
			? `Notificações (${naoLidas} não ${naoLidas === 1 ? 'lida' : 'lidas'})`
			: 'Notificações'
	);

	const letras = $derived(iniciais(sessao.dados?.nome ?? ''));

	// --- Visitados recentemente -------------------------------------------
	// O título de um detalhe chega depois dos dados ("Pessoa" → "Ana Souza"):
	// registra na navegação e de novo quando o <title> muda.
	let caminhoRecente: string | null = null;
	let tituloRecente = '';

	function registrarRecente() {
		// O tour abre muitas telas: não são visitas da pessoa.
		if (!sessao.dados || tour.ativo) return;
		if (!caminhoRecente || caminhoRecente !== location.pathname) return;
		if (document.title === tituloRecente) return;
		if (recentes.registrar(caminhoRecente, document.title, itens)) {
			tituloRecente = document.title;
		}
	}

	$effect(() => {
		if (sessao.dados) {
			caminhoRecente ??= location.pathname;
			registrarRecente();
		}
	});

	$effect(() => {
		if (trocarSenha) {
			goto(rotaDaTrocaDeSenha(caminho + page.url.search), { replaceState: true });
		}
	});

	onMount(() => {
		sessao.carregar();
		// No computador, o menu fica ao lado.
		if (!matchMedia('(min-width: 960px)').matches) {
			quandoParar(() => void baixarMapa().catch(() => {}));
		}
		const obs = new MutationObserver(registrarRecente);
		obs.observe(document.head, { subtree: true, childList: true, characterData: true });
		// Aqui, e não no layout: sem sessão não há o que atualizar, e a recusa levaria quem preenche a
		// ficha de cadastro para a entrada.
		const pararDeOuvir = ouvirVolta();
		return () => {
			obs.disconnect();
			pararDeOuvir();
		};
	});

	// A tela do tour chega na primeira abertura (estado.svelte.ts), fora do JS inicial, e só
	// existe enquanto ele está aberto.
	const TelaTour = $derived(tour.tela);
	// O tour mostra o menu com os nomes; depois, ele volta a ficar como a pessoa deixou.
	let recolhidaAntesDoTour: boolean | null = null;
	$effect(() => {
		const ativo = tour.ativo;
		const solicitar = tour.menuMovelSolicitado;
		if (ativo) {
			if (recolhidaAntesDoTour === null) {
				recolhidaAntesDoTour = untrack(() => recolhida);
				recolhida = false;
				paletaAberta = false;
			}
			gavetaAberta = solicitar;
			if (solicitar) void baixarMapa().catch(() => {});
		} else if (recolhidaAntesDoTour !== null) {
			recolhida = recolhidaAntesDoTour;
			recolhidaAntesDoTour = null;
			gavetaAberta = false;
		}
	});

	afterNavigate(({ to }) => {
		if (!tour.ativo || !tour.menuMovelSolicitado) {
			gavetaAberta = false;
		}
		paletaAberta = false;
		painel.aberto = false;
		caminhoRecente = to?.url.pathname ?? null;
		tituloRecente = '';
		tick().then(registrarRecente);
	});

	// --- Menu recolhido ----------------------------------------------------
	function alternarMenu(animar: boolean) {
		comTransicao(
			'menu',
			async () => {
				recolhida = !recolhida;
				localStorage.setItem(CHAVE_RECOLHIDA, recolhida ? '1' : '0');
				await tick();
			},
			{ animar }
		);
	}

	function editavel(alvo: EventTarget | null): boolean {
		const el = alvo as HTMLElement | null;
		return Boolean(
			el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName ?? ''))
		);
	}

	// --- Menu do celular ----------------------------------------------------
	// Fora do JS inicial (RNF-03): baixa logo depois da abertura, antes do primeiro toque.
	let TelaMapa = $state.raw<typeof import('./nav/MapaModulos.svelte').default | null>(null);
	const baixarMapa = async () => {
		TelaMapa ??= (await import('./nav/MapaModulos.svelte')).default;
	};

	// --- Busca rápida -------------------------------------------------------
	// Só o computador a abre: baixa na primeira vez, fora do JS inicial (RNF-03).
	let TelaPaleta = $state.raw<typeof import('./PaletaComandos.svelte').default | null>(null);

	async function alternarPaleta() {
		try {
			TelaPaleta ??= (await import('./PaletaComandos.svelte')).default;
			paletaAberta = !paletaAberta;
		} catch {
			toasts.erro('Não foi possível abrir a busca. Verifique a conexão e tente de novo.');
		}
	}

	function aoTeclar(e: KeyboardEvent) {
		// Com o tour aberto, o teclado é dele.
		if (tour.ativo) return;
		if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
			e.preventDefault();
			void alternarPaleta();
			return;
		}
		// "[" recolhe/abre o menu (atalho de teclado: sem animação, por regra).
		if (e.key !== '[' || e.ctrlKey || e.metaKey || e.altKey || editavel(e.target)) return;
		if (!window.matchMedia('(min-width: 960px)').matches) return;
		e.preventDefault();
		alternarMenu(false);
	}

	// --- Ações ----------------------------------------------------------------
	function alternarTema(e: MouseEvent) {
		trocarTemaComRevelacao(async () => {
			tema.alternar();
			await tick();
		}, e);
	}

	function iniciarTour() {
		gavetaAberta = false;
		paletaAberta = false;
		void tour.iniciar();
	}

	async function sair() {
		saindo = true;
		gavetaAberta = false;
		await tour.encerrar();
		await sessao.sair();
		saindo = false;
	}

	function abrirMenuMovel(e: MouseEvent) {
		if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		e.preventDefault();
		gavetaAberta = !gavetaAberta;
		if (gavetaAberta) baixarMapa().catch(semMapa);
	}

	function semMapa() {
		if (!gavetaAberta) return;
		gavetaAberta = false;
		toasts.erro('Não foi possível abrir o menu. Verifique a conexão e tente de novo.');
	}
</script>

<svelte:window onkeydown={aoTeclar} />

<a class="pular" href="#conteudo">Pular para o conteúdo</a>

<div class="moldura" class:recolhida class:com-assistente={comAssistente}>
	<!-- Desktop: menu lateral fixo -->
	<MenuLateral
		{itens}
		{caminho}
		{recolhida}
		aoAlternar={(e) => alternarMenu(e.detail > 0)}
		nome={sessao.dados?.nome ?? null}
		iniciais={letras}
		{proximoEvento}
		{pendencias}
		{naoLidas}
		temaEscuro={tema.efetivo === 'escuro'}
		aoTema={alternarTema}
		aoBuscar={alternarPaleta}
		aoTour={iniciarTour}
		aoSair={sair}
		{saindo}
	/>

	<!-- Celular: faixa de marca no topo -->
	<header class="topo-movel">
		<a href="/inicio" class="marca-link" aria-label="Eagles, início">
			<Marca tamanho={30} comNome />
		</a>
		<div class="acoes-topo">
			<button
				type="button"
				class="botao-icone"
				aria-label="Alternar tema claro ou escuro"
				onclick={alternarTema}
			>
				<Icone nome={tema.efetivo === 'escuro' ? 'sol' : 'lua'} tamanho={19} />
			</button>
			<a
				href="/notificacoes"
				class="botao-icone"
				aria-current={estaAtivo(caminho, '/notificacoes') ? 'page' : undefined}
				aria-label={rotuloSino}
			>
				<Icone nome="sino" tamanho={19} />
				{#if naoLidas > 0}
					<span class="badge-sino" aria-hidden="true">{naoLidas > 99 ? '99+' : naoLidas}</span>
				{/if}
			</a>
			{#if sessao.dados}
				<a href="/perfil" class="avatar" aria-label="Meu perfil">{letras}</a>
			{/if}
		</div>
	</header>

	<div class="area vt-conteudo" class:com-tour={tour.ativo} id="conteudo" tabindex="-1">
		{#if trocarSenha}
			<div class="faixa-senha surgir" role="status">
				<Icone nome="chave" tamanho={18} />
				<p>
					<strong>Você entrou com uma senha provisória.</strong>
					Crie a sua agora: leva menos de um minuto.
				</p>
				<a href="/conta/senha" class="faixa-acao">Criar minha senha</a>
			</div>
		{/if}
		{@render children()}
	</div>

	{#if comAssistente}<BotaoAssistente />{/if}

	<!-- Celular: barra inferior -->
	<BarraInferior
		itens={naBarra}
		{caminho}
		{menuAtivo}
		menuAberto={gavetaAberta}
		{pendencias}
		aoMenu={abrirMenuMovel}
	/>
</div>

<!-- Celular: "Menu" com a grade de módulos (arrastável e interrompível) -->
<Gaveta bind:aberta={gavetaAberta} titulo="Menu" modal={!tour.ativo}>
	{#if TelaMapa}
		<TelaMapa
			{itens}
			{caminho}
			nome={sessao.dados?.nome ?? null}
			{proximoEvento}
			{pendencias}
			{saindo}
			aoEscolher={() => (gavetaAberta = false)}
			aoTour={iniciarTour}
			aoSair={sair}
		/>
	{:else}
		<Esqueleto linhas={8} rotulo="Carregando o menu" />
	{/if}
</Gaveta>

{#if TelaPaleta}<TelaPaleta bind:aberta={paletaAberta} aoTour={iniciarTour} />{/if}
{#if TelaTour && tour.ativo}<TelaTour />{/if}
{#if TelaPainel}<TelaPainel />{/if}

<style>
	.moldura {
		--largura-lateral: 256px;
		--barra: 64px;
		--altura-barra: var(--barra);
		min-height: 100dvh;
	}

	.moldura.recolhida {
		--largura-lateral: 76px;
	}

	/* Atalho de teclado: aparece só ao receber foco. */
	.pular {
		position: absolute;
		left: var(--esp-3);
		top: -100px;
		z-index: 50;
		padding: var(--esp-2) var(--esp-3);
		background: var(--cor-superficie);
		border: 2px solid var(--cor-foco);
		border-radius: var(--raio);
		font-weight: 600;
	}

	.pular:focus {
		top: var(--esp-3);
	}

	.area:focus {
		outline: none;
	}

	/* Senha provisória: lembrete fixo até a pessoa criar a dela. */
	.faixa-senha {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--esp-2) var(--esp-3);
		margin: var(--esp-3) var(--esp-3) 0;
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid var(--cor-marca-borda);
		border-radius: var(--raio-lg);
		background: var(--cor-marca-suave);
		color: var(--cor-texto);
		font-size: var(--texto-sm);
	}

	.faixa-senha :global(svg) {
		flex: none;
		color: var(--cor-marca);
	}

	.faixa-senha p {
		flex: 1;
		min-width: 200px;
	}

	.faixa-acao {
		display: inline-flex;
		align-items: center;
		min-height: var(--toque-min);
		padding: 0 var(--esp-4);
		border-radius: var(--raio);
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
		font-weight: 700;
		text-decoration: none;
		transition:
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.faixa-acao:active {
		transform: scale(0.97);
	}

	@media (hover: hover) and (pointer: fine) {
		.faixa-acao:hover {
			background: var(--cor-marca-hover);
			opacity: 1;
		}
	}

	.marca-link {
		display: inline-flex;
		align-items: center;
		min-height: var(--toque-min);
		text-decoration: none;
		color: var(--cor-texto);
		border-radius: var(--raio);
		transition: transform var(--dur-toque) var(--ease-saida);
	}

	.marca-link:active {
		transform: scale(0.97);
	}

	.avatar {
		display: inline-grid;
		place-items: center;
		flex: none;
		width: var(--toque-min);
		height: var(--toque-min);
		border-radius: var(--raio-cheio);
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
		font-family: var(--fonte-titulo);
		font-size: var(--texto-sm);
		font-weight: 800;
		text-decoration: none;
		transition:
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.avatar:active {
		transform: scale(0.94);
	}

	.acoes-topo {
		display: flex;
		align-items: center;
		gap: var(--esp-1);
	}

	.botao-icone {
		position: relative;
		display: inline-grid;
		place-items: center;
		flex: none;
		width: var(--toque-min);
		height: var(--toque-min);
		border: 0;
		border-radius: var(--raio);
		background: transparent;
		color: var(--cor-texto-2);
		text-decoration: none;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.botao-icone[aria-current='page'] {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
	}

	.botao-icone:active {
		transform: scale(0.93);
	}

	.badge-sino {
		position: absolute;
		top: 5px;
		right: 5px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 18px;
		height: 18px;
		padding: 0 5px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
		border: 2px solid var(--cor-superficie);
		font-size: 0.6875rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		line-height: 1;
	}

	/* ---------------- Celular (padrão) ---------------- */

	.topo-movel {
		position: sticky;
		top: 0;
		z-index: 18;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
		padding: calc(var(--esp-1) + env(safe-area-inset-top, 0px))
			calc(var(--esp-3) + env(safe-area-inset-right, 0px)) var(--esp-1)
			calc(var(--esp-4) + env(safe-area-inset-left, 0px));
		min-height: calc(56px + env(safe-area-inset-top, 0px));
		border-bottom: 1px solid var(--cor-linha-sutil);
		background: var(--cor-superficie);
	}

	@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
		.topo-movel {
			background: color-mix(in srgb, var(--cor-superficie) 94%, transparent);
			-webkit-backdrop-filter: blur(18px) saturate(1.15);
			backdrop-filter: blur(18px) saturate(1.15);
		}
	}

	.moldura {
		--fim-da-area: var(--esp-4);
		/* Com o celular deitado, o cartão do tour fica do lado. */
		padding-right: var(--tour-lado, 0px);
	}

	/* O fim da tela rola até passar do botão do canto. */
	.com-assistente {
		--fim-da-area: calc(48px + var(--esp-6));
	}

	/* No tour, o fim da tela e o que fica preso embaixo sobem até passar do cartão dele. */
	.com-tour {
		--altura-barra: calc(var(--barra) + var(--tour-rodape, 0px));
	}

	.area {
		padding-left: env(safe-area-inset-left, 0px);
		padding-right: env(safe-area-inset-right, 0px);
		padding-bottom: calc(
			var(--altura-barra) + env(safe-area-inset-bottom, 0px) + var(--fim-da-area)
		);
	}

	/* ---------------- Desktop ---------------- */

	@media (min-width: 960px) {
		.moldura {
			display: grid;
			grid-template-columns: var(--largura-lateral) minmax(0, 1fr);
			--barra: 0px;
		}

		.topo-movel {
			display: none;
		}

		.moldura:not(.com-assistente) {
			--fim-da-area: var(--esp-7);
		}

		.faixa-senha {
			margin: var(--esp-5) var(--esp-6) 0;
		}

		/* O conteúdo ganha largura confortável no desktop. */
		.area :global(.conteudo) {
			max-width: 780px;
			padding: var(--esp-6) var(--esp-6) 0;
		}

		.area :global(.conteudo.largo) {
			max-width: 1080px;
		}

		/* Com o menu recolhido, as telas largas aproveitam o espaço. */
		.recolhida .area :global(.conteudo.largo) {
			max-width: 1240px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.botao-icone:active,
		.marca-link:active,
		.avatar:active,
		.faixa-acao:active {
			transform: none;
		}
	}
</style>
