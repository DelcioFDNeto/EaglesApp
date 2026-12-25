<script lang="ts">
	import { tick, untrack } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import FotoCheia from '$ui/FotoCheia.svelte';
	import Segmentos from '$ui/Segmentos.svelte';
	import { api } from '$lib/api';
	import { enderecoDoApp } from '$lib/endereco';
	import { toasts } from '$lib/toasts.svelte';
	import { movimentoReduzido } from '$lib/transicoes';
	import {
		FOCOS_DRAFT,
		mensagemWhatsAppDraft,
		type FocoDraft,
		type TimeDraftCalculado
	} from '$shared/atributos';
	import {
		convitePara,
		descreverDivisao,
		linkDoDraft,
		MAX_PESSOAS,
		MAX_TIMES,
		MIN_TIMES,
		NAIPES,
		NOMES_DAS_TRIBOS,
		timesDaSessao,
		timesSugeridos,
		type Naipe
	} from '$shared/draft';
	import { linkWhatsapp } from '$shared/whatsapp';
	import Equilibrio from './Equilibrio.svelte';
	import Mesa from './Mesa.svelte';
	import NaipeIcone from './NaipeIcone.svelte';
	import { corDoNaipe } from './naipes';
	import QuemJoga from './QuemJoga.svelte';
	import type { EstadoDoDraft } from './estado.svelte';
	import type { DraftSalvo } from './tipos';

	/**
	 * Montar os times. Vem tudo respondido: quem joga são os membros ativos, e o número de times sai
	 * de quantos são. Um toque monta; dali em diante, se ajusta na mesa. Quem não pode guardar monta
	 * do mesmo jeito e manda pelo WhatsApp.
	 */
	let {
		estado,
		draft = null,
		aoRevelar,
		aoVerTimes
	}: {
		estado: EstadoDoDraft;
		/** Um Draft guardado para pôr na mesa. Cada pedido é um objeto novo. */
		draft?: DraftSalvo | null;
		aoRevelar: (draft: DraftSalvo, apresentar?: boolean) => void;
		aoVerTimes: () => void;
	} = $props();

	const FOCO: Record<FocoDraft, { rotulo: string; naipe: Naipe }> = {
		equilibrado: { rotulo: 'Tudo', naipe: 'coringa' },
		fisico: { rotulo: NAIPES.fisico.rotulo, naipe: 'fisico' },
		biblico: { rotulo: NAIPES.biblico.rotulo, naipe: 'biblico' },
		mental: { rotulo: NAIPES.mental.rotulo, naipe: 'mental' },
		coordenacao: { rotulo: NAIPES.coordenacaoMotora.rotulo, naipe: 'coordenacaoMotora' }
	};
	const TAMANHOS = Array.from({ length: MAX_TIMES - MIN_TIMES + 1 }, (_, i) => ({
		valor: i + MIN_TIMES,
		rotulo: String(i + MIN_TIMES)
	}));

	const membros = untrack(() => estado.pessoas.filter((p) => p.ehMembro));
	const deInicio = untrack(() => (membros.length >= MIN_TIMES ? membros : estado.pessoas));

	let quem = $state.raw(new Set(deInicio.map((p) => p.id)));
	let quantos = $state(timesSugeridos(deInicio.length));
	let foco = $state<FocoDraft>('equilibrado');
	let nomes = $state<string[]>(Array.from({ length: MAX_TIMES }, (_, i) => `Time ${i + 1}`));

	/** Com a mesa montada, as perguntas se recolhem numa linha. */
	let ajustando = $state(false);
	let escolhendoQuem = $state(false);
	let montando = $state(false);
	let erro = $state<string | null>(null);

	let times = $state.raw<TimeDraftCalculado[]>([]);
	/** A combinação que está na mesa e quantas há; `null` com uma API que não conta. */
	let combinacao = $state(0);
	let combinacoes = $state<number | null>(null);
	/** Muda a cada mesa montada do zero, para distribuir as pessoas de novo. */
	let rodada = $state(0);
	let mesa: Mesa | undefined = $state();
	let resultado: HTMLElement | undefined = $state();

	let titulo = $state('');
	let observacao = $state('');
	let erroTitulo = $state<string | undefined>(undefined);
	let guardando = $state(false);
	let guardado = $state.raw<DraftSalvo | null>(null);

	const rostos = $derived(estado.pessoas.filter((p) => quem.has(p.id)).slice(0, 9));
	const sobra = $derived(quem.size - MAX_PESSOAS);
	const podeMontar = $derived(quem.size >= quantos && sobra <= 0);
	const resumo = $derived(
		`${quem.size} pessoas em ${quantos} times, ${foco === 'equilibrado' ? 'equilíbrio em tudo' : `foco em ${FOCO[foco].rotulo}`}`
	);
	const texto = $derived(mensagemWhatsAppDraft(titulo, times, observacao));

	function comNomes(lista: TimeDraftCalculado[]) {
		return lista.map((t, i) => ({ ...t, nome: nomes[i]?.trim() || `Time ${i + 1}` }));
	}

	/** Um Draft guardado volta para a mesa com as notas de hoje. */
	function abrir(d: DraftSalvo) {
		erro = null;
		guardado = null;
		quem = new Set(
			d.times.flatMap((t) => t.membros.map((m) => m.personId)).filter((id) => estado.porId.has(id))
		);
		quantos = Math.min(MAX_TIMES, Math.max(MIN_TIMES, d.times.length));
		foco = d.foco;
		nomes = Array.from({ length: MAX_TIMES }, (_, i) => d.times[i]?.nome ?? `Time ${i + 1}`);
		titulo = d.titulo;
		observacao = d.observacao ?? '';
		combinacoes = null;
		times = timesDaSessao(d.times, estado.porId);
		rodada += 1;
		ajustando = false;
	}

	$effect(() => {
		const d = draft;
		if (d) untrack(() => abrir(d));
	});

	async function sugerir(variacao: number): Promise<TimeDraftCalculado[] | null> {
		erro = null;
		montando = true;
		try {
			const res = await api.post('/api/draft/sugerir', {
				participantesIds: [...quem],
				quantidadeTimes: quantos,
				nomesTimes: nomes.slice(0, quantos).map((n, i) => n.trim() || `Time ${i + 1}`),
				foco,
				variacao
			});
			const d = await res.json().catch(() => ({}));
			if (!res.ok || !Array.isArray(d.times)) {
				erro = d.erro ?? 'Não foi possível montar os times.';
				return null;
			}
			combinacoes = typeof d.combinacoes === 'number' ? d.combinacoes : null;
			combinacao = variacao;
			return d.times;
		} catch {
			erro = 'Sem conexão. Os times não foram montados.';
			return null;
		} finally {
			montando = false;
		}
	}

	async function montar() {
		const novos = await sugerir(0);
		if (!novos) return;
		times = novos;
		guardado = null;
		rodada += 1;
		ajustando = false;
		await tick();
		resultado?.scrollIntoView({
			block: 'start',
			behavior: movimentoReduzido() ? 'auto' : 'smooth'
		});
	}

	async function outra(comMovimento: boolean) {
		const novos = await sugerir((combinacao + 1) % (combinacoes ?? 1));
		if (novos) void mesa?.mudar(novos, comMovimento);
	}

	function mudarMesa(novos: TimeDraftCalculado[]) {
		// O que está guardado já não é o que está na mesa.
		if (novos !== times) guardado = null;
		times = novos;
	}

	function renomear(i: number, nome: string) {
		nomes[i] = nome;
		guardado = null;
		times = times.map((t, j) => (j === i ? { ...t, nome } : t));
	}

	function usarTribos() {
		nomes = [...NOMES_DAS_TRIBOS];
		guardado = null;
		times = comNomes(times);
	}

	async function guardar() {
		erro = null;
		erroTitulo = undefined;
		if (titulo.trim().length < 2) {
			erroTitulo = 'Dê um nome ao Draft, para a equipe reconhecer.';
			document.getElementById('titulo-do-draft')?.focus();
			return;
		}
		const vazio = times.find((t) => t.membros.length === 0);
		if (vazio) {
			erro = `${vazio.nome} está sem ninguém. Leve alguém para lá antes de guardar.`;
			return;
		}
		guardando = true;
		const resposta = await estado.salvar({ titulo, observacao, foco, times: comNomes(times) });
		guardando = false;
		if (!resposta.ok) {
			erro = resposta.erro;
			return;
		}
		guardado = resposta.valor;
		// Quem montou já sabe em que time está.
		estado.marcarVisto(resposta.valor.id);
	}

	async function copiar() {
		try {
			await navigator.clipboard.writeText(texto);
			toasts.sucesso('Times copiados.');
		} catch {
			toasts.erro('Não foi possível copiar. Use o botão do WhatsApp.');
		}
	}
</script>

{#snippet ajustes()}
	<div class="partes">
		<section aria-labelledby="titulo-quem">
			<h2 id="titulo-quem">Quem joga</h2>
			<div class="quem">
				<div class="rostos" aria-hidden="true">
					{#each rostos as p (p.id)}
						<span class="rosto"><FotoCheia src={p.fotoUrl} nome={p.nome} /></span>
					{/each}
					{#if quem.size > rostos.length}<span class="rosto mais">+{quem.size - rostos.length}</span
						>{/if}
				</div>
				<p><strong>{quem.size}</strong> {quem.size === 1 ? 'pessoa' : 'pessoas'}</p>
				<Botao variante="secundario" tamanho="compacto" onclick={() => (escolhendoQuem = true)}>
					Mudar
				</Botao>
			</div>
			{#if sobra > 0}
				<p class="falta">O Draft vai até {MAX_PESSOAS} pessoas. Tire {sobra}.</p>
			{/if}
		</section>

		<section aria-labelledby="titulo-quantos">
			<h2 id="titulo-quantos">Quantos times</h2>
			<Segmentos
				opcoes={TAMANHOS}
				bind:valor={quantos}
				rotuloGrupo="Quantos times"
				papel="radiogroup"
			/>
			<p class:falta={quem.size < quantos} role="status">{descreverDivisao(quem.size, quantos)}.</p>
		</section>

		<section aria-labelledby="titulo-foco">
			<h2 id="titulo-foco">O que equilibrar primeiro</h2>
			<div class="focos" role="radiogroup" aria-labelledby="titulo-foco">
				{#each FOCOS_DRAFT as f (f)}
					<label style="--cor: {corDoNaipe(FOCO[f].naipe)}">
						<input
							type="radio"
							name="foco-do-draft"
							value={f}
							checked={foco === f}
							onchange={() => (foco = f)}
						/>
						<NaipeIcone naipe={FOCO[f].naipe} tamanho="20px" />
						<span>{FOCO[f].rotulo}</span>
					</label>
				{/each}
			</div>
			<p>
				{foco === 'equilibrado'
					? 'Os quatro atributos contam igual.'
					: `Os times ficam parelhos em ${FOCO[foco].rotulo}; o resto vem depois.`}
			</p>
		</section>

		<Botao carregando={montando} desabilitado={!podeMontar} onclick={montar}>
			{times.length ? 'Montar de novo' : 'Montar os times'}
		</Botao>
	</div>
{/snippet}

{#if times.length}
	<details bind:open={ajustando}>
		<summary>
			<span class="resumo">{resumo}</span>
			<span class="mudar">{ajustando ? 'Fechar' : 'Mudar'}</span>
		</summary>
		{@render ajustes()}
	</details>
{:else}
	{@render ajustes()}
{/if}

{#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}

{#if times.length}
	<div class="resultado" bind:this={resultado}>
		<Equilibrio {times} />

		<div class="acoes">
			{#if combinacoes !== null && combinacoes > 1}
				<Botao
					variante="secundario"
					tamanho="compacto"
					carregando={montando}
					onclick={(e) => outra(e.detail > 0)}
				>
					Outra combinação
				</Botao>
				<span class="qual" role="status">{combinacao + 1} de {combinacoes}</span>
			{/if}
			<Botao variante="texto" tamanho="compacto" onclick={usarTribos}>Usar tribos de Israel</Botao>
		</div>

		<Mesa
			bind:this={mesa}
			{times}
			{rodada}
			pessoas={estado.porId}
			aoMudar={mudarMesa}
			aoRenomear={renomear}
		/>

		{#if guardado}
			{@const salvo = guardado}
			<section class="pronto surgir" aria-labelledby="titulo-pronto">
				<h2 id="titulo-pronto">Times guardados</h2>
				<p>
					Mande o convite: cada um abre o app e descobre o próprio time. Ou apresente para todo
					mundo junto, na TV.
				</p>
				<div class="acoes">
					<Botao
						href={linkWhatsapp(convitePara(salvo.titulo, linkDoDraft(enderecoDoApp(), salvo.id)))}
						target="_blank"
						rel="noopener noreferrer"
					>
						Convidar para a revelação
					</Botao>
					<Botao variante="secundario" onclick={() => aoRevelar(salvo, true)}>Apresentar</Botao>
					<Botao variante="texto" onclick={aoVerTimes}>Ver na aba Times</Botao>
				</div>
			</section>
		{:else}
			<section class="pronto" aria-labelledby="titulo-guardar">
				<h2 id="titulo-guardar">
					{estado.podeSalvar ? 'Guardar para a equipe' : 'Mandar os times'}
				</h2>
				<div class="campos">
					<Campo
						id="titulo-do-draft"
						rotulo={estado.podeSalvar ? 'Nome do Draft' : 'Título (opcional)'}
						maxlength="120"
						placeholder="Ex.: Gincana de maio"
						autocomplete="off"
						erro={erroTitulo}
						bind:valor={titulo}
					/>
					<Campo
						id="recado-do-draft"
						rotulo="Recado (opcional)"
						maxlength="500"
						placeholder="Ex.: provas no sábado, às 15h"
						autocomplete="off"
						bind:valor={observacao}
					/>
				</div>
				<div class="acoes">
					{#if estado.podeSalvar}
						<Botao carregando={guardando} onclick={guardar}>Guardar os times</Botao>
					{/if}
					<Botao
						variante={estado.podeSalvar ? 'secundario' : 'primario'}
						href={linkWhatsapp(texto)}
						target="_blank"
						rel="noopener noreferrer"
					>
						Mandar no WhatsApp
					</Botao>
					<Botao variante="texto" onclick={copiar}>Copiar</Botao>
				</div>
				<p class="nota">A mensagem leva só os nomes, sem nenhuma nota.</p>
			</section>
		{/if}
	</div>
{/if}

<QuemJoga bind:aberta={escolhendoQuem} {estado} {quem} aoMudar={(novo) => (quem = novo)} />

<style>
	h2 {
		margin: 0;
		font-size: var(--texto-lg);
	}

	p {
		margin: 0;
	}

	summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
		min-height: 52px;
		padding: var(--esp-2) var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		cursor: pointer;
		list-style: none;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	.resumo {
		font-weight: 600;
	}

	.mudar {
		flex: none;
		color: var(--cor-marca);
		font-weight: 600;
	}

	.partes {
		display: flex;
		flex-direction: column;
		gap: var(--esp-5);
		padding-top: var(--esp-3);
	}

	.partes section {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		max-width: 620px;
	}

	.partes section > p {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.partes section > .falta {
		color: var(--cor-erro);
		font-weight: 600;
	}

	.quem {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
	}

	.quem p {
		flex: 1;
		white-space: nowrap;
	}

	.rostos {
		display: flex;
		padding-left: 10px;
	}

	.rosto {
		position: relative;
		width: 38px;
		height: 38px;
		margin-left: -10px;
		border-radius: 50%;
		background: var(--cor-superficie-3);
		box-shadow: 0 0 0 2px var(--cor-fundo);
		color: var(--cor-texto-2);
	}

	.rosto.mais {
		display: grid;
		place-items: center;
		color: var(--cor-texto);
		font-size: var(--texto-xs);
		font-weight: 700;
	}

	@media (max-width: 480px) {
		.rosto:nth-child(n + 5):not(.mais) {
			display: none;
		}
	}

	.focos {
		display: grid;
		/* A última é "Coordenação", a palavra mais comprida. */
		grid-template-columns: repeat(4, minmax(0, 1fr)) minmax(0, 1.32fr);
		gap: 6px;
	}

	.focos label {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		min-width: 0;
		padding: 11px 2px 9px;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		font-size: clamp(0.625rem, 2.9vw, var(--texto-sm));
		line-height: 1.15;
		text-align: center;
		cursor: pointer;
		hyphens: auto;
		transition:
			transform var(--dur-toque) var(--ease-saida),
			background-color var(--transicao),
			border-color var(--transicao);
	}

	.focos label:active {
		transform: scale(0.96);
	}

	.focos label:has(:checked) {
		border-color: var(--cor);
		background: color-mix(in srgb, var(--cor) 16%, var(--cor-superficie));
		font-weight: 600;
	}

	.focos label:has(:focus-visible) {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	.focos input {
		position: absolute;
		inset: 0;
		opacity: 0;
		cursor: pointer;
	}

	.focos span {
		max-width: 100%;
	}

	.resultado {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
		scroll-margin-top: var(--esp-6);
	}

	.acoes {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
	}

	.qual {
		margin-right: auto;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		font-variant-numeric: tabular-nums;
	}

	.pronto {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding-top: var(--esp-4);
	}

	.pronto > p {
		max-width: 60ch;
		color: var(--cor-texto-2);
	}

	.campos {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
		gap: var(--esp-3);
	}

	.nota {
		font-size: var(--texto-sm);
	}
</style>
