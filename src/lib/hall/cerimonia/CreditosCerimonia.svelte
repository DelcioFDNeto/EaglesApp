<script lang="ts">
	/**
	 * Os créditos da noite, depois do encerramento: cada categoria, com o título temático e quem
	 * venceu. Com movimento, sobem do pé do palco e param com o fecho no meio; no estilo de
	 * introdução do crawl, sobem inclinados como ele. Com movimento reduzido, viram uma lista
	 * parada em colunas, com o fecho embaixo.
	 */
	import { untrack, type Snippet } from 'svelte';
	import { juntarNomes } from '$shared/hall/regras';
	import { duracaoDaRolagemMs, taxaDaRolagem, type CreditoCategoria } from './encerramento';
	import { colunasDaGrade } from './palco';

	let {
		creditos,
		perspectiva,
		calmo,
		velocidadeGeral,
		children
	}: {
		creditos: CreditoCategoria[];
		/** Sobe inclinado, como o crawl da introdução. */
		perspectiva: boolean;
		calmo: boolean;
		velocidadeGeral: number;
		/** O fecho: para no meio do palco no fim da rolagem. */
		children: Snippet;
	} = $props();

	const INICIO_PX = 720;
	const MEIO_DO_PALCO_PX = 360;

	let rolo = $state<HTMLElement | null>(null);
	let fecho = $state<HTMLElement | null>(null);
	let rolagem = $state<{ fim: number; duracaoMs: number; velocidade: number } | null>(null);

	const colunas = $derived(colunasDaGrade(creditos.length));

	// Mede depois de montar (o fecho fica dentro do rolo, que é a sua referência): a rolagem
	// termina com o centro do fecho no meio do palco, e a duração sai da distância percorrida.
	// A velocidade entra só na medida: trocar a duração com o rolo andando o faria pular.
	$effect(() => {
		if (calmo || !rolo || !fecho) return;
		const fim = Math.round(MEIO_DO_PALCO_PX - (fecho.offsetTop + fecho.offsetHeight / 2));
		const velocidade = untrack(() => velocidadeGeral);
		rolagem = { fim, duracaoMs: duracaoDaRolagemMs(INICIO_PX - fim, velocidade), velocidade };
	});

	// A velocidade geral mudou com o rolo andando: ele segue de onde está, no ritmo novo.
	$effect(() => {
		const taxa = rolagem ? taxaDaRolagem(rolagem.velocidade, velocidadeGeral) : 1;
		if (calmo || !rolo || !rolagem) return;
		for (const animacao of rolo.getAnimations()) animacao.updatePlaybackRate(taxa);
	});
</script>

<div
	class="creditos"
	class:parado={calmo}
	class:perspectiva={perspectiva && !calmo}
	class:compacta={calmo && creditos.length > 8}
	class:densa={calmo && creditos.length > 15}
	style:--cols={colunas}
>
	<div class="creditos-plano">
		<div
			class="creditos-rolo"
			class:rolando={!calmo && rolagem !== null}
			bind:this={rolo}
			style:--inicio="{INICIO_PX}px"
			style:--fim={rolagem ? `${rolagem.fim}px` : undefined}
			style:--duracao={rolagem ? `${rolagem.duracaoMs}ms` : undefined}
		>
			<ol class="lista-creditos">
				{#each creditos as credito, i (i)}
					<li class="credito">
						{#if credito.tituloTematico}
							<span class="credito-tema">{credito.tituloTematico}</span>
						{/if}
						<span class="credito-nome">{credito.nome}</span>
						{#if calmo}
							<span class="credito-vencedor">{juntarNomes(credito.vencedores)}</span>
						{:else}
							{#each credito.vencedores as vencedor, j (j)}
								<span class="credito-vencedor">{vencedor}</span>
							{/each}
						{/if}
					</li>
				{/each}
			</ol>
			<div class="creditos-fecho" bind:this={fecho}>
				{@render children()}
			</div>
		</div>
	</div>
</div>

<style>
	/* Cobre o palco, na frente da cortina fechada. Sobe por trás de um esmaecido em cima (o
	   bandô) e embaixo (a barra de controles), para não passar por cima deles. */
	.creditos {
		position: absolute;
		inset: 0;
		z-index: 9;
		overflow: hidden;
		pointer-events: none;
		text-align: center;
		color: #f6e7c8;
		-webkit-mask-image: linear-gradient(
			to bottom,
			transparent 0,
			transparent 132px,
			#000 210px,
			#000 590px,
			transparent 660px
		);
		mask-image: linear-gradient(
			to bottom,
			transparent 0,
			transparent 132px,
			#000 210px,
			#000 590px,
			transparent 660px
		);
	}

	.creditos-plano {
		position: absolute;
		inset: 0;
	}

	.creditos-rolo {
		position: absolute;
		left: 0;
		right: 0;
		top: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 64px;
		padding-bottom: 8px;
		transform: translateY(var(--inicio));
	}

	.creditos-rolo.rolando {
		animation: subir-creditos var(--duracao) linear both;
	}

	.lista-creditos {
		list-style: none;
		margin: 0;
		padding: 0;
		width: 760px;
		display: flex;
		flex-direction: column;
		gap: 40px;
	}

	.credito {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		text-shadow: 0 2px 12px rgba(0, 0, 0, 0.9);
	}

	.credito-tema {
		font-family: var(--fonte-titulo);
		font-size: 20px;
		font-weight: 700;
		line-height: 1.25;
		color: var(--hall-ouro, #f2c14e);
		overflow-wrap: anywhere;
	}

	.credito-nome {
		font-size: 17px;
		font-weight: 600;
		letter-spacing: 0.16em;
		text-transform: uppercase;
		color: #e6d5d8;
		overflow-wrap: anywhere;
	}

	.credito-vencedor {
		font-family: var(--fonte-titulo);
		font-size: 32px;
		font-weight: 800;
		line-height: 1.15;
		color: var(--hall-brilho, #fff4d4);
		overflow-wrap: anywhere;
	}

	.creditos-fecho {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
	}

	/* No estilo do crawl: inclinado, com o pé do plano no pé do palco, como a introdução. */
	.creditos.perspectiva {
		perspective: 360px;
	}

	.creditos.perspectiva .creditos-plano {
		transform-origin: 50% 100%;
		transform: rotateX(24deg);
	}

	.creditos.perspectiva .credito-tema,
	.creditos.perspectiva .credito-vencedor {
		color: var(--hall-ouro, #ffd447);
	}

	/* Movimento reduzido: a lista parada em colunas, entre o bandô e a barra, com o fecho embaixo. */
	.creditos.parado {
		-webkit-mask-image: none;
		mask-image: none;
	}

	.creditos.parado .creditos-rolo {
		top: 154px;
		bottom: 84px;
		left: 96px;
		right: 96px;
		justify-content: center;
		gap: 18px;
		padding: 0;
		transform: none;
	}

	.creditos.parado .lista-creditos {
		width: 100%;
		max-width: 1088px;
		display: grid;
		grid-template-columns: repeat(var(--cols, 3), minmax(0, 1fr));
		gap: 14px 18px;
	}

	.creditos.parado .credito {
		gap: 2px;
		min-width: 0;
	}

	.creditos.parado .credito-tema {
		max-width: 100%;
		font-size: 15px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.creditos.parado .credito-nome {
		max-width: 100%;
		font-size: 13px;
		letter-spacing: 0.12em;
	}

	.creditos.parado .credito-vencedor {
		font-size: 22px;
	}

	.creditos.parado.compacta .lista-creditos {
		gap: 10px 16px;
	}

	.creditos.parado.compacta .credito-tema {
		font-size: 13px;
	}

	.creditos.parado.compacta .credito-nome {
		font-size: 12px;
	}

	.creditos.parado.compacta .credito-vencedor {
		font-size: 17px;
	}

	.creditos.parado.densa .lista-creditos {
		gap: 8px 14px;
	}

	.creditos.parado.densa .credito-tema {
		font-size: 11px;
	}

	.creditos.parado.densa .credito-nome {
		font-size: 11px;
		letter-spacing: 0.08em;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.creditos.parado.densa .credito-vencedor {
		max-width: 100%;
		font-size: 14px;
		line-height: 1.2;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}

	.creditos.parado .creditos-fecho {
		flex-direction: row;
		gap: 14px;
	}

	@keyframes subir-creditos {
		from {
			transform: translateY(var(--inicio));
		}
		to {
			transform: translateY(var(--fim));
		}
	}
</style>
