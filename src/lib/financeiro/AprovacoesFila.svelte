<script lang="ts">
	import { onMount } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import { abrirArquivo } from '$lib/abrir-arquivo';
	import { api } from '$lib/api';
	import { carregamento } from '$lib/carregamento.svelte';
	import { pedir } from '$lib/pedir';
	import { toasts } from '$lib/toasts.svelte';

	type Item = {
		id: string;
		descricao: string;
		valorCentavos: number;
		categoria: string;
		lancadaPor: string;
		pedidoDeReembolso: boolean;
		grupo: string | null;
		comprovanteUrl: string | null;
		etapaAtual: 'conselheiro' | 'lider';
		etapaRotulo: string;
		etapas: Array<{ nivel: string; rotulo: string; decidida: boolean }>;
		aprovacaoConclui: boolean;
		/** Contas que servem ao pedido sem conta; vazia quando não há o que escolher. */
		escolherConta: Array<{ id: string; nome: string }>;
	};

	let fila = $state<Item[]>([]);
	let mensagem = $state<string | undefined>();
	let decidindoId = $state<string | null>(null);
	let rejeitandoId = $state<string | null>(null);
	let motivo = $state('');
	let contaEscolhida = $state<Record<string, string>>({});

	/** Aprovar agora confirma a despesa (é a última etapa, ou quem aprova conclui). */
	const conclui = (item: Item) =>
		item.aprovacaoConclui || item.etapas.at(-1)?.nivel === item.etapaAtual;

	const reais = (c: number) =>
		(c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

	const tela = carregamento({
		buscar: () => pedir<{ fila?: Item[] }>(api.get('/api/financeiro/aprovacoes')),
		mostrar: (d) => (fila = d.fila ?? []),
		// Rejeitando, a pessoa escreve o motivo dentro da linha.
		podeAtualizar: () => rejeitandoId === null
	});
	onMount(tela.carregar);

	/** Algo novo pode ter caído na fila. */
	export const carregar = tela.carregar;

	async function decidir(item: Item, decisao: 'aprovar' | 'rejeitar') {
		decidindoId = item.id;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post(`/api/financeiro/movimentacoes/${item.id}/aprovar`, {
				decisao,
				motivo: decisao === 'rejeitar' ? motivo.trim() : undefined,
				contaId: (decisao === 'aprovar' && contaEscolhida[item.id]) || undefined
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = d.mensagem;
				if (d.mensagem) toasts.sucesso(d.mensagem);
				rejeitandoId = null;
				motivo = '';
				await tela.carregar();
			} else {
				tela.erro = d.erro ?? 'Não foi possível registrar a decisão.';
			}
		} catch {
			tela.erro = 'Sem conexão. Nada foi decidido.';
		} finally {
			decidindoId = null;
		}
	}
</script>

{#if tela.carregando}
	<Esqueleto variante="lista" linhas={3} rotulo="Carregando a fila" />
{:else if !tela.carregou}
	<FalhaAoCarregar
		icone="financeiro"
		oQue="a fila de aprovações"
		motivo={tela.erro}
		aoTentar={tela.carregar}
	/>
{:else}
	<section class="fila" class:com-pendencias={fila.length > 0} aria-labelledby="titulo-fila">
		<div class="topo">
			<div class="titulo-grupo">
				<h2 id="titulo-fila" class="tabular">Aguardando sua decisão ({fila.length})</h2>
				{#if fila.length === 0}
					<p class="meta">Nada esperando por você.</p>
				{/if}
			</div>
		</div>

		{#if tela.erro}<Aviso tom="erro">{tela.erro}</Aviso>{/if}
		{#if mensagem}<Aviso tom="sucesso">{mensagem}</Aviso>{/if}

		{#if fila.length > 0}
			<ul class="lista">
				{#each fila as item (item.id)}
					<li class="item">
						<div class="linha">
							<div class="info">
								<strong>{item.descricao}</strong>
								<span class="meta">
									{item.categoria} · {item.pedidoDeReembolso ? 'pedido de' : 'lançada por'}
									{item.lancadaPor}{#if item.grupo}
										· {item.grupo}{/if}
								</span>
								<ol class="etapas" aria-label="Etapas">
									{#each item.etapas as e (e.nivel)}
										<li class:feita={e.decidida} class:atual={e.nivel === item.etapaAtual}>
											{e.decidida ? '✓ ' : ''}{e.rotulo}
										</li>
									{/each}
								</ol>
							</div>
							<strong class="valor tabular">{reais(item.valorCentavos)}</strong>
						</div>
						{#if item.comprovanteUrl}
							{#if item.comprovanteUrl.startsWith('/api/')}
								<button
									type="button"
									class="link"
									onclick={() => abrirArquivo(item.comprovanteUrl!, 'comprovante')}
								>
									Ver comprovante
								</button>
							{:else}
								<a
									class="link"
									href={item.comprovanteUrl}
									target="_blank"
									rel="noopener noreferrer"
								>
									Ver comprovante
								</a>
							{/if}
						{/if}
						{#if rejeitandoId === item.id}
							<div class="rejeicao surgir">
								<Campo
									id={`motivo-rej-${item.id}`}
									rotulo="Motivo (quem pediu vai ver)"
									bind:valor={motivo}
									obrigatorio
								/>
								<div class="acoes">
									<Botao
										variante="destrutivo"
										carregando={decidindoId === item.id}
										onclick={() => decidir(item, 'rejeitar')}
									>
										Confirmar rejeição
									</Botao>
									<Botao variante="texto" onclick={() => (rejeitandoId = null)}>Voltar</Botao>
								</div>
							</div>
						{:else}
							{#if conclui(item) && item.escolherConta.length > 0}
								<div class="campo-select">
									<label for={`conta-${item.id}`}>Conta</label>
									<select
										id={`conta-${item.id}`}
										bind:value={
											() => contaEscolhida[item.id] ?? '', (v) => (contaEscolhida[item.id] = v)
										}
									>
										<option value="">Escolha a conta</option>
										{#each item.escolherConta as c (c.id)}<option value={c.id}>{c.nome}</option
											>{/each}
									</select>
								</div>
							{/if}
							<div class="acoes">
								<Botao
									carregando={decidindoId === item.id}
									onclick={() => decidir(item, 'aprovar')}
								>
									{conclui(item) ? 'Aprovar' : 'Aprovar e enviar à liderança'}
								</Botao>
								<Botao
									variante="texto"
									desabilitado={decidindoId === item.id}
									onclick={() => {
										rejeitandoId = item.id;
										motivo = '';
									}}
								>
									Rejeitar
								</Botao>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}

<style>
	.fila,
	.rejeicao {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	/* Estado calmo quando não há pendências; destaque âmbar só quando há algo aguardando. */
	.fila {
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid var(--cor-linha);
		background: var(--cor-superficie);
		border-radius: var(--raio-lg);
	}

	.fila.com-pendencias {
		padding: var(--esp-4);
		border-color: var(--cor-aviso);
		background: var(--cor-aviso-suave);
	}

	.topo {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--esp-2);
		flex-wrap: wrap;
	}

	.titulo-grupo {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	h2 {
		font-size: var(--texto-base);
	}

	.fila.com-pendencias h2 {
		font-size: var(--texto-lg);
	}

	.meta {
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
		margin: 0;
	}

	.campo-select {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		max-width: 22rem;
	}

	.campo-select label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.lista {
		list-style: none;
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
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
	}

	.linha {
		display: flex;
		justify-content: space-between;
		gap: var(--esp-3);
	}

	.info {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.valor {
		white-space: nowrap;
		font-family: var(--fonte-titulo);
	}

	.etapas {
		list-style: none;
		padding: 0;
		display: flex;
		gap: var(--esp-1);
		flex-wrap: wrap;
		margin-top: var(--esp-1);
	}

	.etapas li {
		font-size: var(--texto-xs);
		padding: 2px 8px;
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
	}

	.etapas li.feita {
		background: var(--cor-sucesso-suave);
		color: var(--cor-sucesso);
	}

	.etapas li.atual {
		font-weight: 700;
		color: var(--cor-texto);
		outline: 1px solid var(--cor-linha-forte);
	}

	.acoes {
		display: flex;
		gap: var(--esp-2);
		flex-wrap: wrap;
	}

	.link {
		align-self: flex-start;
		background: none;
		border: none;
		padding: 0;
		min-height: var(--toque-min);
		display: inline-flex;
		align-items: center;
		color: var(--cor-marca);
		text-decoration: underline;
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
	}
</style>
