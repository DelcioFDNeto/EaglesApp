<script lang="ts">
	import { onMount } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Interruptor from '$ui/Interruptor.svelte';
	import { api, buscarBlobUrl } from '$lib/api';
	import { toasts } from '$lib/toasts.svelte';

	let {
		aoDecidir,
		sempreVisivel = false
	}: {
		aoDecidir?: () => void;
		/** Na tela própria a fila aparece mesmo vazia ("Nada esperando por você."). */
		sempreVisivel?: boolean;
	} = $props();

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
	};

	let ativa = $state(false);
	let podeConfigurar = $state(false);
	let fila = $state<Item[]>([]);
	let carregado = $state(false);
	let erro = $state<string | undefined>();
	let mensagem = $state<string | undefined>();
	let decidindoId = $state<string | null>(null);
	let rejeitandoId = $state<string | null>(null);
	let motivo = $state('');

	let editandoConfig = $state(false);
	let consAtiva = $state(false);
	let consAcima = $state('0,00');
	let liderAcima = $state('0,00');
	let salvandoConfig = $state(false);

	const reais = (c: number) =>
		(c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
	const paraCentavos = (t: string) => {
		const n = Number(t.replace(/\./g, '').replace(',', '.'));
		return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
	};
	const paraTexto = (c: number) => (c / 100).toFixed(2).replace('.', ',');

	onMount(carregar);

	async function carregar() {
		const res = await api.get('/api/financeiro/aprovacoes');
		carregado = true;
		if (!res.ok) return;
		const d = await res.json();
		ativa = d.ativa;
		podeConfigurar = d.podeConfigurar;
		fila = d.fila ?? [];
		consAtiva = d.config.conselheiro.ativa;
		consAcima = paraTexto(d.config.conselheiro.acimaDeCentavos);
		liderAcima = paraTexto(d.config.lider.acimaDeCentavos);
	}

	async function decidir(item: Item, decisao: 'aprovar' | 'rejeitar') {
		decidindoId = item.id;
		erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post(`/api/financeiro/movimentacoes/${item.id}/aprovar`, {
				decisao,
				motivo: decisao === 'rejeitar' ? motivo.trim() : undefined
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = d.mensagem;
				if (d.mensagem) toasts.sucesso(d.mensagem);
				rejeitandoId = null;
				motivo = '';
				await carregar();
				aoDecidir?.();
			} else {
				erro = d.erro ?? 'Não foi possível registrar a decisão.';
			}
		} catch {
			erro = 'Sem conexão. Nada foi decidido.';
		} finally {
			decidindoId = null;
		}
	}

	async function salvarConfig() {
		const c = paraCentavos(consAcima);
		const l = paraCentavos(liderAcima);
		if (c === null || l === null) {
			erro = 'Informe valores válidos (ex.: 100,00).';
			return;
		}
		salvandoConfig = true;
		erro = undefined;
		try {
			const res = await api.put('/api/financeiro/aprovacoes', {
				conselheiro: { ativa: consAtiva, acimaDeCentavos: c },
				lider: { acimaDeCentavos: l }
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = d.mensagem;
				toasts.sucesso(d.mensagem ?? 'Etapas salvas.');
				editandoConfig = false;
			} else {
				erro = d.erro ?? 'Não foi possível salvar.';
			}
		} catch {
			erro = 'Sem conexão. Nada foi salvo.';
		} finally {
			salvandoConfig = false;
		}
	}

	async function abrirComprovante(url: string) {
		const blob = await buscarBlobUrl(url);
		if (blob) window.open(blob, '_blank', 'noopener');
	}
</script>

{#if carregado && (fila.length > 0 || podeConfigurar || sempreVisivel)}
	<section class="fila" class:com-pendencias={fila.length > 0} aria-labelledby="titulo-fila">
		<div class="topo">
			<div class="titulo-grupo">
				<h2 id="titulo-fila" class="tabular">Aguardando sua decisão ({fila.length})</h2>
				{#if fila.length === 0 && !editandoConfig}
					<p class="meta">Nada esperando por você.</p>
				{/if}
			</div>
			{#if podeConfigurar && !editandoConfig}
				<Botao variante="texto" tamanho="compacto" onclick={() => (editandoConfig = true)}>
					Etapas de aprovação
				</Botao>
			{/if}
		</div>

		{#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}
		{#if mensagem}<Aviso tom="sucesso">{mensagem}</Aviso>{/if}

		{#if editandoConfig}
			<div class="config surgir">
				{#if !ativa}
					<Aviso tom="info">
						O fluxo de aprovação está desligado. Ligue "Aprovação de despesas" em Administração →
						Funcionalidades para as etapas valerem.
					</Aviso>
				{/if}
				<Interruptor bind:ligado={consAtiva} rotulo="Conselheiro revisa antes da liderança" />
				{#if consAtiva}
					<Campo
						id="cfg-cons"
						rotulo="Revisão do conselheiro a partir de (R$)"
						ajuda="0,00 = toda despesa passa pelo conselheiro do subgrupo."
						bind:valor={consAcima}
					/>
				{/if}
				<Campo
					id="cfg-lider"
					rotulo="Aprovação da liderança a partir de (R$)"
					ajuda="Abaixo disso, a despesa lançada por quem cuida do subgrupo entra direto. Pedido de membro sempre passa por alguém."
					bind:valor={liderAcima}
				/>
				<div class="acoes">
					<Botao carregando={salvandoConfig} onclick={salvarConfig}>Salvar etapas</Botao>
					<Botao variante="texto" onclick={() => (editandoConfig = false)}>Fechar</Botao>
				</div>
				<p class="meta">
					Mudanças valem para as próximas despesas; as que já estão na fila seguem como foram
					lançadas.
				</p>
			</div>
		{/if}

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
									onclick={() => abrirComprovante(item.comprovanteUrl!)}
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
							<div class="acoes">
								<Botao
									carregando={decidindoId === item.id}
									onclick={() => decidir(item, 'aprovar')}
								>
									{item.aprovacaoConclui || item.etapas.at(-1)?.nivel === item.etapaAtual
										? 'Aprovar'
										: 'Aprovar e enviar à liderança'}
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
	.config,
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

	.config {
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha-sutil);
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
