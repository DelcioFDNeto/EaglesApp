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
	 * Cadastro configurável (ESCOPO §11/§21, Onda 3): campos padrão
	 * obrigatórios e campos personalizados. Tudo atrás da funcionalidade
	 * "Campos personalizados do cadastro" (nasce desligada).
	 */

	type CampoDef = {
		id: string;
		key: string;
		rotulo: string;
		ajuda: string | null;
		tipo: 'texto' | 'numero' | 'selecao' | 'booleano' | 'data';
		opcoes: string[] | null;
		obrigatorio: boolean;
		posicao: number;
		arquivado: boolean;
	};

	let { aoIrParaFlags }: { aoIrParaFlags?: () => void } = $props();

	let ativo = $state(false);
	let camposPadrao = $state<Array<{ key: string; rotulo: string }>>([]);
	let obrigatorios = $state<string[]>([]);
	let tipos = $state<Array<{ key: string; rotulo: string }>>([]);
	let campos = $state<CampoDef[]>([]);
	let mensagem = $state<string | undefined>();
	let salvandoObrig = $state(false);

	let novoRotulo = $state('');
	let novoAjuda = $state('');
	let novoTipo = $state<CampoDef['tipo']>('texto');
	let novoOpcoes = $state('');
	let novoObrigatorio = $state(false);
	let criando = $state(false);
	let salvandoId = $state<string | null>(null);

	const rotuloTipo = (t: string) => tipos.find((x) => x.key === t)?.rotulo ?? t;

	const tela = carregamento({
		formulario: true,
		buscar: () => pedir<any>(api.get('/api/cadastro/configuracao')),
		mostrar: (d) => {
			ativo = d.ativo;
			camposPadrao = d.camposPadrao ?? [];
			// Mexer num campo extra relê a tela, e o que se marcou aqui pode ainda não estar salvo.
			if (!tela.carregou) obrigatorios = d.obrigatoriosPadrao ?? [];
			tipos = d.tipos ?? [];
			campos = d.campos ?? [];
		}
	});
	onMount(tela.carregar);

	function alternarObrigatorio(key: string) {
		obrigatorios = obrigatorios.includes(key)
			? obrigatorios.filter((k) => k !== key)
			: [...obrigatorios, key];
	}

	async function salvarObrigatorios() {
		salvandoObrig = true;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.put('/api/cadastro/configuracao', { obrigatoriosPadrao: obrigatorios });
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = 'Campos obrigatórios atualizados.';
				toasts.sucesso('Campos obrigatórios atualizados.');
			} else tela.erro = d.erro ?? 'Não foi possível salvar.';
		} catch {
			tela.erro = 'Não foi possível salvar.';
		} finally {
			salvandoObrig = false;
		}
	}

	async function criar() {
		const opcoes = novoOpcoes
			.split('\n')
			.map((o) => o.trim())
			.filter(Boolean);
		criando = true;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post('/api/cadastro/campos', {
				rotulo: novoRotulo.trim(),
				ajuda: novoAjuda.trim() || null,
				tipo: novoTipo,
				opcoes: novoTipo === 'selecao' ? opcoes : null,
				obrigatorio: novoObrigatorio
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				const okMsg = `Campo "${d.campo.rotulo}" criado.`;
				mensagem = okMsg;
				toasts.sucesso(okMsg);
				novoRotulo = '';
				novoAjuda = '';
				novoOpcoes = '';
				novoObrigatorio = false;
				await tela.carregar();
			} else {
				tela.erro = d.erro ?? 'Não foi possível criar o campo.';
			}
		} catch {
			tela.erro = 'Não foi possível criar o campo.';
		} finally {
			criando = false;
		}
	}

	async function atualizar(c: CampoDef, corpo: Record<string, unknown>, ok: string) {
		salvandoId = c.id;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.patch(`/api/cadastro/campos/${c.id}`, corpo);
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = ok;
				toasts.sucesso(ok);
				await tela.carregar();
			} else {
				tela.erro = d.erro ?? 'Não foi possível atualizar o campo.';
			}
		} catch {
			tela.erro = 'Não foi possível atualizar o campo.';
		} finally {
			salvandoId = null;
		}
	}
</script>

<section class="painel" aria-label="Campos do cadastro">
	{#if tela.erro && tela.carregou}<Aviso tom="erro">{tela.erro}</Aviso>{/if}
	{#if mensagem}<Aviso tom="sucesso">{mensagem}</Aviso>{/if}

	{#if tela.carregando}
		<Esqueleto variante="lista" linhas={3} rotulo="Carregando configuração do cadastro" />
	{:else if !tela.carregou}
		<FalhaAoCarregar
			icone="admin"
			oQue="a configuração do cadastro"
			motivo={tela.erro}
			aoTentar={tela.carregar}
		/>
	{:else if !ativo}
		<Aviso tom="info" titulo="Cadastro configurável desligado">
			O cadastro segue com os campos de sempre e só o nome é obrigatório. Para escolher campos
			obrigatórios e criar campos extras, ligue "Campos personalizados do cadastro" em
			Funcionalidades.
		</Aviso>
		{#if aoIrParaFlags}
			<div>
				<Botao variante="secundario" onclick={aoIrParaFlags}>Ir para Funcionalidades</Botao>
			</div>
		{/if}
	{:else}
		<section class="bloco">
			<h3>Campos padrão obrigatórios</h3>
			<p class="nota">
				Valem quando a própria pessoa salva o perfil. Quem cadastra outra pessoa vê o que falta, mas
				não é barrado — o cadastro é progressivo. Nome é sempre obrigatório; para menores sem
				consentimento, contato e família nunca contam como pendência.
			</p>
			<div class="grade-checks">
				{#each camposPadrao as c (c.key)}
					<label class="check">
						<input
							type="checkbox"
							checked={obrigatorios.includes(c.key)}
							onchange={() => alternarObrigatorio(c.key)}
						/>
						{c.rotulo}
					</label>
				{/each}
			</div>
			<div>
				<Botao carregando={salvandoObrig} onclick={salvarObrigatorios}>Salvar obrigatórios</Botao>
			</div>
		</section>

		<section class="bloco">
			<h3>Campos personalizados</h3>
			{#if campos.length === 0}
				<p class="nota">Nenhum campo extra ainda.</p>
			{:else}
				<ul class="lista">
					{#each campos as c (c.id)}
						<li class="item" class:arquivado={c.arquivado}>
							<div class="item-topo">
								<div class="item-info">
									<div class="badges">
										<strong>{c.rotulo}</strong>
										<span class="chip">{rotuloTipo(c.tipo)}</span>
										{#if c.obrigatorio}<span class="chip chip-marca">Obrigatório</span>{/if}
										{#if c.arquivado}<span class="chip">Arquivado</span>{/if}
									</div>
									{#if c.ajuda}<p class="desc">{c.ajuda}</p>{/if}
									{#if c.opcoes}<span class="meta">Opções: {c.opcoes.join(' · ')}</span>{/if}
								</div>
								<div class="acoes-linha">
									{#if !c.arquivado}
										<Botao
											variante="texto"
											desabilitado={salvandoId === c.id}
											onclick={() =>
												atualizar(
													c,
													{ obrigatorio: !c.obrigatorio },
													c.obrigatorio ? 'Campo agora é opcional.' : 'Campo agora é obrigatório.'
												)}
										>
											{c.obrigatorio ? 'Tornar opcional' : 'Tornar obrigatório'}
										</Botao>
									{/if}
									<Botao
										variante="texto"
										desabilitado={salvandoId === c.id}
										onclick={() =>
											atualizar(
												c,
												{ arquivado: !c.arquivado },
												c.arquivado
													? 'Campo reativado.'
													: 'Campo arquivado. Os valores já preenchidos foram mantidos.'
											)}
									>
										{c.arquivado ? 'Reativar' : 'Arquivar'}
									</Botao>
								</div>
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		<section class="bloco subsecao">
			<h3>Novo campo</h3>
			<Campo id="novo-campo-rotulo" rotulo="Nome do campo" bind:valor={novoRotulo} obrigatorio />
			<Campo
				id="novo-campo-ajuda"
				rotulo="Texto de ajuda"
				ajuda="Aparece abaixo do campo no formulário."
				bind:valor={novoAjuda}
			/>
			<div class="campo-select">
				<label for="novo-campo-tipo">Tipo</label>
				<select id="novo-campo-tipo" bind:value={novoTipo}>
					{#each tipos as t (t.key)}
						<option value={t.key}>{t.rotulo}</option>
					{/each}
				</select>
			</div>
			{#if novoTipo === 'selecao'}
				<div class="campo-select">
					<label for="novo-campo-opcoes">Opções (uma por linha)</label>
					<textarea id="novo-campo-opcoes" rows="4" bind:value={novoOpcoes}></textarea>
				</div>
			{/if}
			<label class="check">
				<input type="checkbox" bind:checked={novoObrigatorio} />
				Obrigatório no perfil
			</label>
			<div>
				<Botao carregando={criando} onclick={criar}>Criar campo</Botao>
			</div>
		</section>
	{/if}
</section>

<style>
	.painel,
	.bloco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}
	.painel {
		gap: var(--esp-5);
	}
	.subsecao {
		padding-top: var(--esp-4);
		border-top: 1px solid var(--cor-linha);
	}
	h3 {
		font-size: var(--texto-base);
	}
	.nota,
	.desc {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	.meta {
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
	}
	.grade-checks {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
		gap: var(--esp-1) var(--esp-3);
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
	.lista {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
	.item {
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
	.chip {
		font-size: var(--texto-xs);
		font-weight: 700;
		padding: 2px 8px;
		border-radius: 999px;
		background: var(--cor-fundo);
		border: 1px solid var(--cor-linha);
		color: var(--cor-texto-2);
	}
	.chip-marca {
		color: var(--cor-marca);
		border-color: var(--cor-marca);
	}
	.acoes-linha {
		display: flex;
		gap: var(--esp-2);
		flex-wrap: wrap;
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
</style>
