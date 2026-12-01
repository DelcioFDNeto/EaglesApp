<script lang="ts">
	import { onMount } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import { api } from '$lib/api';
	import { toasts } from '$lib/toasts.svelte';

	/**
	 * Transforma as tarefas que o assistente achou na ata em tarefas de
	 * verdade (Onda 4). Nada é criado sem revisão: a pessoa escolhe quais,
	 * confere o texto, o responsável e o prazo.
	 */

	let {
		extraidas
	}: { extraidas: Array<{ descricao: string; responsavelSugerido: string | null }> } = $props();

	type Linha = { incluir: boolean; titulo: string; responsavelId: string; prazo: string };

	let podeCriar = $state(false);
	let criaSemGrupo = $state(false);
	let gruposPermitidos = $state<Array<{ id: string; name: string }>>([]);
	let pessoas = $state<Array<{ id: string; nome: string }>>([]);
	let grupoId = $state('');
	let linhas = $state<Linha[]>([]);
	let criando = $state(false);
	let erro = $state<string | undefined>();
	let criadas = $state<number | null>(null);

	const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

	/** "Ana" → a única pessoa cujo nome começa com Ana; se houver dúvida, ninguém. */
	function sugerirPessoa(nome: string | null): string {
		if (!nome) return '';
		const alvo = semAcento(nome.trim());
		const achados = pessoas.filter((p) => {
			const n = semAcento(p.nome);
			return n === alvo || n.startsWith(`${alvo} `) || n.split(' ').includes(alvo);
		});
		return achados.length === 1 ? achados[0]!.id : '';
	}

	onMount(async () => {
		const res = await api.get('/api/tarefas');
		if (!res.ok) return;
		const d = await res.json();
		podeCriar = d.podeCriar;
		criaSemGrupo = d.criaSemGrupo;
		if (!podeCriar) return;

		const [rp, rg] = await Promise.all([api.get('/api/pessoas'), api.get('/api/grupos')]);
		if (rp.ok)
			pessoas = ((await rp.json()).pessoas ?? []).map((p: any) => ({ id: p.id, nome: p.nome }));
		const todos: Array<{ id: string; name: string }> = rg.ok
			? ((await rg.json()).grupos ?? [])
			: [];
		gruposPermitidos =
			d.gruposGerenciaveis === null
				? todos
				: todos.filter((g) => d.gruposGerenciaveis.includes(g.id));
		grupoId = criaSemGrupo ? '' : (gruposPermitidos[0]?.id ?? '');

		linhas = extraidas.map((t) => ({
			incluir: true,
			titulo: t.descricao.slice(0, 200),
			responsavelId: sugerirPessoa(t.responsavelSugerido),
			prazo: ''
		}));
	});

	async function criar() {
		const escolhidas = linhas.filter((l) => l.incluir && l.titulo.trim().length >= 3);
		if (escolhidas.length === 0) {
			erro = 'Escolha ao menos uma tarefa com texto.';
			return;
		}
		criando = true;
		erro = undefined;
		try {
			const res = await api.post('/api/tarefas', {
				origem: 'ata',
				tarefas: escolhidas.map((l) => ({
					titulo: l.titulo.trim(),
					responsavelId: l.responsavelId || null,
					prazo: l.prazo || null,
					grupoId: grupoId || null
				}))
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				criadas = d.tarefas.length;
				toasts.sucesso(
					d.tarefas.length === 1 ? '1 tarefa criada.' : `${d.tarefas.length} tarefas criadas.`
				);
			} else erro = d.erro ?? 'Não foi possível criar as tarefas.';
		} catch {
			erro = 'Sem conexão. Nenhuma tarefa foi criada.';
		} finally {
			criando = false;
		}
	}
</script>

{#if podeCriar && linhas.length > 0}
	<div class="criar-tarefas">
		{#if criadas !== null}
			<Aviso tom="sucesso">
				{criadas === 1 ? '1 tarefa criada.' : `${criadas} tarefas criadas.`}
				<a href="/tarefas">Ver tarefas</a>
			</Aviso>
		{:else}
			<strong>Transformar em tarefas</strong>
			<p class="meta">Confira cada uma antes de criar. Quem for escolhido recebe um aviso.</p>
			{#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}
			<ul>
				{#each linhas as l, i (i)}
					<li class:fora={!l.incluir}>
						<label class="check">
							<input
								type="checkbox"
								bind:checked={l.incluir}
								aria-label={`Incluir a tarefa ${i + 1}`}
							/>
						</label>
						<div class="campos">
							<label class="visualmente-oculto" for={`ata-t-${i}`}>Tarefa {i + 1}</label>
							<input
								id={`ata-t-${i}`}
								type="text"
								maxlength="200"
								bind:value={l.titulo}
								disabled={!l.incluir}
							/>
							<div class="linha">
								<label class="visualmente-oculto" for={`ata-r-${i}`}
									>Responsável da tarefa {i + 1}</label
								>
								<select id={`ata-r-${i}`} bind:value={l.responsavelId} disabled={!l.incluir}>
									<option value="">Sem responsável</option>
									{#each pessoas as p (p.id)}
										<option value={p.id}>{p.nome}</option>
									{/each}
								</select>
								<label class="visualmente-oculto" for={`ata-p-${i}`}>Prazo da tarefa {i + 1}</label>
								<input id={`ata-p-${i}`} type="date" bind:value={l.prazo} disabled={!l.incluir} />
							</div>
						</div>
					</li>
				{/each}
			</ul>
			<div class="linha">
				<label for="ata-grupo">Subgrupo</label>
				<select id="ata-grupo" bind:value={grupoId}>
					{#if criaSemGrupo}<option value="">Equipe toda</option>{/if}
					{#each gruposPermitidos as g (g.id)}
						<option value={g.id}>{g.name}</option>
					{/each}
				</select>
			</div>
			<Botao carregando={criando} onclick={criar}>
				Criar {linhas.filter((l) => l.incluir).length} tarefa(s)
			</Botao>
		{/if}
	</div>
{/if}

<style>
	.criar-tarefas {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}
	.meta {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	ul {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
	li {
		display: flex;
		gap: var(--esp-2);
		align-items: flex-start;
	}
	li.fora {
		opacity: 0.6;
	}
	.check {
		min-height: var(--toque-min);
		display: flex;
		align-items: center;
	}
	.check input {
		width: 20px;
		height: 20px;
	}
	.campos {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
		min-width: 0;
	}
	.linha {
		display: flex;
		gap: var(--esp-2);
		flex-wrap: wrap;
		align-items: center;
	}
	.linha label {
		font-size: var(--texto-sm);
		font-weight: 600;
	}
	input[type='text'],
	input[type='date'] {
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		font-size: 16px;
		font-family: inherit;
	}
	input[type='text'] {
		width: 100%;
	}
	select {
		flex: 1;
		min-width: 160px;
		width: auto;
	}
</style>
