<script lang="ts">
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Gaveta from '$ui/Gaveta.svelte';
	import { api } from '$lib/api';
	import { novoId, type MensagemTela } from '$lib/assistente/historico';

	/**
	 * Atalho "Análises": as três análises de sempre, cada uma com a sua
	 * permissão. O resultado fica pendente em Sugestões pendentes.
	 */
	type TipoAnalise = 'sinais_atencao' | 'divisao_grupos' | 'resumo_financeiro';

	let {
		aberta = $bindable(false),
		permissoes,
		onresultado
	}: {
		aberta: boolean;
		permissoes: { analitico: boolean; financeiro: boolean; podeAplicarGrupos: boolean };
		onresultado: (m: MensagemTela) => void;
	} = $props();

	let gerando = $state<TipoAnalise | null>(null);
	let erro = $state<string | undefined>();
	let equilibrarFrequencia = $state(true);
	let agruparFamilia = $state(true);
	let equilibrarIdade = $state(true);

	const ROTULO: Record<TipoAnalise, string> = {
		sinais_atencao: 'Sinais de atenção',
		divisao_grupos: 'Divisão de grupos',
		resumo_financeiro: 'Resumo financeiro'
	};

	async function analisar(tipo: TipoAnalise) {
		gerando = tipo;
		erro = undefined;
		try {
			const payload =
				tipo === 'divisao_grupos'
					? {
							tipo,
							criterios: {
								equilibrarFrequencia,
								agruparVinculosFamiliares: agruparFamilia,
								equilibrarFaixaEtaria: equilibrarIdade
							}
						}
					: { tipo };
			const res = await api.post('/api/ia/analisar', payload);
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				const texto =
					tipo === 'divisao_grupos'
						? 'proposta criada como pendente. Revise e confirme em Sugestões pendentes para aplicar.'
						: 'análise concluída e salva em Sugestões pendentes para revisão.';
				onresultado({
					id: novoId(),
					papel: 'assistente',
					tipo: 'analise',
					texto: `${ROTULO[tipo]}: ${texto}`
				});
				aberta = false;
			} else {
				erro = d.erro ?? 'Não foi possível concluir a análise.';
			}
		} catch {
			erro = 'Erro ao executar análise.';
		} finally {
			gerando = null;
		}
	}
</script>

<Gaveta bind:aberta titulo="Análises">
	<div class="folha">
		<p class="desc">
			Menores de 18 anos são pseudonimizados automaticamente antes de qualquer análise (LGPD). Toda
			proposta fica pendente até confirmação humana.
		</p>
		{#if erro}
			<Aviso tom="erro">{erro}</Aviso>
		{/if}

		<ul class="lista">
			{#if permissoes.analitico}
				<li class="item">
					<strong>Sinais de atenção pastoral</strong>
					<p class="desc">
						Identifica visitantes com 3+ presenças em 60 dias e membros sem registro recente dentro
						dos seus grupos.
					</p>
					<Botao
						carregando={gerando === 'sinais_atencao'}
						desabilitado={gerando !== null && gerando !== 'sinais_atencao'}
						onclick={() => analisar('sinais_atencao')}
					>
						Analisar sinais
					</Botao>
				</li>
			{/if}

			{#if permissoes.podeAplicarGrupos}
				<li class="item">
					<strong>Proposta de divisão equilibrada de grupos</strong>
					<p class="desc">
						Distribui pessoas equilibrando tamanho, frequência, faixa etária e vínculos familiares.
						Só altera os subgrupos depois da sua confirmação.
					</p>
					<fieldset class="criterios">
						<legend>Critérios da divisão</legend>
						<label class="opcao">
							<input type="checkbox" bind:checked={equilibrarFrequencia} />
							<span>Equilibrar frequência</span>
						</label>
						<label class="opcao">
							<input type="checkbox" bind:checked={agruparFamilia} />
							<span>Manter vínculos familiares/casais juntos</span>
						</label>
						<label class="opcao">
							<input type="checkbox" bind:checked={equilibrarIdade} />
							<span>Equilibrar faixa etária</span>
						</label>
					</fieldset>
					<Botao
						carregando={gerando === 'divisao_grupos'}
						desabilitado={gerando !== null && gerando !== 'divisao_grupos'}
						onclick={() => analisar('divisao_grupos')}
					>
						Sugerir divisão de subgrupos
					</Botao>
				</li>
			{/if}

			{#if permissoes.financeiro}
				<li class="item">
					<strong>Resumo financeiro em linguagem natural</strong>
					<p class="desc">
						Sintetiza arrecadação, despesas, pendências de aprovação e principal categoria de saída
						do caixa.
					</p>
					<Botao
						carregando={gerando === 'resumo_financeiro'}
						desabilitado={gerando !== null && gerando !== 'resumo_financeiro'}
						onclick={() => analisar('resumo_financeiro')}
					>
						Gerar resumo
					</Botao>
				</li>
			{/if}
		</ul>
	</div>
</Gaveta>

<style>
	.folha {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}
	.desc {
		margin: 0;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	.lista {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
	.item {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--esp-2);
		padding: var(--esp-3);
		background: var(--cor-superficie-2);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
	}
	.criterios {
		align-self: stretch;
		margin: 0;
		padding: var(--esp-2) var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-sm);
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}
	.criterios legend {
		padding: 0 var(--esp-1);
		font-size: var(--texto-xs);
		font-weight: 700;
		color: var(--cor-texto-2);
	}
	.opcao {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		font-size: var(--texto-sm);
		cursor: pointer;
	}
	.opcao input {
		width: 18px;
		height: 18px;
		accent-color: var(--cor-marca);
	}
</style>
