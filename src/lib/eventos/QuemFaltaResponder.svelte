<script lang="ts">
	import Botao from '$ui/Botao.svelte';
	import Icone from '$ui/Icone.svelte';
	import { toasts } from '$lib/toasts.svelte';
	import { nomeExibicao } from '$shared/nome';
	import {
		recadoDeQuemFalta,
		recadoParaPessoa,
		type PessoaSemResposta
	} from '$shared/recados-do-encontro';
	import { linkWhatsApp, telefoneValido } from '$shared/telefone';
	import { linkWhatsapp } from '$shared/whatsapp';

	let {
		titulo,
		inicio,
		link,
		pessoas,
		minhaPessoaId
	}: {
		titulo: string;
		inicio: string;
		link: string;
		pessoas: PessoaSemResposta[];
		/** Quem organiza também pode estar devendo a resposta: aparece como "Você". */
		minhaPessoaId: string | null;
	} = $props();

	/** Até aqui a lista já vem aberta: não empurra a chamada para longe. */
	const POUCAS = 5;

	const recado = $derived(recadoDeQuemFalta({ titulo, inicio, link, total: pessoas.length }));

	const recadoPara = (p: PessoaSemResposta) =>
		recadoParaPessoa({
			nome: nomeExibicao({ fullName: p.nome, apelido: p.apelido }),
			titulo,
			inicio,
			link: p.temAcesso ? link : null
		});

	async function copiar() {
		try {
			await navigator.clipboard.writeText(recado);
			toasts.sucesso('Recado copiado.');
		} catch {
			toasts.erro('Não foi possível copiar o recado.');
		}
	}
</script>

<section aria-labelledby="titulo-sem-resposta">
	<div class="cabecalho">
		<h2 id="titulo-sem-resposta">Quem falta responder</h2>
		{#if pessoas.length > 0}
			<span class="contador">
				{pessoas.length}
				{pessoas.length === 1 ? 'pessoa' : 'pessoas'}
			</span>
		{/if}
	</div>

	{#if pessoas.length === 0}
		<p class="vazio">Todo mundo respondeu.</p>
	{:else}
		<div class="recado">
			<p>O recado para o grupo diz quantas respostas faltam, sem nomes.</p>
			<div class="acoes">
				<Botao href={linkWhatsapp(recado)} target="_blank" rel="noopener noreferrer">
					Lembrar no WhatsApp
				</Botao>
				<Botao variante="secundario" onclick={copiar} aria-label="Copiar recado">Copiar</Botao>
			</div>
		</div>

		<details open={pessoas.length <= POUCAS}>
			<summary>
				Nomes de quem falta
				<Icone nome="chevron_direita" tamanho={16} class="seta-detalhe" />
			</summary>
			<ul>
				{#each pessoas as p (p.id)}
					<li>
						<div class="quem">
							<strong>{p.nome}</strong>
							{#if p.id === minhaPessoaId}
								<span>Você</span>
							{:else if !p.temAcesso}
								<span>Sem acesso ao app</span>
							{/if}
						</div>
						{#if p.whatsapp && telefoneValido(p.whatsapp) && p.id !== minhaPessoaId}
							<Botao
								variante="secundario"
								tamanho="compacto"
								href={linkWhatsApp(recadoPara(p), p.whatsapp)}
								target="_blank"
								rel="noopener noreferrer"
								aria-label={`Chamar ${p.nome} no WhatsApp`}
							>
								Chamar
							</Botao>
						{/if}
					</li>
				{/each}
			</ul>
		</details>
	{/if}
</section>

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	.cabecalho {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	h2 {
		font-size: var(--texto-lg);
	}

	.contador {
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-texto-3);
	}

	.vazio,
	.recado p {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.recado {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.acoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	summary {
		display: flex;
		align-items: center;
		min-height: var(--toque-min);
		font-size: var(--texto-sm);
		font-weight: 600;
		gap: var(--esp-1);
		color: var(--cor-marca);
		cursor: pointer;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	summary :global(.seta-detalhe) {
		transition: transform var(--dur-entrada) var(--ease-saida);
	}

	details[open] summary :global(.seta-detalhe) {
		transform: rotate(90deg);
	}

	ul {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
	}

	.quem {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.quem span {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}
</style>
