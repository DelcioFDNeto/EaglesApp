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
</script>

<script lang="ts">
	/**
	 * Estúdio Visual ao Vivo do Hall da Fama e do Eagles Awards.
	 *
	 * Fica acoplado na lateral direita (desktop) ou metade inferior (celular) com vidro translúcido
	 * para que cada alteração em cores, luzes, materiais PBR, efeitos 3D, partículas e tempos
	 * apareça instantaneamente no palco ou na vitrine atrás do painel.
	 */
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
		aoTestarExplosao = undefined,
		destinosRoteiro = [],
		aoIrParaDestino = undefined
	}: {
		aberto: boolean;
		secao?: SecaoEstudio;
		podeGerenciar?: boolean;
		/** `hall` destaca vitrine/cards; `cerimonia` destaca palco, cortina e tempos. */
		contexto?: 'hall' | 'cerimonia';
		/** Controlador visual isolado de uma edição anual (quando ativo, protege o tema do ano). */
		controladorEdicao?: EstadoVisualEdicao | null;
		/** Quando true (cerimônia ou página da edição), o estúdio atua somente na edição anual. */
		somenteEdicao?: boolean;
		aoTestarExplosao?: () => void;
		/** Etapas navegáveis ao vivo durante a apresentação da cerimônia (aba Roteiro). */
		destinosRoteiro?: DestinoRoteiroCerimonia[];
		aoIrParaDestino?: (id: string) => void;
	} = $props();

	const SECOES_VISUAIS: { id: SecaoEstudio; rotulo: string }[] = [
		{ id: 'temas', rotulo: 'Temas' },
		{ id: 'intro', rotulo: 'Intro' },
		{ id: 'encerramento', rotulo: 'Encerramento' },
		{ id: 'cores', rotulo: 'Cores' },
		{ id: 'luzes', rotulo: 'Luzes' },
		{ id: '3d', rotulo: '3D' },
		{ id: 'particulas', rotulo: 'Partículas' },
		{ id: 'tempos', rotulo: 'Tempos' }
	];

	const temRoteiro = $derived(contexto === 'cerimonia' && destinosRoteiro.length > 0);
	const SECOES = $derived(
		temRoteiro
			? [{ id: 'roteiro' as SecaoEstudio, rotulo: 'Roteiro' }, ...SECOES_VISUAIS]
			: SECOES_VISUAIS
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
	let importadorAberto = $state(false);
	let textoJson = $state('');
	let erroImport = $state<string | null>(null);
	let preferenciaEscopo = $state<'edicao' | 'global'>('edicao');

	const anoEdicaoAtiva = $derived(controladorEdicao?.anoEdicao ?? null);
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

	$effect(() => {
		// Ao trocar o ano visualizado, volta o foco para a edição aberta.
		void anoEdicaoAtiva;
		preferenciaEscopo = 'edicao';
	});

	function irParaDestino(id: string) {
		aoIrParaDestino?.(id);
		if (fecharAoNavegar) aberto = false;
	}

	const cfg = $derived(visualHall.config);
	const perfil = $derived(visualHall.perfilGrafico);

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
			await visualHall.salvarParaEquipe();
			toasts.sucesso(
				anoAlvo !== null
					? `Tema de ${anoAlvo} salvo para a equipe`
					: 'Visual salvo como padrão da equipe'
			);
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
			toasts.sucesso(`Edição ${anoEdicaoAtiva} voltou a usar o padrão global do Hall`);
		} catch (err) {
			const msg =
				err instanceof ErroHall
					? err.message
					: 'Não foi possível restaurar o padrão global desta edição.';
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
			<header class="estudio-topo">
				<div class="estudio-titulo-bloco">
					<span class="estudio-eyebrow">
						{editandoEdicao && anoEdicaoAtiva !== null
							? `Tema da edição ${anoEdicaoAtiva}`
							: 'Estúdio 3D em tempo real'}
					</span>
					<h2>Personalizar visual</h2>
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

			{#if temEdicaoAtiva && anoEdicaoAtiva !== null && (editandoEdicao || podeAlternarEscopo || edicaoTemTemaFixo)}
				<div class="estudio-escopo">
					{#if podeAlternarEscopo}
						<div class="escopo-seletor" role="group" aria-label="Escopo da personalização">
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
						</div>
					{/if}

					{#if editandoEdicao}
						<div class="escopo-status">
							<span class="escopo-texto">
								{#if edicaoTemTemaFixo}
									Tema próprio de <strong>{anoEdicaoAtiva}</strong> ({nomeTemaFixoEdicao}) · não
									muda com o Hall global.
								{:else}
									<strong>{anoEdicaoAtiva}</strong> herda o Hall global · salve para fixar um tema
									próprio deste ano.
								{/if}
							</span>
							{#if edicaoTemTemaFixo && podeGerenciar}
								<button
									type="button"
									class="escopo-limpar"
									disabled={visualHall.salvandoEquipe}
									onclick={voltarAoPadraoGlobal}
								>
									Usar padrão global
								</button>
							{/if}
						</div>
					{:else if edicaoTemTemaFixo}
						<p class="escopo-aviso">
							<strong>Eagles Awards {anoEdicaoAtiva}</strong> está fixado em
							<strong>{nomeTemaFixoEdicao}</strong> e não muda com ajustes no Hall global.
						</p>
					{/if}
				</div>
			{/if}

			<nav class="estudio-abas" aria-label="Categorias do estúdio visual">
				{#each SECOES as item (item.id)}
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
			</nav>

			<div class="estudio-corpo">
				{#if secao === 'roteiro' && temRoteiro}
					<div class="bloco">
						<p class="ajuda">
							Transite direto para a abertura, qualquer categoria ou o encerramento sem exibir os
							vencedores na tela.
						</p>
						<label class="toggle-linha">
							<input type="checkbox" bind:checked={fecharAoNavegar} />
							<span>Fechar painel ao trocar de cena</span>
						</label>

						{#if destinosAbertura.length > 0}
							<div class="roteiro-grupo">
								<span class="rotulo-campo">Abertura e introdução</span>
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
							<div class="roteiro-grupo">
								<span class="rotulo-campo">
									<span>Troféus e conquistas</span>
									<em class="tag-tier">{destinosTrofeus.length}</em>
								</span>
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
							<div class="roteiro-grupo">
								<span class="rotulo-campo">
									<span>Categorias</span>
									<em class="tag-tier">{destinosCategorias.filter((d) => d.numero).length}</em>
								</span>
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
							<div class="roteiro-grupo">
								<span class="rotulo-campo">Encerramento</span>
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
						<p class="ajuda">
							Escolha um clima cinematográfico pronto e depois ajuste cada cor, luz, efeito 3D ou
							tempo do seu jeito.
						</p>
						<label class="toggle-linha">
							<input type="checkbox" bind:checked={preservarTempos} />
							<span>Manter meus tempos e qualidade ao trocar de tema</span>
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
									<button type="button" class="btn-mini" onclick={() => (importadorAberto = false)}>
										Cancelar
									</button>
								</div>
							</div>
						{/if}
					</div>
				{:else if secao === 'intro'}
					<div class="bloco">
						<p class="ajuda">
							Configure uma introdução narrativa global antes das premiações (crawl 3D estilo Star
							Wars, cinema clássico ou Holonet) e o anúncio de todas as categorias da edição.
						</p>
						<div class="grupo-sliders">
							<label class="toggle-linha">
								<input
									type="checkbox"
									checked={cfg.introducao.ativa}
									onchange={(e) => {
										const v = e.currentTarget.checked;
										visualHall.atualizar((c) => (c.introducao.ativa = v));
									}}
								/>
								<span>Exibir introdução narrativa antes das premiações</span>
							</label>
							<label class="toggle-linha">
								<input
									type="checkbox"
									checked={cfg.introducao.mostrarCategorias}
									onchange={(e) => {
										const v = e.currentTarget.checked;
										visualHall.atualizar((c) => (c.introducao.mostrarCategorias = v));
									}}
								/>
								<span>Anunciar todas as categorias (1 por 1) após a introdução e troféus</span>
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
								<span>Mini história da edição (use linhas em branco para parágrafos)</span>
								<textarea
									rows="6"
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
				{:else if secao === 'encerramento'}
					<!-- Os textos da noite não são do tema: editar não troca o tema para "personalizado". -->
					<div class="bloco">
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
						<div class="grupo-sliders">
							<label class="toggle-linha">
								<input
									type="checkbox"
									checked={cfg.encerramento.creditos}
									onchange={(e) => {
										const v = e.currentTarget.checked;
										visualHall.atualizar((c) => (c.encerramento.creditos = v), false);
									}}
								/>
								<span>Rolar os créditos no fim, com cada categoria e quem venceu</span>
							</label>
						</div>
					</div>
				{:else if secao === 'cores'}
					<div class="bloco">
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

						<div class="grupo-sliders">
							<label class="slider-campo">
								<span class="slider-topo">
									<span>Metalicidade 3D (PBR)</span>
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
									<span>Intensidade do reflexo holográfico</span>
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
				{:else if secao === 'luzes'}
					<div class="bloco">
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
							<label class="toggle-linha">
								<input
									type="checkbox"
									checked={cfg.luzes.feixesVolumetricos}
									onchange={(e) => {
										const v = e.currentTarget.checked;
										visualHall.atualizar((c) => (c.luzes.feixesVolumetricos = v));
									}}
								/>
								<span>Feixes volumétricos 3D (God-Rays)</span>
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
				{:else if secao === '3d'}
					<div class="bloco">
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
								Em “Foto inteira”, retratos detalhados e pôsteres aparecem completos no card sem
								corte em círculo.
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
								Em “Um por um em 3D”, cada conquista da equipe entra em destaque individual com
								troféu 3D giratório, foto e descrição abaixo.
							</p>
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
							<span class="rotulo-campo">
								Qualidade gráfica <em class="tag-tier">Ativa: {perfil.tier}</em>
							</span>
							<div class="pills">
								{#each QUALIDADES_GRAFICAS as q (q)}
									<button
										type="button"
										class="pill"
										class:ativa={cfg.efeitos3d.qualidade === q}
										onclick={() => visualHall.atualizar((c) => (c.efeitos3d.qualidade = q), false)}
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
							<label class="toggle-linha">
								<input
									type="checkbox"
									checked={cfg.efeitos3d.rotacaoAutomatica}
									onchange={(e) => {
										const v = e.currentTarget.checked;
										visualHall.atualizar((c) => (c.efeitos3d.rotacaoAutomatica = v));
									}}
								/>
								<span>Giro automático do troféu 3D</span>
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
										max="2.5"
										step="0.05"
										value={cfg.efeitos3d.velocidadeRotacao}
										oninput={(e) => {
											const v = Number(e.currentTarget.value);
											visualHall.atualizar((c) => (c.efeitos3d.velocidadeRotacao = v));
										}}
									/>
								</label>
							{/if}
							<label class="toggle-linha">
								<input
									type="checkbox"
									checked={cfg.efeitos3d.orbitarTrofeu}
									onchange={(e) => {
										const v = e.currentTarget.checked;
										visualHall.atualizar((c) => (c.efeitos3d.orbitarTrofeu = v));
									}}
								/>
								<span>Permitir girar troféu 360° arrastando</span>
							</label>
							<label class="toggle-linha">
								<input
									type="checkbox"
									checked={cfg.efeitos3d.cortina3D}
									onchange={(e) => {
										const v = e.currentTarget.checked;
										visualHall.atualizar((c) => (c.efeitos3d.cortina3D = v));
									}}
								/>
								<span>Cortina 3D com física de veludo (shader)</span>
							</label>
							<label class="toggle-linha">
								<input
									type="checkbox"
									checked={cfg.efeitos3d.audioReativo}
									onchange={(e) => {
										const v = e.currentTarget.checked;
										visualHall.atualizar((c) => (c.efeitos3d.audioReativo = v));
									}}
								/>
								<span>Luzes reativas ao som da cerimônia</span>
							</label>
							{#if cfg.efeitos3d.cenarioTema === 'star-wars'}
								<label class="toggle-linha">
									<input
										type="checkbox"
										checked={cfg.efeitos3d.usarAssetsTematicos}
										onchange={(e) => {
											const v = e.currentTarget.checked;
											visualHall.atualizar((c) => (c.efeitos3d.usarAssetsTematicos = v));
										}}
									/>
									<span>Usar assets Star Wars (galáxia, comportas, brasão e Águia Jedi)</span>
								</label>
								<label class="toggle-linha">
									<input
										type="checkbox"
										checked={cfg.efeitos3d.sabresCruzados}
										onchange={(e) => {
											const v = e.currentTarget.checked;
											visualHall.atualizar((c) => (c.efeitos3d.sabresCruzados = v));
										}}
									/>
									<span>Sabres de luz cruzados no palco 3D</span>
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
										<span>Projeção holográfica & Holocron 3D</span>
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
							{/if}
						</div>
					</div>
				{:else if secao === 'particulas'}
					<div class="bloco">
						<div class="campo-grupo">
							<span class="rotulo-campo">Estilo de partículas 3D</span>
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
							<label class="toggle-linha">
								<input
									type="checkbox"
									checked={cfg.particulas.chuvaPenas}
									onchange={(e) => {
										const v = e.currentTarget.checked;
										visualHall.atualizar((c) => (c.particulas.chuvaPenas = v));
									}}
								/>
								<span>Chuva de penas da águia nas revelações</span>
							</label>
							<label class="toggle-linha">
								<input
									type="checkbox"
									checked={cfg.particulas.ondaChoque}
									onchange={(e) => {
										const v = e.currentTarget.checked;
										visualHall.atualizar((c) => (c.particulas.ondaChoque = v));
									}}
								/>
								<span>Anel de onda de choque 3D ao revelar vencedor</span>
							</label>
						</div>

						{#if aoTestarExplosao}
							<button type="button" class="btn-testar" onclick={aoTestarExplosao}>
								Testar explosão de palco agora
							</button>
						{/if}
					</div>
				{:else if secao === 'tempos'}
					<div class="bloco">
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

						<div class="grupo-sliders">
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
		top: 16px;
		right: 16px;
		bottom: 16px;
		z-index: 80;
		width: min(416px, calc(100vw - 32px));
		display: flex;
		pointer-events: auto;
		animation: entrar-estudio 320ms cubic-bezier(0.19, 1, 0.22, 1) both;
	}

	.estudio-visual.em-cerimonia {
		bottom: 84px;
	}

	@media (max-width: 720px) {
		.estudio-visual {
			top: auto;
			left: 8px;
			right: 8px;
			bottom: 8px;
			width: auto;
			height: min(58dvh, 470px);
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
		border: 1px solid rgba(255, 241, 184, 0.18);
		background: rgba(14, 7, 10, 0.93);
		backdrop-filter: blur(22px) saturate(1.25);
		box-shadow:
			0 24px 64px rgba(0, 0, 0, 0.78),
			inset 0 1px 0 rgba(255, 241, 184, 0.16);
		color: #f4eeee;
	}

	.estudio-topo {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 10px 12px 10px 14px;
		border-bottom: 1px solid rgba(255, 241, 184, 0.1);
	}

	.estudio-titulo-bloco {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.estudio-eyebrow {
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.16em;
		text-transform: uppercase;
		color: var(--hall-ouro, #f2c14e);
	}

	.estudio-topo h2 {
		margin: 0;
		font-family: var(--fonte-titulo);
		font-size: 18px;
		font-weight: 700;
		line-height: 1.15;
		color: #f4eeee;
	}

	.btn-fechar {
		width: 40px;
		height: 40px;
		display: inline-grid;
		place-items: center;
		border: 1px solid rgba(255, 241, 184, 0.16);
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

	.estudio-escopo {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 8px 12px;
		border-bottom: 1px solid rgba(255, 241, 184, 0.09);
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.05);
	}

	.escopo-seletor {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 4px;
		padding: 3px;
		border-radius: 10px;
		border: 1px solid rgba(255, 241, 184, 0.14);
		background: rgba(0, 0, 0, 0.34);
	}

	.escopo-btn {
		height: 28px;
		padding: 0 8px;
		border: 0;
		border-radius: 7px;
		background: transparent;
		color: #cbb5b8;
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
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.22);
		color: #fff1b8;
		font-weight: 700;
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
		padding: 4px 8px;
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

	.estudio-abas {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
		padding: 8px 10px;
		border-bottom: 1px solid rgba(255, 241, 184, 0.08);
	}

	.aba-btn {
		flex: none;
		height: 30px;
		padding: 0 9px;
		border: 1px solid transparent;
		border-radius: 999px;
		background: transparent;
		color: #cbb5b8;
		font: inherit;
		font-size: 12px;
		font-weight: 600;
		cursor: pointer;
		touch-action: manipulation;
		transition:
			background-color 150ms var(--ease-saida),
			color 150ms var(--ease-saida),
			border-color 150ms var(--ease-saida);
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
	}

	.estudio-corpo {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: 12px 14px;
	}

	.bloco {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.ajuda {
		margin: 0;
		font-size: 12.5px;
		line-height: 1.45;
		color: #cbb5b8;
	}

	.roteiro-grupo {
		display: flex;
		flex-direction: column;
		gap: 7px;
	}

	.roteiro-lista {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.roteiro-item {
		display: flex;
		align-items: center;
		gap: 9px;
		width: 100%;
		min-height: 44px;
		padding: 8px 11px;
		border-radius: 12px;
		border: 1px solid rgba(255, 241, 184, 0.14);
		background: rgba(255, 255, 255, 0.035);
		color: #f4eeee;
		font: inherit;
		text-align: left;
		cursor: pointer;
		touch-action: manipulation;
		transition:
			transform 130ms var(--ease-saida),
			border-color 150ms var(--ease-saida),
			background-color 150ms var(--ease-saida);
	}

	.roteiro-item:hover {
		border-color: rgba(242, 193, 78, 0.55);
		background: rgba(242, 193, 78, 0.1);
		transform: translateX(2px);
	}

	.roteiro-item.ativo {
		border-color: var(--hall-ouro, #f2c14e);
		background: rgba(242, 193, 78, 0.18);
		box-shadow: inset 0 0 0 1px rgba(255, 241, 184, 0.25);
	}

	.roteiro-num {
		font-family: var(--fonte-mono);
		font-size: 11.5px;
		font-weight: 700;
		color: var(--hall-acento, #ff334b);
		flex: none;
		min-width: 20px;
	}

	.roteiro-icone {
		width: 26px;
		height: 26px;
		object-fit: contain;
		flex: none;
		filter: drop-shadow(0 0 6px rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.35));
	}

	.roteiro-textos {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 1px;
	}

	.roteiro-tema {
		font-size: 10.5px;
		font-weight: 700;
		color: var(--hall-ouro, #f2c14e);
		line-height: 1.2;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.roteiro-rotulo {
		font-size: 13px;
		font-weight: 700;
		color: #fff6e6;
		line-height: 1.25;
		overflow-wrap: anywhere;
	}

	.roteiro-sub {
		font-size: 11.5px;
		color: #cbb5b8;
		line-height: 1.25;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.roteiro-badge {
		flex: none;
		padding: 2px 8px;
		border-radius: 999px;
		background: linear-gradient(135deg, var(--hall-brilho, #fff1b8), var(--hall-ouro, #f2c14e));
		color: #1f0d04;
		font-size: 10.5px;
		font-weight: 800;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.grade-presets {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 8px;
	}

	.preset-card {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 4px;
		padding: 10px;
		border-radius: 14px;
		border: 1px solid rgba(255, 241, 184, 0.14);
		background: rgba(255, 255, 255, 0.035);
		color: #f4eeee;
		text-align: left;
		font: inherit;
		cursor: pointer;
		transition:
			transform 140ms var(--ease-saida),
			border-color 150ms var(--ease-saida),
			background-color 150ms var(--ease-saida);
	}

	.preset-card:hover {
		border-color: rgba(242, 193, 78, 0.52);
		background: rgba(242, 193, 78, 0.08);
		transform: translateY(-1px);
	}

	.preset-card.ativo {
		border-color: var(--hall-ouro, #f2c14e);
		background: rgba(242, 193, 78, 0.15);
		box-shadow: inset 0 0 0 1px rgba(255, 241, 184, 0.25);
	}

	.preset-card.destaque-tema {
		grid-column: 1 / -1;
		padding: 10px;
		gap: 6px;
		background: linear-gradient(
			145deg,
			rgba(255, 51, 75, 0.12),
			rgba(255, 212, 71, 0.08) 55%,
			rgba(140, 20, 32, 0.14)
		);
		border-color: rgba(255, 212, 71, 0.36);
	}

	.preset-card.destaque-tema.ativo {
		border-color: #ffd447;
		box-shadow:
			0 0 22px rgba(255, 51, 75, 0.28),
			inset 0 0 0 1px rgba(255, 212, 71, 0.4);
	}

	.preset-capa {
		position: relative;
		width: 100%;
		height: 82px;
		border-radius: 10px;
		overflow: hidden;
		border: 1px solid rgba(255, 212, 71, 0.2);
		background: #090306;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.preset-capa-fundo {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		opacity: 0.92;
	}

	.preset-capa-emblema {
		position: relative;
		z-index: 1;
		width: 64px;
		height: 64px;
		object-fit: contain;
		filter: drop-shadow(0 0 12px rgba(255, 51, 75, 0.72))
			drop-shadow(0 0 18px rgba(255, 212, 71, 0.38));
	}

	.preset-selo {
		position: absolute;
		top: 6px;
		right: 6px;
		z-index: 2;
		padding: 2px 7px;
		border-radius: 999px;
		background: rgba(14, 4, 8, 0.86);
		border: 1px solid rgba(255, 212, 71, 0.5);
		color: #fff4d4;
		font-size: 9.5px;
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.preset-amostras {
		display: inline-flex;
		gap: 4px;
		margin-bottom: 2px;
	}

	.bolinha {
		width: 14px;
		height: 14px;
		border-radius: 50%;
		border: 1px solid rgba(255, 255, 255, 0.28);
	}

	.preset-nome {
		font-family: var(--fonte-titulo);
		font-size: 13.5px;
		font-weight: 700;
		color: #fff6da;
	}

	.preset-desc {
		font-size: 11.5px;
		line-height: 1.3;
		color: #cbb5b8;
	}

	.grade-cores {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;
	}

	.cor-item {
		display: flex;
		flex-direction: column;
		gap: 5px;
		padding: 8px 10px;
		border-radius: 12px;
		border: 1px solid rgba(255, 241, 184, 0.12);
		background: rgba(255, 255, 255, 0.03);
		font-size: 12px;
		font-weight: 600;
		color: #e6d5d8;
	}

	.cor-input-wrap {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.cor-input-wrap input[type='color'] {
		width: 30px;
		height: 26px;
		padding: 0;
		border: 1px solid rgba(255, 255, 255, 0.25);
		border-radius: 7px;
		background: transparent;
		cursor: pointer;
	}

	.cor-input-wrap code {
		font-family: var(--fonte-mono);
		font-size: 11.5px;
		color: #cbb5b8;
		text-transform: uppercase;
	}

	.grupo-sliders {
		display: flex;
		flex-direction: column;
		gap: 11px;
	}

	.grupo-textos {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.campo-com-ajuda {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.campo-texto {
		display: flex;
		flex-direction: column;
		gap: 5px;
		font-size: 12px;
		font-weight: 600;
		color: #e6d5d8;
	}

	.campo-texto input[type='text'],
	.campo-texto textarea {
		width: 100%;
		box-sizing: border-box;
		padding: 8px 10px;
		border-radius: 10px;
		border: 1px solid rgba(255, 241, 184, 0.2);
		background: rgba(0, 0, 0, 0.36);
		color: #f7f0f1;
		font: inherit;
		font-size: 12.5px;
		line-height: 1.4;
		resize: vertical;
	}

	.campo-texto input[type='text']:focus,
	.campo-texto textarea:focus {
		outline: none;
		border-color: var(--hall-ouro, #f2c14e);
		box-shadow: 0 0 0 2px rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.2);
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
		font-size: 12.5px;
		color: #e6d5d8;
	}

	.slider-topo strong {
		font-family: var(--fonte-mono);
		font-size: 12px;
		color: var(--hall-brilho, #fff1b8);
		font-variant-numeric: tabular-nums;
	}

	.slider-campo input[type='range'] {
		width: 100%;
		accent-color: var(--hall-ouro, #f2c14e);
		cursor: pointer;
	}

	.toggle-linha {
		display: flex;
		align-items: center;
		gap: 9px;
		padding: 8px 10px;
		border-radius: 12px;
		border: 1px solid rgba(255, 241, 184, 0.1);
		background: rgba(255, 255, 255, 0.03);
		font-size: 12.5px;
		color: #f0e4e6;
		cursor: pointer;
	}

	.toggle-linha input {
		width: 18px;
		height: 18px;
		margin: 0;
		flex: none;
		accent-color: var(--hall-ouro, #f2c14e);
	}

	.campo-grupo {
		display: flex;
		flex-direction: column;
		gap: 7px;
	}

	.rotulo-campo {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		font-size: 12.5px;
		font-weight: 700;
		color: #e6d5d8;
	}

	.tag-tier {
		font-style: normal;
		font-size: 11px;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		padding: 2px 8px;
		border-radius: 999px;
		background: rgba(242, 193, 78, 0.16);
		color: var(--hall-brilho, #fff1b8);
	}

	.pills {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.pill {
		height: 34px;
		padding: 0 11px;
		border-radius: 999px;
		border: 1px solid rgba(255, 241, 184, 0.18);
		background: rgba(255, 255, 255, 0.035);
		color: #e6d5d8;
		font: inherit;
		font-size: 12px;
		font-weight: 600;
		cursor: pointer;
		transition:
			background-color 140ms var(--ease-saida),
			border-color 140ms var(--ease-saida);
	}

	.pill.ativa {
		border-color: var(--hall-ouro, #f2c14e);
		background: rgba(242, 193, 78, 0.22);
		color: #fff7dc;
	}

	.lista-estilos {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.estilo-btn {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 38px;
		padding: 6px 12px;
		border-radius: 12px;
		border: 1px solid rgba(255, 241, 184, 0.14);
		background: rgba(255, 255, 255, 0.03);
		color: #e6d5d8;
		font: inherit;
		font-size: 13px;
		font-weight: 600;
		text-align: left;
		cursor: pointer;
	}

	.estilo-btn.ativo {
		border-color: var(--hall-ouro, #f2c14e);
		background: rgba(242, 193, 78, 0.18);
		color: #fff7dc;
	}

	.btn-testar {
		min-height: 42px;
		padding: 0 14px;
		border: 1px solid var(--hall-ouro, #f2c14e);
		border-radius: 999px;
		background: rgba(242, 193, 78, 0.18);
		color: #fff6da;
		font: inherit;
		font-size: 13px;
		font-weight: 700;
		cursor: pointer;
	}

	.btn-testar:hover {
		background: rgba(242, 193, 78, 0.28);
	}

	.linha-json {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.btn-mini {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		height: 34px;
		padding: 0 12px;
		border-radius: 999px;
		border: 1px solid rgba(255, 241, 184, 0.18);
		background: rgba(255, 255, 255, 0.04);
		color: #f4eeee;
		font: inherit;
		font-size: 12px;
		font-weight: 600;
		cursor: pointer;
	}

	.btn-mini.destaque {
		border-color: var(--hall-ouro, #f2c14e);
		background: rgba(242, 193, 78, 0.2);
		color: #fff6da;
	}

	.caixa-json {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.caixa-json textarea {
		width: 100%;
		box-sizing: border-box;
		padding: 8px;
		border-radius: 10px;
		border: 1px solid rgba(255, 241, 184, 0.2);
		background: rgba(0, 0, 0, 0.45);
		color: #f4eeee;
		font-family: var(--fonte-mono);
		font-size: 11px;
		resize: vertical;
	}

	.erro-mini {
		margin: 0;
		font-size: 12px;
		color: #ff8e96;
	}

	.estudio-rodape {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 10px 12px;
		border-top: 1px solid rgba(255, 241, 184, 0.1);
	}

	.btn-rodape {
		flex: 1;
		min-height: 40px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		padding: 0 12px;
		border-radius: 999px;
		font: inherit;
		font-size: 13px;
		font-weight: 700;
		cursor: pointer;
		touch-action: manipulation;
	}

	.btn-rodape.secundario {
		border: 1px solid rgba(255, 241, 184, 0.22);
		background: rgba(255, 255, 255, 0.05);
		color: #f4eeee;
	}

	.btn-rodape.primario {
		border: 0;
		background: linear-gradient(135deg, var(--hall-brilho, #fff1b8), var(--hall-ouro, #f2c14e));
		color: #200e04;
	}

	.btn-rodape:disabled {
		opacity: 0.55;
		cursor: default;
	}

	@keyframes entrar-estudio {
		from {
			opacity: 0;
			transform: translateX(22px) scale(0.98);
		}
	}

	@keyframes subir-estudio {
		from {
			opacity: 0;
			transform: translateY(28px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.estudio-visual {
			animation: none;
		}
	}
</style>
