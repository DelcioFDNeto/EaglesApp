<script lang="ts">
	import type { Snippet } from 'svelte';
	import { tick } from 'svelte';
	import Botao from './Botao.svelte';
	import Icone from './Icone.svelte';

	/**
	 * Confirmação de ação importante, num <dialog> nativo: o navegador prende o
	 * foco dentro, fecha com Esc e devolve o foco a quem abriu.
	 *
	 * `exigirTexto`: para o que não se desfaz com um clique (remover uma pessoa,
	 * apagar um acesso), a pessoa digita a palavra pedida antes de confirmar.
	 *
	 * Movimento: entra em 200 ms (opacidade + escala 0,96, centrado: um modal
	 * não nasce de um botão) e o fundo escurece junto. Sai do mesmo jeito onde
	 * o navegador sabe animar a saída de um <dialog>; nos outros, some na hora.
	 */
	let {
		aberta = $bindable(false),
		titulo,
		rotuloConfirmar,
		tom = 'padrao',
		carregando = false,
		exigirTexto = undefined,
		erro = undefined,
		aoConfirmar,
		campos = undefined,
		children
	}: {
		aberta: boolean;
		titulo: string;
		rotuloConfirmar: string;
		tom?: 'padrao' | 'perigo';
		carregando?: boolean;
		/** Palavra que a pessoa precisa digitar para liberar o botão. */
		exigirTexto?: string;
		erro?: string;
		aoConfirmar: () => void | Promise<void>;
		campos?: Snippet;
		children: Snippet;
	} = $props();

	const id = $props.id();
	let dialogo: HTMLDialogElement | undefined = $state();
	let digitado = $state('');
	let campoEl: HTMLInputElement | undefined = $state();

	const normalizar = (t: string) =>
		t
			.trim()
			.toLocaleLowerCase('pt-BR')
			.normalize('NFD')
			.replace(/\p{Diacritic}/gu, '');

	const liberado = $derived(!exigirTexto || normalizar(digitado) === normalizar(exigirTexto));

	$effect(() => {
		if (!dialogo) return;
		if (aberta && !dialogo.open) {
			digitado = '';
			dialogo.showModal();
			if (exigirTexto) tick().then(() => campoEl?.focus());
		} else if (!aberta && dialogo.open) {
			dialogo.close();
		}
	});

	function fechar() {
		if (carregando) return;
		aberta = false;
	}

	async function confirmar(e: SubmitEvent) {
		e.preventDefault();
		if (!liberado || carregando) return;
		await aoConfirmar();
	}
</script>

<dialog
	bind:this={dialogo}
	class="confirmacao tom-{tom}"
	aria-labelledby="{id}-titulo"
	aria-describedby="{id}-texto"
	onclose={() => (aberta = false)}
	oncancel={(e) => {
		if (carregando) e.preventDefault();
	}}
	onclick={(e) => {
		// Toque no fundo (fora da caixa) fecha.
		if (e.target === dialogo) fechar();
	}}
>
	<form class="caixa" onsubmit={confirmar}>
		<div class="cabeca">
			{#if tom === 'perigo'}
				<span class="selo" aria-hidden="true"><Icone nome="lixeira" tamanho={18} /></span>
			{/if}
			<h2 id="{id}-titulo">{titulo}</h2>
		</div>

		<div class="texto" id="{id}-texto">
			{@render children()}
		</div>

		{#if campos}
			<div class="campos-extras">
				{@render campos()}
			</div>
		{/if}

		{#if exigirTexto}
			<label class="digitar" for="{id}-digitar">
				<span>Para confirmar, digite <strong>{exigirTexto}</strong></span>
				<input
					bind:this={campoEl}
					bind:value={digitado}
					id="{id}-digitar"
					type="text"
					autocomplete="off"
					autocapitalize="off"
					spellcheck="false"
					aria-invalid={erro ? 'true' : undefined}
					aria-describedby={erro ? `${id}-erro` : undefined}
				/>
			</label>
		{/if}

		{#if erro}
			<p class="erro" id="{id}-erro" role="alert">
				<Icone nome="fechar" tamanho={14} />
				{erro}
			</p>
		{/if}

		<div class="acoes">
			<Botao variante="secundario" onclick={fechar} desabilitado={carregando}>Cancelar</Botao>
			<Botao
				tipo="submit"
				variante={tom === 'perigo' ? 'destrutivo' : 'primario'}
				{carregando}
				desabilitado={!liberado}
			>
				{rotuloConfirmar}
			</Botao>
		</div>
	</form>
</dialog>

<style>
	.confirmacao {
		width: min(calc(100% - 2 * var(--esp-4)), 460px);
		max-height: calc(100dvh - 2 * var(--esp-4));
		margin: auto;
		padding: 0;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie-elevada);
		color: var(--cor-texto);
		box-shadow: var(--sombra-3);
		overflow: auto;
		opacity: 1;
		transform: scale(1);
		transition:
			opacity 200ms var(--ease-saida),
			transform 200ms var(--ease-saida),
			overlay 200ms allow-discrete,
			display 200ms allow-discrete;
	}

	.confirmacao:not([open]) {
		opacity: 0;
		transform: scale(0.96);
	}

	@starting-style {
		.confirmacao[open] {
			opacity: 0;
			transform: scale(0.96);
		}
	}

	.confirmacao::backdrop {
		background: var(--cor-overlay);
		opacity: 1;
		transition:
			opacity 200ms var(--ease-saida),
			overlay 200ms allow-discrete,
			display 200ms allow-discrete;
	}

	.confirmacao:not([open])::backdrop {
		opacity: 0;
	}

	@starting-style {
		.confirmacao[open]::backdrop {
			opacity: 0;
		}
	}

	.caixa {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-5);
	}

	.cabeca {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
	}

	.selo {
		display: inline-grid;
		place-items: center;
		flex: none;
		width: 36px;
		height: 36px;
		border-radius: var(--raio);
		border: 1px solid currentColor;
		color: var(--cor-perigo);
		background: var(--cor-perigo-suave);
	}

	h2 {
		font-size: var(--texto-lg);
	}

	.texto {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.campos-extras {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.digitar {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.digitar strong {
		color: var(--cor-texto);
	}

	.digitar input {
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
	}

	.digitar input:focus-visible {
		border-color: var(--cor-foco);
		outline: 2px solid color-mix(in srgb, var(--cor-foco) 30%, transparent);
		outline-offset: 0;
	}

	.erro {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		padding: var(--esp-2) var(--esp-3);
		border-radius: var(--raio);
		background: var(--cor-erro-suave);
		color: var(--cor-erro);
		font-size: var(--texto-sm);
		font-weight: 600;
	}

	.erro :global(svg) {
		flex: none;
	}

	.acoes {
		display: flex;
		justify-content: flex-end;
		flex-wrap: wrap;
		gap: var(--esp-2);
		padding-top: var(--esp-1);
	}

	@media (prefers-reduced-motion: reduce) {
		.confirmacao,
		.confirmacao:not([open]) {
			transform: none;
		}
		@starting-style {
			.confirmacao[open] {
				transform: none;
			}
		}
	}
</style>
