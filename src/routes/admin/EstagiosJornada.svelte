<script lang="ts">
	import { onMount } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import { api } from '$lib/api';
	import { carregamento } from '$lib/carregamento.svelte';
	import { pedir } from '$lib/pedir';
	import { toasts } from '$lib/toasts.svelte';

	/**
	 * Estágios da jornada (ESCOPO §10, Onda 3). Os três de sistema mudam só
	 * nome, cor e ordem; os criados pela liderança também o acesso que dão e
	 * podem ser arquivados quando ninguém estiver neles.
	 */

	type Estagio = {
		id: string;
		key: string;
		label: string;
		description: string | null;
		position: number;
		color: string;
		baseRole: 'visitante' | 'membro';
		leaderOnly: boolean;
		isSystem: boolean;
		arquivado: boolean;
	};

	let estagios = $state<Estagio[]>([]);
	let mensagem = $state<string | undefined>();

	let editandoId = $state<string | null>(null);
	let edLabel = $state('');
	let edDescricao = $state('');
	let edCor = $state('#6B7280');
	let edPosicao = $state('0');
	let edBaseRole = $state<'visitante' | 'membro'>('visitante');
	let edLeaderOnly = $state(false);
	let salvando = $state(false);

	let novoLabel = $state('');
	let novoDescricao = $state('');
	let novoCor = $state('#1D4ED8');
	let novoBaseRole = $state<'visitante' | 'membro'>('visitante');
	let novoLeaderOnly = $state(false);
	let criando = $state(false);

	const tela = carregamento({
		buscar: () => pedir<any>(api.get('/api/jornada/estagios')),
		mostrar: (d) => {
			estagios = d.estagios ?? [];
		}
	});
	onMount(tela.carregar);

	function abrir(e: Estagio) {
		if (editandoId === e.id) {
			editandoId = null;
			return;
		}
		editandoId = e.id;
		edLabel = e.label;
		edDescricao = e.description ?? '';
		edCor = e.color;
		edPosicao = String(e.position);
		edBaseRole = e.baseRole;
		edLeaderOnly = e.leaderOnly;
	}

	async function enviar(id: string, corpo: Record<string, unknown>, ok: string) {
		salvando = true;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.patch(`/api/jornada/estagios/${id}`, corpo);
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = ok;
				toasts.sucesso(ok);
				editandoId = null;
				// Já aparece: a releitura pode demorar.
				if (d.estagio) estagios = estagios.map((e) => (e.id === id ? d.estagio : e));
				void tela.carregar();
			} else {
				tela.erro = d.erro ?? 'Não foi possível salvar o estágio.';
			}
		} catch {
			tela.erro = 'Não foi possível salvar o estágio.';
		} finally {
			salvando = false;
		}
	}

	function salvar(e: Estagio) {
		const posicao = Number.parseInt(edPosicao, 10);
		const corpo: Record<string, unknown> = {
			label: edLabel.trim(),
			description: edDescricao.trim() || null,
			color: edCor,
			position: Number.isFinite(posicao) ? posicao : e.position
		};
		if (!e.isSystem) {
			if (edBaseRole !== e.baseRole) corpo.baseRole = edBaseRole;
			corpo.leaderOnly = edLeaderOnly;
		}
		void enviar(e.id, corpo, `Estágio "${edLabel.trim()}" atualizado.`);
	}

	async function criar() {
		if (novoLabel.trim().length < 2) {
			tela.erro = 'Dê um nome ao estágio.';
			return;
		}
		criando = true;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post('/api/jornada/estagios', {
				label: novoLabel.trim(),
				description: novoDescricao.trim() || null,
				color: novoCor,
				baseRole: novoBaseRole,
				leaderOnly: novoLeaderOnly
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				const okMsg = `Estágio "${d.estagio.label}" criado.`;
				mensagem = okMsg;
				toasts.sucesso(okMsg);
				novoLabel = '';
				novoDescricao = '';
				novoBaseRole = 'visitante';
				novoLeaderOnly = false;
				await tela.carregar();
			} else {
				tela.erro = d.erro ?? 'Não foi possível criar o estágio.';
			}
		} catch {
			tela.erro = 'Não foi possível criar o estágio.';
		} finally {
			criando = false;
		}
	}
</script>

<section class="painel" aria-label="Estágios da jornada">
	<p class="nota">
		O caminho de cada pessoa nos Eagles. Mudanças de estágio ficam no histórico da pessoa. Estágios
		que dão acesso de membro, ou marcados como "só líderes", só os líderes aplicam.
	</p>

	{#if tela.erro && tela.carregou}<Aviso tom="erro">{tela.erro}</Aviso>{/if}
	{#if mensagem}<Aviso tom="sucesso">{mensagem}</Aviso>{/if}

	{#if tela.carregando}
		<Esqueleto variante="lista" linhas={3} rotulo="Carregando estágios" />
	{:else if !tela.carregou}
		<FalhaAoCarregar icone="admin" oQue="os estágios" motivo={tela.erro} aoTentar={tela.carregar} />
	{:else}
		<ol class="lista">
			{#each estagios as e (e.id)}
				<li class="item" class:arquivado={e.arquivado}>
					<div class="item-topo">
						<div class="item-info">
							<div class="badges">
								<span class="pino" style:background={e.color} aria-hidden="true"></span>
								<strong>{e.label}</strong>
								{#if e.isSystem}<span class="chip chip-sistema">Sistema</span>{/if}
								{#if e.arquivado}<span class="chip chip-neutro">Arquivado</span>{/if}
							</div>
							{#if e.description}<p class="desc">{e.description}</p>{/if}
							<span class="meta">
								Acesso de {e.baseRole === 'membro' ? 'membro' : 'visitante'}
								{#if e.leaderOnly}· só líderes aplicam{/if} · ordem {e.position}
							</span>
						</div>
						<div class="acoes-linha">
							<Botao variante="texto" onclick={() => abrir(e)}>
								{editandoId === e.id ? 'Fechar' : 'Editar'}
							</Botao>
							{#if !e.isSystem}
								<Botao
									variante="texto"
									desabilitado={salvando}
									onclick={() =>
										enviar(
											e.id,
											{ arquivado: !e.arquivado },
											e.arquivado ? 'Estágio reativado.' : 'Estágio arquivado.'
										)}
								>
									{e.arquivado ? 'Reativar' : 'Arquivar'}
								</Botao>
							{/if}
						</div>
					</div>

					{#if editandoId === e.id}
						<div class="form-bloco">
							<div class="grade-2">
								<Campo id="ed-label-{e.id}" rotulo="Nome" bind:valor={edLabel} obrigatorio />
								<Campo
									id="ed-pos-{e.id}"
									rotulo="Ordem"
									inputmode="numeric"
									bind:valor={edPosicao}
								/>
							</div>
							<Campo id="ed-desc-{e.id}" rotulo="Descrição" bind:valor={edDescricao} />
							<div class="campo-select">
								<label for="ed-cor-{e.id}">Cor</label>
								<input id="ed-cor-{e.id}" type="color" bind:value={edCor} />
							</div>
							{#if !e.isSystem}
								<div class="campo-select">
									<label for="ed-papel-{e.id}">Acesso que o estágio dá</label>
									<select id="ed-papel-{e.id}" bind:value={edBaseRole}>
										<option value="visitante">Visitante</option>
										<option value="membro">Membro</option>
									</select>
								</div>
								<label class="check">
									<input
										type="checkbox"
										bind:checked={edLeaderOnly}
										disabled={edBaseRole === 'membro'}
									/>
									Só líderes colocam ou tiram pessoas deste estágio
								</label>
							{:else}
								<p class="nota">
									Estágio de sistema: a chave e o acesso que ele dá não mudam (o app depende deles).
								</p>
							{/if}
							<div class="acoes-linha">
								<Botao carregando={salvando} onclick={() => salvar(e)}>Salvar</Botao>
							</div>
						</div>
					{/if}
				</li>
			{/each}
		</ol>

		<section class="subsecao">
			<h3>Novo estágio</h3>
			<p class="nota">Ex.: "Participou do Outside", entre recorrente e membro.</p>
			<Campo id="novo-estagio-nome" rotulo="Nome" bind:valor={novoLabel} obrigatorio />
			<Campo id="novo-estagio-desc" rotulo="Descrição" bind:valor={novoDescricao} />
			<div class="grade-2">
				<div class="campo-select">
					<label for="novo-estagio-cor">Cor</label>
					<input id="novo-estagio-cor" type="color" bind:value={novoCor} />
				</div>
				<div class="campo-select">
					<label for="novo-estagio-papel">Acesso que o estágio dá</label>
					<select id="novo-estagio-papel" bind:value={novoBaseRole}>
						<option value="visitante">Visitante</option>
						<option value="membro">Membro</option>
					</select>
				</div>
			</div>
			<label class="check">
				<input type="checkbox" bind:checked={novoLeaderOnly} disabled={novoBaseRole === 'membro'} />
				Só líderes colocam ou tiram pessoas deste estágio
			</label>
			<div>
				<Botao carregando={criando} onclick={criar}>Criar estágio</Botao>
			</div>
		</section>
	{/if}
</section>

<style>
	.painel,
	.form-bloco,
	.subsecao {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}
	.subsecao {
		padding-top: var(--esp-4);
		border-top: 1px solid var(--cor-linha);
	}
	.subsecao h3 {
		font-size: var(--texto-base);
	}
	.nota,
	.desc,
	.meta {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	.meta {
		font-size: var(--texto-xs);
	}
	.lista {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
	.item {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
	}
	.item.arquivado {
		opacity: 0.7;
	}
	.item-topo {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--esp-3);
		flex-wrap: wrap;
	}
	.item-info {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 180px;
	}
	.badges {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}
	.pino {
		width: 12px;
		height: 12px;
		border-radius: 50%;
		border: 1px solid var(--cor-linha-forte);
	}
	.chip {
		font-size: var(--texto-xs);
		font-weight: 700;
		padding: 2px 8px;
		border-radius: 999px;
		background: var(--cor-fundo);
		border: 1px solid var(--cor-linha);
		color: var(--cor-texto-2);
	}
	.chip-sistema {
		color: var(--cor-marca);
		border-color: var(--cor-marca);
	}
	.acoes-linha {
		display: flex;
		gap: var(--esp-2);
		flex-wrap: wrap;
	}
	.grade-2 {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
		gap: var(--esp-3);
	}
	.campo-select {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
	.campo-select label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}
	input[type='color'] {
		width: 64px;
		min-height: var(--toque-min);
		padding: 2px;
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		background: var(--cor-superficie);
	}
	.check {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		font-size: var(--texto-sm);
	}
	.check input {
		width: 20px;
		height: 20px;
	}
</style>
