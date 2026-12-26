<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { buscarArrayBuffer } from '$lib/api';
	import {
		ErroHall,
		apagarArquivo,
		apagarAudio,
		criarAudio,
		editarAudio,
		enviarArquivoAudio,
		listarAudios
	} from '$lib/hall/api';
	import { criarSomCerimonia } from '$lib/hall/cerimonia/som';
	import { toasts } from '$lib/toasts.svelte';
	import {
		LIMITE_AUDIOS_AWARD,
		MAX_BYTES_AUDIO_AWARD,
		SLOTS_AUDIO_AWARD,
		TIPOS_AUDIO_AWARD,
		rotuloSlotAudio,
		rotuloTipoAudio,
		type SlotAudioAward,
		type TipoAudioAward
	} from '$shared/hall/aguias-awards';
	import { audioAwardCriarEntrada, audioAwardEditarEntrada } from '$shared/hall/esquemas';
	import type { AudioAwardApi } from '$shared/hall/tipos';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Gaveta from '$ui/Gaveta.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';

	const MAX_BYTES = MAX_BYTES_AUDIO_AWARD;
	const MAX_MB = Math.round(MAX_BYTES / (1024 * 1024));
	const ACCEPT_AUDIO =
		'audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/x-m4a,audio/webm,.mp3,.wav,.ogg,.m4a,.webm';
	const CHAVE_PREVIA_UPLOAD = '__previa_upload';
	const FALHA = 'Não foi possível concluir. Tente de novo.';

	type Estado = 'carregando' | 'pronto' | 'sem-permissao' | 'erro';

	let estado = $state<Estado>('carregando');
	let erroCarga = $state('');
	let audios = $state<AudioAwardApi[]>([]);

	// ---- Reprodução de prévia -----------------------------------------------------------------
	const somPrevia = criarSomCerimonia();
	const cacheBuffers = new Map<string, ArrayBuffer>();
	let tocandoId = $state<string | null>(null);
	let carregandoAudioId = $state<string | null>(null);

	onMount(() => {
		somPrevia.aoMudarTocando((ativo) => {
			if (!ativo) tocandoId = null;
		});
		void carregar();
	});

	onDestroy(() => {
		somPrevia.destruir();
	});

	async function carregar() {
		estado = 'carregando';
		erroCarga = '';
		try {
			audios = await listarAudios();
			estado = 'pronto';
		} catch (e) {
			if (e instanceof ErroHall && e.status === 403) {
				estado = 'sem-permissao';
				return;
			}
			erroCarga = e instanceof ErroHall ? e.message : 'Não foi possível carregar os áudios.';
			estado = 'erro';
		}
	}

	async function alternarPrevia(item: AudioAwardApi) {
		if (tocandoId === item.id) {
			somPrevia.parar(120);
			tocandoId = null;
			return;
		}
		somPrevia.desbloquear();
		let dados = cacheBuffers.get(item.id);
		if (!dados) {
			carregandoAudioId = item.id;
			const baixado = await buscarArrayBuffer(item.url);
			carregandoAudioId = null;
			if (!baixado) {
				toasts.erro('Não foi possível baixar este áudio para ouvir.');
				return;
			}
			dados = baixado;
			cacheBuffers.set(item.id, dados);
			somPrevia.registrarPersonalizado(item.id, dados);
		}
		tocandoId = item.id;
		const ok = await somPrevia.tocarPersonalizado(item.id);
		if (!ok) {
			tocandoId = null;
			toasts.erro('O navegador não conseguiu reproduzir este arquivo.');
		}
	}

	// ---- Formatação auxiliar ------------------------------------------------------------------
	function rotuloFormato(mime: string): string {
		switch (mime) {
			case 'audio/mpeg':
				return 'MP3';
			case 'audio/wav':
				return 'WAV';
			case 'audio/ogg':
				return 'OGG';
			case 'audio/mp4':
				return 'M4A';
			case 'audio/webm':
				return 'WebM';
			default:
				return 'Áudio';
		}
	}

	function formatarTamanho(bytes: number): string {
		if (bytes < 1024) return `${bytes} B`;
		if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
		return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
	}

	function rotuloSlotCurto(slot: SlotAudioAward): string {
		switch (slot) {
			case 'trilha':
				return 'Trilha sonora';
			case 'suspense':
				return 'Suspense';
			case 'cortina':
				return 'Cortina';
			case 'vencedor':
				return 'Vencedor padrão';
		}
	}

	function sugerirTipoPeloNome(texto: string): TipoAudioAward {
		const n = texto
			.toLowerCase()
			.normalize('NFD')
			.replace(/\p{Diacritic}/gu, '');
		if (/trilha|music|fundo|bgm|tema|theme|soundtrack|ambient|orquestr|instrum|star wars/.test(n)) {
			return 'trilha';
		}
		if (/aplaus|palma|plateia|torcid|clap|cheer/.test(n)) return 'aplausos';
		if (/suspen|tensa|mist|clock|relog/.test(n)) return 'suspense';
		if (/tambor|rufar|drum|bater/.test(n)) return 'tambores';
		if (/fanfar|vitor|campe|trofeu|trompet|win/.test(n)) return 'fanfarra';
		if (/risad|comedi|zoeir|meme|engrac|badum|ba-dum|piad/.test(n)) return 'comedia';
		if (/dram|womp|trist|twist|choqu|impact/.test(n)) return 'drama';
		return 'reacao';
	}

	function limparNomeArquivo(nomeArquivo: string): string {
		return nomeArquivo
			.replace(/\.[^.]+$/, '')
			.replace(/[_-]+/g, ' ')
			.replace(/\s+/g, ' ')
			.trim()
			.slice(0, 60);
	}

	const ocupantePorSlot = $derived.by(() => {
		const mapa = new Map<SlotAudioAward, AudioAwardApi>();
		for (const a of audios) {
			if (a.padraoDe) mapa.set(a.padraoDe, a);
		}
		return mapa;
	});

	// ---- Adicionar áudio ----------------------------------------------------------------------
	let gavetaEnvio = $state(false);
	let modoTrilhaEnvio = $state(false);
	let arquivoEscolhido = $state<File | null>(null);
	let nomeNovo = $state('');
	let nomeSugeridoAnterior = '';
	let tipoNovo = $state<TipoAudioAward>('reacao');
	let slotNovo = $state<SlotAudioAward | ''>('');
	let erroArquivo = $state<string | undefined>(undefined);
	let erroNomeNovo = $state<string | undefined>(undefined);
	let erroEnvio = $state<string | null>(null);
	let enviando = $state(false);
	let inputArquivoEl = $state<HTMLInputElement | null>(null);

	const substituiraNoEnvio = $derived(slotNovo ? (ocupantePorSlot.get(slotNovo) ?? null) : null);

	$effect(() => {
		if (!gavetaEnvio && tocandoId === CHAVE_PREVIA_UPLOAD) {
			somPrevia.parar(120);
			tocandoId = null;
		}
	});

	function abrirEnvio(modo: 'efeito' | 'trilha' = 'efeito') {
		somPrevia.parar(120);
		modoTrilhaEnvio = modo === 'trilha';
		arquivoEscolhido = null;
		nomeNovo = '';
		nomeSugeridoAnterior = '';
		tipoNovo = modo === 'trilha' ? 'trilha' : 'reacao';
		slotNovo = modo === 'trilha' ? 'trilha' : '';
		erroArquivo = undefined;
		erroNomeNovo = undefined;
		erroEnvio = null;
		if (inputArquivoEl) inputArquivoEl.value = '';
		gavetaEnvio = true;
	}

	function aoEscolherArquivo(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0] ?? null;
		erroArquivo = undefined;
		erroEnvio = null;
		if (tocandoId === CHAVE_PREVIA_UPLOAD) {
			somPrevia.parar(120);
			tocandoId = null;
		}
		arquivoEscolhido = file;
		if (!file) return;
		if (file.size === 0) {
			erroArquivo = 'O arquivo escolhido está vazio.';
			return;
		}
		if (file.size > MAX_BYTES) {
			erroArquivo = `Arquivo grande demais (máximo ${MAX_MB} MB).`;
			return;
		}
		const limpo = limparNomeArquivo(file.name);
		if (!nomeNovo.trim() || nomeNovo === nomeSugeridoAnterior) {
			nomeNovo = limpo;
			nomeSugeridoAnterior = limpo;
			erroNomeNovo = undefined;
		}
		if (!modoTrilhaEnvio) {
			const sugerido = sugerirTipoPeloNome(limpo);
			tipoNovo = sugerido;
			if (sugerido === 'trilha' && !slotNovo && !ocupantePorSlot.has('trilha')) {
				slotNovo = 'trilha';
			}
		}
	}

	async function ouvirPreviaUpload() {
		const file = arquivoEscolhido;
		if (!file) return;
		if (tocandoId === CHAVE_PREVIA_UPLOAD) {
			somPrevia.parar(120);
			tocandoId = null;
			return;
		}
		somPrevia.desbloquear();
		try {
			const buf = await file.arrayBuffer();
			somPrevia.registrarPersonalizado(CHAVE_PREVIA_UPLOAD, buf);
			tocandoId = CHAVE_PREVIA_UPLOAD;
			const ok = await somPrevia.tocarPersonalizado(CHAVE_PREVIA_UPLOAD);
			if (!ok) {
				tocandoId = null;
				erroArquivo = 'O navegador não conseguiu ler este áudio. Use MP3, WAV, OGG, M4A ou WebM.';
			}
		} catch {
			tocandoId = null;
			erroArquivo = 'Não foi possível ler o arquivo selecionado.';
		}
	}

	async function enviarNovoAudio(e: SubmitEvent) {
		e.preventDefault();
		if (enviando) return;
		erroArquivo = undefined;
		erroNomeNovo = undefined;
		erroEnvio = null;

		const file = arquivoEscolhido;
		if (!file) {
			erroArquivo = 'Escolha um arquivo de áudio (MP3, WAV, OGG, M4A ou WebM).';
			return;
		}
		if (file.size === 0) {
			erroArquivo = 'O arquivo escolhido está vazio.';
			return;
		}
		if (file.size > MAX_BYTES) {
			erroArquivo = `Arquivo grande demais (máximo ${MAX_MB} MB).`;
			return;
		}

		const nomeLimpo = nomeNovo.trim();
		if (!nomeLimpo) {
			erroNomeNovo = 'Dê um nome ao áudio.';
			document.getElementById('audio-novo-nome')?.focus();
			return;
		}

		enviando = true;
		let arquivoEnviadoId: string | null = null;
		try {
			const enviado = await enviarArquivoAudio(file);
			arquivoEnviadoId = enviado.id;

			const validado = audioAwardCriarEntrada.safeParse({
				arquivoId: enviado.id,
				nome: nomeLimpo,
				tipo: tipoNovo,
				padraoDe: slotNovo || null
			});
			if (!validado.success) {
				const msg = validado.error.issues[0]?.message ?? 'Confira os dados do áudio.';
				erroNomeNovo = msg;
				await apagarArquivo(enviado.id).catch(() => {});
				return;
			}

			await criarAudio(validado.data);
			arquivoEnviadoId = null;
			somPrevia.parar(120);
			audios = await listarAudios();
			gavetaEnvio = false;
			toasts.sucesso('Áudio adicionado à biblioteca');
		} catch (err) {
			if (arquivoEnviadoId) {
				await apagarArquivo(arquivoEnviadoId).catch(() => {});
			}
			if (err instanceof ErroHall) {
				if (err.detalhes.nome?.[0]) erroNomeNovo = err.detalhes.nome[0];
				else erroEnvio = err.message;
			} else {
				erroEnvio = FALHA;
			}
		} finally {
			enviando = false;
		}
	}

	// ---- Editar áudio -------------------------------------------------------------------------
	let gavetaEdicao = $state(false);
	let editando = $state<AudioAwardApi | null>(null);
	let nomeEdit = $state('');
	let tipoEdit = $state<TipoAudioAward>('reacao');
	let slotEdit = $state<SlotAudioAward | ''>('');
	let erroNomeEdit = $state<string | undefined>(undefined);
	let erroEdit = $state<string | null>(null);
	let salvandoEdit = $state(false);

	const substituiraNaEdicao = $derived.by(() => {
		if (!slotEdit || !editando) return null;
		const atual = ocupantePorSlot.get(slotEdit);
		return atual && atual.id !== editando.id ? atual : null;
	});

	function abrirEdicao(item: AudioAwardApi) {
		editando = item;
		nomeEdit = item.nome;
		tipoEdit = item.tipo;
		slotEdit = item.padraoDe ?? '';
		erroNomeEdit = undefined;
		erroEdit = null;
		gavetaEdicao = true;
	}

	async function salvarEdicaoAudio(e: SubmitEvent) {
		e.preventDefault();
		const alvo = editando;
		if (!alvo || salvandoEdit) return;
		erroNomeEdit = undefined;
		erroEdit = null;

		const validado = audioAwardEditarEntrada.safeParse({
			nome: nomeEdit,
			tipo: tipoEdit,
			padraoDe: slotEdit || null
		});
		if (!validado.success) {
			erroNomeEdit = validado.error.issues[0]?.message ?? 'Confira os dados do áudio.';
			document.getElementById('audio-edit-nome')?.focus();
			return;
		}

		salvandoEdit = true;
		try {
			await editarAudio(alvo.id, validado.data);
			audios = await listarAudios();
			gavetaEdicao = false;
			toasts.sucesso('Áudio atualizado');
		} catch (err) {
			if (err instanceof ErroHall && err.detalhes.nome?.[0]) {
				erroNomeEdit = err.detalhes.nome[0];
			} else {
				erroEdit = err instanceof ErroHall ? err.message : FALHA;
			}
		} finally {
			salvandoEdit = false;
		}
	}

	// ---- Apagar áudio -------------------------------------------------------------------------
	let confirmarApagar = $state(false);
	let paraApagar = $state<AudioAwardApi | null>(null);
	let apagando = $state(false);
	let erroApagar = $state<string | undefined>(undefined);

	function pedirApagar(item: AudioAwardApi) {
		paraApagar = item;
		erroApagar = undefined;
		confirmarApagar = true;
	}

	async function confirmarRemocao() {
		const alvo = paraApagar;
		if (!alvo || apagando) return;
		apagando = true;
		erroApagar = undefined;
		try {
			await apagarAudio(alvo.id);
			if (tocandoId === alvo.id) {
				somPrevia.parar(120);
				tocandoId = null;
			}
			cacheBuffers.delete(alvo.id);
			audios = audios.filter((a) => a.id !== alvo.id);
			confirmarApagar = false;
			paraApagar = null;
			toasts.sucesso('Áudio apagado');
		} catch (err) {
			erroApagar = err instanceof ErroHall ? err.message : FALHA;
		} finally {
			apagando = false;
		}
	}
</script>

<svelte:head>
	<title>Áudios do Eagles Awards · Eagles</title>
</svelte:head>

{#snippet botaoAdicionar()}
	<div class="acoes-adicionar">
		<Botao onclick={() => abrirEnvio('efeito')} desabilitado={audios.length >= LIMITE_AUDIOS_AWARD}>
			<Icone nome="plus" tamanho={16} />
			Adicionar áudio
		</Botao>
		<Botao
			variante="secundario"
			onclick={() => abrirEnvio('trilha')}
			desabilitado={audios.length >= LIMITE_AUDIOS_AWARD}
		>
			<Icone nome="musica" tamanho={16} />
			Inserir trilha sonora
		</Botao>
	</div>
{/snippet}

<main class="conteudo">
	<div class="pilha">
		<a href="/hall-da-fama/premiacoes" class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>Eagles Awards</span>
		</a>

		<header class="cabecalho-tela">
			<div class="topo-cabecalho">
				<h1>Áudios da cerimônia</h1>
				{#if estado === 'pronto' && audios.length > 0}
					<span class="contador-audios">{audios.length} de {LIMITE_AUDIOS_AWARD}</span>
				{/if}
			</div>
			<p class="sub">
				Suba trilha sonora de fundo, aplausos, suspense, tambores ou vinhetas da equipe para tocar
				nas categorias, nos momentos padrão da cerimônia e na mesa de reações ao vivo.
			</p>
			{#if estado === 'pronto' && audios.length > 0}
				<div class="acoes">{@render botaoAdicionar()}</div>
			{/if}
		</header>

		{#if estado === 'carregando'}
			<Esqueleto variante="cartoes" rotulo="Carregando áudios" />
		{:else if estado === 'sem-permissao'}
			<Vazio icone="cadeado" titulo="Só líderes e conselheiros cuidam dos áudios do Awards." />
		{:else if estado === 'erro'}
			<Aviso tom="erro">{erroCarga}</Aviso>
			<div>
				<Botao variante="secundario" onclick={carregar}>Tentar de novo</Botao>
			</div>
		{:else if audios.length === 0}
			<Vazio
				icone="som"
				titulo="Nenhum áudio personalizado ainda"
				descricao="Envie trilhas sonoras e efeitos em MP3, WAV, OGG, M4A ou WebM (até {MAX_MB} MB cada). Eles ficam prontos offline assim que a cerimônia abre."
				acao={botaoAdicionar}
			/>
		{:else}
			<section class="resumo-slots" aria-label="Áudios padrão dos momentos da cerimônia">
				{#each SLOTS_AUDIO_AWARD as slot (slot.chave)}
					{@const item = ocupantePorSlot.get(slot.chave) ?? null}
					<div class="slot-card" class:ativo={item !== null}>
						<span class="slot-rotulo">{rotuloSlotCurto(slot.chave)}</span>
						<span class="slot-valor">
							{#if item}
								{item.nome}
							{:else if slot.chave === 'trilha'}
								Sem trilha de fundo
							{:else}
								Efeito pronto da cerimônia
							{/if}
						</span>
					</div>
				{/each}
			</section>

			<ul class="lista-audios">
				{#each audios as item (item.id)}
					{@const tocando = tocandoId === item.id}
					{@const baixando = carregandoAudioId === item.id}
					{@const slotRotulo = rotuloSlotAudio(item.padraoDe)}
					<li class="cartao-audio" class:tocando>
						<button
							type="button"
							class="botao-tocar"
							class:ativo={tocando}
							disabled={baixando}
							aria-label={tocando ? `Parar ${item.nome}` : `Ouvir ${item.nome}`}
							onclick={() => alternarPrevia(item)}
						>
							<Icone
								nome={tocando ? 'som_mudo' : item.tipo === 'trilha' ? 'musica' : 'som'}
								tamanho={18}
							/>
						</button>

						<div class="info-audio">
							<div class="linha-titulo-audio">
								<strong class="nome-audio">{item.nome}</strong>
								{#if slotRotulo}
									<span class="selo-slot">Padrão: {rotuloSlotCurto(item.padraoDe!)}</span>
								{/if}
							</div>
							<div class="meta-audio">
								<span class="chip-tipo">{rotuloTipoAudio(item.tipo)}</span>
								<span class="detalhe-arquivo">
									{rotuloFormato(item.mimeType)} · {formatarTamanho(item.tamanhoBytes)}
								</span>
							</div>
						</div>

						<div class="acoes-audio">
							<Botao variante="texto" tamanho="compacto" onclick={() => abrirEdicao(item)}>
								Editar
							</Botao>
							<Botao
								variante="texto"
								tamanho="compacto"
								aria-label="Apagar {item.nome}"
								onclick={() => pedirApagar(item)}
							>
								<Icone nome="lixeira" tamanho={15} />
								Apagar
							</Botao>
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</main>

<Gaveta
	bind:aberta={gavetaEnvio}
	titulo={modoTrilhaEnvio ? 'Inserir trilha sonora' : 'Adicionar áudio'}
>
	<form class="form-audio" novalidate onsubmit={enviarNovoAudio}>
		<div class="campo-bloco">
			<span class="rotulo-campo">Arquivo de áudio</span>
			<label class="seletor-arquivo" class:preenchido={arquivoEscolhido !== null}>
				<input
					bind:this={inputArquivoEl}
					type="file"
					accept={ACCEPT_AUDIO}
					onchange={aoEscolherArquivo}
				/>
				<Icone nome="som" tamanho={20} />
				<span class="texto-seletor">
					{#if arquivoEscolhido}
						<strong>{arquivoEscolhido.name}</strong>
						<small>{formatarTamanho(arquivoEscolhido.size)} · toque para trocar</small>
					{:else}
						<strong>
							{modoTrilhaEnvio ? 'Escolher música da trilha sonora' : 'Escolher arquivo de áudio'}
						</strong>
						<small>MP3, WAV, OGG, M4A ou WebM · até {MAX_MB} MB</small>
					{/if}
				</span>
			</label>
			{#if arquivoEscolhido && !erroArquivo}
				<div>
					<Botao variante="secundario" tamanho="compacto" onclick={ouvirPreviaUpload}>
						<Icone nome={tocandoId === CHAVE_PREVIA_UPLOAD ? 'som_mudo' : 'som'} tamanho={15} />
						{tocandoId === CHAVE_PREVIA_UPLOAD ? 'Parar prévia' : 'Ouvir prévia'}
					</Botao>
				</div>
			{/if}
			{#if erroArquivo}
				<p class="erro" role="alert">{erroArquivo}</p>
			{/if}
		</div>

		<Campo
			id="audio-novo-nome"
			rotulo="Nome do áudio"
			bind:valor={nomeNovo}
			maxlength={60}
			autocomplete="off"
			erro={erroNomeNovo}
			placeholder={modoTrilhaEnvio
				? 'Ex.: Tema Gala Eagles, Trilha Star Wars'
				: 'Ex.: Aplausos da plateia, Tambores de suspense'}
			oninput={() => (erroNomeNovo = undefined)}
		/>

		<div class="campo-bloco">
			<label class="rotulo-campo" for="audio-novo-tipo">Categoria do áudio</label>
			<select id="audio-novo-tipo" bind:value={tipoNovo}>
				{#each TIPOS_AUDIO_AWARD as t (t.chave)}
					<option value={t.chave}>{t.rotulo}</option>
				{/each}
			</select>
		</div>

		<div class="campo-bloco">
			<label class="rotulo-campo" for="audio-novo-slot">
				Usar como padrão da cerimônia (opcional)
			</label>
			<select id="audio-novo-slot" bind:value={slotNovo}>
				<option value="">Nenhum — usar na mesa de reações ou por categoria</option>
				{#each SLOTS_AUDIO_AWARD as s (s.chave)}
					<option value={s.chave}>{s.rotulo}</option>
				{/each}
			</select>
			{#if substituiraNoEnvio}
				<p class="dica-campo">
					Vai substituir “{substituiraNoEnvio.nome}” como padrão desse momento.
				</p>
			{:else if slotNovo === 'trilha'}
				<p class="dica-campo">
					Toca em loop durante a cerimônia e diminui o volume automaticamente quando entram os
					efeitos sonoros.
				</p>
			{:else}
				<p class="dica-campo">
					Mesmo sem padrão, o áudio já aparece na mesa de reações e na escolha de cada categoria.
				</p>
			{/if}
		</div>

		{#if erroEnvio}
			<p class="erro" role="alert">{erroEnvio}</p>
		{/if}

		<Botao tipo="submit" largura="cheia" carregando={enviando}>Enviar áudio</Botao>
	</form>
</Gaveta>

<Gaveta bind:aberta={gavetaEdicao} titulo="Editar áudio">
	<form class="form-audio" novalidate onsubmit={salvarEdicaoAudio}>
		<Campo
			id="audio-edit-nome"
			rotulo="Nome do áudio"
			bind:valor={nomeEdit}
			maxlength={60}
			autocomplete="off"
			erro={erroNomeEdit}
			oninput={() => (erroNomeEdit = undefined)}
		/>

		<div class="campo-bloco">
			<label class="rotulo-campo" for="audio-edit-tipo">Categoria do áudio</label>
			<select id="audio-edit-tipo" bind:value={tipoEdit}>
				{#each TIPOS_AUDIO_AWARD as t (t.chave)}
					<option value={t.chave}>{t.rotulo}</option>
				{/each}
			</select>
		</div>

		<div class="campo-bloco">
			<label class="rotulo-campo" for="audio-edit-slot">
				Usar como padrão da cerimônia (opcional)
			</label>
			<select id="audio-edit-slot" bind:value={slotEdit}>
				<option value="">Nenhum — usar na mesa de reações ou por categoria</option>
				{#each SLOTS_AUDIO_AWARD as s (s.chave)}
					<option value={s.chave}>{s.rotulo}</option>
				{/each}
			</select>
			{#if substituiraNaEdicao}
				<p class="dica-campo">
					Vai substituir “{substituiraNaEdicao.nome}” como padrão desse momento.
				</p>
			{:else if slotEdit === 'trilha'}
				<p class="dica-campo">
					Toca em loop durante a cerimônia e diminui o volume automaticamente quando entram os
					efeitos sonoros.
				</p>
			{/if}
		</div>

		{#if erroEdit}
			<p class="erro" role="alert">{erroEdit}</p>
		{/if}

		<Botao tipo="submit" largura="cheia" carregando={salvandoEdit}>Salvar alterações</Botao>
	</form>
</Gaveta>

{#if paraApagar}
	<Confirmacao
		bind:aberta={confirmarApagar}
		titulo="Apagar “{paraApagar.nome}”?"
		rotuloConfirmar="Apagar áudio"
		tom="perigo"
		carregando={apagando}
		erro={erroApagar}
		aoConfirmar={confirmarRemocao}
	>
		O arquivo será removido da biblioteca. Categorias que usavam este áudio voltam para a fanfarra
		clássica.
	</Confirmacao>
{/if}

<style>
	.topo-cabecalho {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--esp-2) var(--esp-3);
	}

	.contador-audios {
		font-size: var(--texto-sm);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		color: var(--cor-texto-3);
	}

	.acoes-adicionar {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.resumo-slots {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--esp-2);
	}

	@media (min-width: 640px) {
		.resumo-slots {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (min-width: 900px) {
		.resumo-slots {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}

	.slot-card {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg, 14px);
		background: var(--cor-superficie);
	}

	.slot-card.ativo {
		border-color: color-mix(in srgb, var(--mod-hall) 55%, var(--cor-linha));
		background: color-mix(in srgb, var(--mod-hall) 9%, var(--cor-superficie));
	}

	.slot-rotulo {
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--cor-texto-3);
	}

	.slot-card.ativo .slot-rotulo {
		color: var(--mod-hall);
	}

	.slot-valor {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
		/* O nome comprido de um áudio quebra a linha, em vez de alargar a tela. */
		overflow-wrap: anywhere;
	}

	.slot-card.ativo .slot-valor {
		color: var(--cor-texto);
	}

	.lista-audios {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.cartao-audio {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		padding: var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg, 14px);
		background: var(--cor-superficie);
		transition: border-color 150ms var(--ease-saida);
	}

	.cartao-audio.tocando {
		border-color: var(--mod-hall);
		background: color-mix(in srgb, var(--mod-hall) 8%, var(--cor-superficie));
	}

	.botao-tocar {
		flex: none;
		width: var(--toque-min);
		height: var(--toque-min);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border: 1px solid var(--cor-linha);
		border-radius: 999px;
		background: var(--cor-superficie-2);
		color: var(--cor-texto);
		cursor: pointer;
		touch-action: manipulation;
		transition:
			transform var(--dur-toque) var(--ease-saida),
			background-color 150ms var(--ease-saida),
			border-color 150ms var(--ease-saida),
			color 150ms var(--ease-saida);
	}

	.botao-tocar.ativo {
		border-color: var(--mod-hall);
		background: var(--mod-hall);
		color: #211005;
	}

	@media (hover: hover) {
		.botao-tocar:not(:disabled):not(.ativo):hover {
			border-color: var(--mod-hall);
			color: var(--mod-hall);
		}
	}

	.botao-tocar:not(:disabled):active {
		transform: scale(0.94);
	}

	.botao-tocar:disabled {
		opacity: 0.5;
		cursor: wait;
	}

	.botao-tocar:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	.info-audio {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.linha-titulo-audio {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-1) var(--esp-2);
	}

	.nome-audio {
		font-size: var(--texto-base);
		font-weight: 700;
		color: var(--cor-texto);
		overflow-wrap: anywhere;
	}

	.selo-slot {
		display: inline-flex;
		align-items: center;
		padding: 2px 8px;
		border-radius: 999px;
		background: color-mix(in srgb, var(--mod-hall) 18%, transparent);
		border: 1px solid color-mix(in srgb, var(--mod-hall) 48%, transparent);
		color: var(--mod-hall);
		font-size: 11px;
		font-weight: 700;
		white-space: nowrap;
	}

	.meta-audio {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.chip-tipo {
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.detalhe-arquivo {
		font-variant-numeric: tabular-nums;
		color: var(--cor-texto-3);
	}

	.acoes-audio {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--esp-1);
	}

	@media (max-width: 540px) {
		.cartao-audio {
			flex-wrap: wrap;
		}

		.acoes-audio {
			width: 100%;
			justify-content: flex-end;
			padding-top: var(--esp-1);
			border-top: 1px solid var(--cor-linha);
		}
	}

	.form-audio {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.campo-bloco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.rotulo-campo {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto);
	}

	.dica-campo {
		margin: 0;
		font-size: var(--texto-sm);
		color: var(--cor-texto-3);
	}

	.seletor-arquivo {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-height: 68px;
		padding: var(--esp-3) var(--esp-4);
		border: 1.5px dashed var(--cor-linha-forte, var(--cor-linha));
		border-radius: var(--raio-lg, 14px);
		background: var(--cor-superficie-2);
		color: var(--cor-texto);
		cursor: pointer;
		transition:
			border-color 150ms var(--ease-saida),
			background-color 150ms var(--ease-saida);
	}

	.seletor-arquivo.preenchido {
		border-style: solid;
		border-color: color-mix(in srgb, var(--mod-hall) 60%, var(--cor-linha));
		background: color-mix(in srgb, var(--mod-hall) 8%, var(--cor-superficie));
	}

	.seletor-arquivo input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		cursor: pointer;
	}

	.seletor-arquivo:focus-within {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	.texto-seletor {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.texto-seletor strong {
		font-size: var(--texto-sm);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.texto-seletor small {
		font-size: 12px;
		color: var(--cor-texto-2);
	}

	.erro {
		margin: 0;
		font-size: var(--texto-sm);
		color: var(--cor-erro);
	}
</style>
