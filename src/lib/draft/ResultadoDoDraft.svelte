<script lang="ts">
	import FotoCheia from '$ui/FotoCheia.svelte';
	import { naipesDe, NAIPES, timeDaPessoa } from '$shared/draft';
	import CartaDraft from './CartaDraft.svelte';
	import NaipeIcone from './NaipeIcone.svelte';
	import { pessoaDoTime } from './pessoa-do-time';
	import type { DraftSalvo, PessoaDraft } from './tipos';

	/**
	 * Quem ficou em cada time. Para quem está no Draft, o time dele vem primeiro, em cartas; os
	 * outros, em listas. Serve à aba Times e ao fim da revelação.
	 */
	let {
		draft,
		pessoas,
		euId,
		nivel = 3,
		aoAbrir
	}: {
		draft: DraftSalvo;
		pessoas: Map<string, PessoaDraft>;
		euId: string | null;
		/** Nível dos títulos dos times, conforme a página em volta. */
		nivel?: 2 | 3;
		/** Abre a carta de alguém. Sem ele, os nomes são só texto. */
		aoAbrir?: (id: string, origem: HTMLElement) => void;
	} = $props();

	const meu = $derived(timeDaPessoa(draft.times, euId));
	const meuTime = $derived(draft.times[meu]);
	// Eu primeiro; o resto na ordem do time.
	const companheiros = $derived(
		meuTime
			? [...meuTime.membros].sort(
					(a, b) => Number(b.personId === euId) - Number(a.personId === euId)
				)
			: []
	);
	const outros = $derived(draft.times.filter((_, i) => i !== meu));
	const quantos = (n: number) => `${n} ${n === 1 ? 'pessoa' : 'pessoas'}`;
</script>

{#if meuTime}
	<section class="meu" aria-labelledby="meu-time-{draft.id}">
		<svelte:element this={`h${nivel}`} id="meu-time-{draft.id}" class="titulo-meu">
			<span>Você está no time</span>
			<strong>{meuTime.nome}</strong>
		</svelte:element>
		<ul class="cartas tema-escuro">
			{#each companheiros as m (m.personId)}
				{@const pessoa = pessoaDoTime(pessoas, m)}
				<li class:eu={m.personId === euId}>
					{#if aoAbrir && pessoas.has(m.personId)}
						<button type="button" onclick={(e) => aoAbrir(m.personId, e.currentTarget)}>
							<CartaDraft {pessoa} />
						</button>
					{:else}
						<CartaDraft {pessoa} />
					{/if}
					{#if m.personId === euId}<span class="voce">Você</span>{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}

<div class="times" class:sozinhos={!meuTime}>
	{#each outros as time (time.nome)}
		<section class="time">
			<svelte:element this={`h${nivel}`} class="titulo-time">
				{time.nome} <span>{quantos(time.membros.length)}</span>
			</svelte:element>
			<ul>
				{#each time.membros as m (m.personId)}
					{@const pessoa = pessoaDoTime(pessoas, m)}
					{@const naipe = naipesDe(pessoa.atributos)[0]}
					<li>
						<svelte:element
							this={aoAbrir && pessoas.has(m.personId) ? 'button' : 'span'}
							type={aoAbrir && pessoas.has(m.personId) ? 'button' : undefined}
							class="pessoa"
							role={undefined}
							onclick={(e: MouseEvent) =>
								pessoas.has(m.personId) && aoAbrir?.(m.personId, e.currentTarget as HTMLElement)}
						>
							<span class="rosto"><FotoCheia src={pessoa.fotoUrl} nome={pessoa.nome} /></span>
							<span class="nome">{pessoa.nome}</span>
							{#if naipe}
								<NaipeIcone {naipe} tamanho="16px" />
								<span class="visualmente-oculto">{NAIPES[naipe].rotulo}</span>
							{/if}
						</svelte:element>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
</div>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.titulo-meu {
		display: flex;
		flex-direction: column;
		margin: 0;
		line-height: 1.05;
	}

	.titulo-meu span {
		color: var(--cor-texto-2);
		font-family: var(--fonte);
		font-size: var(--texto-base);
		font-weight: 500;
	}

	.titulo-meu strong {
		font-size: clamp(2rem, 9vw, 3.25rem);
		font-weight: 800;
		letter-spacing: -0.035em;
		overflow-wrap: anywhere;
	}

	.cartas {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
		gap: var(--esp-3) var(--esp-2);
		margin-top: var(--esp-4);
	}

	@media (min-width: 720px) {
		.cartas {
			grid-template-columns: repeat(auto-fill, minmax(124px, 1fr));
			gap: var(--esp-4) var(--esp-3);
		}
	}

	.cartas li {
		position: relative;
	}

	.cartas button {
		display: block;
		width: 100%;
		padding: 0;
		border: 0;
		border-radius: 7% / 5%;
		background: none;
		cursor: pointer;
		transition: transform var(--dur-toque) var(--ease-saida);
	}

	.cartas button:active {
		transform: scale(0.97);
	}

	.voce {
		position: absolute;
		top: -8px;
		right: -4px;
		padding: 3px 9px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
		font-size: var(--texto-xs);
		font-weight: 700;
	}

	.times {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr));
		gap: var(--esp-5) var(--esp-5);
		margin-top: var(--esp-6);
	}

	.times.sozinhos {
		margin-top: 0;
	}

	.titulo-time {
		display: flex;
		align-items: baseline;
		gap: var(--esp-2);
		margin: 0;
		padding-bottom: var(--esp-2);
		border-bottom: 1px solid var(--cor-linha);
		font-size: var(--texto-lg);
		overflow-wrap: anywhere;
	}

	.titulo-time span {
		flex: none;
		color: var(--cor-texto-3);
		font-family: var(--fonte);
		font-size: var(--texto-sm);
		font-weight: 500;
	}

	.pessoa {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		width: 100%;
		min-height: var(--toque-min);
		padding: 5px 0;
		border: 0;
		border-radius: var(--raio-sm);
		background: none;
		color: var(--cor-texto);
		font: inherit;
		text-align: left;
	}

	button.pessoa {
		cursor: pointer;
	}

	button.pessoa:active {
		background-color: var(--cor-superficie-2);
	}

	@media (hover: hover) {
		button.pessoa:hover .nome {
			text-decoration: underline;
			text-underline-offset: 3px;
		}
	}

	.rosto {
		position: relative;
		flex: none;
		width: 34px;
		height: 34px;
		border-radius: 50%;
		background: var(--cor-superficie-3);
		color: var(--cor-texto-2);
	}

	.nome {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
</style>
