<script lang="ts">
	/**
	 * Tour Guiado interativo do Eagles App.
	 *
	 * - Portalado no `<body>` (`z-index: 105`) para ficar acima da moldura e da gaveta
	 *   do menu móvel quando ela se abre durante o tour.
	 * - Navega de verdade entre módulos, alterna abas/segmentos (`data-aba` / `data-segmento`)
	 *   e abre/fecha a gaveta de módulos no celular com foco luminoso animado.
	 * - Suporta teclado (`←`, `→`, `Esc`), índice saltável por capítulo e modo automático.
	 */
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { movimentoReduzido } from '$lib/transicoes';
	import Icone from '$ui/Icone.svelte';
	import { tour } from './estado.svelte';
	import { calcularPosicaoCartao, type PassoTour, type RetanguloAlvo } from './roteiro';

	const AUTO_MS = 4800;

	let alvoEl = $state<HTMLElement | null>(null);
	let alvoRect = $state<RetanguloAlvo | null>(null);
	let vw = $state(1280);
	let vh = $state(800);
	let cartaoW = $state(360);
	let cartaoH = $state(240);
	let roteiroAberto = $state(false);
	let mostrandoCarregando = $state(false);
	let pulsoChave = $state(0);
	let elementoFocadoAntes: HTMLElement | null = null;

	let seq = 0;
	let timerAuto: ReturnType<typeof setTimeout> | undefined;
	let timerCarregando: ReturnType<typeof setTimeout> | undefined;
	let rafMedir = 0;

	const passo = $derived(tour.passoAtual);
	const ehPrimeiro = $derived(tour.indice <= 0);
	const ehUltimo = $derived(tour.total > 0 && tour.indice >= tour.total - 1);
	const progresso = $derived(tour.total > 0 ? (tour.indice + 1) / tour.total : 0);

	const posicao = $derived(
		calcularPosicaoCartao({
			alvo: alvoRect,
			vw,
			vh,
			cartaoW: Math.max(260, cartaoW),
			cartaoH: Math.max(180, cartaoH),
			plataforma: tour.plataforma,
			preferencia: passo?.ladoDesktop,
			preferenciaMovel: passo?.ladoMovel
		})
	);

	function esperar(ms: number): Promise<void> {
		return new Promise((resolver) => setTimeout(resolver, ms));
	}

	function elementoVisivel(el: HTMLElement | null): el is HTMLElement {
		if (!el || !el.isConnected) return false;
		const r = el.getBoundingClientRect();
		return r.width > 4 && r.height > 4;
	}

	function buscarAlvo(seletores: string[]): HTMLElement | null {
		for (const sel of seletores) {
			const lista = document.querySelectorAll<HTMLElement>(sel);
			for (const el of lista) {
				if (elementoVisivel(el)) return el;
			}
		}
		return null;
	}

	function medirRetangulo(el: HTMLElement | null): RetanguloAlvo | null {
		if (!elementoVisivel(el)) return null;
		const r = el.getBoundingClientRect();
		const pad = 6;
		const left = Math.max(4, r.left - pad);
		const top = Math.max(4, r.top - pad);
		const right = Math.min(vw - 4, r.right + pad);
		const maxAltura =
			el.tagName === 'MAIN' ? Math.min(r.height + pad * 2, vh * 0.42) : r.height + pad * 2;
		const bottom = Math.min(vh - 4, top + maxAltura);
		const width = Math.max(24, right - left);
		const height = Math.max(24, bottom - top);
		return { left, top, width, height };
	}

	function atualizarMedicao() {
		if (typeof window === 'undefined') return;
		vw = window.innerWidth;
		vh = window.innerHeight;
		if (tour.ativo) {
			tour.atualizarPlataforma(vw);
			alvoRect = medirRetangulo(alvoEl);
		}
	}

	function agendarMedicao() {
		if (rafMedir) return;
		rafMedir = requestAnimationFrame(() => {
			rafMedir = 0;
			atualizarMedicao();
		});
	}

	async function aguardarSemEsqueleto(meuSeq: number, maxMs = 950) {
		const limite = performance.now() + maxMs;
		while (performance.now() < limite) {
			if (meuSeq !== seq || !tour.ativo) return;
			if (!document.querySelector('main.conteudo .esqueleto')) return;
			await esperar(60);
		}
	}

	async function tentarClicarAba(passoAtual: PassoTour, meuSeq: number) {
		const acao = passoAtual.clicarAba;
		if (!acao) return;
		const seletor =
			acao.tipo === 'aba'
				? `button[role="tab"][data-aba="${acao.valor}"]`
				: `button[data-segmento="${acao.valor}"]`;
		const limite = performance.now() + 700;
		let btn: HTMLButtonElement | null = null;
		while (performance.now() < limite) {
			if (meuSeq !== seq || !tour.ativo) return;
			const encontrado = document.querySelector<HTMLButtonElement>(seletor);
			if (encontrado && elementoVisivel(encontrado)) {
				btn = encontrado;
				break;
			}
			await esperar(60);
		}
		if (!btn || meuSeq !== seq || !tour.ativo) return;
		const jaAtiva =
			btn.getAttribute('aria-selected') === 'true' ||
			btn.getAttribute('aria-checked') === 'true' ||
			btn.getAttribute('aria-pressed') === 'true' ||
			btn.classList.contains('ativa') ||
			btn.classList.contains('ativo');
		if (!jaAtiva) {
			btn.click();
			await tick();
			await esperar(movimentoReduzido() ? 20 : 210);
		}
	}

	async function executarPasso(passoAtual: PassoTour) {
		const meuSeq = ++seq;
		clearTimeout(timerAuto);
		clearTimeout(timerCarregando);
		roteiroAberto = false;
		tour.navegando = true;
		mostrandoCarregando = false;
		timerCarregando = setTimeout(() => {
			if (meuSeq === seq && tour.navegando) mostrandoCarregando = true;
		}, 240);

		const reduzido = movimentoReduzido();

		// 1. Coordena a gaveta do Menu no celular.
		const abrirGaveta = tour.plataforma === 'mobile' && passoAtual.menuMovelAberto === true;
		if (abrirGaveta && !tour.menuMovelSolicitado) {
			tour.menuMovelSolicitado = true;
			await tick();
			await esperar(reduzido ? 40 : 420);
		} else if (!abrirGaveta && tour.menuMovelSolicitado) {
			tour.menuMovelSolicitado = false;
			await tick();
			await esperar(reduzido ? 30 : 280);
		}
		if (meuSeq !== seq || !tour.ativo) return;

		// 2. Navega para a rota do módulo, se diferente da atual.
		const destino = new URL(passoAtual.rota, window.location.origin);
		const rotaAtual = `${window.location.pathname}${window.location.search}`;
		const rotaDestino = `${destino.pathname}${destino.search}`;
		const precisaNavegar = destino.search
			? rotaAtual !== rotaDestino
			: window.location.pathname !== destino.pathname;
		if (precisaNavegar) {
			await goto(rotaDestino, { keepFocus: true, noScroll: false });
			await tick();
			await esperar(reduzido ? 20 : 180);
		}
		if (meuSeq !== seq || !tour.ativo) return;

		// 3. Aguarda esqueletos de carga rápida (se a API ainda estiver respondendo).
		await aguardarSemEsqueleto(meuSeq);
		if (meuSeq !== seq || !tour.ativo) return;

		// 4. Alterna a aba/segmento interna do módulo, quando o passo pede.
		await tentarClicarAba(passoAtual, meuSeq);
		if (meuSeq !== seq || !tour.ativo) return;

		// 5. Encontra o elemento alvo (com pequena espera para render pós-aba).
		let encontrado: HTMLElement | null = null;
		const limiteAlvo = performance.now() + 550;
		while (performance.now() < limiteAlvo) {
			if (meuSeq !== seq || !tour.ativo) return;
			encontrado = buscarAlvo(passoAtual.seletores);
			if (encontrado) break;
			await esperar(55);
		}
		if (meuSeq !== seq || !tour.ativo) return;

		// 6. Rola suavemente até o alvo quando estiver fora da área visível.
		if (encontrado) {
			const r = encontrado.getBoundingClientRect();
			const fora = r.top < 16 || r.bottom > window.innerHeight - 16;
			if (fora && !encontrado.closest('.lateral, .barra-inferior, .topo-movel')) {
				encontrado.scrollIntoView({
					behavior: reduzido ? 'auto' : 'smooth',
					block: 'center',
					inline: 'nearest'
				});
				await esperar(reduzido ? 20 : 240);
			}
		}
		if (meuSeq !== seq || !tour.ativo) return;

		clearTimeout(timerCarregando);
		mostrandoCarregando = false;
		tour.navegando = false;

		vw = window.innerWidth;
		vh = window.innerHeight;
		alvoEl = encontrado;
		alvoRect = medirRetangulo(encontrado);
		pulsoChave += 1;

		// Re-mede depois do assentamento da fonte/layout (e da animação da gaveta no celular).
		requestAnimationFrame(() => {
			if (meuSeq === seq && tour.ativo) {
				alvoRect = medirRetangulo(alvoEl);
				const cartao = document.querySelector<HTMLElement>('.cartao-tour');
				if (cartao && !cartao.contains(document.activeElement)) {
					cartao.focus({ preventScroll: true });
				}
			}
		});
		if (abrirGaveta && !reduzido) {
			setTimeout(() => {
				if (meuSeq === seq && tour.ativo) {
					alvoRect = medirRetangulo(alvoEl);
				}
			}, 180);
		}
	}

	$effect(() => {
		const ativo = tour.ativo;
		const atual = tour.passoAtual;
		untrack(() => {
			if (!ativo || !atual) {
				seq += 1;
				clearTimeout(timerAuto);
				clearTimeout(timerCarregando);
				alvoEl = null;
				alvoRect = null;
				roteiroAberto = false;
				mostrandoCarregando = false;
				return;
			}
			void executarPasso(atual);
		});
	});

	// Gerencia o foco: salva o elemento previamente focado ao abrir, move o foco
	// para o cartão do tour ao abrir e ao trocar de etapa, e restaura ao encerrar.
	$effect(() => {
		const ativo = tour.ativo;
		const passoAtual = tour.passoAtual;

		if (ativo && !elementoFocadoAntes) {
			elementoFocadoAntes = document.activeElement as HTMLElement | null;
		}

		if (!ativo && elementoFocadoAntes) {
			// Restaura o foco ao elemento que estava ativo antes do tour.
			void tick().then(() => {
				if (elementoFocadoAntes?.isConnected) {
					elementoFocadoAntes.focus({ preventScroll: true });
				}
				elementoFocadoAntes = null;
			});
			return;
		}

		if (ativo && passoAtual) {
			void tick().then(() => {
				const cartao = document.querySelector<HTMLElement>('.cartao-tour');
				if (cartao) {
					cartao.focus({ preventScroll: false });
				}
			});
		}
	});

	// Reprodução automática opcional: aguarda o passo assentar e avança com calma.
	$effect(() => {
		const auto = tour.reproducaoAuto;
		const ativo = tour.ativo;
		const nav = tour.navegando;
		const aberto = roteiroAberto;
		const idx = tour.indice;
		clearTimeout(timerAuto);
		if (!ativo || !auto || nav || aberto) return;
		void idx;
		timerAuto = setTimeout(() => {
			if (tour.ativo && tour.reproducaoAuto && !tour.navegando) {
				tour.avancar();
			}
		}, AUTO_MS);
		return () => clearTimeout(timerAuto);
	});

	function aoTeclar(e: KeyboardEvent) {
		if (!tour.ativo) return;
		if (e.key === 'Tab') {
			const cartao = document.querySelector<HTMLElement>('.cartao-tour');
			if (!cartao) return;
			const focaveis = Array.from(
				cartao.querySelectorAll<HTMLElement>(
					'button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])'
				)
			).filter((el) => el.offsetParent !== null);
			if (focaveis.length === 0) {
				e.preventDefault();
				cartao.focus({ preventScroll: true });
				return;
			}
			const primeiro = focaveis[0]!;
			const ultimo = focaveis[focaveis.length - 1]!;
			const ativo = document.activeElement as HTMLElement | null;
			if (!ativo || !cartao.contains(ativo)) {
				e.preventDefault();
				(e.shiftKey ? ultimo : primeiro).focus({ preventScroll: true });
			} else if (e.shiftKey && (ativo === primeiro || ativo === cartao)) {
				e.preventDefault();
				ultimo.focus({ preventScroll: true });
			} else if (!e.shiftKey && ativo === ultimo) {
				e.preventDefault();
				primeiro.focus({ preventScroll: true });
			}
			return;
		}
		if (e.key === 'Escape') {
			e.preventDefault();
			void tour.encerrar();
		} else if (
			e.key === 'ArrowRight' &&
			!e.defaultPrevented &&
			!(e.target as HTMLElement | null)?.closest(
				'input, textarea, select, [role="combobox"], [role="listbox"], [role="radiogroup"], [role="tablist"], [role="slider"]'
			)
		) {
			e.preventDefault();
			tour.pararAuto();
			tour.avancar();
		} else if (
			e.key === 'ArrowLeft' &&
			!e.defaultPrevented &&
			!(e.target as HTMLElement | null)?.closest(
				'input, textarea, select, [role="combobox"], [role="listbox"], [role="radiogroup"], [role="tablist"], [role="slider"]'
			)
		) {
			e.preventDefault();
			tour.voltar();
		}
	}

	function noCorpo(no: HTMLElement) {
		document.body.appendChild(no);
		return {
			destroy() {
				no.remove();
			}
		};
	}

	onMount(() => {
		vw = window.innerWidth;
		vh = window.innerHeight;
		window.addEventListener('resize', agendarMedicao, { passive: true });
		window.addEventListener('scroll', agendarMedicao, { passive: true, capture: true });
		return () => {
			window.removeEventListener('resize', agendarMedicao);
			window.removeEventListener('scroll', agendarMedicao, true);
			if (rafMedir) cancelAnimationFrame(rafMedir);
		};
	});

	onDestroy(() => {
		clearTimeout(timerAuto);
		clearTimeout(timerCarregando);
		if (rafMedir) cancelAnimationFrame(rafMedir);
	});
</script>

<svelte:window onkeydown={aoTeclar} />

<div class="visualmente-oculto" role="status" aria-live="polite" aria-atomic="true">
	{#if tour.ativo && passo}
		Etapa {tour.indice + 1} de {tour.total}: {passo.titulo}
	{/if}
</div>

{#if tour.ativo && passo}
	<div
		class="tour-raiz"
		class:mobile={tour.plataforma === 'mobile'}
		style:--mod="var(--mod-{passo.tom})"
		use:noCorpo
	>
		<!-- Camada de recorte luminoso sobre o alvo atual -->
		<div class="camada-foco" aria-hidden="true">
			{#if alvoRect}
				<div
					class="foco-alvo"
					style="transform: translate3d({alvoRect.left}px, {alvoRect.top}px, 0); width: {alvoRect.width}px; height: {alvoRect.height}px;"
				>
					{#key pulsoChave}
						<span class="pulso-alvo"></span>
					{/key}
				</div>
			{:else}
				<div class="fundo-geral"></div>
			{/if}
		</div>

		<!-- Cartão flutuante / ancorado com instruções, roteiro e controles -->
		<div
			class="cartao-tour"
			data-lado={posicao.lado}
			role="dialog"
			aria-modal="true"
			aria-label="Tour guiado: {passo.titulo}"
			tabindex="-1"
			bind:clientWidth={cartaoW}
			bind:clientHeight={cartaoH}
			style="transform: translate3d({posicao.left}px, {posicao.top}px, 0);"
		>
			<div class="faixa-topo" aria-hidden="true">
				<span class="faixa-progresso" style:transform="scaleX({progresso})"></span>
			</div>

			<header class="cabeca-tour">
				<div class="identidade">
					<span class="tile-mod cheio icone-passo" aria-hidden="true">
						<Icone nome={passo.icone} tamanho={16} />
					</span>
					<div class="meta-passo">
						<span class="capitulo">{passo.capitulo}</span>
						<button
							type="button"
							class="botao-indice"
							aria-expanded={roteiroAberto}
							onclick={() => {
								tour.pararAuto();
								roteiroAberto = !roteiroAberto;
							}}
						>
							<span class="tabular">{tour.indice + 1} de {tour.total}</span>
							<span class="seta-indice" class:girada={roteiroAberto} aria-hidden="true">▾</span>
						</button>
					</div>
				</div>

				<div class="controles-topo">
					<button
						type="button"
						class="chip-auto"
						class:ligado={tour.reproducaoAuto}
						aria-pressed={tour.reproducaoAuto}
						onclick={() => tour.alternarAuto()}
					>
						{tour.reproducaoAuto ? 'Pausar' : 'Automático'}
					</button>
					<button
						type="button"
						class="botao-fechar"
						aria-label="Fechar tour guiado"
						onclick={() => tour.encerrar()}
					>
						<Icone nome="fechar" tamanho={16} />
					</button>
				</div>
			</header>

			{#if tour.reproducaoAuto && !tour.navegando && !roteiroAberto}
				{#key passo.id}
					<div class="barra-auto" aria-hidden="true">
						<span class="barra-auto-fill" style:animation-duration="{AUTO_MS}ms"></span>
					</div>
				{/key}
			{/if}

			{#if roteiroAberto}
				<nav class="lista-roteiro" aria-label="Etapas do tour">
					<ol>
						{#each tour.passos as item, idx (item.id)}
							<li>
								<button
									type="button"
									class="item-roteiro"
									class:atual={idx === tour.indice}
									class:visitado={idx < tour.indice}
									aria-current={idx === tour.indice ? 'step' : undefined}
									style:--mod="var(--mod-{item.tom})"
									onclick={() => tour.irPara(idx)}
								>
									<span class="ponto-roteiro" aria-hidden="true">
										{#if idx < tour.indice}
											<Icone nome="check" tamanho={11} />
										{/if}
									</span>
									<span class="texto-roteiro">
										<strong>{item.titulo}</strong>
										<span>{item.capitulo}</span>
									</span>
								</button>
							</li>
						{/each}
					</ol>
				</nav>
			{:else}
				{#key passo.id}
					<div class="corpo-tour">
						<h2>{passo.titulo}</h2>
						<p class="descricao">{passo.descricao}</p>
						{#if passo.dica}
							<p class="dica">
								<Icone nome="bussola" tamanho={14} />
								<span>{passo.dica}</span>
							</p>
						{/if}
						{#if mostrandoCarregando}
							<p class="status-carga" role="status">Abrindo tela…</p>
						{/if}
					</div>
				{/key}
			{/if}

			<footer class="rodape-tour">
				<button type="button" class="btn-sec" disabled={ehPrimeiro} onclick={() => tour.voltar()}>
					<Icone nome="chevron_esquerda" tamanho={15} />
					<span>Anterior</span>
				</button>

				<div class="rodape-dir">
					{#if !ehUltimo}
						<button type="button" class="btn-pular" onclick={() => tour.encerrar()}> Sair </button>
					{/if}
					<button
						type="button"
						class="btn-pri"
						onclick={() => {
							tour.pararAuto();
							tour.avancar();
						}}
					>
						<span>{ehUltimo ? 'Concluir tour' : 'Próximo'}</span>
						{#if !ehUltimo}
							<Icone nome="chevron_direita" tamanho={15} />
						{:else}
							<Icone nome="check" tamanho={15} />
						{/if}
					</button>
				</div>
			</footer>
		</div>
	</div>
{/if}

<style>
	.tour-raiz {
		position: fixed;
		inset: 0;
		z-index: 105;
		pointer-events: none;
		animation: entrar-opacidade 180ms var(--ease-saida) both;
	}

	.camada-foco {
		position: fixed;
		inset: 0;
		overflow: hidden;
		pointer-events: none;
	}

	.fundo-geral {
		position: absolute;
		inset: 0;
		background: rgb(14 5 8 / 0.64);
		animation: entrar-opacidade 220ms var(--ease-saida) both;
	}

	.foco-alvo {
		position: fixed;
		left: 0;
		top: 0;
		border-radius: 14px;
		border: 2px solid var(--mod, var(--cor-marca));
		box-shadow:
			0 0 0 9999px rgb(14 5 8 / 0.64),
			0 0 0 4px color-mix(in srgb, var(--mod, var(--cor-marca)) 26%, transparent),
			0 12px 32px rgb(0 0 0 / 0.35);
		transition:
			transform 360ms cubic-bezier(0.22, 1, 0.36, 1),
			width 360ms cubic-bezier(0.22, 1, 0.36, 1),
			height 360ms cubic-bezier(0.22, 1, 0.36, 1),
			border-color 220ms var(--ease-saida);
	}

	.pulso-alvo {
		position: absolute;
		inset: -6px;
		border-radius: 18px;
		border: 2px solid var(--mod, var(--cor-marca));
		opacity: 0;
		animation: pulso-chegada 680ms var(--ease-saida) both;
	}

	/* ---- Cartão de orientação ---- */

	.cartao-tour {
		position: fixed;
		left: 0;
		top: 0;
		z-index: 2;
		width: min(384px, calc(100vw - 24px));
		max-height: calc(100dvh - 32px);
		display: flex;
		flex-direction: column;
		overflow: hidden;
		border: 1px solid color-mix(in srgb, var(--mod, var(--cor-marca)) 34%, var(--cor-linha));
		border-radius: 16px;
		background: var(--cor-superficie-elevada);
		color: var(--cor-texto);
		box-shadow: var(--realce-cartao), var(--sombra-3);
		pointer-events: auto;
		transition:
			transform 340ms cubic-bezier(0.22, 1, 0.36, 1),
			border-color 220ms var(--ease-saida);
	}

	.mobile .cartao-tour {
		width: min(440px, calc(100vw - 24px));
	}

	.mobile .btn-sec,
	.mobile .btn-pri,
	.mobile .btn-pular {
		min-height: var(--toque-min);
	}

	.mobile .chip-auto {
		min-height: 36px;
		padding: 0 12px;
	}

	.mobile .botao-fechar {
		width: 40px;
		height: 40px;
	}

	.faixa-topo {
		height: 3px;
		background: var(--cor-superficie-2);
		overflow: hidden;
	}

	.faixa-progresso {
		display: block;
		width: 100%;
		height: 100%;
		background: var(--mod, var(--cor-marca));
		transform-origin: left center;
		transition:
			transform 320ms var(--ease-saida),
			background-color 220ms var(--ease-saida);
	}

	.cabeca-tour {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
		padding: var(--esp-3) var(--esp-3) var(--esp-2) var(--esp-4);
		border-bottom: 1px solid var(--cor-linha-sutil);
	}

	.identidade {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-width: 0;
	}

	.icone-passo {
		width: 32px;
		height: 32px;
		border-radius: 10px;
	}

	.meta-passo {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		min-width: 0;
		line-height: 1.2;
	}

	.capitulo {
		font-size: 0.6875rem;
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--mod, var(--cor-marca));
	}

	.botao-indice {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-height: 36px;
		padding: 2px 4px;
		margin-left: -4px;
		border: 0;
		border-radius: var(--raio-sm);
		background: transparent;
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
		font-weight: 700;
		white-space: nowrap;
		cursor: pointer;
	}

	.mobile .botao-indice {
		min-height: var(--toque-min);
	}

	.seta-indice {
		display: inline-block;
		transition: transform 180ms var(--ease-saida);
	}

	.seta-indice.girada {
		transform: rotate(180deg);
	}

	.controles-topo {
		display: flex;
		align-items: center;
		gap: 4px;
		flex: none;
	}

	.chip-auto {
		height: 30px;
		padding: 0 10px;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			border-color var(--transicao),
			color var(--transicao);
	}

	.chip-auto.ligado {
		border-color: var(--mod, var(--cor-marca));
		background: var(--mod, var(--cor-marca));
		color: var(--mod-sobre);
	}

	.botao-fechar {
		display: inline-grid;
		place-items: center;
		width: 34px;
		height: 34px;
		border: 0;
		border-radius: var(--raio);
		background: transparent;
		color: var(--cor-texto-2);
		cursor: pointer;
		transition:
			background-color var(--transicao),
			color var(--transicao);
	}

	@media (hover: hover) and (pointer: fine) {
		.botao-fechar:hover {
			background: var(--cor-superficie-2);
			color: var(--cor-texto);
		}

		.chip-auto:hover {
			border-color: var(--cor-linha-forte);
			color: var(--cor-texto);
		}
	}

	.barra-auto {
		height: 2px;
		background: var(--cor-linha-sutil);
		overflow: hidden;
	}

	.barra-auto-fill {
		display: block;
		width: 100%;
		height: 100%;
		background: var(--mod, var(--cor-marca));
		transform-origin: left center;
		animation: encher-auto linear forwards;
	}

	.corpo-tour {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding: var(--esp-4);
		animation: texto-entrar 200ms var(--ease-saida) both;
	}

	.corpo-tour h2 {
		font-size: var(--texto-lg);
		font-weight: 800;
		line-height: 1.2;
		color: var(--cor-texto);
	}

	.descricao {
		font-size: var(--texto-sm);
		line-height: 1.5;
		color: var(--cor-texto-2);
	}

	.dica {
		display: flex;
		align-items: flex-start;
		gap: 7px;
		padding: var(--esp-2) var(--esp-3);
		border-radius: var(--raio);
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
		font-weight: 600;
		line-height: 1.4;
	}

	.dica :global(svg) {
		flex: none;
		margin-top: 1px;
		color: var(--mod, var(--cor-marca));
	}

	.status-carga {
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-texto-3);
	}

	/* ---- Lista saltável do roteiro ---- */

	.lista-roteiro {
		max-height: min(44dvh, 280px);
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: var(--esp-2);
	}

	.lista-roteiro ol {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.item-roteiro {
		width: 100%;
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		padding: 6px var(--esp-3);
		border: 0;
		border-radius: var(--raio);
		background: transparent;
		color: var(--cor-texto);
		text-align: left;
		cursor: pointer;
		transition: background-color var(--transicao);
	}

	.item-roteiro.atual {
		background: color-mix(in srgb, var(--mod, var(--cor-marca)) 14%, var(--cor-superficie));
	}

	@media (hover: hover) and (pointer: fine) {
		.item-roteiro:hover {
			background: var(--cor-superficie-2);
		}
	}

	.ponto-roteiro {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: 18px;
		height: 18px;
		border-radius: var(--raio-cheio);
		border: 2px solid var(--mod, var(--cor-marca));
		background: transparent;
		color: var(--mod-sobre);
	}

	.item-roteiro.visitado .ponto-roteiro,
	.item-roteiro.atual .ponto-roteiro {
		background: var(--mod, var(--cor-marca));
	}

	.texto-roteiro {
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: 1.25;
	}

	.texto-roteiro strong {
		font-size: var(--texto-xs);
		font-weight: 700;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.texto-roteiro span {
		font-size: 0.6875rem;
		color: var(--cor-texto-3);
	}

	/* ---- Rodapé ---- */

	.rodape-tour {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
		padding: var(--esp-2) var(--esp-3) var(--esp-3);
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.rodape-dir {
		display: flex;
		align-items: center;
		gap: var(--esp-1);
	}

	.btn-sec,
	.btn-pri,
	.btn-pular {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 5px;
		min-height: 40px;
		padding: 0 12px;
		border-radius: var(--raio);
		font-size: var(--texto-sm);
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			border-color var(--transicao),
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.btn-sec {
		border: 1px solid var(--cor-linha);
		background: var(--cor-superficie);
		color: var(--cor-texto);
	}

	.btn-sec:disabled {
		opacity: 0.4;
		cursor: default;
	}

	.btn-pular {
		border: 0;
		background: transparent;
		color: var(--cor-texto-3);
		padding: 0 10px;
	}

	.btn-pri {
		border: 1px solid transparent;
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
		padding: 0 15px;
	}

	.btn-sec:not(:disabled):active,
	.btn-pri:active,
	.btn-pular:active {
		transform: scale(0.96);
	}

	@media (hover: hover) and (pointer: fine) {
		.btn-sec:not(:disabled):hover {
			background: var(--cor-superficie-2);
			border-color: var(--cor-linha-forte);
		}

		.btn-pular:hover {
			color: var(--cor-texto);
			background: var(--cor-superficie-2);
		}

		.btn-pri:hover {
			background: var(--cor-marca-hover);
		}
	}

	@keyframes entrar-opacidade {
		from {
			opacity: 0;
		}
	}

	@keyframes pulso-chegada {
		0% {
			opacity: 0.85;
			transform: scale(0.96);
		}
		100% {
			opacity: 0;
			transform: scale(1.06);
		}
	}

	@keyframes texto-entrar {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}

	@keyframes encher-auto {
		from {
			transform: scaleX(0);
		}
		to {
			transform: scaleX(1);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.foco-alvo,
		.cartao-tour,
		.faixa-progresso,
		.seta-indice {
			transition: none;
		}

		.pulso-alvo,
		.corpo-tour,
		.tour-raiz,
		.fundo-geral,
		.barra-auto-fill {
			animation: none;
		}

		.btn-sec:active,
		.btn-pri:active,
		.btn-pular:active {
			transform: none;
		}
	}
</style>
