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
	 * Paleta de comandos (Ctrl+K / ⌘K).
	 * Regra rígida de performance e ergonomia (remove-animations / Raycast):
	 * abre e fecha em 0ms — zero animação em atalhos repetidos dezenas de vezes.
	 */
	let {
		aberta = $bindable(false),
		aoTour = undefined
	}: {
		aberta: boolean;
		aoTour?: () => void;
	} = $props();

	let busca = $state('');
	let indiceAtivo = $state(0);
	let inputEl: HTMLInputElement | undefined = $state();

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
			detalhe: 'Conheça os módulos e abas liberados para você',
			icone: 'bussola',
			tom: 'inicio',
			executar: () => {
				aberta = false;
				if (aoTour) aoTour();
				else void tour.iniciar();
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

	$effect(() => {
		filtradas.length;
		indiceAtivo = 0;
	});

	$effect(() => {
		if (aberta) {
			busca = '';
			indiceAtivo = 0;
			tick().then(() => inputEl?.focus());
		}
	});

	function aoTeclarJanela(e: KeyboardEvent) {
		if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
			e.preventDefault();
			aberta = !aberta;
			return;
		}
		if (!aberta) return;
		if (e.key === 'Escape') {
			e.preventDefault();
			aberta = false;
		} else if (e.key === 'ArrowDown') {
			e.preventDefault();
			if (filtradas.length > 0) indiceAtivo = (indiceAtivo + 1) % filtradas.length;
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			if (filtradas.length > 0) {
				indiceAtivo = (indiceAtivo - 1 + filtradas.length) % filtradas.length;
			}
		} else if (e.key === 'Enter') {
			const alvo = filtradas[indiceAtivo];
			if (alvo) {
				e.preventDefault();
				alvo.executar();
			}
		}
	}
</script>

<svelte:window onkeydown={aoTeclarJanela} />

{#if aberta}
	<div class="paleta-camada">
		<div class="paleta-fundo" aria-hidden="true" onclick={() => (aberta = false)}></div>
		<div class="paleta-caixa" role="dialog" aria-modal="true" aria-label="Navegação rápida">
			<div class="topo-busca">
				<Icone nome="busca" tamanho={18} class="icone-busca" />
				<input
					bind:this={inputEl}
					type="search"
					class="entrada"
					placeholder="Ir para tela ou ação…"
					aria-label="Buscar tela ou ação"
					bind:value={busca}
				/>
				<button
					type="button"
					class="tecla-esc"
					onclick={() => (aberta = false)}
					aria-label="Fechar busca rápida"
				>
					Esc
				</button>
			</div>

			<ul class="resultados" role="listbox" aria-label="Atalhos disponíveis">
				{#if filtradas.length === 0}
					<li class="sem-match">Nenhum atalho para “{busca.trim()}”.</li>
				{:else}
					{#each filtradas as opcao, idx (opcao.id)}
						{#if opcao.grupo}
							<li class="grupo-rotulo" role="presentation">{opcao.grupo}</li>
						{/if}
						<li role="option" aria-selected={idx === indiceAtivo}>
							<button
								type="button"
								class="opcao"
								class:ativa={idx === indiceAtivo}
								onmouseenter={() => (indiceAtivo = idx)}
								onclick={opcao.executar}
							>
								<span class="opcao-icone tile-mod" style:--mod="var(--mod-{opcao.tom})">
									<Icone nome={opcao.icone} tamanho={17} />
								</span>
								<span class="opcao-texto">
									<strong>{opcao.rotulo}</strong>
									<span>{opcao.detalhe}</span>
								</span>
								<Icone nome="chevron_direita" tamanho={15} class="seta-icone" />
							</button>
						</li>
					{/each}
				{/if}
			</ul>
		</div>
	</div>
{/if}

<style>
	/* Zero transição de abertura/fechamento (0ms) por regra de atalho de teclado. */
	.paleta-camada {
		position: fixed;
		inset: 0;
		z-index: 90;
		display: flex;
		align-items: flex-start;
		justify-content: center;
		padding: min(14vh, 110px) var(--esp-4) var(--esp-4);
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
		outline: none;
	}

	.entrada::-webkit-search-cancel-button {
		-webkit-appearance: none;
	}

	.tecla-esc {
		flex: none;
		padding: 4px 8px;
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
	}

	.opcao.ativa {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
	}

	.opcao-icone {
		width: 32px;
		height: 32px;
	}

	.grupo-rotulo {
		padding: var(--esp-2) var(--esp-3) 2px;
		font-size: 0.6875rem;
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: var(--cor-texto-3);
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

	.opcao.ativa .opcao-texto span {
		color: var(--cor-marca);
		opacity: 0.85;
	}

	.sem-match {
		padding: var(--esp-5) var(--esp-4);
		text-align: center;
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}
</style>
