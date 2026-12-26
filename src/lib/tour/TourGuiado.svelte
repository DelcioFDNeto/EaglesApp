<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { beforeNavigate } from '$app/navigation';
	import { movimentoReduzido } from '$lib/transicoes';
	import Capa from './Capa.svelte';
	import Comando from './Comando.svelte';
	import { tour } from './estado.svelte';
	import Explicacao from './Explicacao.svelte';
	import Fim from './Fim.svelte';
	import { lugarDoBalao, type Caixa, type Tamanho } from './geometria';
	import Luz from './Luz.svelte';
	import type { Mira } from './mira';
	import { motor } from './motor.svelte';
	import { Palco, telaAberta, type Cena } from './palco';
	import { rolarAte } from './rolagem';
	import { tempoDeLeitura, type BotaoTour } from './roteiro';
	import { aoPedirParaFechar } from './voltar';

	/**
	 * O tour guiado: junta o motor (em que passo a pessoa está), o palco (a tela
	 * do passo) e a luz. No computador, a explicação fica ao lado do botão e os
	 * controles, no canto; no celular, tudo vai em um cartão embaixo, ou do lado
	 * quando ele está deitado.
	 *
	 * A moldura só monta este componente com o tour aberto.
	 */

	const VAZIA: Cena = { alvos: [], pinos: [] };

	let raiz: HTMLElement;
	let comando: HTMLElement | undefined = $state();
	let balao: HTMLElement | undefined = $state();
	let mira: Mira | undefined = $state();
	let cena = $state.raw<Cena>(VAZIA);
	/** A tela do passo abriu e a luz já está no lugar. */
	let pronta = $state(false);
	/** A tela está demorando: a explicação aparece sem esperar por ela. */
	let demorou = $state(false);
	let caminho = $state<string | null>(null);
	let escondida = $state(false);

	/** Celular deitado: embaixo, o cartão cobriria o botão que ele explica. */
	const DEITADO = '(min-width: 640px) and (max-width: 959px) and (max-height: 520px)';
	let deitado = $state(matchMedia(DEITADO).matches);

	const computador = $derived(motor.plataforma === 'desktop');
	const naCapa = $derived(motor.vista === 'capa');
	const passo = $derived(motor.passo);
	const idDoPasso = $derived(passo?.id);
	const comBalao = $derived(computador && (pronta || demorou));
	const titulo = $derived(naCapa || !passo ? 'Tour guiado' : `Tour guiado: ${passo.titulo}`);

	/** A tela em que o tour foi aberto, para "Explicar esta tela". */
	const telaDaqui = untrack(() => (motor.curto ? null : telaAberta(motor.modulos)));

	let pedido: AbortController | null = null;
	const palco = new Palco(
		untrack(() => motor),
		{ tocar, aoMudar }
	);

	const pausa = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
	const comMovimento = () => !motor.semMovimento && !movimentoReduzido();

	// --- O passo ---------------------------------------------------------------

	$effect(() => {
		void idDoPasso;
		const capa = naCapa;
		void motor.plataforma;
		void deitado;
		if (!mira) return;
		untrack(() => (capa ? recolher() : void chegar()));
	});

	/** Na capa não há o que iluminar. */
	function recolher() {
		pedido?.abort();
		cena = VAZIA;
		pronta = false;
		tour.menuMovelSolicitado = false;
		mira?.apontar([], comMovimento());
	}

	async function chegar() {
		const agora = motor.passo;
		if (!agora) return;
		pedido?.abort();
		const { signal } = (pedido = new AbortController());
		const animado = comMovimento();
		pronta = false;
		demorou = false;
		caminho = null;
		const relogio = setTimeout(() => (demorou = !signal.aborted), 320);
		signal.addEventListener('abort', () => clearTimeout(relogio));

		// A tela de antes vai sair: a luz fecha em vez de ficar apontando para o nada.
		if (!cena.alvos.every((el) => el.isConnected)) mira?.apontar([], animado);
		const nova = await palco.montar(agora, { animado, sinal: signal });
		clearTimeout(relogio);
		if (!nova || signal.aborted) return;

		if (agora.tipo === 'modulo') caminho = porOnde(nova.alvos[0]);
		await mostrar(nova, animado);
		if (signal.aborted) return;
		pronta = true;
		// A gaveta puxa o foco para ela quando abre: ele volta para o tour.
		if (!raiz.contains(document.activeElement)) focarSeguir();
	}

	async function mostrar(nova: Cena, animado: boolean) {
		cena = nova;
		// O cartão do celular cresce com o texto: mede a área livre depois dele.
		await tick();
		abrirEspaco();
		const alvo = nova.alvos[0];
		if (alvo) rolarAte(alvo, areaDeRolagem(alvo), animado);
		mira?.apontar(nova.alvos, animado);
	}

	/** Mostra onde a aba fica e "toca" nela, antes de abrir. */
	async function tocar(el: Element, sinal: AbortSignal) {
		rolarAte(el, areaDeRolagem(el), true);
		mira?.apontar([el], true);
		await pausa(300);
		if (sinal.aborted) return;
		mira?.tocar();
		await pausa(130);
	}

	/** A tela mudou enquanto a pessoa lia: a luz acompanha, sem rolar de novo. */
	function aoMudar() {
		if (naCapa || !pronta || !motor.passo) return;
		const nova = palco.reler(motor.passo);
		if (!nova) return;
		const mudou =
			nova.alvos.length !== cena.alvos.length || nova.alvos.some((el, i) => el !== cena.alvos[i]);
		cena = nova;
		if (mudou) mira?.apontar(nova.alvos, comMovimento());
		else mira?.acordar();
	}

	function porOnde(item: Element | undefined): string | null {
		if (computador || !item) return null;
		if (item.matches('[href="/menu"]')) return 'No celular, ele abre pelo Menu, na barra de baixo.';
		if (item.closest('.topo-movel')) return 'No celular, ele abre pelo topo da tela.';
		return null;
	}

	// --- Onde cada coisa cabe --------------------------------------------------

	/** Onde o conteúdo está à vista: no celular, entre o topo e o cartão do tour, ou ao lado dele. */
	function area(): Caixa {
		if (computador || !comando) return { x: 0, y: 0, largura: innerWidth, altura: innerHeight };
		const acima = document.querySelector(
			tour.menuMovelSolicitado ? '.gaveta .topo' : '.topo-movel'
		);
		const y = Math.max(0, acima?.getBoundingClientRect().bottom ?? 0);
		if (deitado) {
			const barra = !tour.menuMovelSolicitado && document.querySelector('.barra-inferior');
			const base = barra ? barra.getBoundingClientRect().top : innerHeight;
			return { x: 0, y, largura: comando.offsetLeft - 6, altura: Math.max(0, base - y) };
		}
		return {
			x: 0,
			y,
			largura: innerWidth,
			altura: Math.max(0, comando.getBoundingClientRect().top - 6 - y)
		};
	}

	/** No computador, quem passaria por baixo dos controles para acima deles. */
	function areaDeRolagem(el: Element): Caixa {
		const livre = area();
		if (!computador || !comando) return livre;
		const c = comando.getBoundingClientRect();
		if (el.getBoundingClientRect().right > c.left - 16) livre.altura = c.top - 12;
		return livre;
	}

	let onde: Caixa | null = null;
	function aoDesenhar(alvo: Caixa | null) {
		onde = alvo;
		colocarBalao();
	}

	/** O balão com o texto todo, antes de ir para o lugar: lá, a largura e a altura podem mudar. */
	let inteiro: Tamanho | null = null;

	function medirBalao(b: HTMLElement): Tamanho {
		delete b.dataset.lado;
		b.style.removeProperty('--alto');
		return { largura: b.offsetWidth, altura: b.offsetHeight };
	}

	function colocarBalao() {
		if (!balao || !comando) return;
		inteiro ??= medirBalao(balao);
		const menu = document.querySelector('.lateral')?.getBoundingClientRect().right ?? 0;
		const livre = { x: menu, y: 0, largura: innerWidth - menu, altura: innerHeight };
		const c = comando.getBoundingClientRect();
		const controles = { x: c.x, y: c.y, largura: c.width, altura: c.height };
		const lugar = lugarDoBalao(pronta ? onde : null, inteiro, livre, controles);
		const { alto = innerHeight } = lugar;
		// Em cima dos controles, o que vale é onde ele termina.
		const sobe = lugar.lado === 'junto' ? Math.min(inteiro.altura, alto) : 0;
		balao.dataset.lado = lugar.lado;
		balao.style.setProperty('--alto', `${alto}px`);
		balao.style.setProperty('--seta', `${lugar.seta}px`);
		balao.style.transform =
			`translate(${Math.round(lugar.x)}px, ${Math.round(lugar.y + sobe)}px)` +
			(sobe ? ' translateY(-100%)' : '');
	}

	// Põe o balão no lugar antes do primeiro quadro, para ele não piscar no canto.
	$effect(() => {
		void pronta;
		if (!balao) return;
		inteiro = null;
		untrack(colocarBalao);
	});

	/** A barra de baixo do celular: o cartão fica em cima dela. */
	const ACIMA_DA_BARRA = 64;
	let espaco = 0;

	/**
	 * O fim da tela rola até passar do cartão. O espaço só cresce, para a tela
	 * não pular entre os passos, e segue os que mostram um botão: a abertura do
	 * módulo é um cartão bem maior.
	 */
	function abrirEspaco() {
		const tipo = motor.passo?.tipo;
		if (deitado || !comando || (tipo !== 'tela' && tipo !== 'botao')) return;
		if (comando.offsetHeight <= espaco) return;
		espaco = comando.offsetHeight;
		const { style } = document.documentElement;
		style.setProperty('--tour-rodape', `${espaco + 16}px`);
		style.setProperty('--tour-fundo', `${espaco + ACIMA_DA_BARRA + 16}px`);
	}

	function fecharEspaco() {
		espaco = 0;
		const { style } = document.documentElement;
		style.removeProperty('--tour-rodape');
		style.removeProperty('--tour-fundo');
	}

	// Com o cartão do lado, o app inteiro se aperta na parte que sobra da tela.
	$effect(() => {
		if (!deitado || !comando) return;
		fecharEspaco();
		const { style } = document.documentElement;
		style.setProperty('--tour-lado', `${innerWidth - comando.offsetLeft}px`);
		return () => style.removeProperty('--tour-lado');
	});

	function aoMudarDeTamanho() {
		inteiro = null;
		motor.atualizarPlataforma(innerWidth);
		deitado = matchMedia(DEITADO).matches;
	}

	// --- Andando sozinho -------------------------------------------------------

	const lendo = $derived.by(() => {
		if (!motor.auto || naCapa || !passo) return null;
		const lido = [passo.titulo, passo.texto, passo.quando ?? '', passo.nota ?? ''];
		if (passo.tipo === 'modulo') lido.push(...passo.modulo.pode);
		for (const b of passo.ausentes ?? []) lido.push(b.nome, b.faz);
		return tempoDeLeitura(lido.join(' '));
	});

	$effect(() => {
		void idDoPasso;
		if (lendo === null || !pronta || escondida) return;
		const relogio = setTimeout(() => {
			if (motor.indice < motor.passos.length - 1) motor.avancar();
			else motor.alternarAuto();
		}, lendo);
		return () => clearTimeout(relogio);
	});

	// --- Teclado e foco --------------------------------------------------------

	const fechar = () => void tour.encerrar();

	/** O índice aberto no meio do tour volta para o passo; a capa do começo, não: ela é o tour. */
	function fecharIndice(): boolean {
		if (!naCapa || !motor.indiceAberto) return false;
		motor.fecharCapa();
		return true;
	}

	function focarSeguir() {
		if (!raiz?.isConnected) return;
		raiz.querySelector<HTMLElement>('[data-seguir]')?.focus({ preventScroll: true });
	}

	function explicar(botao: BotaoTour, e: MouseEvent) {
		motor.irPara(botao.id, { semMovimento: e.detail === 0 });
	}

	function focaveis(): HTMLElement[] {
		return [...raiz.querySelectorAll<HTMLElement>('button:not(:disabled), input, a[href]')].filter(
			(el) => el.checkVisibility({ visibilityProperty: true })
		);
	}

	function aoTeclar(e: KeyboardEvent) {
		if (e.key === 'Tab') {
			const todos = focaveis();
			const i = todos.indexOf(document.activeElement as HTMLElement);
			const daVolta = e.shiftKey ? i <= 0 : i === todos.length - 1;
			if (i >= 0 && !daVolta) return;
			e.preventDefault();
			(e.shiftKey ? todos.at(-1) : todos[0])?.focus({ preventScroll: true });
			return;
		}
		if (e.key === 'Escape') {
			e.preventDefault();
			if (!fecharIndice()) fechar();
			return;
		}
		if (naCapa || (e.target as Element).closest?.('input, textarea, select')) return;
		if (e.key === 'ArrowRight') motor.avancar({ semMovimento: true });
		else if (e.key === 'ArrowLeft') motor.voltar({ semMovimento: true });
		else return;
		e.preventDefault();
	}

	// O "voltar" fecha o tour, em vez de trocar a tela por baixo dele.
	beforeNavigate((navegacao) => {
		if (navegacao.type !== 'popstate') return;
		navegacao.cancel();
		fechar();
	});

	// No Android, ele é um pedido que vai para a janela que abriu por último. A gaveta do Menu
	// é uma delas: depois que ela abre, o tour entra de novo na fila.
	$effect(() => {
		void tour.menuMovelSolicitado;
		let saiu = false;
		let soltar = () => {};
		void tick().then(() => {
			if (!saiu) soltar = aoPedirParaFechar({ antes: fecharIndice, fechar });
		});
		return () => {
			saiu = true;
			soltar();
		};
	});

	// Na capa e nos passos, o foco começa no botão que segue.
	$effect(() => {
		void naCapa;
		void tick().then(focarSeguir);
	});

	onMount(() => {
		const antes = document.activeElement as HTMLElement | null;
		if (motor.aqui && telaDaqui) motor.irPara(telaDaqui.id);
		return () => {
			pedido?.abort();
			palco.destruir();
			fecharEspaco();
			void tick().then(() => {
				if (antes?.isConnected) antes.focus({ preventScroll: true });
			});
		};
	});
</script>

<svelte:window onkeydown={aoTeclar} onresize={aoMudarDeTamanho} />
<svelte:document onvisibilitychange={() => (escondida = document.hidden)} />

<div
	class="tour cartao-tour vt-tour"
	class:computador
	class:deitado
	class:para-tras={motor.sentido < 0}
	class:parado={motor.semMovimento}
	role="dialog"
	aria-modal="true"
	aria-label={titulo}
	tabindex="-1"
	style:--mod={passo && !naCapa && passo.tipo !== 'fim'
		? `var(--mod-${passo.modulo.tom})`
		: 'var(--cor-marca)'}
	data-passo={naCapa ? 'capa' : idDoPasso}
	data-pronto={pronta || naCapa}
	data-alvo={cena.alvos.length > 0 ? 'achado' : 'ausente'}
	bind:this={raiz}
>
	<Luz bind:mira pinos={cena.pinos} {area} {aoDesenhar} aoTocar={explicar} />

	{#if naCapa}
		<Capa {telaDaqui} aoFechar={fechar} />
	{:else if passo}
		<section class="comando" class:largo={passo.tipo === 'fim'} bind:this={comando}>
			<Comando {pronta} {lendo} aoFechar={fechar}>
				{#if !computador}
					{#key passo.id}
						<div class="explica {passo.tipo}">
							{#if passo.tipo === 'fim'}<Fim />{:else}<Explicacao {passo} {caminho} />{/if}
						</div>
					{/key}
				{/if}
			</Comando>
		</section>
		{#if comBalao}
			{#key passo.id}
				<div class="balao {passo.tipo}" bind:this={balao}>
					<div class="folha">
						{#if passo.tipo === 'fim'}<Fim />{:else}<Explicacao {passo} />{/if}
					</div>
				</div>
			{/key}
		{/if}
	{/if}

	<p class="visualmente-oculto" role="status" aria-live="polite" aria-atomic="true">
		{#if passo && !naCapa}
			{passo.titulo}. {passo.texto}
			{passo.quando ?? ''}
		{/if}
	</p>
</div>

<style>
	.tour {
		position: fixed;
		inset: 0;
		z-index: 105;
		pointer-events: none;
		outline: none;
		animation: aparecer var(--dur-entrada) var(--ease-saida) both;
	}

	.tour > :global(*) {
		pointer-events: auto;
	}

	.tour > :global(.veu),
	.tour > :global(.pinos),
	.tour > :global(.moldura),
	.tour > :global(.toque) {
		pointer-events: none;
	}

	@keyframes aparecer {
		from {
			opacity: 0;
		}
	}

	/* ---------------- Celular: um cartão, acima da barra de baixo ---------------- */

	.comando {
		position: fixed;
		left: var(--esp-2);
		right: var(--esp-2);
		bottom: calc(64px + env(safe-area-inset-bottom, 0px) + var(--esp-2));
		z-index: 2;
		display: grid;
		gap: var(--esp-3);
		max-width: 520px;
		margin: 0 auto;
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: 18px;
		background: var(--cor-superficie-elevada);
		box-shadow: var(--sombra-3);
		color: var(--cor-texto);
	}

	.explica {
		min-height: 6.5rem;
		max-height: min(46dvh, 380px);
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		animation: entrar var(--dur-rapida) var(--ease-saida) both;
	}

	/* Sem botão para ver por trás, o cartão pode crescer. */
	.explica.modulo,
	.explica.mais,
	.explica.fim {
		max-height: min(60dvh, 540px);
	}

	/* ---------------- Celular deitado: o cartão do lado, de cima a baixo ---------------- */

	.deitado .comando {
		left: auto;
		right: calc(env(safe-area-inset-right, 0px) + var(--esp-2));
		top: var(--esp-2);
		bottom: calc(env(safe-area-inset-bottom, 0px) + var(--esp-2));
		display: flex;
		flex-direction: column;
		width: min(340px, 48vw);
	}

	.deitado .explica {
		flex: 1;
		min-height: 0;
		max-height: none;
	}

	/* ---------------- Computador: controles no canto, explicação no botão ---------------- */

	/* Na janela estreita, os dois ainda cabem um ao lado do outro. */
	.computador {
		--largura-dos-controles: min(372px, 34vw);
	}

	.computador .comando {
		left: auto;
		right: var(--esp-5);
		bottom: var(--esp-5);
		width: var(--largura-dos-controles);
		margin: 0;
	}

	.balao {
		position: fixed;
		left: 0;
		top: 0;
		z-index: 1;
		width: min(336px, 34vw);
		pointer-events: none;
		animation: entrar var(--dur-entrada) var(--ease-saida) both;
	}

	.balao.modulo {
		width: min(400px, 35vw);
	}

	.balao.mais,
	.balao.fim {
		width: 520px;
	}

	.folha {
		max-height: min(var(--alto, 100dvh), 100dvh - 32px);
		overflow-y: auto;
		padding: var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: 16px;
		background: var(--cor-superficie-elevada);
		box-shadow: var(--sombra-3);
		pointer-events: auto;
	}

	.mais .folha {
		max-height: min(var(--alto, 100dvh), 70dvh, 620px);
	}

	/* O texto entra do lado para onde a pessoa andou. É `translate`, e não `transform`,
	   porque a posição do balão já está no `transform` dele. */
	@keyframes entrar {
		from {
			opacity: 0;
			translate: var(--de, 10px) 0;
		}
	}

	.para-tras {
		--de: -10px;
	}

	/* O bico do balão, na direção do botão. */
	.balao::after {
		content: '';
		position: absolute;
		width: 14px;
		height: 14px;
		border: 1px solid var(--cor-linha);
		border-width: 1px 0 0 1px;
		background: var(--cor-superficie-elevada);
		rotate: var(--giro);
	}

	.balao:global([data-lado='centro'])::after,
	.balao:global([data-lado='junto'])::after {
		display: none;
	}

	/* Em cima dos controles, os dois ficam da mesma largura. */
	.balao:global([data-lado='junto']) {
		width: var(--largura-dos-controles);
	}

	.balao:global([data-lado='direita'])::after {
		--giro: -45deg;
		left: -7px;
		top: calc(var(--seta) - 7px);
	}

	.balao:global([data-lado='esquerda'])::after {
		--giro: 135deg;
		right: -7px;
		top: calc(var(--seta) - 7px);
	}

	.balao:global([data-lado='baixo'])::after {
		--giro: 45deg;
		top: -7px;
		left: calc(var(--seta) - 7px);
	}

	.balao:global([data-lado='cima'])::after {
		--giro: 225deg;
		bottom: -7px;
		left: calc(var(--seta) - 7px);
	}

	.parado .explica,
	.parado .balao {
		animation: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.tour,
		.explica,
		.balao {
			animation: none;
		}
	}
</style>
