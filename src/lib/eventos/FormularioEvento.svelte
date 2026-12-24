<script lang="ts">
	import { tick } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Icone from '$ui/Icone.svelte';
	import { api } from '$lib/api';
	import { toasts } from '$lib/toasts.svelte';
	import {
		deInputLocal,
		duracaoEmMinutos,
		gerarChave,
		linkFicouParaTras,
		paraApi,
		resumoDasOpcoes,
		somarMinutosLocal,
		validar,
		type DadosFormulario,
		type ErrosFormulario,
		type Repeticao
	} from './formulario';
	import {
		MAX_LOCAL_URL,
		extrairLocalDeUrlMaps,
		formatarCep,
		normalizarCep,
		urlAbrirNoMapa
	} from '$shared/local-evento';
	import { NOME_DO_ASSISTENTE } from '$shared/assistente';
	import { feriadosDoDia } from '$shared/feriados';
	import { mudouLocal } from '$shared/recados-do-encontro';
	import { opcaoConfirma } from '$shared/rsvp';
	import LinhaFeriado from './LinhaFeriado.svelte';

	export type OpcoesFormulario = {
		podeSemGrupo: boolean;
		/** `usaCategorias`: o tipo já organiza funções por categoria fixa (ex.: PG). */
		tipos: Array<{ id: string; name: string; slug?: string; usaCategorias?: boolean }>;
		grupos: Array<{ id: string; name: string }>;
		pessoas: Array<{ id: string; nome: string }>;
		locaisRecentes?: Array<{ local: string; localUrl: string | null }>;
		iaAtiva?: boolean;
	};

	let {
		modo,
		inicial,
		opcoes,
		chavesComResposta = [],
		salvando = false,
		erroServidor = undefined,
		voltarHref,
		serie = null,
		avisaMudancas = false,
		onsalvar
	}: {
		modo: 'criar' | 'editar';
		inicial: DadosFormulario;
		opcoes: OpcoesFormulario;
		/** Opções de resposta que já têm respostas: o rótulo muda, mas não saem. */
		chavesComResposta?: string[];
		salvando?: boolean;
		erroServidor?: string;
		voltarHref: string;
		/** Editando uma ocorrência de série (Onda 4): oferece "esta e as próximas". */
		serie?: { frequenciaRotulo: string; proximas: number } | null;
		/** Editando: mudar o início ou o local avisa as pessoas, e a tela diz antes de salvar. */
		avisaMudancas?: boolean;
		onsalvar: (corpo: Record<string, unknown>) => void;
	} = $props();

	// Repetição (Onda 4) — só na criação.
	let repetir = $state<Repeticao>('nao');
	let repetirAte = $state('');
	// Escopo da edição de uma ocorrência de série.
	let escopo = $state<'ocorrencia' | 'futuras'>('ocorrencia');

	// O formulário é montado uma vez com os dados já carregados; daí em diante
	// o estado é dele. (A página só o renderiza depois de ter `inicial`.)
	function copiaInicial(): DadosFormulario {
		// Cada opção chega com o "conta como vou" já resolvido, para a caixa mostrar o real.
		return {
			...inicial,
			locationUrl: inicial.locationUrl ?? '',
			rsvpOptions: inicial.rsvpOptions.map((o) => ({ ...o, confirma: opcaoConfirma(o) }))
		};
	}

	/**
	 * Obrigatório e sem o que o app sugerir: fica à vista. Decide-se só ao abrir, para o campo não
	 * mudar de lugar depois de preenchido.
	 */
	function obrigatoriosSemSugestao() {
		return { tipo: !inicial.eventTypeId, subgrupo: !opcoes.podeSemGrupo && !inicial.groupId };
	}

	let dados = $state<DadosFormulario>(copiaInicial());
	const aVista = obrigatoriosSemSugestao();
	let maisAberto = $state(false);
	let maisEl: HTMLDetailsElement | undefined = $state();
	const resumo = $derived(
		resumoDasOpcoes(dados, {
			tipos: opcoes.tipos,
			grupos: opcoes.grupos,
			pessoas: opcoes.pessoas,
			aVista,
			repetir: modo === 'criar' ? repetir : undefined,
			repetirAte
		})
	);
	const tipoAtual = $derived(opcoes.tipos.find((t) => t.id === dados.eventTypeId));
	// Tipo com categorias (ex.: PG): usado para orientar que o responsável geral é opcional.
	const tipoUsaCategorias = $derived(tipoAtual?.usaCategorias === true);
	let erros = $state<ErrosFormulario>({});
	let novaOpcao = $state('');
	let formEl: HTMLFormElement | undefined = $state();

	// Local: busca por CEP + extração automática do link do Google Maps.
	let cep = $state('');
	let buscandoCep = $state(false);
	let erroCep = $state<string | undefined>(undefined);
	let statusLocal = $state<string | undefined>(undefined);
	let statusMapa = $state<string | undefined>(undefined);
	let recadoLocalEl: HTMLElement | undefined = $state();

	/** O endereço e o link que chegaram juntos: do evento ou de um local recente. */
	let lugar = $state({ location: dados.location, locationUrl: dados.locationUrl });
	const linkAntigo = $derived(linkFicouParaTras(lugar, dados));
	const recadoLocal = $derived(
		linkAntigo
			? 'O link do mapa não mudou. Se o encontro é em outro lugar, tire o link.'
			: statusLocal
	);

	const urlMapaPreview = $derived(urlAbrirNoMapa(dados.location, dados.locationUrl));

	// IA para sugestão variada de descrição.
	type TomIa = 'acolhedor' | 'animado' | 'direto';
	const TONS_IA: ReadonlyArray<{ valor: TomIa; rotulo: string }> = [
		{ valor: 'acolhedor', rotulo: 'Acolhedor' },
		{ valor: 'animado', rotulo: 'Animado' },
		{ valor: 'direto', rotulo: 'Direto' }
	];
	let tomDescricao = $state<TomIa>('acolhedor');
	let gerandoDescricao = $state(false);
	let variacaoDescricao = $state(0);
	let anterioresDescricao = $state<string[]>([]);
	let erroIaDescricao = $state<string | undefined>(undefined);

	const ATALHOS_DURACAO: ReadonlyArray<{ rotulo: string; minutos: number }> = [
		{ rotulo: '+1h30', minutos: 90 },
		{ rotulo: '+2h', minutos: 120 },
		{ rotulo: '+3h', minutos: 180 }
	];

	/** Quanto o encontro dura. Só muda com o término, e é o que o leva junto com o começo. */
	let duracao = duracaoEmMinutos(dados.inicio, dados.fim);

	function mudarInicio(inicio: string) {
		dados.inicio = inicio;
		// Enquanto a data é digitada, o campo passa por vazio: o término espera.
		if (inicio && duracao !== null) dados.fim = somarMinutosLocal(inicio, duracao);
	}

	function mudarFim(fim: string) {
		dados.fim = fim;
		duracao = duracaoEmMinutos(dados.inicio, fim);
		erros.fim = undefined;
	}

	function aplicarDuracao(minutos: number) {
		if (dados.inicio) mudarFim(somarMinutosLocal(dados.inicio, minutos));
	}

	function mudarLocal(local: string) {
		dados.location = local;
		statusLocal = undefined;
	}

	function aplicarLocalRecente(item: { local: string; localUrl: string | null }) {
		mudarLocal(item.local);
		dados.locationUrl = item.localUrl ?? '';
		lugar = { location: dados.location, locationUrl: dados.locationUrl };
		erros.locationUrl = undefined;
		erroCep = undefined;
		statusMapa = undefined;
	}

	async function tirarLink() {
		dados.locationUrl = '';
		erros.locationUrl = undefined;
		statusMapa = undefined;
		statusLocal = 'Link do mapa tirado.';
		await tick();
		recadoLocalEl?.focus();
	}

	function aoDigitarCep(e: Event) {
		const el = e.currentTarget as HTMLInputElement;
		cep = formatarCep(el.value);
		erroCep = undefined;
		if (normalizarCep(cep).length === 8) {
			void buscarCep();
		}
	}

	async function buscarCep() {
		const digitos = normalizarCep(cep);
		erroCep = undefined;
		if (digitos.length !== 8) {
			erroCep = 'Informe um CEP com 8 dígitos.';
			return;
		}
		buscandoCep = true;
		try {
			const res = await api.get(`/api/eventos/cep/${digitos}`);
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erroCep = d.erro ?? 'Não foi possível consultar o CEP.';
				return;
			}
			dados.location = d.formatado;
			statusLocal = 'Endereço preenchido. Acrescente o número ou uma referência.';
			await tick();
			document.getElementById('local')?.focus();
		} catch {
			erroCep = 'Sem conexão para consultar o CEP. Preencha o local manualmente.';
		} finally {
			buscandoCep = false;
		}
	}

	function aoMudarUrlMapa() {
		erros.locationUrl = undefined;
		statusMapa = undefined;
		const url = dados.locationUrl?.trim() ?? '';
		if (!url) return;
		if (!dados.location.trim()) {
			const extraido = extrairLocalDeUrlMaps(url);
			if (extraido) {
				dados.location = extraido;
				statusMapa = 'O Local também foi preenchido, com o endereço do link.';
			}
		}
	}

	async function sugerirDescricaoComIa() {
		erroIaDescricao = undefined;
		const tituloBase = dados.title.trim() || tipoAtual?.name?.trim() || 'Nosso encontro';
		gerandoDescricao = true;
		try {
			const anterior = dados.description.trim() || null;
			const res = await api.post('/api/eventos/ia-texto', {
				tipo: 'descricao',
				titulo: tituloBase,
				tipoEvento: tipoAtual?.name ?? null,
				ehPg: tipoAtual?.slug === 'pg',
				inicio: deInputLocal(dados.inicio),
				local: dados.location.trim() || null,
				localUrl: dados.locationUrl?.trim() || null,
				textoAnterior: anterior,
				anteriores: anterioresDescricao.slice(-5),
				tom: tomDescricao,
				variacao: variacaoDescricao
			});
			const d = await res.json().catch(() => ({}));
			if (!res.ok || !d.texto) {
				erroIaDescricao =
					d.erro ?? `O ${NOME_DO_ASSISTENTE} não conseguiu escrever agora. Tente de novo.`;
				return;
			}
			if (anterior && !anterioresDescricao.includes(anterior)) {
				anterioresDescricao = [...anterioresDescricao.slice(-5), anterior];
			}
			dados.description = d.texto;
			anterioresDescricao = [...anterioresDescricao.slice(-5), d.texto];
			variacaoDescricao += 1;
			if (d.aviso) toasts.info(d.aviso);
		} catch {
			erroIaDescricao = `Sem conexão. O ${NOME_DO_ASSISTENTE} não conseguiu escrever agora.`;
		} finally {
			gerandoDescricao = false;
		}
	}

	/** A mesma regra do servidor: início ou local de encontro que ainda vai acontecer. */
	const vaiAvisar = $derived.by(() => {
		if (!avisaMudancas) return false;
		const mudou =
			dados.inicio !== inicial.inicio ||
			mudouLocal(
				{ local: inicial.location, mapa: inicial.locationUrl ?? null },
				{ local: dados.location, mapa: dados.locationUrl ?? null }
			);
		const inicio = deInputLocal(dados.inicio);
		return mudou && (escopo === 'futuras' || (inicio !== null && new Date(inicio) > new Date()));
	});

	const comResposta = $derived(new Set(chavesComResposta));
	let buscaPublico = $state('');

	const semAcento = (t: string) =>
		t
			.normalize('NFD')
			.replace(/[\u0300-\u036f]/g, '')
			.toLowerCase();

	const pessoasPublico = $derived(
		buscaPublico.trim()
			? opcoes.pessoas.filter((p) => semAcento(p.nome).includes(semAcento(buscaPublico.trim())))
			: opcoes.pessoas
	);

	function alternarAlvo(lista: string[], id: string): string[] {
		erros.audience = undefined;
		return lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id];
	}

	function limparAlvos(escopo: 'all' | 'groups' | 'people') {
		if (escopo === 'all') {
			dados.audienceGroupIds = [];
			dados.audiencePersonIds = [];
		}
		erros.audience = undefined;
	}

	let grupoAnterior = $state(dados.groupId);

	/**
	 * O PG anfitrião é o padrão do público ao criar um evento: um encontro de
	 * PG não deve nascer aberto para a equipe inteira. Quem quiser ampliar
	 * escolhe “Toda a equipe” logo abaixo.
	 */
	function aoMudarGrupo() {
		if (modo === 'criar') {
			if (dados.groupId && dados.audienceScope === 'all') {
				dados.audienceScope = 'groups';
				dados.audienceGroupIds = [dados.groupId];
				erros.audience = undefined;
			} else if (
				!dados.groupId &&
				dados.audienceScope === 'groups' &&
				dados.audienceGroupIds.length === 1 &&
				dados.audienceGroupIds[0] === grupoAnterior
			) {
				dados.audienceScope = 'all';
				dados.audienceGroupIds = [];
			}
		}
		grupoAnterior = dados.groupId;
	}

	function adicionarOpcao() {
		const rotulo = novaOpcao.trim();
		if (!rotulo) return;
		const chave = gerarChave(
			rotulo,
			dados.rsvpOptions.map((o) => o.key)
		);
		dados.rsvpOptions.push({ key: chave, label: rotulo, confirma: opcaoConfirma({ key: chave }) });
		novaOpcao = '';
	}

	function removerOpcao(chave: string) {
		dados.rsvpOptions = dados.rsvpOptions.filter((o) => o.key !== chave);
	}

	/** A opção que o erro aponta: sem texto, ou igual a uma de cima. */
	function opcaoComErro(i: number): boolean {
		if (!erros.rsvpOptions) return false;
		const rotulos = dados.rsvpOptions.map((o) => o.label.trim().toLowerCase());
		return !rotulos[i] || rotulos.indexOf(rotulos[i]) < i;
	}

	/** Abre "Mais opções" se há erro lá dentro e leva ao primeiro campo a corrigir. */
	async function irParaOErro() {
		// A busca por CEP é uma ajuda: se ela falhou, não é o que impede de salvar.
		const comErro = '[aria-invalid="true"]:not(#cep-local), .com-erro input:checked';
		await tick();
		if (maisEl?.querySelector(comErro)) maisAberto = true;
		await tick();
		formEl?.querySelector<HTMLElement>(comErro)?.focus();
	}

	async function enviar(e: SubmitEvent) {
		e.preventDefault();
		erros = validar(dados, { podeSemGrupo: opcoes.podeSemGrupo });
		if (Object.keys(erros).length > 0) {
			await irParaOErro();
			return;
		}
		const corpo = paraApi(dados, modo);
		if (modo === 'criar' && repetir !== 'nao') {
			corpo.recorrencia = { frequencia: repetir, ate: repetirAte || null };
		}
		if (modo === 'editar' && serie) corpo.escopo = escopo;
		onsalvar(corpo);
	}
</script>

{#snippet campoTipo()}
	<div class="campo-select">
		<label for="tipo">Tipo <span class="obrigatorio" aria-hidden="true">*</span></label>
		<select
			id="tipo"
			bind:value={dados.eventTypeId}
			aria-required="true"
			aria-invalid={erros.eventTypeId ? 'true' : undefined}
			aria-describedby={erros.eventTypeId ? 'tipo-erro' : undefined}
		>
			<option value="" disabled>Escolha o tipo</option>
			{#each opcoes.tipos as t (t.id)}
				<option value={t.id}>{t.name}</option>
			{/each}
		</select>
		{#if erros.eventTypeId}<p id="tipo-erro" class="erro" role="alert">{erros.eventTypeId}</p>{/if}
		{#if opcoes.tipos.length === 0}
			<p class="ajuda">
				Ainda não há tipos de evento. <a href="/eventos/tipos">Cadastre o primeiro</a>.
			</p>
		{/if}
	</div>
{/snippet}

{#snippet campoSubgrupo()}
	<div class="campo-select">
		<label for="grupo">
			Subgrupo
			{#if !opcoes.podeSemGrupo}<span class="obrigatorio" aria-hidden="true">*</span>{/if}
		</label>
		<select
			id="grupo"
			bind:value={dados.groupId}
			onchange={aoMudarGrupo}
			aria-required={!opcoes.podeSemGrupo || undefined}
			aria-invalid={erros.groupId ? 'true' : undefined}
			aria-describedby={erros.groupId ? 'grupo-erro' : 'grupo-ajuda'}
		>
			{#if opcoes.podeSemGrupo}
				<option value="">Equipe toda (sem subgrupo)</option>
			{:else}
				<option value="" disabled>Escolha o subgrupo</option>
			{/if}
			{#each opcoes.grupos as g (g.id)}
				<option value={g.id}>{g.name}</option>
			{/each}
		</select>
		{#if erros.groupId}
			<p id="grupo-erro" class="erro" role="alert">{erros.groupId}</p>
		{:else}
			<p id="grupo-ajuda" class="ajuda">
				Onde o evento acontece. Não é o público-alvo: quem pode ver e responder fica em
				“Público-alvo”.
			</p>
		{/if}
	</div>
{/snippet}

<form bind:this={formEl} class="formulario" onsubmit={enviar} novalidate>
	{#if erroServidor}
		<Aviso tom="erro">{erroServidor}</Aviso>
	{/if}

	<Campo
		id="titulo"
		rotulo="Nome do evento"
		bind:valor={dados.title}
		erro={erros.title}
		obrigatorio
		maxlength="200"
		placeholder="Ex.: PG de quinta-feira"
	/>

	{#if aVista.tipo}
		{@render campoTipo()}
	{/if}
	{#if aVista.subgrupo}
		{@render campoSubgrupo()}
	{/if}

	<div>
		<Campo
			id="inicio"
			tipo="datetime-local"
			rotulo="Começa"
			bind:valor={() => dados.inicio, mudarInicio}
			erro={erros.inicio}
			obrigatorio
		/>
		<div role="status">
			{#each feriadosDoDia(dados.inicio.slice(0, 10)) as f (f.nome)}
				<div class="feriado"><LinhaFeriado feriado={f} /></div>
			{/each}
		</div>
	</div>

	<div class="bloco-local">
		<div>
			<Campo
				id="local"
				rotulo="Local"
				bind:valor={() => dados.location, mudarLocal}
				maxlength="200"
				placeholder="Ex.: Rua das Acácias, 100 - Centro (Casa do Fulano)"
			/>
			<div class="recado-local" class:preenchido={recadoLocal}>
				<p bind:this={recadoLocalEl} class="ajuda" role="status" tabindex="-1">
					{recadoLocal ?? ''}
				</p>
				{#if linkAntigo}
					<Botao variante="texto" tamanho="compacto" onclick={tirarLink}>Tirar o link</Botao>
				{/if}
			</div>
		</div>

		{#if opcoes.locaisRecentes && opcoes.locaisRecentes.length > 0}
			<div class="chips-inline locais-recentes" role="group" aria-label="Locais recentes">
				<span class="rotulo-mini" aria-hidden="true">Recentes:</span>
				{#each opcoes.locaisRecentes as item (item.local)}
					<button
						type="button"
						class="chip-atalho"
						class:ativo={dados.location.trim() === item.local}
						aria-pressed={dados.location.trim() === item.local}
						onclick={() => aplicarLocalRecente(item)}
					>
						{#if item.localUrl}
							<Icone nome="pin" tamanho={13} />
						{/if}
						<span>{item.local}</span>
					</button>
				{/each}
			</div>
		{/if}
	</div>

	<details class="mais" bind:open={maisAberto} bind:this={maisEl}>
		<summary>
			<span class="mais-titulo">Mais opções</span>
			<span class="mais-resumo">{resumo}</span>
			<Icone nome="chevron_direita" tamanho={16} class="seta-detalhe" />
		</summary>
		<div class="mais-corpo">
			{#if !aVista.tipo}
				{@render campoTipo()}
			{/if}
			{#if !aVista.subgrupo}
				{@render campoSubgrupo()}
			{/if}

			<div class="bloco-fim">
				<Campo
					id="fim"
					tipo="datetime-local"
					rotulo="Termina"
					bind:valor={() => dados.fim, mudarFim}
					erro={erros.fim}
					ajuda={dados.inicio ? undefined : 'Opcional.'}
				/>
				{#if dados.inicio}
					<div class="atalhos-duracao" role="group" aria-label="Atalhos de duração">
						{#each ATALHOS_DURACAO as a (a.minutos)}
							<button
								type="button"
								class="chip-atalho"
								aria-label={`Definir término para ${a.rotulo} após o início`}
								onclick={() => aplicarDuracao(a.minutos)}
							>
								{a.rotulo}
							</button>
						{/each}
						{#if dados.fim}
							<button
								type="button"
								class="chip-atalho limpar"
								aria-label="Limpar horário de término"
								onclick={() => mudarFim('')}
							>
								Limpar
							</button>
						{/if}
					</div>
				{/if}
			</div>

			<div class="local-extras">
				<div class="campo-cep">
					<label for="cep-local">Buscar por CEP</label>
					<div class="linha-cep">
						<input
							id="cep-local"
							type="text"
							inputmode="numeric"
							autocomplete="postal-code"
							maxlength="9"
							placeholder="00000-000"
							value={cep}
							oninput={aoDigitarCep}
							onkeydown={(e) => {
								if (e.key === 'Enter') {
									e.preventDefault();
									void buscarCep();
								}
							}}
							aria-invalid={erroCep ? 'true' : undefined}
							aria-describedby={erroCep ? 'cep-erro' : 'cep-ajuda'}
						/>
						<Botao
							variante="secundario"
							tamanho="compacto"
							carregando={buscandoCep}
							desabilitado={normalizarCep(cep).length !== 8}
							onclick={buscarCep}
						>
							Buscar
						</Botao>
					</div>
					{#if erroCep}
						<p id="cep-erro" class="erro" role="alert">{erroCep}</p>
					{:else}
						<p id="cep-ajuda" class="ajuda">Opcional: preenche rua e bairro no Local.</p>
					{/if}
				</div>

				<div class="campo-select">
					<label for="local-url">Link do Google Maps</label>
					<input
						id="local-url"
						type="url"
						class="entrada-url"
						maxlength={MAX_LOCAL_URL}
						placeholder="https://maps.app.goo.gl/… ou google.com/maps"
						bind:value={dados.locationUrl}
						onblur={aoMudarUrlMapa}
						onpaste={() => void tick().then(aoMudarUrlMapa)}
						aria-invalid={erros.locationUrl ? 'true' : undefined}
						aria-describedby={erros.locationUrl ? 'local-url-erro' : 'local-url-ajuda'}
					/>
					{#if erros.locationUrl}
						<p id="local-url-erro" class="erro" role="alert">{erros.locationUrl}</p>
					{:else}
						<p id="local-url-ajuda" class="ajuda linha-ajuda-mapa">
							<span role="status">
								{statusMapa ?? 'Opcional: entra no convite e no botão Abrir no Maps.'}
							</span>
							{#if urlMapaPreview}
								<a
									class="link-mapa-previa"
									href={urlMapaPreview}
									target="_blank"
									rel="noopener noreferrer"
								>
									Testar no Maps
									<span class="visualmente-oculto"> (abre em nova aba)</span>
								</a>
							{/if}
						</p>
					{/if}
				</div>
			</div>

			<div class="campo-select">
				<label for="responsavel">Responsável</label>
				<select
					id="responsavel"
					bind:value={dados.responsiblePersonId}
					aria-describedby="responsavel-ajuda"
				>
					<option value="">Sem responsável</option>
					{#each opcoes.pessoas as p (p.id)}
						<option value={p.id}>{p.nome}</option>
					{/each}
				</select>
				<p id="responsavel-ajuda" class="ajuda">
					{#if tipoUsaCategorias}
						Opcional. Este tipo já divide funções por categoria; só escolha alguém se houver um
						responsável geral.
					{:else}
						Opcional. Deixe sem responsável quando o evento não tiver um único responsável.
					{/if}
				</p>
			</div>

			<div class="campo-select">
				<div class="cabecalho-campo-ia">
					<label for="descricao">Descrição</label>
					{#if opcoes.iaAtiva}
						<div class="barra-ia">
							<div class="tons-ia" role="group" aria-label="Tom da descrição">
								{#each TONS_IA as t (t.valor)}
									<button
										type="button"
										aria-pressed={tomDescricao === t.valor}
										class="chip-tom"
										class:ativo={tomDescricao === t.valor}
										onclick={() => (tomDescricao = t.valor)}
									>
										{t.rotulo}
									</button>
								{/each}
							</div>
							<Botao
								variante="secundario"
								tamanho="compacto"
								carregando={gerandoDescricao}
								onclick={sugerirDescricaoComIa}
							>
								{variacaoDescricao > 0
									? 'Gerar outra versão'
									: `Escrever com o ${NOME_DO_ASSISTENTE}`}
							</Botao>
						</div>
					{/if}
				</div>
				<textarea
					id="descricao"
					bind:value={dados.description}
					rows="3"
					maxlength="2000"
					placeholder="O que vai acontecer, o que levar, recados…"
				></textarea>
				{#if erroIaDescricao}
					<p class="erro" role="alert">{erroIaDescricao}</p>
				{/if}
			</div>

			<fieldset
				class="publico"
				class:com-erro={erros.audience}
				aria-describedby={erros.audience ? 'publico-erro' : 'publico-ajuda'}
			>
				<legend>Público-alvo</legend>
				<p id="publico-ajuda" class="ajuda">
					Quem pode ver o evento e confirmar presença. Quem está na escala também vê o evento, mas
					não confirma presença. Quem fica de fora não recebe lembretes.
				</p>

				<div class="opcoes-escopo">
					<label class="alternar">
						<input
							type="radio"
							name="publico"
							value="all"
							bind:group={dados.audienceScope}
							onchange={() => limparAlvos('all')}
						/>
						<span>Toda a equipe</span>
					</label>
					<label class="alternar">
						<input
							type="radio"
							name="publico"
							value="groups"
							bind:group={dados.audienceScope}
							onchange={() => limparAlvos('groups')}
						/>
						<span>Subgrupos específicos</span>
					</label>
					<label class="alternar">
						<input
							type="radio"
							name="publico"
							value="people"
							bind:group={dados.audienceScope}
							onchange={() => limparAlvos('people')}
						/>
						<span>Pessoas específicas</span>
					</label>
				</div>

				{#if erros.audience}
					<p id="publico-erro" class="erro" role="alert">{erros.audience}</p>
				{/if}

				{#if dados.audienceScope === 'groups'}
					{#if opcoes.grupos.length === 0}
						<p class="ajuda">Não há subgrupos disponíveis para você escolher.</p>
					{:else}
						<ul class="lista-publico">
							{#each opcoes.grupos as g (g.id)}
								<li>
									<label class="alvo">
										<input
											type="checkbox"
											checked={dados.audienceGroupIds.includes(g.id)}
											onchange={() =>
												(dados.audienceGroupIds = alternarAlvo(dados.audienceGroupIds, g.id))}
										/>
										<span>{g.name}</span>
									</label>
								</li>
							{/each}
						</ul>
					{/if}
				{:else if dados.audienceScope === 'people'}
					<div class="busca-publico">
						<label for="busca-publico">Buscar pessoa</label>
						<input
							id="busca-publico"
							type="search"
							bind:value={buscaPublico}
							placeholder="Digite parte do nome"
							autocomplete="off"
						/>
					</div>
					{#if pessoasPublico.length === 0}
						<p class="ajuda">Ninguém encontrado com esse nome.</p>
					{:else}
						<ul class="lista-publico lista-rolavel">
							{#each pessoasPublico as p (p.id)}
								<li>
									<label class="alvo">
										<input
											type="checkbox"
											checked={dados.audiencePersonIds.includes(p.id)}
											onchange={() =>
												(dados.audiencePersonIds = alternarAlvo(dados.audiencePersonIds, p.id))}
										/>
										<span>{p.nome}</span>
									</label>
								</li>
							{/each}
						</ul>
					{/if}
					{#if dados.audiencePersonIds.length > 0}
						<p class="ajuda" aria-live="polite">
							{dados.audiencePersonIds.length}
							{dados.audiencePersonIds.length === 1 ? 'pessoa escolhida' : 'pessoas escolhidas'}.
						</p>
					{/if}
				{/if}
			</fieldset>

			<fieldset class="rsvp">
				<legend>Confirmação de presença</legend>

				<label class="alternar">
					<input type="checkbox" bind:checked={dados.rsvpEnabled} />
					<span>Pedir que as pessoas respondam se vão</span>
				</label>

				{#if dados.rsvpEnabled}
					<p class="ajuda" id="opcoes-ajuda">
						As respostas que as pessoas podem escolher. Uma opção que já tem respostas pode mudar de
						texto, mas não pode ser removida.
					</p>

					<ul class="opcoes" aria-describedby="opcoes-ajuda">
						{#each dados.rsvpOptions as opcao, i (opcao.key)}
							<li class="opcao">
								<div class="opcao-linha">
									<label class="visualmente-oculto" for={`opcao-${i}`}>Opção {i + 1}</label>
									<input
										id={`opcao-${i}`}
										type="text"
										bind:value={opcao.label}
										maxlength="80"
										aria-invalid={opcaoComErro(i) ? 'true' : undefined}
									/>
									{#if comResposta.has(opcao.key)}
										<span class="tem-resposta">Tem respostas</span>
									{:else}
										<button
											type="button"
											class="remover"
											onclick={() => removerOpcao(opcao.key)}
											aria-label={`Remover a opção ${opcao.label || i + 1}`}
										>
											<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
												<path
													d="M4 4l8 8M12 4l-8 8"
													stroke="currentColor"
													stroke-width="1.6"
													stroke-linecap="round"
												/>
											</svg>
										</button>
									{/if}
								</div>
								<label class="conta-como">
									<input type="checkbox" bind:checked={opcao.confirma} />
									<span>Conta como “vou”</span>
								</label>
							</li>
						{/each}
					</ul>

					<div class="nova-opcao">
						<label class="visualmente-oculto" for="nova-opcao">Nova opção de resposta</label>
						<input
							id="nova-opcao"
							type="text"
							bind:value={novaOpcao}
							maxlength="80"
							placeholder="Ex.: Vou de carona"
							aria-invalid={erros.rsvpOptions && dados.rsvpOptions.length === 0
								? 'true'
								: undefined}
							onkeydown={(e) => {
								if (e.key === 'Enter') {
									e.preventDefault();
									adicionarOpcao();
								}
							}}
						/>
						<Botao variante="secundario" onclick={adicionarOpcao} desabilitado={!novaOpcao.trim()}>
							Adicionar
						</Botao>
					</div>

					{#if erros.rsvpOptions}
						<p class="erro" role="alert">{erros.rsvpOptions}</p>
					{/if}
				{/if}
			</fieldset>

			{#if modo === 'criar'}
				<fieldset class="rsvp">
					<legend>Repetir</legend>
					<div class="campo-select">
						<label for="repetir">Frequência</label>
						<select id="repetir" bind:value={repetir}>
							<option value="nao">Não repete</option>
							<option value="semanal">Toda semana</option>
							<option value="quinzenal">A cada 15 dias</option>
							<option value="mensal">Todo mês (mesmo dia)</option>
						</select>
					</div>
					{#if repetir !== 'nao'}
						<Campo
							id="repetir-ate"
							tipo="date"
							rotulo="Repetir até (opcional)"
							bind:valor={repetirAte}
							ajuda="Sem data final, a agenda mostra os próximos 3 meses e vai se estendendo sozinha."
						/>
					{/if}
				</fieldset>
			{/if}
		</div>
	</details>

	{#if modo === 'editar' && serie}
		<fieldset class="rsvp">
			<legend>Este encontro se repete ({serie.frequenciaRotulo.toLowerCase()})</legend>
			<label class="alternar">
				<input type="radio" name="escopo" value="ocorrencia" bind:group={escopo} />
				<span>Mudar só este encontro</span>
			</label>
			<label class="alternar">
				<input type="radio" name="escopo" value="futuras" bind:group={escopo} />
				<span>
					Mudar este e os próximos ({serie.proximas}
					{serie.proximas === 1 ? 'encontro' : 'encontros'}). Os que já passaram ficam como estão.
				</span>
			</label>
		</fieldset>
	{/if}

	<div class="acoes">
		{#if vaiAvisar}
			<p id="vai-avisar" class="ajuda">Ao salvar, o app avisa as pessoas da mudança.</p>
		{/if}
		<Botao
			tipo="submit"
			largura="cheia"
			carregando={salvando}
			aria-describedby={vaiAvisar ? 'vai-avisar' : undefined}
		>
			{modo === 'criar' ? 'Criar evento' : 'Salvar alterações'}
		</Botao>
		<Botao variante="texto" largura="cheia" href={voltarHref}>Voltar sem salvar</Botao>
	</div>
</form>

<style>
	.formulario {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.mais summary {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 2px var(--esp-3);
		min-height: 52px;
		padding: var(--esp-2) var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		font-size: var(--texto-sm);
		cursor: pointer;
		list-style: none;
	}

	.mais summary::-webkit-details-marker {
		display: none;
	}

	.mais-titulo {
		font-weight: 700;
		color: var(--cor-texto-2);
	}

	.mais-resumo {
		grid-area: 2 / 1 / auto / span 2;
		color: var(--cor-texto-3);
	}

	.mais summary :global(.seta-detalhe) {
		grid-area: 1 / 2;
		transition: transform var(--dur-entrada) var(--ease-saida);
	}

	.mais[open] summary :global(.seta-detalhe) {
		transform: rotate(90deg);
	}

	/* Aberto, os campos já dizem, e o texto mudando de tamanho os tiraria do lugar. */
	.mais[open] .mais-resumo {
		display: none;
	}

	.mais-corpo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
		padding-top: var(--esp-4);
	}

	.recado-local {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--esp-4);
	}

	.recado-local.preenchido {
		padding-top: var(--esp-2);
	}

	/* O botão só tem texto: sem o recuo dele, alinha com o recado. */
	.recado-local :global(.botao) {
		margin-left: calc(-1 * var(--esp-3));
	}

	.campo-select {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.campo-select label,
	legend {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.obrigatorio {
		color: var(--cor-marca);
		margin-left: 2px;
	}

	.opcao-linha input,
	.nova-opcao input {
		background: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		/* 16px evita o zoom automático do Safari no iPhone. */
		font-size: 16px;
		font-family: inherit;
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		transition: border-color var(--transicao);
	}

	input[type='text']:focus-visible {
		border-color: var(--cor-foco);
		outline: 2px solid var(--cor-foco);
		outline-offset: 1px;
	}

	[aria-invalid='true'] {
		border-color: var(--cor-erro);
	}

	.ajuda {
		font-size: var(--texto-sm);
		color: var(--cor-texto-3);
	}

	.erro {
		font-size: var(--texto-sm);
		font-weight: 500;
		color: var(--cor-erro);
	}

	.rsvp {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		min-width: 0;
	}

	.publico {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		min-width: 0;
	}

	.opcoes-escopo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.lista-publico {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.lista-rolavel {
		max-height: 240px;
		overflow-y: auto;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		padding: var(--esp-2);
	}

	.alvo {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		font-size: var(--texto-sm);
		cursor: pointer;
	}

	.alvo input {
		width: 20px;
		height: 20px;
		accent-color: var(--cor-marca);
		flex: none;
	}

	.busca-publico {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.busca-publico label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.busca-publico input {
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		font-size: 16px;
		font-family: inherit;
	}

	legend {
		padding: 0 var(--esp-1);
	}

	.alternar {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		font-size: var(--texto-sm);
		font-weight: 500;
		cursor: pointer;
	}

	.alternar input {
		width: 20px;
		height: 20px;
		accent-color: var(--cor-marca);
		flex: none;
	}

	.opcoes {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.opcao {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.conta-como {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: 32px;
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
		cursor: pointer;
		align-self: flex-start;
	}

	.conta-como input {
		width: 18px;
		height: 18px;
		accent-color: var(--cor-marca);
	}

	.opcao-linha,
	.nova-opcao {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
	}

	.opcao-linha input,
	.nova-opcao input {
		flex: 1;
		min-width: 0;
	}

	.remover {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: var(--toque-min);
		height: var(--toque-min);
		background: none;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		color: var(--cor-texto-2);
		cursor: pointer;
		transition:
			color var(--transicao),
			border-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.remover:active {
		transform: scale(0.95);
	}

	@media (hover: hover) and (pointer: fine) {
		.remover:hover {
			color: var(--cor-erro);
			border-color: var(--cor-erro);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.remover:active {
			transform: none;
		}
	}

	.tem-resposta {
		flex: none;
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-texto-3);
		max-width: 9ch;
		text-align: center;
		line-height: 1.2;
	}

	.acoes {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.bloco-fim {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.atalhos-duracao,
	.chips-inline {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-1);
	}

	.chip-atalho {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		min-height: 36px;
		padding: 0 var(--esp-3);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie);
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
		font-weight: 600;
		font-family: inherit;
		cursor: pointer;
		max-width: 100%;
		transition:
			border-color var(--transicao),
			color var(--transicao),
			background-color var(--transicao);
	}

	.chip-atalho span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.chip-atalho.ativo {
		border-color: var(--cor-marca);
		background: var(--cor-marca-suave);
		color: var(--cor-texto);
	}

	.chip-atalho.limpar {
		border-style: dashed;
		color: var(--cor-texto-3);
	}

	@media (hover: hover) and (pointer: fine) {
		.chip-atalho:hover {
			border-color: var(--cor-marca-borda);
			color: var(--cor-texto);
		}
	}

	@media (pointer: coarse) {
		.chip-atalho,
		.chip-tom {
			min-height: var(--toque-min);
		}
	}

	.feriado {
		margin-top: var(--esp-2);
	}

	.bloco-local {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.locais-recentes {
		align-items: center;
	}

	/* No celular os locais ficam numa linha que corre de lado: seis endereços empilhados
	   empurrariam o botão de criar para fora da tela. */
	@media (max-width: 599px) {
		.locais-recentes {
			flex-wrap: nowrap;
			overflow-x: auto;
			/* Espaço para o contorno do foco, que a rolagem cortaria. */
			margin: -3px;
			padding: 3px;
		}

		/* O próximo aparece na borda: é o que mostra que a linha corre. */
		.locais-recentes .chip-atalho {
			flex: none;
			max-width: 62%;
		}
	}

	.rotulo-mini {
		flex: none;
		margin-right: var(--esp-1);
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-texto-3);
	}

	.local-extras {
		display: grid;
		/* Sem isto a coluna cresce até a largura mínima do campo de CEP com o
		   botão e passa da tela no celular. */
		grid-template-columns: minmax(0, 1fr);
		gap: var(--esp-3);
		padding: var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
	}

	@media (min-width: 600px) {
		.local-extras {
			grid-template-columns: minmax(0, 14rem) minmax(0, 1fr);
			align-items: start;
		}
	}

	.campo-cep {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.campo-cep label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.linha-cep {
		display: flex;
		gap: var(--esp-2);
		align-items: center;
	}

	.linha-cep input,
	.entrada-url {
		flex: 1;
		min-width: 0;
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		font-size: 16px;
		font-family: inherit;
	}

	.linha-cep input:focus-visible,
	.entrada-url:focus-visible {
		border-color: var(--cor-foco);
		outline: 2px solid var(--cor-foco);
		outline-offset: 1px;
	}

	.linha-ajuda-mapa {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
	}

	.link-mapa-previa {
		color: var(--cor-marca);
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 2px;
	}

	.cabecalho-campo-ia {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	.barra-ia {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
	}

	.tons-ia {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 4px;
	}

	.chip-tom {
		display: inline-flex;
		align-items: center;
		min-height: 32px;
		padding: 0 var(--esp-2);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie);
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
		font-weight: 600;
		font-family: inherit;
		cursor: pointer;
	}

	.chip-tom.ativo {
		border-color: var(--cor-marca);
		background: var(--cor-marca-suave);
		color: var(--cor-texto);
	}
</style>
