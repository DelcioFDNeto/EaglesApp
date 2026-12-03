<script lang="ts">
	import Botao from '$ui/Botao.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import { api } from '$lib/api';
	import { metadadoProvedorIa } from '$shared/integracoes';

	/**
	 * Pergunta livre ao assistente (Onda 4). A resposta usa só o que a pessoa
	 * pode ver no app; o servidor decide.
	 */

	let { ativa }: { ativa: boolean } = $props();

	const EXEMPLOS = [
		'Quais são minhas tarefas?',
		'Quando é o próximo PG?',
		'Em que escala estou?',
		'Quem está sumido?'
	];

	let pergunta = $state('');
	let perguntando = $state(false);
	let erro = $state<string | undefined>();
	let resposta = $state<{
		resposta: string;
		provedor: string;
		modelo?: string | null;
		semPermissao: string[];
		aviso: string | null;
	} | null>(null);

	async function perguntar(texto = pergunta) {
		if (texto.trim().length < 3) return;
		pergunta = texto;
		perguntando = true;
		erro = undefined;
		try {
			const res = await api.post('/api/ia/perguntar', { pergunta: texto.trim() });
			const d = await res.json().catch(() => ({}));
			if (res.ok) resposta = d;
			else erro = d.erro ?? 'Não foi possível responder agora.';
		} catch {
			erro = 'Sem conexão. Tente de novo.';
		} finally {
			perguntando = false;
		}
	}
</script>

<form
	class="bloco"
	onsubmit={(e) => {
		e.preventDefault();
		perguntar();
	}}
>
	<h2>Pergunte ao assistente</h2>
	<p class="desc">
		Responde com os dados do app que você já pode ver — agenda, escalas, tarefas, frequência e, para
		a liderança, financeiro e acompanhamento.
	</p>
	<div class="campo-textarea">
		<label for="ia-pergunta">Sua pergunta</label>
		<textarea
			id="ia-pergunta"
			rows="2"
			maxlength="500"
			placeholder="Ex.: Quais tarefas estão atrasadas?"
			bind:value={pergunta}
			onkeydown={(e) => {
				if (e.key === 'Enter' && !e.shiftKey) {
					e.preventDefault();
					perguntar();
				}
			}}
		></textarea>
	</div>
	<div class="exemplos" role="group" aria-label="Exemplos de pergunta">
		{#each EXEMPLOS as ex (ex)}
			<button
				type="button"
				class="exemplo"
				disabled={!ativa || perguntando}
				onclick={() => perguntar(ex)}
			>
				{ex}
			</button>
		{/each}
	</div>
	<Botao
		tipo="submit"
		largura="cheia"
		carregando={perguntando}
		desabilitado={!ativa || pergunta.trim().length < 3}
	>
		Perguntar
	</Botao>

	{#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}
	{#if resposta}
		<div class="previa" role="status" aria-live="polite">
			{#if resposta.aviso}<Aviso tom="aviso">{resposta.aviso}</Aviso>{/if}
			<p class="resposta">{resposta.resposta}</p>
			<p class="meta">
				{resposta.provedor !== 'deterministico'
					? `Resposta gerada via ${metadadoProvedorIa(resposta.provedor).rotulo}${resposta.modelo ? ` (${resposta.modelo})` : ''} com dados pseudonimizados (sem nomes nem contatos enviados).`
					: 'Resposta direta dos dados do app.'}
			</p>
		</div>
	{/if}
</form>

<style>
	.bloco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
	}
	h2 {
		font-size: var(--texto-lg);
	}
	.desc,
	.meta {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	.campo-textarea {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
	.campo-textarea label {
		font-size: var(--texto-sm);
		font-weight: 600;
	}
	textarea {
		padding: var(--esp-2) var(--esp-3);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		font-size: 16px;
		font-family: inherit;
	}
	.exemplos {
		display: flex;
		gap: var(--esp-2);
		flex-wrap: wrap;
	}
	.exemplo {
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border-radius: var(--raio-cheio);
		border: 1px solid var(--cor-linha-forte);
		background: var(--cor-fundo);
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		cursor: pointer;
	}
	.exemplo:disabled {
		cursor: not-allowed;
		opacity: 0.6;
	}
	.previa {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding: var(--esp-3);
		background: var(--cor-fundo);
		border-radius: var(--raio);
	}
	.resposta {
		white-space: pre-wrap;
		line-height: 1.5;
	}
</style>
