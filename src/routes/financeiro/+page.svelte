<!--
	O painel do financeiro (spec do painel, seção 1): o saldo e um cartão por assunto; cada
	cartão abre a própria tela. O [+] lança de qualquer lugar.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import CardKpi from '$ui/CardKpi.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Icone from '$ui/Icone.svelte';
	import { carregamento } from '$lib/carregamento.svelte';
	import LancarFlutuante from '$lib/financeiro/LancarFlutuante.svelte';
	import { buscarPainel } from '$lib/financeiro/cliente';
	import { formatarCentavos } from '$shared/financeiro/dinheiro';
	import { rotuloMes } from '$shared/financeiro/meses';
	import type { ContribuicoesNoPainel, Mes, PainelFinanceiro } from '$shared/financeiro/tipos';

	let painel = $state<PainelFinanceiro | null>(null);
	const tela = carregamento({ buscar: buscarPainel, mostrar: (novo) => (painel = novo) });

	onMount(tela.carregar);

	/** `dezembro` */
	const nomeDoMes = (m: Mes) => rotuloMes(m).split('/')[0] ?? m;

	const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

	function cartaoContribuicoes(c: ContribuicoesNoPainel) {
		if (c.tipo === 'equipe') {
			return {
				rotulo: `Contribuições de ${nomeDoMes(c.mes)}`,
				valor: `${c.pagaram} de ${c.total}`,
				detalhe:
					c.atrasados > 0
						? `pagaram · ${plural(c.atrasados, 'atrasado', 'atrasados')}`
						: 'pagaram · ninguém atrasado',
				tom: c.atrasados > 0 ? ('aviso' as const) : ('padrao' as const)
			};
		}
		return {
			rotulo: `Sua contribuição de ${nomeDoMes(c.mes)}`,
			valor:
				c.situacao === 'pago'
					? 'Paga'
					: c.situacao === 'parcial'
						? `Falta ${formatarCentavos(c.faltaCents)}`
						: 'Em aberto',
			detalhe:
				c.mesesAtrasados > 0
					? plural(c.mesesAtrasados, 'mês atrasado', 'meses atrasados')
					: undefined,
			tom:
				c.situacao === 'pago'
					? ('sucesso' as const)
					: c.mesesAtrasados > 0
						? ('aviso' as const)
						: ('padrao' as const)
		};
	}

	/** Quem não lança (o membro) vê só os próprios lançamentos. */
	const rotuloLancamentos = $derived(
		painel
			? `${painel.permissoes.veTudo || painel.permissoes.podeLancar ? 'Lançamentos' : 'Seus lançamentos'} de ${nomeDoMes(painel.mes.mes)}`
			: ''
	);
</script>

<svelte:head>
	<title>Financeiro · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha tela-painel">
		<header class="cabecalho-tela topo">
			<h1>Financeiro</h1>
			{#if painel?.permissoes.podeGerenciar}
				<a class="link-ajustes" href="/financeiro/ajustes">
					<Icone nome="admin" tamanho={16} />
					<span>Ajustes</span>
				</a>
			{/if}
		</header>

		{#if tela.erro && painel}
			<Aviso tom="erro">{tela.erro}</Aviso>
		{/if}
		{#if tela.erro && !painel}
			<FalhaAoCarregar
				icone="financeiro"
				oQue="o financeiro"
				motivo={tela.erro}
				aoTentar={tela.carregar}
			/>
		{:else if !painel}
			<Esqueleto variante="lista" linhas={4} rotulo="Carregando o financeiro" />
		{:else}
			{#if painel.primeiroUso}
				<a class="primeiro-uso surgir" href="/financeiro/ajustes">
					<strong>Comece pelo saldo de hoje</strong>
					<span>
						Informe quanto os Eagles já têm em cada conta. Depois, é só lançar o que entra e o que
						sai.
					</span>
					<Icone nome="chevron_direita" tamanho={18} />
				</a>
			{/if}

			<div class="grade-painel">
				<div class="coluna">
					{#if painel.saldo}
						<CardKpi
							rotulo="Saldo"
							valor={formatarCentavos(painel.saldo.totalCents)}
							detalhe={painel.saldo.contas
								.map((c) => `${c.nome} ${formatarCentavos(c.saldoCents)}`)
								.join(' · ')}
							tom={painel.saldo.totalCents < 0 ? 'negativo' : 'padrao'}
							destaque
							class="cartao-saldo"
						/>
					{/if}
					{#if painel.contribuicoes}
						{@const c = cartaoContribuicoes(painel.contribuicoes)}
						<CardKpi
							rotulo={c.rotulo}
							valor={c.valor}
							detalhe={c.detalhe}
							tom={c.tom}
							href="/financeiro/contribuicoes"
						/>
					{/if}
				</div>

				<div class="coluna">
					{#if painel.ultimoEvento && painel.permissoes.veTudo}
						{@const ev = painel.ultimoEvento}
						<CardKpi
							rotulo={ev.titulo}
							valor={formatarCentavos(ev.resultadoCents)}
							detalhe={`Entrou ${formatarCentavos(ev.entradasCents)} · saiu ${formatarCentavos(ev.saidasCents)}`}
							tom={ev.resultadoCents < 0 ? 'negativo' : 'padrao'}
							href={`/financeiro/eventos/${ev.eventoId}`}
						/>
					{/if}
					<CardKpi
						rotulo={rotuloLancamentos}
						valor={painel.mes.quantidade}
						detalhe={`+${formatarCentavos(painel.mes.entradasCents)} · −${formatarCentavos(painel.mes.saidasCents)}`}
						href="/financeiro/lancamentos"
					/>
					{#if painel.aprovacoesPendentes !== null}
						<CardKpi
							rotulo="Aprovações"
							valor={`${painel.aprovacoesPendentes} aguardando`}
							tom={painel.aprovacoesPendentes > 0 ? 'aviso' : 'padrao'}
							href="/financeiro/aprovacoes"
						/>
					{/if}
				</div>
			</div>
		{/if}
	</div>
</main>

<LancarFlutuante aoSalvar={tela.carregar} />

<style>
	/* Espaço para o [+] não cobrir o último cartão. */
	.tela-painel {
		padding-bottom: 88px;
	}

	.topo {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
	}

	.link-ajustes {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-1);
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font-size: var(--texto-sm);
		font-weight: 600;
		text-decoration: none;
	}

	@media (hover: hover) and (pointer: fine) {
		.link-ajustes:hover {
			border-color: var(--cor-linha-forte);
		}
	}

	.primeiro-uso {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: center;
		gap: var(--esp-1) var(--esp-3);
		padding: var(--esp-4);
		border: 1px solid var(--cor-marca);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie-elevada);
		color: var(--cor-texto);
		text-decoration: none;
	}

	.primeiro-uso strong {
		font-size: var(--texto-lg);
		color: var(--cor-marca);
	}

	.primeiro-uso span {
		grid-column: 1;
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.primeiro-uso :global(svg) {
		grid-column: 2;
		grid-row: 1 / span 2;
		color: var(--cor-marca);
	}

	.grade-painel,
	.coluna {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		min-width: 0;
	}

	.grade-painel :global(.cartao-saldo .valor) {
		font-size: var(--texto-3xl, 2rem);
	}

	/* Os valores do detalhe (por conta, entrou e saiu) também são números. */
	.grade-painel :global(.card-kpi .detalhe) {
		font-variant-numeric: tabular-nums;
	}

	@media (min-width: 960px) {
		.grade-painel {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			align-items: start;
		}
	}
</style>
