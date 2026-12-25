<script lang="ts">
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Festa from '$ui/Festa.svelte';
	import FotoCheia from '$ui/FotoCheia.svelte';
	import Icone from '$ui/Icone.svelte';
	import { buscarFotoUrl } from '$lib/api';
	import { movimentoReduzido } from '$lib/transicoes';
	import { nomeExibicao } from '$shared/nome';
	import { rodadasDaRevelacao, timeDaPessoa } from '$shared/draft';
	import type { SomCerimonia } from '$lib/hall/cerimonia/som';
	import CartaDraft from './CartaDraft.svelte';
	import ResultadoDoDraft from './ResultadoDoDraft.svelte';
	import VersoCarta from './VersoCarta.svelte';
	import { pessoaDoTime } from './pessoa-do-time';
	import { criarRelogio } from './relogio';
	import type { DraftSalvo, PessoaDraft } from './tipos';

	/**
	 * A revelação dos times, em tela cheia: a cada rodada, uma carta fechada voa para a mesa de cada
	 * time, vira e entra na fila dele. A de quem assiste é a última de todas.
	 *
	 * Quem marca o tempo é o relógio (`relogio.ts`); o movimento é CSS, só `transform` e `opacity`.
	 * Ninguém espera animação: "Próxima" termina a rodada na hora e "Pular para o fim" está sempre à
	 * vista. Movimento reduzido: as cartas aparecem abertas, sem voar nem virar.
	 */
	let {
		draft,
		pessoas,
		euId,
		apresentar = false,
		aoVer,
		aoFechar
	}: {
		draft: DraftSalvo;
		pessoas: Map<string, PessoaDraft>;
		euId: string | null;
		/** De toque em toque, para quem conduz numa tela grande. */
		apresentar?: boolean;
		/** Os times apareceram: não precisa oferecer a revelação de novo. */
		aoVer: () => void;
		aoFechar: () => void;
	} = $props();

	type Membro = DraftSalvo['times'][number]['membros'][number];

	/** Um lugar na mesa: a carta de agora, ou a da rodada anterior indo para a fila. */
	type NaMesa = { m: Membro; i: number; n: number; guardando: boolean };

	// Os tempos do movimento. O CSS recebe os mesmos, na raiz da cena.
	const ENTRE_TIMES = 70;
	const CHEGAR = 440;
	/** A carta começa a virar um pouco antes de pousar. */
	const VIRA_EM = 350;
	const VIRAR = 500;
	const SUSPENSE = 1400;
	const GUARDAR = 320;
	const LEITURA = 780;
	/** O maior tempo que `setTimeout` aceita: na prática, até alguém tocar. */
	const ATE_TOCAR = 2 ** 31 - 1;

	const calmo = movimentoReduzido();
	const automatico = untrack(() => !apresentar);
	const relogio = criarRelogio();
	// A cena é uma só do começo ao fim: o Draft e quem assiste não mudam com ela aberta.
	const { times, id } = untrack(() => draft);
	const quemAssiste = untrack(() => euId);
	const rodadas = rodadasDaRevelacao(
		times.map((t) => t.membros),
		id,
		quemAssiste
	);
	const meuTime = timeDaPessoa(times, quemAssiste);
	const total = times.reduce((n, t) => n + t.membros.length, 0);

	let fase = $state<'abertura' | 'rodadas' | 'fim'>('abertura');
	let rodada = $state(-1);
	let mesa = $state.raw<NaMesa[][]>(times.map(() => []));
	let filas = $state.raw<Membro[][]>(times.map(() => []));
	let suspense = $state(false);
	let revelado = $state(false);
	let festa = $state(false);
	let pausado = $state(false);
	let recado = $state('');

	let dialogo: HTMLDialogElement | undefined = $state();
	let mesas: HTMLElement | undefined = $state();
	let monte: HTMLElement | undefined = $state();
	let vagas = $state<HTMLElement[]>([]);
	let origens = $state.raw<string[]>([]);

	const ultima = $derived(rodada === rodadas.length - 1);
	const restam = $derived(total - filas.reduce((n, f) => n + f.length, 0));
	const camadas = $derived(Math.ceil((restam / total) * 5));
	const colunas = $derived(times.length <= 4 ? times.length : times.length <= 6 ? 3 : 4);
	const colunasNoCelular = $derived(times.length <= 3 ? 1 : 2);

	const chamar = (m: Membro) => {
		const p = pessoaDoTime(pessoas, m);
		return nomeExibicao({ fullName: p.nome, apelido: p.apelido ?? null }) || p.nome;
	};

	// --- Roteiro -------------------------------------------------------------------------------

	/** Baixa antes as fotos das duas próximas rodadas, para nenhuma carta virar sem rosto. */
	function adiantarFotos(de: number) {
		for (const cartas of rodadas.slice(de, de + 2)) {
			for (const m of cartas.flat()) void buscarFotoUrl(pessoas.get(m.personId)?.fotoUrl);
		}
	}

	/** A pessoa pediu para seguir no meio do movimento: a rodada termina na hora. */
	let correndo = false;
	let lendo = false;

	async function mover(ms: number): Promise<boolean> {
		if (!correndo) return relogio.esperar(ms);
		await tick();
		terminarMovimento();
		return relogio.esperar(0);
	}

	function terminarMovimento() {
		for (const a of mesas?.getAnimations({ subtree: true }) ?? []) a.finish();
	}

	/** O tempo de ler, ou até alguém tocar. */
	async function ler(ms: number): Promise<boolean> {
		correndo = false;
		lendo = true;
		const seguiu = await relogio.esperar(automatico ? ms : ATE_TOCAR);
		lendo = false;
		return seguiu;
	}

	async function reger() {
		adiantarFotos(0);
		if (!(await ler(1500))) return;
		fase = 'rodadas';

		for (let r = 0; r < rodadas.length; r++) {
			const cartas = rodadas[r]!;
			const minhaVez = r === rodadas.length - 1 && meuTime !== -1;
			adiantarFotos(r + 1);
			rodada = r;
			// As da rodada anterior vão para a fila enquanto as novas chegam.
			mesa = mesa.map((antes, t) => [
				...antes.map((c) => ({ ...c, guardando: true })),
				...cartas[t]!.map((m, i, novas) => ({ m, i, n: novas.length, guardando: false }))
			]);
			anunciar(cartas, minhaVez);
			tocarCartas(minhaVez);
			if (r > 0 && !(await mover(calmo ? 0 : GUARDAR))) return;
			filas = filas.map((fila, t) => [
				...fila,
				...mesa[t]!.filter((c) => c.guardando).map((c) => c.m)
			]);
			mesa = mesa.map((lugar) => lugar.filter((c) => !c.guardando));

			if (calmo) {
				if (minhaVez) revelar();
			} else {
				const chegaram = times.length * ENTRE_TIMES + VIRA_EM + VIRAR - (r > 0 ? GUARDAR : 0);
				if (!(await mover(chegaram))) return;
				if (minhaVez) {
					suspense = true;
					som?.suspense(SUSPENSE);
					if (!(await mover(SUSPENSE + VIRAR / 2))) return;
					revelar();
				}
			}
			if (!(await ler(minhaVez ? 2600 : calmo ? 1600 : LEITURA))) return;
		}
		terminar();
	}

	function revelar() {
		revelado = true;
		festa = true;
		som?.vencedor('fanfarra');
	}

	function terminar() {
		relogio.parar();
		som?.parar();
		if (meuTime === -1 && fase === 'rodadas') festa = true;
		fase = 'fim';
		recado = meuTime === -1 ? 'Times completos.' : `Você está no time ${times[meuTime]!.nome}.`;
		aoVer();
	}

	function anunciar(cartas: Membro[][], minhaVez: boolean) {
		recado = cartas
			.map((membros, t) =>
				membros.length && !(minhaVez && t === meuTime)
					? `${times[t]!.nome}: ${membros.map(chamar).join(' e ')}.`
					: ''
			)
			.join(' ');
		if (minhaVez) recado += ` ${times[meuTime]!.nome}: você.`;
	}

	/** Lendo, passa à próxima rodada; no meio do movimento, termina a de agora. */
	function proxima() {
		if (pausado) alternarPausa();
		if (!lendo) {
			correndo = true;
			terminarMovimento();
		}
		relogio.adiantar();
	}

	function alternarPausa() {
		pausado = !pausado;
		if (pausado) relogio.pausar();
		else relogio.seguir();
	}

	// --- Som (só para quem liga; o código dele só baixa aí) --------------------------------------

	let som: SomCerimonia | null = null;
	let comSom = $state(false);

	async function alternarSom() {
		comSom = !comSom;
		if (!comSom) {
			som?.pararTudo();
			som = null;
			return;
		}
		try {
			const { criarSomCerimonia } = await import('$lib/hall/cerimonia/som');
			if (!comSom) return;
			som = criarSomCerimonia();
			som.desbloquear();
		} catch {
			comSom = false;
		}
	}

	function tocarCartas(minhaVez: boolean) {
		const quantas = times.length - (minhaVez ? 1 : 0);
		if (quantas > 0) som?.cartasIndicados(quantas, calmo ? 0 : VIRA_EM + 120, ENTRE_TIMES);
	}

	// --- Tela ----------------------------------------------------------------------------------

	/** De onde cada carta sai: do monte, no pé da cena, até a vaga do time. */
	function medir() {
		if (!monte) return;
		const m = monte.getBoundingClientRect();
		origens = vagas.map((vaga) => {
			const v = vaga.getBoundingClientRect();
			const dx = m.left + m.width / 2 - (v.left + v.width / 2);
			const dy = m.top + m.height / 2 - (v.top + v.height / 2);
			return `--dx: ${Math.round(dx)}px; --dy: ${Math.round(dy)}px`;
		});
	}

	function teclar(e: KeyboardEvent) {
		if (e.key !== 'ArrowRight' || fase === 'fim') return;
		e.preventDefault();
		proxima();
	}

	onMount(() => {
		dialogo?.showModal();
		medir();
		const obs = new ResizeObserver(medir);
		if (mesas) obs.observe(mesas);
		// Aba escondida: o relógio segura, e a cena continua de onde parou.
		const aoEsconder = () => {
			if (pausado) return;
			if (document.hidden) relogio.pausar();
			else relogio.seguir();
		};
		document.addEventListener('visibilitychange', aoEsconder);
		void reger();
		return () => {
			obs.disconnect();
			document.removeEventListener('visibilitychange', aoEsconder);
		};
	});

	onDestroy(() => {
		relogio.parar();
		som?.destruir();
	});
</script>

<dialog
	bind:this={dialogo}
	class="palco tema-escuro {fase}"
	class:calmo
	class:suspense
	class:revelado
	style="--entre: {ENTRE_TIMES}ms; --chegar: {CHEGAR}ms; --vira-em: {VIRA_EM}ms; --virar: {VIRAR}ms; --suspense: {SUSPENSE}ms; --guardar: {GUARDAR}ms"
	aria-label="Revelação dos times: {draft.titulo}"
	onclose={aoFechar}
	onkeydown={teclar}
>
	<header>
		<div class="onde">
			<h2>{draft.titulo}</h2>
			{#if fase === 'rodadas'}
				<p>Rodada {rodada + 1} de {rodadas.length}</p>
			{:else}
				<p>{times.length} times, {total} pessoas</p>
			{/if}
		</div>
		<button
			type="button"
			class="redondo"
			aria-pressed={comSom}
			aria-label="Som"
			onclick={alternarSom}
		>
			<Icone nome={comSom ? 'som' : 'som_mudo'} tamanho={20} />
		</button>
		<button type="button" class="redondo" aria-label="Fechar" onclick={() => dialogo?.close()}>
			<Icone nome="fechar" tamanho={20} />
		</button>
	</header>

	{#if fase === 'fim'}
		<div class="resultado">
			<ResultadoDoDraft {draft} {pessoas} {euId} />
		</div>
		<footer>
			<Botao onclick={() => dialogo?.close()} autofocus>Fechar</Botao>
		</footer>
	{:else}
		<div
			class="mesas"
			bind:this={mesas}
			style="--colunas: {colunas}; --colunas-celular: {colunasNoCelular}"
		>
			{#each times as time, t (t)}
				<section class="mesa" class:minha={t === meuTime} style="--t: {t}; {origens[t] ?? ''}">
					<h3>{time.nome}</h3>
					<div class="vaga" bind:this={vagas[t]}>
						{#each mesa[t] ?? [] as { m, i, n, guardando } (m.personId)}
							<div
								class="voo"
								class:eu={ultima && m.personId === euId}
								class:guardando
								style="--n: {n}; --i: {i}"
							>
								<div class="giro">
									<div class="face"><CartaDraft pessoa={pessoaDoTime(pessoas, m)} imediata /></div>
									<div class="face costas"><VersoCarta /></div>
								</div>
							</div>
						{/each}
					</div>
					<ul class="fila" aria-hidden="true">
						{#each filas[t] ?? [] as m (m.personId)}
							<li>
								<FotoCheia
									src={pessoas.get(m.personId)?.fotoUrl}
									nome={pessoaDoTime(pessoas, m).nome}
									imediata
								/>
							</li>
						{/each}
					</ul>
				</section>
			{/each}
		</div>

		<div class="monte" bind:this={monte}>
			{#if revelado}
				<p class="veredito" aria-hidden="true">
					<span>É você, {chamar({ personId: euId ?? '', nome: '' })}! Time</span>
					<strong>{times[meuTime]?.nome}</strong>
				</p>
			{:else}
				{#each { length: 5 } as _, i (i)}
					<div class="do-monte" class:fora={i >= camadas} style="--i: {i}"><VersoCarta /></div>
				{/each}
			{/if}
		</div>

		<footer>
			{#if automatico}
				<Botao variante="secundario" onclick={alternarPausa} autofocus>
					{pausado ? 'Continuar' : 'Pausar'}
				</Botao>
			{:else}
				<Botao onclick={proxima} autofocus>
					{fase === 'abertura' ? 'Começar' : ultima ? 'Ver os times' : 'Próxima rodada'}
				</Botao>
			{/if}
			<Botao variante="texto" onclick={terminar}>Pular para o fim</Botao>
		</footer>
	{/if}

	<p class="visualmente-oculto" aria-live="polite">{recado}</p>
	{#if festa}
		<Festa
			tipo="penas"
			quantidade={46}
			origem={{ x: 0.5, y: 0.62 }}
			aoFim={() => (festa = false)}
		/>
	{/if}
</dialog>

<style>
	.palco {
		position: fixed;
		inset: 0;
		width: 100vw;
		max-width: none;
		height: 100dvh;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		background:
			radial-gradient(ellipse 70% 46% at 50% -8%, rgb(255 176 160 / 0.2), transparent 70%),
			radial-gradient(ellipse 90% 40% at 50% 106%, rgb(200 32 47 / 0.42), transparent 72%), #100508;
		color: var(--cor-texto);
		overflow: hidden;
		overscroll-behavior: contain;
	}

	.palco[open] {
		display: flex;
		flex-direction: column;
		animation: surgir-opacidade 220ms ease both;
	}

	.palco::backdrop {
		background: #100508;
	}

	header {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		padding: max(var(--esp-3), env(safe-area-inset-top)) var(--esp-4) var(--esp-2);
	}

	.onde {
		flex: 1;
		min-width: 0;
	}

	h2 {
		overflow: hidden;
		margin: 0;
		font-size: var(--texto-lg);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.onde p {
		margin: 0;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		font-variant-numeric: tabular-nums;
	}

	.redondo {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--toque-min);
		height: var(--toque-min);
		border: 1px solid rgb(255 255 255 / 0.18);
		border-radius: 50%;
		background: rgb(255 255 255 / 0.06);
		color: inherit;
		cursor: pointer;
		transition: transform var(--dur-toque) var(--ease-saida);
	}

	.redondo:active {
		transform: scale(0.94);
	}

	.redondo[aria-pressed='true'] {
		border-color: var(--cor-marca);
		color: var(--cor-marca);
	}

	/* --- As mesas ----------------------------------------------------------------------------- */

	.mesas {
		display: grid;
		flex: 1;
		grid-template-columns: repeat(var(--colunas-celular), minmax(0, 1fr));
		grid-auto-rows: minmax(0, 1fr);
		gap: var(--esp-2);
		min-height: 0;
		padding: var(--esp-2) var(--esp-3);
	}

	@media (min-width: 760px) and (min-aspect-ratio: 1 / 1) {
		.mesas {
			grid-template-columns: repeat(var(--colunas), minmax(0, 1fr));
			gap: var(--esp-3);
			padding-inline: var(--esp-5);
		}
	}

	.mesa {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--esp-1);
		min-height: 0;
		padding: var(--esp-2) var(--esp-1);
		border-radius: var(--raio-lg);
		background: rgb(255 255 255 / 0.04);
		transition: opacity 420ms ease;
	}

	/* A última carta é a de quem assiste: as outras mesas se apagam. */
	.suspense .mesa:not(.minha) {
		opacity: 0.28;
	}

	h3 {
		overflow: hidden;
		max-width: 100%;
		margin: 0;
		font-size: var(--texto-base);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.vaga {
		display: grid;
		flex: 1;
		place-items: center;
		container-type: size;
		width: 100%;
		min-height: 0;
	}

	.voo {
		/* A maior carta 5:7 que cabe na vaga, dividida entre as que chegam juntas. */
		--l: min(calc(100cqh * 5 / 7), calc(92cqw / var(--n)), 300px);
		--atraso: calc(var(--t) * var(--entre) + var(--i) * 60ms);

		position: relative;
		z-index: 2;
		grid-area: 1 / 1;
		left: calc((var(--i) - (var(--n) - 1) / 2) * var(--l));
		width: var(--l);
		aspect-ratio: 5 / 7;
		perspective: 900px;
		animation: chegar var(--chegar) var(--ease-saida) var(--atraso) both;
	}

	@keyframes chegar {
		from {
			opacity: 0;
			transform: translate(var(--dx, 0), var(--dy, 40vh)) rotate(calc((var(--t) - 1.5) * 9deg))
				scale(0.42);
		}
		20% {
			opacity: 1;
		}
	}

	/* A luz atrás da carta de quem assiste, quando ela se revela. */
	.minha .vaga::before {
		content: '';
		grid-area: 1 / 1;
		width: min(calc(100cqh * 5 / 7), 92cqw, 300px);
		aspect-ratio: 5 / 7;
		border-radius: 50%;
		background: radial-gradient(closest-side, rgb(255 196 150 / 0.75), transparent);
		opacity: 0;
		transform: scale(0.6);
		transition:
			opacity 380ms ease,
			transform 700ms var(--ease-saida);
	}

	.revelado .minha .vaga::before {
		opacity: 1;
		transform: scale(1.75);
	}

	.voo.guardando {
		z-index: 1;
		animation: guardar var(--guardar) var(--ease-movimento) both;
	}

	@keyframes guardar {
		70% {
			opacity: 1;
		}
		to {
			opacity: 0;
			transform: translateY(56%) scale(0.16);
		}
	}

	.giro {
		position: relative;
		width: 100%;
		height: 100%;
		transform-style: preserve-3d;
		animation: virar var(--virar) cubic-bezier(0.3, 0.7, 0.2, 1)
			calc(var(--atraso) + var(--vira-em)) both;
	}

	@keyframes virar {
		from {
			transform: rotateY(180deg);
		}
		45% {
			transform: rotateY(100deg) scale(1.07);
		}
		to {
			transform: rotateY(0deg);
		}
	}

	.guardando .giro {
		animation: none;
	}

	/* A carta de quem assiste fica de costas até o fim do suspense, batendo duas vezes. */
	.eu .giro {
		transform: rotateY(180deg);
		animation: none;
	}

	.suspense .eu .giro {
		animation:
			bater calc(var(--suspense) / 2) ease-in-out 2,
			virar var(--virar) cubic-bezier(0.3, 0.7, 0.2, 1) var(--suspense) forwards;
	}

	@keyframes bater {
		from,
		to {
			transform: rotateY(180deg) scale(1);
		}
		22% {
			transform: rotateY(180deg) scale(1.08);
		}
		44% {
			transform: rotateY(180deg) scale(1.01);
		}
		60% {
			transform: rotateY(180deg) scale(1.05);
		}
	}

	.face {
		position: absolute;
		inset: 0;
		border-radius: 7% / 5%;
		-webkit-backface-visibility: hidden;
		backface-visibility: hidden;
	}

	.costas {
		transform: rotateY(180deg);
	}

	/* --- A fila de quem já saiu ---------------------------------------------------------------- */

	.fila {
		display: flex;
		justify-content: center;
		width: 100%;
		min-height: 30px;
		margin: 0;
		padding: 0 0 0 8px;
		list-style: none;
	}

	.fila li {
		position: relative;
		flex: 0 1 30px;
		min-width: 14px;
		max-width: 30px;
		aspect-ratio: 1;
		margin-left: -8px;
		border-radius: 50%;
		background: #3a161e;
		box-shadow: 0 0 0 2px #1a0a0e;
		animation: pop 260ms var(--ease-saida);
	}

	/* --- O monte e o veredito -------------------------------------------------------------------- */

	.monte {
		position: relative;
		display: grid;
		flex: none;
		place-items: center;
		height: 88px;
	}

	.do-monte {
		position: absolute;
		top: 4px;
		left: calc(50% - 28px);
		width: 56px;
		aspect-ratio: 5 / 7;
		border-radius: 7% / 5%;
		transform: translate(calc(var(--i) * 1.5px), calc(var(--i) * -1.5px)) rotate(-4deg);
		transition: opacity 200ms ease;
	}

	/* Antes de começar, o monte é embaralhado uma vez. */
	.abertura .do-monte {
		animation: embaralhar 520ms var(--ease-movimento) calc(300ms + var(--i) * 70ms) 2 both;
	}

	@keyframes embaralhar {
		50% {
			transform: translate(calc((var(--i) - 2) * 26px), -6px) rotate(calc((var(--i) - 2) * 9deg));
		}
	}

	.do-monte.fora {
		opacity: 0;
	}

	.veredito {
		display: flex;
		flex-direction: column;
		align-items: center;
		margin: 0;
		line-height: 1.05;
		text-align: center;
		animation: pousar 520ms var(--ease-saida) both;
	}

	.veredito span {
		color: var(--cor-texto-2);
		font-weight: 600;
	}

	.veredito strong {
		font-family: var(--fonte-titulo);
		font-size: clamp(2rem, 8vw, 3.5rem);
		font-weight: 800;
		letter-spacing: -0.035em;
	}

	/* --- Fim --------------------------------------------------------------------------------------- */

	.resultado {
		flex: 1;
		width: 100%;
		max-width: 1080px;
		margin-inline: auto;
		padding: var(--esp-4);
		overflow-y: auto;
		overscroll-behavior: contain;
		animation: surgir 320ms var(--ease-saida) both;
	}

	footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: var(--esp-2);
		padding: var(--esp-3) var(--esp-4) max(var(--esp-3), env(safe-area-inset-bottom));
	}

	/* --- Movimento reduzido: tudo aberto e no lugar ------------------------------------------------ */

	.calmo .voo,
	.calmo .giro,
	.calmo .eu .giro,
	.calmo .do-monte,
	.calmo .fila li {
		transform: none;
		animation: none;
	}

	.calmo .do-monte {
		transform: translate(calc(var(--i) * 1.5px), calc(var(--i) * -1.5px)) rotate(-4deg);
	}

	.calmo .voo,
	.calmo .veredito,
	.calmo .resultado {
		animation: surgir-opacidade 160ms ease both;
	}
</style>
