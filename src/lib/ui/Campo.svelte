<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import Icone from './Icone.svelte';

	let {
		id,
		rotulo,
		tipo = 'text',
		valor = $bindable(''),
		erro = undefined,
		ajuda = undefined,
		obrigatorio = false,
		autocomplete = undefined,
		inputmode = undefined,
		limpavel = false,
		...resto
	}: {
		id: string;
		rotulo: string;
		tipo?:
			| 'text'
			| 'email'
			| 'password'
			| 'tel'
			| 'date'
			| 'time'
			| 'datetime-local'
			| 'month'
			| 'search';
		valor?: string;
		erro?: string;
		ajuda?: string;
		obrigatorio?: boolean;
		autocomplete?: HTMLInputAttributes['autocomplete'];
		inputmode?: 'text' | 'email' | 'tel' | 'numeric' | 'decimal' | 'search';
		limpavel?: boolean;
		[key: string]: unknown;
	} = $props();

	let mostrarSenha = $state(false);
	let inputEl: HTMLInputElement | undefined = $state();

	const tipoReal = $derived(tipo === 'password' && mostrarSenha ? 'text' : tipo);
	const temAcaoDireita = $derived(
		tipo === 'password' || ((limpavel || tipo === 'search') && valor.length > 0)
	);
	const ehBusca = $derived(tipo === 'search');

	const idAjuda = $derived(`${id}-ajuda`);
	const idErro = $derived(`${id}-erro`);

	const descritoPor = $derived(
		[erro ? idErro : null, ajuda ? idAjuda : null].filter(Boolean).join(' ') || undefined
	);

	function limpar() {
		valor = '';
		inputEl?.focus();
	}
</script>

<div class="campo">
	<label for={id}>
		{rotulo}
		{#if obrigatorio}<span class="obrigatorio" aria-hidden="true">*</span>{/if}
	</label>

	<div class="caixa-input" class:com-busca={ehBusca} class:com-acao={temAcaoDireita}>
		{#if ehBusca}
			<span class="prefixo" aria-hidden="true">
				<Icone nome="busca" tamanho={16} />
			</span>
		{/if}

		<input
			bind:this={inputEl}
			{id}
			name={id}
			type={tipoReal}
			bind:value={valor}
			class:invalido={!!erro}
			aria-invalid={erro ? 'true' : undefined}
			aria-describedby={descritoPor}
			aria-required={obrigatorio || undefined}
			{autocomplete}
			{inputmode}
			{...resto}
		/>

		{#if tipo === 'password'}
			<button
				type="button"
				class="acao-campo"
				aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
				aria-pressed={mostrarSenha}
				onclick={() => (mostrarSenha = !mostrarSenha)}
			>
				<Icone nome={mostrarSenha ? 'olho_fechado' : 'olho'} tamanho={18} />
			</button>
		{:else if (limpavel || tipo === 'search') && valor.length > 0}
			<button type="button" class="acao-campo" aria-label="Limpar campo" onclick={limpar}>
				<Icone nome="fechar" tamanho={15} />
			</button>
		{/if}
	</div>

	{#if ajuda}
		<p id={idAjuda} class="ajuda">{ajuda}</p>
	{/if}

	{#if erro}
		<!-- Ícone + texto: o erro nunca é comunicado só pela cor (RNF-12). -->
		<p id={idErro} class="erro surgir" role="alert">
			<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
				<circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.5" />
				<path
					d="M8 4.5v4.2M8 11.2v.6"
					stroke="currentColor"
					stroke-width="1.6"
					stroke-linecap="round"
				/>
			</svg>
			{erro}
		</p>
	{/if}
</div>

<style>
	.campo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.obrigatorio {
		color: var(--cor-marca);
		margin-left: 2px;
	}

	.caixa-input {
		position: relative;
		display: flex;
		align-items: center;
	}

	.prefixo {
		position: absolute;
		left: var(--esp-3);
		display: inline-flex;
		color: var(--cor-texto-3);
		pointer-events: none;
	}

	input {
		width: 100%;
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);

		background: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);

		/* 16px evita o zoom automático do Safari no iPhone ao focar o campo. */
		font-size: 16px;

		transition:
			border-color var(--transicao),
			background-color var(--transicao);
	}

	.com-busca input {
		padding-left: 2.4rem;
	}

	.com-acao input {
		padding-right: 2.9rem;
	}

	/* Esconde o "×" nativo de inputs search para manter um único botão consistente. */
	input[type='search']::-webkit-search-cancel-button {
		-webkit-appearance: none;
		appearance: none;
	}

	@media (hover: hover) and (pointer: fine) {
		input:hover:not(:disabled) {
			border-color: var(--cor-texto-2);
		}
	}

	input:focus-visible {
		border-color: var(--cor-foco);
		outline: 2px solid color-mix(in srgb, var(--cor-foco) 30%, transparent);
		outline-offset: 0;
	}

	input[readonly] {
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
	}

	input:disabled {
		background: var(--cor-superficie-2);
		opacity: 0.7;
		cursor: not-allowed;
	}

	input.invalido {
		border-color: var(--cor-erro);
	}

	.acao-campo {
		position: absolute;
		right: 4px;
		display: inline-grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border: 0;
		border-radius: var(--raio-sm);
		background: transparent;
		color: var(--cor-texto-3);
		cursor: pointer;
		transition:
			color var(--transicao),
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.acao-campo:active {
		transform: scale(0.92);
	}

	@media (hover: hover) and (pointer: fine) {
		.acao-campo:hover {
			background: var(--cor-superficie-2);
			color: var(--cor-texto);
		}
	}

	.ajuda {
		font-size: var(--texto-sm);
		color: var(--cor-texto-3);
	}

	.erro {
		display: flex;
		align-items: center;
		gap: var(--esp-1);
		font-size: var(--texto-sm);
		font-weight: 500;
		color: var(--cor-erro);
	}

	.erro svg {
		flex: none;
	}
</style>
