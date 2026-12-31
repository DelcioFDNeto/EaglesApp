<script lang="ts" module>
	export type SecaoEstudio =
		| 'roteiro'
		| 'temas'
		| 'intro'
		| 'encerramento'
		| 'cores'
		| 'luzes'
		| '3d'
		| 'particulas'
		| 'tempos';

	export type DestinoRoteiroCerimonia = {
		id: string;
		grupo: 'abertura' | 'trofeus' | 'categorias' | 'encerramento';
		rotulo: string;
		subtitulo?: string;
		numero?: string;
		iconeSrc?: string | null;
		ativa: boolean;
	};

	export type OpcaoAnoEstudio = {
		ano: number;
		fixo: boolean;
	};
</script>

<script lang="ts">
	/**
	 * Estúdio Visual 3D em tempo real do Hall da Fama e do Eagles Awards.
	 *
	 * Arquitetura UX/UI:
	 * - Cabeçalho com prévia viva da paleta e nome do tema ativo.
	 * - Cartão de escopo claro ("Hall global" vs "Ano YYYY" / "Edição YYYY") com escolha rápida de ano
	 *   e alternância direta entre tema próprio e aderir ao padrão global.
	 * - Navegação organizada em duas trilhas semânticas (Visual vs Cerimônia), mantendo controles
	 *   completos agrupados em cartões escaneáveis com switches acessíveis e sliders precisos.
	 */
	import { untrack } from 'svelte';
	import { toasts } from '$lib/toasts.svelte';
	import {
		CENARIOS_TEMA,
		CURVAS_ANIMACAO,
		DESPEDIDA_PADRAO,
		ESTILOS_INTRODUCAO,
		ESTILOS_PARTICULAS,
		FORMATOS_FOTO_CARD,
		MODOS_3D,
		MODOS_TROFEUS_CERIMONIA,
		PRESETS_VISUAIS,
		QUALIDADES_GRAFICAS,
		ROTULO_CENARIO_TEMA,
		ROTULO_CURVA_ANIMACAO,
		ROTULO_ESTILO_INTRODUCAO,
		ROTULO_ESTILO_PARTICULAS,
		ROTULO_FORMATO_FOTO_CARD,
		ROTULO_MODO_TROFEUS_CERIMONIA,
		nomeDoTemaVisual,
		type CenarioTema,
		type CurvaAnimacao,
		type EstiloIntroducao,
		type EstiloParticulas,
		type FormatoFotoCard,
		type Modo3D,
		type ModoTrofeusCerimonia,
		type QualidadeGrafica
	} from '$shared/hall/visual';
	import Icone from '$ui/Icone.svelte';
	import { ErroHall } from './api';
	import {
		visualHall as visualGlobal,
		type ControladorVisualHall,
		type EstadoVisualEdicao
	} from './visual.svelte';

	let {
		aberto = $bindable(false),
		secao = $bindable<SecaoEstudio>('temas'),
		podeGerenciar = false,
		contexto = 'hall',
		controladorEdicao = null,
		somenteEdicao = false,
		escopoInicial = 'edicao',
		anosDisponiveis = [],
		aoSelecionarAno = undefined,
		aoTestarExplosao = undefined,
		destinosRoteiro = [],
		aoIrParaDestino = undefined
	}: {
		aberto: boolean;
		secao?: SecaoEstudio;
		podeGerenciar?: boolean;
		/** `hall` destaca vitrine/cards; `cerimonia` destaca palco, cortina e tempos. */
		contexto?: 'hall' | 'cerimonia';
		/** Controlador visual isolado de uma edição/ano (protege o tema daquele ano do global). */
		controladorEdicao?: EstadoVisualEdicao | null;
		/** Quando true (cerimônia ou página da edição), o estúdio atua somente na edição anual. */
		somenteEdicao?: boolean;
		/** Escopo padrão ao abrir quando é possível alternar entre global e ano. */
		escopoInicial?: 'edicao' | 'global';
		/** Anos navegáveis no seletor rápido quando em modo Troféus por ano. */
		anosDisponiveis?: OpcaoAnoEstudio[];
		/** Callback ao escolher outro ano no seletor rápido do estúdio. */
		aoSelecionarAno?: (ano: number) => void;
		aoTestarExplosao?: () => void;
		/** Etapas navegáveis ao vivo durante a apresentação da cerimônia (aba Roteiro). */
		destinosRoteiro?: DestinoRoteiroCerimonia[];
		aoIrParaDestino?: (id: string) => void;
	} = $props();

	const ABAS_VISUAIS: { id: SecaoEstudio; rotulo: string }[] = [
		{ id: 'temas', rotulo: 'Temas' },
		{ id: 'cores', rotulo: 'Cores' },
		{ id: 'luzes', rotulo: 'Luzes' },
		{ id: '3d', rotulo: '3D' },
		{ id: 'particulas', rotulo: 'Partículas' }
	];

	const ABAS_CERIMONIA_BASE: { id: SecaoEstudio; rotulo: string }[] = [
		{ id: 'intro', rotulo: 'Intro' },
		{ id: 'encerramento', rotulo: 'Encerramento' },
		{ id: 'tempos', rotulo: 'Tempos' }
	];

	const temRoteiro = $derived(contexto === 'cerimonia' && destinosRoteiro.length > 0);
	const ABAS_CERIMONIA = $derived(
		temRoteiro
			? [{ id: 'roteiro' as SecaoEstudio, rotulo: 'Roteiro' }, ...ABAS_CERIMONIA_BASE]
			: ABAS_CERIMONIA_BASE
	);

	const destinosAbertura = $derived(destinosRoteiro.filter((d) => d.grupo === 'abertura'));
	const destinosTrofeus = $derived(destinosRoteiro.filter((d) => d.grupo === 'trofeus'));
	const destinosCategorias = $derived(destinosRoteiro.filter((d) => d.grupo === 'categorias'));
	const destinosEncerramento = $derived(destinosRoteiro.filter((d) => d.grupo === 'encerramento'));

	$effect(() => {
		if (secao === 'roteiro' && !temRoteiro) {
			secao = 'temas';
		}
	});

	const ROTULO_MODO_3D: Record<Modo3D, string> = {
		completo: '3D Completo',
		hibrido: 'Híbrido',
		classico: 'Clássico'
	};

	const ROTULO_QUALIDADE: Record<QualidadeGrafica, string> = {
		auto: 'Automática',
		ultra: 'Ultra',
		equilibrado: 'Equilibrada',
		leve: 'Leve'
	};

	let preservarTempos = $state(true);
	let fecharAoNavegar = $state(true);
	let mostrarCerimoniaNoHall = $state(false);
	let importadorAberto = $state(false);
	let textoJson = $state('');
	let erroImport = $state<string | null>(null);
	let preferenciaEscopo = $state<'edicao' | 'global'>('edicao');

	const anoEdicaoAtiva = $derived(controladorEdicao?.anoEdicao ?? null);
	const escopoDoControlador = $derived(controladorEdicao?.escopoEdicao ?? null);
	const ehTrofeusAno = $derived(escopoDoControlador === 'trofeus');
	const temEdicaoAtiva = $derived(controladorEdicao !== null && anoEdicaoAtiva !== null);
	const podeAlternarEscopo = $derived(temEdicaoAtiva && podeGerenciar && !somenteEdicao);
	const editandoEdicao = $derived(
		temEdicaoAtiva && (somenteEdicao || (podeGerenciar && preferenciaEscopo === 'edicao'))
	);
	const visualHall = $derived<ControladorVisualHall>(
		editandoEdicao && controladorEdicao ? controladorEdicao : visualGlobal
	);
	const edicaoTemTemaFixo = $derived(Boolean(controladorEdicao?.temaProprioSalvo));
	const nomeTemaFixoEdicao = $derived(
		controladorEdicao?.visualServidor ? nomeDoTemaVisual(controladorEdicao.visualServidor) : ''
	);

	// Na cerimônia ou em edições do Eagles Awards, as abas de cerimônia ficam sempre visíveis.
	// Na aba Troféus, ficam recolhidas num atalho discreto para manter o menu enxuto em 1 linha.
	const emFluxoCerimonia = $derived(contexto === 'cerimonia' || escopoDoControlador === 'awards');
	const exibirTrilhaCerimonia = $derived(
		emFluxoCerimonia ||
			mostrarCerimoniaNoHall ||
			secao === 'intro' ||
			secao === 'encerramento' ||
			secao === 'tempos' ||
			secao === 'roteiro'
	);

	// Sincroniza o escopo inicial apenas ao abrir o painel ou trocar de módulo (Troféus <-> Awards),
	// sem sobrescrever a escolha manual do usuário durante a edição.
	let estavaAberto = false;
	let ultimoEscopoCtrl: string | null = null;
	$effect(() => {
		const agoraAberto = aberto;
		const tipoCtrl = escopoDoControlador;
		untrack(() => {
			if ((agoraAberto && !estavaAberto) || tipoCtrl !== ultimoEscopoCtrl) {
				preferenciaEscopo = escopoInicial;
			}
			estavaAberto = agoraAberto;
			ultimoEscopoCtrl = tipoCtrl;
		});
	});

	function irParaDestino(id: string) {
		aoIrParaDestino?.(id);
		if (fecharAoNavegar) aberto = false;
	}

	const cfg = $derived(visualHall.config);
	const perfil = $derived(visualHall.perfilGrafico);
	const nomeTemaAtual = $derived(nomeDoTemaVisual(cfg));

	const eyebrowTexto = $derived.by(() => {
		if (editandoEdicao && anoEdicaoAtiva !== null) {
			return ehTrofeusAno ? `Troféus · Ano ${anoEdicaoAtiva}` : `Tema da edição ${anoEdicaoAtiva}`;
		}
		return 'Estúdio 3D · Hall global';
	});

	function aoTeclar(e: KeyboardEvent) {
		if (!aberto) return;
		if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			aberto = false;
		}
	}

	async function salvarEquipe() {
		try {
			const anoAlvo = visualHall.anoEdicao;
			const escopoSalvo = visualHall.escopoEdicao;
			await visualHall.salvarParaEquipe();
			if (anoAlvo !== null) {
				toasts.sucesso(
					escopoSalvo === 'trofeus'
						? `Tema dos troféus de ${anoAlvo} salvo para a equipe`
						: `Tema de ${anoAlvo} salvo para a equipe`
				);
			} else {
				toasts.sucesso('Visual salvo como padrão da equipe');
			}
		} catch (err) {
			const msg =
				err instanceof ErroHall ? err.message : 'Não foi possível salvar o visual para a equipe.';
			toasts.erro(msg);
		}
	}

	async function voltarAoPadraoGlobal() {
		if (!controladorEdicao?.removerTemaEdicao || anoEdicaoAtiva === null) return;
		try {
			await controladorEdicao.removerTemaEdicao();
			toasts.sucesso(
				ehTrofeusAno
					? `Troféus de ${anoEdicaoAtiva} voltaram a aderir ao padrão global`
					: `Edição ${anoEdicaoAtiva} voltou a usar o padrão global do Hall`
			);
		} catch (err) {
			const msg =
				err instanceof ErroHall
					? err.message
					: 'Não foi possível restaurar o padrão global deste ano.';
			toasts.erro(msg);
		}
	}

	async function copiarJson() {
		const json = visualHall.exportarJson();
		try {
			await navigator.clipboard.writeText(json);
			toasts.sucesso('Configuração visual copiada em JSON');
		} catch {
			textoJson = json;
			importadorAberto = true;
		}
	}

	function aplicarImportacao() {
		erroImport = null;
		const r = visualHall.importarJson(textoJson);
		if (!r.ok) {
			erroImport = r.erro;
			return;
		}
		importadorAberto = false;
		textoJson = '';
		toasts.sucesso('Configuração visual importada');
	}

	function fmtSeg(ms: number): string {
		return `${(ms / 1000).toFixed(2).replace('.', ',')} s`;
	}
</script>

<svelte:window onkeydown={aoTeclar} />

{#if aberto}
	<aside
		class="estudio-visual tema-escuro"
		class:em-cerimonia={contexto === 'cerimonia'}
		style={visualHall.estiloCss}
		aria-label="Estúdio Visual do Hall da Fama e Eagles Awards"
	>
		<div class="estudio-shell">
			<!-- Cabeçalho com identidade viva do tema ativo -->
			<header class="estudio-topo">
				<div class="topo-esquerda">
					<span class="topo-paleta" aria-hidden="true">
						<span style:background={cfg.cores.fundoSecundario}></span>
						<span style:background={cfg.cores.destaque}></span>
						<span style:background={cfg.cores.acento}></span>
					</span>
					<div class="estudio-titulo-bloco">
						<span class="estudio-eyebrow">{eyebrowTexto}</span>
						<div class="topo-linha-titulo">
							<h2>{nomeTemaAtual}</h2>
							{#if visualHall.temAjusteLocal}
								<span class="badge-estado alterado">Editando</span>
							{:else if editandoEdicao && edicaoTemTemaFixo}
								<span class="badge-estado proprio">Tema próprio</span>
							{/if}
						</div>
					</div>
				</div>
				<button
					type="button"
					class="btn-fechar"
					aria-label="Fechar estúdio visual"
					onclick={() => (aberto = false)}
				>
					<Icone nome="fechar" tamanho={18} />
				</button>
			</header>

			<!-- Cartão de escopo: Hall global vs Ano específico (Troféus ou Eagles Awards) -->
			{#if temEdicaoAtiva && anoEdicaoAtiva !== null && (editandoEdicao || podeAlternarEscopo || edicaoTemTemaFixo)}
				<div class="estudio-escopo">
					{#if podeAlternarEscopo}
						<div class="escopo-seletor" role="group" aria-label="Escopo da personalização">
							{#if ehTrofeusAno}
								<button
									type="button"
									class="escopo-btn"
									class:ativo={!editandoEdicao}
									aria-pressed={!editandoEdicao}
									onclick={() => (preferenciaEscopo = 'global')}
								>
									Hall global
								</button>
								<button
									type="button"
									class="escopo-btn"
									class:ativo={editandoEdicao}
									aria-pressed={editandoEdicao}
									onclick={() => (preferenciaEscopo = 'edicao')}
								>
									Troféus por ano
								</button>
							{:else}
								<button
									type="button"
									class="escopo-btn"
									class:ativo={editandoEdicao}
									aria-pressed={editandoEdicao}
									onclick={() => (preferenciaEscopo = 'edicao')}
								>
									Edição {anoEdicaoAtiva}
								</button>
								<button
									type="button"
									class="escopo-btn"
									class:ativo={!editandoEdicao}
									aria-pressed={!editandoEdicao}
									onclick={() => (preferenciaEscopo = 'global')}
								>
									Hall global
								</button>
							{/if}
						</div>
					{/if}

					{#if editandoEdicao && ehTrofeusAno && anosDisponiveis.length > 0}
						<div class="escopo-anos" role="group" aria-label="Ano dos troféus">
							{#each anosDisponiveis as item (item.ano)}
								<button
									type="button"
									class="chip-ano"
									class:ativo={anoEdicaoAtiva === item.ano}
									aria-pressed={anoEdicaoAtiva === item.ano}
									onclick={() => aoSelecionarAno?.(item.ano)}
								>
									{#if item.fixo}
										<span class="ponto-fixo" aria-hidden="true"></span>
									{/if}
									<span>{item.ano}</span>
								</button>
							{/each}
						</div>
					{/if}

					{#if editandoEdicao}
						<div class="escopo-status">
							<span class="escopo-texto">
								{#if edicaoTemTemaFixo}
									{#if ehTrofeusAno}
										Troféus de <strong>{anoEdicaoAtiva}</strong> usam tema próprio (<strong
											>{nomeTemaFixoEdicao}</strong
										>) · isolado do global.
									{:else}
										Tema próprio de <strong>{anoEdicaoAtiva}</strong> ({nomeTemaFixoEdicao}) · não
										muda com o Hall global.
									{/if}
								{:else if ehTrofeusAno}
									Troféus de <strong>{anoEdicaoAtiva}</strong> aderem ao padrão global · salve para fixar
									um tema deste ano.
								{:else}
									<strong>{anoEdicaoAtiva}</strong> herda o Hall global · salve para fixar um tema próprio
									deste ano.
								{/if}
							</span>
							{#if edicaoTemTemaFixo && podeGerenciar}
								<button
									type="button"
									class="escopo-limpar"
									disabled={visualHall.salvandoEquipe}
									onclick={voltarAoPadraoGlobal}
								>
									{ehTrofeusAno ? 'Aderir ao global' : 'Usar padrão global'}
								</button>
							{/if}
						</div>
					{:else if edicaoTemTemaFixo}
						<p class="escopo-aviso">
							{#if ehTrofeusAno}
								<strong>Troféus de {anoEdicaoAtiva}</strong> está fixado em
								<strong>{nomeTemaFixoEdicao}</strong> e não muda com ajustes no Hall global.
							{:else}
								<strong>Eagles Awards {anoEdicaoAtiva}</strong> está fixado em
								<strong>{nomeTemaFixoEdicao}</strong> e não muda com ajustes no Hall global.
							{/if}
						</p>
					{/if}
				</div>
			{/if}

			<!-- Navegação organizada em trilhas coerentes: Visual (sempre em 1 linha) e Cerimônia -->
			<nav class="estudio-abas" aria-label="Categorias do estúdio visual">
				<div class="trilha-abas">
					{#if exibirTrilhaCerimonia}
						<span class="trilha-rotulo" aria-hidden="true">Visual</span>
					{/if}
					<div class="trilha-itens">
						{#each ABAS_VISUAIS as item (item.id)}
							<button
								type="button"
								class="aba-btn"
								class:ativa={secao === item.id}
								aria-pressed={secao === item.id}
								onclick={() => (secao = item.id)}
							>
								{item.rotulo}
							</button>
						{/each}
					</div>
				</div>

				{#if exibirTrilhaCerimonia}
					<div class="trilha-abas trilha-cerimonia">
						<span class="trilha-rotulo" aria-hidden="true">Cerimônia</span>
						<div class="trilha-itens">
							{#each ABAS_CERIMONIA as item (item.id)}
								<button
									type="button"
									class="aba-btn"
									class:ativa={secao === item.id}
									aria-pressed={secao === item.id}
									onclick={() => (secao = item.id)}
								>
									{item.rotulo}
								</button>
							{/each}
						</div>
					</div>
				{:else}
					<button
						type="button"
						class="btn-revelar-cerimonia"
						onclick={() => (mostrarCerimoniaNoHall = true)}
					>
						<span>Mostrar opções de cerimônia (Intro, Encerramento e Tempos)</span>
					</button>
				{/if}
			</nav>

			<div class="estudio-corpo">
				{#if secao === 'roteiro' && temRoteiro}
					<div class="bloco">
						<div class="secao-card">
							<div class="secao-card-topo">
								<span class="secao-card-titulo">Navegação ao vivo</span>
								<span class="secao-card-tag">{destinosRoteiro.length} etapas</span>
							</div>
							<p class="ajuda">
								Pule direto para a abertura, troféus, qualquer categoria ou encerramento sem exibir
								vencedores na tela.
							</p>
							<label class="switch-linha">
								<span class="switch-texto">Fechar painel ao trocar de cena</span>
								<span class="switch-controle">
									<input type="checkbox" bind:checked={fecharAoNavegar} />
									<span class="switch-trilho" aria-hidden="true"></span>
								</span>
							</label>
						</div>

						{#if destinosAbertura.length > 0}
							<div class="secao-card">
								<div class="secao-card-topo">
									<span class="secao-card-titulo">Abertura e introdução</span>
								</div>
								<div class="roteiro-lista">
									{#each destinosAbertura as item (item.id)}
										<button
											type="button"
											class="roteiro-item"
											class:ativo={item.ativa}
											aria-current={item.ativa ? 'step' : undefined}
											onclick={() => irParaDestino(item.id)}
										>
											<span class="roteiro-textos">
												<span class="roteiro-rotulo">{item.rotulo}</span>
												{#if item.subtitulo}
													<span class="roteiro-sub">{item.subtitulo}</span>
												{/if}
											</span>
											{#if item.ativa}
												<span class="roteiro-badge">No ar</span>
											{/if}
										</button>
									{/each}
								</div>
							</div>
						{/if}

						{#if destinosTrofeus.length > 0}
							<div class="secao-card">
								<div class="secao-card-topo">
									<span class="secao-card-titulo">Troféus e conquistas</span>
									<span class="secao-card-tag">{destinosTrofeus.length}</span>
								</div>
								<div class="roteiro-lista">
									{#each destinosTrofeus as item (item.id)}
										<button
											type="button"
											class="roteiro-item"
											class:ativo={item.ativa}
											aria-current={item.ativa ? 'step' : undefined}
											onclick={() => irParaDestino(item.id)}
										>
											{#if item.numero}
												<span class="roteiro-num">{item.numero}</span>
											{/if}
											<span class="roteiro-textos">
												<span class="roteiro-rotulo">{item.rotulo}</span>
												{#if item.subtitulo}
													<span class="roteiro-sub">{item.subtitulo}</span>
												{/if}
											</span>
											{#if item.ativa}
												<span class="roteiro-badge">No ar</span>
											{/if}
										</button>
									{/each}
								</div>
							</div>
						{/if}

						{#if destinosCategorias.length > 0}
							<div class="secao-card">
								<div class="secao-card-topo">
									<span class="secao-card-titulo">Categorias</span>
									<span class="secao-card-tag"
										>{destinosCategorias.filter((d) => d.numero).length}</span
									>
								</div>
								<div class="roteiro-lista">
									{#each destinosCategorias as item (item.id)}
										<button
											type="button"
											class="roteiro-item"
											class:ativo={item.ativa}
											aria-current={item.ativa ? 'step' : undefined}
											onclick={() => irParaDestino(item.id)}
										>
											{#if item.numero}
												<span class="roteiro-num">{item.numero}</span>
											{/if}
											{#if item.iconeSrc}
												<img
													class="roteiro-icone"
													src={item.iconeSrc}
													alt=""
													width="26"
													height="26"
													loading="lazy"
													decoding="async"
													aria-hidden="true"
												/>
											{/if}
											<span class="roteiro-textos">
												{#if item.subtitulo}
													<span class="roteiro-tema">{item.subtitulo}</span>
												{/if}
												<span class="roteiro-rotulo">{item.rotulo}</span>
											</span>
											{#if item.ativa}
												<span class="roteiro-badge">No ar</span>
											{/if}
										</button>
									{/each}
								</div>
							</div>
						{/if}

						{#if destinosEncerramento.length > 0}
							<div class="secao-card">
								<div class="secao-card-topo">
									<span class="secao-card-titulo">Encerramento</span>
								</div>
								<div class="roteiro-lista">
									{#each destinosEncerramento as item (item.id)}
										<button
											type="button"
											class="roteiro-item"
											class:ativo={item.ativa}
											aria-current={item.ativa ? 'step' : undefined}
											onclick={() => irParaDestino(item.id)}
										>
											<span class="roteiro-textos">
												<span class="roteiro-rotulo">{item.rotulo}</span>
												{#if item.subtitulo}
													<span class="roteiro-sub">{item.subtitulo}</span>
												{/if}
											</span>
											{#if item.ativa}
												<span class="roteiro-badge">No ar</span>
											{/if}
										</button>
									{/each}
								</div>
							</div>
						{/if}
					</div>
				{:else if secao === 'temas'}
					<div class="bloco">
						<div class="secao-card">
							<div class="secao-card-topo">
								<span class="secao-card-titulo">Temas prontos</span>
								<span class="secao-card-tag">{PRESETS_VISUAIS.length} opções</span>
							</div>
							<p class="ajuda">
								Escolha uma atmosfera cinematográfica e refine cores, luzes, 3D ou tempos nas demais
								abas.
							</p>
							<label class="switch-linha">
								<span class="switch-texto">Manter tempos e qualidade ao trocar tema</span>
								<span class="switch-controle">
									<input type="checkbox" bind:checked={preservarTempos} />
									<span class="switch-trilho" aria-hidden="true"></span>
								</span>
							</label>
							<div class="grade-presets">
								{#each PRESETS_VISUAIS as preset (preset.id)}
									<button
										type="button"
										class="preset-card"
										class:destaque-tema={Boolean(preset.miniatura)}
										class:ativo={cfg.preset === preset.id}
										onclick={() => visualHall.aplicarPreset(preset.id, preservarTempos)}
									>
										{#if preset.miniatura}
											<span class="preset-capa" aria-hidden="true">
												<img
													class="preset-capa-fundo"
													src={preset.miniatura}
													alt=""
													width="360"
													height="202"
													decoding="async"
												/>
												{#if preset.emblema}
													<img
														class="preset-capa-emblema"
														src={preset.emblema}
														alt=""
														width="52"
														height="52"
														decoding="async"
													/>
												{/if}
												{#if preset.selo}
													<span class="preset-selo">{preset.selo}</span>
												{/if}
											</span>
										{/if}
										<span class="preset-amostras" aria-hidden="true">
											{#each preset.amostras as cor, idx (idx)}
												<span class="bolinha" style:background={cor}></span>
											{/each}
										</span>
										<span class="preset-nome">{preset.nome}</span>
										<span class="preset-desc">{preset.descricao}</span>
									</button>
								{/each}
							</div>
						</div>

						<details class="secao-acordeao" open={importadorAberto}>
							<summary class="acordeao-topo">
								<span class="secao-card-titulo">Backup e transferência (JSON)</span>
								<span class="acordeao-dica">Exportar / importar</span>
							</summary>
							<div class="acordeao-corpo">
								<div class="linha-json">
									<button type="button" class="btn-mini" onclick={copiarJson}>
										<Icone nome="copiar" tamanho={14} />
										Exportar JSON
									</button>
									<button
										type="button"
										class="btn-mini"
										onclick={() => {
											importadorAberto = !importadorAberto;
											erroImport = null;
											if (importadorAberto && !textoJson) textoJson = visualHall.exportarJson();
										}}
									>
										Importar JSON
									</button>
								</div>

								{#if importadorAberto}
									<div class="caixa-json">
										<textarea
											rows="5"
											bind:value={textoJson}
											placeholder="Cole aqui o JSON exportado do Estúdio Visual"
											aria-label="JSON de configuração visual"
										></textarea>
										{#if erroImport}
											<p class="erro-mini">{erroImport}</p>
										{/if}
										<div class="linha-json">
											<button type="button" class="btn-mini destaque" onclick={aplicarImportacao}>
												Aplicar JSON
											</button>
											<button
												type="button"
												class="btn-mini"
												onclick={() => (importadorAberto = false)}
											>
												Cancelar
											</button>
										</div>
									</div>
								{/if}
							</div>
						</details>
					</div>
				{:else if secao === 'cores'}
					<div class="bloco">
						<div class="secao-card">
							<div class="secao-card-topo">
								<span class="secao-card-titulo">Paleta do cenário</span>
								<span class="secao-card-tag">6 cores</span>
							</div>
							<div class="grade-cores">
								<label class="cor-item">
									<span>Fundo profundo</span>
									<span class="cor-input-wrap">
										<input
											type="color"
											value={cfg.cores.fundoPrimario}
											oninput={(e) => {
												const v = e.currentTarget.value;
												visualHall.atualizar((c) => (c.cores.fundoPrimario = v));
											}}
										/>
										<code>{cfg.cores.fundoPrimario}</code>
									</span>
								</label>
								<label class="cor-item">
									<span>Fundo ambiente</span>
									<span class="cor-input-wrap">
										<input
											type="color"
											value={cfg.cores.fundoSecundario}
											oninput={(e) => {
												const v = e.currentTarget.value;
												visualHall.atualizar((c) => (c.cores.fundoSecundario = v));
											}}
										/>
										<code>{cfg.cores.fundoSecundario}</code>
									</span>
								</label>
								<label class="cor-item">
									<span>Cortina / Armário</span>
									<span class="cor-input-wrap">
										<input
											type="color"
											value={cfg.cores.cortina}
											oninput={(e) => {
												const v = e.currentTarget.value;
												visualHall.atualizar((c) => (c.cores.cortina = v));
											}}
										/>
										<code>{cfg.cores.cortina}</code>
									</span>
								</label>
								<label class="cor-item">
									<span>Ouro / Destaque</span>
									<span class="cor-input-wrap">
										<input
											type="color"
											value={cfg.cores.destaque}
											oninput={(e) => {
												const v = e.currentTarget.value;
												visualHall.atualizar((c) => (c.cores.destaque = v));
											}}
										/>
										<code>{cfg.cores.destaque}</code>
									</span>
								</label>
								<label class="cor-item">
									<span>Brilho especular</span>
									<span class="cor-input-wrap">
										<input
											type="color"
											value={cfg.cores.brilho}
											oninput={(e) => {
												const v = e.currentTarget.value;
												visualHall.atualizar((c) => (c.cores.brilho = v));
											}}
										/>
										<code>{cfg.cores.brilho}</code>
									</span>
								</label>
								<label class="cor-item">
									<span>Acento / Festa</span>
									<span class="cor-input-wrap">
										<input
											type="color"
											value={cfg.cores.acento}
											oninput={(e) => {
												const v = e.currentTarget.value;
												visualHall.atualizar((c) => (c.cores.acento = v));
											}}
										/>
										<code>{cfg.cores.acento}</code>
									</span>
								</label>
							</div>
						</div>

						<div class="secao-card">
							<div class="secao-card-topo">
								<span class="secao-card-titulo">Acabamento metálico 3D (PBR)</span>
							</div>
							<div class="grupo-sliders">
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Metalicidade 3D</span>
										<strong>{Math.round(cfg.cores.metalicidade * 100)}%</strong>
									</span>
									<input
										type="range"
										min="0"
										max="1"
										step="0.02"
										value={cfg.cores.metalicidade}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.cores.metalicidade = v));
										}}
									/>
								</label>
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Acabamento (polido ↔ acetinado)</span>
										<strong>{Math.round(cfg.cores.rugosidade * 100)}%</strong>
									</span>
									<input
										type="range"
										min="0.05"
										max="0.95"
										step="0.02"
										value={cfg.cores.rugosidade}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.cores.rugosidade = v));
										}}
									/>
								</label>
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Reflexo holográfico</span>
										<strong>{Math.round(cfg.cores.intensidadeReflexo * 100)}%</strong>
									</span>
									<input
										type="range"
										min="0"
										max="2"
										step="0.05"
										value={cfg.cores.intensidadeReflexo}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.cores.intensidadeReflexo = v));
										}}
									/>
								</label>
							</div>
						</div>
					</div>
				{:else if secao === 'luzes'}
					<div class="bloco">
						<div class="secao-card">
							<div class="secao-card-topo">
								<span class="secao-card-titulo">Tonalidade das luzes</span>
							</div>
							<div class="grade-cores dois">
								<label class="cor-item">
									<span>Cor dos holofotes</span>
									<span class="cor-input-wrap">
										<input
											type="color"
											value={cfg.luzes.corLuz}
											oninput={(e) => {
												const v = e.currentTarget.value;
												visualHall.atualizar((c) => (c.luzes.corLuz = v));
											}}
										/>
										<code>{cfg.luzes.corLuz}</code>
									</span>
								</label>
								<label class="cor-item">
									<span>Luz de recorte 3D</span>
									<span class="cor-input-wrap">
										<input
											type="color"
											value={cfg.luzes.corRecorte}
											oninput={(e) => {
												const v = e.currentTarget.value;
												visualHall.atualizar((c) => (c.luzes.corRecorte = v));
											}}
										/>
										<code>{cfg.luzes.corRecorte}</code>
									</span>
								</label>
							</div>
						</div>

						<div class="secao-card">
							<div class="secao-card-topo">
								<span class="secao-card-titulo">Holofotes &amp; feixes 3D</span>
								<span class="secao-card-tag">
									{cfg.luzes.feixesVolumetricos
										? `${cfg.luzes.quantidadeFeixes} feixes`
										: 'Sem feixes'}
								</span>
							</div>
							<div class="grupo-sliders">
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Luz ambiente</span>
										<strong>{Math.round(cfg.luzes.ambiente * 100)}%</strong>
									</span>
									<input
										type="range"
										min="0.1"
										max="2"
										step="0.05"
										value={cfg.luzes.ambiente}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.luzes.ambiente = v));
										}}
									/>
								</label>
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Potência dos holofotes</span>
										<strong>{Math.round(cfg.luzes.holofotes * 100)}%</strong>
									</span>
									<input
										type="range"
										min="0"
										max="2.5"
										step="0.05"
										value={cfg.luzes.holofotes}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.luzes.holofotes = v));
										}}
									/>
								</label>
								<label class="switch-linha">
									<span class="switch-texto">Feixes volumétricos 3D (God-Rays)</span>
									<span class="switch-controle">
										<input
											type="checkbox"
											checked={cfg.luzes.feixesVolumetricos}
											onchange={(e) => {
												const v = e.currentTarget.checked;
												visualHall.atualizar((c) => (c.luzes.feixesVolumetricos = v));
											}}
										/>
										<span class="switch-trilho" aria-hidden="true"></span>
									</span>
								</label>
								{#if cfg.luzes.feixesVolumetricos}
									<label class="slider-campo">
										<span class="slider-topo">
											<span>Quantidade de feixes</span>
											<strong>{cfg.luzes.quantidadeFeixes}</strong>
										</span>
										<input
											type="range"
											min="0"
											max="6"
											step="1"
											value={cfg.luzes.quantidadeFeixes}
											oninput={(e) => {
												const v = Number(e.currentTarget.value);
												visualHall.atualizar((c) => (c.luzes.quantidadeFeixes = v));
											}}
										/>
									</label>
								{/if}
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Velocidade dos holofotes</span>
										<strong>{cfg.luzes.velocidadeLuzes.toFixed(1)}×</strong>
									</span>
									<input
										type="range"
										min="0.2"
										max="3"
										step="0.1"
										value={cfg.luzes.velocidadeLuzes}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.luzes.velocidadeLuzes = v));
										}}
									/>
								</label>
							</div>
						</div>

						<div class="secao-card">
							<div class="secao-card-topo">
								<span class="secao-card-titulo">Atmosfera de cinema</span>
							</div>
							<div class="grupo-sliders">
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Névoa atmosférica (shader)</span>
										<strong>{Math.round(cfg.luzes.nevoaVolumetrica * 100)}%</strong>
									</span>
									<input
										type="range"
										min="0"
										max="1"
										step="0.05"
										value={cfg.luzes.nevoaVolumetrica}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.luzes.nevoaVolumetrica = v));
										}}
									/>
								</label>
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Halo / Bloom luminoso</span>
										<strong>{Math.round(cfg.luzes.bloom * 100)}%</strong>
									</span>
									<input
										type="range"
										min="0"
										max="1.5"
										step="0.05"
										value={cfg.luzes.bloom}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.luzes.bloom = v));
										}}
									/>
								</label>
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Grão cinematográfico</span>
										<strong>{Math.round(cfg.luzes.graoCinema * 100)}%</strong>
									</span>
									<input
										type="range"
										min="0"
										max="1"
										step="0.05"
										value={cfg.luzes.graoCinema}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.luzes.graoCinema = v));
										}}
									/>
								</label>
							</div>
						</div>
					</div>
				{:else if secao === '3d'}
					<div class="bloco">
						<div class="secao-card">
							<div class="secao-card-topo">
								<span class="secao-card-titulo">Cenário &amp; Exibição</span>
							</div>
							<div class="campo-grupo">
								<span class="rotulo-campo">Cenário temático</span>
								<div class="pills">
									{#each CENARIOS_TEMA as cenario (cenario)}
										<button
											type="button"
											class="pill"
											class:ativa={cfg.efeitos3d.cenarioTema === cenario}
											onclick={() =>
												visualHall.atualizar(
													(c) => (c.efeitos3d.cenarioTema = cenario as CenarioTema)
												)}
										>
											{ROTULO_CENARIO_TEMA[cenario]}
										</button>
									{/each}
								</div>
							</div>

							<div class="campo-grupo">
								<span class="rotulo-campo">Enquadramento das fotos nos cards</span>
								<div class="pills">
									{#each FORMATOS_FOTO_CARD as formato (formato)}
										<button
											type="button"
											class="pill"
											class:ativa={cfg.efeitos3d.formatoFotoCard === formato}
											onclick={() =>
												visualHall.atualizar(
													(c) => (c.efeitos3d.formatoFotoCard = formato as FormatoFotoCard),
													false
												)}
										>
											{ROTULO_FORMATO_FOTO_CARD[formato]}
										</button>
									{/each}
								</div>
								<p class="ajuda">
									Em “Foto inteira”, retratos detalhados aparecem completos sem corte em círculo.
								</p>
							</div>

							<div class="campo-grupo">
								<span class="rotulo-campo">Troféus e conquistas na cerimônia</span>
								<div class="pills" role="group" aria-label="Exibição dos troféus na cerimônia">
									{#each MODOS_TROFEUS_CERIMONIA as modoTrofeu (modoTrofeu)}
										<button
											type="button"
											class="pill"
											class:ativa={cfg.efeitos3d.exibicaoTrofeus === modoTrofeu}
											aria-pressed={cfg.efeitos3d.exibicaoTrofeus === modoTrofeu}
											onclick={() =>
												visualHall.atualizar(
													(c) => (c.efeitos3d.exibicaoTrofeus = modoTrofeu as ModoTrofeusCerimonia),
													false
												)}
										>
											{ROTULO_MODO_TROFEUS_CERIMONIA[modoTrofeu]}
										</button>
									{/each}
								</div>
								<p class="ajuda">
									Em “Um por um em 3D”, cada conquista entra em destaque com troféu 3D giratório,
									foto e descrição.
								</p>
							</div>
						</div>

						<div class="secao-card">
							<div class="secao-card-topo">
								<span class="secao-card-titulo">Motor &amp; Desempenho</span>
								<span class="secao-card-tag">Ativa: {perfil.tier}</span>
							</div>
							<div class="campo-grupo">
								<span class="rotulo-campo">Motor 3D</span>
								<div class="pills">
									{#each MODOS_3D as modo (modo)}
										<button
											type="button"
											class="pill"
											class:ativa={cfg.efeitos3d.modo === modo}
											onclick={() => visualHall.atualizar((c) => (c.efeitos3d.modo = modo), false)}
										>
											{ROTULO_MODO_3D[modo]}
										</button>
									{/each}
								</div>
							</div>

							<div class="campo-grupo">
								<span class="rotulo-campo">Qualidade gráfica</span>
								<div class="pills">
									{#each QUALIDADES_GRAFICAS as q (q)}
										<button
											type="button"
											class="pill"
											class:ativa={cfg.efeitos3d.qualidade === q}
											onclick={() =>
												visualHall.atualizar((c) => (c.efeitos3d.qualidade = q), false)}
										>
											{ROTULO_QUALIDADE[q]}
										</button>
									{/each}
								</div>
								<p class="ajuda">
									No modo Automática, o motor adapta resolução e partículas para manter 60 fps em
									celulares, notebooks e TVs.
								</p>
							</div>
						</div>

						<div class="secao-card">
							<div class="secao-card-topo">
								<span class="secao-card-titulo">Câmera &amp; Interação 3D</span>
							</div>
							<div class="grupo-sliders">
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Profundidade espacial 3D</span>
										<strong>{Math.round(cfg.efeitos3d.profundidade * 100)}%</strong>
									</span>
									<input
										type="range"
										min="0"
										max="2"
										step="0.05"
										value={cfg.efeitos3d.profundidade}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.efeitos3d.profundidade = v));
										}}
									/>
								</label>
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Inclinação interativa (tilt 3D)</span>
										<strong>{cfg.efeitos3d.inclinacaoMax}°</strong>
									</span>
									<input
										type="range"
										min="0"
										max="24"
										step="1"
										value={cfg.efeitos3d.inclinacaoMax}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.efeitos3d.inclinacaoMax = v));
										}}
									/>
								</label>
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Câmera dinâmica (respiração 3D)</span>
										<strong>{Math.round(cfg.efeitos3d.cameraDinamica * 100)}%</strong>
									</span>
									<input
										type="range"
										min="0"
										max="1.5"
										step="0.05"
										value={cfg.efeitos3d.cameraDinamica}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.efeitos3d.cameraDinamica = v));
										}}
									/>
								</label>
								<label class="switch-linha">
									<span class="switch-texto">Giro automático do troféu 3D</span>
									<span class="switch-controle">
										<input
											type="checkbox"
											checked={cfg.efeitos3d.rotacaoAutomatica}
											onchange={(e) => {
												const v = e.currentTarget.checked;
												visualHall.atualizar((c) => (c.efeitos3d.rotacaoAutomatica = v));
											}}
										/>
										<span class="switch-trilho" aria-hidden="true"></span>
									</span>
								</label>
								{#if cfg.efeitos3d.rotacaoAutomatica}
									<label class="slider-campo">
										<span class="slider-topo">
											<span>Velocidade de giro do troféu</span>
											<strong>{cfg.efeitos3d.velocidadeRotacao.toFixed(2)} rad/s</strong>
										</span>
										<input
											type="range"
											min="0"
											max="2"
											step="0.05"
											value={cfg.efeitos3d.velocidadeRotacao}
											oninput={(e) => {
												const v = Number(e.currentTarget.value);
												visualHall.atualizar((c) => (c.efeitos3d.velocidadeRotacao = v));
											}}
										/>
									</label>
								{/if}
								<label class="switch-linha">
									<span class="switch-texto">Permitir girar troféu 360° com toque/mouse</span>
									<span class="switch-controle">
										<input
											type="checkbox"
											checked={cfg.efeitos3d.orbitarTrofeu}
											onchange={(e) => {
												const v = e.currentTarget.checked;
												visualHall.atualizar((c) => (c.efeitos3d.orbitarTrofeu = v));
											}}
										/>
										<span class="switch-trilho" aria-hidden="true"></span>
									</span>
								</label>
							</div>
						</div>

						{#if cfg.efeitos3d.cenarioTema === 'star-wars'}
							<div class="secao-card destaque-sw">
								<div class="secao-card-topo">
									<span class="secao-card-titulo">Efeitos Galácticos · Star Wars</span>
								</div>
								<div class="grupo-sliders">
									<label class="switch-linha">
										<span class="switch-texto">Assets temáticos (hangar, galáxia e brasão)</span>
										<span class="switch-controle">
											<input
												type="checkbox"
												checked={cfg.efeitos3d.usarAssetsTematicos}
												onchange={(e) => {
													const v = e.currentTarget.checked;
													visualHall.atualizar((c) => (c.efeitos3d.usarAssetsTematicos = v));
												}}
											/>
											<span class="switch-trilho" aria-hidden="true"></span>
										</span>
									</label>
									<label class="switch-linha">
										<span class="switch-texto">Sabres de luz cruzados no palco 3D</span>
										<span class="switch-controle">
											<input
												type="checkbox"
												checked={cfg.efeitos3d.sabresCruzados}
												onchange={(e) => {
													const v = e.currentTarget.checked;
													visualHall.atualizar((c) => (c.efeitos3d.sabresCruzados = v));
												}}
											/>
											<span class="switch-trilho" aria-hidden="true"></span>
										</span>
									</label>
									<label class="slider-campo">
										<span class="slider-topo">
											<span>Velocidade de salto no Hiperespaço</span>
											<strong>{Math.round(cfg.efeitos3d.hiperespaco * 100)}%</strong>
										</span>
										<input
											type="range"
											min="0"
											max="2"
											step="0.05"
											value={cfg.efeitos3d.hiperespaco}
											oninput={(e) => {
												const v = Number(e.currentTarget.value);
												visualHall.atualizar((c) => (c.efeitos3d.hiperespaco = v));
											}}
										/>
									</label>
									<label class="slider-campo">
										<span class="slider-topo">
											<span>Projeção holográfica &amp; Holocron 3D</span>
											<strong>{Math.round(cfg.efeitos3d.holograma * 100)}%</strong>
										</span>
										<input
											type="range"
											min="0"
											max="1.5"
											step="0.05"
											value={cfg.efeitos3d.holograma}
											oninput={(e) => {
												const v = Number(e.currentTarget.value);
												visualHall.atualizar((c) => (c.efeitos3d.holograma = v));
											}}
										/>
									</label>
								</div>
							</div>
						{/if}
					</div>
				{:else if secao === 'particulas'}
					<div class="bloco">
						<div class="secao-card">
							<div class="secao-card-topo">
								<span class="secao-card-titulo">Estilo de partículas 3D</span>
							</div>
							<div class="lista-estilos">
								{#each ESTILOS_PARTICULAS as estilo (estilo)}
									<button
										type="button"
										class="estilo-btn"
										class:ativo={cfg.particulas.estilo === estilo}
										onclick={() =>
											visualHall.atualizar(
												(c) => (c.particulas.estilo = estilo as EstiloParticulas)
											)}
									>
										{ROTULO_ESTILO_PARTICULAS[estilo]}
									</button>
								{/each}
							</div>
							{#if aoTestarExplosao}
								<button type="button" class="btn-testar" onclick={aoTestarExplosao}>
									Testar explosão de palco agora
								</button>
							{/if}
						</div>

						<div class="secao-card">
							<div class="secao-card-topo">
								<span class="secao-card-titulo">Dinâmica &amp; Explosões</span>
							</div>
							<div class="grupo-sliders">
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Densidade ambiente</span>
										<strong>{Math.round(cfg.particulas.densidade * 100)}%</strong>
									</span>
									<input
										type="range"
										min="0"
										max="2"
										step="0.05"
										value={cfg.particulas.densidade}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.particulas.densidade = v));
										}}
									/>
								</label>
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Intensidade das explosões</span>
										<strong>{Math.round(cfg.particulas.explosao * 100)}%</strong>
									</span>
									<input
										type="range"
										min="0"
										max="2"
										step="0.05"
										value={cfg.particulas.explosao}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.particulas.explosao = v));
										}}
									/>
								</label>
								<label class="switch-linha">
									<span class="switch-texto">Chuva de penas da águia nas revelações</span>
									<span class="switch-controle">
										<input
											type="checkbox"
											checked={cfg.particulas.chuvaPenas}
											onchange={(e) => {
												const v = e.currentTarget.checked;
												visualHall.atualizar((c) => (c.particulas.chuvaPenas = v));
											}}
										/>
										<span class="switch-trilho" aria-hidden="true"></span>
									</span>
								</label>
								<label class="switch-linha">
									<span class="switch-texto">Anel de onda de choque 3D ao revelar vencedor</span>
									<span class="switch-controle">
										<input
											type="checkbox"
											checked={cfg.particulas.ondaChoque}
											onchange={(e) => {
												const v = e.currentTarget.checked;
												visualHall.atualizar((c) => (c.particulas.ondaChoque = v));
											}}
										/>
										<span class="switch-trilho" aria-hidden="true"></span>
									</span>
								</label>
							</div>
						</div>
					</div>
				{:else if secao === 'intro'}
					<div class="bloco">
						<div class="secao-card">
							<div class="secao-card-topo">
								<span class="secao-card-titulo">Abertura narrativa</span>
							</div>
							<p class="ajuda">
								Contextualize a edição antes das premiações (crawl 3D estilo Star Wars, cinema
								clássico ou Holonet) e anuncie as categorias da noite.
							</p>
							<div class="grupo-sliders">
								<label class="switch-linha">
									<span class="switch-texto">Exibir introdução narrativa antes das premiações</span>
									<span class="switch-controle">
										<input
											type="checkbox"
											checked={cfg.introducao.ativa}
											onchange={(e) => {
												const v = e.currentTarget.checked;
												visualHall.atualizar((c) => (c.introducao.ativa = v));
											}}
										/>
										<span class="switch-trilho" aria-hidden="true"></span>
									</span>
								</label>
								<label class="switch-linha">
									<span class="switch-texto">Anunciar categorias (1 por 1) após os troféus</span>
									<span class="switch-controle">
										<input
											type="checkbox"
											checked={cfg.introducao.mostrarCategorias}
											onchange={(e) => {
												const v = e.currentTarget.checked;
												visualHall.atualizar((c) => (c.introducao.mostrarCategorias = v));
											}}
										/>
										<span class="switch-trilho" aria-hidden="true"></span>
									</span>
								</label>
							</div>

							<div class="campo-grupo">
								<span class="rotulo-campo">Estilo da introdução</span>
								<div class="lista-estilos">
									{#each ESTILOS_INTRODUCAO as estilo (estilo)}
										<button
											type="button"
											class="estilo-btn"
											class:ativo={cfg.introducao.estilo === estilo}
											onclick={() =>
												visualHall.atualizar(
													(c) => (c.introducao.estilo = estilo as EstiloIntroducao)
												)}
										>
											{ROTULO_ESTILO_INTRODUCAO[estilo]}
										</button>
									{/each}
								</div>
							</div>
						</div>

						<div class="secao-card">
							<div class="secao-card-topo">
								<span class="secao-card-titulo">Roteiro e textos</span>
							</div>
							<div class="grupo-textos">
								<label class="campo-texto">
									<span>Frase inicial</span>
									<input
										type="text"
										maxlength="140"
										value={cfg.introducao.fraseAbertura}
										oninput={(e) => {
											const v = e.currentTarget.value;
											visualHall.atualizar((c) => (c.introducao.fraseAbertura = v));
										}}
									/>
								</label>
								<label class="campo-texto">
									<span>Subtítulo / Episódio</span>
									<input
										type="text"
										maxlength="60"
										value={cfg.introducao.subtitulo}
										oninput={(e) => {
											const v = e.currentTarget.value;
											visualHall.atualizar((c) => (c.introducao.subtitulo = v));
										}}
									/>
								</label>
								<label class="campo-texto">
									<span>Título da história</span>
									<input
										type="text"
										maxlength="90"
										value={cfg.introducao.tituloHistoria}
										oninput={(e) => {
											const v = e.currentTarget.value;
											visualHall.atualizar((c) => (c.introducao.tituloHistoria = v));
										}}
									/>
								</label>
								<label class="campo-texto">
									<span>Mini história da edição (linhas em branco separam parágrafos)</span>
									<textarea
										rows="5"
										maxlength="1600"
										value={cfg.introducao.historia}
										oninput={(e) => {
											const v = e.currentTarget.value;
											visualHall.atualizar((c) => (c.introducao.historia = v));
										}}
									></textarea>
								</label>
							</div>

							{#if cfg.introducao.estilo === 'crawl-star-wars'}
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Duração do letreiro subindo (Crawl)</span>
										<strong>{cfg.introducao.duracaoCrawlSeg} s</strong>
									</span>
									<input
										type="range"
										min="12"
										max="60"
										step="1"
										value={cfg.introducao.duracaoCrawlSeg}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.introducao.duracaoCrawlSeg = v));
										}}
									/>
								</label>
							{/if}
						</div>
					</div>
				{:else if secao === 'encerramento'}
					<!-- Os textos da noite não são do tema: editar não troca o tema para "personalizado". -->
					<div class="bloco">
						<div class="secao-card">
							<div class="secao-card-topo">
								<span class="secao-card-titulo">Textos da noite &amp; créditos</span>
							</div>
							<p class="ajuda">
								O fim da cerimônia e o rodapé das telas. Valem para a equipe quando salvos.
							</p>
							<div class="grupo-textos">
								<label class="campo-texto">
									<span>Despedida</span>
									<input
										type="text"
										maxlength="60"
										placeholder={DESPEDIDA_PADRAO}
										value={cfg.encerramento.despedida}
										oninput={(e) => {
											const v = e.currentTarget.value;
											visualHall.atualizar((c) => (c.encerramento.despedida = v), false);
										}}
									/>
								</label>
								<label class="campo-texto">
									<span>Mensagem</span>
									<textarea
										rows="4"
										maxlength="200"
										value={cfg.encerramento.mensagem}
										oninput={(e) => {
											const v = e.currentTarget.value;
											visualHall.atualizar((c) => (c.encerramento.mensagem = v), false);
										}}
									></textarea>
								</label>
								<div class="campo-com-ajuda">
									<label class="campo-texto">
										<span>Rodapé das telas</span>
										<input
											type="text"
											maxlength="80"
											aria-describedby="estudio-ajuda-rodape"
											value={cfg.encerramento.rodape}
											oninput={(e) => {
												const v = e.currentTarget.value;
												visualHall.atualizar((c) => (c.encerramento.rodape = v), false);
											}}
										/>
									</label>
									<p class="ajuda" id="estudio-ajuda-rodape">
										Aparece embaixo, nas telas das categorias. Em branco, sem rodapé.
									</p>
								</div>
							</div>
							<label class="switch-linha">
								<span class="switch-texto"
									>Rolar os créditos no fim com cada categoria e vencedor</span
								>
								<span class="switch-controle">
									<input
										type="checkbox"
										checked={cfg.encerramento.creditos}
										onchange={(e) => {
											const v = e.currentTarget.checked;
											visualHall.atualizar((c) => (c.encerramento.creditos = v), false);
										}}
									/>
									<span class="switch-trilho" aria-hidden="true"></span>
								</span>
							</label>
						</div>
					</div>
				{:else if secao === 'tempos'}
					<div class="bloco">
						<div class="secao-card">
							<div class="secao-card-topo">
								<span class="secao-card-titulo">Ritmo &amp; Curva</span>
								<span class="secao-card-tag">{cfg.tempos.velocidadeGeral.toFixed(2)}×</span>
							</div>
							<div class="campo-grupo">
								<span class="rotulo-campo">Curva de aceleração (Easing)</span>
								<div class="pills">
									{#each CURVAS_ANIMACAO as curva (curva)}
										<button
											type="button"
											class="pill"
											class:ativa={cfg.tempos.curva === curva}
											onclick={() =>
												visualHall.atualizar((c) => (c.tempos.curva = curva as CurvaAnimacao))}
										>
											{ROTULO_CURVA_ANIMACAO[curva].rotulo}
										</button>
									{/each}
								</div>
							</div>
							<label class="slider-campo">
								<span class="slider-topo">
									<span>Ritmo global das animações</span>
									<strong>{cfg.tempos.velocidadeGeral.toFixed(2)}×</strong>
								</span>
								<input
									type="range"
									min="0.5"
									max="2"
									step="0.05"
									value={cfg.tempos.velocidadeGeral}
									oninput={(e) => {
										const v = Number(e.currentTarget.value);
										visualHall.atualizar((c) => (c.tempos.velocidadeGeral = v));
									}}
								/>
							</label>
						</div>

						<div class="secao-card">
							<div class="secao-card-topo">
								<span class="secao-card-titulo">Etapas de revelação</span>
							</div>
							<div class="grupo-sliders">
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Cortina (abrir / fechar)</span>
										<strong>{fmtSeg(cfg.tempos.cortinaMs)}</strong>
									</span>
									<input
										type="range"
										min="600"
										max="4000"
										step="100"
										value={cfg.tempos.cortinaMs}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.tempos.cortinaMs = v));
										}}
									/>
								</label>
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Suspense (“E o vencedor é…”)</span>
										<strong>{fmtSeg(cfg.tempos.suspenseMs)}</strong>
									</span>
									<input
										type="range"
										min="1200"
										max="8000"
										step="100"
										value={cfg.tempos.suspenseMs}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.tempos.suspenseMs = v));
										}}
									/>
								</label>
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Intervalo entre indicados</span>
										<strong>{cfg.tempos.intervaloIndicadoMs} ms</strong>
									</span>
									<input
										type="range"
										min="150"
										max="1000"
										step="25"
										value={cfg.tempos.intervaloIndicadoMs}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.tempos.intervaloIndicadoMs = v));
										}}
									/>
								</label>
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Destaque do vencedor</span>
										<strong>{fmtSeg(cfg.tempos.vencedorMs)}</strong>
									</span>
									<input
										type="range"
										min="800"
										max="4500"
										step="100"
										value={cfg.tempos.vencedorMs}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.tempos.vencedorMs = v));
										}}
									/>
								</label>
							</div>
						</div>

						<div class="secao-card">
							<div class="secao-card-topo">
								<span class="secao-card-titulo">Abertura &amp; Transições</span>
							</div>
							<div class="grupo-sliders">
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Entrada da categoria</span>
										<strong>{fmtSeg(cfg.tempos.categoriaMs)}</strong>
									</span>
									<input
										type="range"
										min="800"
										max="4000"
										step="100"
										value={cfg.tempos.categoriaMs}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.tempos.categoriaMs = v));
										}}
									/>
								</label>
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Abertura</span>
										<strong>{fmtSeg(cfg.tempos.aberturaMs)}</strong>
									</span>
									<input
										type="range"
										min="600"
										max="3500"
										step="100"
										value={cfg.tempos.aberturaMs}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.tempos.aberturaMs = v));
										}}
									/>
								</label>
								<label class="slider-campo">
									<span class="slider-topo">
										<span>Palco dos troféus</span>
										<strong>{fmtSeg(cfg.tempos.trofeusMs)}</strong>
									</span>
									<input
										type="range"
										min="1000"
										max="4500"
										step="100"
										value={cfg.tempos.trofeusMs}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.tempos.trofeusMs = v));
										}}
									/>
								</label>
							</div>
						</div>
					</div>
				{/if}
			</div>

			<footer class="estudio-rodape">
				<button
					type="button"
					class="btn-rodape secundario"
					onclick={() => {
						if (visualHall.temAjusteLocal) visualHall.restaurarPadraoEquipe();
						else visualHall.restaurarFabrica();
						toasts.sucesso('Visual restaurado');
					}}
				>
					<Icone nome="restaurar" tamanho={15} />
					<span>
						{visualHall.temAjusteLocal
							? editandoEdicao
								? 'Descartar ajustes'
								: 'Restaurar equipe'
							: 'Padrão fábrica'}
					</span>
				</button>
				{#if podeGerenciar}
					<button
						type="button"
						class="btn-rodape primario"
						disabled={visualHall.salvandoEquipe}
						onclick={salvarEquipe}
					>
						<span>
							{visualHall.salvandoEquipe
								? 'Salvando…'
								: editandoEdicao && anoEdicaoAtiva !== null
									? `Salvar p/ equipe (${anoEdicaoAtiva})`
									: 'Salvar p/ equipe'}
						</span>
					</button>
				{/if}
			</footer>
		</div>
	</aside>
{/if}

<style>
	.estudio-visual {
		position: fixed;
		top: max(16px, calc(env(safe-area-inset-top, 0px) + 8px));
		right: max(16px, calc(env(safe-area-inset-right, 0px) + 8px));
		bottom: max(16px, calc(env(safe-area-inset-bottom, 0px) + 8px));
		z-index: 80;
		width: min(432px, calc(100% - 32px - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)));
		display: flex;
		pointer-events: auto;
		animation: entrar-estudio 320ms cubic-bezier(0.19, 1, 0.22, 1) both;
	}

	.estudio-visual.em-cerimonia {
		bottom: calc(84px + env(safe-area-inset-bottom, 0px));
	}

	@media (max-width: 720px) {
		.estudio-visual {
			top: auto;
			left: max(8px, env(safe-area-inset-left, 0px));
			right: max(8px, env(safe-area-inset-right, 0px));
			bottom: max(8px, env(safe-area-inset-bottom, 0px));
			width: auto;
			height: min(62dvh, 510px, calc(100dvh - env(safe-area-inset-top, 0px) - 20px));
			animation-name: subir-estudio;
		}
	}

	/* Double-bezel glass shell */
	.estudio-shell {
		flex: 1;
		width: 100%;
		max-width: 100%;
		min-width: 0;
		min-height: 0;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		padding: 6px;
		border-radius: 24px;
		border: 1px solid rgba(255, 241, 184, 0.16);
		background: linear-gradient(180deg, rgba(19, 10, 14, 0.95), rgba(11, 6, 9, 0.96));
		-webkit-backdrop-filter: blur(24px) saturate(1.25);
		backdrop-filter: blur(24px) saturate(1.25);
		box-shadow:
			0 26px 68px rgba(0, 0, 0, 0.8),
			inset 0 1px 0 rgba(255, 241, 184, 0.18);
		color: #f4eeee;
	}

	.estudio-topo {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 10px 10px 10px 12px;
		border-bottom: 1px solid rgba(255, 241, 184, 0.09);
	}

	.topo-esquerda {
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: 0;
		flex: 1;
	}

	.topo-paleta {
		flex: none;
		display: inline-flex;
		align-items: center;
		padding: 5px;
		border-radius: 12px;
		border: 1px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.34);
		background: rgba(0, 0, 0, 0.42);
		gap: 3px;
	}

	.topo-paleta span {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		border: 1px solid rgba(255, 255, 255, 0.28);
	}

	.estudio-titulo-bloco {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.estudio-eyebrow {
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--hall-ouro, #f2c14e);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.topo-linha-titulo {
		display: flex;
		align-items: center;
		gap: 7px;
		min-width: 0;
	}

	.estudio-topo h2 {
		margin: 0;
		font-family: var(--fonte-titulo);
		font-size: 16.5px;
		font-weight: 700;
		line-height: 1.15;
		color: #f8f2f2;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.badge-estado {
		flex: none;
		padding: 2px 7px;
		border-radius: 999px;
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.04em;
		white-space: nowrap;
	}

	.badge-estado.alterado {
		background: rgba(var(--hall-acento-rgb, 239, 90, 102), 0.2);
		border: 1px solid rgba(var(--hall-acento-rgb, 239, 90, 102), 0.5);
		color: #ffd6da;
	}

	.badge-estado.proprio {
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.16);
		border: 1px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.45);
		color: var(--hall-brilho, #fff1b8);
	}

	.btn-fechar {
		flex: none;
		width: 36px;
		height: 36px;
		display: inline-grid;
		place-items: center;
		border: 1px solid rgba(255, 241, 184, 0.14);
		border-radius: 50%;
		background: rgba(255, 255, 255, 0.04);
		color: #f4eeee;
		cursor: pointer;
		transition:
			background-color 140ms var(--ease-saida),
			border-color 140ms var(--ease-saida),
			transform 110ms var(--ease-saida);
	}

	.btn-fechar:hover {
		background: rgba(255, 241, 184, 0.14);
		border-color: rgba(255, 241, 184, 0.42);
	}

	.btn-fechar:active {
		transform: scale(0.93);
	}

	/* Cartão de escopo (Global vs Ano específico) */
	.estudio-escopo {
		display: flex;
		flex-direction: column;
		gap: 7px;
		padding: 8px 12px;
		border-bottom: 1px solid rgba(255, 241, 184, 0.08);
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.045);
	}

	.escopo-seletor {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 4px;
		padding: 3px;
		border-radius: 11px;
		border: 1px solid rgba(255, 241, 184, 0.14);
		background: rgba(0, 0, 0, 0.36);
	}

	.escopo-btn {
		height: 29px;
		padding: 0 8px;
		border: 0;
		border-radius: 8px;
		background: transparent;
		color: #c9b5b8;
		font: inherit;
		font-size: 11.5px;
		font-weight: 600;
		cursor: pointer;
		transition:
			background-color 140ms var(--ease-saida),
			color 140ms var(--ease-saida);
	}

	.escopo-btn:hover {
		color: #fff1b8;
	}

	.escopo-btn.ativo {
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.24);
		color: #fff4d2;
		font-weight: 700;
		box-shadow: inset 0 0 0 1px rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.36);
	}

	.escopo-anos {
		display: flex;
		flex-wrap: wrap;
		gap: 5px;
	}

	.chip-ano {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		height: 26px;
		padding: 0 10px;
		border-radius: 999px;
		border: 1px solid rgba(255, 241, 184, 0.16);
		background: rgba(255, 255, 255, 0.03);
		color: #d6c3c6;
		font: inherit;
		font-size: 11.5px;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		cursor: pointer;
		transition:
			background-color 140ms var(--ease-saida),
			border-color 140ms var(--ease-saida),
			color 140ms var(--ease-saida);
	}

	.chip-ano:hover {
		border-color: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.45);
		color: #fff1b8;
	}

	.chip-ano.ativo {
		border-color: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.72);
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.22);
		color: #fff4d2;
	}

	.ponto-fixo {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--hall-ouro, #f2c14e);
		box-shadow: 0 0 6px var(--hall-ouro, #f2c14e);
	}

	.escopo-status {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.escopo-texto,
	.escopo-aviso {
		margin: 0;
		font-size: 11.5px;
		line-height: 1.38;
		color: #d9c6c8;
	}

	.escopo-texto strong,
	.escopo-aviso strong {
		color: #fff1b8;
	}

	.escopo-limpar {
		flex: none;
		padding: 4px 9px;
		border-radius: 8px;
		border: 1px solid rgba(255, 241, 184, 0.24);
		background: rgba(255, 255, 255, 0.05);
		color: #fff1b8;
		font: inherit;
		font-size: 11px;
		font-weight: 600;
		cursor: pointer;
		white-space: nowrap;
	}

	.escopo-limpar:hover:not(:disabled) {
		background: rgba(255, 241, 184, 0.14);
	}

	.escopo-limpar:disabled {
		opacity: 0.5;
		cursor: default;
	}

	/* Navegação por trilhas semânticas */
	.estudio-abas {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 8px 10px;
		border-bottom: 1px solid rgba(255, 241, 184, 0.08);
	}

	.trilha-abas {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.trilha-rotulo {
		flex: none;
		width: 58px;
		font-size: 9.5px;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: #9e868a;
	}

	.trilha-itens {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
		padding: 2px;
		border-radius: 11px;
		background: rgba(255, 255, 255, 0.03);
		border: 1px solid rgba(255, 241, 184, 0.07);
	}

	.aba-btn {
		flex: 1 1 auto;
		height: 28px;
		padding: 0 8px;
		border: 1px solid transparent;
		border-radius: 8px;
		background: transparent;
		color: #cbb5b8;
		font: inherit;
		font-size: 11.5px;
		font-weight: 600;
		cursor: pointer;
		touch-action: manipulation;
		white-space: nowrap;
		transition:
			background-color 140ms var(--ease-saida),
			color 140ms var(--ease-saida),
			border-color 140ms var(--ease-saida);
	}

	.aba-btn:hover {
		color: #fff1b8;
		background: rgba(255, 241, 184, 0.07);
	}

	.aba-btn.ativa {
		color: #1c0c04;
		background: linear-gradient(135deg, var(--hall-brilho, #fff1b8), var(--hall-ouro, #f2c14e));
		border-color: rgba(255, 241, 184, 0.6);
		font-weight: 700;
		box-shadow: 0 2px 10px rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.25);
	}

	.btn-revelar-cerimonia {
		width: 100%;
		padding: 5px 8px;
		border: 1px dashed rgba(255, 241, 184, 0.16);
		border-radius: 9px;
		background: transparent;
		color: #b59ea2;
		font: inherit;
		font-size: 11px;
		font-weight: 600;
		cursor: pointer;
		text-align: center;
		transition:
			color 140ms var(--ease-saida),
			border-color 140ms var(--ease-saida),
			background-color 140ms var(--ease-saida);
	}

	.btn-revelar-cerimonia:hover {
		color: #fff1b8;
		border-color: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.42);
		background: rgba(255, 241, 184, 0.04);
	}

	/* Corpo com cartões agrupados e espaçamento respirável */
	.estudio-corpo {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overflow-x: hidden;
		padding: 10px 10px 14px;
		scrollbar-width: thin;
		scrollbar-color: rgba(242, 193, 78, 0.35) transparent;
	}

	.bloco {
		display: flex;
		flex-direction: column;
		gap: 10px;
		min-width: 0;
	}

	.secao-card {
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 12px;
		border-radius: 14px;
		border: 1px solid rgba(255, 241, 184, 0.09);
		background: rgba(255, 255, 255, 0.028);
		min-width: 0;
	}

	.secao-card.destaque-sw {
		border-color: rgba(var(--hall-acento-rgb, 255, 51, 75), 0.34);
		background: linear-gradient(
			180deg,
			rgba(var(--hall-acento-rgb, 255, 51, 75), 0.07),
			rgba(255, 255, 255, 0.02)
		);
	}

	.secao-card-topo {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.secao-card-titulo {
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--hall-brilho, #fff1b8);
	}

	.secao-card-tag {
		padding: 2px 7px;
		border-radius: 999px;
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.14);
		color: var(--hall-ouro, #f2c14e);
		font-size: 10.5px;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.secao-acordeao {
		border-radius: 14px;
		border: 1px solid rgba(255, 241, 184, 0.09);
		background: rgba(255, 255, 255, 0.02);
		overflow: hidden;
	}

	.acordeao-topo {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 10px 12px;
		cursor: pointer;
		list-style: none;
	}

	.acordeao-topo::-webkit-details-marker {
		display: none;
	}

	.acordeao-dica {
		font-size: 11px;
		color: #b59ea2;
	}

	.acordeao-corpo {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 0 12px 12px;
	}

	.ajuda {
		margin: 0;
		font-size: 12px;
		line-height: 1.45;
		color: #bfa8ac;
	}

	/* Switch moderno acessível */
	.switch-linha {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 7px 9px;
		border-radius: 10px;
		border: 1px solid rgba(255, 241, 184, 0.07);
		background: rgba(0, 0, 0, 0.22);
		cursor: pointer;
		transition: border-color 140ms var(--ease-saida);
	}

	.switch-linha:hover {
		border-color: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.26);
	}

	.switch-texto {
		font-size: 12.5px;
		line-height: 1.35;
		color: #eadbdd;
	}

	.switch-controle {
		position: relative;
		flex: none;
		width: 36px;
		height: 20px;
		display: inline-flex;
		align-items: center;
	}

	.switch-controle input {
		position: absolute;
		inset: 0;
		opacity: 0;
		margin: 0;
		cursor: pointer;
	}

	.switch-trilho {
		width: 36px;
		height: 20px;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.14);
		border: 1px solid rgba(255, 241, 184, 0.2);
		position: relative;
		transition:
			background-color 160ms var(--ease-saida),
			border-color 160ms var(--ease-saida);
	}

	.switch-trilho::after {
		content: '';
		position: absolute;
		top: 2px;
		left: 2px;
		width: 14px;
		height: 14px;
		border-radius: 50%;
		background: #f4eeee;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
		transition: transform 160ms var(--ease-saida);
	}

	.switch-controle input:checked + .switch-trilho {
		background: var(--hall-ouro, #f2c14e);
		border-color: var(--hall-brilho, #fff1b8);
	}

	.switch-controle input:checked + .switch-trilho::after {
		transform: translateX(16px);
		background: #1a0c04;
	}

	.switch-controle input:focus-visible + .switch-trilho {
		outline: 2px solid var(--hall-brilho, #fff1b8);
		outline-offset: 2px;
	}

	/* Presets */
	.grade-presets {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 8px;
	}

	.preset-card {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 5px;
		padding: 10px;
		border-radius: 13px;
		border: 1px solid rgba(255, 241, 184, 0.12);
		background: rgba(255, 255, 255, 0.03);
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			border-color 150ms var(--ease-saida),
			background-color 150ms var(--ease-saida),
			transform 130ms var(--ease-saida);
	}

	.preset-card:hover {
		border-color: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.45);
		background: rgba(255, 255, 255, 0.06);
		transform: translateY(-1px);
	}

	.preset-card.ativo {
		border-color: var(--hall-ouro, #f2c14e);
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.14);
		box-shadow: 0 0 0 1px rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.4);
	}

	.preset-card.destaque-tema {
		grid-column: 1 / -1;
		padding: 8px;
		gap: 6px;
		border-color: rgba(var(--hall-acento-rgb, 255, 51, 75), 0.34);
		background: linear-gradient(160deg, rgba(22, 6, 10, 0.9), rgba(10, 18, 36, 0.92));
	}

	.preset-capa {
		position: relative;
		width: 100%;
		aspect-ratio: 16 / 7;
		border-radius: 9px;
		overflow: hidden;
		border: 1px solid rgba(255, 212, 71, 0.28);
		background: #040914;
	}

	.preset-capa-fundo {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.preset-capa-emblema {
		position: absolute;
		right: 10px;
		bottom: 8px;
		width: 44px;
		height: 44px;
		object-fit: contain;
		filter: drop-shadow(0 0 10px rgba(255, 46, 76, 0.72));
	}

	.preset-selo {
		position: absolute;
		top: 7px;
		left: 8px;
		padding: 2px 8px;
		border-radius: 999px;
		font-size: 9.5px;
		font-weight: 700;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: #fff4d4;
		background: rgba(20, 6, 10, 0.86);
		border: 1px solid rgba(255, 212, 71, 0.45);
	}

	.preset-amostras {
		display: inline-flex;
		gap: 5px;
	}

	.bolinha {
		width: 12px;
		height: 12px;
		border-radius: 50%;
		border: 1px solid rgba(255, 255, 255, 0.25);
	}

	.preset-nome {
		font-size: 12.5px;
		font-weight: 700;
		color: #f8f2f2;
	}

	.preset-desc {
		font-size: 11px;
		line-height: 1.35;
		color: #bfa8ac;
	}

	.linha-json {
		display: flex;
		gap: 8px;
	}

	.btn-mini {
		flex: 1;
		height: 33px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		border: 1px solid rgba(255, 241, 184, 0.18);
		border-radius: 9px;
		background: rgba(255, 255, 255, 0.04);
		color: #f4eeee;
		font: inherit;
		font-size: 12px;
		font-weight: 600;
		cursor: pointer;
	}

	.btn-mini:hover {
		background: rgba(255, 241, 184, 0.1);
	}

	.btn-mini.destaque {
		background: var(--hall-ouro, #f2c14e);
		color: #1c0c04;
		border-color: transparent;
		font-weight: 700;
	}

	.caixa-json {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.caixa-json textarea {
		width: 100%;
		box-sizing: border-box;
		padding: 8px 10px;
		border-radius: 10px;
		border: 1px solid rgba(255, 241, 184, 0.2);
		background: rgba(0, 0, 0, 0.45);
		color: #f4eeee;
		font-family: ui-monospace, monospace;
		font-size: 11.5px;
		resize: vertical;
	}

	.erro-mini {
		margin: 0;
		font-size: 12px;
		color: #ff8e97;
	}

	/* Cores */
	.grade-cores {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 7px;
	}

	.cor-item {
		display: flex;
		flex-direction: column;
		gap: 5px;
		padding: 8px 9px;
		border-radius: 10px;
		border: 1px solid rgba(255, 241, 184, 0.09);
		background: rgba(0, 0, 0, 0.24);
		font-size: 11.5px;
		color: #d7c4c7;
		cursor: pointer;
	}

	.cor-input-wrap {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.cor-input-wrap input[type='color'] {
		width: 26px;
		height: 24px;
		padding: 0;
		border: 1px solid rgba(255, 255, 255, 0.28);
		border-radius: 6px;
		background: transparent;
		cursor: pointer;
	}

	.cor-input-wrap code {
		font-size: 11px;
		color: #fff1b8;
		text-transform: uppercase;
	}

	/* Sliders */
	.grupo-sliders {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.slider-campo {
		display: flex;
		flex-direction: column;
		gap: 5px;
	}

	.slider-topo {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		font-size: 12px;
		color: #e4d4d6;
	}

	.slider-topo strong {
		padding: 1px 6px;
		border-radius: 6px;
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.12);
		color: var(--hall-brilho, #fff1b8);
		font-size: 11px;
		font-variant-numeric: tabular-nums;
	}

	.slider-campo input[type='range'] {
		width: 100%;
		accent-color: var(--hall-ouro, #f2c14e);
		cursor: pointer;
	}

	/* Campos de grupo e pills */
	.campo-grupo {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.rotulo-campo {
		display: flex;
		align-items: center;
		justify-content: space-between;
		font-size: 11.5px;
		font-weight: 600;
		color: #d6c2c5;
	}

	.pills {
		display: flex;
		flex-wrap: wrap;
		gap: 5px;
	}

	.pill {
		height: 30px;
		padding: 0 10px;
		border-radius: 9px;
		border: 1px solid rgba(255, 241, 184, 0.14);
		background: rgba(255, 255, 255, 0.03);
		color: #d9c7ca;
		font: inherit;
		font-size: 11.5px;
		font-weight: 600;
		cursor: pointer;
		transition:
			border-color 140ms var(--ease-saida),
			background-color 140ms var(--ease-saida),
			color 140ms var(--ease-saida);
	}

	.pill:hover {
		border-color: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.4);
		color: #fff1b8;
	}

	.pill.ativa {
		border-color: var(--hall-ouro, #f2c14e);
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.22);
		color: #fff4d4;
		font-weight: 700;
	}

	.lista-estilos {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 6px;
	}

	.estilo-btn {
		min-height: 36px;
		padding: 6px 9px;
		border-radius: 10px;
		border: 1px solid rgba(255, 241, 184, 0.13);
		background: rgba(255, 255, 255, 0.03);
		color: #e6d7d9;
		font: inherit;
		font-size: 11.5px;
		font-weight: 600;
		text-align: left;
		cursor: pointer;
	}

	.estilo-btn.ativo {
		border-color: var(--hall-ouro, #f2c14e);
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.2);
		color: #fff4d4;
		font-weight: 700;
	}

	.btn-testar {
		height: 36px;
		border-radius: 10px;
		border: 1px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.5);
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.16);
		color: #fff1b8;
		font: inherit;
		font-size: 12px;
		font-weight: 700;
		cursor: pointer;
	}

	.btn-testar:hover {
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.28);
	}

	/* Campos de texto (Intro / Encerramento) */
	.grupo-textos {
		display: flex;
		flex-direction: column;
		gap: 9px;
	}

	.campo-com-ajuda {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.campo-texto {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: 11.5px;
		font-weight: 600;
		color: #d7c4c7;
	}

	.campo-texto input,
	.campo-texto textarea {
		width: 100%;
		box-sizing: border-box;
		padding: 8px 10px;
		border-radius: 10px;
		border: 1px solid rgba(255, 241, 184, 0.16);
		background: rgba(0, 0, 0, 0.34);
		color: #f4eeee;
		font: inherit;
		font-size: 12.5px;
		font-weight: 400;
		line-height: 1.4;
		resize: vertical;
	}

	.campo-texto input:focus-visible,
	.campo-texto textarea:focus-visible {
		outline: 2px solid var(--hall-ouro, #f2c14e);
		outline-offset: 1px;
	}

	@media (hover: none), (max-width: 720px) {
		.campo-texto input,
		.campo-texto textarea,
		.caixa-json textarea {
			font-size: 16px;
		}
	}

	/* Roteiro da cerimônia */
	.roteiro-lista {
		display: flex;
		flex-direction: column;
		gap: 5px;
	}

	.roteiro-item {
		display: flex;
		align-items: center;
		gap: 9px;
		width: 100%;
		padding: 8px 10px;
		border-radius: 10px;
		border: 1px solid rgba(255, 241, 184, 0.1);
		background: rgba(0, 0, 0, 0.24);
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			border-color 140ms var(--ease-saida),
			background-color 140ms var(--ease-saida);
	}

	.roteiro-item:hover {
		border-color: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.42);
		background: rgba(255, 255, 255, 0.06);
	}

	.roteiro-item.ativo {
		border-color: var(--hall-ouro, #f2c14e);
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.16);
	}

	.roteiro-num {
		flex: none;
		width: 22px;
		height: 22px;
		display: inline-grid;
		place-items: center;
		border-radius: 7px;
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.16);
		color: var(--hall-brilho, #fff1b8);
		font-size: 11px;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.roteiro-icone {
		flex: none;
		width: 24px;
		height: 24px;
		object-fit: contain;
	}

	.roteiro-textos {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 1px;
	}

	.roteiro-tema {
		font-size: 10px;
		font-style: italic;
		color: var(--hall-ouro, #f2c14e);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.roteiro-rotulo {
		font-size: 12.5px;
		font-weight: 600;
		color: #f4eeee;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.roteiro-sub {
		font-size: 11px;
		color: #b7a0a4;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.roteiro-badge {
		flex: none;
		padding: 2px 7px;
		border-radius: 999px;
		background: var(--hall-ouro, #f2c14e);
		color: #1c0c04;
		font-size: 10px;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	/* Rodapé */
	.estudio-rodape {
		display: flex;
		gap: 8px;
		padding: 10px;
		border-top: 1px solid rgba(255, 241, 184, 0.09);
		background: rgba(0, 0, 0, 0.24);
	}

	.btn-rodape {
		flex: 1;
		height: 38px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		padding: 0 12px;
		border-radius: 11px;
		font: inherit;
		font-size: 12px;
		font-weight: 700;
		cursor: pointer;
		white-space: nowrap;
		transition:
			background-color 140ms var(--ease-saida),
			border-color 140ms var(--ease-saida),
			transform 110ms var(--ease-saida);
	}

	.btn-rodape.secundario {
		border: 1px solid rgba(255, 241, 184, 0.18);
		background: rgba(255, 255, 255, 0.04);
		color: #eadbdd;
	}

	.btn-rodape.secundario:hover {
		background: rgba(255, 241, 184, 0.1);
		color: #fff1b8;
	}

	.btn-rodape.primario {
		border: 1px solid rgba(255, 241, 184, 0.55);
		background: linear-gradient(135deg, var(--hall-brilho, #fff1b8), var(--hall-ouro, #f2c14e));
		color: #1c0c04;
		box-shadow: 0 4px 16px rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.28);
	}

	.btn-rodape.primario:hover:not(:disabled) {
		filter: brightness(1.06);
	}

	.btn-rodape:disabled {
		opacity: 0.55;
		cursor: default;
	}

	.btn-rodape:active:not(:disabled) {
		transform: scale(0.98);
	}

	@keyframes entrar-estudio {
		from {
			opacity: 0;
			transform: translateX(18px) scale(0.98);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@keyframes subir-estudio {
		from {
			opacity: 0;
			transform: translateY(18px);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.estudio-visual {
			animation: none;
		}
	}
</style>
