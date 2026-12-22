<script lang="ts">
	import { tick } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import { api } from '$lib/api';
	import { formaDeResponder, type PedidoDeAcesso } from '$lib/cadastro/pedidos';
	import { toasts } from '$lib/toasts.svelte';
	import { MOTIVO_SEMELHANTE } from '$shared/cadastro';
	import { formatarTelefone } from '$shared/telefone';
	import { haQuantosDias } from '$shared/tempo';

	/**
	 * Quem tocou em "Solicitar acesso" na tela de entrada e espera resposta. O pedido sai da lista
	 * quando a ficha da pessoa chega ou quando ela aceita o convite (`$server/cadastro/pedidos`).
	 */
	let {
		pedidos = $bindable(),
		urlDaFicha,
		podeCriarLink
	}: {
		pedidos: PedidoDeAcesso[];
		/** Vazio quando não há link de cadastro ativo. */
		urlDaFicha: string;
		podeCriarLink: boolean;
	} = $props();

	/** Os primeiros da fila; o resto a um toque, para não empurrar a tela toda. */
	const A_VISTA = 5;
	let todos = $state(false);
	const visiveis = $derived(todos ? pedidos : pedidos.slice(0, A_VISTA));

	let alvo = $state<PedidoDeAcesso | null>(null);
	let confirmando = $state(false);
	let tirando = $state(false);
	let erro = $state<string | undefined>();
	let titulo: HTMLElement | undefined = $state();

	function perguntar(pedido: PedidoDeAcesso) {
		alvo = pedido;
		erro = undefined;
		confirmando = true;
	}

	async function tirar() {
		if (!alvo) return;
		const { id } = alvo;
		tirando = true;
		erro = undefined;
		try {
			const res = await api.delete(`/api/cadastro/pedidos/${id}`);
			// 404: outra pessoa da liderança tirou antes, ou a ficha chegou.
			if (!res.ok && res.status !== 404) {
				const d = await res.json().catch(() => ({}));
				erro = d.erro ?? 'Não foi possível tirar da lista.';
				return;
			}
			confirmando = false;
			// O diálogo devolve o foco ao botão, que sai da tela junto com o pedido.
			await tick();
			titulo?.focus();
			pedidos = pedidos.filter((p) => p.id !== id);
			toasts.sucesso('Pedido tirado da lista.');
		} catch {
			erro = 'Sem conexão. O pedido continua na lista.';
		} finally {
			tirando = false;
		}
	}
</script>

<section aria-labelledby="titulo-pedidos">
	<div class="cabecalho">
		<h2 id="titulo-pedidos" tabindex="-1" bind:this={titulo}>Pedidos de acesso</h2>
		{#if pedidos.length > 0}<span class="contador">{pedidos.length}</span>{/if}
	</div>
	<p class="detalhe">
		{#if pedidos.length === 0}
			Nenhum pedido esperando.
		{:else if urlDaFicha}
			Quem pediu na tela de entrada do app. O pedido sai da lista quando a ficha da pessoa chega.
		{:else if podeCriarLink}
			Quem pediu na tela de entrada do app. Crie o link da equipe para poder mandar a ficha.
		{:else}
			Quem pediu na tela de entrada do app. Peça a um líder para criar o link da equipe.
		{/if}
	</p>

	<ul>
		{#each visiveis as p (p.id)}
			{@const resposta = urlDaFicha && !p.fichaId ? formaDeResponder(p, urlDaFicha) : null}
			{@const conhecido = Boolean(p.fichaId) || p.cadastros.some((c) => !c.removida)}
			<li>
				<div class="quem">
					<strong>{p.nome}</strong>
					<span class="detalhe">{haQuantosDias(p.criadoEm)}</span>
				</div>
				<div class="contatos">
					{#if p.telefone}<span>{formatarTelefone(p.telefone)}</span>{/if}
					<span>{p.email}</span>
				</div>

				{#if p.fichaId}
					<div class="achado">
						<span>A ficha desta pessoa já chegou.</span>
						<Botao tamanho="compacto" href={`/pessoas/cadastros/${p.fichaId}`}>Revisar ficha</Botao>
					</div>
				{:else}
					{#each p.cadastros as c (c.id)}
						<div class="achado">
							<span>
								{c.removida
									? 'Pode ser alguém removido do cadastro:'
									: 'Pode já estar no cadastro:'}
								<strong>{c.nome}</strong>, {MOTIVO_SEMELHANTE[c.motivo]}.
							</span>
							{#if !c.removida}
								<Botao
									tamanho="compacto"
									href={`/pessoas?pessoa=${c.id}`}
									aria-label={`Abrir cadastro de ${c.nome}`}
								>
									Abrir cadastro
								</Botao>
							{/if}
						</div>
					{/each}
				{/if}

				<div class="acoes">
					{#if resposta}
						<Botao
							tamanho="compacto"
							variante={conhecido ? 'secundario' : 'primario'}
							href={resposta.href}
							target={resposta.href.startsWith('https:') ? '_blank' : undefined}
							rel="noopener"
							aria-label={`${resposta.rotulo}: ${p.nome}`}
						>
							{resposta.rotulo}
						</Botao>
					{/if}
					<Botao
						tamanho="compacto"
						variante="texto"
						onclick={() => perguntar(p)}
						aria-label={`Tirar da lista: ${p.nome}`}
					>
						Tirar da lista
					</Botao>
				</div>
			</li>
		{/each}
	</ul>

	{#if pedidos.length > A_VISTA}
		<div>
			<Botao variante="texto" onclick={() => (todos = !todos)} aria-expanded={todos}>
				{todos ? 'Ver menos' : `Ver mais ${pedidos.length - A_VISTA}`}
			</Botao>
		</div>
	{/if}
</section>

{#if alvo}
	<Confirmacao
		bind:aberta={confirmando}
		titulo={`Tirar ${alvo.nome} da lista?`}
		rotuloConfirmar="Tirar da lista"
		tom="perigo"
		carregando={tirando}
		{erro}
		aoConfirmar={tirar}
	>
		<p>O nome e os contatos deste pedido são apagados agora. A pessoa pode pedir de novo.</p>
	</Confirmacao>
{/if}

<style>
	section,
	ul,
	li {
		display: flex;
		flex-direction: column;
	}

	section {
		gap: var(--esp-2);
	}

	.cabecalho,
	.quem,
	.contatos,
	.achado,
	.acoes {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
	}

	.cabecalho {
		gap: var(--esp-2);
	}

	h2 {
		font-size: var(--texto-lg);
	}

	h2:focus {
		outline: none;
	}

	.contador {
		min-width: 24px;
		height: 24px;
		padding: 0 8px;
		display: inline-grid;
		place-items: center;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
		font-size: var(--texto-xs);
		font-weight: 800;
	}

	.detalhe,
	.contatos,
	.achado {
		font-size: var(--texto-sm);
	}

	.detalhe,
	.contatos {
		color: var(--cor-texto-2);
	}

	ul {
		list-style: none;
		padding: 0;
		gap: var(--esp-2);
	}

	li {
		gap: var(--esp-2);
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie);
	}

	.quem {
		justify-content: space-between;
		gap: 0 var(--esp-3);
	}

	.contatos {
		gap: 0 var(--esp-3);
		user-select: text;
	}

	.quem strong,
	.contatos span,
	.achado span {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.achado {
		justify-content: space-between;
		gap: var(--esp-2) var(--esp-3);
		padding: var(--esp-2) var(--esp-3);
		border-radius: var(--raio);
		background: var(--cor-superficie-2);
	}

	.acoes {
		gap: var(--esp-2);
	}
</style>
