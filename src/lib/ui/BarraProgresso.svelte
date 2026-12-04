<script lang="ts">
	import { calcularProgresso, resolverTomProgresso, type TomProgresso } from './progresso';

	/**
	 * Barra de progresso acessível (`role="progressbar"`), animada apenas via
	 * `transform: scaleX(...)` para evitar reflow e respeitar movimento reduzido.
	 */
	let {
		valor,
		maximo = 100,
		rotulo = undefined,
		mostrarCabecalho = false,
		textoValor = undefined,
		tom = 'marca',
		altura = 'padrao',
		papel = 'progressbar',
		class: classe = ''
	}: {
		valor: number;
		maximo?: number;
		rotulo?: string;
		/** Exibe rótulo e valor/percentual acima da barra. */
		mostrarCabecalho?: boolean;
		/** Texto customizado à direita (ex.: "3 de 5"). Padrão: "{percentual}%". */
		textoValor?: string;
		tom?: TomProgresso;
		altura?: 'fina' | 'padrao' | 'larga';
		/** Papel ARIA: `progressbar` para etapas/tarefas, `meter` para taxas/indicadores. */
		papel?: 'progressbar' | 'meter';
		class?: string;
	} = $props();

	const dados = $derived(calcularProgresso(valor, maximo));
	const tomFinal = $derived(resolverTomProgresso(tom, dados.percentual));
	const exibicao = $derived(textoValor ?? `${dados.percentual}%`);
</script>

<div class={`barra-progresso ${classe}`.trim()}>
	{#if mostrarCabecalho && (rotulo || exibicao)}
		<div class="cabecalho">
			{#if rotulo}
				<span class="rotulo">{rotulo}</span>
			{/if}
			<span class="valor tabular">{exibicao}</span>
		</div>
	{/if}
	<div
		class={`trilho alt-${altura} tom-${tomFinal}`}
		role={papel}
		aria-label={rotulo ?? 'Progresso'}
		aria-valuemin={0}
		aria-valuemax={dados.maximoSeguro}
		aria-valuenow={dados.valorSeguro}
		aria-valuetext={exibicao}
	>
		<div class="preenchido" style={`transform: scaleX(${dados.fracao})`}></div>
	</div>
</div>

<style>
	.barra-progresso {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
		width: 100%;
	}

	.cabecalho {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	.rotulo {
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.valor {
		font-size: var(--texto-xs);
		font-weight: 700;
		color: var(--cor-texto);
	}

	.trilho {
		width: 100%;
		border-radius: var(--raio-cheio);
		overflow: hidden;
		background: var(--cor-superficie-2);
	}

	.alt-fina {
		height: 4px;
	}

	.alt-padrao {
		height: 8px;
	}

	.alt-larga {
		height: 10px;
	}

	.preenchido {
		width: 100%;
		height: 100%;
		border-radius: var(--raio-cheio);
		transform-origin: left center;
		transition: transform 280ms var(--ease-saida);
	}

	.tom-marca {
		background: var(--cor-marca-suave);
	}
	.tom-marca .preenchido {
		background: var(--cor-marca);
	}

	.tom-sucesso {
		background: var(--cor-sucesso-suave);
	}
	.tom-sucesso .preenchido {
		background: var(--cor-sucesso);
	}

	.tom-aviso {
		background: var(--cor-aviso-suave);
	}
	.tom-aviso .preenchido {
		background: var(--cor-aviso);
	}

	.tom-erro {
		background: var(--cor-erro-suave);
	}
	.tom-erro .preenchido {
		background: var(--cor-erro);
	}

	@media (prefers-reduced-motion: reduce) {
		.preenchido {
			transition: none;
		}
	}
</style>
