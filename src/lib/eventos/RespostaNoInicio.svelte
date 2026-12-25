<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Icone from '$ui/Icone.svelte';
	import VistoDesenhado from '$ui/VistoDesenhado.svelte';
	import { api } from '$lib/api';
	import { emblemas } from '$lib/emblemas/estado.svelte';
	import type { MinhaFuncao } from '$shared/escala';
	import {
		opcaoConfirma,
		respostaRapida,
		textoDaResposta,
		type MinhaResposta,
		type OpcaoRsvp
	} from '$shared/rsvp';

	/** Pé do cartão do próximo encontro: responder num toque, sem sair do Início. */
	let {
		eventoId,
		opcoes,
		minha,
		aoResponder,
		children
	}: {
		eventoId: string;
		opcoes: OpcaoRsvp[];
		minha: MinhaResposta | null;
		/** Chamado depois que o servidor guardou a resposta, com as funções da pessoa como ficaram. */
		aoResponder: (resposta: MinhaResposta, funcoes?: MinhaFuncao[]) => void;
		/** O que mais a pessoa responde neste encontro, entre a presença e os links. */
		children?: Snippet;
	} = $props();

	let raiz = $state<HTMLElement>();
	let mudando = $state(false);
	let enviando = $state<string | null>(null);
	let recemRespondida = $state(false);
	let erro = $state<string | undefined>(undefined);

	const pagina = $derived(`/eventos/${eventoId}`);
	const botoes = $derived(respostaRapida(opcoes));
	const temOutras = $derived(
		botoes.vou !== null && opcoes.some((o) => o.key !== botoes.vou?.key && o.key !== 'nao_vou')
	);
	const perguntando = $derived(minha === null || mudando);
	const texto = $derived(minha ? textoDaResposta(opcoes, minha.option) : '');
	const confirma = $derived(opcoes.some((o) => o.key === minha?.option && opcaoConfirma(o)));

	/** Abre ou fecha a pergunta. Os botões trocam de lugar, então o foco vai para os novos. */
	async function perguntar(sim: boolean) {
		mudando = sim;
		erro = undefined;
		recemRespondida = false;
		await tick();
		raiz?.querySelector('button')?.focus();
	}

	async function responder(chave: string) {
		enviando = chave;
		erro = undefined;
		try {
			// Sem falar da observação: a que a pessoa escreveu antes continua valendo.
			const res = await api.post(`/api/eventos/${eventoId}/inscricoes`, { option: chave });
			const data = await res.json().catch(() => ({}));
			if (!res.ok) {
				erro = data.erro ?? 'Não foi possível enviar sua resposta.';
				return;
			}
			aoResponder({ option: chave, guests: 0 }, data.minhasFuncoes);
			await perguntar(false);
			recemRespondida = true;
			emblemas.fez(
				opcoes.some((o) => o.key === chave && opcaoConfirma(o)) ? 'presenca' : undefined
			);
		} catch {
			erro = 'Sem conexão. Sua resposta não foi enviada; tente de novo.';
		} finally {
			enviando = null;
		}
	}
</script>

<div class="rodape" bind:this={raiz}>
	<!-- Sempre na página: o leitor de tela só anuncia o que muda dentro de uma região que já existia. -->
	<p class="visualmente-oculto" role="status">
		{recemRespondida ? `Resposta enviada: ${texto}.` : ''}
	</p>

	{#if perguntando}
		<div class="botoes" role="group" aria-label="Sua resposta">
			{#if botoes.vou}
				{@const vou = botoes.vou}
				<Botao
					carregando={enviando === vou.key}
					desabilitado={enviando !== null && enviando !== vou.key}
					onclick={() => responder(vou.key)}
				>
					{vou.texto}
				</Botao>
			{:else}
				<Botao href={pagina}>Escolher resposta</Botao>
			{/if}
			{#if botoes.naoVou}
				{@const naoVou = botoes.naoVou}
				<Botao
					variante="secundario"
					carregando={enviando === naoVou.key}
					desabilitado={enviando !== null && enviando !== naoVou.key}
					onclick={() => responder(naoVou.key)}
				>
					{naoVou.texto}
				</Botao>
			{/if}
			{#if mudando}
				<Botao variante="texto" desabilitado={enviando !== null} onclick={() => perguntar(false)}>
					Cancelar
				</Botao>
			{/if}
		</div>
	{:else if minha}
		<div class="respondida">
			<p>
				{#if confirma && recemRespondida}
					<VistoDesenhado tamanho={20} />
				{:else if confirma}
					<span class="visto"><Icone nome="check" tamanho={18} /></span>
				{/if}
				<strong>{texto}</strong>
				{#if minha.guests > 0}
					<span class="convidados">
						+{minha.guests}
						{minha.guests === 1 ? 'convidado' : 'convidados'}
					</span>
				{/if}
			</p>
			<Botao variante="secundario" onclick={() => perguntar(true)}>Mudar resposta</Botao>
		</div>
	{/if}

	{#if erro}
		<p class="erro" role="alert">{erro}</p>
	{/if}

	{@render children?.()}

	<div class="links">
		<a href={pagina}>{perguntando && temOutras ? 'Outras respostas' : 'Ver encontro'}</a>
		<a href="/eventos">Ver agenda completa</a>
	</div>
</div>

<style>
	.rodape {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.botoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.botoes > :global(.botao) {
		flex: 1 1 8rem;
	}

	.respondida {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2) var(--esp-4);
	}

	.respondida p {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
	}

	.visto {
		display: inline-flex;
		color: var(--cor-sucesso);
	}

	.convidados {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.erro {
		font-size: var(--texto-sm);
		color: var(--cor-erro);
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		column-gap: var(--esp-5);
	}

	.links a {
		display: inline-flex;
		align-items: center;
		min-height: var(--toque-min);
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
		text-decoration: none;
	}

	@media (hover: hover) and (pointer: fine) {
		.links a:hover {
			color: var(--cor-marca);
			opacity: 1;
		}
	}
</style>
