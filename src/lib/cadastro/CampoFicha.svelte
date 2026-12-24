<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { contarDigitos, cursorDepoisDe } from './digitacao';
	import { sairNota } from './transicoes';

	/**
	 * Campo de digitar da ficha.
	 *
	 * Embaixo dele há sempre uma linha, e ela diz uma coisa por vez: o erro, ou a
	 * resposta (o bairro do CEP, a idade), ou a ajuda. O lugar já está reservado:
	 * nada empurra o que vem depois. Opcional é dito por extenso; o resto é
	 * obrigatório.
	 *
	 * `mascara` dá forma ao que se digita e devolve o cursor ao mesmo número.
	 * `aoSair` só é chamada quando a pessoa deixa o campo com algo escrito: quem
	 * passa por um campo vazio, ou troca de aplicativo, não leva bronca.
	 *
	 * `enterkeyhint` diz o que a tecla Enter faz, e ela faz: "next" vai ao próximo
	 * campo, "done" fecha o teclado (ainda há escolhas embaixo) e "go" continua.
	 */
	let {
		id,
		rotulo,
		valor = $bindable(''),
		erro = undefined,
		resposta = undefined,
		ajuda = undefined,
		certo = false,
		opcional = false,
		unidade = undefined,
		tipo = 'text',
		mascara = undefined,
		aoSair = undefined,
		...resto
	}: {
		id: string;
		rotulo: string;
		valor?: string;
		erro?: string;
		resposta?: { texto: string; tom: 'certo' | 'neutro' };
		ajuda?: string;
		/** O que foi digitado já vale: mostra o visto. */
		certo?: boolean;
		opcional?: boolean;
		unidade?: string;
		tipo?: 'text' | 'tel' | 'email';
		mascara?: (bruto: string, apagando: boolean) => string;
		aoSair?: () => void;
	} & Omit<HTMLInputAttributes, 'type' | 'value' | 'id'> = $props();

	let focado = $state(false);

	const nota = $derived(
		erro
			? { texto: erro, tom: 'erro' }
			: (resposta ?? (ajuda ? { texto: ajuda, tom: 'ajuda' } : null))
	);
	// Com máscara, dá para saber na hora que terminou. Sem ela ("Fulano d…"), só ao sair.
	const comVisto = $derived(certo && !erro && (mascara !== undefined || !focado));

	function digitar(e: Event & { currentTarget: HTMLInputElement }) {
		const el = e.currentTarget;
		if (!mascara) {
			valor = el.value;
			return;
		}
		const bruto = el.value;
		const cursor = el.selectionStart ?? bruto.length;
		const noFim = cursor >= bruto.length;
		const digitos = contarDigitos(bruto, cursor);
		const novo = mascara(bruto, 'inputType' in e && String(e.inputType).startsWith('delete'));
		el.value = novo;
		valor = novo;
		const posicao = noFim ? novo.length : cursorDepoisDe(novo, digitos);
		el.setSelectionRange(posicao, posicao);
	}

	function teclar(e: KeyboardEvent & { currentTarget: HTMLInputElement }) {
		const el = e.currentTarget;
		if (e.key !== 'Enter' || e.isComposing || el.enterKeyHint === 'go') return;
		e.preventDefault();
		if (el.enterKeyHint === 'done') return el.blur();
		const campos = Array.from(el.closest('section')?.querySelectorAll('input[data-campo]') ?? []);
		(campos[campos.indexOf(el) + 1] as HTMLInputElement | undefined)?.focus();
	}

	function sair(e: Event & { currentTarget: HTMLInputElement }) {
		focado = false;
		// Ao trocar de aplicativo, o campo continua sendo o ativo da página.
		if (document.activeElement === e.currentTarget) return;
		if (valor.trim()) aoSair?.();
	}
</script>

<div class="campo">
	<label for={id}>
		{rotulo}{#if opcional}{' '}<span class="opcional">opcional</span>{/if}
	</label>
	<div class="caixa" class:com-unidade={unidade}>
		<input
			{id}
			name={id}
			data-campo
			type={tipo}
			value={valor}
			class:invalido={!!erro}
			aria-invalid={erro ? 'true' : undefined}
			aria-describedby="{id}-nota"
			aria-required={opcional ? undefined : 'true'}
			oninput={digitar}
			onkeydown={teclar}
			onfocus={() => (focado = true)}
			onblur={sair}
			{...resto}
		/>
		{#if unidade}<span class="unidade" aria-hidden="true">{unidade}</span>{/if}
		<svg class="visto" class:visivel={comVisto} viewBox="0 0 20 20" aria-hidden="true">
			<circle cx="10" cy="10" r="10" />
			<path d="M6 10.5l2.6 2.6L14 7.8" />
		</svg>
	</div>
	<div id="{id}-nota" class="nota" aria-live="polite">
		{#key nota?.texto}
			{#if nota}
				<p class={nota.tom} class:surgir={nota.tom !== 'ajuda'} out:sairNota>
					{#if nota.tom === 'erro'}
						<!-- Ícone e texto: o erro nunca é dito só pela cor. -->
						<svg viewBox="0 0 16 16" aria-hidden="true">
							<circle cx="8" cy="8" r="7" /><path d="M8 4.5v4.2M8 11.2v.6" />
						</svg>
					{/if}
					{nota.texto}
				</p>
			{/if}
		{/key}
	</div>
</div>

<style>
	.campo {
		display: flex;
		flex-direction: column;
		gap: 6px;
		min-width: 0;
	}

	label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.opcional {
		margin-left: 2px;
		font-weight: 400;
		color: var(--cor-texto-3);
	}

	.caixa {
		position: relative;
		display: grid;
		align-items: center;
	}

	input {
		width: 100%;
		min-width: 0;
		min-height: 52px;
		padding: 0 44px 0 var(--esp-3);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font-family: inherit;
		/* 16 px ou mais: o Safari do iPhone não aproxima a tela sozinho. */
		font-size: 1.0625rem;
		font-variant-numeric: tabular-nums;
		transition: border-color var(--transicao);
	}

	input:focus-visible {
		border-color: var(--cor-foco);
		outline: 2px solid color-mix(in srgb, var(--cor-foco) 30%, transparent);
		outline-offset: 0;
	}

	input.invalido {
		border-color: var(--cor-erro);
	}

	.com-unidade input {
		padding-right: 72px;
	}

	.unidade {
		position: absolute;
		right: 44px;
		color: var(--cor-texto-3);
		pointer-events: none;
	}

	/* O visto ocupa sempre o mesmo lugar: aparece e se desenha, sem empurrar nada. */
	.visto {
		position: absolute;
		right: 12px;
		width: 22px;
		height: 22px;
		opacity: 0;
		transform: scale(0.9);
		transition:
			opacity var(--dur-rapida) var(--ease-saida),
			transform var(--dur-rapida) var(--ease-saida);
		pointer-events: none;
	}

	.visto circle {
		fill: var(--cor-sucesso);
	}

	.visto path {
		fill: none;
		stroke: var(--cor-superficie);
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-dasharray: 14;
		stroke-dashoffset: 14;
	}

	.visto.visivel {
		opacity: 1;
		transform: none;
	}

	.visto.visivel path {
		stroke-dashoffset: 0;
		transition: stroke-dashoffset var(--dur-indicador) var(--ease-saida) 60ms;
	}

	.nota {
		display: grid;
		min-height: 1.3rem;
		font-size: var(--texto-sm);
		line-height: 1.4;
	}

	/* O texto que sai e o que entra dividem a mesma célula. */
	.nota p {
		grid-area: 1 / 1;
		color: var(--cor-texto-3);
	}

	.nota .neutro {
		color: var(--cor-texto-2);
	}

	.nota .certo {
		font-weight: 600;
		color: var(--cor-sucesso);
	}

	.nota .erro {
		display: flex;
		gap: 6px;
		font-weight: 500;
		color: var(--cor-erro);
	}

	.nota svg {
		flex: none;
		width: 14px;
		height: 14px;
		margin-top: 3px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.5;
		stroke-linecap: round;
	}

	@media (prefers-reduced-motion: reduce) {
		.visto,
		.visto.visivel path {
			transition: opacity 140ms ease;
		}

		.visto {
			transform: none;
		}
	}
</style>
