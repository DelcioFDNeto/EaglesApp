<script lang="ts">
	import Botao from '$ui/Botao.svelte';
	import { toasts } from '$lib/toasts.svelte';
	import CartaoDaAcao from './CartaoDaAcao.svelte';
	import { conversa } from './estado-conversa.svelte';
	import { novoId, type MensagemTela } from './historico';
	import ListaSugestoes from './ListaSugestoes.svelte';
	import TarefasDaAta from './TarefasDaAta.svelte';

	let {
		mensagem,
		chegando = false
	}: {
		mensagem: MensagemTela;
		/** Ainda sendo escrita: o leitor de tela espera o texto inteiro. */
		chegando?: boolean;
	} = $props();

	let listaAberta = $state(false);

	async function copiar(texto: string) {
		try {
			await navigator.clipboard.writeText(texto);
			toasts.sucesso('Texto copiado.');
		} catch {
			toasts.erro('Não foi possível copiar automaticamente.');
		}
	}

	function verSugestoes() {
		listaAberta = true;
		conversa.adicionar({
			id: novoId(),
			papel: 'assistente',
			tipo: 'sugestoes',
			texto: 'Sugestões pendentes'
		});
	}
</script>

{#if mensagem.papel === 'pessoa'}
	<li class="balao pessoa"><p>{mensagem.texto}</p></li>
{:else if mensagem.papel === 'erro'}
	<li class="falha">
		<p>{mensagem.texto}</p>
		{#if mensagem.pergunta}
			<Botao
				variante="secundario"
				tamanho="compacto"
				desabilitado={conversa.enviando}
				onclick={() => void conversa.repetir(mensagem.id)}
			>
				Tentar de novo
			</Botao>
		{/if}
	</li>
{:else if mensagem.tipo === 'redigido'}
	{@const r = mensagem.resultado}
	<li class="balao assistente cartao">
		<p class="titulo">{r.tituloSugerido}</p>
		<div class="versao">
			<p class="rotulo">Para o app</p>
			<p class="gerado">{r.textoApp}</p>
			<div class="acoes">
				<Botao variante="secundario" tamanho="compacto" onclick={() => copiar(r.textoApp)}>
					Copiar versão do app
				</Botao>
			</div>
		</div>
		<div class="versao">
			<p class="rotulo">Para o WhatsApp</p>
			<p class="gerado">{r.textoWhatsapp}</p>
			<div class="acoes">
				<Botao variante="secundario" tamanho="compacto" onclick={() => copiar(r.textoWhatsapp)}>
					Copiar para WhatsApp
				</Botao>
				<a
					class="link-acao"
					href={`https://wa.me/?text=${encodeURIComponent(r.textoWhatsapp)}`}
					target="_blank"
					rel="noopener noreferrer"
				>
					Abrir no WhatsApp<span class="visualmente-oculto"> (abre em nova aba)</span>
				</a>
			</div>
		</div>
		{#if mensagem.aviso}
			<p class="aviso">{mensagem.aviso}</p>
		{/if}
	</li>
{:else if mensagem.tipo === 'ata'}
	{@const r = mensagem.resultado}
	<li class="balao assistente cartao">
		<p>{r.resumo}</p>
		{#if r.decisoes.length > 0}
			<div class="versao">
				<p class="rotulo">Decisões</p>
				<ul>
					{#each r.decisoes as d, i (i)}
						<li>{d}</li>
					{/each}
				</ul>
			</div>
		{/if}
		{#if r.tarefas.length > 0}
			<div class="versao">
				<p class="rotulo">Tarefas encontradas</p>
				<ul>
					{#each r.tarefas as t, i (i)}
						<li>
							{t.descricao}
							{#if t.responsavelSugerido}
								<span class="meta"> · Sugestão: {t.responsavelSugerido}</span>
							{/if}
						</li>
					{/each}
				</ul>
			</div>
			<TarefasDaAta extraidas={r.tarefas} />
		{/if}
		{#if mensagem.aviso}
			<p class="aviso">{mensagem.aviso}</p>
		{/if}
	</li>
{:else if mensagem.tipo === 'analise'}
	<li class="balao assistente">
		<p>{mensagem.texto}</p>
		{#if !listaAberta}
			<div class="acoes">
				<Botao variante="secundario" tamanho="compacto" onclick={verSugestoes}>
					Ver sugestões pendentes
				</Botao>
			</div>
		{/if}
	</li>
{:else if mensagem.tipo === 'sugestoes'}
	<li class="balao assistente cartao">
		<p class="titulo">Sugestões pendentes</p>
		<ListaSugestoes />
	</li>
{:else if mensagem.tipo === 'acao'}
	<li class="balao assistente" class:cartao={mensagem.situacao !== 'dispensada'}>
		<CartaoDaAcao {mensagem} />
	</li>
{:else}
	<li class="balao assistente" aria-live={chegando ? 'off' : undefined}>
		<p>{mensagem.texto}</p>
		{#if mensagem.aviso}
			<p class="aviso">{mensagem.aviso}</p>
		{/if}
		{#if mensagem.atalhos?.length}
			<div class="acoes telas">
				{#each mensagem.atalhos as a (a.href)}
					{@const fora = a.href.startsWith('https:')}
					<Botao
						variante="secundario"
						tamanho="compacto"
						href={a.href}
						target={fora ? '_blank' : undefined}
						rel={fora ? 'noopener noreferrer' : undefined}
					>
						{a.rotulo}{#if fora}<span class="visualmente-oculto"> (abre em nova aba)</span>{/if}
					</Botao>
				{/each}
			</div>
		{/if}
	</li>
{/if}

<style>
	.balao {
		max-width: min(36rem, 88%);
		padding: var(--esp-3) var(--esp-4);
		border-radius: var(--raio-lg);
		line-height: 1.55;
	}
	.balao p {
		margin: 0;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.pessoa {
		align-self: flex-end;
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
		border-bottom-right-radius: var(--raio-sm);
	}
	.assistente {
		align-self: flex-start;
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-bottom-left-radius: var(--raio-sm);
	}
	.cartao {
		width: min(36rem, 100%);
		max-width: 100%;
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}
	.balao .titulo {
		font-weight: 700;
	}
	.versao {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
	.balao .rotulo {
		font-size: var(--texto-xs);
		font-weight: 700;
		color: var(--cor-texto-2);
	}
	.balao .gerado {
		padding: var(--esp-3);
		border-radius: var(--raio-sm);
		background: var(--cor-superficie-2);
		font-size: var(--texto-sm);
		line-height: 1.5;
	}
	.versao ul {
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
		align-items: center;
		gap: var(--esp-2);
	}
	.balao .acoes {
		margin-top: var(--esp-1);
	}
	.balao .telas {
		margin-top: var(--esp-3);
	}
	.link-acao {
		min-height: var(--toque-min);
		display: inline-flex;
		align-items: center;
		padding: 0 var(--esp-2);
		font-size: var(--texto-sm);
		font-weight: 600;
	}
	.balao .aviso {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}
	.balao:not(.cartao) .aviso {
		margin-top: var(--esp-2);
	}
	.falha {
		align-self: center;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: var(--esp-2) var(--esp-3);
		max-width: 100%;
		padding: var(--esp-2) var(--esp-3);
		border-radius: var(--raio);
		background: var(--cor-erro-suave);
		color: var(--cor-erro);
		font-size: var(--texto-sm);
		text-align: center;
	}
	.falha p {
		margin: 0;
	}
</style>
