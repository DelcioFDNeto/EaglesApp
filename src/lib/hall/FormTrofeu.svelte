<script lang="ts">
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Chips from '$ui/Chips.svelte';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import Icone from '$ui/Icone.svelte';
	import Segmentos from '$ui/Segmentos.svelte';
	import { buscarFotoUrl } from '$lib/api';
	import { toasts } from '$lib/toasts.svelte';
	import {
		EMBLEMAS,
		FORMAS_GENERICAS,
		METAIS,
		MODELOS_EXCLUSIVOS,
		ROTULO_EMBLEMA,
		ROTULO_FORMA,
		ROTULO_METAL,
		ehFormaExclusiva,
		formatoDaArte,
		modeloExclusivoDaForma,
		type Emblema,
		type Forma,
		type FormaGenerica,
		type FormatoArte,
		type Metal,
		type ModeloTrofeuExclusivo
	} from '$shared/hall/colecao';
	import { trofeuEntrada } from '$shared/hall/esquemas';
	import { LIMITE_FOTOS, anoAtual, erroDoAno } from '$shared/hall/regras';
	import type { EventoParaTrofeuApi, TrofeuApi } from '$shared/hall/tipos';
	import { ErroHall, apagarArquivo, enviarImagem, eventosDoAno, salvarTrofeu } from './api';
	import QuadroArte from './QuadroArte.svelte';
	import Trofeu from './Trofeu.svelte';
	import Trofeu3D from './Trofeu3D.svelte';
	import { visualHall } from './visual.svelte';

	let { inicial }: { inicial: TrofeuApi | null } = $props();

	type ModoEvento = 'agenda' | 'digitar' | 'nenhum';
	type ModoDesenho = 'generico' | 'exclusivo';
	/** Uma imagem do troféu: o arquivo na API e a URL local para mostrar na tela. */
	type Imagem = { arquivoId: string; url: string; local: string | null };

	const FALHA = 'Não foi possível salvar. Tente de novo.';
	const uid = $props.id();
	// O formulário começa com o troféu que veio (na edição); depois disso, é da pessoa.
	const ini = untrack(() => inicial);

	let nome = $state(ini?.nome ?? '');
	let anoTexto = $state(String(ini?.ano ?? anoAtual()));
	let modoEvento = $state<ModoEvento>(
		ini ? (ini.evento ? (ini.evento.id ? 'agenda' : 'digitar') : 'nenhum') : 'agenda'
	);
	let eventoId = $state(ini?.evento?.id ?? '');
	let eventoNome = $state(ini?.evento && !ini.evento.id ? ini.evento.titulo : '');
	let modoDesenho = $state<ModoDesenho>(ehFormaExclusiva(ini?.forma) ? 'exclusivo' : 'generico');
	let forma = $state<string | null>(ini?.forma ?? null);
	let emblema = $state<string | null>(ini?.emblema ?? null);
	let metal = $state<string | null>(ini?.metal ?? 'ouro');
	let ultimaFormaGenerica: string | null = ehFormaExclusiva(ini?.forma)
		? null
		: (ini?.forma ?? null);
	let previa3D = $state(false);
	let arte = $state<(Imagem & { formato: FormatoArte }) | null>(
		ini?.arte
			? { arquivoId: ini.arte.arquivoId, url: ini.arte.url, formato: ini.arte.formato, local: null }
			: null
	);
	let texto = $state(ini?.texto ?? '');
	let fotos = $state<Imagem[]>(
		ini?.fotos.map((f) => ({ arquivoId: f.arquivoId, url: f.url, local: null })) ?? []
	);

	let erros = $state<Record<string, string | undefined>>({});
	let erroGeral = $state<string | null>(null);
	let salvando = $state(false);
	let enviandoArte = $state(false);
	let progressoFotos = $state<{ feitas: number; total: number } | null>(null);
	let avisoFotos = $state<string | null>(null);

	let inputArte: HTMLInputElement | undefined = $state();
	let formEl: HTMLFormElement | undefined = $state();

	// Imagens enviadas nesta tela: se a pessoa sair sem salvar, elas não ficam soltas na API.
	const enviadasNestaTela = new Set<string>();
	const urlsLocais = new Set<string>();
	let salvo = false;
	let saindo = false;
	let confirmarSaida = $state(false);
	let destinoPendente = $state<string | null>(null);

	const assinaturaInicial = JSON.stringify({
		nome: ini?.nome ?? '',
		anoTexto: String(ini?.ano ?? anoAtual()),
		modoEvento: ini ? (ini.evento ? (ini.evento.id ? 'agenda' : 'digitar') : 'nenhum') : 'agenda',
		eventoId: ini?.evento?.id ?? '',
		eventoNome: ini?.evento && !ini.evento.id ? ini.evento.titulo : '',
		forma: ini?.forma ?? null,
		emblema: ini?.emblema ?? null,
		metal: ini?.metal ?? 'ouro',
		arteId: ini?.arte?.arquivoId ?? null,
		texto: ini?.texto ?? '',
		fotos: ini?.fotos.map((f) => f.arquivoId) ?? []
	});

	const mudou = $derived(
		JSON.stringify({
			nome,
			anoTexto,
			modoEvento,
			eventoId,
			eventoNome,
			forma,
			emblema,
			metal,
			arteId: arte?.arquivoId ?? null,
			texto,
			fotos: fotos.map((f) => f.arquivoId)
		}) !== assinaturaInicial
	);

	beforeNavigate((nav) => {
		if (!mudou || salvo || saindo) return;
		if (nav.type === 'leave') {
			nav.cancel();
			return;
		}
		if (nav.to?.url) {
			nav.cancel();
			destinoPendente = `${nav.to.url.pathname}${nav.to.url.search}${nav.to.url.hash}`;
			confirmarSaida = true;
		}
	});

	function confirmarDescartar() {
		const alvo = destinoPendente;
		confirmarSaida = false;
		destinoPendente = null;
		saindo = true;
		if (alvo) void goto(alvo);
	}

	const OPCOES_EVENTO: { valor: ModoEvento; rotulo: string }[] = [
		{ valor: 'agenda', rotulo: 'Da agenda' },
		{ valor: 'digitar', rotulo: 'Digitar' },
		{ valor: 'nenhum', rotulo: 'Sem evento' }
	];
	const OPCOES_DESENHO: { valor: ModoDesenho; rotulo: string }[] = [
		{ valor: 'generico', rotulo: 'Genérico' },
		{ valor: 'exclusivo', rotulo: 'Modelo exclusivo' }
	];
	const opcoes = <K extends string>(chaves: readonly K[], rotulos: Record<K, string>) =>
		chaves.map((chave) => ({ chave, rotulo: rotulos[chave] }));

	function selecionarModeloExclusivo(modelo: ModeloTrofeuExclusivo) {
		forma = modelo.chave;
		emblema = modelo.emblemaPadrao;
		metal = modelo.metalPadrao;
	}

	$effect(() => {
		const modo = modoDesenho;
		untrack(() => {
			if (modo === 'exclusivo') {
				if (forma && !ehFormaExclusiva(forma)) ultimaFormaGenerica = forma;
				if (!ehFormaExclusiva(forma)) {
					selecionarModeloExclusivo(MODELOS_EXCLUSIVOS[0]!);
				}
			} else if (ehFormaExclusiva(forma)) {
				forma = ultimaFormaGenerica;
				previa3D = false;
			}
		});
	});

	const anoNumero = $derived(/^\d{4}$/.test(anoTexto.trim()) ? Number(anoTexto.trim()) : null);
	const anoValido = $derived(anoNumero !== null && erroDoAno(anoNumero) === null);
	const modeloExclusivoAtual = $derived(modeloExclusivoDaForma(forma));
	const previaCompleta = $derived(
		modeloExclusivoAtual !== null || (forma !== null && emblema !== null)
	);
	const ocupado = $derived(salvando || enviandoArte || progressoFotos !== null);

	// O erro de um campo some assim que a pessoa mexe nele.
	const LEITURAS: [string, () => unknown][] = [
		['nome', () => nome],
		['ano', () => anoTexto],
		['eventoId', () => [modoEvento, eventoId]],
		['eventoNome', () => [modoEvento, eventoNome]],
		['forma', () => forma],
		['emblema', () => emblema],
		['metal', () => metal],
		['texto', () => texto]
	];
	for (const [campo, ler] of LEITURAS) {
		$effect(() => {
			ler();
			untrack(() => {
				if (erros[campo]) erros = { ...erros, [campo]: undefined };
			});
		});
	}

	/** Leva a pessoa ao primeiro erro: quem tocou em Salvar está no fim do formulário. */
	async function mostrarPrimeiroErro() {
		await tick();
		const alvo = formEl?.querySelector<HTMLElement>(
			'[aria-invalid="true"], .chips:has(.erro) [role="radio"], .erro'
		);
		if (!alvo) return;
		alvo.scrollIntoView({ block: 'center' });
		alvo.focus({ preventScroll: true });
	}

	// ---- Eventos da agenda do ano ----------------------------------------------------
	let eventos = $state<EventoParaTrofeuApi[]>([]);
	let carregandoEventos = $state(false);
	let erroEventos = $state<string | null>(null);

	$effect(() => {
		if (modoEvento !== 'agenda' || !anoValido || anoNumero === null) return;
		const ano = anoNumero;
		let vivo = true;
		carregandoEventos = true;
		erroEventos = null;
		eventosDoAno(ano)
			.then((lista) => {
				if (!vivo) return;
				eventos = lista;
				if (eventoId && !lista.some((e) => e.id === eventoId)) eventoId = '';
			})
			.catch((e) => {
				if (vivo)
					erroEventos = e instanceof ErroHall ? e.message : 'Não foi possível carregar os eventos.';
			})
			.finally(() => {
				if (vivo) carregandoEventos = false;
			});
		return () => {
			vivo = false;
		};
	});

	const dataDoEvento = (iso: string) =>
		new Date(iso).toLocaleDateString('pt-BR', {
			day: 'numeric',
			month: 'long',
			timeZone: 'America/Sao_Paulo'
		});

	// ---- Imagens ------------------------------------------------------------------------
	function urlLocal(arquivo: File): string {
		const url = URL.createObjectURL(arquivo);
		urlsLocais.add(url);
		return url;
	}

	/** Uma imagem enviada nesta tela e que saiu do formulário: apaga já na API. */
	function descartar(imagem: Imagem | null) {
		if (!imagem || !enviadasNestaTela.has(imagem.arquivoId)) return;
		enviadasNestaTela.delete(imagem.arquivoId);
		void apagarArquivo(imagem.arquivoId).catch(() => {});
	}

	onMount(() => {
		// Na edição, a arte e as fotos salvas vêm da API autenticada.
		const salvas = [...(arte ? [arte] : []), ...fotos];
		for (const imagem of salvas) {
			void buscarFotoUrl(imagem.url).then((local) => {
				if (!local) return;
				if (arte?.arquivoId === imagem.arquivoId) arte = { ...arte, local };
				fotos = fotos.map((f) => (f.arquivoId === imagem.arquivoId ? { ...f, local } : f));
			});
		}
	});

	onDestroy(() => {
		if (!salvo) {
			for (const id of enviadasNestaTela) void apagarArquivo(id).catch(() => {});
		}
		for (const url of urlsLocais) URL.revokeObjectURL(url);
	});

	async function escolherArte(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const arquivo = input.files?.[0];
		input.value = '';
		if (!arquivo) return;
		erros = { ...erros, arte: undefined };
		enviandoArte = true;
		try {
			// O formato do quadro sai do tamanho da imagem: a arte nunca é cortada.
			const bitmap = await createImageBitmap(arquivo);
			const formato = formatoDaArte(bitmap.width, bitmap.height);
			bitmap.close();
			const enviada = await enviarImagem(arquivo, 'trofeu_arte');
			enviadasNestaTela.add(enviada.id);
			descartar(arte);
			arte = { arquivoId: enviada.id, url: enviada.url, local: urlLocal(arquivo), formato };
		} catch (err) {
			erros = {
				...erros,
				arte:
					err instanceof ErroHall
						? err.message
						: 'Não foi possível ler esta imagem. Use JPEG, PNG ou WebP.'
			};
		} finally {
			enviandoArte = false;
		}
	}

	function tirarArte() {
		descartar(arte);
		arte = null;
	}

	async function escolherFotos(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const arquivos = [...(input.files ?? [])];
		input.value = '';
		if (arquivos.length === 0) return;
		const aceitos = arquivos.slice(0, Math.max(LIMITE_FOTOS - fotos.length, 0));
		const fora = arquivos.length - aceitos.length;
		avisoFotos =
			fora === 0
				? null
				: fora === 1
					? `1 foto ficou de fora: o limite é ${LIMITE_FOTOS}.`
					: `${fora} fotos ficaram de fora: o limite é ${LIMITE_FOTOS}.`;
		erros = { ...erros, fotos: undefined };
		progressoFotos = { feitas: 0, total: aceitos.length };
		for (const arquivo of aceitos) {
			try {
				const enviada = await enviarImagem(arquivo, 'trofeu_foto');
				enviadasNestaTela.add(enviada.id);
				fotos = [...fotos, { arquivoId: enviada.id, url: enviada.url, local: urlLocal(arquivo) }];
			} catch (err) {
				erros = {
					...erros,
					fotos: err instanceof ErroHall ? err.message : 'Uma das fotos não foi enviada.'
				};
			}
			progressoFotos = { feitas: progressoFotos.feitas + 1, total: aceitos.length };
		}
		progressoFotos = null;
	}

	function tirarFoto(i: number) {
		descartar(fotos[i] ?? null);
		fotos = fotos.filter((_, j) => j !== i);
	}

	function moverFoto(de: number, para: number) {
		if (para < 0 || para >= fotos.length || de === para) return;
		const proxima = [...fotos];
		const [item] = proxima.splice(de, 1);
		if (!item) return;
		proxima.splice(para, 0, item);
		fotos = proxima;
	}

	// ---- Salvar e cancelar --------------------------------------------------------------
	async function salvar(e: SubmitEvent) {
		e.preventDefault();
		if (ocupado) return;
		erroGeral = null;
		const novos: Record<string, string> = {};
		if (modoEvento === 'agenda' && !eventoId) novos.eventoId = 'Escolha o evento da agenda.';
		if (modoEvento === 'digitar' && !eventoNome.trim())
			novos.eventoNome = 'Digite o nome do evento.';
		const lido = trofeuEntrada.safeParse({
			nome,
			ano: anoNumero ?? Number.NaN,
			eventoId: modoEvento === 'agenda' ? eventoId || null : null,
			eventoNome: modoEvento === 'digitar' ? eventoNome : null,
			forma,
			emblema,
			metal,
			arte: arte ? { arquivoId: arte.arquivoId, formato: arte.formato } : null,
			texto,
			fotos: fotos.map((f) => f.arquivoId)
		});
		if (!lido.success) {
			for (const [campo, msgs] of Object.entries(lido.error.flatten().fieldErrors)) {
				const msg = (msgs as string[] | undefined)?.[0];
				if (msg && !novos[campo]) novos[campo] = msg;
			}
		}
		if (!lido.success || Object.keys(novos).length > 0) {
			erros = novos;
			await mostrarPrimeiroErro();
			return;
		}
		salvando = true;
		try {
			const { id } = await salvarTrofeu(lido.data, ini?.id);
			salvo = true;
			toasts.sucesso('Troféu salvo');
			await goto(`/hall-da-fama?visao=detalhe&t=${id}`);
		} catch (err) {
			if (err instanceof ErroHall) {
				erros = Object.fromEntries(Object.entries(err.detalhes).map(([c, m]) => [c, m[0]]));
				erroGeral = err.message;
			} else {
				erroGeral = FALHA;
			}
			salvando = false;
			await mostrarPrimeiroErro();
		} finally {
			salvando = false;
		}
	}

	function cancelar() {
		// As imagens enviadas aqui saem junto (no onDestroy), porque nada foi salvo.
		void goto(ini ? `/hall-da-fama?visao=detalhe&t=${ini.id}` : '/hall-da-fama');
	}
</script>

<form bind:this={formEl} class="formulario" onsubmit={salvar} novalidate>
	<div class="duas-colunas">
		<Campo
			id="{uid}-nome"
			rotulo="Nome do troféu"
			bind:valor={nome}
			obrigatorio
			maxlength={80}
			erro={erros.nome}
		/>
		<Campo
			id="{uid}-ano"
			rotulo="Ano"
			bind:valor={anoTexto}
			inputmode="numeric"
			obrigatorio
			maxlength={4}
			erro={erros.ano}
		/>
	</div>

	<fieldset class="bloco">
		<legend>Evento</legend>
		<Segmentos
			opcoes={OPCOES_EVENTO}
			bind:valor={modoEvento}
			rotuloGrupo="De onde vem o evento"
			papel="radiogroup"
		/>
		{#if modoEvento === 'agenda'}
			<div class="campo-select">
				<label for="{uid}-evento">Evento</label>
				<select
					id="{uid}-evento"
					bind:value={eventoId}
					disabled={carregandoEventos || !anoValido}
					aria-invalid={erros.eventoId ? 'true' : undefined}
				>
					<option value="">
						{carregandoEventos ? 'Carregando os eventos…' : 'Escolha o evento'}
					</option>
					{#each eventos as e (e.id)}
						<option value={e.id}>{e.titulo} ({dataDoEvento(e.inicio)})</option>
					{/each}
				</select>
				{#if erroEventos}
					<p class="erro" role="alert">{erroEventos}</p>
				{:else if anoValido && !carregandoEventos && eventos.length === 0}
					<p class="ajuda">Nenhum evento da agenda neste ano.</p>
				{/if}
				{#if erros.eventoId}
					<p class="erro" role="alert">{erros.eventoId}</p>
				{/if}
			</div>
		{:else if modoEvento === 'digitar'}
			<Campo
				id="{uid}-evento-nome"
				rotulo="Nome do evento"
				bind:valor={eventoNome}
				maxlength={120}
				ajuda="Para eventos que não estão na agenda do app."
				erro={erros.eventoNome}
			/>
		{/if}
	</fieldset>

	<fieldset class="bloco">
		<legend>Desenho</legend>
		<Segmentos
			opcoes={OPCOES_DESENHO}
			bind:valor={modoDesenho}
			rotuloGrupo="Tipo de modelo do troféu"
			papel="radiogroup"
		/>
		<div class="desenho">
			<div class="escolhas">
				{#if modoDesenho === 'exclusivo'}
					<div class="grade-exclusivos" role="radiogroup" aria-label="Modelos exclusivos da equipe">
						{#each MODELOS_EXCLUSIVOS as modelo (modelo.chave)}
							{@const ativo = forma === modelo.chave}
							<button
								type="button"
								role="radio"
								aria-checked={ativo}
								class="card-exclusivo"
								class:ativo
								onclick={() => selecionarModeloExclusivo(modelo)}
							>
								<span class="mini-exclusivo" aria-hidden="true">
									<Trofeu
										forma={modelo.chave}
										emblema={modelo.emblemaPadrao}
										metal={modelo.metalPadrao}
										largura={52}
									/>
								</span>
								<span class="info-exclusivo">
									<span class="topo-exclusivo">
										<strong>{modelo.rotulo}</strong>
										<span class="selo-3d">2D + 3D</span>
									</span>
									<small>{modelo.subtitulo}</small>
								</span>
							</button>
						{/each}
					</div>
					<p class="ajuda">
						Peça oficial com design próprio da equipe para a estante (2D) e vitrine/cerimônia (3D).
					</p>
				{:else}
					<Chips
						id="{uid}-forma"
						rotulo="Forma"
						opcoes={opcoes<FormaGenerica>(FORMAS_GENERICAS, ROTULO_FORMA)}
						bind:selecionada={forma}
						podeLimpar={false}
						erro={erros.forma}
					/>
					<Chips
						id="{uid}-emblema"
						rotulo="Emblema"
						opcoes={opcoes<Emblema>(EMBLEMAS, ROTULO_EMBLEMA)}
						bind:selecionada={emblema}
						podeLimpar={false}
						erro={erros.emblema}
					/>
					<Chips
						id="{uid}-metal"
						rotulo="Metal"
						opcoes={opcoes<Metal>(METAIS, ROTULO_METAL)}
						bind:selecionada={metal}
						podeLimpar={false}
						erro={erros.metal}
					/>
				{/if}
			</div>
			<div class="previa" class:incompleta={!previaCompleta} class:previa-3d={previa3D}>
				{#if previa3D && previaCompleta}
					<div class="caixa-previa-3d" role="img" aria-label="Prévia 3D do troféu">
						<Trofeu3D
							forma={(forma as Forma | null) ?? 'taca'}
							emblema={(emblema as Emblema | null) ?? 'estrela'}
							metal={(metal as Metal | null) ?? 'ouro'}
							config={visualHall.config}
							larguraFallback={112}
						/>
					</div>
				{:else}
					<Trofeu
						forma={(forma as Forma | null) ?? 'taca'}
						emblema={(emblema as Emblema | null) ?? 'estrela'}
						metal={(metal as Metal | null) ?? 'ouro'}
						largura={120}
						rotulo="Prévia do troféu"
					/>
				{/if}
				{#if !previaCompleta}
					<p>Escolha a forma e o emblema.</p>
				{:else}
					<button
						type="button"
						class="btn-previa-3d"
						aria-pressed={previa3D}
						onclick={() => (previa3D = !previa3D)}
					>
						<Icone nome="cubo3d" tamanho={13} />
						<span>{previa3D ? 'Ver em 2D' : 'Ver em 3D'}</span>
					</button>
				{/if}
			</div>
		</div>
	</fieldset>

	<fieldset class="bloco">
		<legend>Arte do evento</legend>
		<p class="ajuda">Opcional. A arte do tema fica num quadro dourado ao lado do troféu.</p>
		<input
			bind:this={inputArte}
			id="{uid}-arte"
			class="arquivo"
			type="file"
			accept="image/jpeg,image/png,image/webp"
			aria-label="Arte do evento"
			tabindex={arte ? -1 : undefined}
			disabled={enviandoArte}
			onchange={escolherArte}
		/>
		{#if arte}
			<div class="arte-escolhida">
				<div class="parede">
					<QuadroArte
						src={arte.local}
						formato={arte.formato}
						tamanho="parede"
						alt={nome.trim() || 'um troféu'}
					/>
				</div>
				<div class="acoes-arte">
					<Botao
						variante="secundario"
						tamanho="compacto"
						carregando={enviandoArte}
						onclick={() => inputArte?.click()}
					>
						Trocar arte
					</Botao>
					<Botao variante="texto" tamanho="compacto" onclick={tirarArte}>Tirar arte</Botao>
				</div>
			</div>
		{:else}
			<label for="{uid}-arte" class="escolher" class:ocupado={enviandoArte}>
				<Icone nome="plus" tamanho={16} />
				{enviandoArte ? 'Enviando a arte…' : 'Escolher imagem'}
			</label>
		{/if}
		{#if erros.arte}
			<p class="erro" role="alert">{erros.arte}</p>
		{/if}
	</fieldset>

	<div class="campo-select">
		<div class="rotulo-contador">
			<label for="{uid}-texto">Sobre a conquista</label>
			<span class="contador-texto" aria-hidden="true">{texto.length}/1000</span>
		</div>
		<textarea
			id="{uid}-texto"
			bind:value={texto}
			rows="4"
			maxlength="1000"
			placeholder="Como foi, quem estava, o que marcou."
			aria-invalid={erros.texto ? 'true' : undefined}
		></textarea>
		{#if erros.texto}
			<p class="erro" role="alert">{erros.texto}</p>
		{/if}
	</div>

	<fieldset class="bloco">
		<legend>Fotos</legend>
		<p class="ajuda">Até {LIMITE_FOTOS} fotos.</p>
		<input
			id="{uid}-fotos"
			class="arquivo"
			type="file"
			accept="image/jpeg,image/png,image/webp"
			multiple
			aria-label="Fotos"
			disabled={fotos.length >= LIMITE_FOTOS || progressoFotos !== null}
			onchange={escolherFotos}
		/>
		{#if fotos.length < LIMITE_FOTOS}
			<label for="{uid}-fotos" class="escolher" class:ocupado={progressoFotos !== null}>
				<Icone nome="plus" tamanho={16} />
				Adicionar fotos
			</label>
		{/if}
		{#if progressoFotos}
			<p class="ajuda" aria-live="polite">
				Enviando {Math.min(progressoFotos.feitas + 1, progressoFotos.total)} de {progressoFotos.total}…
			</p>
		{/if}
		{#if avisoFotos}
			<p class="ajuda" role="status">{avisoFotos}</p>
		{/if}
		{#if fotos.length > 0}
			<ul class="miniaturas">
				{#each fotos as foto, i (foto.arquivoId)}
					<li class="miniatura">
						{#if foto.local}
							<img src={foto.local} alt="" draggable="false" />
						{/if}
						<button
							type="button"
							class="tirar"
							aria-label="Tirar foto {i + 1}"
							onclick={() => tirarFoto(i)}
						>
							<Icone nome="fechar" tamanho={14} />
						</button>
						{#if fotos.length > 1}
							<div class="ordem-foto">
								<button
									type="button"
									class="mover-foto"
									aria-label="Mover foto {i + 1} para antes"
									disabled={i === 0}
									onclick={() => moverFoto(i, i - 1)}
								>
									<Icone nome="chevron_esquerda" tamanho={14} />
								</button>
								<span class="numero-foto" aria-hidden="true">{i + 1}</span>
								<button
									type="button"
									class="mover-foto"
									aria-label="Mover foto {i + 1} para depois"
									disabled={i === fotos.length - 1}
									onclick={() => moverFoto(i, i + 1)}
								>
									<Icone nome="chevron_direita" tamanho={14} />
								</button>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
		{#if erros.fotos}
			<p class="erro" role="alert">{erros.fotos}</p>
		{/if}
	</fieldset>

	<div class="acoes">
		{#if erroGeral}
			<Aviso tom="erro">{erroGeral}</Aviso>
		{/if}
		<Botao tipo="submit" largura="cheia" carregando={salvando} desabilitado={ocupado && !salvando}>
			Salvar troféu
		</Botao>
		<Botao variante="texto" largura="cheia" onclick={cancelar}>Cancelar</Botao>
	</div>
</form>

<Confirmacao
	bind:aberta={confirmarSaida}
	titulo="Sair sem salvar?"
	rotuloConfirmar="Sair sem salvar"
	tom="perigo"
	aoConfirmar={confirmarDescartar}
>
	As alterações feitas neste troféu serão descartadas.
</Confirmacao>

<style>
	.formulario {
		display: flex;
		flex-direction: column;
		gap: var(--esp-5);
	}

	.duas-colunas {
		display: grid;
		gap: var(--esp-4);
	}

	@media (min-width: 480px) {
		.duas-colunas {
			grid-template-columns: 2fr 1fr;
		}
	}

	.bloco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}

	legend {
		padding: 0;
		margin-bottom: var(--esp-2);
		font-family: var(--fonte-titulo);
		font-size: var(--texto-lg, 1.125rem);
		font-weight: 700;
		color: var(--cor-texto);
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

	.rotulo-contador {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	.contador-texto {
		font-size: 12px;
		color: var(--cor-texto-3);
		font-variant-numeric: tabular-nums;
	}

	.ajuda {
		margin: 0;
		font-size: var(--texto-sm);
		color: var(--cor-texto-3);
	}

	.erro {
		margin: 0;
		font-size: var(--texto-sm);
		color: var(--cor-erro);
	}

	[aria-invalid='true'] {
		border-color: var(--cor-erro);
	}

	/* Desenho: as escolhas e, ao lado, a prévia num fundo escuro, como na estante. */
	.desenho {
		display: flex;
		gap: var(--esp-3);
		align-items: flex-start;
	}

	.escolhas {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.previa {
		flex: none;
		width: 132px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--esp-2);
		padding: var(--esp-4) var(--esp-2) var(--esp-3);
		border-radius: 12px;
		background: radial-gradient(ellipse 80% 70% at 50% 20%, #4a1f27, #170809);
		box-shadow: inset 0 1px 0 rgba(255, 241, 184, 0.08);
	}

	@media (max-width: 460px) {
		.desenho {
			flex-direction: column-reverse;
		}

		.previa {
			width: 100%;
			box-sizing: border-box;
			flex-direction: row;
			justify-content: center;
			padding: var(--esp-3) var(--esp-4);
		}

		.previa p {
			text-align: left;
			max-width: 16ch;
		}
	}

	.previa p {
		margin: 0;
		font-size: 12px;
		line-height: 1.3;
		text-align: center;
		color: #cbb5b8;
	}

	.previa.incompleta :global(.trofeu) {
		opacity: 0.35;
	}

	.previa.previa-3d {
		width: 172px;
		padding: var(--esp-3) var(--esp-2);
	}

	.caixa-previa-3d {
		width: 156px;
		height: 156px;
	}

	.btn-previa-3d {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 4px 10px;
		border-radius: 999px;
		border: 1px solid rgba(242, 193, 78, 0.38);
		background: rgba(242, 193, 78, 0.12);
		color: #fff1b8;
		font: inherit;
		font-size: 11px;
		font-weight: 700;
		cursor: pointer;
	}

	.btn-previa-3d:hover {
		background: rgba(242, 193, 78, 0.24);
	}

	.grade-exclusivos {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
		gap: var(--esp-2);
	}

	.card-exclusivo {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		padding: var(--esp-3);
		border-radius: var(--raio);
		border: 1.5px solid var(--cor-linha);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		text-align: left;
		font: inherit;
		cursor: pointer;
		transition:
			border-color 150ms var(--ease-saida),
			background-color 150ms var(--ease-saida),
			box-shadow 150ms var(--ease-saida);
	}

	.card-exclusivo:hover {
		border-color: var(--cor-primaria);
		background: var(--cor-superficie-2);
	}

	.card-exclusivo.ativo {
		border-color: #18a090;
		background: rgba(24, 160, 144, 0.09);
		box-shadow: 0 0 0 1px rgba(24, 160, 144, 0.25);
	}

	.mini-exclusivo {
		flex: none;
		width: 58px;
		height: 70px;
		border-radius: 10px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: radial-gradient(ellipse 80% 70% at 50% 25%, #2a343b, #0e1216);
	}

	.info-exclusivo {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}

	.topo-exclusivo {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-wrap: wrap;
	}

	.topo-exclusivo strong {
		font-size: var(--texto-md);
		color: var(--cor-texto);
	}

	.selo-3d {
		padding: 1px 6px;
		border-radius: 999px;
		border: 1px solid rgba(24, 160, 144, 0.45);
		background: rgba(24, 160, 144, 0.14);
		color: #3cc8b6;
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.05em;
	}

	.info-exclusivo small {
		font-size: var(--texto-xs, 12px);
		line-height: 1.35;
		color: var(--cor-texto-2);
	}

	/* Arquivos: o input fica escondido; o rótulo faz as vezes de botão. */
	.arquivo {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	.escolher {
		align-self: flex-start;
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		padding: 0 var(--esp-4);
		border: 1px dashed var(--cor-linha-forte);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font-weight: 600;
		cursor: pointer;
		touch-action: manipulation;
		transition:
			background-color 150ms var(--ease-saida),
			border-color 150ms var(--ease-saida),
			transform var(--dur-toque) var(--ease-saida);
	}

	@media (hover: hover) {
		.escolher:hover {
			background: var(--cor-superficie-2);
			border-color: var(--cor-primaria);
		}
	}

	.escolher:active {
		transform: scale(0.98);
	}

	.escolher.ocupado {
		opacity: 0.6;
		pointer-events: none;
	}

	.arquivo:focus-visible + .escolher,
	.arquivo:focus-visible + .arte-escolhida {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	.arte-escolhida {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-4);
	}

	/* A arte na parede escura do Hall, como fica na estante. */
	.parede {
		flex: none;
		padding: var(--esp-4) var(--esp-5);
		border-radius: 12px;
		background: radial-gradient(ellipse 80% 70% at 50% 20%, #4a1f27, #170809);
	}

	.acoes-arte {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--esp-2);
	}

	.miniaturas {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(116px, 1fr));
		gap: var(--esp-2);
	}

	.miniatura {
		position: relative;
		aspect-ratio: 4 / 3;
		overflow: hidden;
		border-radius: 8px;
		border: 1px solid var(--cor-linha);
		background: var(--cor-superficie-2);
	}

	.miniatura img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.tirar {
		position: absolute;
		top: 4px;
		right: 4px;
		width: 34px;
		height: 34px;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: rgba(20, 8, 11, 0.82);
		color: #f4eeee;
		cursor: pointer;
		touch-action: manipulation;
		transition:
			transform var(--dur-toque) var(--ease-saida),
			background-color 140ms var(--ease-saida);
	}

	/* Expande a área clicável para alcançar 44 × 44 px sem poluir a miniatura. */
	.tirar::after {
		content: '';
		position: absolute;
		inset: -5px;
	}

	@media (hover: hover) {
		.tirar:hover {
			background: rgba(155, 29, 44, 0.94);
		}
	}

	.tirar:active {
		transform: scale(0.92);
	}

	.tirar:focus-visible,
	.mover-foto:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	.ordem-foto {
		position: absolute;
		left: 4px;
		right: 4px;
		bottom: 4px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 2px;
		border-radius: 999px;
		background: rgba(20, 8, 11, 0.78);
		color: #f4eeee;
	}

	.mover-foto {
		position: relative;
		width: 32px;
		height: 32px;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: inherit;
		cursor: pointer;
		touch-action: manipulation;
	}

	.mover-foto::after {
		content: '';
		position: absolute;
		inset: -6px;
	}

	.mover-foto:disabled {
		opacity: 0.32;
		cursor: default;
	}

	@media (hover: hover) {
		.mover-foto:not(:disabled):hover {
			background: rgba(255, 255, 255, 0.16);
		}
	}

	.numero-foto {
		font-size: 11px;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.acoes {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
</style>
