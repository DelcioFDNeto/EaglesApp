<!--
	Os lançamentos por dia (spec do painel, seção 8), com o comprovante e o estorno.
	Usada em Lançamentos e na tela de um evento; o vazio fica com a tela, que sabe dizer
	por que não há nada.
-->
<script lang="ts">
	import BadgeStatus from '$ui/BadgeStatus.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import { buscarBlobUrl } from '$lib/api';
	import { toasts } from '$lib/toasts.svelte';
	import { agruparPorDia, type ItemLista } from './agrupar';
	import { estornar } from './cliente';
	import { formatarCentavos } from '$shared/financeiro/dinheiro';
	import type { LinhaMovimentacao } from '$shared/financeiro/tipos';

	let {
		movimentacoes,
		podeEstornar = false,
		ocultarEvento = false,
		aoMudar
	}: {
		movimentacoes: readonly LinhaMovimentacao[];
		podeEstornar?: boolean;
		/** Na tela do evento, o nome dele em cada linha só repetiria o título. */
		ocultarEvento?: boolean;
		/** Depois de um estorno: a tela recarrega o que mostra. */
		aoMudar?: () => void | Promise<void>;
	} = $props();

	const dias = $derived(agruparPorDia(movimentacoes));

	function valorComSinal(m: LinhaMovimentacao): string {
		return `${m.kind === 'entrada' ? '+' : '−'} ${formatarCentavos(m.amountCents)}`;
	}

	function detalhes(m: LinhaMovimentacao): string {
		const partes = [m.accountName ?? 'Sem conta'];
		if (m.contributorName)
			partes.push(`${m.kind === 'entrada' ? 'de' : 'para'} ${m.contributorName}`);
		if (m.eventTitle && !ocultarEvento) partes.push(m.eventTitle);
		if (m.groupName) partes.push(m.groupName);
		// A descrição automática ("Vendas: Bazar") só repete a categoria e o evento.
		const automatica = m.eventTitle ? `${m.categoryName}: ${m.eventTitle}` : null;
		if (m.description && m.description !== m.categoryName && m.description !== automatica)
			partes.push(m.description);
		return partes.join(' · ');
	}

	function podeEstornarLinhas(movs: readonly LinhaMovimentacao[]): boolean {
		return (
			podeEstornar &&
			movs.every((m) => m.status === 'confirmada' && !m.jaEstornada && !m.reversesTransactionId)
		);
	}

	let abrindoComprovante = $state<string | null>(null);

	async function abrirComprovante(m: LinhaMovimentacao) {
		if (!m.receiptUrl) return;
		abrindoComprovante = m.id;
		try {
			const url = await buscarBlobUrl(m.receiptUrl);
			if (!url) toasts.erro('Não foi possível abrir o comprovante.');
			else window.open(url, '_blank', 'noopener,noreferrer');
		} finally {
			abrindoComprovante = null;
		}
	}

	// ---- Estorno -------------------------------------------------------------------

	let alvoEstorno = $state<{ id: string; resumo: string } | null>(null);
	let confirmandoEstorno = $state(false);
	let motivoEstorno = $state('');
	let erroEstorno = $state<string | undefined>(undefined);
	let estornando = $state(false);

	function pedirEstorno(item: ItemLista) {
		alvoEstorno =
			item.tipo === 'entre_contas'
				? {
						id: item.movs[0].id,
						resumo: `${item.de} → ${item.para}, ${formatarCentavos(item.amountCents)}`
					}
				: {
						id: item.mov.id,
						resumo: `${item.mov.categoryName}, ${formatarCentavos(item.mov.amountCents)}`
					};
		motivoEstorno = '';
		erroEstorno = undefined;
		confirmandoEstorno = true;
	}

	async function confirmarEstorno() {
		if (!alvoEstorno) return;
		if (motivoEstorno.trim().length < 3) {
			erroEstorno = 'Informe o motivo do estorno.';
			return;
		}
		estornando = true;
		erroEstorno = undefined;
		try {
			const r = await estornar(alvoEstorno.id, motivoEstorno.trim());
			toasts.sucesso(r.mensagem);
			confirmandoEstorno = false;
			await aoMudar?.();
		} catch (e) {
			erroEstorno = e instanceof Error ? e.message : 'Não foi possível estornar.';
		} finally {
			estornando = false;
		}
	}
</script>

{#each dias as dia (dia.dia)}
	<section class="dia" aria-labelledby={`dia-${dia.dia}`}>
		<h3 id={`dia-${dia.dia}`}>{dia.rotulo}</h3>
		<ul class="lista">
			{#each dia.itens as item (item.tipo === 'entre_contas' ? item.movs[0].id : item.mov.id)}
				{#if item.tipo === 'entre_contas'}
					{@const estorno = !!item.movs[0].reversesTransactionId}
					<li class="item-lancamento entre-contas">
						<div class="linha-principal">
							<span class="titulo">{item.de} → {item.para}</span>
							<strong class="valor tabular">{formatarCentavos(item.amountCents)}</strong>
						</div>
						<p class="meta">
							Entre contas{#if item.movs[0].description}
								· {item.movs[0].description}{/if}
						</p>
						{#if estorno || item.movs.some((m) => m.jaEstornada)}
							<div class="selos">
								{#if estorno}<BadgeStatus texto="Estorno" tom="aviso" tamanho="compacto" />{/if}
								{#if item.movs.some((m) => m.jaEstornada)}
									<BadgeStatus texto="Estornada" tom="aviso" tamanho="compacto" />
								{/if}
							</div>
						{/if}
						{#if podeEstornarLinhas(item.movs)}
							<div class="acoes-item">
								<Botao variante="texto" tamanho="compacto" onclick={() => pedirEstorno(item)}>
									Estornar
								</Botao>
							</div>
						{/if}
					</li>
				{:else}
					{@const m = item.mov}
					<li class="item-lancamento" class:apagada={m.status !== 'confirmada' || m.jaEstornada}>
						<div class="linha-principal">
							<span class="titulo">{m.categoryName}</span>
							<strong class="valor tabular" class:entrada={m.kind === 'entrada'}>
								{valorComSinal(m)}
							</strong>
						</div>
						<p class="meta">{detalhes(m)}</p>
						{#if m.reversesTransactionId || m.jaEstornada || m.status !== 'confirmada'}
							<div class="selos">
								{#if m.reversesTransactionId}
									<BadgeStatus texto="Estorno" tom="aviso" tamanho="compacto" />
								{/if}
								{#if m.jaEstornada}
									<BadgeStatus texto="Estornada" tom="aviso" tamanho="compacto" />
								{/if}
								{#if m.status === 'pendente_aprovacao'}
									<BadgeStatus
										texto="Aguardando aprovação"
										tom="aviso"
										icone="relogio"
										tamanho="compacto"
									/>
								{:else if m.status === 'rejeitada'}
									<BadgeStatus texto="Rejeitada" tom="erro" tamanho="compacto" />
								{/if}
							</div>
						{/if}
						{#if m.receiptUrl || podeEstornarLinhas([m])}
							<div class="acoes-item">
								{#if m.receiptUrl?.startsWith('/api/')}
									<Botao
										variante="texto"
										tamanho="compacto"
										carregando={abrindoComprovante === m.id}
										onclick={() => abrirComprovante(m)}
									>
										Ver comprovante
									</Botao>
								{:else if m.receiptUrl}
									<a
										class="link-comprovante"
										href={m.receiptUrl}
										target="_blank"
										rel="noopener noreferrer">Ver comprovante</a
									>
								{/if}
								{#if podeEstornarLinhas([m])}
									<Botao variante="texto" tamanho="compacto" onclick={() => pedirEstorno(item)}>
										Estornar
									</Botao>
								{/if}
							</div>
						{/if}
					</li>
				{/if}
			{/each}
		</ul>
	</section>
{/each}

<Confirmacao
	bind:aberta={confirmandoEstorno}
	titulo="Estornar lançamento"
	rotuloConfirmar="Estornar"
	tom="perigo"
	carregando={estornando}
	erro={erroEstorno}
	aoConfirmar={confirmarEstorno}
>
	<p>
		{alvoEstorno?.resumo}. O lançamento não some: entra um lançamento inverso, com o motivo, no
		livro-caixa.
	</p>
	<Campo id="estorno-motivo" rotulo="Motivo do estorno" bind:valor={motivoEstorno} obrigatorio />
</Confirmacao>

<style>
	.dia {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.dia h3 {
		font-size: var(--texto-sm);
		font-weight: 700;
		color: var(--cor-texto-2);
	}

	.lista {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg, 14px);
		background: var(--cor-superficie);
		overflow: hidden;
	}

	.item-lancamento {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
		padding: var(--esp-3) var(--esp-4);
		min-width: 0;
	}

	.item-lancamento + .item-lancamento {
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.item-lancamento.apagada .valor {
		color: var(--cor-texto-3);
	}

	.linha-principal {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--esp-3);
		min-width: 0;
	}

	.titulo {
		font-weight: 600;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.valor {
		flex: none;
		font-weight: 700;
		white-space: nowrap;
	}

	.valor.entrada {
		color: var(--cor-sucesso);
	}

	.meta {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
		overflow-wrap: anywhere;
	}

	.selos,
	.acoes-item {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
	}

	.link-comprovante {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-marca);
	}
</style>
