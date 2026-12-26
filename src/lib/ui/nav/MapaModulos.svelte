<!-- No celular, o Menu baixa depois da abertura: com o estilo junto, ele nunca abre sem o visual. -->
<svelte:options css="injected" />

<script lang="ts">
	import Icone from '../Icone.svelte';
	import Segmentos from '../Segmentos.svelte';
	import Saudacao from './Saudacao.svelte';
	import {
		TITULO_SECAO,
		contagemPendente,
		estaAtivo,
		type ItemNav,
		type Pendencias,
		type Secao
	} from '$lib/navegacao';
	import { instalacao } from '$lib/alertas/instalacao.svelte';
	import { recentes } from '$lib/recentes.svelte';
	import type { ProximoEvento } from '$lib/sessao.svelte';
	import { tema, type PreferenciaTema } from '$lib/tema.svelte';

	/**
	 * Mapa dos módulos: a grade colorida do "Menu" no celular (gaveta) e da
	 * tela /menu. Cada módulo é um ladrilho com o seu tom e ícone — a forma de
	 * navegar de uma tela de início de celular, que todo mundo já conhece.
	 *
	 * Os ladrilhos entram em cascata curta ao abrir (ocasional, nunca bloqueia
	 * o toque). Com movimento reduzido, só aparecem.
	 */
	let {
		itens,
		caminho,
		nome = null,
		proximoEvento = null,
		pendencias = null,
		saindo = false,
		animarEntrada = true,
		nivelTitulo = 3,
		aoEscolher = undefined,
		aoTour = undefined,
		aoSair
	}: {
		itens: ItemNav[];
		caminho: string;
		nome?: string | null;
		proximoEvento?: ProximoEvento | null;
		pendencias?: Pendencias | null;
		saindo?: boolean;
		animarEntrada?: boolean;
		nivelTitulo?: 2 | 3;
		aoEscolher?: () => void;
		aoTour?: () => void;
		aoSair: () => void;
	} = $props();

	const idBase = $props.id();
	const tagTitulo = $derived(nivelTitulo === 2 ? 'h2' : 'h3');

	const SECOES: Secao[] = ['dia_a_dia', 'cuidar', 'administrar'];
	const NOME_SECAO: Record<Secao, string> = {
		dia_a_dia: 'Dia a dia',
		cuidar: TITULO_SECAO.cuidar ?? 'Cuidar',
		administrar: TITULO_SECAO.administrar ?? 'Administrar',
		conta: TITULO_SECAO.conta ?? 'Sua conta'
	};

	const grupos = $derived(
		SECOES.map((secao) => ({ secao, itens: itens.filter((i) => i.secao === secao) })).filter(
			(g) => g.itens.length > 0
		)
	);
	const conta = $derived(itens.filter((i) => i.secao === 'conta'));
	// Ordem global dos ladrilhos, para a cascata atravessar as seções.
	const ordem = $derived(new Map(grupos.flatMap((g) => g.itens).map((i, n) => [i.href, n])));

	const OPCOES_TEMA: ReadonlyArray<{ valor: PreferenciaTema; rotulo: string }> = [
		{ valor: 'sistema', rotulo: 'Sistema' },
		{ valor: 'claro', rotulo: 'Claro' },
		{ valor: 'escuro', rotulo: 'Escuro' }
	];

	/** Os passos do iPhone, abertos aqui mesmo. Só quem precisa deles baixa. */
	let Passos = $state.raw<typeof import('$lib/alertas/PassosNoIphone.svelte').default>();

	async function instalar() {
		if (!instalacao.porPassos) await instalacao.instalar();
		else if (Passos) Passos = undefined;
		else Passos = (await import('$lib/alertas/PassosNoIphone.svelte')).default;
	}
</script>

<div class="mapa" class:animar={animarEntrada}>
	{#if nome}
		<Saudacao {nome} {proximoEvento} />
	{/if}

	{#if recentes.itens.length > 0}
		<section class="secao" aria-labelledby="{idBase}-recentes">
			<svelte:element this={tagTitulo} class="titulo-secao" id="{idBase}-recentes"
				>Visitados recentemente</svelte:element
			>
			<ul class="recentes">
				{#each recentes.itens as r (r.href)}
					<li>
						<a href={r.href} class="recente" style:--mod="var(--mod-{r.tom})" onclick={aoEscolher}>
							<span class="tile-mod"><Icone nome={r.icone} tamanho={15} /></span>
							<span class="recente-texto">
								<strong>{r.titulo}</strong>
								<span>{r.modulo}</span>
							</span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#each grupos as grupo (grupo.secao)}
		<section class="secao" aria-labelledby="{idBase}-{grupo.secao}">
			<svelte:element this={tagTitulo} class="titulo-secao" id="{idBase}-{grupo.secao}"
				>{NOME_SECAO[grupo.secao]}</svelte:element
			>
			<ul class="grade">
				{#each grupo.itens as item (item.href)}
					{@const ativo = estaAtivo(caminho, item.href)}
					{@const pendentes = contagemPendente(item.href, pendencias)}
					<li style:--ordem={ordem.get(item.href) ?? 0}>
						<a
							href={item.href}
							class="ladrilho"
							aria-current={ativo ? 'page' : undefined}
							style:--mod="var(--mod-{item.tom})"
							onclick={aoEscolher}
						>
							<span class="tile-mod" class:cheio={ativo}>
								<Icone nome={item.icone} tamanho={22} />
							</span>
							<span class="ladrilho-rotulo">{item.rotulo}</span>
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
		</section>
	{/each}

	<section class="secao" aria-labelledby="{idBase}-conta">
		<svelte:element this={tagTitulo} class="titulo-secao" id="{idBase}-conta"
			>{NOME_SECAO.conta}</svelte:element
		>
		<ul class="lista">
			{#each conta as item (item.href)}
				<li>
					<a
						href={item.href}
						class="linha linha-interativa"
						aria-current={estaAtivo(caminho, item.href) ? 'page' : undefined}
						onclick={aoEscolher}
					>
						<Icone nome={item.icone} tamanho={19} />
						<span>{item.rotulo}</span>
						<Icone nome="chevron_direita" tamanho={16} class="seta-icone" />
					</a>
				</li>
			{/each}
			{#if aoTour}
				<li>
					<button type="button" class="linha linha-interativa" onclick={aoTour}>
						<Icone nome="bussola" tamanho={19} />
						<span>Tour guiado</span>
						<Icone nome="chevron_direita" tamanho={16} class="seta-icone" />
					</button>
				</li>
			{/if}
			{#if instalacao.comUmToque || instalacao.porPassos}
				<li>
					<button
						type="button"
						class="linha linha-interativa"
						aria-expanded={instalacao.porPassos ? Boolean(Passos) : undefined}
						onclick={instalar}
					>
						<Icone nome="baixar" tamanho={19} />
						<span>Instalar o app</span>
						<Icone
							nome="chevron_direita"
							tamanho={16}
							class={instalacao.porPassos ? 'seta-passos' : 'seta-icone'}
						/>
					</button>
					{#if Passos}
						<div class="passos"><Passos /></div>
					{/if}
				</li>
			{/if}
		</ul>
	</section>

	<div class="tema">
		<span class="tema-rotulo">Aparência</span>
		<Segmentos
			opcoes={OPCOES_TEMA}
			valor={tema.atual}
			rotuloGrupo="Aparência do aplicativo"
			papel="radiogroup"
			aoTrocar={(v) => tema.definir(v)}
		/>
	</div>

	<button type="button" class="linha sair" onclick={aoSair} disabled={saindo}>
		<Icone nome="sair" tamanho={19} />
		<span>{saindo ? 'Saindo…' : 'Sair da conta'}</span>
	</button>
</div>

<style>
	.mapa {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.secao {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.titulo-secao {
		font-family: var(--fonte);
		font-size: var(--texto-xs);
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: var(--cor-texto-3);
		padding-left: var(--esp-1);
	}

	/* --- Ladrilhos ------------------------------------------------------- */

	.grade {
		list-style: none;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
		gap: var(--esp-2);
	}

	.grade li {
		container-type: inline-size;
	}

	.ladrilho {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--esp-2);
		min-height: 96px;
		height: 100%;
		padding: var(--esp-3) 2px;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		/* O nome mais comprido cabe inteiro numa linha, também no celular estreito. */
		font-size: min(var(--texto-sm), 11.8cqi);
		font-weight: 600;
		line-height: 1.25;
		text-align: center;
		text-decoration: none;
		transition:
			border-color var(--transicao),
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.ladrilho .tile-mod {
		width: 44px;
		height: 44px;
		border-radius: 13px;
	}

	.ladrilho-rotulo {
		overflow-wrap: anywhere;
	}

	.ladrilho[aria-current='page'] {
		border-color: color-mix(in srgb, var(--mod) 45%, var(--cor-linha));
		background: color-mix(in srgb, var(--mod) 7%, var(--cor-superficie));
		font-weight: 800;
	}

	.ladrilho:active {
		transform: scale(0.96);
	}

	@media (hover: hover) and (pointer: fine) {
		.ladrilho:hover {
			border-color: color-mix(in srgb, var(--mod) 40%, var(--cor-linha));
			opacity: 1;
		}
	}

	.contagem {
		position: absolute;
		top: 8px;
		right: 8px;
		min-width: 20px;
		height: 20px;
		padding: 0 6px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border-radius: var(--raio-cheio);
		background: var(--mod);
		color: var(--mod-sobre);
		font-size: 0.6875rem;
		font-weight: 800;
		font-variant-numeric: tabular-nums;
	}

	/* Cascata curta ao abrir: atrasos que encolhem (√n), no máximo ~160 ms. */
	.animar .grade li {
		animation: chegar 240ms var(--ease-saida) both;
		animation-delay: calc(sqrt(min(var(--ordem), 12)) * 46ms);
	}

	@keyframes chegar {
		from {
			opacity: 0;
			transform: translateY(8px) scale(0.97);
		}
	}

	/* --- Recentes -------------------------------------------------------- */

	.recentes {
		list-style: none;
		padding: 0;
		display: flex;
		gap: var(--esp-2);
		overflow-x: auto;
		scrollbar-width: none;
		margin-inline: calc(var(--esp-1) * -1);
		padding-inline: var(--esp-1);
		scroll-snap-type: x proximity;
	}

	.recentes::-webkit-scrollbar {
		display: none;
	}

	.recentes li {
		scroll-snap-align: start;
	}

	.recente {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: 48px;
		max-width: 220px;
		padding: var(--esp-1) var(--esp-3) var(--esp-1) var(--esp-1);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		text-decoration: none;
		transition: transform var(--dur-toque) var(--ease-saida);
	}

	.recente .tile-mod {
		width: 34px;
		height: 34px;
	}

	.recente:active {
		transform: scale(0.97);
	}

	.recente-texto {
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: 1.25;
	}

	.recente-texto strong {
		font-size: var(--texto-sm);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.recente-texto span {
		font-size: var(--texto-xs);
		color: var(--cor-texto-3);
	}

	/* --- Conta, aparência e saída --------------------------------------- */

	.lista {
		list-style: none;
		padding: 0;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		overflow: hidden;
	}

	.lista li + li {
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.linha {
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
		transition: background-color var(--transicao);
	}

	.linha:active {
		background: var(--cor-superficie-2);
	}

	.linha[aria-current='page'] {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
	}

	.linha span {
		flex: 1;
		min-width: 0;
	}

	.linha :global(.seta-passos) {
		flex: none;
		color: var(--cor-texto-3);
		transition: transform var(--dur-entrada) var(--ease-saida);
	}

	.linha[aria-expanded='true'] :global(.seta-passos) {
		transform: rotate(90deg);
	}

	.passos {
		padding: 0 var(--esp-4) var(--esp-4);
	}

	.tema {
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

	.tema-rotulo {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.sair {
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		color: var(--cor-erro);
	}

	.sair:disabled {
		opacity: 0.6;
		cursor: progress;
	}

	@media (prefers-reduced-motion: reduce) {
		.animar .grade li {
			animation-name: chegar-opacidade;
			animation-duration: 160ms;
			animation-delay: 0ms;
		}
		.ladrilho:active,
		.recente:active {
			transform: none;
		}
	}

	@keyframes chegar-opacidade {
		from {
			opacity: 0;
		}
	}
</style>
