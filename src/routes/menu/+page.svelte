<script lang="ts">
	import Icone from '$ui/Icone.svelte';
	import Segmentos from '$ui/Segmentos.svelte';
	import { TITULO_SECAO, itensBarraInferior, itensNavegacao, type Secao } from '$lib/navegacao';
	import { sessao } from '$lib/sessao.svelte';
	import { tema, type PreferenciaTema } from '$lib/tema.svelte';

	const itens = $derived(itensNavegacao(sessao.dados?.permissoes ?? []));
	const naBarra = $derived(new Set(itensBarraInferior(itens).map((i) => i.href)));
	const restantes = $derived(itens.filter((i) => !naBarra.has(i.href)));

	const SECOES: Secao[] = ['dia_a_dia', 'cuidar', 'administrar', 'conta'];
	const OPCOES_TEMA: ReadonlyArray<{ valor: PreferenciaTema; rotulo: string }> = [
		{ valor: 'sistema', rotulo: 'Sistema' },
		{ valor: 'claro', rotulo: 'Claro' },
		{ valor: 'escuro', rotulo: 'Escuro' }
	];

	let saindo = $state(false);
	async function sair() {
		saindo = true;
		await sessao.sair();
		saindo = false;
	}
</script>

<svelte:head>
	<title>Mais · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<header class="cabecalho-tela">
			<h1>Mais</h1>
			<p class="sub">Outras áreas, aparência e configurações da sua conta.</p>
		</header>

		{#each SECOES as secao (secao)}
			{@const doGrupo = restantes.filter((i) => i.secao === secao)}
			{#if doGrupo.length > 0}
				<section aria-label={TITULO_SECAO[secao] ?? 'Outras seções'}>
					{#if TITULO_SECAO[secao]}<h2>{TITULO_SECAO[secao]}</h2>{/if}
					<ul class="lista">
						{#each doGrupo as item (item.href)}
							<li>
								<a href={item.href} class="linha linha-interativa">
									<Icone nome={item.icone} tamanho={19} />
									<span>{item.rotulo}</span>
									<Icone nome="chevron_direita" tamanho={16} class="seta-icone" />
								</a>
							</li>
						{/each}
					</ul>
				</section>
			{/if}
		{/each}

		<section class="bloco-tema" aria-label="Aparência">
			<h2>Aparência</h2>
			<div class="cartao-tema">
				<span>Tema da interface</span>
				<Segmentos
					opcoes={OPCOES_TEMA}
					valor={tema.atual}
					rotuloGrupo="Tema da interface"
					papel="radiogroup"
					aoTrocar={(v) => tema.definir(v)}
				/>
			</div>
		</section>

		<button type="button" class="linha sair tato" onclick={sair} disabled={saindo}>
			<Icone nome="sair" tamanho={19} />
			<span>{saindo ? 'Saindo…' : 'Sair da conta'}</span>
		</button>
	</div>
</main>

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	h2 {
		font-size: var(--texto-xs);
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: var(--cor-texto-3);
		font-family: var(--fonte);
	}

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
		min-height: 52px;
		padding: 0 var(--esp-4);
		color: var(--cor-texto);
		font: inherit;
		font-weight: 600;
		text-decoration: none;
		background: none;
		border: 0;
		text-align: left;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			color var(--transicao);
	}

	.linha span {
		flex: 1;
		min-width: 0;
	}

	.linha :global(svg) {
		color: var(--cor-texto-2);
		flex: none;
	}

	.linha:active {
		background: var(--cor-superficie-2);
	}

	@media (hover: hover) and (pointer: fine) {
		.linha:hover {
			background: var(--cor-superficie-2);
			opacity: 1;
		}
	}

	.cartao-tema {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		font-size: var(--texto-sm);
		font-weight: 600;
	}

	.sair {
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		color: var(--cor-erro);
	}

	.sair :global(svg) {
		color: var(--cor-erro);
	}

	.sair:disabled {
		opacity: 0.6;
	}
</style>
