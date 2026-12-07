<script lang="ts">
	/**
	 * O rosto de quem foi indicado: a foto de perfil ou as iniciais, numa moldura dourada. Num
	 * grupo, os rostos ficam lado a lado, um pouco por cima do outro. É decorativo: quem usa mostra
	 * o nome ao lado.
	 */
	import { medidasDoRetrato } from './retrato';

	let {
		membros,
		tamanho
	}: {
		/** `foto`: a URL local, já baixada; `null` mostra as iniciais. */
		membros: { nome: string; foto: string | null }[];
		tamanho: number;
	} = $props();

	const medidas = $derived(medidasDoRetrato(membros.length, tamanho));

	/**
	 * Como no AvatarFoto: a primeira letra das duas primeiras palavras. Num grupo, só a primeira:
	 * duas letras passariam do meio do rosto, e o rosto seguinte cobriria a segunda.
	 */
	function iniciais(nome: string): string {
		return nome
			.trim()
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, membros.length > 1 ? 1 : 2)
			.map((p) => p[0]!.toUpperCase())
			.join('');
	}
</script>

<span
	class="retrato"
	style="--lado: {medidas.lado}px; --passo: {medidas.passo}px"
	aria-hidden="true"
>
	{#each membros as membro, i (i)}
		<span class="rosto">
			{#if membro.foto}
				<img src={membro.foto} alt="" draggable="false" />
			{:else}
				<span class="iniciais">{iniciais(membro.nome)}</span>
			{/if}
		</span>
	{/each}
</span>

<style>
	.retrato {
		display: inline-flex;
		align-items: center;
		flex: none;
	}

	.rosto {
		display: block;
		flex: none;
		box-sizing: border-box;
		width: var(--lado);
		height: var(--lado);
		padding: max(2px, calc(var(--lado) * 0.045));
		border-radius: 50%;
		background: linear-gradient(135deg, #fff1b8, #f2c14e 35%, #c8902a 72%, #7a4f10);
		/* Separa um rosto do outro quando se cobrem. */
		box-shadow: 0 0 0 2px #1d0d11;
	}

	.rosto + .rosto {
		margin-left: calc(var(--passo) - var(--lado));
	}

	img,
	.iniciais {
		display: block;
		width: 100%;
		height: 100%;
		border-radius: 50%;
	}

	img {
		object-fit: cover;
		background: #2a1116;
	}

	.iniciais {
		display: grid;
		place-items: center;
		background: radial-gradient(circle at 50% 35%, #3a1219, #2a1116 70%);
		color: #f2c14e;
		font-family: var(--fonte-titulo);
		font-weight: 700;
		font-size: calc(var(--lado) * 0.36);
		line-height: 1;
	}
</style>
