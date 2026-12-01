<script lang="ts">
	import type { Snippet } from 'svelte';
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import { afterNavigate } from '$app/navigation';
	import Marca from './Marca.svelte';
	import Icone from './Icone.svelte';
	import Gaveta from './Gaveta.svelte';
	import PaletaComandos from './PaletaComandos.svelte';
	import Segmentos from './Segmentos.svelte';
	import {
		TITULO_SECAO,
		estaAtivo,
		itensBarraInferior,
		itensNavegacao,
		type Secao
	} from '$lib/navegacao';
	import { sessao } from '$lib/sessao.svelte';
	import { tema, type PreferenciaTema } from '$lib/tema.svelte';

	let { children }: { children: Snippet } = $props();

	let saindo = $state(false);
	let paletaAberta = $state(false);
	let gavetaAberta = $state(false);

	// Indicador ativo deslizante da barra lateral (GPU-only: translateY + scaleY).
	let navLateralEl: HTMLElement | undefined = $state();
	let indY = $state(0);
	let indH = $state(0);
	let indPronto = $state(false);

	onMount(() => {
		sessao.carregar();
		medirIndicadorLateral();
		if (!navLateralEl || typeof ResizeObserver === 'undefined') return;
		const obs = new ResizeObserver(medirIndicadorLateral);
		obs.observe(navLateralEl);
		return () => obs.disconnect();
	});

	afterNavigate(() => {
		gavetaAberta = false;
		paletaAberta = false;
	});

	const itens = $derived(itensNavegacao(sessao.dados?.permissoes ?? []));
	const naBarra = $derived(itensBarraInferior(itens));
	const naBarraSet = $derived(new Set(naBarra.map((i) => i.href)));
	const restantes = $derived(itens.filter((i) => !naBarraSet.has(i.href)));
	const caminho = $derived(page.url.pathname);

	const maisAtivo = $derived(
		caminho === '/menu' ||
			gavetaAberta ||
			(!naBarra.some((i) => estaAtivo(caminho, i.href)) &&
				itens.some((i) => estaAtivo(caminho, i.href)))
	);

	const SECOES_LATERAL: Secao[] = ['dia_a_dia', 'cuidar', 'administrar'];
	const SECOES_GAVETA: Secao[] = ['dia_a_dia', 'cuidar', 'administrar', 'conta'];
	const conta = $derived(itens.filter((i) => i.secao === 'conta'));
	const naoLidas = $derived(sessao.notificacoesNaoLidas);
	const rotuloSino = $derived(
		naoLidas > 0
			? `Notificações (${naoLidas} não ${naoLidas === 1 ? 'lida' : 'lidas'})`
			: 'Notificações'
	);

	const iniciais = $derived(
		(sessao.dados?.nome ?? '')
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((p) => p[0]!.toUpperCase())
			.join('')
	);

	const OPCOES_TEMA: ReadonlyArray<{ valor: PreferenciaTema; rotulo: string }> = [
		{ valor: 'sistema', rotulo: 'Sistema' },
		{ valor: 'claro', rotulo: 'Claro' },
		{ valor: 'escuro', rotulo: 'Escuro' }
	];

	function medirIndicadorLateral() {
		if (!navLateralEl) return;
		const ativo = navLateralEl.querySelector<HTMLElement>('a.item[aria-current="page"]');
		if (!ativo) {
			indH = 0;
			return;
		}
		const navRect = navLateralEl.getBoundingClientRect();
		const itemRect = ativo.getBoundingClientRect();
		indY = itemRect.top - navRect.top + navLateralEl.scrollTop;
		indH = itemRect.height;
		indPronto = true;
	}

	$effect(() => {
		caminho;
		itens.length;
		tick().then(medirIndicadorLateral);
	});

	async function sair() {
		saindo = true;
		gavetaAberta = false;
		await sessao.sair();
		saindo = false;
	}

	function abrirMaisMobile(e: MouseEvent) {
		if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		e.preventDefault();
		gavetaAberta = !gavetaAberta;
	}
</script>

<a class="pular" href="#conteudo">Pular para o conteúdo</a>

<div class="moldura">
	<!-- Desktop: menu lateral fixo -->
	<aside class="lateral">
		<div class="topo-lateral">
			<a href="/inicio" class="marca-link" aria-label="Eagles, início">
				<Marca tamanho={32} comNome />
			</a>
			<div class="topo-util">
				<button
					type="button"
					class="botao-icone"
					aria-label="Alternar tema claro ou escuro"
					title="Alternar tema"
					onclick={() => tema.alternar()}
				>
					<Icone nome={tema.efetivo === 'escuro' ? 'sol' : 'lua'} tamanho={18} />
				</button>
				<a
					href="/notificacoes"
					class="botao-icone"
					aria-current={estaAtivo(caminho, '/notificacoes') ? 'page' : undefined}
					aria-label={rotuloSino}
					title="Notificações"
				>
					<Icone nome="sino" tamanho={18} />
					{#if naoLidas > 0}
						<span class="badge-sino" aria-hidden="true">{naoLidas > 99 ? '99+' : naoLidas}</span>
					{/if}
				</a>
			</div>
		</div>

		<button
			type="button"
			class="gatilho-busca"
			onclick={() => (paletaAberta = true)}
			aria-label="Abrir busca rápida (Ctrl+K)"
		>
			<Icone nome="busca" tamanho={15} />
			<span>Ir para…</span>
			<kbd>Ctrl K</kbd>
		</button>

		<nav aria-label="Menu principal" bind:this={navLateralEl}>
			{#if indH > 0}
				<span
					class="indicador-lateral"
					class:animar={indPronto}
					aria-hidden="true"
					style="height: {indH}px; transform: translateY({indY}px);"
				></span>
			{/if}
			{#each SECOES_LATERAL as secao (secao)}
				{@const doGrupo = itens.filter((i) => i.secao === secao)}
				{#if doGrupo.length > 0}
					<div class="grupo-menu">
						{#if TITULO_SECAO[secao]}<p class="titulo-secao">{TITULO_SECAO[secao]}</p>{/if}
						<ul>
							{#each doGrupo as item (item.href)}
								<li>
									<a
										href={item.href}
										class="item"
										aria-current={estaAtivo(caminho, item.href) ? 'page' : undefined}
									>
										<Icone nome={item.icone} tamanho={18} />
										<span>{item.rotulo}</span>
									</a>
								</li>
							{/each}
						</ul>
					</div>
				{/if}
			{/each}
		</nav>

		<div class="rodape-lateral">
			{#if sessao.dados}
				<a
					href="/perfil"
					class="quem"
					aria-current={estaAtivo(caminho, '/perfil') ? 'page' : undefined}
				>
					<span class="avatar" aria-hidden="true">{iniciais}</span>
					<span class="quem-texto">
						<strong>{sessao.dados.nome}</strong>
						<span>Meu perfil</span>
					</span>
				</a>
			{/if}
			<ul class="acoes-conta">
				{#each conta.filter((i) => i.href !== '/perfil') as item (item.href)}
					<li>
						<a
							href={item.href}
							class="item item-pequeno"
							aria-current={estaAtivo(caminho, item.href) ? 'page' : undefined}
						>
							<Icone nome={item.icone} tamanho={17} />
							<span>{item.rotulo}</span>
						</a>
					</li>
				{/each}
				<li>
					<button type="button" class="item item-pequeno" onclick={sair} disabled={saindo}>
						<Icone nome="sair" tamanho={17} />
						<span>{saindo ? 'Saindo…' : 'Sair'}</span>
					</button>
				</li>
			</ul>
		</div>
	</aside>

	<!-- Celular: faixa de marca no topo -->
	<header class="topo-movel">
		<a href="/inicio" class="marca-link" aria-label="Eagles, início">
			<Marca tamanho={30} comNome />
		</a>
		<div class="acoes-topo">
			<button
				type="button"
				class="botao-icone"
				aria-label="Alternar tema"
				onclick={() => tema.alternar()}
			>
				<Icone nome={tema.efetivo === 'escuro' ? 'sol' : 'lua'} tamanho={19} />
			</button>
			<a
				href="/notificacoes"
				class="botao-icone"
				aria-current={estaAtivo(caminho, '/notificacoes') ? 'page' : undefined}
				aria-label={rotuloSino}
				title="Notificações"
			>
				<Icone nome="sino" tamanho={19} />
				{#if naoLidas > 0}
					<span class="badge-sino" aria-hidden="true">{naoLidas > 99 ? '99+' : naoLidas}</span>
				{/if}
			</a>
			{#if sessao.dados}
				<a href="/perfil" class="avatar" aria-label="Meu perfil">{iniciais}</a>
			{/if}
		</div>
	</header>

	<div class="area" id="conteudo" tabindex="-1">
		{@render children()}
	</div>

	<!-- Celular: barra inferior -->
	<nav class="barra-inferior" aria-label="Atalhos">
		{#each naBarra as item (item.href)}
			<a
				href={item.href}
				class="aba"
				aria-current={estaAtivo(caminho, item.href) ? 'page' : undefined}
			>
				<span class="aba-icone"><Icone nome={item.icone} tamanho={21} /></span>
				<span class="aba-rotulo">{item.rotuloCurto}</span>
			</a>
		{/each}
		<a
			href="/menu"
			class="aba"
			aria-current={maisAtivo ? 'page' : undefined}
			aria-expanded={gavetaAberta}
			onclick={abrirMaisMobile}
		>
			<span class="aba-icone"><Icone nome="mais" tamanho={21} /></span>
			<span class="aba-rotulo">Mais</span>
		</a>
	</nav>
</div>

<!-- Gaveta móvel ("Mais"): arrastável e interrompível -->
<Gaveta bind:aberta={gavetaAberta} titulo="Menu">
	<div class="gaveta-pilha">
		{#each SECOES_GAVETA as secao (secao)}
			{@const doGrupo = restantes.filter((i) => i.secao === secao)}
			{#if doGrupo.length > 0}
				<section class="gaveta-secao">
					{#if TITULO_SECAO[secao]}<h3>{TITULO_SECAO[secao]}</h3>{/if}
					<ul class="gaveta-lista">
						{#each doGrupo as item (item.href)}
							<li>
								<a
									href={item.href}
									class="gaveta-linha linha-interativa"
									aria-current={estaAtivo(caminho, item.href) ? 'page' : undefined}
									onclick={() => (gavetaAberta = false)}
								>
									<Icone nome={item.icone} tamanho={19} />
									<span>{item.rotulo}</span>
									<Icone nome="chevron_direita" tamanho={16} class="seta-icone" />
								</a>
							</li>
						{/each}
					</ul>
				</section>
			{/if}
		{/each}

		<div class="gaveta-tema">
			<span class="gaveta-tema-rotulo">Aparência</span>
			<Segmentos
				opcoes={OPCOES_TEMA}
				valor={tema.atual}
				rotuloGrupo="Aparência do aplicativo"
				papel="radiogroup"
				aoTrocar={(v) => tema.definir(v)}
			/>
		</div>

		<button type="button" class="gaveta-linha gaveta-sair" onclick={sair} disabled={saindo}>
			<Icone nome="sair" tamanho={19} />
			<span>{saindo ? 'Saindo…' : 'Sair da conta'}</span>
		</button>
	</div>
</Gaveta>

<PaletaComandos bind:aberta={paletaAberta} />

<style>
	.moldura {
		--largura-lateral: 256px;
		--altura-barra: 64px;
		min-height: 100dvh;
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

	.marca-link {
		display: inline-flex;
		align-items: center;
		min-height: var(--toque-min);
		text-decoration: none;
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
		width: 34px;
		height: 34px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
		font-family: var(--fonte-titulo);
		font-size: var(--texto-xs);
		font-weight: 800;
		text-decoration: none;
		transition:
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.avatar:active {
		transform: scale(0.94);
	}

	.acoes-topo,
	.topo-util {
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

	@media (hover: hover) and (pointer: fine) {
		.botao-icone:hover {
			background: var(--cor-superficie-2);
			color: var(--cor-texto);
			opacity: 1;
		}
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

	.lateral {
		display: none;
	}

	.topo-movel {
		position: sticky;
		top: 0;
		z-index: 18;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
		padding: var(--esp-1) var(--esp-3) var(--esp-1) var(--esp-4);
		min-height: 56px;
		border-bottom: 1px solid var(--cor-linha-sutil);
		background: var(--cor-superficie);
	}

	.topo-movel .avatar {
		width: var(--toque-min);
		height: var(--toque-min);
		font-size: var(--texto-sm);
	}

	.area {
		padding-bottom: calc(var(--altura-barra) + env(safe-area-inset-bottom, 0px) + var(--esp-4));
	}

	.barra-inferior {
		view-transition-name: barra-inferior;
		position: fixed;
		inset: auto 0 0 0;
		z-index: 20;
		display: flex;
		height: calc(var(--altura-barra) + env(safe-area-inset-bottom, 0px));
		padding: 0 var(--esp-1) env(safe-area-inset-bottom, 0px);
		background: var(--cor-superficie);
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.aba {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		color: var(--cor-texto-2);
		text-decoration: none;
		transition: color var(--transicao);
	}

	.aba-icone {
		display: grid;
		place-items: center;
		width: 52px;
		height: 30px;
		border-radius: var(--raio-cheio);
		transition:
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.aba-rotulo {
		font-size: var(--texto-xs);
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		max-width: 100%;
	}

	.aba[aria-current='page'] {
		color: var(--cor-marca);
	}

	.aba[aria-current='page'] .aba-icone {
		background: var(--cor-marca-suave);
	}

	.aba:active .aba-icone {
		transform: scale(0.92);
	}

	/* --- Gaveta mobile ("Mais") --- */
	.gaveta-pilha {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.gaveta-secao {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.gaveta-secao h3 {
		font-family: var(--fonte);
		font-size: var(--texto-xs);
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: var(--cor-texto-3);
		padding-left: var(--esp-1);
	}

	.gaveta-lista {
		list-style: none;
		padding: 0;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		overflow: hidden;
	}

	.gaveta-lista li + li {
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.gaveta-linha {
		width: 100%;
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-height: 48px;
		padding: 0 var(--esp-4);
		color: var(--cor-texto);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 600;
		text-decoration: none;
		background: none;
		border: 0;
		text-align: left;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.gaveta-linha:active {
		background: var(--cor-superficie-2);
	}

	.gaveta-linha[aria-current='page'] {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
	}

	.gaveta-linha span {
		flex: 1;
		min-width: 0;
	}

	.gaveta-tema {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--esp-2);
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
	}

	.gaveta-tema-rotulo {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.gaveta-sair {
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		color: var(--cor-erro);
	}

	/* ---------------- Desktop ---------------- */

	@media (min-width: 960px) {
		.moldura {
			display: grid;
			grid-template-columns: var(--largura-lateral) minmax(0, 1fr);
			--altura-barra: 0px;
		}

		.topo-movel,
		.barra-inferior {
			display: none;
		}

		.area {
			padding-bottom: var(--esp-7);
		}

		.lateral {
			view-transition-name: menu-lateral;
			position: sticky;
			top: 0;
			height: 100dvh;
			display: flex;
			flex-direction: column;
			gap: var(--esp-3);
			padding: var(--esp-3) var(--esp-3) var(--esp-3);
			background: var(--cor-superficie);
			border-right: 1px solid var(--cor-linha-sutil);
			overflow-y: auto;
			overscroll-behavior: contain;
		}

		.topo-lateral {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: var(--esp-1);
			padding: 0 0 0 var(--esp-2);
		}

		.gatilho-busca {
			display: flex;
			align-items: center;
			gap: var(--esp-2);
			min-height: 38px;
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
				background-color var(--transicao),
				transform var(--dur-toque) var(--ease-saida);
		}

		.gatilho-busca span {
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

		.lateral nav {
			position: relative;
			display: flex;
			flex-direction: column;
			gap: var(--esp-3);
		}

		/* Indicador deslizante na lateral (compositor-only). */
		.indicador-lateral {
			position: absolute;
			left: 0;
			top: 0;
			width: 100%;
			border-radius: var(--raio);
			background: var(--cor-marca-suave);
			pointer-events: none;
			z-index: 0;
		}

		.indicador-lateral.animar {
			transition: transform 200ms var(--ease-saida);
		}

		.lateral ul {
			list-style: none;
			padding: 0;
			display: flex;
			flex-direction: column;
			gap: 1px;
		}

		.titulo-secao {
			padding: var(--esp-1) var(--esp-3) 3px;
			font-size: 0.6875rem;
			font-weight: 700;
			letter-spacing: 0.05em;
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
			min-height: 36px;
			padding: 0 var(--esp-3);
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

		.item:active:not(:disabled) {
			transform: scale(0.98);
		}

		.item-pequeno {
			min-height: 34px;
			font-size: var(--texto-xs);
			font-weight: 600;
		}

		@media (hover: hover) and (pointer: fine) {
			.item:hover:not([aria-current='page']) {
				background: var(--cor-superficie-2);
				color: var(--cor-texto);
				opacity: 1;
			}
		}

		.item[aria-current='page'] {
			color: var(--cor-marca);
		}

		.item[aria-current='page']::before {
			content: '';
			position: absolute;
			left: 0;
			top: 8px;
			bottom: 8px;
			width: 3px;
			border-radius: var(--raio-cheio);
			background: var(--cor-marca);
		}

		.item:disabled {
			opacity: 0.6;
			cursor: progress;
		}

		.rodape-lateral {
			margin-top: auto;
			display: flex;
			flex-direction: column;
			gap: var(--esp-1);
			padding-top: var(--esp-3);
			border-top: 1px solid var(--cor-linha-sutil);
		}

		.acoes-conta {
			list-style: none;
			padding: 0;
			display: flex;
			flex-direction: column;
			gap: 1px;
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

		/* O conteúdo ganha largura confortável no desktop. */
		.area :global(.conteudo) {
			max-width: 780px;
			padding: var(--esp-6) var(--esp-6) 0;
		}

		.area :global(.conteudo.largo) {
			max-width: 1080px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.indicador-lateral.animar {
			transition: none;
		}
		.item:active,
		.quem:active,
		.aba:active .aba-icone,
		.botao-icone:active,
		.gatilho-busca:active,
		.marca-link:active,
		.avatar:active {
			transform: none;
		}
	}
</style>
