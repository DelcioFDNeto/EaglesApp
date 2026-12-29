<script lang="ts">
	import { onMount, tick } from 'svelte';
	import Icone from '../Icone.svelte';
	import Marca from '../Marca.svelte';
	import Saudacao from './Saudacao.svelte';
	import { instalacao } from '$lib/alertas/instalacao.svelte';
	import {
		TITULO_SECAO,
		contagemPendente,
		estaAtivo,
		type ItemNav,
		type Pendencias,
		type Secao,
		type TomModulo
	} from '$lib/navegacao';
	import { sessao, type ProximoEvento } from '$lib/sessao.svelte';
	import { movimentoReduzido } from '$lib/transicoes';

	/**
	 * Menu lateral do desktop.
	 *
	 * - Cada módulo tem o seu tom (ícone colorido): reconhecer de relance.
	 * - O indicador do item ativo DESLIZA até o novo item e assume o tom dele
	 *   (só transform e cor; medido uma vez por navegação, nunca por frame).
	 * - Recolhível (botão ou tecla "["): vira um trilho de ícones com dica ao
	 *   lado. A animação de recolher é da moldura (View Transitions).
	 * - Números de pendências ao lado do módulo (escalas, despesas, IA).
	 */
	let {
		itens,
		caminho,
		recolhida,
		aoAlternar,
		nome,
		iniciais,
		proximoEvento = null,
		pendencias = null,
		naoLidas = 0,
		temaEscuro,
		aoTema,
		aoBuscar,
		aoTour = undefined,
		aoSair,
		saindo = false
	}: {
		itens: ItemNav[];
		caminho: string;
		recolhida: boolean;
		aoAlternar: (e: MouseEvent) => void;
		nome: string | null;
		iniciais: string;
		proximoEvento?: ProximoEvento | null;
		pendencias?: Pendencias | null;
		naoLidas?: number;
		temaEscuro: boolean;
		aoTema: (e: MouseEvent) => void;
		aoBuscar: () => void;
		aoTour?: () => void;
		aoSair: () => void;
		saindo?: boolean;
	} = $props();

	const SECOES: Secao[] = ['dia_a_dia', 'cuidar', 'administrar'];
	const conta = $derived(itens.filter((i) => i.secao === 'conta' && i.href !== '/perfil'));
	const rotuloSino = $derived(
		naoLidas > 0
			? `Notificações (${naoLidas} não ${naoLidas === 1 ? 'lida' : 'lidas'})`
			: 'Notificações'
	);

	// --- Indicador ativo deslizante --------------------------------------
	let navEl: HTMLElement | undefined = $state();
	let ind = $state({ x: 0, y: 0, w: 0, h: 0, tom: 'neutro' as TomModulo, visivel: false });
	let animarIndicador = $state(false);

	function medir() {
		const ativo = navEl?.querySelector<HTMLElement>('a.item[aria-current="page"]');
		if (!ativo) {
			ind = { ...ind, visivel: false };
			animarIndicador = false;
			return;
		}
		// Só desliza se já estava visível: vindo do "nada", aparece no lugar.
		animarIndicador = ind.visivel;
		// A lista rola: o módulo atual nunca fica escondido (sem mexer na página).
		if (navEl) {
			const topo = ativo.offsetTop;
			const base = topo + ativo.offsetHeight;
			if (topo < navEl.scrollTop) navEl.scrollTop = topo - 8;
			else if (base > navEl.scrollTop + navEl.clientHeight)
				navEl.scrollTop = base - navEl.clientHeight + 8;
		}
		ind = {
			x: ativo.offsetLeft,
			y: ativo.offsetTop,
			w: ativo.offsetWidth,
			h: ativo.offsetHeight,
			tom: (ativo.dataset.tom as TomModulo) ?? 'neutro',
			visivel: true
		};
	}

	$effect(() => {
		caminho;
		itens.length;
		recolhida;
		tick().then(medir);
	});

	onMount(() => {
		const limparDica = () => {
			clearTimeout(timerMostrar);
			clearTimeout(timerEsconder);
		};
		if (!navEl || typeof ResizeObserver === 'undefined') return limparDica;
		const obs = new ResizeObserver(() => {
			// Mudou de tamanho (fonte carregou, menu recolheu): reposiciona sem deslizar.
			ind.visivel = false;
			medir();
		});
		obs.observe(navEl);
		return () => {
			obs.disconnect();
			limparDica();
		};
	});

	// --- Sino: um toque quando chega notificação nova ---------------------
	let tocandoSino = $state(false);
	// Nulo até o servidor responder: o que chegou com o app fechado não toca o sino ao abrir.
	let naoLidasAntes: number | null = null;
	$effect(() => {
		const atual = naoLidas;
		if (!nome || sessao.carregando) {
			naoLidasAntes = null;
			return;
		}
		if (naoLidasAntes !== null && atual > naoLidasAntes && !movimentoReduzido()) {
			tocandoSino = true;
		}
		naoLidasAntes = atual;
	});

	// --- Dica ao lado do ícone (só no trilho recolhido) -------------------
	// Um elemento só, posicionado por evento de entrada (nunca por pointermove).
	// A primeira dica espera um instante; as vizinhas trocam na hora.
	let dica = $state({ texto: '', y: 0, visivel: false });
	let alvoDica: HTMLElement | null = null;
	let timerMostrar: ReturnType<typeof setTimeout> | undefined;
	let timerEsconder: ReturnType<typeof setTimeout> | undefined;

	function posicionar(el: HTMLElement) {
		const r = el.getBoundingClientRect();
		dica.texto = el.dataset.dica ?? '';
		dica.y = r.top + r.height / 2;
	}

	function esconderDicaAgora() {
		alvoDica = null;
		clearTimeout(timerMostrar);
		clearTimeout(timerEsconder);
		dica.visivel = false;
	}

	function entrar(e: Event, imediato: boolean) {
		if (!recolhida) return;
		if ('pointerType' in e && (e as PointerEvent).pointerType === 'touch') return;
		const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-dica]');
		if (!el || el === alvoDica) return;
		alvoDica = el;
		clearTimeout(timerEsconder);
		if (dica.visivel || imediato) {
			clearTimeout(timerMostrar);
			posicionar(el);
			dica.visivel = true;
			return;
		}
		clearTimeout(timerMostrar);
		timerMostrar = setTimeout(() => {
			if (alvoDica !== el) return;
			posicionar(el);
			dica.visivel = true;
		}, 220);
	}

	function sair(e: Event) {
		const para = (e as PointerEvent | FocusEvent).relatedTarget as HTMLElement | null;
		if (para?.closest?.('[data-dica], .dica')) return; // vai para outro item ou para a própria dica
		alvoDica = null;
		clearTimeout(timerMostrar);
		timerEsconder = setTimeout(() => (dica.visivel = false), 120);
	}

	function entrarNaDica() {
		clearTimeout(timerEsconder);
	}

	function sairDaDica(e: PointerEvent) {
		const para = e.relatedTarget as HTMLElement | null;
		if (para?.closest?.('[data-dica]')) return;
		alvoDica = null;
		timerEsconder = setTimeout(() => (dica.visivel = false), 80);
	}

	$effect(() => {
		if (!recolhida) esconderDicaAgora();
	});
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape' && dica.visivel) esconderDicaAgora();
	}}
/>

<aside
	class="lateral vt-menu"
	class:recolhida
	aria-label="Menu"
	onpointerover={(e) => entrar(e, false)}
	onpointerout={sair}
	onfocusin={(e) => entrar(e, true)}
	onfocusout={sair}
>
	<div class="topo">
		<a href="/inicio" class="marca-link" aria-label="Eagles, início" data-dica="Início">
			<Marca tamanho={32} comNome={!recolhida} />
		</a>
		<div class="topo-util">
			<a
				href="/notificacoes"
				class="botao-icone sino"
				class:tocar={tocandoSino}
				aria-current={estaAtivo(caminho, '/notificacoes') ? 'page' : undefined}
				aria-label={rotuloSino}
				data-dica={rotuloSino}
				onanimationend={() => (tocandoSino = false)}
			>
				<Icone nome="sino" tamanho={18} />
				{#if naoLidas > 0}
					<span class="badge-sino" aria-hidden="true">{naoLidas > 99 ? '99+' : naoLidas}</span>
				{/if}
			</a>
			<button
				type="button"
				class="botao-icone"
				aria-label="Alternar tema claro ou escuro"
				data-dica={temaEscuro ? 'Tema claro' : 'Tema escuro'}
				onclick={aoTema}
			>
				<Icone nome={temaEscuro ? 'sol' : 'lua'} tamanho={18} />
			</button>
		</div>
	</div>

	{#if !recolhida && caminho !== '/inicio' && (nome || sessao.carregando)}
		<div class="saudacao-caixa">
			<Saudacao nome={nome ?? ''} {proximoEvento} esperando={!nome} />
		</div>
	{/if}

	<button
		type="button"
		class="gatilho-busca"
		onclick={aoBuscar}
		aria-label="Ir para… Abrir busca rápida (Ctrl+K)"
		data-dica="Buscar · Ctrl K"
	>
		<Icone nome="busca" tamanho={16} />
		<span class="rotulo">Ir para…</span>
		<kbd>Ctrl K</kbd>
	</button>

	<nav
		id="menu-principal"
		aria-label="Menu principal"
		bind:this={navEl}
		onscroll={() => {
			// A dica ficaria no lugar antigo: some ao rolar (uma escrita, não por frame).
			if (dica.visivel || alvoDica) esconderDicaAgora();
		}}
	>
		<span
			class="indicador"
			class:visivel={ind.visivel}
			class:animar={animarIndicador}
			aria-hidden="true"
			style:width="{ind.w}px"
			style:height="{ind.h}px"
			style:transform="translate({ind.x}px, {ind.y}px)"
			style:background-color="color-mix(in srgb, var(--mod-{ind.tom}) var(--mod-mistura),
			var(--cor-superficie))"
		></span>
		{#each SECOES as secao (secao)}
			{@const doGrupo = itens.filter((i) => i.secao === secao)}
			{#if doGrupo.length > 0}
				<div class="grupo">
					{#if TITULO_SECAO[secao]}<p class="titulo-secao">{TITULO_SECAO[secao]}</p>{/if}
					<ul>
						{#each doGrupo as item (item.href)}
							{@const ativo = estaAtivo(caminho, item.href)}
							{@const pendentes = contagemPendente(item.href, pendencias)}
							<li>
								<a
									href={item.href}
									class="item"
									aria-current={ativo ? 'page' : undefined}
									data-tom={item.tom}
									data-dica={pendentes > 0
										? `${item.rotulo} · ${pendentes} ${pendentes === 1 ? 'pendente' : 'pendentes'}`
										: item.rotulo}
									style:--mod="var(--mod-{item.tom})"
								>
									<span class="tile-mod" class:cheio={ativo}>
										<Icone nome={item.icone} tamanho={17} />
									</span>
									<span class="rotulo">{item.rotulo}</span>
									{#if pendentes > 0}
										<span class="contagem">
											<span aria-hidden="true">{pendentes > 99 ? '99+' : pendentes}</span>
											<span class="visualmente-oculto">
												, {pendentes}
												{pendentes === 1 ? 'pendente' : 'pendentes'}
											</span>
										</span>
									{/if}
								</a>
							</li>
						{/each}
					</ul>
				</div>
			{/if}
		{/each}
	</nav>

	<!-- Rodapé sempre visível: só a lista de módulos rola. -->
	<div class="rodape">
		<div class="rodape-linha">
			{#if nome}
				<a
					href="/perfil"
					class="quem"
					aria-current={estaAtivo(caminho, '/perfil') ? 'page' : undefined}
					data-dica="Meu perfil"
				>
					<span class="avatar" aria-hidden="true">{iniciais}</span>
					<span class="quem-texto">
						<strong>{nome}</strong>
						<span>Meu perfil</span>
					</span>
				</a>
			{/if}
			<button
				type="button"
				class="botao-icone alternar"
				aria-label={recolhida ? 'Expandir menu' : 'Recolher menu'}
				aria-expanded={!recolhida}
				aria-controls="menu-principal"
				aria-keyshortcuts="["
				onclick={aoAlternar}
				data-dica="Expandir menu · ["
				title={recolhida ? undefined : 'Recolher menu ( [ )'}
			>
				<span class="icone-alternar"><Icone nome="painel" tamanho={18} /></span>
			</button>
		</div>
		{#if aoTour}
			<button
				type="button"
				class="acao-tour"
				onclick={aoTour}
				aria-label="Iniciar tour guiado"
				title={recolhida ? undefined : 'Tour guiado pelo sistema'}
				data-dica="Tour guiado"
			>
				<Icone nome="bussola" tamanho={16} />
				<span class="rotulo" aria-hidden="true">Tour guiado</span>
			</button>
		{/if}
		{#snippet instalar()}
			<Icone nome="baixar" tamanho={16} />
			<span class="rotulo" aria-hidden="true">Instalar o app</span>
		{/snippet}
		{#if instalacao.comUmToque}
			<button
				type="button"
				class="acao-tour"
				aria-label="Instalar o app"
				data-dica="Instalar o app"
				onclick={() => instalacao.instalar()}
			>
				{@render instalar()}
			</button>
		{:else if instalacao.porPassos}
			<!-- iPad deitado: os passos abrem na tela Menu. -->
			<a href="/menu" class="acao-tour" aria-label="Instalar o app" data-dica="Instalar o app">
				{@render instalar()}
			</a>
		{/if}
		<ul class="acoes-conta">
			{#each conta as item (item.href)}
				<li>
					<a
						href={item.href}
						class="acao"
						aria-current={estaAtivo(caminho, item.href) ? 'page' : undefined}
						aria-label={item.rotulo}
						title={recolhida ? undefined : item.rotulo}
						data-dica={item.rotulo}
					>
						<Icone nome={item.icone} tamanho={16} />
						<span class="rotulo" aria-hidden="true">{item.rotuloCurto}</span>
					</a>
				</li>
			{/each}
			<li>
				<button
					type="button"
					class="acao sair"
					onclick={aoSair}
					disabled={saindo}
					aria-label={saindo ? 'Saindo…' : 'Sair'}
					data-dica="Sair"
				>
					<Icone nome="sair" tamanho={16} />
					<span class="rotulo" aria-hidden="true">{saindo ? 'Saindo…' : 'Sair'}</span>
				</button>
			</li>
		</ul>
	</div>
</aside>

{#if recolhida}
	<div
		class="dica"
		class:visivel={dica.visivel}
		style:top="{dica.y}px"
		role="tooltip"
		onpointerenter={entrarNaDica}
		onpointerleave={sairDaDica}
	>
		{dica.texto}
	</div>
{/if}

<style>
	/* Só no desktop: no celular a navegação é a barra inferior. */
	.lateral {
		--pad: var(--esp-3);
		position: sticky;
		top: 0;
		height: 100dvh;
		display: none;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--pad);
		background: var(--cor-superficie);
		border-right: 1px solid var(--cor-linha-sutil);
		overflow: hidden;
	}

	@media (min-width: 960px) {
		.lateral {
			display: flex;
		}
	}

	nav::-webkit-scrollbar {
		display: none;
	}

	/* --- Topo ------------------------------------------------------------ */

	.topo {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-1);
		padding-left: var(--esp-2);
	}

	.topo-util {
		display: flex;
		align-items: center;
		gap: 2px;
	}

	.marca-link {
		display: inline-flex;
		align-items: center;
		min-height: var(--toque-min);
		border-radius: var(--raio);
		text-decoration: none;
		color: var(--cor-texto);
		transition: transform var(--dur-toque) var(--ease-saida);
	}

	.marca-link:active {
		transform: scale(0.97);
	}

	.botao-icone {
		position: relative;
		display: inline-grid;
		place-items: center;
		flex: none;
		width: 40px;
		height: 40px;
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

	@media (hover: hover) and (pointer: fine) {
		.botao-icone:hover {
			background: var(--cor-superficie-2);
			color: var(--cor-texto);
			opacity: 1;
		}
	}

	.badge-sino {
		position: absolute;
		top: 3px;
		right: 3px;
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
		animation: aparecer 180ms var(--ease-saida);
	}

	/* Notificação nova: o sino balança uma vez (estado, não enfeite em loop). */
	.sino.tocar :global(svg) {
		transform-origin: 50% 12%;
		animation: balancar 560ms var(--ease-saida);
	}

	@keyframes balancar {
		0% {
			transform: rotate(0);
		}
		20% {
			transform: rotate(14deg);
		}
		45% {
			transform: rotate(-10deg);
		}
		70% {
			transform: rotate(5deg);
		}
		100% {
			transform: rotate(0);
		}
	}

	@keyframes aparecer {
		from {
			opacity: 0;
			transform: scale(0.85);
		}
	}

	/* Sem altura para o cartão de saudação, o menu fica só com o essencial. */
	@media (max-height: 760px) {
		.saudacao-caixa {
			display: none;
		}
	}

	/* --- Busca ----------------------------------------------------------- */

	.gatilho-busca {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: 40px;
		padding: 0 var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-fundo);
		color: var(--cor-texto-3);
		font-size: var(--texto-sm);
		font-weight: 500;
		cursor: pointer;
		transition:
			border-color var(--transicao),
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.gatilho-busca .rotulo {
		flex: 1;
		text-align: left;
	}

	.gatilho-busca kbd {
		padding: 1px 6px;
		border-radius: 5px;
		border: 1px solid var(--cor-linha);
		background: var(--cor-superficie);
		font-family: var(--fonte);
		font-size: 0.6875rem;
		font-weight: 600;
		color: var(--cor-texto-3);
	}

	.gatilho-busca:active {
		transform: scale(0.98);
	}

	@media (hover: hover) and (pointer: fine) {
		.gatilho-busca:hover {
			border-color: var(--cor-linha-forte);
			color: var(--cor-texto);
		}
	}

	/* --- Itens ----------------------------------------------------------- */

	/* Só a lista de módulos rola; o respiro de 4px não corta o anel de foco. */
	nav {
		position: relative;
		flex: 1 1 auto;
		min-height: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		margin: -4px;
		padding: 4px;
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-width: none;
	}

	.indicador {
		position: absolute;
		left: 0;
		top: 0;
		border-radius: var(--raio);
		pointer-events: none;
		opacity: 0;
		z-index: 0;
	}

	.indicador.visivel {
		opacity: 1;
	}

	.indicador.animar {
		transition:
			transform var(--dur-indicador) var(--ease-movimento),
			background-color var(--dur-indicador) ease,
			opacity var(--dur-rapida) var(--ease-saida);
	}

	ul {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.titulo-secao {
		padding: 2px var(--esp-3) 4px;
		font-size: 0.6875rem;
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--cor-texto-3);
	}

	.item {
		position: relative;
		z-index: 1;
		width: 100%;
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-height: 40px;
		padding: 0 var(--esp-2) 0 4px;
		border: 0;
		border-radius: var(--raio);
		background: transparent;
		color: var(--cor-texto-2);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 600;
		text-align: left;
		text-decoration: none;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.item .tile-mod {
		width: 32px;
		height: 32px;
	}

	.item .rotulo {
		flex: 1;
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.item:active:not(:disabled) {
		transform: scale(0.98);
	}

	.item[aria-current='page'] {
		color: var(--cor-texto);
		font-weight: 700;
	}

	@media (hover: hover) and (pointer: fine) {
		.item:hover:not([aria-current='page']) {
			background: var(--cor-superficie-2);
			color: var(--cor-texto);
			opacity: 1;
		}

		/* O ícone "acende" um pouco ao passar o mouse. */
		.item:hover .tile-mod {
			transform: scale(1.06);
		}
	}

	.contagem {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 22px;
		height: 20px;
		padding: 0 6px;
		border-radius: var(--raio-cheio);
		background: var(--mod);
		color: var(--mod-sobre);
		font-size: 0.6875rem;
		font-weight: 800;
		font-variant-numeric: tabular-nums;
		animation: aparecer 180ms var(--ease-saida);
	}

	.item:disabled {
		opacity: 0.6;
		cursor: progress;
	}

	.icone-alternar {
		display: inline-grid;
		transition: transform var(--dur-indicador) var(--ease-movimento);
	}

	/* --- Rodapé ---------------------------------------------------------- */

	.rodape {
		margin-top: auto;
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.rodape-linha {
		display: flex;
		align-items: center;
		gap: var(--esp-1);
	}

	.rodape-linha .quem {
		flex: 1;
		min-width: 0;
	}

	.acao-tour {
		width: 100%;
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: 36px;
		padding: 0 var(--esp-2);
		border: 1px solid var(--cor-linha-sutil);
		border-radius: var(--raio);
		background: var(--cor-fundo);
		color: var(--cor-texto-2);
		font: inherit;
		font-size: var(--texto-xs);
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			border-color var(--transicao),
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.acao-tour :global(svg) {
		flex: none;
		color: var(--cor-marca);
	}

	.acao-tour:active {
		transform: scale(0.98);
	}

	@media (hover: hover) and (pointer: fine) {
		.acao-tour:hover {
			background: var(--cor-marca-suave);
			border-color: var(--cor-marca-borda);
			color: var(--cor-marca);
		}
	}

	.acoes-conta {
		flex-direction: row;
		gap: 0;
	}

	.acoes-conta li {
		flex: 1 1 auto;
		min-width: 0;
	}

	.acao {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		/* Folga justa: "Aparelhos", "Senha" e "Sair" (ou "Saindo…") cabem inteiros na mesma linha. */
		gap: 3px;
		min-height: 36px;
		padding: 0 var(--esp-1);
		border: 0;
		border-radius: var(--raio);
		background: transparent;
		color: var(--cor-texto-2);
		font: inherit;
		font-size: var(--texto-xs);
		font-weight: 600;
		text-decoration: none;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.acao :global(svg) {
		flex: none;
	}

	.acao .rotulo {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.acao[aria-current='page'] {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
	}

	.acao.sair {
		color: var(--cor-erro);
	}

	.acao:active:not(:disabled) {
		transform: scale(0.97);
	}

	.acao:disabled {
		opacity: 0.6;
		cursor: progress;
	}

	@media (hover: hover) and (pointer: fine) {
		.acao:hover:not([aria-current='page']) {
			background: var(--cor-superficie-2);
			color: var(--cor-texto);
			opacity: 1;
		}
		.acao.sair:hover {
			color: var(--cor-erro);
		}
	}

	.quem {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		padding: var(--esp-2);
		border-radius: var(--raio);
		color: var(--cor-texto);
		text-decoration: none;
		transition:
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.quem:active {
		transform: scale(0.98);
	}

	@media (hover: hover) and (pointer: fine) {
		.quem:hover {
			background: var(--cor-superficie-2);
			opacity: 1;
		}
	}

	.quem[aria-current='page'] {
		background: var(--cor-marca-suave);
	}

	.avatar {
		display: inline-grid;
		place-items: center;
		flex: none;
		width: 34px;
		height: 34px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
		font-family: var(--fonte-titulo);
		font-size: var(--texto-xs);
		font-weight: 800;
	}

	.quem-texto {
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: 1.25;
	}

	.quem-texto strong {
		font-size: var(--texto-sm);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.quem-texto span {
		font-size: var(--texto-xs);
		color: var(--cor-texto-3);
	}

	/* --- Trilho recolhido ------------------------------------------------ */

	.recolhida {
		--pad: var(--esp-3) 10px;
		align-items: stretch;
	}

	.recolhida .topo {
		flex-direction: column;
		padding-left: 0;
		gap: var(--esp-2);
	}

	.recolhida .topo-util {
		flex-direction: column;
	}

	.recolhida .gatilho-busca {
		justify-content: center;
		padding: 0;
		min-height: 44px;
	}

	.recolhida .gatilho-busca kbd {
		display: none;
	}

	.recolhida .rotulo,
	.recolhida .quem-texto {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
	}

	.recolhida .titulo-secao {
		display: none;
	}

	.recolhida .grupo + .grupo {
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.recolhida .item {
		justify-content: center;
		padding: 0;
		min-height: 44px;
	}

	.recolhida .quem {
		justify-content: center;
		padding: var(--esp-1) 0;
	}

	.recolhida .rodape-linha,
	.recolhida .acoes-conta {
		flex-direction: column;
		align-items: stretch;
	}

	.recolhida .alternar {
		width: 100%;
	}

	.recolhida .acao,
	.recolhida .acao-tour {
		justify-content: center;
		min-height: 40px;
		padding: 0;
	}

	.recolhida .contagem {
		position: absolute;
		top: 1px;
		right: 3px;
		min-width: 18px;
		height: 18px;
		padding: 0 4px;
		border: 2px solid var(--cor-superficie);
	}

	.recolhida .icone-alternar {
		transform: scaleX(-1);
	}

	/* Dica ao lado do trilho: aparece em 125 ms a partir do ícone. */
	.dica {
		position: fixed;
		left: 82px;
		z-index: 40;
		max-width: 240px;
		padding: 6px 10px;
		border-radius: var(--raio-sm);
		background: var(--cor-texto);
		color: var(--cor-fundo);
		font-size: var(--texto-xs);
		font-weight: 700;
		white-space: nowrap;
		pointer-events: none;
		opacity: 0;
		transform: translate(-4px, -50%) scale(0.97);
		transform-origin: left center;
		transition:
			opacity 125ms var(--ease-saida),
			transform 125ms var(--ease-saida);
	}

	.dica.visivel {
		pointer-events: auto;
		opacity: 1;
		transform: translate(0, -50%);
	}

	@media (prefers-reduced-motion: reduce) {
		.indicador.animar {
			transition:
				background-color 140ms ease,
				opacity 140ms ease;
		}
		.item:active,
		.acao:active,
		.acao-tour:active,
		.quem:active,
		.botao-icone:active,
		.gatilho-busca:active,
		.marca-link:active,
		.item:hover .tile-mod {
			transform: none;
		}
		.sino.tocar :global(svg),
		.contagem,
		.badge-sino {
			animation: none;
		}
		.icone-alternar {
			transition: none;
		}
		.dica,
		.dica.visivel {
			transform: translate(0, -50%);
		}
	}
</style>
