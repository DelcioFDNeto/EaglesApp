<!--
	Ajustes do financeiro (spec do painel, seção 7): o que a liderança arruma uma vez e
	quase nunca mais mexe. Saldo inicial, contas, contribuição mensal, categorias e as
	etapas da aprovação de despesas.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import BadgeStatus from '$ui/BadgeStatus.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { carregamento } from '$lib/carregamento.svelte';
	import EtapasAprovacao from '$lib/financeiro/EtapasAprovacao.svelte';
	import LancarFlutuante from '$lib/financeiro/LancarFlutuante.svelte';
	import {
		atualizarConta,
		buscarCategorias,
		buscarConfigContribuicao,
		buscarContas,
		buscarPermissoes,
		buscarRegras,
		criarCategoria,
		criarConta,
		lancarSaldoInicial,
		salvarConfigContribuicao,
		salvarRegra,
		type PapelResumo,
		type RegraContribuicao
	} from '$lib/financeiro/cliente';
	import { instanteDaData } from '$lib/financeiro/formulario';
	import { toasts } from '$lib/toasts.svelte';
	import { formatarCentavos, reaisParaCentavos } from '$shared/financeiro/dinheiro';
	import { diaDe, ehMes, mesDe, rotuloMes } from '$shared/financeiro/meses';
	import type {
		CategoriaFinanceira,
		ConfigContribuicao,
		ContaFinanceira,
		PermissoesFinanceiro,
		TipoConta
	} from '$shared/financeiro/tipos';

	const ROTULO_TIPO: Record<TipoConta, string> = {
		banco: 'Banco',
		especie: 'Espécie',
		pix: 'Pix',
		caixa: 'Caixa'
	};

	/** O tipo ao lado do nome, menos quando repete o nome (a conta "Espécie"). */
	const tipoAoLado = (conta: ContaFinanceira) =>
		ROTULO_TIPO[conta.kind].toLowerCase() === conta.name.trim().toLowerCase()
			? null
			: ROTULO_TIPO[conta.kind];

	const mensagemDe = (e: unknown) =>
		e instanceof Error ? e.message : 'Não foi possível concluir. Tente de novo.';

	/** `05/12/2026`, no dia de Brasília. */
	function dataCurta(instante: string): string {
		const [a, m, d] = diaDe(new Date(instante)).split('-');
		return `${d}/${m}/${a}`;
	}

	/** `Rifas de Natal` → `rifas-de-natal` (o identificador que a API aceita). */
	function slugDe(nome: string): string {
		return nome
			.normalize('NFD')
			.replace(/[̀-ͯ]/g, '')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '')
			.slice(0, 50);
	}

	const hojeNaTela = diaDe(new Date());

	let permissoes = $state<PermissoesFinanceiro | null>(null);
	let contas = $state<ContaFinanceira[]>([]);
	let categorias = $state<CategoriaFinanceira[]>([]);
	let config = $state<ConfigContribuicao | null>(null);
	let regras = $state<RegraContribuicao[]>([]);
	let papeis = $state<PapelResumo[]>([]);

	const tela = carregamento({
		buscar: async () => {
			const minhas = await buscarPermissoes();
			if (!minhas.podeGerenciar) return { minhas };
			const [c, cats, cfg, r] = await Promise.all([
				buscarContas(true),
				buscarCategorias(),
				buscarConfigContribuicao(),
				buscarRegras()
			]);
			return { minhas, ajustes: { c, cats, cfg, r } };
		},
		mostrar: ({ minhas, ajustes }) => {
			permissoes = minhas;
			if (!ajustes) return;
			contas = ajustes.c;
			categorias = ajustes.cats;
			regras = ajustes.r.regras;
			papeis = ajustes.r.papeis;
			aplicarConfig(ajustes.cfg);
		},
		formulario: true
	});
	onMount(tela.carregar);

	// ---- Saldo inicial ---------------------------------------------------------

	const contasAtivas = $derived(contas.filter((c) => c.active));
	let saldoTexto = $state<Record<string, string>>({});
	let saldoData = $state<Record<string, string>>({});
	let erroSaldo = $state<Record<string, string>>({});
	let lancandoSaldo = $state<string | null>(null);

	async function lancarSaldo(conta: ContaFinanceira) {
		const amountCents = reaisParaCentavos(saldoTexto[conta.id] ?? '');
		if (!amountCents) {
			erroSaldo[conta.id] = 'Informe um valor maior que zero.';
			return;
		}
		const data = instanteDaData(saldoData[conta.id] ?? hojeNaTela, diaDe(new Date()));
		if ('erro' in data) {
			erroSaldo[conta.id] = data.erro;
			return;
		}
		delete erroSaldo[conta.id];
		lancandoSaldo = conta.id;
		try {
			await lancarSaldoInicial({ accountId: conta.id, amountCents, ...data });
			toasts.sucesso(`Saldo inicial de ${conta.name} lançado.`);
			contas = await buscarContas(true);
		} catch (e) {
			erroSaldo[conta.id] = mensagemDe(e);
		} finally {
			lancandoSaldo = null;
		}
	}

	// ---- Contas ----------------------------------------------------------------

	let renomeandoId = $state<string | null>(null);
	let novoNome = $state('');
	let salvandoConta = $state<string | null>(null);
	let novaContaNome = $state('');
	let novaContaTipo = $state<'banco' | 'especie'>('banco');
	let criandoConta = $state(false);
	let erroContas = $state<string | null>(null);

	async function mudarConta(conta: ContaFinanceira, dados: { name?: string; active?: boolean }) {
		salvandoConta = conta.id;
		erroContas = null;
		try {
			await atualizarConta(conta.id, dados);
			contas = await buscarContas(true);
			renomeandoId = null;
			toasts.sucesso(
				dados.name !== undefined
					? 'Conta renomeada.'
					: dados.active
						? `${conta.name} reativada.`
						: `${conta.name} desativada.`
			);
		} catch (e) {
			erroContas = mensagemDe(e);
		} finally {
			salvandoConta = null;
		}
	}

	async function novaConta() {
		const name = novaContaNome.trim();
		if (!name) {
			erroContas = 'Dê um nome para a conta.';
			return;
		}
		criandoConta = true;
		erroContas = null;
		try {
			await criarConta({ name, kind: novaContaTipo });
			contas = await buscarContas(true);
			novaContaNome = '';
			toasts.sucesso('Conta criada.');
		} catch (e) {
			erroContas = mensagemDe(e);
		} finally {
			criandoConta = false;
		}
	}

	// ---- Contribuição mensal ---------------------------------------------------

	/** As que podem ser a contribuição mensal: entrada, ativa e que não é doação. */
	const categoriasMensais = $derived(
		categorias.filter((c) => c.kind === 'entrada' && c.active && !c.isDonation)
	);
	let categoriaMensalId = $state('');
	let inicio = $state(mesDe(new Date()));
	let salvandoContribuicao = $state(false);
	let erroContribuicao = $state<string | null>(null);

	function aplicarConfig(cfg: ConfigContribuicao | null) {
		config = cfg;
		categoriaMensalId =
			cfg?.categoriaId ??
			categorias.find((c) => c.slug === 'contribuicoes' && c.kind === 'entrada')?.id ??
			categoriasMensais[0]?.id ??
			'';
		inicio = cfg?.inicio ?? mesDe(new Date());
	}

	async function salvarContribuicao() {
		if (!categoriaMensalId) {
			erroContribuicao = 'Escolha uma categoria.';
			return;
		}
		if (!ehMes(inicio)) {
			erroContribuicao = 'Informe o mês em que a contribuição começa.';
			return;
		}
		salvandoContribuicao = true;
		erroContribuicao = null;
		try {
			const nova = { categoriaId: categoriaMensalId, inicio };
			const { incluidos } = await salvarConfigContribuicao(nova);
			config = nova;
			toasts.sucesso(
				incluidos > 0
					? `Contribuição mensal ligada. ${incluidos} ${incluidos === 1 ? 'pessoa' : 'pessoas'} na lista.`
					: 'Contribuição mensal salva.'
			);
		} catch (e) {
			erroContribuicao = mensagemDe(e);
		} finally {
			salvandoContribuicao = false;
		}
	}

	// ---- Mínimo por papel ------------------------------------------------------

	const nomePapel = (chave: string | null) =>
		chave === null ? 'Para todos' : (papeis.find((p) => p.key === chave)?.name ?? chave);

	/** As regras de hoje na categoria mensal: "Para todos" primeiro, depois os papéis. */
	const regrasMensais = $derived(
		regras
			.filter((r) => config && r.categoryId === config.categoriaId && r.period === 'mensal')
			.sort((a, b) =>
				a.roleKey === null
					? -1
					: b.roleKey === null
						? 1
						: nomePapel(a.roleKey).localeCompare(nomePapel(b.roleKey), 'pt-BR')
			)
	);
	let regraPapel = $state('');
	let regraMinimo = $state('');
	let salvandoRegra = $state(false);
	let erroRegra = $state<string | null>(null);

	async function salvarMinimo() {
		if (!config) return;
		const minAmountCents = reaisParaCentavos(regraMinimo);
		if (!minAmountCents) {
			erroRegra = 'Informe um mínimo maior que zero.';
			return;
		}
		salvandoRegra = true;
		erroRegra = null;
		try {
			await salvarRegra({
				categoryId: config.categoriaId,
				roleKey: regraPapel || null,
				minAmountCents,
				period: 'mensal'
			});
			regras = (await buscarRegras()).regras;
			regraMinimo = '';
			toasts.sucesso(`Mínimo de ${nomePapel(regraPapel || null)} salvo.`);
		} catch (e) {
			erroRegra = mensagemDe(e);
		} finally {
			salvandoRegra = false;
		}
	}

	// ---- Categorias ------------------------------------------------------------

	let novaCatNome = $state('');
	let novaCatSlug = $state('');
	/** O identificador acompanha o nome até alguém mexer nele. */
	let slugEditado = $state(false);
	let novaCatTipo = $state<'entrada' | 'saida'>('entrada');
	let novaCatDoacao = $state(false);
	let criandoCategoria = $state(false);
	let erroCategoria = $state<string | null>(null);

	async function novaCategoria() {
		const name = novaCatNome.trim();
		const slug = novaCatSlug.trim().toLowerCase();
		if (!name || !slug) {
			erroCategoria = 'Informe o nome e o identificador.';
			return;
		}
		criandoCategoria = true;
		erroCategoria = null;
		try {
			await criarCategoria({
				name,
				slug,
				kind: novaCatTipo,
				isDonation: novaCatTipo === 'entrada' && novaCatDoacao
			});
			categorias = await buscarCategorias();
			novaCatNome = '';
			novaCatSlug = '';
			slugEditado = false;
			novaCatDoacao = false;
			toasts.sucesso('Categoria criada.');
		} catch (e) {
			erroCategoria = mensagemDe(e);
		} finally {
			criandoCategoria = false;
		}
	}
</script>

<svelte:head>
	<title>Ajustes · Financeiro · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha tela-ajustes">
		<a href="/financeiro" class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>Financeiro</span>
		</a>

		<header class="cabecalho-tela">
			<h1>Ajustes</h1>
			<p class="sub">O que a liderança arruma uma vez e quase não mexe mais.</p>
		</header>

		{#if tela.carregando}
			<Esqueleto variante="lista" linhas={4} rotulo="Carregando os ajustes" />
		{:else if !tela.carregou}
			<FalhaAoCarregar
				icone="financeiro"
				oQue="os ajustes"
				motivo={tela.erro}
				aoTentar={tela.carregar}
			/>
		{:else if !permissoes?.podeGerenciar}
			<Vazio
				aguia="asas"
				titulo="Nada para você aqui"
				descricao="Só a liderança mexe nos ajustes do financeiro."
			/>
		{:else}
			<section class="bloco" aria-labelledby="t-saldo">
				<h2 id="t-saldo">Saldo inicial</h2>
				<p class="sub">
					O dinheiro que já existia antes do app. Entra no saldo, não no que foi arrecadado.
				</p>
				<Aviso tom="info">Numa conta de pessoa física, informe só o dinheiro dos Eagles.</Aviso>
				{#if contasAtivas.length === 0}
					<p class="meta">Nenhuma conta ativa. Crie uma em Contas, logo abaixo.</p>
				{/if}
				<ul class="lista">
					{#each contasAtivas as conta (conta.id)}
						<li class="linha-saldo-inicial">
							<div class="linha-topo">
								<strong class="nome">{conta.name}</strong>
								{#if tipoAoLado(conta)}<span class="meta">{tipoAoLado(conta)}</span>{/if}
							</div>
							{#if conta.saldoInicial}
								<p class="saldo-lancado">
									<strong class="tabular">{formatarCentavos(conta.saldoInicial.amountCents)}</strong
									>
									<span class="meta">em {dataCurta(conta.saldoInicial.occurredAt)}</span>
								</p>
								<a
									class="link"
									href="/financeiro/lancamentos?mes={mesDe(
										new Date(conta.saldoInicial.occurredAt)
									)}"
								>
									Para corrigir, estorne em Lançamentos
								</a>
							{:else}
								<form
									class="form-saldo"
									onsubmit={(e) => {
										e.preventDefault();
										void lancarSaldo(conta);
									}}
								>
									<div class="grade-2">
										<Campo
											id="saldo-{conta.id}"
											rotulo="Valor"
											inputmode="decimal"
											placeholder="0,00"
											bind:valor={
												() => saldoTexto[conta.id] ?? '', (v) => (saldoTexto[conta.id] = v)
											}
										/>
										<Campo
											id="saldo-data-{conta.id}"
											rotulo="Data"
											tipo="date"
											max={hojeNaTela}
											bind:valor={
												() => saldoData[conta.id] ?? hojeNaTela, (v) => (saldoData[conta.id] = v)
											}
										/>
									</div>
									{#if erroSaldo[conta.id]}
										<p class="erro" role="alert">{erroSaldo[conta.id]}</p>
									{/if}
									<div>
										<Botao tipo="submit" carregando={lancandoSaldo === conta.id}>
											Lançar saldo inicial
										</Botao>
									</div>
								</form>
							{/if}
						</li>
					{/each}
				</ul>
			</section>

			<section class="bloco" aria-labelledby="t-contas">
				<h2 id="t-contas">Contas</h2>
				<p class="sub">Onde o dinheiro fica. Desativar tira a conta da folha de lançamento.</p>
				{#if erroContas}<Aviso tom="erro">{erroContas}</Aviso>{/if}
				<ul class="lista">
					{#each contas as conta (conta.id)}
						<li class="linha-conta" class:inativa={!conta.active}>
							{#if renomeandoId === conta.id}
								<form
									class="form-renomear"
									onsubmit={(e) => {
										e.preventDefault();
										const name = novoNome.trim();
										if (name) void mudarConta(conta, { name });
									}}
								>
									<Campo id="renomear-{conta.id}" rotulo="Novo nome" bind:valor={novoNome} />
									<div class="acoes">
										<Botao tipo="submit" tamanho="compacto" carregando={salvandoConta === conta.id}>
											Salvar
										</Botao>
										<Botao
											variante="texto"
											tamanho="compacto"
											onclick={() => (renomeandoId = null)}
										>
											Cancelar
										</Botao>
									</div>
								</form>
							{:else}
								<div class="linha-topo">
									<strong class="nome">{conta.name}</strong>
									{#if tipoAoLado(conta)}<span class="meta">{tipoAoLado(conta)}</span>{/if}
									{#if !conta.active}
										<BadgeStatus texto="Desativada" tom="neutro" tamanho="compacto" />
									{/if}
								</div>
								<div class="acoes">
									<Botao
										variante="texto"
										tamanho="compacto"
										aria-label="Renomear {conta.name}"
										onclick={() => {
											renomeandoId = conta.id;
											novoNome = conta.name;
										}}
									>
										Renomear
									</Botao>
									<Botao
										variante="texto"
										tamanho="compacto"
										carregando={salvandoConta === conta.id}
										aria-label="{conta.active ? 'Desativar' : 'Reativar'} {conta.name}"
										onclick={() => mudarConta(conta, { active: !conta.active })}
									>
										{conta.active ? 'Desativar' : 'Reativar'}
									</Botao>
								</div>
							{/if}
						</li>
					{/each}
				</ul>
				<form
					class="subsecao"
					onsubmit={(e) => {
						e.preventDefault();
						void novaConta();
					}}
				>
					<h3>Nova conta</h3>
					<div class="grade-2">
						<Campo id="nova-conta-nome" rotulo="Nome" bind:valor={novaContaNome} obrigatorio />
						<div class="campo-select">
							<label for="nova-conta-tipo">Tipo</label>
							<select id="nova-conta-tipo" bind:value={novaContaTipo}>
								<option value="banco">Banco</option>
								<option value="especie">Espécie</option>
							</select>
						</div>
					</div>
					<div>
						<Botao tipo="submit" variante="secundario" carregando={criandoConta}>Criar conta</Botao>
					</div>
				</form>
			</section>

			<section class="bloco" aria-labelledby="t-contribuicao">
				<h2 id="t-contribuicao">Contribuição mensal</h2>
				<p class="sub">
					{#if config}
						Valendo desde {rotuloMes(config.inicio)}.
					{:else}
						Desligada. Ao ligar, líderes e conselheiros entram na lista de quem contribui.
					{/if}
				</p>
				{#if erroContribuicao}<Aviso tom="erro">{erroContribuicao}</Aviso>{/if}
				<form
					class="form-contribuicao"
					onsubmit={(e) => {
						e.preventDefault();
						void salvarContribuicao();
					}}
				>
					<div class="grade-2">
						<div class="campo-select">
							<label for="ajuste-categoria">Categoria</label>
							<select id="ajuste-categoria" bind:value={categoriaMensalId}>
								{#each categoriasMensais as c (c.id)}
									<option value={c.id}>{c.name}</option>
								{/each}
							</select>
						</div>
						<Campo id="ajuste-inicio" rotulo="Começa em" tipo="month" bind:valor={inicio} />
					</div>
					<div>
						<Botao tipo="submit" carregando={salvandoContribuicao}>
							{config ? 'Salvar contribuição mensal' : 'Ligar contribuição mensal'}
						</Botao>
					</div>
				</form>

				{#if config}
					<div class="subsecao">
						<h3>Mínimo por papel</h3>
						<p class="sub">
							Vale o maior mínimo entre os papéis da pessoa; sem nenhum, vale o “Para todos”. Sem
							mínimo, cada um dá o que puder. Um mínimo novo vale a partir deste mês; os meses que
							já passaram continuam com o mínimo de antes.
						</p>
						{#if regrasMensais.length > 0}
							<ul class="lista-regras">
								{#each regrasMensais as r (r.id)}
									<li class="regra">
										<span>{nomePapel(r.roleKey)}</span>
										<strong class="tabular">{formatarCentavos(r.minAmountCents)}</strong>
									</li>
								{/each}
							</ul>
						{/if}
						{#if erroRegra}<Aviso tom="erro">{erroRegra}</Aviso>{/if}
						<form
							class="form-regra"
							onsubmit={(e) => {
								e.preventDefault();
								void salvarMinimo();
							}}
						>
							<div class="grade-2">
								<div class="campo-select">
									<label for="regra-papel">Papel</label>
									<select id="regra-papel" bind:value={regraPapel}>
										<option value="">Para todos</option>
										{#each papeis as p (p.key)}
											<option value={p.key}>{p.name}</option>
										{/each}
									</select>
								</div>
								<Campo
									id="regra-minimo"
									rotulo="Mínimo"
									inputmode="decimal"
									placeholder="0,00"
									bind:valor={regraMinimo}
								/>
							</div>
							<div>
								<Botao tipo="submit" variante="secundario" carregando={salvandoRegra}>
									Salvar mínimo
								</Botao>
							</div>
						</form>
					</div>
				{/if}
			</section>

			<section class="bloco" aria-labelledby="t-categorias">
				<h2 id="t-categorias">Categorias</h2>
				<ul class="lista-categorias">
					{#each categorias as c (c.id)}
						<li>
							<strong class="nome">{c.name}</strong>
							<span class="meta">
								{c.kind === 'entrada' ? 'Entrada' : 'Saída'}{c.isDonation ? ' · doação' : ''}
							</span>
						</li>
					{/each}
				</ul>
				<form
					class="subsecao"
					onsubmit={(e) => {
						e.preventDefault();
						void novaCategoria();
					}}
				>
					<h3>Nova categoria</h3>
					{#if erroCategoria}<Aviso tom="erro">{erroCategoria}</Aviso>{/if}
					<div class="grade-2">
						<Campo
							id="cat-nome"
							rotulo="Nome"
							obrigatorio
							bind:valor={
								() => novaCatNome,
								(v) => {
									novaCatNome = v;
									if (!slugEditado) novaCatSlug = slugDe(v);
								}
							}
						/>
						<Campo
							id="cat-slug"
							rotulo="Identificador"
							ajuda="Letras minúsculas, números e hífen. Sai do nome; mude se quiser."
							obrigatorio
							bind:valor={
								() => novaCatSlug,
								(v) => {
									novaCatSlug = v;
									slugEditado = true;
								}
							}
						/>
						<div class="campo-select">
							<label for="cat-kind">Tipo</label>
							<select id="cat-kind" bind:value={novaCatTipo}>
								<option value="entrada">Entrada</option>
								<option value="saida">Saída</option>
							</select>
						</div>
					</div>
					{#if novaCatTipo === 'entrada'}
						<label class="check-linha">
							<input type="checkbox" bind:checked={novaCatDoacao} />
							<span>É doação (o valor é sempre livre)</span>
						</label>
					{/if}
					<div>
						<Botao tipo="submit" variante="secundario" carregando={criandoCategoria}>
							Criar categoria
						</Botao>
					</div>
				</form>
			</section>

			<section class="bloco" aria-labelledby="t-aprovacao">
				<h2 id="t-aprovacao">Aprovação de despesas</h2>
				<EtapasAprovacao />
			</section>
		{/if}
	</div>
</main>

<LancarFlutuante />

<style>
	/* Espaço para o [+] não cobrir o fim da tela. */
	.tela-ajustes {
		padding-bottom: 88px;
	}

	.bloco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		min-width: 0;
	}

	.bloco h2 {
		font-size: var(--texto-lg);
	}

	.subsecao {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	.subsecao h3 {
		font-size: var(--texto-base);
	}

	.meta {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.lista,
	.lista-regras,
	.lista-categorias {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.linha-saldo-inicial,
	.linha-conta {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding: var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		min-width: 0;
	}

	.linha-conta {
		flex-direction: row;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
	}

	.linha-conta.inativa .nome {
		color: var(--cor-texto-2);
	}

	.linha-topo {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--esp-1) var(--esp-2);
		min-width: 0;
	}

	.nome {
		overflow-wrap: anywhere;
	}

	.saldo-lancado {
		display: flex;
		align-items: baseline;
		gap: var(--esp-2);
		margin: 0;
	}

	.saldo-lancado strong {
		font-size: var(--texto-lg);
		font-family: var(--fonte-titulo);
	}

	.form-saldo,
	.form-contribuicao,
	.form-regra,
	.form-renomear {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		min-width: 0;
	}

	.form-renomear {
		flex: 1;
	}

	.grade-2 {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr));
		gap: var(--esp-3);
	}

	.campo-select {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		min-width: 0;
	}

	.campo-select label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.acoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.regra {
		display: flex;
		justify-content: space-between;
		gap: var(--esp-3);
		padding: var(--esp-2) var(--esp-3);
		background: var(--cor-superficie-2);
		border-radius: var(--raio);
	}

	.lista-categorias li {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--esp-1) var(--esp-3);
		padding: var(--esp-2) 0;
		border-bottom: 1px solid var(--cor-linha);
	}

	.lista-categorias li:last-child {
		border-bottom: none;
	}

	.check-linha {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		font-size: var(--texto-sm);
		cursor: pointer;
	}

	.erro {
		color: var(--cor-perigo);
		font-size: var(--texto-sm);
		margin: 0;
	}

	.link {
		align-self: flex-start;
		color: var(--cor-marca);
		font-size: var(--texto-sm);
		font-weight: 600;
		min-height: var(--toque-min);
		display: inline-flex;
		align-items: center;
	}
</style>
