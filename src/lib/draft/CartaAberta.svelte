<script lang="ts">
	import { onMount, tick } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Folhear from '$ui/Folhear.svelte';
	import { voarDe } from '$ui/voar';
	import { deslize, type Direcao } from '$lib/hall/gestos';
	import { movimentoReduzido } from '$lib/transicoes';
	import CartaDraft from './CartaDraft.svelte';
	import CostasDaPessoa from './CostasDaPessoa.svelte';
	import type { PessoaDraft } from './tipos';

	/**
	 * A carta de perto. Sai do lugar em que estava, cresce e vira para as costas, com o radar e as
	 * medidas. Seta, dedo ou botão passam para a pessoa seguinte da lista.
	 *
	 * Movimento: um voo só, de `transform`. Pelo teclado, tudo na hora; com movimento reduzido, a
	 * carta abre já do lado das notas.
	 */
	let {
		lista,
		inicial,
		origem = null,
		euId = null,
		podeAbrirFicha = false,
		podeComparar = false,
		aoAvaliar,
		aoComparar,
		aoFechar
	}: {
		/** Quem dá para folhear, na ordem em que estava na tela. */
		lista: PessoaDraft[];
		/** O id da pessoa que abriu. */
		inicial: string;
		/** O elemento tocado, de onde a carta sai. */
		origem?: HTMLElement | null;
		euId?: string | null;
		podeAbrirFicha?: boolean;
		podeComparar?: boolean;
		aoAvaliar: (id: string) => void;
		aoComparar: (id: string) => void;
		aoFechar: () => void;
	} = $props();

	let voo: HTMLElement | undefined = $state();
	// svelte-ignore state_referenced_locally
	let id = $state(inicial);
	/** Mostrando as notas, e não a foto. */
	let virada = $state(false);
	/** De que lado a carta seguinte entra; vazio quando a troca é na hora. */
	let entra = $state<'' | 'da-direita' | 'da-esquerda'>('');

	const calmo = movimentoReduzido();
	// Aberta pelo teclado, a carta não voa. Visto aqui, antes de o diálogo tomar o foco.
	// svelte-ignore state_referenced_locally
	const parada = calmo || !origem || origem.matches(':focus-visible');
	const posicao = $derived(
		Math.max(
			0,
			lista.findIndex((p) => p.id === id)
		)
	);
	const pessoa = $derived(lista[posicao]!);
	const a = $derived(pessoa.atributos);
	const primeiroNome = $derived(pessoa.nome.split(' ')[0]);

	const avaliacao = $derived.by(() => {
		if (!a.avaliadoEm) return null;
		const dia = new Date(a.avaliadoEm).toLocaleDateString('pt-BR', {
			day: 'numeric',
			month: 'long',
			year: 'numeric'
		});
		return a.avaliadoPor ? `${dia}, por ${a.avaliadoPor}` : dia;
	});

	function ir(direcao: Direcao, comMovimento = true) {
		const proxima = lista[posicao + (direcao === 'proximo' ? 1 : -1)];
		if (!proxima) return;
		entra = !comMovimento || calmo ? '' : direcao === 'proximo' ? 'da-direita' : 'da-esquerda';
		id = proxima.id;
	}

	onMount(() => {
		if (parada) {
			virada = true;
			return;
		}
		voarDe(voo, origem!.getBoundingClientRect());
		// No quadro seguinte, para a virada partir da foto.
		void tick().then(() => requestAnimationFrame(() => (virada = true)));
	});
</script>

<Folhear
	total={lista.length}
	{posicao}
	tituloId="nome-da-carta"
	{calmo}
	aoIr={ir}
	{aoFechar}
	fundo="radial-gradient(ellipse 90% 50% at 50% 30%, rgb(200 32 47 / 0.28), transparent 72%), #100508"
>
	{#key pessoa.id}
		<div class="corpo {entra}">
			<div class="palco" use:deslize={(d) => ir(d)}>
				<div class="voo" bind:this={voo}>
					<div class="giro" class:virada class:calmo>
						<div class="face" inert={virada}><CartaDraft {pessoa} imediata /></div>
						<div class="face tras" inert={!virada}><CostasDaPessoa {pessoa} /></div>
					</div>
				</div>
				<Botao variante="secundario" tamanho="compacto" onclick={() => (virada = !virada)}>
					{virada ? 'Ver a foto' : 'Ver as notas'}
				</Botao>
			</div>

			<div class="ficha">
				<h2 id="nome-da-carta">{pessoa.nome}</h2>
				<p class="onde">
					{#if pessoa.ehLider}<span class="chip">Líder</span>{/if}
					{pessoa.estagioRotulo ?? pessoa.estagio}, {pessoa.grupo?.nome ?? 'sem subgrupo'}
				</p>
				{#if a.pontosFortes || a.observacaoDraft || avaliacao}
					<dl>
						{#if a.pontosFortes}
							<div>
								<dt>Pontos fortes</dt>
								<dd>{a.pontosFortes}</dd>
							</div>
						{/if}
						{#if a.observacaoDraft}
							<div>
								<dt>Para as provas</dt>
								<dd>{a.observacaoDraft}</dd>
							</div>
						{/if}
						{#if avaliacao}
							<div>
								<dt>Avaliado em</dt>
								<dd>{avaliacao}</dd>
							</div>
						{/if}
					</dl>
				{/if}
				<div class="acoes">
					{#if pessoa.podeEditar}
						<Botao onclick={() => aoAvaliar(pessoa.id)}>
							{a.completo ? 'Rever as notas' : `Avaliar ${primeiroNome}`}
						</Botao>
					{/if}
					{#if podeComparar}
						<Botao variante="secundario" onclick={() => aoComparar(pessoa.id)}>Comparar</Botao>
					{/if}
					{#if podeAbrirFicha}
						<Botao variante="texto" href="/pessoas/{pessoa.id}">Abrir a ficha</Botao>
					{:else if pessoa.id === euId}
						<Botao variante="texto" href="/perfil">Meu perfil</Botao>
					{/if}
				</div>
			</div>
		</div>
	{/key}
</Folhear>

<style>
	.corpo {
		display: grid;
		justify-items: center;
		gap: var(--esp-5);
		max-width: 860px;
		margin-inline: auto;
	}

	.palco {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--esp-3);
		touch-action: pan-y;
	}

	.voo {
		width: min(82vw, 330px, calc((100dvh - 330px) * 5 / 7));
		min-width: 230px;
		aspect-ratio: 5 / 7;
		perspective: 1100px;
	}

	.giro {
		position: relative;
		width: 100%;
		height: 100%;
		border-radius: 7% / 5%;
		transform-style: preserve-3d;
		transition: transform 560ms cubic-bezier(0.3, 0.7, 0.2, 1);
	}

	.giro.virada {
		transform: rotateY(180deg);
	}

	.face {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		backface-visibility: hidden;
	}

	.tras {
		transform: rotateY(180deg);
	}

	.giro.calmo {
		transition: none;
	}

	/* O desenho das notas abre do meio enquanto a carta vira. */
	.virada .tras :global(.desenho) {
		animation: abrir-radar 620ms var(--ease-saida) 200ms backwards;
	}

	@keyframes abrir-radar {
		from {
			transform: scale(0.1);
		}
	}

	.da-direita .voo {
		animation: da-direita 260ms var(--ease-saida) both;
	}

	.da-esquerda .voo {
		animation: da-esquerda 260ms var(--ease-saida) both;
	}

	@keyframes da-direita {
		from {
			opacity: 0;
			transform: translateX(72px) rotate(4deg);
		}
	}

	@keyframes da-esquerda {
		from {
			opacity: 0;
			transform: translateX(-72px) rotate(-4deg);
		}
	}

	.ficha {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		width: 100%;
		max-width: 440px;
	}

	h2 {
		margin: 0;
		font-size: clamp(1.5rem, 6vw, 2rem);
		letter-spacing: -0.03em;
		line-height: 1.1;
		overflow-wrap: anywhere;
	}

	.onde {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
		margin: 0;
		color: var(--cor-texto-2);
	}

	.chip {
		padding: 2px 10px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
		font-size: var(--texto-xs);
		font-weight: 700;
	}

	dl {
		display: grid;
		gap: var(--esp-3);
		margin: var(--esp-2) 0 0;
	}

	dt {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.acoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
		margin-top: var(--esp-3);
	}

	@media (min-width: 860px) {
		.corpo {
			grid-template-columns: auto minmax(0, 1fr);
			align-items: center;
			gap: var(--esp-7, 48px);
			min-height: calc(100dvh - 120px);
		}

		.voo {
			width: min(400px, calc((100dvh - 230px) * 5 / 7));
		}

		h2 {
			font-size: 2.5rem;
		}
	}
</style>
