<script lang="ts">
	import Icone from '$ui/Icone.svelte';
	import { requisitosDaSenha } from '$shared/senha';

	/**
	 * Guia embaixo do campo de senha: mostra, enquanto a pessoa digita, o que
	 * a senha já cumpre. A conta é a mesma do servidor (`requisitosDaSenha`).
	 * Com `confirmacao`, mostra também se as duas senhas estão iguais.
	 */
	let { senha, confirmacao }: { senha: string; confirmacao?: string } = $props();

	type Item = { chave: string; texto: string; falta: string; ok: boolean };

	const itens = $derived.by((): Item[] => {
		const lista: Item[] = requisitosDaSenha(senha).map((r) => ({
			chave: r.chave,
			texto: r.texto,
			falta: r.texto.toLowerCase(),
			ok: r.ok
		}));
		if (confirmacao !== undefined) {
			lista.push({
				chave: 'iguais',
				texto: 'As duas senhas são iguais',
				falta: 'as duas senhas iguais',
				ok: confirmacao.length > 0 && confirmacao === senha
			});
		}
		return lista;
	});

	// Leitor de tela: um resumo só, atualizado a cada tecla.
	const resumo = $derived.by(() => {
		const faltam = itens.filter((i) => !i.ok).map((i) => i.falta);
		return faltam.length === 0
			? 'A senha cumpre todos os requisitos.'
			: `Falta: ${faltam.join(', ')}.`;
	});
</script>

<div class="guia">
	<ul aria-label="O que a senha precisa ter">
		{#each itens as item (item.chave)}
			<li data-ok={item.ok ? 'true' : 'false'}>
				<span class="marca" aria-hidden="true">
					{#if item.ok}<Icone nome="check" tamanho={11} />{/if}
				</span>
				<span class="visualmente-oculto">{item.ok ? 'Cumprido: ' : 'Falta: '}</span>
				{item.texto}
			</li>
		{/each}
	</ul>
	<p class="visualmente-oculto" role="status">{resumo}</p>
</div>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
		gap: var(--esp-1) var(--esp-3);
	}

	li {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	li[data-ok='true'] {
		color: var(--cor-texto);
	}

	.marca {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: 16px;
		height: 16px;
		border-radius: var(--raio-cheio);
		border: 1.5px solid var(--cor-linha-forte);
		transition:
			background-color 160ms ease,
			border-color 160ms ease;
	}

	li[data-ok='true'] .marca {
		background: var(--cor-sucesso-suave);
		border-color: var(--cor-sucesso);
		color: var(--cor-sucesso);
		animation: marcar 220ms ease-out;
	}

	@keyframes marcar {
		from {
			transform: scale(0.6);
		}
		to {
			transform: scale(1);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.marca {
			transition: none;
		}
		li[data-ok='true'] .marca {
			animation: none;
		}
	}
</style>
