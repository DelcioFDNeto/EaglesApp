<script lang="ts" module>
	import type {
		CategoriaFinanceira,
		ContaFinanceira,
		ContribuicoesDoMes
	} from '$shared/financeiro/tipos';
	import type { EventoResumo, GrupoResumo, PessoaResumo } from './cliente';

	type DadosFolha = {
		categorias: CategoriaFinanceira[];
		contas: ContaFinanceira[];
		pessoas: PessoaResumo[];
		contribuicoes: ContribuicoesDoMes | null;
		eventos: EventoResumo[];
		grupos: GrupoResumo[];
	};

	/**
	 * Os dados da última abertura, por sessão (a chave é o token: quem entra depois no
	 * mesmo aparelho não vê as listas de quem saiu). A folha abre com eles na hora e
	 * busca de novo por trás, para trazer conta, evento ou configuração novos.
	 */
	let guardados: { chave: string; dados: DadosFolha } | null = null;
</script>

<script lang="ts">
	import { tick, untrack } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Chips from '$ui/Chips.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Gaveta from '$ui/Gaveta.svelte';
	import Segmentos, { type OpcaoSegmento } from '$ui/Segmentos.svelte';
	import VistoDesenhado from '$ui/VistoDesenhado.svelte';
	import { api } from '$lib/api';
	import { LIMITE_ARQUIVO, reduzirFoto } from '$lib/imagem';
	import { toasts } from '$lib/toasts.svelte';
	import { contasDoMetodo } from '$shared/financeiro/contas';
	import { formatarCentavos, reaisParaCentavos } from '$shared/financeiro/dinheiro';
	import { diaDe, mesDe, rotuloMesCurto, somarMeses } from '$shared/financeiro/meses';
	import type { PermissoesFinanceiro } from '$shared/financeiro/tipos';
	import {
		buscarCategorias,
		buscarContas,
		buscarContribuicoes,
		buscarEventos,
		buscarGrupos,
		buscarPessoas,
		enviarComprovante,
		lancar
	} from './cliente';
	import {
		ehMensal,
		ehVendas,
		estadoInicial,
		metodosDoPedido,
		montarPedido,
		valorComMinimo,
		type ContextoFolha,
		type EstadoFolha,
		type MetodoFolha,
		type TipoFolha
	} from './formulario';

	let {
		aberta = $bindable(false),
		permissoes,
		inicial = undefined,
		aoSalvar = undefined
	}: {
		aberta?: boolean;
		permissoes: PermissoesFinanceiro;
		inicial?: Partial<EstadoFolha>;
		aoSalvar?: (r: { mensagem: string }) => void;
	} = $props();

	const DIA_MS = 86_400_000;
	const FALHA = 'Não foi possível concluir. Tente de novo.';
	const METODOS: { chave: MetodoFolha; rotulo: string }[] = [
		{ chave: 'pix', rotulo: 'Pix' },
		{ chave: 'especie', rotulo: 'Dinheiro' },
		{ chave: 'cartao', rotulo: 'Cartão' },
		{ chave: 'transferencia', rotulo: 'Transferência' }
	];
	const OPCOES_DATA = [
		{ chave: 'hoje', rotulo: 'Hoje' },
		{ chave: 'ontem', rotulo: 'Ontem' },
		{ chave: 'outra', rotulo: 'Outra data' }
	];
	const diaMes = new Intl.DateTimeFormat('pt-BR', {
		day: '2-digit',
		month: '2-digit',
		timeZone: 'America/Sao_Paulo'
	});

	/** Pedido de reembolso: quem não lança, mas pode pedir (só saída, sem conta). */
	const modoPedido = $derived(!permissoes.podeLancar && permissoes.podePedir);
	const titulo = $derived(modoPedido ? 'Pedir reembolso' : 'Novo lançamento');

	let dados = $state<DadosFolha | null>(null);
	let erroCarga = $state<string | null>(null);
	let agora = $state(new Date());
	const hoje = $derived(diaDe(agora));
	const ontem = $derived(diaDe(new Date(agora.getTime() - DIA_MS)));
	const mesAtual = $derived(mesDe(agora));

	const ctx: ContextoFolha = $derived({
		categoriaMensalId: dados?.contribuicoes?.config?.categoriaId ?? null,
		categoriaVendasId: dados?.categorias.find((c) => c.slug === 'vendas')?.id ?? null,
		hoje
	});

	let estado = $state<EstadoFolha>(
		estadoInicial({ categoriaMensalId: null, categoriaVendasId: null, hoje: diaDe(new Date()) })
	);
	let modoData = $state<string | null>('hoje');
	let erro = $state<string | null>(null);
	let salvando = $state(false);
	let enviandoComprovante = $state(false);
	/** Comprovantes enviados nesta sessão da folha que ainda não foram gravados em um lançamento. */
	let comprovantesNaoSalvos: string[] = [];
	/** A mensagem do último "Salvar e lançar outro" (a folha continua aberta). */
	let confirmacao = $state<string | null>(null);
	let inputComprovante: HTMLInputElement | undefined = $state();

	function descartarComprovante(url: string | null) {
		if (!url || !url.startsWith('/api/arquivos/')) return;
		if (!comprovantesNaoSalvos.includes(url)) return;
		comprovantesNaoSalvos = comprovantesNaoSalvos.filter((u) => u !== url);
		void api.delete(url).catch(() => {});
	}

	function descartarComprovantesNaoSalvos() {
		for (const url of comprovantesNaoSalvos) {
			void api.delete(url).catch(() => {});
		}
		comprovantesNaoSalvos = [];
	}

	// ---- Abertura ----------------------------------------------------------------

	let abertaAntes = false;
	$effect(() => {
		const estaAberta = aberta;
		if (estaAberta && !abertaAntes) untrack(abrir);
		else if (!estaAberta && abertaAntes) untrack(descartarComprovantesNaoSalvos);
		abertaAntes = estaAberta;
	});

	function abrir() {
		agora = new Date();
		erro = null;
		confirmacao = null;
		comprovantesNaoSalvos = [];
		estado = estadoInicial(ctx, { ...inicial, ...(modoPedido && { tipo: 'saida' as const }) });
		valorPreenchido = null;
		modoData = estado.data === hoje ? 'hoje' : estado.data === ontem ? 'ontem' : 'outra';
		void carregar();
	}

	function chaveDaSessao(): string {
		return (typeof localStorage !== 'undefined' && localStorage.getItem('eagles_token')) || '';
	}

	function ouVazio<T>(p: Promise<T[]>): Promise<T[]> {
		return p.catch(() => []);
	}

	async function buscarDados(podeLancar: boolean): Promise<DadosFolha> {
		const [categorias, contas, pessoas, contribuicoes, eventos, grupos] = await Promise.all([
			buscarCategorias(),
			ouVazio(buscarContas()),
			podeLancar ? ouVazio(buscarPessoas()) : Promise.resolve([]),
			podeLancar ? buscarContribuicoes().catch(() => null) : Promise.resolve(null),
			ouVazio(buscarEventos()),
			ouVazio(buscarGrupos())
		]);
		return { categorias, contas, pessoas, contribuicoes, eventos, grupos };
	}

	async function carregar() {
		const chave = chaveDaSessao();
		dados = guardados?.chave === chave ? guardados.dados : null;
		erroCarga = null;
		if (dados) aposCarregar();
		try {
			const novos = await buscarDados(permissoes.podeLancar);
			guardados = { chave, dados: novos };
			dados = novos;
			aposCarregar();
		} catch (e) {
			if (!dados) erroCarga = e instanceof Error ? e.message : FALHA;
		}
	}

	/** Aberta já com a pessoa (tela de Contribuições): o valor começa no mínimo dela. */
	function aposCarregar() {
		if (estado.pessoaId) preencherMinimo(estado.pessoaId);
	}

	// ---- Listas que dependem do que já foi escolhido -----------------------------

	const contasAtivas = $derived((dados?.contas ?? []).filter((c) => c.active));
	const opcoesTipo = $derived<OpcaoSegmento<TipoFolha>[]>([
		{ valor: 'entrada', rotulo: 'Entrada' },
		{ valor: 'saida', rotulo: 'Saída' },
		...(permissoes.podeLancar && contasAtivas.length >= 2
			? [{ valor: 'entre_contas' as const, rotulo: 'Entre contas' }]
			: [])
	]);
	const entreContas = $derived(estado.tipo === 'entre_contas');
	const mensal = $derived(ehMensal(estado, ctx));
	const vendas = $derived(ehVendas(estado, ctx));

	const categoriasDoTipo = $derived(
		(dados?.categorias ?? [])
			.filter((c) => c.active && c.kind === estado.tipo)
			.map((c) => ({ chave: c.id, rotulo: c.name }))
	);

	/** As contas entre as quais quem lança escolhe: as da primeira forma ambígua do pedido. */
	const contasParaEscolher = $derived.by(() => {
		if (modoPedido) return [];
		for (const metodo of metodosDoPedido(estado, ctx)) {
			const candidatas = contasDoMetodo(contasAtivas, metodo);
			if (candidatas.length > 1) return candidatas.map((c) => ({ chave: c.id, rotulo: c.name }));
		}
		return [];
	});

	const contribuintes = $derived(dados?.contribuicoes?.linhas ?? []);
	const linhaDaPessoa = $derived(contribuintes.find((l) => l.personId === estado.pessoaId) ?? null);
	const outrasPessoas = $derived.by(() => {
		const naLista = new Set(contribuintes.map((l) => l.personId));
		return (dados?.pessoas ?? []).filter((p) => !naLista.has(p.id));
	});

	const minimoCents = $derived(mensal ? (linhaDaPessoa?.minimoCents ?? null) : null);
	const valorCents = $derived(reaisParaCentavos(estado.valorTexto));
	const faltaCents = $derived(
		minimoCents !== null && valorCents !== null && valorCents < minimoCents
			? minimoCents - valorCents
			: null
	);
	const totalCents = $derived(
		mensal && valorCents !== null && estado.meses.length > 1
			? valorCents * estado.meses.length
			: null
	);

	/** Os meses em aberto da pessoa, o atual e até 12 à frente (sem passar do fim dela). */
	const opcoesMeses = $derived.by(() => {
		const fim = linhaDaPessoa?.fim ?? null;
		const meses = new Set<string>([...(linhaDaPessoa?.mesesEmAberto ?? []), ...estado.meses]);
		for (let i = 0; i <= 12; i++) {
			const m = somarMeses(mesAtual, i);
			if (i > 0 && fim !== null && m > fim) break;
			meses.add(m);
		}
		return [...meses].sort().map((m) => ({ chave: m, rotulo: rotuloMesCurto(m) }));
	});

	/** Eventos de 120 dias atrás a 30 à frente, do mais novo para o mais antigo. */
	const eventosDaLista = $derived.by(() => {
		const de = agora.getTime() - 120 * DIA_MS;
		const ate = agora.getTime() + 30 * DIA_MS;
		return (dados?.eventos ?? [])
			.filter((e) => {
				const t = Date.parse(e.startsAt);
				return (t >= de && t <= ate) || e.id === estado.eventoId;
			})
			.sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
	});

	// ---- Escolhas ----------------------------------------------------------------

	function trocarTipo() {
		if (estado.tipo !== 'saida' && estado.comprovanteUrl) {
			descartarComprovante(estado.comprovanteUrl);
			estado.comprovanteUrl = null;
		}
		estado.categoriaId = null;
		estado.contaId = null;
		erro = null;
	}

	/** O valor que a própria folha pôs no Valor (o mínimo de quem pagou), se ainda está lá. */
	let valorPreenchido: string | null = null;

	function preencherMinimo(pessoaId: string | null) {
		const minimo = pessoaId
			? contribuintes.find((l) => l.personId === pessoaId)?.minimoCents
			: null;
		const r = valorComMinimo(estado.valorTexto, valorPreenchido, minimo);
		estado.valorTexto = r.valorTexto;
		valorPreenchido = r.preenchido;
	}

	function escolherPessoa(id: string | null) {
		estado.pessoaId = id;
		preencherMinimo(id);
	}

	function escolherData(opcao: string | null) {
		if (!opcao) return;
		modoData = opcao;
		if (opcao === 'hoje') estado.data = hoje;
		else if (opcao === 'ontem') estado.data = ontem;
	}

	async function anexar(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const arquivo = input.files?.[0];
		input.value = '';
		if (!arquivo) return;
		erro = null;
		enviandoComprovante = true;
		try {
			const foto = await reduzirFoto(arquivo);
			if (foto.size > LIMITE_ARQUIVO) {
				erro = 'O comprovante deve ter no máximo 3 MB.';
				return;
			}
			const url = await enviarComprovante(foto);
			if (estado.comprovanteUrl && estado.comprovanteUrl !== url) {
				descartarComprovante(estado.comprovanteUrl);
			}
			comprovantesNaoSalvos = [...comprovantesNaoSalvos, url];
			estado.comprovanteUrl = url;
		} catch (falha) {
			erro = falha instanceof Error ? falha.message : 'Não foi possível enviar o comprovante.';
		} finally {
			enviandoComprovante = false;
		}
	}

	async function atualizarContribuicoes() {
		try {
			const contribuicoes = await buscarContribuicoes();
			if (!dados) return;
			dados = { ...dados, contribuicoes };
			if (guardados) guardados = { chave: guardados.chave, dados };
		} catch {
			// A lista volta certa na próxima abertura.
		}
	}

	async function salvar(outro: boolean) {
		if (salvando || enviandoComprovante) return;
		erro = null;
		confirmacao = null;
		// A conta escolhida só vale enquanto a escolha está na tela.
		const contaNaTela = contasParaEscolher.some((c) => c.chave === estado.contaId);
		const pedido = montarPedido({ ...estado, contaId: contaNaTela ? estado.contaId : null }, ctx);
		if (!pedido.ok) {
			erro = pedido.erro;
			return;
		}
		salvando = true;
		try {
			const r = await lancar(pedido.rota, pedido.corpo);
			// O comprovante usado já pertence à movimentação; qualquer outro sobrando sai.
			const usado = estado.tipo === 'saida' ? estado.comprovanteUrl : null;
			comprovantesNaoSalvos = comprovantesNaoSalvos.filter((u) => u !== usado);
			descartarComprovantesNaoSalvos();
			toasts.sucesso(r.mensagem);
			aoSalvar?.(r);
			if (mensal) void atualizarContribuicoes();
			if (!outro) {
				aberta = false;
				return;
			}
			const { tipo, categoriaId, data, eventoId } = estado;
			const eraVenda = vendas;
			estado = estadoInicial(ctx, { tipo, categoriaId, data, eventoId });
			valorPreenchido = null;
			confirmacao = r.mensagem;
			await tick();
			document.getElementById(eraVenda ? 'folha-pix' : 'folha-valor')?.focus();
		} catch (falha) {
			erro = falha instanceof Error ? falha.message : FALHA;
		} finally {
			salvando = false;
		}
	}
</script>

<Gaveta bind:aberta {titulo}>
	{#if erroCarga}
		<div class="carga-falhou">
			<p role="alert">{erroCarga}</p>
			<Botao variante="secundario" onclick={() => carregar()}>Tentar de novo</Botao>
		</div>
	{:else if !dados}
		<Esqueleto linhas={6} rotulo="Carregando a folha" />
	{:else}
		<form
			class="folha"
			novalidate
			onsubmit={(e) => {
				e.preventDefault();
				void salvar(false);
			}}
		>
			{#if !modoPedido}
				<Segmentos
					rotuloGrupo="Tipo"
					papel="radiogroup"
					opcoes={opcoesTipo}
					bind:valor={estado.tipo}
					aoTrocar={trocarTipo}
				/>
			{/if}

			{#if !vendas}
				<Campo
					id="folha-valor"
					rotulo="Valor"
					inputmode="decimal"
					placeholder="0,00"
					autocomplete="off"
					bind:valor={estado.valorTexto}
				/>
			{/if}

			{#if entreContas}
				<div class="dupla">
					<div class="campo-select">
						<label for="folha-de">De</label>
						<select
							id="folha-de"
							bind:value={() => estado.deContaId ?? '', (v) => (estado.deContaId = v || null)}
						>
							<option value="">Escolha a conta</option>
							{#each contasAtivas as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
						</select>
					</div>
					<div class="campo-select">
						<label for="folha-para">Para</label>
						<select
							id="folha-para"
							bind:value={() => estado.paraContaId ?? '', (v) => (estado.paraContaId = v || null)}
						>
							<option value="">Escolha a conta</option>
							{#each contasAtivas as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
						</select>
					</div>
				</div>
			{:else}
				<Chips
					id="folha-categoria"
					rotulo="Categoria"
					opcoes={categoriasDoTipo}
					bind:selecionada={estado.categoriaId}
				/>

				{#if mensal}
					<div class="campo-select">
						<label for="folha-pessoa">Quem pagou</label>
						<select
							id="folha-pessoa"
							bind:value={() => estado.pessoaId ?? '', (v) => escolherPessoa(v || null)}
						>
							<option value="">Escolha a pessoa</option>
							{#if contribuintes.length > 0}
								<optgroup label="Contribuintes">
									{#each contribuintes as l (l.personId)}
										<option value={l.personId}>{l.nome}</option>
									{/each}
								</optgroup>
							{/if}
							{#if outrasPessoas.length > 0}
								<optgroup label="Outras pessoas">
									{#each outrasPessoas as p (p.id)}<option value={p.id}>{p.nome}</option>{/each}
								</optgroup>
							{/if}
						</select>
					</div>
					<Chips
						id="folha-meses"
						rotulo="Mês"
						multiplo
						opcoes={opcoesMeses}
						bind:selecionadas={() => [...estado.meses], (v) => (estado.meses = v)}
					/>
					{#if faltaCents !== null || totalCents !== null}
						<div class="avisos-valor" aria-live="polite">
							{#if faltaCents !== null}
								<p class="falta">Fica faltando {formatarCentavos(faltaCents)}.</p>
							{/if}
							{#if totalCents !== null}
								<p class="total">Total: {formatarCentavos(totalCents)}</p>
							{/if}
						</div>
					{/if}
				{/if}

				{#if vendas}
					<div class="dupla">
						<Campo
							id="folha-pix"
							rotulo="Pix"
							inputmode="decimal"
							placeholder="0,00"
							autocomplete="off"
							bind:valor={estado.pixTexto}
						/>
						<Campo
							id="folha-dinheiro"
							rotulo="Dinheiro"
							inputmode="decimal"
							placeholder="0,00"
							autocomplete="off"
							bind:valor={estado.dinheiroTexto}
						/>
					</div>
				{:else}
					<Chips
						id="folha-metodo"
						rotulo="Como"
						podeLimpar={false}
						opcoes={METODOS}
						bind:selecionada={
							() => estado.metodo,
							(v) => {
								if (v) estado.metodo = v as MetodoFolha;
							}
						}
					/>
				{/if}

				{#if contasParaEscolher.length > 0}
					<Chips
						id="folha-conta"
						rotulo="Conta"
						opcoes={contasParaEscolher}
						bind:selecionada={estado.contaId}
					/>
				{/if}

				{#if vendas || estado.tipo === 'saida'}
					<div class="campo-select">
						<label for="folha-evento">Evento</label>
						<select
							id="folha-evento"
							bind:value={() => estado.eventoId ?? '', (v) => (estado.eventoId = v || null)}
						>
							<option value="">Sem evento</option>
							{#each eventosDaLista as e (e.id)}
								<option value={e.id}>{e.title} · {diaMes.format(new Date(e.startsAt))}</option>
							{/each}
						</select>
					</div>
				{/if}

				{#if estado.tipo === 'saida'}
					<div class="comprovante">
						{#if estado.comprovanteUrl}
							<p class="anexado" role="status" aria-live="polite">
								<VistoDesenhado tamanho={18} />
								<span>Comprovante anexado</span>
								<button
									type="button"
									class="remover"
									onclick={() => {
										descartarComprovante(estado.comprovanteUrl);
										estado.comprovanteUrl = null;
									}}
								>
									Remover
								</button>
							</p>
						{:else}
							<Botao
								variante="secundario"
								tamanho="compacto"
								carregando={enviandoComprovante}
								onclick={() => inputComprovante?.click()}
							>
								Anexar comprovante
							</Botao>
							<!-- Sem `capture`: o celular oferece câmera e galeria. -->
							<input
								bind:this={inputComprovante}
								type="file"
								accept="image/*"
								hidden
								onchange={anexar}
							/>
						{/if}
					</div>
				{/if}
			{/if}

			<Chips
				id="folha-data"
				rotulo="Data"
				podeLimpar={false}
				opcoes={OPCOES_DATA}
				bind:selecionada={() => modoData, escolherData}
			/>
			{#if modoData === 'outra'}
				<Campo
					id="folha-data-outra"
					rotulo="Data do lançamento"
					tipo="date"
					max={hoje}
					bind:valor={estado.data}
				/>
			{/if}

			<details class="mais">
				<summary>Mais detalhes</summary>
				<div class="mais-corpo">
					{#if !entreContas && (dados.grupos.length > 0 || estado.grupoId)}
						<div class="campo-select">
							<label for="folha-grupo">Subgrupo</label>
							<select
								id="folha-grupo"
								bind:value={() => estado.grupoId ?? '', (v) => (estado.grupoId = v || null)}
							>
								<option value="">Sem subgrupo</option>
								{#each dados.grupos as g (g.id)}<option value={g.id}>{g.name}</option>{/each}
							</select>
						</div>
					{/if}
					<Campo
						id="folha-descricao"
						rotulo="Descrição"
						placeholder="Em branco, o app escreve"
						maxlength={400}
						bind:valor={estado.descricao}
					/>
				</div>
			</details>

			{#if confirmacao}
				<p class="confirmacao surgir" role="status" aria-live="polite">
					<VistoDesenhado tamanho={18} />
					{confirmacao}
				</p>
			{/if}
			{#if erro}
				<p class="erro" role="alert">{erro}</p>
			{/if}

			<div class="acoes">
				<Botao
					tipo="submit"
					largura="cheia"
					carregando={salvando}
					desabilitado={enviandoComprovante}
				>
					Salvar
				</Botao>
				<Botao
					variante="secundario"
					largura="cheia"
					desabilitado={salvando || enviandoComprovante}
					onclick={() => salvar(true)}
				>
					Salvar e lançar outro
				</Botao>
			</div>
		</form>
	{/if}
</Gaveta>

<style>
	.folha {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.dupla {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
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

	.avisos-valor {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-1) var(--esp-4);
		margin-top: calc(-1 * var(--esp-2));
		font-size: var(--texto-sm);
	}

	.falta {
		color: var(--cor-aviso);
		font-weight: 600;
	}

	.total {
		color: var(--cor-texto-2);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	.comprovante {
		display: flex;
	}

	.anexado {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
		font-weight: 600;
	}

	.remover {
		min-height: var(--toque-min);
		padding: 0 var(--esp-2);
		border: 0;
		background: transparent;
		color: var(--cor-marca);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.mais summary {
		min-height: var(--toque-min);
		display: flex;
		align-items: center;
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
		cursor: pointer;
	}

	.mais-corpo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding-top: var(--esp-2);
	}

	.confirmacao {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto);
	}

	.erro {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-erro);
	}

	.acoes {
		display: grid;
		gap: var(--esp-2);
		position: sticky;
		bottom: calc(-1 * var(--esp-4));
		margin: 0 calc(-1 * var(--esp-4)) calc(-1 * var(--esp-4));
		padding: var(--esp-3) var(--esp-4) var(--esp-4);
		background: var(--cor-superficie-elevada);
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.carga-falhou {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--esp-3);
	}
</style>
