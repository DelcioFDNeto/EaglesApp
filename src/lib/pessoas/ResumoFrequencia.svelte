<script lang="ts">
	import { onMount } from 'svelte';
	import GraficoMensal from '$ui/GraficoMensal.svelte';
	import { api } from '$lib/api';

	/**
	 * Frequência de uma pessoa nos últimos 3 meses (`GET /api/frequencia/pessoa/[id]`).
	 * O servidor decide quem vê: a própria pessoa (`attendance.view` self — a
	 * "Minha frequência" do /perfil) ou quem cuida do PG dela. Sem permissão,
	 * a seção simplesmente não aparece.
	 */

	let { pessoaId, titulo = 'Frequência' }: { pessoaId: string; titulo?: string } = $props();

	let frequencia = $state<any>(null);

	onMount(async () => {
		try {
			const res = await api.get(`/api/frequencia/pessoa/${pessoaId}`);
			frequencia = res.ok ? await res.json() : null;
		} catch {
			frequencia = null;
		}
	});

	function data(iso: string) {
		return new Date(iso).toLocaleDateString('pt-BR', {
			day: '2-digit',
			month: 'short',
			year: 'numeric'
		});
	}
</script>

{#if frequencia}
	<section class="bloco" aria-labelledby="titulo-frequencia-{pessoaId}">
		<h2 id="titulo-frequencia-{pessoaId}">{titulo}</h2>
		<p class="sub">Últimos 3 meses. Só conta encontro com chamada feita.</p>

		{#if frequencia.pg.esperados === 0}
			<p class="sub">Nenhum PG com chamada neste período.</p>
		{:else}
			<div class="freq-resumo">
				<strong>{frequencia.pg.taxa}%</strong>
				<span>
					veio a {frequencia.pg.presencas} de {frequencia.pg.esperados}
					{frequencia.pg.esperados === 1 ? 'encontro' : 'encontros'}
				</span>
			</div>
			<div
				class="freq-trilho"
				role="meter"
				aria-valuemin="0"
				aria-valuemax="100"
				aria-valuenow={frequencia.pg.taxa}
				aria-label="Presença nos PGs"
			>
				<div style="transform: scaleX({frequencia.pg.taxa / 100});"></div>
			</div>
		{/if}

		{#if frequencia.outrosEventos.length > 0}
			<p class="sub">
				Também esteve em:
				{frequencia.outrosEventos.map((o: any) => `${o.presencas} ${o.tipo}`).join(', ')}.
			</p>
		{/if}

		{#if frequencia.evolucao.length >= 2}
			<GraficoMensal titulo="Presença nos PGs por mês" pontos={frequencia.evolucao} />
		{/if}

		{#if frequencia.recentes.length > 0}
			<ul class="recentes">
				{#each frequencia.recentes.slice(0, 6) as r (r.id)}
					<li>
						<span
							class="marca-presenca presenca-{r.veio === null ? 'sem' : r.veio ? 'veio' : 'faltou'}"
						>
							{r.veio === null ? 'Sem chamada' : r.veio ? 'Veio' : 'Faltou'}
						</span>
						<span class="recente-texto">
							<a href={`/eventos/${r.id}`}>{r.titulo}</a>
							<span class="detalhe">
								{data(r.inicio)}{#if r.resposta}
									· {r.confirmou ? 'tinha confirmado' : 'tinha dito que não ia ou talvez'}{/if}
							</span>
						</span>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}

<style>
	.bloco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}
	h2 {
		font-size: var(--texto-lg);
	}
	.sub,
	.detalhe {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	.freq-resumo {
		display: flex;
		align-items: baseline;
		gap: var(--esp-2);
		flex-wrap: wrap;
	}
	.freq-resumo strong {
		font-family: var(--fonte-titulo);
		font-size: var(--texto-2xl);
		font-weight: 800;
		font-variant-numeric: tabular-nums;
	}
	.freq-resumo span {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}
	.freq-trilho {
		height: 8px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca-suave);
		overflow: hidden;
	}
	.freq-trilho div {
		width: 100%;
		height: 100%;
		background: var(--cor-marca);
		transform-origin: left center;
		transition: transform 260ms var(--ease-saida);
	}
	@media (prefers-reduced-motion: reduce) {
		.freq-trilho div {
			transition: none;
		}
	}
	.recentes {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}
	.recentes li {
		display: flex;
		align-items: flex-start;
		gap: var(--esp-3);
	}
	.recente-texto {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.recente-texto a {
		font-weight: 600;
		color: var(--cor-texto);
		overflow-wrap: anywhere;
	}
	/* Estado sempre com texto, nunca só cor. */
	.marca-presenca {
		flex: none;
		min-width: 92px;
		text-align: center;
		font-size: var(--texto-xs);
		font-weight: 700;
		padding: 2px 8px;
		border-radius: var(--raio-cheio);
	}
	.presenca-veio {
		background: var(--cor-sucesso-suave);
		color: var(--cor-sucesso);
	}
	.presenca-faltou {
		background: var(--cor-aviso-suave);
		color: var(--cor-aviso);
	}
	.presenca-sem {
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
	}
</style>
