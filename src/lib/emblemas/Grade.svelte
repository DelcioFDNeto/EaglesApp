<!-- Os emblemas lado a lado, com o nome. Cada um é um botão: a tela decide o que ele abre. -->
<script lang="ts" generics="T extends Dados">
	import type { Emblema as Dados } from '$shared/emblemas';
	import Emblema from './Emblema.svelte';

	let {
		emblemas,
		rotulo,
		apagados = false,
		aoEscolher
	}: {
		emblemas: T[];
		/** O que a lista é, para o leitor de tela. */
		rotulo: string;
		/** Ainda não são da pessoa. */
		apagados?: boolean;
		aoEscolher: (emblema: T) => void;
	} = $props();
</script>

<ul aria-label={rotulo}>
	{#each emblemas as emblema (emblema.id)}
		<li>
			<button type="button" class="tato" onclick={() => aoEscolher(emblema)}>
				<Emblema {emblema} tamanho={64} apagado={apagados} />
				<span>{emblema.nome}</span>
			</button>
		</li>
	{/each}
</ul>

<style>
	ul {
		list-style: none;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(80px, 1fr));
		gap: var(--esp-2);
	}

	button {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--esp-2);
		width: 100%;
		height: 100%;
		padding: var(--esp-2) 2px;
		border: 0;
		border-radius: var(--raio);
		background: none;
		color: var(--cor-texto-2);
		font: inherit;
		font-size: var(--texto-xs);
		font-weight: 600;
		line-height: 1.25;
		text-align: center;
		text-wrap: balance;
		hyphens: auto;
		overflow-wrap: anywhere;
		cursor: pointer;
	}

	@media (hover: hover) and (pointer: fine) {
		button:hover {
			background: var(--cor-superficie-2);
		}
	}
</style>
