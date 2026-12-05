<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import Abas from '$ui/Abas.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import BadgeStatus from '$ui/BadgeStatus.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import CardKpi from '$ui/CardKpi.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { api, buscarBlobUrl } from '$lib/api';
	import { LIMITE_ARQUIVO, reduzirFoto } from '$lib/imagem';
	import { toasts } from '$lib/toasts.svelte';
	import AprovacoesFila from '$lib/financeiro/AprovacoesFila.svelte';

	type Aba = 'livro' | 'config';

	const TIPOS_COMPROVANTE_ACEITOS = new Set([
		'image/jpeg',
		'image/png',
		'image/webp',
		'application/pdf'
	]);

	let aba = $state<Aba>('livro');
	let carregando = $state(true);
	let erro = $state<string | undefined>(undefined);
	let mensagem = $state<string | undefined>(undefined);

	let escopoVisibilidade = $state<'all' | 'group' | 'own'>('own');
	let permissoes = $state({
		podeLancar: false,
		podeAprovar: false,
		podeEstornar: false,
		podeGerenciarCategorias: false,
		aprovacaoDespesasAtiva: false,
		// Onda 4
		podePedir: false,
		podeRevisar: false,
		podeConfigurarAprovacao: false
	});
	// Membro pede reembolso: o mesmo formulário, só despesa.
	const modoPedido = $derived(!permissoes.podeLancar && permissoes.podePedir);
	$effect(() => {
		if (modoPedido && formKind !== 'saida') {
			formKind = 'saida';
			formCategoryId = categorias.find((c) => c.kind === 'saida')?.id ?? '';
		}
	});
	let resumo = $state({
		arrecadadoCents: 0,
		despesasCents: 0,
		saldoCents: 0,
		pendentesAprovacaoCents: 0,
		totalMovimentacoes: 0
	});

	let movimentacoes = $state<any[]>([]);
	let categorias = $state<any[]>([]);
	let regras = $state<any[]>([]);
	let eventos = $state<any[]>([]);
	let grupos = $state<any[]>([]);
	let responsaveis = $state<Array<{ id: string; nome: string }>>([]);

	// Filtros (§14)
	let filtroDe = $state('');
	let filtroAte = $state('');
	let filtroTipo = $state('');
	let filtroCategoriaId = $state('');
	let filtroResponsavelId = $state('');
	let filtroEventoId = $state('');
	let filtroGrupoId = $state('');

	// Novo lançamento
	let abrirLancamento = $state(false);
	// O botão aparece para quem pode lançar ou pedir, mesmo sem categoria: antes ele
	// sumia e o módulo parecia só de leitura. Sem categoria, o formulário explica o que fazer.
	const podeAbrirLancamento = $derived(permissoes.podeLancar || permissoes.podePedir);
	let formKind = $state<'entrada' | 'saida'>('entrada');
	let formCategoryId = $state('');
	let formValorReais = $state('');
	let formMetodo = $state<'pix' | 'especie' | 'cartao' | 'transferencia' | 'outro'>('pix');
	let formDescricao = $state('');
	let formEventId = $state('');
	let formGroupId = $state('');
	let formReceiptUrl = $state('');
	let salvandoLancamento = $state(false);
	let enviandoComprovante = $state(false);
	let comprovanteAnexadoNome = $state<string | null>(null);
	let inputComprovanteEl = $state<HTMLInputElement | null>(null);

	// Abertura autenticada de comprovantes (/api/arquivos/...)
	let abrindoComprovanteId = $state<string | null>(null);
	const blobUrlsAbertos = new Set<string>();

	// Estorno (RN-21)
	let estornandoId = $state<string | null>(null);
	let motivoEstorno = $state('');
	let salvandoEstorno = $state(false);

	// Nova categoria (RF-08.1)
	let novaCatNome = $state('');
	let novaCatSlug = $state('');
	let novaCatKind = $state<'entrada' | 'saida'>('entrada');
	let novaCatDoacao = $state(false);
	let salvandoCat = $state(false);

	// Nova regra de mínimo (RN-22)
	let regraCategoryId = $state('');
	let regraRoleKey = $state('membro');
	let regraValorReais = $state('');
	let regraPeriodo = $state<'mensal' | 'avulso'>('mensal');
	let salvandoRegra = $state(false);

	const categoriasDoTipo = $derived(categorias.filter((c) => c.kind === formKind));
	const itensAba = $derived([
		{ valor: 'livro' as const, rotulo: 'Livro-caixa' },
		{ valor: 'config' as const, rotulo: 'Categorias e regras', contagem: categorias.length }
	]);
	const categoriasEntradaNaoDoacao = $derived(
		categorias.filter((c) => c.kind === 'entrada' && !c.isDonation)
	);
	const temFiltroAtivo = $derived(
		Boolean(
			filtroDe ||
			filtroAte ||
			filtroTipo ||
			filtroCategoriaId ||
			filtroResponsavelId ||
			filtroEventoId ||
			filtroGrupoId
		)
	);

	const METODO_ROTULO: Record<string, string> = {
		pix: 'PIX',
		especie: 'Espécie',
		cartao: 'Cartão',
		transferencia: 'Transferência',
		outro: 'Outro'
	};

	const ESCOPO_ROTULO: Record<string, string> = {
		all: 'Livro-caixa completo dos Eagles',
		group: 'Movimentações do seu grupo e suas contribuições',
		own: 'Suas contribuições registradas'
	};

	const dataCurta = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

	function formatarCentavos(cents: number): string {
		const inteiro = Math.trunc(cents);
		const negativo = inteiro < 0;
		const abs = Math.abs(inteiro);
		const reais = Math.floor(abs / 100);
		const resto = abs % 100;
		return `${negativo ? '-' : ''}R$ ${reais.toLocaleString('pt-BR')},${String(resto).padStart(2, '0')}`;
	}

	function parseReaisParaCentavos(texto: string): number | null {
		const limpo = texto
			.trim()
			.replace(/^R\$\s*/i, '')
			.replace(/\s+/g, '');
		if (!limpo) return null;
		const norm = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo;
		if (!/^\d+(\.\d{1,2})?$/.test(norm)) return null;
		const [r, c = ''] = norm.split('.');
		const total = Number.parseInt(r ?? '0', 10) * 100 + Number.parseInt(c.padEnd(2, '0'), 10);
		return total > 0 ? total : null;
	}

	onMount(() => {
		carregarTudo();
	});

	onDestroy(() => {
		for (const url of blobUrlsAbertos) URL.revokeObjectURL(url);
		blobUrlsAbertos.clear();
	});

	function construirParamsFiltros(): URLSearchParams {
		const params = new URLSearchParams();
		if (filtroDe) params.set('de', filtroDe);
		if (filtroAte) params.set('ate', filtroAte);
		if (filtroTipo) params.set('tipo', filtroTipo);
		if (filtroCategoriaId) params.set('categoriaId', filtroCategoriaId);
		if (filtroResponsavelId) params.set('responsavelId', filtroResponsavelId);
		if (filtroEventoId) params.set('eventoId', filtroEventoId);
		if (filtroGrupoId) params.set('grupoId', filtroGrupoId);
		return params;
	}

	async function limparFiltros() {
		filtroDe = '';
		filtroAte = '';
		filtroTipo = '';
		filtroCategoriaId = '';
		filtroResponsavelId = '';
		filtroEventoId = '';
		filtroGrupoId = '';
		await carregarMovimentacoes();
	}

	async function carregarMovimentacoes() {
		const qs = construirParamsFiltros().toString();
		const res = await api.get(`/api/financeiro/movimentacoes${qs ? `?${qs}` : ''}`);
		if (res.ok) {
			const d = await res.json();
			escopoVisibilidade = d.escopoVisibilidade ?? 'own';
			if (d.permissoesFinanceiro) permissoes = d.permissoesFinanceiro;
			if (d.resumo) resumo = d.resumo;
			if (Array.isArray(d.responsaveis)) responsaveis = d.responsaveis;
			movimentacoes = d.movimentacoes ?? [];
		} else {
			const d = await res.json().catch(() => ({}));
			erro = d.erro ?? 'Você não tem permissão para acessar o financeiro.';
		}
	}

	async function carregarTudo() {
		carregando = true;
		erro = undefined;
		try {
			await carregarMovimentacoes();

			const [resCat, resRegras, resEventos, resGrupos] = await Promise.all([
				api.get('/api/financeiro/categorias'),
				api.get('/api/financeiro/regras'),
				api.get('/api/eventos'),
				api.get('/api/grupos')
			]);

			if (resCat.ok) {
				const d = await resCat.json();
				categorias = d.categorias ?? [];
				const primeira = categorias.find((c) => c.kind === formKind);
				if (!formCategoryId && primeira) formCategoryId = primeira.id;
				const primeiraRegra = categorias.find((c) => c.kind === 'entrada' && !c.isDonation);
				if (!regraCategoryId && primeiraRegra) regraCategoryId = primeiraRegra.id;
			}
			if (resRegras.ok) {
				const d = await resRegras.json();
				regras = d.regras ?? [];
			}
			if (resEventos.ok) {
				const d = await resEventos.json();
				eventos = d.eventos ?? [];
			}
			if (resGrupos.ok) {
				const d = await resGrupos.json();
				grupos = d.grupos ?? [];
			}
		} catch (e: any) {
			erro =
				e.message === 'sem_conexao'
					? 'Operações financeiras exigem conexão com a internet.'
					: 'Não foi possível carregar o módulo financeiro.';
		} finally {
			carregando = false;
		}
	}

	async function aoSelecionarComprovante(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const arquivo = input.files?.[0];
		if (!arquivo) return;

		erro = undefined;
		if (arquivo.type && !TIPOS_COMPROVANTE_ACEITOS.has(arquivo.type)) {
			erro = 'Formato inválido. Envie JPG, PNG, WebP ou PDF.';
			input.value = '';
			return;
		}

		enviandoComprovante = true;
		try {
			const comprovante = await reduzirFoto(arquivo);
			if (comprovante.size > LIMITE_ARQUIVO) {
				erro = 'O comprovante deve ter no máximo 3 MB.';
				return;
			}
			const formData = new FormData();
			formData.append('file', comprovante);
			formData.append('scope', 'comprovante');
			const res = await api.upload('/api/arquivos', formData);
			const d = await res.json().catch(() => ({}));
			if (res.ok && d.arquivo?.url) {
				formReceiptUrl = d.arquivo.url;
				comprovanteAnexadoNome = d.arquivo.filename ?? arquivo.name;
			} else {
				erro = d.erro ?? 'Não foi possível enviar o comprovante.';
			}
		} catch {
			erro = 'Erro ao enviar o comprovante.';
		} finally {
			enviandoComprovante = false;
			input.value = '';
		}
	}

	function removerComprovanteAnexado() {
		formReceiptUrl = '';
		comprovanteAnexadoNome = null;
		if (inputComprovanteEl) inputComprovanteEl.value = '';
	}

	async function abrirComprovante(id: string, url: string) {
		abrindoComprovanteId = id;
		erro = undefined;
		try {
			const blobUrl = await buscarBlobUrl(url);
			if (!blobUrl) {
				erro = 'Não foi possível abrir o comprovante.';
				return;
			}
			blobUrlsAbertos.add(blobUrl);
			const novaAba = window.open(blobUrl, '_blank', 'noopener,noreferrer');
			if (!novaAba) {
				const a = document.createElement('a');
				a.href = blobUrl;
				a.target = '_blank';
				a.rel = 'noopener noreferrer';
				a.click();
			}
		} catch {
			erro = 'Erro ao carregar o comprovante.';
		} finally {
			abrindoComprovanteId = null;
		}
	}

	async function mostrarLancamento() {
		abrirLancamento = true;
		await tick();
		document.getElementById(modoPedido ? 'tx-cat' : 'tx-tipo')?.focus();
	}

	async function lancarMovimentacao() {
		const amountCents = parseReaisParaCentavos(formValorReais);
		if (!amountCents) {
			erro = 'Informe um valor válido maior que zero (ex.: 50,00).';
			return;
		}
		if (!formCategoryId) {
			erro = 'Selecione uma categoria.';
			return;
		}
		salvandoLancamento = true;
		erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post('/api/financeiro/movimentacoes', {
				kind: formKind,
				categoryId: formCategoryId,
				amountCents,
				paymentMethod: formMetodo,
				description: formDescricao.trim(),
				eventId: formEventId || null,
				groupId: formGroupId || null,
				receiptUrl: formReceiptUrl.trim() || null
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				const okMsg = d.mensagem ?? 'Movimentação registrada.';
				mensagem = okMsg;
				toasts.sucesso(okMsg);
				formValorReais = '';
				formDescricao = '';
				formReceiptUrl = '';
				comprovanteAnexadoNome = null;
				abrirLancamento = false;
				await carregarMovimentacoes();
			} else {
				erro = d.erro ?? 'Não foi possível registrar a movimentação.';
			}
		} catch {
			erro = 'Erro ao registrar movimentação.';
		} finally {
			salvandoLancamento = false;
		}
	}

	async function confirmarEstorno(id: string) {
		if (motivoEstorno.trim().length < 3) {
			erro = 'Informe o motivo do estorno (mínimo 3 caracteres).';
			return;
		}
		salvandoEstorno = true;
		erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post(`/api/financeiro/movimentacoes/${id}/estornar`, {
				motivo: motivoEstorno.trim()
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				const okMsg = d.mensagem ?? 'Estorno registrado.';
				mensagem = okMsg;
				toasts.sucesso(okMsg);
				estornandoId = null;
				motivoEstorno = '';
				await carregarMovimentacoes();
			} else {
				erro = d.erro ?? 'Não foi possível estornar.';
			}
		} catch {
			erro = 'Erro ao estornar lançamento.';
		} finally {
			salvandoEstorno = false;
		}
	}

	async function criarCategoria() {
		if (!novaCatNome.trim() || !novaCatSlug.trim()) return;
		salvandoCat = true;
		erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post('/api/financeiro/categorias', {
				name: novaCatNome.trim(),
				slug: novaCatSlug.trim().toLowerCase(),
				kind: novaCatKind,
				isDonation: novaCatKind === 'entrada' && novaCatDoacao
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = 'Categoria criada.';
				toasts.sucesso('Categoria criada.');
				novaCatNome = '';
				novaCatSlug = '';
				novaCatDoacao = false;
				await carregarTudo();
			} else {
				erro = d.erro ?? 'Não foi possível criar a categoria.';
			}
		} catch {
			erro = 'Erro ao criar categoria.';
		} finally {
			salvandoCat = false;
		}
	}

	async function criarRegra() {
		const minAmountCents = parseReaisParaCentavos(regraValorReais);
		if (!regraCategoryId || !minAmountCents) {
			erro = 'Escolha a categoria e um valor mínimo válido.';
			return;
		}
		salvandoRegra = true;
		erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post('/api/financeiro/regras', {
				categoryId: regraCategoryId,
				roleKey: regraRoleKey || null,
				minAmountCents,
				period: regraPeriodo
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = 'Regra de contribuição criada.';
				toasts.sucesso('Regra de contribuição criada.');
				regraValorReais = '';
				await carregarTudo();
			} else {
				erro = d.erro ?? 'Não foi possível salvar a regra.';
			}
		} catch {
			erro = 'Erro ao salvar regra.';
		} finally {
			salvandoRegra = false;
		}
	}

	async function exportarCsv() {
		erro = undefined;
		try {
			const qs = construirParamsFiltros().toString();
			const res = await api.get(`/api/financeiro/exportar${qs ? `?${qs}` : ''}`);
			if (!res.ok) {
				erro = 'Não foi possível exportar o CSV.';
				return;
			}
			const blob = await res.blob();
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = 'prestacao-de-contas-eagles.csv';
			a.click();
			URL.revokeObjectURL(url);
			toasts.sucesso('CSV exportado.');
		} catch {
			erro = 'Erro ao exportar CSV.';
		}
	}

	function compartilharPrestacaoWhatsapp() {
		const titulo = filtroEventoId
			? (eventos.find((e) => e.id === filtroEventoId)?.title ?? 'Eagles')
			: filtroGrupoId
				? (grupos.find((g) => g.id === filtroGrupoId)?.name ?? 'Eagles')
				: 'Eagles';
		const texto = [
			`*Prestação de contas — ${titulo}*`,
			'',
			`• Arrecadado: ${formatarCentavos(resumo.arrecadadoCents)}`,
			`• Despesas: ${formatarCentavos(resumo.despesasCents)}`,
			`• *Saldo: ${formatarCentavos(resumo.saldoCents)}*`,
			`(${resumo.totalMovimentacoes} movimentações confirmadas)`
		].join('\n');
		window.open(
			`https://wa.me/?text=${encodeURIComponent(texto)}`,
			'_blank',
			'noopener,noreferrer'
		);
	}
</script>

<svelte:head>
	<title>Financeiro · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<header class="cabecalho-tela">
			<h1>Financeiro</h1>
			<p class="sub">{ESCOPO_ROTULO[escopoVisibilidade]}</p>
		</header>

		{#if permissoes.podeGerenciarCategorias}
			<Abas itens={itensAba} bind:ativa={aba} rotuloLista="Seções do financeiro" />
		{/if}

		{#if erro}
			<Aviso tom="erro">{erro}</Aviso>
		{/if}
		{#if mensagem}
			<Aviso tom="sucesso">{mensagem}</Aviso>
		{/if}

		{#if carregando}
			<Esqueleto variante="lista" linhas={4} rotulo="Carregando livro-caixa" />
		{:else if aba === 'livro'}
			{#if permissoes.podeRevisar || permissoes.podeConfigurarAprovacao}
				<AprovacoesFila aoDecidir={carregarMovimentacoes} />
			{/if}
			<section class="painel-resumo" aria-label="Resumo financeiro">
				<CardKpi
					rotulo="Arrecadado"
					valor={formatarCentavos(resumo.arrecadadoCents)}
					tom="sucesso"
					icone="financeiro"
				/>
				<CardKpi rotulo="Despesas" valor={formatarCentavos(resumo.despesasCents)} />
				<CardKpi
					rotulo="Saldo"
					valor={formatarCentavos(resumo.saldoCents)}
					detalhe={resumo.saldoCents < 0
						? 'Saldo negativo'
						: resumo.saldoCents > 0
							? 'Saldo positivo'
							: 'Saldo zerado'}
					tom={resumo.saldoCents < 0 ? 'negativo' : resumo.saldoCents > 0 ? 'sucesso' : 'padrao'}
					destaque
					class={`destaque-saldo ${resumo.saldoCents < 0 ? 'saldo-negativo' : resumo.saldoCents > 0 ? 'saldo-positivo' : 'saldo-zerado'}`}
				/>
			</section>

			{#if resumo.pendentesAprovacaoCents > 0}
				<Aviso tom="aviso">
					Há {formatarCentavos(resumo.pendentesAprovacaoCents)} em despesas aguardando aprovação.
				</Aviso>
			{/if}

			{#if abrirLancamento}
				<section class="novo-lancamento surgir">
					<h2>{modoPedido ? 'Pedir reembolso ou despesa' : 'Novo lançamento'}</h2>
					{#if modoPedido}
						<p class="sub">
							Gastou algo pelo seu subgrupo? Peça aqui com o comprovante. O pedido passa pela
							aprovação e você é avisado da decisão.
						</p>
					{/if}
					<form
						class="form-bloco"
						onsubmit={(e) => {
							e.preventDefault();
							lancarMovimentacao();
						}}
					>
						<div class="grade-2">
							{#if !modoPedido}
								<div class="campo-select">
									<label for="tx-tipo">Tipo</label>
									<select
										id="tx-tipo"
										bind:value={formKind}
										onchange={() => {
											const primeira = categorias.find((c) => c.kind === formKind);
											formCategoryId = primeira?.id ?? '';
										}}
									>
										<option value="entrada">Entrada</option>
										<option value="saida">Saída / despesa</option>
									</select>
								</div>
							{/if}
							<div class="campo-select">
								<label for="tx-cat">Categoria</label>
								<select id="tx-cat" bind:value={formCategoryId}>
									{#each categoriasDoTipo as c (c.id)}
										<option value={c.id}>{c.name}</option>
									{/each}
								</select>
							</div>
						</div>

						{#if categoriasDoTipo.length === 0}
							<Aviso
								tom="aviso"
								titulo="Ainda não há categoria de {formKind === 'entrada' ? 'entrada' : 'saída'}"
							>
								{#if permissoes.podeGerenciarCategorias}
									Crie uma em "Categorias e regras" e volte aqui para lançar.
									<div class="acao-aviso">
										<Botao
											variante="secundario"
											tamanho="compacto"
											onclick={() => {
												abrirLancamento = false;
												aba = 'config';
											}}>Criar categoria</Botao
										>
									</div>
								{:else}
									Peça à liderança para criar uma em "Categorias e regras".
								{/if}
							</Aviso>
						{/if}

						<div class="grade-2">
							<Campo
								id="tx-valor"
								rotulo="Valor (R$)"
								ajuda="Ex.: 45,00"
								inputmode="text"
								bind:valor={formValorReais}
								obrigatorio
							/>
							<div class="campo-select">
								<label for="tx-metodo">Forma de pagamento</label>
								<select id="tx-metodo" bind:value={formMetodo}>
									<option value="pix">PIX</option>
									<option value="especie">Espécie</option>
									<option value="cartao">Cartão</option>
									<option value="transferencia">Transferência</option>
									<option value="outro">Outro</option>
								</select>
							</div>
						</div>

						<Campo id="tx-desc" rotulo="Descrição" bind:valor={formDescricao} obrigatorio />

						<div class="grade-2">
							{#if grupos.length > 0}
								<div class="campo-select">
									<label for="tx-grupo">Subgrupo (opcional)</label>
									<select id="tx-grupo" bind:value={formGroupId}>
										<option value="">Geral dos Eagles</option>
										{#each grupos as g (g.id)}
											<option value={g.id}>{g.name}</option>
										{/each}
									</select>
								</div>
							{/if}
							{#if eventos.length > 0}
								<div class="campo-select">
									<label for="tx-evento">Encontro (opcional)</label>
									<select id="tx-evento" bind:value={formEventId}>
										<option value="">Nenhum</option>
										{#each eventos as ev (ev.id)}
											<option value={ev.id}>{ev.title} — {dataCurta(ev.startsAt)}</option>
										{/each}
									</select>
								</div>
							{/if}
						</div>

						<div class="campo-comprovante">
							<label for="tx-comp-arquivo">Anexar comprovante (opcional)</label>
							<input
								id="tx-comp-arquivo"
								bind:this={inputComprovanteEl}
								type="file"
								accept="image/jpeg,image/png,image/webp,application/pdf"
								class="input-arquivo"
								disabled={enviandoComprovante || salvandoLancamento}
								onchange={aoSelecionarComprovante}
							/>
							<p class="ajuda-campo" aria-live="polite">
								{#if enviandoComprovante}
									Enviando comprovante…
								{:else}
									Foto (JPG, PNG ou WebP), ou PDF de até 3 MB.
								{/if}
							</p>
							{#if comprovanteAnexadoNome && formReceiptUrl.startsWith('/api/arquivos/')}
								<div class="arquivo-anexado">
									<span class="arquivo-nome">{comprovanteAnexadoNome}</span>
									<Botao variante="texto" onclick={removerComprovanteAnexado}>Remover</Botao>
								</div>
							{/if}
						</div>

						<Campo
							id="tx-comp"
							rotulo="Link do comprovante (opcional)"
							bind:valor={formReceiptUrl}
						/>

						<div class="acoes-linha">
							<Botao
								tipo="submit"
								carregando={salvandoLancamento}
								desabilitado={enviandoComprovante}
							>
								{modoPedido ? 'Enviar pedido' : 'Registrar movimentação'}
							</Botao>
							<Botao
								variante="texto"
								desabilitado={salvandoLancamento}
								onclick={() => (abrirLancamento = false)}
							>
								Cancelar
							</Botao>
						</div>
					</form>
				</section>
			{:else}
				<div class="acoes-linha">
					{#if podeAbrirLancamento}
						<Botao onclick={mostrarLancamento}>
							{modoPedido ? 'Pedir reembolso' : 'Novo lançamento'}
						</Botao>
					{/if}
					<Botao variante="secundario" onclick={compartilharPrestacaoWhatsapp}>
						Prestação no WhatsApp
					</Botao>
					<Botao variante="texto" onclick={exportarCsv}>Exportar CSV</Botao>
				</div>
			{/if}

			<section class="filtros-secao" aria-label="Filtros do livro-caixa">
				<div class="filtros">
					<div class="filtro-campo">
						<label for="filtro-de">De</label>
						<input
							id="filtro-de"
							type="date"
							bind:value={filtroDe}
							onchange={carregarMovimentacoes}
						/>
					</div>
					<div class="filtro-campo">
						<label for="filtro-ate">Até</label>
						<input
							id="filtro-ate"
							type="date"
							bind:value={filtroAte}
							onchange={carregarMovimentacoes}
						/>
					</div>
					<div class="filtro-campo">
						<label for="filtro-tipo">Tipo</label>
						<select id="filtro-tipo" bind:value={filtroTipo} onchange={carregarMovimentacoes}>
							<option value="">Todos</option>
							<option value="entrada">Entradas</option>
							<option value="saida">Saídas</option>
						</select>
					</div>
					{#if categorias.length > 0}
						<div class="filtro-campo">
							<label for="filtro-categoria">Categoria</label>
							<select
								id="filtro-categoria"
								bind:value={filtroCategoriaId}
								onchange={carregarMovimentacoes}
							>
								<option value="">Todas</option>
								{#each categorias as c (c.id)}
									<option value={c.id}>{c.name}</option>
								{/each}
							</select>
						</div>
					{/if}
					{#if escopoVisibilidade !== 'own' && responsaveis.length > 0}
						<div class="filtro-campo">
							<label for="filtro-responsavel">Responsável</label>
							<select
								id="filtro-responsavel"
								bind:value={filtroResponsavelId}
								onchange={carregarMovimentacoes}
							>
								<option value="">Todos</option>
								{#each responsaveis as r (r.id)}
									<option value={r.id}>{r.nome}</option>
								{/each}
							</select>
						</div>
					{/if}
					{#if eventos.length > 0}
						<div class="filtro-campo">
							<label for="filtro-evento">Evento</label>
							<select
								id="filtro-evento"
								bind:value={filtroEventoId}
								onchange={carregarMovimentacoes}
							>
								<option value="">Todos</option>
								{#each eventos as ev (ev.id)}
									<option value={ev.id}>{ev.title} — {dataCurta(ev.startsAt)}</option>
								{/each}
							</select>
						</div>
					{/if}
					{#if grupos.length > 0}
						<div class="filtro-campo">
							<label for="filtro-grupo">Subgrupo</label>
							<select id="filtro-grupo" bind:value={filtroGrupoId} onchange={carregarMovimentacoes}>
								<option value="">Todos</option>
								{#each grupos as g (g.id)}
									<option value={g.id}>{g.name}</option>
								{/each}
							</select>
						</div>
					{/if}
				</div>
				{#if temFiltroAtivo}
					<div class="filtros-acoes">
						<Botao variante="texto" onclick={limparFiltros}>Limpar filtros</Botao>
					</div>
				{/if}
			</section>

			{#if movimentacoes.length === 0}
				<Vazio
					aguia={temFiltroAtivo ? undefined : 'mergulho'}
					icone="financeiro"
					titulo="Nenhuma movimentação encontrada"
					texto={temFiltroAtivo
						? 'Nenhum lançamento bate com os filtros escolhidos.'
						: 'Os lançamentos registrados neste recorte aparecem aqui com histórico imutável.'}
				>
					{#if temFiltroAtivo}
						<Botao variante="secundario" onclick={limparFiltros}>Limpar filtros</Botao>
					{/if}
				</Vazio>
			{:else}
				<ul class="lista">
					{#each movimentacoes as m (m.id)}
						<li class="item">
							<div class="item-topo">
								<div class="item-info">
									<div class="badges">
										<BadgeStatus
											texto={m.kind === 'entrada' ? 'Entrada' : 'Saída'}
											tom={m.kind === 'entrada' ? 'sucesso' : 'marca'}
											ponto
											tamanho="compacto"
										/>
										<BadgeStatus texto={m.categoryName} tom="neutro" tamanho="compacto" />
										{#if m.reversesTransactionId}
											<BadgeStatus texto="Estorno" tom="aviso" tamanho="compacto" />
										{/if}
										{#if m.jaEstornada}
											<BadgeStatus texto="Estornada" tom="aviso" tamanho="compacto" />
										{/if}
										{#if m.status === 'pendente_aprovacao'}
											<BadgeStatus
												texto="Aguardando aprovação"
												tom="aviso"
												icone="relogio"
												tamanho="compacto"
											/>
										{:else if m.status === 'rejeitada'}
											<BadgeStatus texto="Rejeitada" tom="erro" tamanho="compacto" />
										{/if}
									</div>
									<strong>{m.description}</strong>
									<span class="meta">
										{new Date(m.occurredAt).toLocaleDateString('pt-BR')} ·
										{METODO_ROTULO[m.paymentMethod] ?? m.paymentMethod} · Resp.: {m.responsibleName}
										{#if m.groupName}
											· {m.groupName}{/if}
										{#if m.eventTitle}
											· {m.eventTitle}{/if}
									</span>
									{#if m.receiptUrl}
										{#if m.receiptUrl.startsWith('/api/arquivos/')}
											<button
												type="button"
												class="link-comp botao-comp"
												disabled={abrindoComprovanteId === m.id}
												aria-busy={abrindoComprovanteId === m.id || undefined}
												onclick={() => abrirComprovante(m.id, m.receiptUrl)}
											>
												{abrindoComprovanteId === m.id
													? 'Abrindo comprovante…'
													: 'Abrir comprovante'}
											</button>
										{:else}
											<a
												href={m.receiptUrl}
												target="_blank"
												rel="noopener noreferrer"
												class="link-comp"
											>
												Ver comprovante
											</a>
										{/if}
									{/if}
								</div>
								<strong class="valor-linha" class:positivo={m.kind === 'entrada'}>
									{m.kind === 'saida' ? '-' : '+'}{formatarCentavos(m.amountCents)}
								</strong>
							</div>

							{#if permissoes.podeEstornar && m.status === 'confirmada' && !m.reversesTransactionId && !m.jaEstornada}
								<div class="acoes-item">
									{#if permissoes.podeEstornar && m.status === 'confirmada' && !m.reversesTransactionId && !m.jaEstornada}
										<Botao
											variante="destrutivo"
											onclick={() => {
												estornandoId = estornandoId === m.id ? null : m.id;
												motivoEstorno = '';
											}}
										>
											Estornar
										</Botao>
									{/if}
								</div>
							{/if}

							{#if estornandoId === m.id}
								<form
									class="form-estorno surgir"
									onsubmit={(e) => {
										e.preventDefault();
										confirmarEstorno(m.id);
									}}
								>
									<p class="aviso-imutavel">
										O lançamento original permanece no histórico e um estorno equivalente será
										criado.
									</p>
									<Campo
										id={`motivo-${m.id}`}
										rotulo="Motivo do estorno"
										bind:valor={motivoEstorno}
										obrigatorio
									/>
									<div class="acoes-linha">
										<Botao tipo="submit" variante="destrutivo" carregando={salvandoEstorno}>
											Confirmar estorno
										</Botao>
										<Botao variante="texto" onclick={() => (estornandoId = null)}>Cancelar</Botao>
									</div>
								</form>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		{:else}
			<section class="form-bloco">
				<h2>Categorias configuráveis</h2>
				<ul class="lista">
					{#each categorias as c (c.id)}
						<li class="item">
							<div class="item-topo">
								<div class="item-info">
									<strong>{c.name}</strong>
									<span class="meta">
										{c.kind === 'entrada' ? 'Entrada' : 'Saída'} · #{c.slug}
										{#if c.isDonation}
											· Doação (sem mínimo){/if}
									</span>
								</div>
							</div>
						</li>
					{/each}
				</ul>

				<section class="subsecao">
					<h3>Nova categoria</h3>
					<form
						class="form-bloco"
						onsubmit={(e) => {
							e.preventDefault();
							criarCategoria();
						}}
					>
						<Campo id="cat-nome" rotulo="Nome" bind:valor={novaCatNome} obrigatorio />
						<Campo
							id="cat-slug"
							rotulo="Identificador (slug)"
							bind:valor={novaCatSlug}
							obrigatorio
						/>
						<div class="campo-select">
							<label for="cat-kind">Tipo</label>
							<select id="cat-kind" bind:value={novaCatKind}>
								<option value="entrada">Entrada</option>
								<option value="saida">Saída</option>
							</select>
						</div>
						{#if novaCatKind === 'entrada'}
							<label class="check-linha">
								<input type="checkbox" bind:checked={novaCatDoacao} />
								<span>É doação (nunca exige valor mínimo)</span>
							</label>
						{/if}
						<Botao tipo="submit" largura="cheia" carregando={salvandoCat}>Criar categoria</Botao>
					</form>
				</section>

				{#if categoriasEntradaNaoDoacao.length > 0}
					<section class="subsecao">
						<h3>Valor mínimo de contribuição</h3>
						{#if regras.length > 0}
							<ul class="lista">
								{#each regras as r (r.id)}
									<li class="item">
										<strong>{r.categoryName}</strong>
										<span class="meta">
											Mínimo: {formatarCentavos(r.minAmountCents)} ({r.period})
											{#if r.roleKey}
												· Papel: {r.roleKey}{/if}
										</span>
									</li>
								{/each}
							</ul>
						{/if}
						<form
							class="form-bloco"
							onsubmit={(e) => {
								e.preventDefault();
								criarRegra();
							}}
						>
							<div class="campo-select">
								<label for="regra-cat">Categoria</label>
								<select id="regra-cat" bind:value={regraCategoryId}>
									{#each categoriasEntradaNaoDoacao as c (c.id)}
										<option value={c.id}>{c.name}</option>
									{/each}
								</select>
							</div>
							<div class="grade-2">
								<div class="campo-select">
									<label for="regra-papel">Papel</label>
									<select id="regra-papel" bind:value={regraRoleKey}>
										<option value="membro">Membro</option>
										<option value="conselheiro">Conselheiro</option>
										<option value="lider">Líder</option>
										<option value="">Todos</option>
									</select>
								</div>
								<Campo
									id="regra-valor"
									rotulo="Valor mínimo (R$)"
									bind:valor={regraValorReais}
									obrigatorio
								/>
							</div>
							<Botao tipo="submit" largura="cheia" carregando={salvandoRegra}>Salvar regra</Botao>
						</form>
					</section>
				{/if}
			</section>
		{/if}
	</div>
</main>

<style>
	.sub {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.painel-resumo {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--esp-2);
	}

	.painel-resumo :global(.destaque-saldo) {
		grid-column: 1 / -1;
	}

	.painel-resumo :global(.saldo-positivo) {
		background: color-mix(in srgb, var(--cor-sucesso-suave) 55%, var(--cor-superficie));
		border-color: color-mix(in srgb, var(--cor-sucesso) 35%, var(--cor-linha));
	}

	.painel-resumo :global(.saldo-negativo) {
		background: color-mix(in srgb, var(--cor-erro-suave) 55%, var(--cor-superficie));
		border-color: color-mix(in srgb, var(--cor-erro) 38%, var(--cor-linha));
	}

	@media (min-width: 560px) {
		.painel-resumo {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}

		.painel-resumo :global(.destaque-saldo) {
			grid-column: auto;
		}
	}

	.valor-linha {
		font-family: var(--fonte-titulo);
		font-variant-numeric: tabular-nums;
	}

	.positivo {
		color: var(--cor-sucesso);
	}

	.filtros-secao {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.filtros {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		gap: var(--esp-2);
	}

	.filtro-campo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
		min-width: 0;
	}

	.filtro-campo label {
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.filtros input[type='date'] {
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		font-size: 16px;
		width: 100%;
		transition: border-color var(--transicao);
	}

	.filtros input[type='date']:focus-visible {
		border-color: var(--cor-foco);
		outline: 2px solid var(--cor-foco);
		outline-offset: 1px;
	}

	.filtros-acoes {
		display: flex;
		justify-content: flex-start;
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
		gap: var(--esp-2);
		padding: var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
	}

	.item-topo {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--esp-3);
	}

	.item-info {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}

	.valor-linha {
		flex: none;
		font-size: var(--texto-base);
		font-weight: 800;
	}

	.badges {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-1);
	}

	.meta {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.link-comp {
		display: inline-flex;
		align-items: center;
		min-height: var(--toque-min);
		padding: 0 var(--esp-2);
		margin-left: calc(var(--esp-2) * -1);
		border-radius: var(--raio-sm);
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-marca);
		text-decoration: underline;
		text-underline-offset: 2px;
		align-self: flex-start;
		transition:
			background-color var(--transicao),
			opacity var(--transicao),
			transform 90ms cubic-bezier(0.2, 0, 0.2, 1);
	}

	.link-comp:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	.botao-comp {
		background: transparent;
		border: none;
		cursor: pointer;
		font-family: inherit;
	}

	.botao-comp:active:not(:disabled) {
		transform: scale(0.97);
	}

	.botao-comp:disabled {
		opacity: 0.65;
		cursor: not-allowed;
	}

	@media (hover: hover) and (pointer: fine) {
		.link-comp:hover {
			background: var(--cor-marca-suave);
			opacity: 1;
		}
	}

	.campo-comprovante {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.campo-comprovante label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.input-arquivo {
		min-height: var(--toque-min);
		padding: var(--esp-1);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		font-size: var(--texto-sm);
		width: 100%;
		cursor: pointer;
		transition: border-color var(--transicao);
	}

	.input-arquivo::file-selector-button {
		min-height: 36px;
		padding: 0 var(--esp-3);
		margin-right: var(--esp-3);
		background: var(--cor-superficie-2);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio-sm);
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
	}

	.input-arquivo:focus-visible {
		border-color: var(--cor-foco);
		outline: 2px solid var(--cor-foco);
		outline-offset: 1px;
	}

	.input-arquivo:disabled {
		opacity: 0.65;
		cursor: not-allowed;
	}

	.ajuda-campo {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.arquivo-anexado {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
		padding: var(--esp-2) var(--esp-3);
		background: var(--cor-superficie-2);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
	}

	.arquivo-nome {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto);
		overflow-wrap: anywhere;
	}

	.acoes-item,
	.acoes-linha {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.acoes-item {
		padding-top: var(--esp-2);
		border-top: 1px solid var(--cor-linha);
	}

	.form-estorno,
	.form-bloco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.form-estorno {
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	.aviso-imutavel {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.novo-lancamento {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
	}

	.novo-lancamento .sub {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.subsecao {
		padding-top: var(--esp-4);
		border-top: 1px solid var(--cor-linha);
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.novo-lancamento h2,
	.subsecao h3 {
		font-size: var(--texto-lg);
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

	.grade-2 {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
		gap: var(--esp-3);
	}

	.check-linha {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		font-size: var(--texto-sm);
		cursor: pointer;
	}

	@media (prefers-reduced-motion: reduce) {
		.botao-comp:active:not(:disabled) {
			transform: none;
		}
	}

	.acao-aviso {
		margin-top: var(--esp-2);
	}
</style>
