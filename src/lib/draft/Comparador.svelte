<script lang="ts">
	import Gaveta from '$ui/Gaveta.svelte';
	import RadarAtributos from '$ui/RadarAtributos.svelte';
	import {
		ATRIBUTOS,
		formatarAltura,
		formatarMedia,
		formatarNota,
		formatarPeso,
		ROTULO_LATERALIDADE
	} from '$shared/atributos';
	import CartaDraft from './CartaDraft.svelte';
	import type { PessoaDraft } from './tipos';

	/** Duas ou três cartas lado a lado. Mostra os dados, sem dizer quem é melhor. */
	let { pessoas, aoFechar }: { pessoas: PessoaDraft[]; aoFechar: () => void } = $props();

	let aberta = $state(true);
	$effect(() => {
		if (!aberta) aoFechar();
	});

	/** Dois "Ana" na mesma tabela pedem o sobrenome. */
	const nomes = $derived.by(() => {
		const primeiros = pessoas.map((p) => p.apelido?.trim() || p.nome.split(' ')[0]!);
		return pessoas.map((p, i) =>
			primeiros.filter((n) => n === primeiros[i]).length > 1 ? p.nome : primeiros[i]!
		);
	});
	const linhas = $derived([
		...ATRIBUTOS.map((a) => ({
			rotulo: a.rotulo,
			valores: pessoas.map((p) => formatarNota(p.atributos[a.chave]))
		})),
		{ rotulo: 'Média', valores: pessoas.map((p) => formatarMedia(p.atributos.media)) },
		{ rotulo: 'Altura', valores: pessoas.map((p) => formatarAltura(p.atributos.alturaCm)) },
		{ rotulo: 'Peso', valores: pessoas.map((p) => formatarPeso(p.atributos.pesoKg)) },
		{
			rotulo: 'Dominante',
			valores: pessoas.map(
				(p) => p.atributos.lateralidade && ROTULO_LATERALIDADE[p.atributos.lateralidade]
			)
		},
		{ rotulo: 'Camiseta', valores: pessoas.map((p) => p.atributos.tamanhoCamiseta) }
	]);
</script>

<Gaveta bind:aberta titulo="Lado a lado">
	<div class="comparar">
		<div class="cartas tema-escuro">
			{#each pessoas as pessoa (pessoa.id)}<CartaDraft {pessoa} />{/each}
		</div>
		<RadarAtributos
			tamanho={300}
			titulo="Comparação de atributos"
			series={pessoas.map((p, i) => ({ rotulo: nomes[i]!, notas: p.atributos }))}
		/>
		<table>
			<thead>
				<tr>
					<td></td>
					{#each nomes as nome, i (i)}<th scope="col">{nome}</th>{/each}
				</tr>
			</thead>
			<tbody>
				{#each linhas as linha (linha.rotulo)}
					<tr>
						<th scope="row">{linha.rotulo}</th>
						{#each linha.valores as valor, i (i)}<td>{valor ?? '—'}</td>{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</Gaveta>

<style>
	.comparar {
		display: flex;
		flex-direction: column;
		gap: var(--esp-5);
	}

	.cartas {
		display: flex;
		justify-content: center;
		gap: var(--esp-2);
	}

	.cartas :global(.carta) {
		max-width: 128px;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--texto-sm);
		font-variant-numeric: tabular-nums;
	}

	th,
	td {
		padding: 9px 4px;
		border-bottom: 1px solid var(--cor-linha-sutil);
		text-align: center;
		overflow-wrap: anywhere;
	}

	tbody th {
		color: var(--cor-texto-2);
		font-weight: 500;
		text-align: left;
	}
</style>
