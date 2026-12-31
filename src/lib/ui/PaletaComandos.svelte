<script lang="ts">
	import { goto } from '$app/navigation';
	import { tick } from 'svelte';
	import Icone, { type NomeIcone } from './Icone.svelte';
	import { itensNavegacao, type TomModulo } from '$lib/navegacao';
	import { recentes } from '$lib/recentes.svelte';
	import { sessao } from '$lib/sessao.svelte';
	import { tema } from '$lib/tema.svelte';
	import { tour } from '$lib/tour/estado.svelte';
	import { pularProximaTransicao } from '$lib/transicoes';

	/**
	 * Paleta de comandos (Ctrl+K / ⌘K, que a Moldura ouve).
	 * Regra rígida de performance e ergonomia (remove-animations / Raycast):
	 * abre e fecha em 0ms — zero animação em atalhos repetidos dezenas de vezes.
	 *
	 * Acessibilidade: <dialog> nativo (focus trap, `inert` no backdrop, devolve
	 * o foco ao fechar), input como `role="combobox"` com
	 * `aria-expanded`/`aria-controls`/`aria-activedescendant`, e opções como
	 * `role="option"` (sem `<button>` aninhado, proibido pelo ARIA 1.2).
	 */
	let {
		aberta = $bindable(false),
		aoTour = undefined
	}: {
		aberta: boolean;
		aoTour?: () => void;
	} = $props();

	const idBase = $props.id();
	const inputId = `${idBase}-busca`;
	const listboxId = `${idBase}-resultados`;

	let busca = $state('');
	let indiceAtivo = $state(0);
	let inputEl: HTMLInputElement | undefined = $state();
	let dialogo: HTMLDialogElement | undefined = $state();
	let listaEl: HTMLUListElement | undefined = $state();
	let gatilhoAntes: HTMLElement | null = null;
	let navegandoAoFechar = false;

	type Opcao = {
		id: string;
		rotulo: string;
		detalhe: string;
		icone: NomeIcone;
		tom: TomModulo;
		/** Rótulo de grupo mostrado antes da primeira opção do grupo (sem busca). */
		grupo?: string;
		executar: () => void;
	};

	const normalizar = (t: string) =>
		t
			.toLocaleLowerCase('pt-BR')
			.normalize('NFD')
			.replace(/\p{Diacritic}/gu, '');

	function irPara(href: string) {
		navegandoAoFechar = true;
		aberta = false;
		pularProximaTransicao();
		goto(href);
	}

	const opcoes = $derived.by((): Opcao[] => {
		const perms = sessao.dados?.permissoes ?? [];
		const recentesOp: Opcao[] = recentes.itens.map((r, i) => ({
			id: `recente:${r.href}`,
			rotulo: r.titulo,
			detalhe: r.modulo,
			icone: r.icone,
			tom: r.tom,
			grupo: i === 0 ? 'Visitados recentemente' : undefined,
			executar: () => irPara(r.href)
		}));

		const rotas: Opcao[] = itensNavegacao(perms).map((item, i) => ({
			id: `rota:${item.href}`,
			rotulo: item.rotulo,
			detalhe: item.descricao,
			icone: item.icone,
			tom: item.tom,
			grupo: i === 0 ? 'Telas' : undefined,
			executar: () => irPara(item.href)
		}));

		const extras: Opcao[] = [
			{
				id: 'rota:/notificacoes',
				rotulo: 'Notificações',
				detalhe: 'Lembretes e avisos recebidos',
				icone: 'sino',
				tom: 'inicio',
				grupo: 'Ações',
				executar: () => irPara('/notificacoes')
			}
		];

		if (perms.includes('event.manage')) {
			extras.push({
				id: 'acao:novo-evento',
				rotulo: 'Novo evento ou PG',
				detalhe: 'Ação rápida',
				icone: 'plus',
				tom: 'eventos',
				executar: () => irPara('/eventos/novo')
			});
		}

		extras.push({
			id: 'acao:tour',
			rotulo: 'Iniciar tour guiado',
			detalhe: 'Cada módulo e cada botão que o seu papel abre',
			icone: 'bussola',
			tom: 'inicio',
			executar: () => {
				navegandoAoFechar = true;
				aberta = false;
				if (aoTour) aoTour();
				else void tour.iniciar();
			}
		});

		extras.push({
			id: 'acao:explicar',
			rotulo: 'Explicar esta tela',
			detalhe: 'O que cada botão daqui faz',
			icone: 'bussola',
			tom: 'inicio',
			executar: () => {
				navegandoAoFechar = true;
				aberta = false;
				void tour.iniciar({ aqui: true });
			}
		});

		extras.push({
			id: 'acao:tema',
			rotulo: 'Alternar tema claro / escuro',
			detalhe: 'Aparência',
			icone: tema.efetivo === 'escuro' ? 'sol' : 'lua',
			tom: 'neutro',
			executar: () => {
				tema.alternar();
				aberta = false;
			}
		});

		return [...recentesOp, ...rotas, ...extras];
	});

	const filtradas = $derived.by(() => {
		const termo = normalizar(busca.trim());
		if (!termo) return opcoes;
		// Na busca, recentes não duplicam a tela de que vieram e não há grupos.
		return opcoes
			.filter((o) => normalizar(o.rotulo).includes(termo) || normalizar(o.detalhe).includes(termo))
			.map((o) => ({ ...o, grupo: undefined }));
	});

	const temResultados = $derived(filtradas.length > 0);

	function voltarAoComeco() {
		indiceAtivo = 0;
		listaEl?.scrollTo(0, 0);
	}

	/** Pelas setas, a lista vai atrás da escolha. */
	function andar(passos: number) {
		if (!temResultados) return;
		indiceAtivo = (indiceAtivo + passos + filtradas.length) % filtradas.length;
		listaEl
			?.querySelector(`[id="${listboxId}-opcao-${indiceAtivo}"]`)
			?.scrollIntoView({ block: 'nearest' });
	}

	$effect(() => {
		filtradas.length;
		voltarAoComeco();
	});

	$effect(() => {
		if (!dialogo) return;
		if (aberta && !dialogo.open) {
			gatilhoAntes = document.activeElement as HTMLElement | null;
			navegandoAoFechar = false;
			busca = '';
			dialogo.showModal();
			voltarAoComeco();
			void tick().then(() => inputEl?.focus());
		} else if (!aberta && dialogo.open) {
			dialogo.close();
			const alvo = gatilhoAntes;
			const navegando = navegandoAoFechar;
			gatilhoAntes = null;
			navegandoAoFechar = false;
			if (!navegando && alvo?.isConnected) {
				void tick().then(() => alvo.focus({ preventScroll: true }));
			}
		}
	});

	function aoTeclarJanela(e: KeyboardEvent) {
		if (!aberta) return;
		if (e.key === 'Escape') {
			e.preventDefault();
			aberta = false;
		} else if (e.key === 'ArrowDown') {
			if (document.activeElement === inputEl) {
				e.preventDefault();
				andar(1);
			}
		} else if (e.key === 'ArrowUp') {
			if (document.activeElement === inputEl) {
				e.preventDefault();
				andar(-1);
			}
		} else if (e.key === 'Enter') {
			// Enter só dispara a opção quando o foco está no input (não sequestra o botão Esc).
			if (document.activeElement === inputEl) {
				const alvo = filtradas[indiceAtivo];
				if (alvo) {
					e.preventDefault();
					alvo.executar();
				}
			}
		}
	}

	function aoClicarOpcao(opcao: Opcao) {
		opcao.executar();
	}
</script>

<svelte:window onkeydown={aoTeclarJanela} />

<dialog
	bind:this={dialogo}
	class="paleta"
	aria-label="Navegação rápida"
	aria-modal="true"
	onclose={() => {
		// Este aviso chega um quadro depois: a busca pode já ter sido aberta de novo.
		if (!dialogo?.open) aberta = false;
	}}
	oncancel={(e) => {
		e.preventDefault();
		aberta = false;
	}}
>
	<div class="paleta-camada">
		<div class="paleta-fundo" aria-hidden="true" onclick={() => (aberta = false)}></div>
		<div class="paleta-caixa">
			<div class="topo-busca">
				<Icone nome="busca" tamanho={18} class="icone-busca" />
				<input
					bind:this={inputEl}
					type="search"
					id={inputId}
					class="entrada"
					placeholder="Ir para tela ou ação…"
					role="combobox"
					aria-label="Buscar tela ou ação"
					aria-expanded={temResultados}
					aria-controls={temResultados ? listboxId : undefined}
					aria-activedescendant={temResultados ? `${listboxId}-opcao-${indiceAtivo}` : undefined}
					aria-autocomplete="list"
					bind:value={busca}
				/>
				<button
					type="button"
					class="tecla-esc"
					onclick={() => (aberta = false)}
					aria-label="Esc — Fechar busca rápida"
				>
					Esc
				</button>
			</div>

			{#if temResultados}
				<ul
					bind:this={listaEl}
					role="listbox"
					id={listboxId}
					aria-label="Atalhos disponíveis"
					class="resultados"
				>
					{#each filtradas as opcao, idx (opcao.id)}
						{#if opcao.grupo}
							<li class="grupo-rotulo" role="presentation">{opcao.grupo}</li>
						{/if}
						<!-- `pointermove`: parado, o mouse também "entra" no que passa por baixo dele. -->
						<li
							class="opcao"
							role="option"
							id={`${listboxId}-opcao-${idx}`}
							aria-selected={idx === indiceAtivo}
							onpointermove={() => (indiceAtivo = idx)}
							onclick={() => aoClicarOpcao(opcao)}
							onkeydown={(e) => {
								if (e.key === 'Enter' || e.key === ' ') {
									e.preventDefault();
									aoClicarOpcao(opcao);
								}
							}}
						>
							<span class="opcao-icone tile-mod" style:--mod="var(--mod-{opcao.tom})">
								<Icone nome={opcao.icone} tamanho={17} />
							</span>
							<span class="opcao-texto">
								<strong>{opcao.rotulo}</strong>
								<span>{opcao.detalhe}</span>
							</span>
							<Icone nome="chevron_direita" tamanho={15} class="seta-icone" />
						</li>
					{/each}
				</ul>
			{/if}

			<div class="estado-vazio" role="status" aria-live="polite">
				{#if !temResultados && busca.trim() !== ''}
					<p class="sem-match">Nenhum atalho para “{busca.trim()}”.</p>
				{/if}
			</div>
		</div>
	</div>
</dialog>

<style>
	.paleta {
		margin: 0;
		padding: 0;
		border: 0;
		background: transparent;
		color: inherit;
		width: 100%;
		height: 100%;
		max-width: none;
		max-height: none;
		overflow: visible;
	}

	.paleta:not([open]) {
		display: none;
	}

	.paleta::backdrop {
		background: transparent;
	}

	/* Zero transição de abertura/fechamento (0ms) por regra de atalho de teclado. */
	.paleta-camada {
		position: fixed;
		inset: 0;
		z-index: 90;
		display: flex;
		align-items: flex-start;
		justify-content: center;
		padding: calc(min(14dvh, 110px) + env(safe-area-inset-top, 0px))
			calc(var(--esp-4) + env(safe-area-inset-right, 0px))
			calc(var(--esp-4) + env(safe-area-inset-bottom, 0px))
			calc(var(--esp-4) + env(safe-area-inset-left, 0px));
	}

	.paleta-fundo {
		position: absolute;
		inset: 0;
		background: var(--cor-overlay);
	}

	.paleta-caixa {
		position: relative;
		z-index: 1;
		width: min(100%, 520px);
		max-height: min(70dvh, 480px);
		display: flex;
		flex-direction: column;
		background: var(--cor-superficie-elevada);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		box-shadow: var(--sombra-3);
		overflow: hidden;
	}

	.topo-busca {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		padding: var(--esp-2) var(--esp-3) var(--esp-2) var(--esp-4);
		border-bottom: 1px solid var(--cor-linha);
	}

	.topo-busca:focus-within {
		outline: 2px solid var(--cor-foco);
		outline-offset: -2px;
	}

	.topo-busca :global(.icone-busca) {
		flex: none;
		color: var(--cor-texto-3);
	}

	.entrada {
		flex: 1;
		min-width: 0;
		min-height: var(--toque-min);
		border: 0;
		background: transparent;
		color: var(--cor-texto);
		font-size: 16px;
	}

	.entrada:focus-visible {
		outline: 2px solid transparent;
	}

	.entrada::-webkit-search-cancel-button {
		-webkit-appearance: none;
	}

	.tecla-esc {
		flex: none;
		min-height: 32px;
		padding: 4px 10px;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-sm);
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
		font-weight: 600;
		cursor: pointer;
	}

	.resultados {
		list-style: none;
		padding: var(--esp-2);
		overflow-y: auto;
		overscroll-behavior: contain;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.opcao-icone {
		width: 32px;
		height: 32px;
	}

	.opcao {
		width: 100%;
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-height: var(--toque-min);
		padding: var(--esp-2) var(--esp-3);
		border: 0;
		border-radius: var(--raio);
		background: transparent;
		color: var(--cor-texto);
		text-align: left;
		cursor: pointer;
		scroll-margin: var(--esp-2);
	}

	/* A primeira do grupo aparece com o nome dele. */
	.grupo-rotulo + .opcao {
		scroll-margin-top: 40px;
	}

	.opcao[aria-selected='true'] {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
	}

	.opcao-texto {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		line-height: 1.3;
	}

	.opcao-texto strong {
		font-size: var(--texto-sm);
		font-weight: 600;
	}

	.opcao-texto span {
		font-size: var(--texto-xs);
		color: var(--cor-texto-3);
	}

	.opcao[aria-selected='true'] .opcao-texto span {
		color: var(--cor-marca);
	}

	.grupo-rotulo {
		padding: var(--esp-2) var(--esp-3) 2px;
		font-size: 0.6875rem;
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: var(--cor-texto-3);
	}

	.sem-match {
		padding: var(--esp-5) var(--esp-4);
		text-align: center;
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	:global(.seta-icone) {
		flex: none;
	}
</style>
