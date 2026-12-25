<script lang="ts">
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import FotoCheia from '$ui/FotoCheia.svelte';
	import Gaveta from '$ui/Gaveta.svelte';
	import { filtrarElenco, NAIPES, naipesDe } from '$shared/draft';
	import NaipeIcone from './NaipeIcone.svelte';
	import type { EstadoDoDraft } from './estado.svelte';

	/** Quem entra no Draft: a lista toda, com atalhos para marcar um grupo de uma vez. */
	let {
		aberta = $bindable(false),
		estado,
		quem,
		aoMudar
	}: {
		aberta: boolean;
		estado: EstadoDoDraft;
		quem: Set<string>;
		aoMudar: (quem: Set<string>) => void;
	} = $props();

	let busca = $state('');

	const visiveis = $derived(
		filtrarElenco(estado.pessoas, { busca, grupo: 'todos', soMembros: false, naipe: 'todos' })
	);
	const ids = (filtro: (p: (typeof estado.pessoas)[number]) => boolean) =>
		estado.pessoas.filter(filtro).map((p) => p.id);

	function alternar(id: string) {
		const novo = new Set(quem);
		if (!novo.delete(id)) novo.add(id);
		aoMudar(novo);
	}
</script>

<Gaveta bind:aberta titulo="Quem joga">
	<div class="escolher">
		<p class="total" role="status">
			<strong>{quem.size}</strong> de {estado.pessoas.length}
			{quem.size === 1 ? 'marcada' : 'marcadas'}
		</p>
		<div class="atalhos">
			<Botao
				variante="secundario"
				tamanho="compacto"
				onclick={() => aoMudar(new Set(ids((p) => p.ehMembro)))}
			>
				Membros
			</Botao>
			<Botao
				variante="secundario"
				tamanho="compacto"
				onclick={() => aoMudar(new Set(ids((p) => p.atributos.completo)))}
			>
				Só avaliados
			</Botao>
			{#each estado.subgrupos as g (g.id)}
				<Botao
					variante="secundario"
					tamanho="compacto"
					onclick={() => aoMudar(new Set([...quem, ...ids((p) => p.grupo?.id === g.id)]))}
				>
					+ {g.nome}
				</Botao>
			{/each}
			<Botao variante="texto" tamanho="compacto" onclick={() => aoMudar(new Set())}>Limpar</Botao>
		</div>
		<Campo
			id="busca-quem-joga"
			tipo="search"
			rotulo="Buscar pessoa"
			placeholder="Digite o nome"
			limpavel
			autocomplete="off"
			bind:valor={busca}
		/>
		<ul>
			{#each visiveis as p (p.id)}
				{@const naipe = naipesDe(p.atributos)[0]}
				<li>
					<label>
						<span class="rosto"><FotoCheia src={p.fotoUrl} nome={p.nome} /></span>
						<span class="nome">
							{p.nome}
							{#if !p.ehMembro}<small>{p.estagioRotulo ?? p.estagio}</small>{/if}
						</span>
						{#if naipe}
							<NaipeIcone {naipe} tamanho="16px" />
							<span class="visualmente-oculto">{NAIPES[naipe].rotulo}</span>
						{:else}
							<small>sem notas</small>
						{/if}
						<input type="checkbox" checked={quem.has(p.id)} onchange={() => alternar(p.id)} />
					</label>
				</li>
			{:else}
				<li class="ninguem">Ninguém com esse nome.</li>
			{/each}
		</ul>
	</div>
</Gaveta>

<style>
	.escolher {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.total {
		margin: 0;
		color: var(--cor-texto-2);
	}

	.total strong {
		color: var(--cor-texto);
		font-size: var(--texto-xl);
	}

	.atalhos {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		border-bottom: 1px solid var(--cor-linha-sutil);
		content-visibility: auto;
		contain-intrinsic-size: auto 53px;
	}

	label {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-height: 52px;
		cursor: pointer;
	}

	.rosto {
		position: relative;
		flex: none;
		width: 36px;
		height: 36px;
		border-radius: 50%;
		background: var(--cor-superficie-3);
		color: var(--cor-texto-2);
	}

	.nome {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	small {
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
	}

	.nome small {
		display: block;
	}

	input {
		flex: none;
		width: 22px;
		height: 22px;
		accent-color: var(--cor-marca);
	}

	.ninguem {
		padding-block: var(--esp-4);
		color: var(--cor-texto-2);
	}
</style>
