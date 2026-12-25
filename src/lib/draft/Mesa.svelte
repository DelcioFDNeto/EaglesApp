<script lang="ts">
	import { tick } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import FotoCheia from '$ui/FotoCheia.svelte';
	import { guardarLugares } from '$ui/deslocar';
	import { movimentoReduzido } from '$lib/transicoes';
	import {
		ATRIBUTOS,
		formatarAltura,
		formatarMedia,
		type TimeDraftCalculado
	} from '$shared/atributos';
	import { moverPessoa, NAIPES, naipesDe, timeDaPessoa, trocarPessoas } from '$shared/draft';
	import NaipeIcone from './NaipeIcone.svelte';
	import { corDoNaipe } from './naipes';
	import type { PessoaDraft } from './tipos';

	/**
	 * Os times na mesa. Tocar em alguém o põe na mão: a barra no pé diz para onde levar, e tocar em
	 * outra pessoa troca as duas. Com mouse, também dá para arrastar.
	 *
	 * Movimento: as pessoas são distribuídas ao montar e deslizam de um time para o outro ao mudar.
	 * Pelo teclado, tudo na hora.
	 */
	let {
		times,
		pessoas,
		rodada,
		aoMudar,
		aoRenomear
	}: {
		times: TimeDraftCalculado[];
		pessoas: Map<string, PessoaDraft>;
		/** Muda quando a mesa é montada do zero: as pessoas são distribuídas de novo. */
		rodada: number;
		aoMudar: (times: TimeDraftCalculado[]) => void;
		aoRenomear: (i: number, nome: string) => void;
	} = $props();

	let raiz: HTMLElement | undefined = $state();
	let naMao = $state<string | null>(null);
	/** O time debaixo de quem está sendo arrastado. */
	let alvo = $state(-1);
	let aviso = $state('');

	const total = $derived(times.reduce((n, t) => n + t.membros.length, 0));
	/** Menos de um segundo para distribuir todo mundo, sejam 10 ou 80. */
	const passo = $derived(Math.min(28, 900 / Math.max(1, total)));
	const pessoaNaMao = $derived(
		times.flatMap((t) => t.membros).find((m) => m.personId === naMao) ?? null
	);
	const timeNaMao = $derived(timeDaPessoa(times, naMao));
	const curto = (nome: string) => nome.trim().split(/\s+/)[0]!;

	// Se a mesa muda por fora (outra combinação), ninguém fica na mão.
	$effect(() => {
		if (naMao && timeNaMao === -1) naMao = null;
	});

	/** Aplica a mudança com cada pessoa deslizando do lugar antigo para o novo. */
	export async function mudar(novos: TimeDraftCalculado[], comMovimento: boolean) {
		const soltar = comMovimento && raiz && !movimentoReduzido() ? guardarLugares(raiz) : null;
		naMao = null;
		alvo = -1;
		aoMudar(novos);
		if (!soltar) return;
		await tick();
		soltar();
	}

	function levar(id: string, destino: number, comMovimento = true) {
		const quem = times.flatMap((t) => t.membros).find((m) => m.personId === id);
		const novos = moverPessoa(times, id, destino);
		if (novos !== times && quem) aviso = `${quem.nome} foi para ${times[destino]!.nome}.`;
		void mudar(novos, comMovimento);
	}

	function trocar(umId: string, outroId: string, comMovimento = true) {
		const nomes = [umId, outroId].map(
			(id) => times.flatMap((t) => t.membros).find((m) => m.personId === id)?.nome
		);
		const novos = trocarPessoas(times, umId, outroId);
		if (novos !== times) aviso = `${nomes[0]} e ${nomes[1]} trocaram de time.`;
		void mudar(novos, comMovimento);
	}

	function tocar(id: string, e: MouseEvent) {
		if (!naMao || naMao === id) {
			naMao = naMao === id ? null : id;
			return;
		}
		if (timeDaPessoa(times, id) === timeNaMao) naMao = id;
		else trocar(naMao, id, e.detail > 0);
	}

	// --- Arrastar (só com mouse) -------------------------------------------------------------------

	function pegar(e: DragEvent, id: string) {
		naMao = id;
		e.dataTransfer?.setData('text/plain', id);
		if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
	}

	function soltarNoTime(e: DragEvent, t: number) {
		if (!naMao) return;
		e.preventDefault();
		const sobre = (e.target as HTMLElement).closest<HTMLElement>('[data-lugar]')?.dataset.lugar;
		if (sobre && sobre !== naMao && timeDaPessoa(times, sobre) !== timeNaMao) trocar(naMao, sobre);
		else levar(naMao, t);
	}
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape' && naMao) naMao = null;
	}}
/>

<div class="mesa tema-escuro" bind:this={raiz} style="--passo: {passo}ms">
	{#key rodada}
		{#each times as time, t (t)}
			<section
				class="time"
				class:alvo={alvo === t && t !== timeNaMao}
				aria-label={time.nome}
				ondragover={(e) => {
					if (!naMao) return;
					e.preventDefault();
					alvo = t;
				}}
				ondrop={(e) => soltarNoTime(e, t)}
			>
				<input
					class="nome-do-time"
					value={time.nome}
					maxlength="40"
					aria-label="Nome do time {t + 1}"
					autocomplete="off"
					oninput={(e) => aoRenomear(t, e.currentTarget.value)}
				/>
				<p class="resumo">
					{time.totalMembros}
					{time.totalMembros === 1 ? 'pessoa' : 'pessoas'}{#if time.medias.geral !== null}, média
						<strong>{formatarMedia(time.medias.geral)}</strong>{/if}
				</p>
				{#if time.medias.geral !== null}
					<ul class="notas" aria-label="Médias de {time.nome}">
						{#each ATRIBUTOS as { chave } (chave)}
							<li>
								<span style="color: {corDoNaipe(chave)}">
									<NaipeIcone naipe={chave} tamanho="13px" />
								</span>
								<span class="visualmente-oculto">{NAIPES[chave].rotulo}</span>
								{formatarMedia(time.medias[chave])}
							</li>
						{/each}
					</ul>
				{/if}

				<ul class="gente">
					{#each time.membros as m, i (m.personId)}
						{@const p = pessoas.get(m.personId)}
						{@const naipe = naipesDe(m)[0]}
						<li data-lugar={m.personId} style="--i: {i * times.length + t}">
							<button
								type="button"
								class="pessoa"
								class:na-mao={naMao === m.personId}
								aria-pressed={naMao === m.personId}
								title={m.nome}
								draggable="true"
								ondragstart={(e) => pegar(e, m.personId)}
								ondragend={() => {
									alvo = -1;
									naMao = null;
								}}
								onclick={(e) => tocar(m.personId, e)}
							>
								<span class="rosto"><FotoCheia src={p?.fotoUrl} nome={m.nome} /></span>
								<span class="quem">
									<strong>{p?.apelido?.trim() || curto(m.nome)}</strong>
									<span>{m.nome.trim().split(/\s+/).slice(1).join(' ')}</span>
								</span>
								{#if naipe}
									<span class="naipe" style="color: {corDoNaipe(naipe)}">
										<NaipeIcone {naipe} tamanho="15px" />
									</span>
									<span class="visualmente-oculto">{NAIPES[naipe].rotulo}</span>
								{/if}
							</button>
						</li>
					{:else}
						<li class="vazio">Ninguém aqui ainda.</li>
					{/each}
				</ul>
				{#if time.medias.alturaCm}
					<p class="altura">Altura média {formatarAltura(time.medias.alturaCm)}</p>
				{/if}
			</section>
		{/each}
	{/key}
</div>

<p class="visualmente-oculto" role="status">{aviso}</p>

{#if pessoaNaMao}
	<div class="barra" data-no-rodape role="group" aria-label="Mudar {pessoaNaMao.nome} de time">
		<p>Levar <strong>{pessoaNaMao.nome}</strong> para</p>
		<div class="destinos">
			{#each times as time, t (t)}
				{#if t !== timeNaMao}
					<Botao
						variante="secundario"
						tamanho="compacto"
						onclick={(e) => levar(naMao!, t, e.detail > 0)}
					>
						{time.nome || `Time ${t + 1}`}
					</Botao>
				{/if}
			{/each}
		</div>
		<p class="dica">Ou toque em alguém de outro time para trocar os dois.</p>
		<Botao variante="texto" tamanho="compacto" onclick={() => (naMao = null)}>Deixar aqui</Botao>
	</div>
{/if}

<style>
	.mesa {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(158px, 1fr));
		gap: var(--esp-2);
		padding: var(--esp-2);
		border-radius: 20px;
		background:
			radial-gradient(ellipse 90% 60% at 50% 0%, rgb(255 176 160 / 0.16), transparent 70%),
			radial-gradient(ellipse 100% 60% at 50% 110%, rgb(200 32 47 / 0.36), transparent 74%), #100508;
		color: var(--cor-texto);
	}

	@media (min-width: 720px) {
		.mesa {
			grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
			gap: var(--esp-3);
			padding: var(--esp-3);
		}
	}

	.time {
		display: flex;
		flex-direction: column;
		container-type: inline-size;
		min-width: 0;
		padding: var(--esp-2);
		border-radius: 14px;
		background: rgb(255 255 255 / 0.05);
		box-shadow: inset 0 0 0 1px transparent;
		transition: background-color var(--transicao);
	}

	.time.alvo {
		background: rgb(255 255 255 / 0.13);
	}

	.nome-do-time {
		width: 100%;
		min-height: var(--toque-min);
		padding: 0 6px;
		border: 1px solid transparent;
		border-radius: 8px;
		background: transparent;
		color: var(--cor-texto);
		font-family: var(--fonte-titulo);
		font-size: 1.125rem;
		font-weight: 800;
		letter-spacing: -0.02em;
		text-overflow: ellipsis;
	}

	.nome-do-time:focus {
		border-color: var(--cor-foco);
		background: rgb(0 0 0 / 0.3);
	}

	@media (hover: hover) {
		.nome-do-time:hover:not(:focus) {
			background: rgb(255 255 255 / 0.07);
		}
	}

	.resumo,
	.altura {
		margin: 0;
		padding-inline: 7px;
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
	}

	.resumo strong {
		color: var(--cor-texto);
	}

	.altura {
		margin-top: auto;
		padding-top: var(--esp-2);
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.notas {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 3px 10px;
		padding: 6px 7px 0;
		font-size: var(--texto-xs);
		font-variant-numeric: tabular-nums;
	}

	@container (min-width: 190px) {
		.notas {
			grid-template-columns: repeat(4, auto);
			justify-content: space-between;
		}
	}

	.notas li {
		display: flex;
		align-items: center;
		gap: 4px;
	}

	.notas li > span:first-child {
		display: inline-flex;
	}

	.gente {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 5px;
		padding-top: var(--esp-2);
	}

	.gente li {
		position: relative;
		animation: chegar-a-mesa 380ms var(--ease-saida) calc(var(--i) * var(--passo)) backwards;
	}

	@keyframes chegar-a-mesa {
		from {
			opacity: 0;
			transform: translateY(26px) rotate(-3deg) scale(0.94);
		}
	}

	/* Uma cartinha deitada: a foto encosta nas bordas, como na carta grande. */
	.pessoa {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		min-height: 46px;
		padding: 0 8px 0 0;
		border: 0;
		border-radius: 9px;
		background: #2a1318;
		color: var(--cor-texto);
		font: inherit;
		text-align: left;
		cursor: pointer;
		overflow: hidden;
		transition:
			transform var(--dur-toque) var(--ease-saida),
			background-color var(--transicao);
	}

	.pessoa:active {
		transform: scale(0.97);
	}

	.pessoa.na-mao {
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
	}

	.rosto {
		position: relative;
		flex: none;
		align-self: stretch;
		width: 40px;
		background: #3a1a21;
		color: #e8d5d6;
	}

	.quem {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
		line-height: 1.15;
	}

	.quem strong,
	.quem span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.quem strong {
		font-size: var(--texto-sm);
	}

	.quem span {
		color: #cbbcbe;
		font-size: var(--texto-xs);
	}

	.na-mao .quem span,
	.na-mao .naipe {
		color: inherit !important;
	}

	.naipe {
		display: inline-flex;
		flex: none;
	}

	.vazio {
		padding: var(--esp-3) 7px;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.barra {
		position: sticky;
		z-index: 6;
		bottom: calc(var(--altura-barra, 0px) + env(safe-area-inset-bottom, 0px) + var(--esp-3));
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie-elevada);
		box-shadow: var(--sombra-3);
		animation: surgir var(--dur-entrada) var(--ease-saida) both;
	}

	.barra p {
		margin: 0;
	}

	.destinos {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.dica {
		flex: 1 1 200px;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	@media (prefers-reduced-motion: reduce) {
		.gente li {
			animation: none;
		}

		.barra {
			animation: surgir-opacidade 140ms ease both;
		}
	}
</style>
