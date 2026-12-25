<!-- Entrega um emblema a várias pessoas de uma vez. Quem já tem não aparece. -->
<script lang="ts">
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Gaveta from '$ui/Gaveta.svelte';
	import { api } from '$lib/api';
	import { pedir } from '$lib/pedir';
	import { toasts } from '$lib/toasts.svelte';
	import type { EmblemaDaEquipe } from '$shared/emblemas';
	import { paraReceber, quantasPessoas } from './gestao';

	let {
		aberta = $bindable(false),
		emblema,
		jaTem,
		aoEntregar
	}: {
		aberta: boolean;
		emblema: EmblemaDaEquipe;
		jaTem: string[];
		aoEntregar: () => void;
	} = $props();

	type Pessoa = { id: string; nome: string; grupo: string | null };

	let pessoas = $state.raw<Pessoa[] | null>(null);
	let busca = $state('');
	let escolhidas = $state<string[]>([]);
	let motivo = $state('');
	let entregando = $state(false);
	let erro = $state('');

	const semEle = $derived(paraReceber(pessoas ?? [], { jaTem }));
	const aVista = $derived(paraReceber(semEle, { busca, escolhidas }));

	$effect(() => {
		if (!aberta) return;
		escolhidas = [];
		busca = '';
		motivo = '';
		erro = '';
		void carregar();
	});

	async function carregar() {
		try {
			const lista = await pedir<{ pessoas: Pessoa[] }>(
				api.get('/api/pessoas'),
				'Não foi possível carregar as pessoas.'
			);
			pessoas = lista.pessoas;
		} catch (e) {
			erro = (e as Error).message;
		}
	}

	const alternar = (id: string) =>
		(escolhidas = escolhidas.includes(id)
			? escolhidas.filter((x) => x !== id)
			: [...escolhidas, id]);

	async function entregar(e: SubmitEvent) {
		e.preventDefault();
		if (entregando) return;
		entregando = true;
		erro = '';
		try {
			const { entregues } = await pedir<{ entregues: number }>(
				api.post(`/api/emblemas/${emblema.id}/pessoas`, { pessoas: escolhidas, motivo }),
				'Não foi possível entregar o emblema.'
			);
			aberta = false;
			toasts.sucesso(`${emblema.nome} entregue a ${quantasPessoas(entregues)}.`);
			aoEntregar();
		} catch (e) {
			erro = (e as Error).message;
		} finally {
			entregando = false;
		}
	}
</script>

<Gaveta bind:aberta titulo="Entregar {emblema.nome}">
	<form onsubmit={entregar}>
		{#if pessoas && semEle.length === 0}
			<p>Todos já têm este emblema.</p>
		{:else if pessoas}
			<Campo
				id="busca-de-pessoas"
				tipo="search"
				rotulo="Para quem"
				placeholder="Digite parte do nome"
				bind:valor={busca}
				autocomplete="off"
			/>
			<ul>
				{#each aVista as p (p.id)}
					<li>
						<label>
							<!-- Sem bind:group: ele esquece quem saiu da lista na busca. -->
							<input
								type="checkbox"
								checked={escolhidas.includes(p.id)}
								onchange={() => alternar(p.id)}
							/>
							<span>{p.nome}</span>
							{#if p.grupo}<span class="grupo">{p.grupo}</span>{/if}
						</label>
					</li>
				{:else}
					<li class="ninguem">Ninguém com esse nome.</li>
				{/each}
			</ul>
			<Campo
				id="motivo"
				rotulo="Por quê? (opcional)"
				ajuda="Quem recebe lê isto junto com o emblema."
				bind:valor={motivo}
				maxlength="140"
				autocomplete="off"
			/>
		{/if}
		{#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}
		{#if semEle.length > 0}
			<Botao
				tipo="submit"
				largura="cheia"
				carregando={entregando}
				desabilitado={escolhidas.length === 0}
			>
				{escolhidas.length > 0 ? `Entregar a ${quantasPessoas(escolhidas.length)}` : 'Entregar'}
			</Botao>
		{/if}
	</form>
</Gaveta>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	ul {
		list-style: none;
		max-height: min(240px, 34dvh);
		padding: 0 var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		overflow-y: auto;
		overscroll-behavior: contain;
	}

	li + li {
		border-top: 1px solid var(--cor-linha-sutil);
	}

	label {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-height: var(--toque-min);
		cursor: pointer;
	}

	input[type='checkbox'] {
		flex: none;
		width: 20px;
		height: 20px;
		accent-color: var(--cor-marca);
	}

	.grupo {
		margin-left: auto;
		flex: none;
		max-width: 45%;
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
	}

	.ninguem {
		padding: var(--esp-3) 0;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
</style>
