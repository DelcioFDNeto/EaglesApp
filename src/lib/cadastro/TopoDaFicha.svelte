<script lang="ts">
	import { ATRIBUTOS } from '$shared/atributos';
	import { iniciais } from '$shared/nome';
	import Brilho from './Brilho.svelte';
	import { idadeDa, type Ficha, type Trilha } from './estado';
	import { ICONES } from './icones';
	import TrilhaVoo from './TrilhaVoo.svelte';

	/**
	 * O topo das etapas: no celular, a carta da pessoa numa faixa, que se completa
	 * a cada resposta, e a trilha. No computador a carta inteira já está ao lado:
	 * aqui fica só a trilha. Com o teclado aberto a faixa sai, e sobra tela para
	 * escrever.
	 *
	 * A faixa repete o que a pessoa acabou de escrever, então não é lida pelo
	 * leitor de tela. `brilhos`: quantas partes terminaram nesta visita.
	 */
	let {
		ficha,
		trilha,
		brilhos = 0
	}: {
		ficha: Ficha;
		trilha: Trilha;
		brilhos?: number;
	} = $props();

	const letras = $derived(iniciais(ficha.nome));
	const idade = $derived(idadeDa(ficha));
	const lugar = $derived(ficha.regiao?.bairro ?? ficha.regiao?.cidade ?? null);
	const temAuto = $derived(Object.values(ficha.auto).some((n) => n !== null));
</script>

<div class="topo">
	<div class="faixa" aria-hidden="true">
		<span class="anel" data-retrato class:vazio={!letras && !ficha.foto}>
			{#if ficha.foto}
				<img class="foto-perfil" src={ficha.foto} alt="" />
			{:else if letras}
				<span class="letras surgir">{letras}</span>
			{:else}
				<svg viewBox="0 0 24 24"><path d={ICONES.retrato} /></svg>
			{/if}
		</span>
		<span class="quem">
			<strong class:vazio={!ficha.nome.trim()}>{ficha.nome.trim() || 'Sua carta'}</strong>
			<span class="detalhes">
				{#if idade !== null}<span class="idade surgir">{idade} anos</span>{/if}
				{#if lugar}<span class="surgir">{lugar}</span>{/if}
			</span>
		</span>
		{#if ficha.talentos.length > 0}
			<span class="talentos">
				{#each ficha.talentos.slice(0, 3) as t (t)}
					<svg class="surgir" viewBox="0 0 24 24"><path d={ICONES[t]} /></svg>
				{/each}
			</span>
		{/if}
		{#if ficha.tamanhoCamiseta}
			<span class="camiseta surgir">{ficha.tamanhoCamiseta}</span>
		{/if}
		{#if temAuto}
			<span class="eixos surgir">
				{#each ATRIBUTOS as a (a.chave)}
					<span style="transform: scaleY({Math.max(0.08, (ficha.auto[a.chave] ?? 0) / 10)})"></span>
				{/each}
			</span>
		{/if}
		<Brilho vezes={brilhos} />
	</div>
	<TrilhaVoo {trilha} />
</div>

<style>
	.topo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.faixa {
		position: relative;
		overflow: hidden;
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		height: 54px;
		padding: 0 var(--esp-3) 0 6px;
		border: 1px solid rgb(239 90 102 / 0.35);
		border-radius: var(--raio-lg);
		background: linear-gradient(165deg, #2c0f17 0%, #1d0d11 52%, #160a0d 100%);
		color: #f4eeee;
	}

	.anel {
		flex: none;
		display: grid;
		place-items: center;
		width: 42px;
		height: 42px;
		padding: 2px;
		border-radius: 50%;
		overflow: hidden;
		background: linear-gradient(140deg, #ef5a66, #a91825 60%, #580f20);
	}

	.anel.vazio {
		border: 2px dashed rgb(244 238 238 / 0.34);
		background: none;
		color: rgb(244 238 238 / 0.5);
	}

	.anel svg {
		width: 22px;
		height: 22px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.75;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.foto-perfil,
	.letras {
		display: grid;
		place-items: center;
		width: 38px;
		height: 38px;
		border-radius: 50%;
		background: #1d0d11;
	}

	.foto-perfil {
		object-fit: cover;
	}

	.letras {
		font-family: var(--fonte-titulo);
		font-size: var(--texto-sm);
		font-weight: 800;
		color: #ef5a66;
	}

	/* Uma linha para o nome, uma para o resto: a faixa nunca muda de altura. */
	.quem {
		flex: 1;
		min-width: 0;
		display: grid;
		line-height: 1.25;
	}

	.quem strong {
		overflow: hidden;
		font-family: var(--fonte-titulo);
		font-weight: 800;
		letter-spacing: -0.01em;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.quem strong.vazio {
		font-weight: 600;
		color: rgb(244 238 238 / 0.7);
	}

	.detalhes {
		display: flex;
		gap: 0 var(--esp-3);
		min-height: 1.1rem;
		overflow: hidden;
		font-size: var(--texto-sm);
		white-space: nowrap;
		color: #cbb5b8;
	}

	.talentos {
		flex: none;
		display: flex;
		gap: 5px;
	}

	.talentos svg {
		width: 17px;
		height: 17px;
		fill: none;
		stroke: #ef5a66;
		stroke-width: 1.9;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.camiseta {
		flex: none;
		min-width: 28px;
		padding: 2px 6px;
		border-radius: 7px;
		background: #c8202f;
		color: #ffffff;
		font-family: var(--fonte-titulo);
		font-size: var(--texto-xs);
		font-weight: 800;
		text-align: center;
	}

	.eixos {
		flex: none;
		display: flex;
		align-items: flex-end;
		gap: 3px;
		height: 24px;
	}

	.eixos span {
		width: 5px;
		height: 100%;
		border-radius: 2px;
		background: linear-gradient(0deg, #a91825, #ef5a66);
		transform-origin: center bottom;
	}

	/* Teclado aberto: a tela que sobra é para escrever. */
	@media (max-height: 500px) {
		.faixa {
			display: none;
		}
	}

	@media (min-width: 960px) {
		.faixa {
			display: none;
		}
	}
</style>
