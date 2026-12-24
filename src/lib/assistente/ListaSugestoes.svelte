<script lang="ts">
	import { onMount } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import { api } from '$lib/api';
	import { toasts } from '$lib/toasts.svelte';

	/**
	 * As sugestões pendentes da IA, para decidir dentro da conversa. Nada é
	 * aplicado sem a confirmação (as regras de `podeDecidir` são as de sempre).
	 */
	let carregando = $state(true);
	let erro = $state<string | undefined>();
	let iaAtiva = $state(false);
	let podeAplicarGrupos = $state(false);
	let pendentes = $state<any[]>([]);
	let decidindoId = $state<string | null>(null);

	const KIND_LABEL: Record<string, string> = {
		redacao_aviso: 'Redação de aviso',
		resumo_ata: 'Resumo de ata',
		sinais_atencao: 'Sinais de atenção',
		divisao_grupos: 'Divisão de grupos',
		resumo_financeiro: 'Resumo financeiro'
	};

	async function carregar() {
		erro = undefined;
		try {
			const res = await api.get('/api/ia/status');
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erro = d.erro ?? 'Não foi possível carregar as sugestões.';
				return;
			}
			iaAtiva = Boolean(d.iaAtiva);
			podeAplicarGrupos = Boolean(d.permissoesIa?.podeAplicarGrupos);
			pendentes = (d.sugestoes ?? []).filter((s: any) => s.status === 'pendente');
		} catch {
			erro = 'Não foi possível carregar as sugestões.';
		} finally {
			carregando = false;
		}
	}

	function podeDecidir(s: any): boolean {
		if (s.status !== 'pendente' || !iaAtiva) return false;
		if (s.kind === 'divisao_grupos') return podeAplicarGrupos;
		return true;
	}

	async function decidir(id: string, decisao: 'aceitar' | 'rejeitar') {
		decidindoId = id;
		erro = undefined;
		try {
			const res = await api.post(`/api/ia/sugestoes/${id}/decidir`, { decisao });
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				toasts.sucesso(d.mensagem ?? 'Decisão registrada.');
				await carregar();
			} else {
				erro = d.erro ?? 'Não foi possível registrar sua decisão.';
			}
		} catch {
			erro = 'Erro ao confirmar decisão.';
		} finally {
			decidindoId = null;
		}
	}

	function dataHora(iso: string | null) {
		if (!iso) return '';
		return new Date(iso).toLocaleDateString('pt-BR', {
			day: '2-digit',
			month: '2-digit',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	onMount(carregar);
</script>

{#if carregando}
	<Esqueleto variante="blocos" linhas={2} rotulo="Carregando sugestões" />
{:else}
	{#if erro}
		<Aviso tom="erro">{erro}</Aviso>
	{/if}
	{#if pendentes.length === 0 && !erro}
		<p class="vazia">Nenhuma sugestão pendente.</p>
	{:else}
		<ul class="lista">
			{#each pendentes as s (s.id)}
				<li class="item">
					<p class="topo">
						<strong>{KIND_LABEL[s.kind] ?? s.kind}</strong>
						<span class="meta">{dataHora(s.createdAt)}</span>
					</p>

					{#if s.output?.resumo}
						<p class="texto">{s.output.resumo}</p>
					{/if}
					{#if s.kind === 'redacao_aviso' && s.output?.textoApp}
						<p class="texto"><strong>{s.output.tituloSugerido}</strong></p>
						<p class="texto gerado">{s.output.textoApp}</p>
					{/if}
					{#if s.kind === 'resumo_financeiro' && Array.isArray(s.output?.destaques)}
						<ul class="subitens">
							{#each s.output.destaques as d, i (i)}
								<li>{d}</li>
							{/each}
						</ul>
					{/if}
					{#if s.kind === 'sinais_atencao' && Array.isArray(s.output?.sinais) && s.output.sinais.length > 0}
						<ul class="subitens">
							{#each s.output.sinais as sn, i (i)}
								<li>
									{sn.mensagem}
									{#if sn.menor}<span class="meta"> · Pseudonimizado</span>{/if}
								</li>
							{/each}
						</ul>
					{/if}
					{#if s.kind === 'divisao_grupos' && Array.isArray(s.output?.alocacoes) && s.output.alocacoes.length > 0}
						<ul class="subitens">
							{#each s.output.alocacoes as al, i (i)}
								<li>
									<strong>{al.rotulo}</strong> → {al.grupoSugeridoNome}
									{#if al.mudou}<span class="meta"> · Transferência</span>{/if}
									{#if al.menor}<span class="meta"> · Menor protegido</span>{/if}
									{#if al.justificativa}<span class="meta"> · {al.justificativa}</span>{/if}
								</li>
							{/each}
						</ul>
					{/if}

					{#if podeDecidir(s)}
						<div class="acoes">
							<Botao
								tamanho="compacto"
								carregando={decidindoId === s.id}
								onclick={() => decidir(s.id, 'aceitar')}
							>
								{s.kind === 'divisao_grupos' ? 'Aplicar divisão confirmada' : 'Confirmar sugestão'}
							</Botao>
							<Botao
								variante="destrutivo"
								tamanho="compacto"
								desabilitado={decidindoId === s.id}
								onclick={() => decidir(s.id, 'rejeitar')}
							>
								Descartar
							</Botao>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
{/if}

<style>
	.vazia {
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
		gap: var(--esp-2);
		padding: var(--esp-3);
		background: var(--cor-superficie-2);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
	}
	.topo {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
	}
	.texto {
		margin: 0;
		font-size: var(--texto-sm);
		line-height: 1.5;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.gerado {
		padding: var(--esp-2);
		border-radius: var(--raio-sm);
		background: var(--cor-superficie);
	}
	.subitens {
		margin: 0;
		padding-left: var(--esp-4);
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
		font-size: var(--texto-sm);
	}
	.meta {
		font-size: var(--texto-xs);
		color: var(--cor-texto-3);
	}
	.acoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}
</style>
