<script lang="ts">
	/**
	 * A cerimônia do Eagles Awards, na TV pelo notebook. Primeiro a página baixa tudo (os dados e
	 * as imagens) e só libera "Começar" quando termina: daí em diante nada depende da rede, menos
	 * "Publicar resultados". O apresentador conduz pelo teclado ou pelo passador de slides.
	 */
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { buscarArrayBuffer, buscarFotoUrl } from '$lib/api';
	import {
		ErroHall,
		apagarArquivo,
		buscarEdicao,
		criarAudio,
		enviarArquivoAudio,
		listarAudios,
		listarTrofeus,
		publicarEdicao
	} from '$lib/hall/api';
	import CenaEtapa from '$lib/hall/cerimonia/CenaEtapa.svelte';
	import Palco from '$lib/hall/cerimonia/Palco.svelte';
	import {
		aplicarComando,
		bloqueioDaEtapa,
		comandoDaTecla,
		concluirSuspense,
		reacaoDaTecla,
		type Comando,
		type ContextoBloqueio,
		type EstadoCerimonia
	} from '$lib/hall/cerimonia/controle';
	import { prepararArte } from '$lib/hall/cerimonia/arte';
	import type { DisparoPalco, TipoExplosaoPalco } from '$lib/hall/cerimonia/particulas';
	import { prepararImagens } from '$lib/hall/cerimonia/preparar';
	import { carregarModeloExclusivo } from '$lib/hall/three/modelo-exclusivo';
	import {
		VOLUME_TRILHA_PADRAO,
		criarSomCerimonia,
		type EstadoTrilha
	} from '$lib/hall/cerimonia/som';
	import {
		LIMITE_AUDIOS_AWARD,
		MAX_BYTES_AUDIO_AWARD,
		REACOES_PALCO,
		buscarAguiaAward,
		idDoAudioCustom,
		pulsoDoTipoAudio,
		rotuloTipoAudio,
		type PulsoPalco,
		type ReacaoPalcoId
	} from '$shared/hall/aguias-awards';
	import {
		indiceAnterior,
		montarSequencia,
		rotuloDoAvanco,
		type Etapa
	} from '$lib/hall/cerimonia/sequencia';
	import { fogosDoEncerramento } from '$lib/hall/cerimonia/encerramento';
	import {
		anuncioDaCategoria,
		anuncioDoEncerramento,
		anuncioDoTrofeu,
		despedidaDaNoite,
		mostraRodape,
		nomeDaCategoria
	} from '$lib/hall/cerimonia/textos';
	import { paraEntrada, paraLocal } from '$lib/hall/edicao-local';
	import EstudioVisual, {
		type DestinoRoteiroCerimonia,
		type SecaoEstudio
	} from '$lib/hall/EstudioVisual.svelte';
	import { criarVisualEdicao, visualHall } from '$lib/hall/visual.svelte';
	import { movimentoReduzido } from '$lib/transicoes';
	import { ROTULO_METAL, modeloExclusivoDaForma } from '$shared/hall/colecao';
	import {
		MODOS_TROFEUS_CERIMONIA,
		PRESETS_VISUAIS,
		ROTULO_MODO_TROFEUS_CERIMONIA,
		nomeDoTemaVisual,
		type ModoTrofeusCerimonia
	} from '$shared/hall/visual';
	import { juntarNomes, nomeDoRegistro, problemasDaEdicao } from '$shared/hall/regras';
	import type { AudioAwardApi, EdicaoApi, TrofeuApi } from '$shared/hall/tipos';
	import Aviso from '$ui/Aviso.svelte';
	import BadgeStatus from '$ui/BadgeStatus.svelte';
	import BarraProgresso from '$ui/BarraProgresso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';

	type Fase =
		| 'carregando'
		| 'sem-permissao'
		| 'nao-encontrada'
		| 'erro'
		| 'preparando'
		| 'pronta'
		| 'apresentando';

	/** Quanto cada imagem pode levar para chegar; a que não chega vira as iniciais. */
	const PRAZO_IMAGEM_MS = 15_000;
	/** Trilhas sonoras podem ir até 12 MB e levar um pouco mais para baixar no preparo. */
	const PRAZO_AUDIO_MS = 45_000;
	const ACCEPT_AUDIO =
		'audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/x-m4a,audio/webm,.mp3,.wav,.ogg,.m4a,.webm';
	const MAX_MB_AUDIO = Math.round(MAX_BYTES_AUDIO_AWARD / (1024 * 1024));
	/** Os botões da tela somem depois deste tempo sem o mouse se mexer. */
	const CONTROLES_MS = 3000;

	// Tema visual exclusivo desta edição: alterações aqui não alteram o Estúdio 3D global nem outros anos.
	const visualEdicao = criarVisualEdicao((anoSalvo, visual) => {
		if (edicao && edicao.ano === anoSalvo) {
			edicao = { ...edicao, visual };
		}
	});
	const cfgVisual = $derived(visualEdicao.config);
	const nomeTemaEdicao = $derived(nomeDoTemaVisual(cfgVisual));
	/** A cortina fecha no tempo configurado; a cena troca atrás dela logo depois. */
	const trocaMs = $derived(
		Math.max(
			450,
			Math.round(
				(cfgVisual.tempos.cortinaMs / Math.max(0.5, cfgVisual.tempos.velocidadeGeral)) * 1.05
			)
		)
	);
	let estudioAberto = $state(false);
	let abaEstudio = $state<SecaoEstudio>('temas');

	const ano = $derived(/^\d{4}$/.test(page.params.ano ?? '') ? Number(page.params.ano) : null);

	let fase = $state<Fase>('carregando');
	let edicao = $state<EdicaoApi | null>(null);
	let trofeus = $state.raw<TrofeuApi[]>([]);
	let audios = $state.raw<AudioAwardApi[]>([]);
	let erroCarga = $state('');
	let feitas = $state(0);
	let total = $state(0);
	let falhas = $state(0);
	let falhasAudio = $state(0);
	let imagens = $state.raw(new Map<string, string>());
	/** "" é a abertura; senão, a posição da categoria. */
	let inicio = $state('');

	const slotCortina = $derived(audios.find((a) => a.padraoDe === 'cortina')?.id ?? null);
	const slotSuspense = $derived(audios.find((a) => a.padraoDe === 'suspense')?.id ?? null);
	const slotVencedor = $derived(audios.find((a) => a.padraoDe === 'vencedor')?.id ?? null);
	const audiosTrilha = $derived(
		audios.filter((a) => a.tipo === 'trilha' || a.padraoDe === 'trilha')
	);
	const audiosEfeitos = $derived(
		audios.filter((a) => a.tipo !== 'trilha' && a.padraoDe !== 'trilha')
	);
	let trilhaSelecionadaId = $state('');
	let volumeTrilhaPct = $state(Math.round(VOLUME_TRILHA_PADRAO * 100));
	let estadoTrilha = $state<EstadoTrilha>({
		id: null,
		estado: 'parada',
		volume: VOLUME_TRILHA_PADRAO,
		atenuada: false
	});
	let trilhaPausadaManual = $state(false);
	let enviandoTrilha = $state(false);
	let erroTrilha = $state<string | null>(null);
	let inputTrilhaEl = $state<HTMLInputElement | null>(null);
	const trilhaAtualItem = $derived(audios.find((a) => a.id === trilhaSelecionadaId) ?? null);

	// ---- Carregar e preparar -----------------------------------------------------------------
	let pedido = 0;

	async function carregar(alvo: number | null) {
		const meu = ++pedido;
		fase = 'carregando';
		if (alvo === null) {
			fase = 'nao-encontrada';
			return;
		}
		try {
			// Projetada para todos: mostra as mesmas fotos do cadastro, como decidido pela liderança.
			const [e, lista, listaAudios] = await Promise.all([
				buscarEdicao(alvo),
				listarTrofeus(),
				listarAudios().catch(() => [] as AudioAwardApi[])
			]);
			if (meu !== pedido) return;
			edicao = e;
			visualEdicao.sincronizarEdicao(e.ano, e.visual);
			trofeus = lista.trofeus.filter((t) => t.ano === alvo);
			audios = listaAudios;
			trilhaSelecionadaId = listaAudios.find((a) => a.padraoDe === 'trilha')?.id ?? '';
			erroTrilha = null;
			inicio = '';
			await preparar(e, trofeus, listaAudios, meu);
		} catch (err) {
			if (meu !== pedido) return;
			if (err instanceof ErroHall && err.status === 403) fase = 'sem-permissao';
			else if (err instanceof ErroHall && err.status === 404) fase = 'nao-encontrada';
			else {
				erroCarga =
					err instanceof ErroHall ? err.message : 'Não foi possível carregar a premiação.';
				fase = 'erro';
			}
		}
	}

	$effect(() => {
		const alvo = ano;
		untrack(() => void carregar(alvo));
	});

	async function preparar(
		e: EdicaoApi,
		doAno: TrofeuApi[],
		listaAudios: AudioAwardApi[],
		meu: number
	) {
		const urls = [
			...e.categorias.flatMap((c) =>
				c.registros.flatMap((r) => r.membros.flatMap((m) => (m.fotoUrl ? [m.fotoUrl] : [])))
			),
			...doAno.flatMap((t) => [...(t.arte ? [t.arte.url] : []), ...t.fotos.map((f) => f.url)])
		];
		feitas = 0;
		total = new Set(urls).size;
		falhas = 0;
		falhasAudio = 0;
		fase = 'preparando';
		const modelosExclusivos = [
			...new Set(
				doAno
					.map((t) => modeloExclusivoDaForma(t.forma)?.glbUrl)
					.filter((u): u is string => Boolean(u))
			)
		];
		const [pronto, prontoAudios] = await Promise.all([
			prepararImagens(urls, carregarImagem, (f, t) => {
				if (meu !== pedido) return;
				feitas = f;
				total = t;
			}),
			prepararAudios(listaAudios),
			prepararArte(PRAZO_IMAGEM_MS),
			Promise.all(modelosExclusivos.map(carregarModeloExclusivo))
		]);
		if (meu !== pedido) return;
		imagens = pronto.mapa;
		falhas = pronto.falhas;
		falhasAudio = prontoAudios.falhas;
		som.carregarPersonalizados(prontoAudios.mapa);
		fase = 'pronta';
	}

	async function prepararAudios(
		lista: AudioAwardApi[]
	): Promise<{ mapa: Map<string, ArrayBuffer>; falhas: number }> {
		const mapa = new Map<string, ArrayBuffer>();
		let erros = 0;
		if (lista.length === 0) return { mapa, falhas: 0 };
		await Promise.all(
			lista.map(async (item) => {
				const dados = await carregarAudioBuffer(item.url);
				if (dados) mapa.set(item.id, dados);
				else erros++;
			})
		);
		return { mapa, falhas: erros };
	}

	function carregarAudioBuffer(url: string): Promise<ArrayBuffer | null> {
		let timer: ReturnType<typeof setTimeout> | undefined;
		const prazo = new Promise<null>((resolver) => {
			timer = setTimeout(() => resolver(null), PRAZO_AUDIO_MS);
		});
		return Promise.race([buscarArrayBuffer(url), prazo]).finally(() => clearTimeout(timer));
	}

	/** Baixa a imagem e a decodifica, com prazo, para ela não aparecer pela metade no telão. */
	function carregarImagem(url: string): Promise<string | null> {
		let timer: ReturnType<typeof setTimeout> | undefined;
		const prazo = new Promise<null>((resolver) => {
			timer = setTimeout(() => resolver(null), PRAZO_IMAGEM_MS);
		});
		const baixar = buscarFotoUrl(url).then(async (local) => {
			if (!local) return null;
			const img = new Image();
			img.src = local;
			await img.decode();
			return local;
		});
		return Promise.race([baixar, prazo]).finally(() => clearTimeout(timer));
	}

	/** O que impediria publicar: só informação, o ensaio continua possível. */
	const faltas = $derived(
		edicao
			? problemasDaEdicao(paraEntrada(paraLocal(edicao), edicao.revisao).categorias, 'publicar')
			: []
	);

	// ---- Apresentação ---------------------------------------------------------------------------
	let seq = $state.raw<Etapa[]>([]);
	let estado = $state.raw<EstadoCerimonia>({ indice: 0, bloqueadoAte: 0 });
	let calmo = $state(false);
	/**
	 * A etapa que o palco mostra, montada na hora `desde`. Ao entrar numa categoria, ela troca só
	 * depois de a cortina fechar.
	 */
	let cena = $state<{ indice: number; animar: boolean; versao: number; desde: number } | null>(
		null
	);
	let cenaSeq = 0;
	/** A última cena que já apareceu na tela, e quanto ela demorou para isso. */
	let naTela = { versao: 0, demora: 0 };
	let saltoDireto = false;
	let ignorarProximaCena = false;
	let ultimoModoTrofeus: ModoTrofeusCerimonia | null = null;
	let aberta = $state(false);
	let cortinaInstantanea = $state(false);
	/** A etapa para onde o palco foi (ou está indo): diz se o apresentador avançou ou voltou. */
	let indiceDaCena = -1;

	const etapaAtual = $derived(seq[estado.indice]);
	const rotuloAvancar = $derived(rotuloDoAvanco(seq, estado.indice));
	// Na última etapa (o encerramento ou os créditos), a barra fica à vista para publicar.
	const ultimaEtapa = $derived(estado.indice === seq.length - 1);
	// O rodapé da equipe, só nas telas das categorias (o da cena que está no palco).
	const rodape = $derived(cfgVisual.encerramento.rodape.trim());
	const tipoDaCena = $derived(cena ? seq[cena.indice]?.tipo : undefined);
	const progressoFracao = $derived(
		seq.length > 1 ? Math.min(1, Math.max(0, estado.indice / (seq.length - 1))) : 1
	);
	const trofeusUmPorUm = $derived(cfgVisual.efeitos3d.exibicaoTrofeus === 'individual-3d');

	function montarSequenciaAtual(aPartirDe?: number): Etapa[] {
		const e = edicao;
		if (!e) return [];
		return montarSequencia({
			temTrofeus: trofeus.length > 0,
			qtdTrofeus: trofeus.length,
			trofeusUmPorUm: cfgVisual.efeitos3d.exibicaoTrofeus === 'individual-3d',
			temIntroducao: cfgVisual.introducao.ativa,
			mostrarCategorias: cfgVisual.introducao.mostrarCategorias,
			temCreditos: cfgVisual.encerramento.creditos,
			categorias: e.categorias.map((c) => ({
				registros: c.registros.length,
				direto: c.revelarDireto
			})),
			aPartirDe
		});
	}

	const destinosRoteiro = $derived.by((): DestinoRoteiroCerimonia[] => {
		const e = edicao;
		if (!e || fase !== 'apresentando') return [];
		const itens: DestinoRoteiroCerimonia[] = [
			{
				id: 'abertura',
				grupo: 'abertura',
				rotulo: 'Abertura',
				subtitulo: `Eagles Awards ${e.ano}`,
				ativa: etapaAtual?.tipo === 'abertura'
			}
		];
		if (cfgVisual.introducao.ativa) {
			itens.push({
				id: 'introducao',
				grupo: 'abertura',
				rotulo: 'Introdução',
				subtitulo: cfgVisual.introducao.tituloHistoria.trim() || 'Narrativa inicial',
				ativa: etapaAtual?.tipo === 'introducao'
			});
		}
		if (trofeus.length > 0) {
			if (trofeusUmPorUm) {
				trofeus.forEach((trofeu, idx) => {
					const exclusivo = modeloExclusivoDaForma(trofeu.forma);
					itens.push({
						id: `trofeu:${idx}`,
						grupo: 'trofeus',
						numero: String(idx + 1).padStart(2, '0'),
						rotulo: trofeu.nome,
						subtitulo:
							trofeu.evento?.titulo.trim() ||
							(exclusivo ? `Exclusivo · ${exclusivo.rotulo}` : ROTULO_METAL[trofeu.metal]),
						ativa: etapaAtual?.tipo === 'trofeu' && etapaAtual.indiceTrofeu === idx
					});
				});
			} else {
				itens.push({
					id: 'trofeus',
					grupo: 'abertura',
					rotulo: `Troféus de ${e.ano}`,
					subtitulo: `${trofeus.length} ${trofeus.length === 1 ? 'troféu' : 'troféus'}`,
					ativa: etapaAtual?.tipo === 'trofeus'
				});
			}
		}
		if (cfgVisual.introducao.mostrarCategorias && e.categorias.length > 0) {
			itens.push({
				id: 'categorias',
				grupo: 'categorias',
				rotulo: 'Categorias da noite',
				subtitulo: `Apresentação geral · ${e.categorias.length} ${e.categorias.length === 1 ? 'categoria' : 'categorias'}`,
				ativa: etapaAtual?.tipo === 'categorias'
			});
		}
		e.categorias.forEach((cat, idx) => {
			const aguia = buscarAguiaAward(cat.aguia);
			itens.push({
				id: `categoria:${idx}`,
				grupo: 'categorias',
				numero: String(idx + 1).padStart(2, '0'),
				rotulo: nomeDaCategoria(cat, idx),
				subtitulo: cat.tituloTematico.trim() || undefined,
				iconeSrc: aguia.miniatura ?? aguia.src ?? null,
				ativa: Boolean(etapaAtual && 'indice' in etapaAtual && etapaAtual.indice === idx)
			});
		});
		itens.push({
			id: 'encerramento',
			grupo: 'encerramento',
			rotulo: 'Encerramento',
			subtitulo: despedidaDaNoite(cfgVisual.encerramento),
			ativa: etapaAtual?.tipo === 'encerramento'
		});
		if (cfgVisual.encerramento.creditos && e.categorias.length > 0) {
			itens.push({
				id: 'creditos',
				grupo: 'encerramento',
				rotulo: 'Créditos',
				subtitulo: 'Lista final da noite',
				ativa: etapaAtual?.tipo === 'creditos'
			});
		}
		return itens;
	});

	function encontrarIndiceNaSeq(lista: Etapa[], id: string): number {
		if (id.startsWith('categoria:')) {
			const idxCat = Number(id.slice('categoria:'.length));
			return lista.findIndex((et) => et.tipo === 'categoria' && et.indice === idxCat);
		}
		if (id.startsWith('trofeu:')) {
			const idxTrof = Number(id.slice('trofeu:'.length));
			return lista.findIndex((et) => et.tipo === 'trofeu' && et.indiceTrofeu === idxTrof);
		}
		return lista.findIndex((et) => et.tipo === id);
	}

	function saltarParaDestino(id: string) {
		const e = edicao;
		if (!e || fase !== 'apresentando') return;
		let lista = seq;
		let alvo = encontrarIndiceNaSeq(lista, id);
		if (alvo < 0) {
			// Se a apresentação começou de uma categoria do meio ou uma etapa foi ligada ao vivo,
			// monta a sequência completa para permitir ir a qualquer parte da cerimônia.
			lista = montarSequenciaAtual();
			alvo = encontrarIndiceNaSeq(lista, id);
			if (alvo < 0) return;
			seq = lista;
		} else if (alvo === estado.indice) {
			return;
		}
		const destino = lista[alvo]!;
		saltoDireto = true;
		estado = {
			indice: alvo,
			bloqueadoAte: bloqueioDaEtapa(
				destino,
				performance.now(),
				calmo,
				contextoDaEtapa(destino, etapaAtual)
			)
		};
	}

	function abrirRoteiro() {
		if (estudioAberto && abaEstudio === 'roteiro') {
			estudioAberto = false;
			return;
		}
		abaEstudio = 'roteiro';
		estudioAberto = true;
		mostrarControles();
	}

	// ---- Som opcional e mesa de reações ao vivo -------------------------------------------------
	let somAtivo = $state(false);
	let mesaAberta = $state(false);
	let audioTocando = $state(false);
	let pulso = $state<{ chave: number; tipo: PulsoPalco } | null>(null);
	let pulsoSeq = 0;
	let explosao = $state<DisparoPalco | null>(null);
	let explosaoSeq = 0;
	let timerExplosao: ReturnType<typeof setTimeout> | undefined;
	const som = criarSomCerimonia();

	function dispararExplosao(tipo: TipoExplosaoPalco, atrasoMs = 0, x?: number, y?: number) {
		if (calmo) return;
		if (atrasoMs > 0) {
			clearTimeout(timerExplosao);
			timerExplosao = setTimeout(() => {
				explosao = { chave: ++explosaoSeq, tipo, x, y };
			}, atrasoMs);
			return;
		}
		explosao = { chave: ++explosaoSeq, tipo, x, y };
	}

	// Os fogos dourados do encerramento: quatro explosões, a primeira depois do atraso.
	let timersFogos: ReturnType<typeof setTimeout>[] = [];

	function pararFogos() {
		for (const timer of timersFogos) clearTimeout(timer);
		timersFogos = [];
	}

	function dispararFogos(atrasoInicialMs: number) {
		if (calmo) return;
		pararFogos();
		timersFogos = fogosDoEncerramento().map((fogo) =>
			setTimeout(() => {
				explosao = { chave: ++explosaoSeq, tipo: 'ouro', x: fogo.x, y: fogo.y };
			}, atrasoInicialMs + fogo.atrasoMs)
		);
	}

	function limparNomeTrilha(nomeArquivo: string): string {
		const limpo = nomeArquivo
			.replace(/\.[^.]+$/, '')
			.replace(/[_-]+/g, ' ')
			.replace(/\s+/g, ' ')
			.trim()
			.slice(0, 60);
		return limpo || 'Trilha sonora';
	}

	function aoMudarVolumeTrilha(pct: number) {
		volumeTrilhaPct = Math.min(100, Math.max(0, Math.round(pct)));
		som.definirVolumeTrilha(volumeTrilhaPct / 100);
	}

	function aoEscolherTrilha(id: string) {
		trilhaSelecionadaId = id;
		erroTrilha = null;
		if (!id) {
			som.pararTrilha(220);
			return;
		}
		if (fase === 'pronta') {
			somAtivo = true;
			if (estadoTrilha.estado === 'tocando') {
				som.desbloquear();
				som.definirVolumeTrilha(volumeTrilhaPct / 100);
				void som.iniciarTrilha(id, { fadeInMs: 400, reiniciar: true });
			}
		} else if (fase === 'apresentando') {
			if (!somAtivo) somAtivo = true;
			trilhaPausadaManual = false;
			som.desbloquear();
			som.definirVolumeTrilha(volumeTrilhaPct / 100);
			void som.iniciarTrilha(id, { fadeInMs: 600, reiniciar: true });
		}
	}

	function alternarTrilha() {
		if (!trilhaSelecionadaId) {
			const padrao = audiosTrilha[0]?.id ?? '';
			if (!padrao) return;
			trilhaSelecionadaId = padrao;
		}
		if (estadoTrilha.estado === 'tocando') {
			trilhaPausadaManual = true;
			som.pausarTrilha(280);
			return;
		}
		if (!somAtivo) somAtivo = true;
		trilhaPausadaManual = false;
		som.desbloquear();
		som.definirVolumeTrilha(volumeTrilhaPct / 100);
		if (estadoTrilha.estado === 'pausada' && estadoTrilha.id === trilhaSelecionadaId) {
			void som.retomarTrilha(450);
		} else {
			void som.iniciarTrilha(trilhaSelecionadaId, { fadeInMs: 550 });
		}
	}

	function testarEfeitoSobreTrilha() {
		if (!somAtivo) somAtivo = true;
		som.desbloquear();
		som.vencedor('fanfarra', slotVencedor);
	}

	async function aoEnviarTrilhaArquivo(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0] ?? null;
		input.value = '';
		if (!file || enviandoTrilha) return;
		erroTrilha = null;

		if (audios.length >= LIMITE_AUDIOS_AWARD) {
			erroTrilha = `A biblioteca já atingiu o limite de ${LIMITE_AUDIOS_AWARD} áudios. Remova um em “Gerenciar áudios”.`;
			return;
		}
		if (file.size === 0) {
			erroTrilha = 'O arquivo escolhido está vazio.';
			return;
		}
		if (file.size > MAX_BYTES_AUDIO_AWARD) {
			erroTrilha = `Arquivo grande demais (máximo ${MAX_MB_AUDIO} MB).`;
			return;
		}

		enviandoTrilha = true;
		let arquivoEnviadoId: string | null = null;
		try {
			const [buf, enviado] = await Promise.all([file.arrayBuffer(), enviarArquivoAudio(file)]);
			arquivoEnviadoId = enviado.id;
			const novo = await criarAudio({
				arquivoId: enviado.id,
				nome: limparNomeTrilha(file.name),
				tipo: 'trilha',
				padraoDe: 'trilha'
			});
			arquivoEnviadoId = null;
			som.registrarPersonalizado(novo.id, buf);
			audios = [
				...audios.map((a) => (a.padraoDe === 'trilha' ? { ...a, padraoDe: null } : a)),
				novo
			];
			trilhaSelecionadaId = novo.id;
			somAtivo = true;
		} catch (err) {
			if (arquivoEnviadoId) {
				await apagarArquivo(arquivoEnviadoId).catch(() => {});
			}
			erroTrilha =
				err instanceof ErroHall ? err.message : 'Não foi possível enviar a trilha sonora.';
		} finally {
			enviandoTrilha = false;
		}
	}

	function alternarSom() {
		somAtivo = !somAtivo;
		if (somAtivo) {
			som.desbloquear();
			som.definirVolumeTrilha(volumeTrilhaPct / 100);
			if (fase === 'apresentando' && trilhaSelecionadaId && !trilhaPausadaManual) {
				if (estadoTrilha.estado === 'pausada' && estadoTrilha.id === trilhaSelecionadaId) {
					void som.retomarTrilha(500);
				} else {
					void som.iniciarTrilha(trilhaSelecionadaId, { fadeInMs: 600 });
				}
			}
		} else {
			som.pararTudo(160);
			mesaAberta = false;
		}
	}

	function dispararPulso(tipo: PulsoPalco | undefined, comParticulas = false) {
		if (!tipo || calmo) return;
		pulso = { chave: ++pulsoSeq, tipo };
		if (comParticulas) dispararExplosao(tipo);
	}

	function dispararReacao(id: ReacaoPalcoId, forcarSom = false) {
		if (!somAtivo && !forcarSom) return;
		if (forcarSom && !somAtivo) somAtivo = true;
		som.desbloquear();
		som.reacao(id);
		const item = REACOES_PALCO.find((r) => r.id === id);
		dispararPulso(item?.pulso, true);
	}

	function dispararAudioCustom(item: AudioAwardApi) {
		if (!somAtivo) somAtivo = true;
		som.desbloquear();
		void som.tocarPersonalizado(item.id);
		dispararPulso(pulsoDoTipoAudio(item.tipo), true);
	}

	function pararSomAtual() {
		som.parar(160);
	}

	function contextoDaEtapa(etapa: Etapa, anterior?: Etapa): ContextoBloqueio {
		const tempos = cfgVisual.tempos;
		if (etapa.tipo === 'indicados') {
			return { itens: edicao?.categorias[etapa.indice]?.registros.length ?? 0, tempos };
		}
		if (etapa.tipo === 'trofeus') {
			return { itens: trofeus.length, tempos };
		}
		if (etapa.tipo === 'categoria' || etapa.tipo === 'encerramento') {
			const estavaAberta =
				anterior !== undefined && anterior.tipo !== 'abertura' && anterior.tipo !== 'encerramento';
			return { trocaCortina: estavaAberta, tempos };
		}
		return { tempos };
	}

	function comecar() {
		const e = edicao;
		if (!e || fase !== 'pronta') return;
		seq = montarSequenciaAtual(inicio === '' ? undefined : Number(inicio));
		ultimoModoTrofeus = cfgVisual.efeitos3d.exibicaoTrofeus;
		calmo = movimentoReduzido();
		const agora = performance.now();
		estado = {
			indice: 0,
			bloqueadoAte: bloqueioDaEtapa(seq[0]!, agora, calmo, contextoDaEtapa(seq[0]!))
		};
		cena = null;
		aberta = false;
		barraOculta = false;
		indiceDaCena = -1;
		publicadaAgora = false;
		trilhaPausadaManual = false;
		som.pararTudo(0);
		if (somAtivo) {
			som.desbloquear();
			som.definirVolumeTrilha(volumeTrilhaPct / 100);
			if (trilhaSelecionadaId) {
				void som.iniciarTrilha(trilhaSelecionadaId, { fadeInMs: 1200, reiniciar: true });
			}
		}
		fase = 'apresentando';
		pedirTelaCheia();
		mostrarControles();
	}

	// Permite alternar entre vitrine de troféus e exibição 3D um por um ao vivo durante a cerimônia.
	$effect(() => {
		const modo = cfgVisual.efeitos3d.exibicaoTrofeus;
		if (fase !== 'apresentando' || !edicao || trofeus.length === 0) {
			ultimoModoTrofeus = modo;
			return;
		}
		if (ultimoModoTrofeus === null || ultimoModoTrofeus === modo) {
			ultimoModoTrofeus = modo;
			return;
		}
		ultimoModoTrofeus = modo;
		untrack(() => {
			const atual = seq[estado.indice];
			if (!atual) return;
			const primeiro = seq[0];
			const aPartirDe = primeiro?.tipo === 'categoria' ? primeiro.indice : undefined;
			const novaSeq = montarSequenciaAtual(aPartirDe);
			let novoIndice = -1;
			if (atual.tipo === 'trofeus' && modo === 'individual-3d') {
				novoIndice = novaSeq.findIndex((et) => et.tipo === 'trofeu' && et.indiceTrofeu === 0);
			} else if (atual.tipo === 'trofeu' && modo === 'vitrine') {
				novoIndice = novaSeq.findIndex((et) => et.tipo === 'trofeus');
			} else {
				novoIndice = novaSeq.findIndex(
					(et) =>
						et.tipo === atual.tipo &&
						('indice' in et && 'indice' in atual ? et.indice === atual.indice : true) &&
						('indiceTrofeu' in et && 'indiceTrofeu' in atual
							? et.indiceTrofeu === atual.indiceTrofeu
							: true)
				);
			}
			if (novoIndice < 0) return;
			const destino = novaSeq[novoIndice]!;
			const mudouTipoCena = destino.tipo !== atual.tipo;
			seq = novaSeq;
			if (mudouTipoCena) {
				saltoDireto = true;
				estado = {
					indice: novoIndice,
					bloqueadoAte: bloqueioDaEtapa(
						destino,
						performance.now(),
						calmo,
						contextoDaEtapa(destino, atual)
					)
				};
			} else {
				indiceDaCena = novoIndice;
				if (cena) cena = { ...cena, indice: novoIndice };
				ignorarProximaCena = true;
				estado = { indice: novoIndice, bloqueadoAte: estado.bloqueadoAte };
			}
		});
	});

	$effect(() => {
		if (fase !== 'apresentando') return;
		const atual = estado;
		return untrack(() => irParaCena(atual.indice));
	});

	function irParaCena(alvo: number): (() => void) | undefined {
		if (ignorarProximaCena) {
			ignorarProximaCena = false;
			return;
		}
		const etapa = seq[alvo];
		if (!etapa) return;
		const foiSalto = saltoDireto;
		saltoDireto = false;
		const frente = foiSalto || alvo > indiceDaCena;
		const eraFechada = !aberta;
		indiceDaCena = alvo;
		const fechada =
			etapa.tipo === 'abertura' || etapa.tipo === 'encerramento' || etapa.tipo === 'creditos';
		clearTimeout(timerExplosao);
		pararFogos();
		// Voltar mostra a etapa pronta, sem animar a cortina nem a cena.
		cortinaInstantanea = !frente;
		if (foiSalto) som.parar(120);
		if (frente && !calmo) {
			if (etapa.tipo === 'vencedor') {
				const catAtual = edicao?.categorias[etapa.indice];
				if (catAtual?.registros.some((r) => r.venceu)) {
					dispararExplosao('vencedor', 320, 640, 356);
				}
			} else if (etapa.tipo === 'trofeu') {
				dispararExplosao('ouro', eraFechada ? 460 : 180, 420, 340);
			} else if (etapa.tipo === 'categoria') {
				dispararExplosao('categoria', aberta ? trocaMs + 1320 : 1320, 640, 245);
			} else if (etapa.tipo === 'encerramento') {
				// Com a cortina aberta, a cena entra depois que ela fecha.
				dispararFogos((aberta ? trocaMs : 0) + 1500);
			}
		}
		if (!frente) {
			som.parar(120);
		} else if (somAtivo) {
			if (etapa.tipo === 'indicados') {
				const qtd = edicao?.categorias[etapa.indice]?.registros.length ?? 0;
				if (qtd > 0 && !calmo) {
					const ritmo = Math.max(0.5, Math.min(2, cfgVisual.tempos.velocidadeGeral));
					const atrasoInicialMs = Math.round(
						(cfgVisual.efeitos3d.modo === 'classico' ? 350 : 320) / ritmo
					);
					const intervaloMs = Math.round(cfgVisual.tempos.intervaloIndicadoMs / ritmo);
					som.cartasIndicados(qtd, atrasoInicialMs, intervaloMs);
				}
			} else if (etapa.tipo === 'suspense') {
				som.suspense(Math.max(400, estado.bloqueadoAte - performance.now()), slotSuspense);
			} else if (etapa.tipo === 'vencedor') {
				const cat = edicao?.categorias[etapa.indice];
				som.vencedor(cat?.efeitoSom, slotVencedor);
				const customId = idDoAudioCustom(cat?.efeitoSom);
				const customItem = customId
					? audios.find((a) => a.id === customId)
					: cat?.efeitoSom === 'fanfarra' && slotVencedor
						? audios.find((a) => a.id === slotVencedor)
						: undefined;
				if (customItem) {
					dispararPulso(pulsoDoTipoAudio(customItem.tipo) ?? 'ouro');
				} else {
					dispararPulso(
						cat?.efeitoSom === 'hype'
							? 'festa'
							: cat?.efeitoSom === 'risadas'
								? 'comedia'
								: cat?.efeitoSom === 'dramatico' || cat?.efeitoSom === 'misterio'
									? 'drama'
									: 'ouro'
					);
				}
			} else if (eraFechada && !fechada) {
				som.cortina(slotCortina);
			}
		}
		if (frente && !calmo && aberta && (etapa.tipo === 'categoria' || fechada)) {
			// A cortina fecha sobre a cena que sai; a nova entra atrás dela e, numa categoria, a
			// cortina reabre.
			aberta = false;
			const timer = setTimeout(() => {
				montarCena(alvo, true);
				aberta = !fechada;
				if (somAtivo && !fechada) som.cortina(slotCortina);
			}, trocaMs);
			return () => clearTimeout(timer);
		}
		if (cena?.indice !== alvo || foiSalto) montarCena(alvo, frente);
		aberta = !fechada;
	}

	function montarCena(indice: number, animar: boolean) {
		cena = { indice, animar, versao: ++cenaSeq, desde: performance.now() };
	}

	// Montar um troféu em 3D pode prender a página por mais tempo que o bloqueio da etapa, e é no
	// primeiro quadro que ela mais demora: a cena só conta como vista a partir do segundo.
	$effect(() => {
		if (!cena || cena.versao === naTela.versao) return;
		const { versao, desde } = cena;
		let quadro = requestAnimationFrame(() => {
			quadro = requestAnimationFrame(() => {
				naTela = { versao, demora: performance.now() - desde };
			});
		});
		return () => cancelAnimationFrame(quadro);
	});

	// O suspense termina sozinho no fim do bloqueio.
	$effect(() => {
		if (fase !== 'apresentando') return;
		const atual = estado;
		if (seq[atual.indice]?.tipo !== 'suspense') return;
		const timer = setTimeout(
			() => {
				estado = concluirSuspense(seq, estado, performance.now(), calmo, cfgVisual.tempos);
			},
			Math.max(0, atual.bloqueadoAte - performance.now())
		);
		return () => clearTimeout(timer);
	});

	function concluirIntroducao() {
		if (fase !== 'apresentando' || etapaAtual?.tipo !== 'introducao') return;
		const prox = estado.indice + 1;
		const destino = seq[prox];
		if (!destino) return;
		estado = {
			indice: prox,
			bloqueadoAte: bloqueioDaEtapa(
				destino,
				performance.now(),
				calmo,
				contextoDaEtapa(destino, etapaAtual)
			)
		};
	}

	/**
	 * `dadoEm` é a hora em que o toque foi dado. Com a página presa, os toques esperam e são tratados
	 * todos depois: pela hora deles, o segundo não pula a etapa que ninguém viu.
	 */
	function executar(comando: Comando, dadoEm: number) {
		if (comando === 'tela_cheia') alternarTelaCheia();
		else if (comando === 'sair') sair();
		else {
			// O tempo da etapa conta de quando ela aparece: o que ela demorou para isso é descontado.
			const apareceu = cena?.indice === estado.indice && cena.versao === naTela.versao;
			estado = aplicarComando(
				seq,
				estado,
				comando,
				performance.now(),
				calmo,
				contextoDaEtapa,
				dadoEm - (apareceu ? naTela.demora : Infinity)
			);
		}
	}

	function aoTeclar(e: KeyboardEvent) {
		if (fase !== 'apresentando' || confirmarPublicar) return;
		if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
		const alvo = e.target as HTMLElement | null;
		const emEditavel = Boolean(
			alvo &&
			(alvo.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName ?? ''))
		);
		if (emEditavel) return;
		if (e.key === 'Escape' && estudioAberto) {
			e.preventDefault();
			estudioAberto = false;
			return;
		}
		if ((e.key === 'c' || e.key === 'C') && !e.repeat) {
			e.preventDefault();
			estudioAberto = !estudioAberto;
			mostrarControles();
			return;
		}
		if ((e.key === 'g' || e.key === 'G') && !e.repeat) {
			e.preventDefault();
			abrirRoteiro();
			return;
		}
		if ((e.key === 'h' || e.key === 'H') && !e.repeat) {
			e.preventDefault();
			alternarBarraOculta();
			return;
		}
		if ((e.key === 'm' || e.key === 'M') && !e.repeat && trilhaSelecionadaId) {
			e.preventDefault();
			alternarTrilha();
			mostrarControles();
			return;
		}
		const emControle = Boolean(alvo?.closest('button, a[href], [role="button"], [role="switch"]'));
		// Não sequestra Space/Enter quando o usuário está operando um botão/link focado por teclado.
		if (emControle && (e.key === ' ' || e.key === 'Enter')) return;
		if (e.key === '0' && !e.repeat && somAtivo) {
			e.preventDefault();
			pararSomAtual();
			return;
		}
		const reacao = reacaoDaTecla({ key: e.key, repeat: e.repeat });
		if (reacao) {
			if (!somAtivo) return;
			e.preventDefault();
			dispararReacao(reacao);
			return;
		}
		const comando = comandoDaTecla({ key: e.key, repeat: false });
		if (!comando) return;
		e.preventDefault();
		if (e.repeat) return;
		executar(comando, e.timeStamp);
	}

	/**
	 * Sair da apresentação volta ao preparo desta página, nunca ao cadastro: o cadastro mostra todos
	 * os vencedores, e o que estiver na tela vai para o telão. "Começar por" fica na categoria em que
	 * parou, para retomar dali.
	 */
	function sair() {
		clearTimeout(timerExplosao);
		pararFogos();
		som.pararTudo(200);
		trilhaPausadaManual = false;
		mesaAberta = false;
		estudioAberto = false;
		barraOculta = false;
		const etapa = etapaAtual;
		inicio = etapa && 'indice' in etapa ? String(etapa.indice) : '';
		confirmarPublicar = false;
		fase = 'pronta';
		if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
	}

	// ---- Tela cheia -------------------------------------------------------------------------------
	let emTelaCheia = $state(false);
	let suportaTelaCheia = $state(true);

	function pedirTelaCheia() {
		// O navegador pode recusar (sem gesto da pessoa, ou num iframe): segue sem tela cheia.
		document.documentElement.requestFullscreen?.().catch(() => {});
	}

	function alternarTelaCheia() {
		if (!suportaTelaCheia) return;
		if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
		else pedirTelaCheia();
	}

	onMount(() => {
		suportaTelaCheia = typeof document.documentElement.requestFullscreen === 'function';
		void visualHall.sincronizarServidor();
		const aoMudar = () => (emTelaCheia = !!document.fullscreenElement);
		document.addEventListener('fullscreenchange', aoMudar);
		som.aoMudarTocando((ativo) => (audioTocando = ativo));
		som.aoMudarTrilha((e) => (estadoTrilha = e));
		som.definirVolumeTrilha(volumeTrilhaPct / 100);
		return () => {
			document.removeEventListener('fullscreenchange', aoMudar);
			clearTimeout(timerControles);
			clearTimeout(timerExplosao);
			pararFogos();
			som.destruir();
			if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
		};
	});

	// ---- Botões na tela ---------------------------------------------------------------------------
	let controlesVisiveis = $state(true);
	let barraOculta = $state(false);
	let timerControles: ReturnType<typeof setTimeout> | undefined;

	function mostrarControles() {
		controlesVisiveis = true;
		clearTimeout(timerControles);
		timerControles = setTimeout(() => (controlesVisiveis = false), CONTROLES_MS);
	}

	function alternarBarraOculta() {
		barraOculta = !barraOculta;
		if (barraOculta) {
			mesaAberta = false;
			controlesVisiveis = false;
			clearTimeout(timerControles);
			if (document.activeElement instanceof HTMLElement) {
				document.activeElement.blur();
			}
		} else {
			mostrarControles();
		}
	}

	const progresso = $derived.by(() => {
		if (!edicao || !etapaAtual) return '';
		if (etapaAtual.tipo === 'trofeu') {
			return `Troféu ${etapaAtual.indiceTrofeu + 1} de ${trofeus.length}`;
		}
		return 'indice' in etapaAtual
			? `Categoria ${etapaAtual.indice + 1} de ${edicao.categorias.length}`
			: `Eagles Awards ${edicao.ano}`;
	});

	// ---- Anúncio para leitores de tela --------------------------------------------------------------
	const anuncio = $derived.by(() => {
		const e = edicao;
		const etapa = etapaAtual;
		if (!e || !etapa) return '';
		if (etapa.tipo === 'abertura') return `Eagles Awards ${e.ano}`;
		if (etapa.tipo === 'introducao') {
			return `Introdução: ${cfgVisual.introducao.tituloHistoria || `Eagles Awards ${e.ano}`}`;
		}
		if (etapa.tipo === 'categorias') {
			return `Categorias desta noite: ${juntarNomes(e.categorias.map(nomeDaCategoria))}`;
		}
		if (etapa.tipo === 'trofeus') {
			return `Troféus de ${e.ano}: ${juntarNomes(trofeus.map((t) => t.nome))}`;
		}
		if (etapa.tipo === 'trofeu') {
			const trofeu = trofeus[etapa.indiceTrofeu];
			return trofeu ? anuncioDoTrofeu(trofeu, etapa.indiceTrofeu, trofeus.length) : '';
		}
		if (etapa.tipo === 'encerramento') return anuncioDoEncerramento(cfgVisual.encerramento);
		if (etapa.tipo === 'creditos') return 'Créditos da noite';
		const categoria = e.categorias[etapa.indice];
		if (!categoria) return '';
		if (etapa.tipo === 'categoria') return anuncioDaCategoria(categoria, etapa.indice);
		if (etapa.tipo === 'indicados') {
			return `Indicados: ${juntarNomes(categoria.registros.map(nomeDoRegistro))}`;
		}
		if (etapa.tipo === 'suspense') return 'E o vencedor é…';
		const vencedores = categoria.registros.filter((r) => r.venceu);
		if (vencedores.length === 0) return 'Vencedor ainda não definido';
		if (vencedores.length === 1) return `Vencedor: ${nomeDoRegistro(vencedores[0]!)}`;
		return `Vencedores: ${juntarNomes(vencedores.map(nomeDoRegistro))}`;
	});

	// ---- Publicar no encerramento de um rascunho ------------------------------------------------------
	let confirmarPublicar = $state(false);
	let publicando = $state(false);
	let erroPublicar = $state<string | undefined>(undefined);
	let problemasPublicar = $state<string[]>([]);
	let publicadaAgora = $state(false);

	function abrirPublicar() {
		erroPublicar = undefined;
		problemasPublicar = [];
		confirmarPublicar = true;
	}

	async function publicar() {
		const e = edicao;
		if (!e || publicando) return;
		publicando = true;
		erroPublicar = undefined;
		problemasPublicar = [];
		try {
			// A revisão que a cerimônia carregou: se alguém gravou depois, não se publica um
			// resultado diferente do que foi anunciado.
			const publicada = await publicarEdicao(e.ano, e.revisao);
			e.situacao = publicada.situacao;
			e.publicadaEm = publicada.publicadaEm;
			e.revisao = publicada.revisao;
			publicadaAgora = true;
			confirmarPublicar = false;
		} catch (err) {
			if (err instanceof ErroHall && err.status === 409) {
				erroPublicar =
					'A premiação mudou depois que a cerimônia foi aberta. Confira o cadastro antes de publicar.';
			} else if (err instanceof ErroHall && err.status > 0) {
				erroPublicar = err.message;
				problemasPublicar = err.problemas;
			} else {
				// Status 0: o pedido nem chegou ao servidor.
				erroPublicar = 'Não deu para publicar agora. Confira a internet e tente de novo.';
			}
		} finally {
			publicando = false;
		}
	}
</script>

<svelte:head>
	<title>Cerimônia{ano !== null ? ` ${ano}` : ''} · Eagles Awards</title>
</svelte:head>

<svelte:window
	onkeydown={aoTeclar}
	onmousemove={() => {
		if (fase === 'apresentando') mostrarControles();
	}}
	onpointerdown={() => {
		if (fase === 'apresentando') mostrarControles();
	}}
/>

{#snippet voltarAoHall()}
	<Botao variante="secundario" href="/hall-da-fama">Voltar ao Hall</Botao>
{/snippet}

{#snippet verPremiacoes()}
	<Botao variante="secundario" href="/hall-da-fama/premiacoes">Ver as premiações</Botao>
{/snippet}

<div class="cerimonia tema-escuro" style={visualEdicao.estiloCss}>
	{#if fase === 'apresentando' && edicao && etapaAtual}
		<main class="apresentacao" class:sem-cursor={!controlesVisiveis && !estudioAberto}>
			<h1 class="visualmente-oculto">Eagles Awards {edicao.ano}</h1>
			<Palco
				{aberta}
				etapa={cena ? seq[cena.indice]?.tipo : 'abertura'}
				config={cfgVisual}
				{calmo}
				instantanea={cortinaInstantanea}
				{pulso}
				disparo={explosao}
				obterNivelAudio={som.obterNivelAudio}
			>
				{#if cena}
					{#key cena.versao}
						<CenaEtapa
							etapa={seq[cena.indice]!}
							{edicao}
							{trofeus}
							{imagens}
							config={cfgVisual}
							calmo={calmo || !cena.animar}
							aoConcluirIntro={concluirIntroducao}
						/>
					{/key}
				{/if}
				{#if rodape && tipoDaCena && mostraRodape(tipoDaCena)}
					<p class="rodape-palco">{rodape}</p>
				{/if}
				<div class="linha-progresso" class:oculta={barraOculta} aria-hidden="true">
					<span class="linha-progresso-fill" style:transform="scaleX({progressoFracao})"></span>
				</div>
				{#if mesaAberta}
					<div class="mesa-reacoes" role="toolbar" aria-label="Mesa de reações sonoras">
						{#if audios.length > 0 || trilhaSelecionadaId}
							<div class="grupo-reacoes grupo-trilha-mesa">
								<div class="topo-grupo-reacoes">
									<span class="rotulo-grupo-reacoes rotulo-com-icone">
										<Icone nome="musica" tamanho={13} />
										<span>Trilha sonora</span>
									</span>
									<span
										class="status-trilha-mesa"
										class:tocando={estadoTrilha.estado === 'tocando'}
										class:atenuada={estadoTrilha.estado === 'tocando' && estadoTrilha.atenuada}
									>
										{#if estadoTrilha.estado === 'tocando' && estadoTrilha.atenuada}
											Volume reduzido pelo efeito
										{:else if estadoTrilha.estado === 'tocando'}
											Tocando em loop
										{:else if estadoTrilha.estado === 'pausada'}
											Pausada
										{:else}
											Parada
										{/if}
									</span>
								</div>
								<div class="controles-trilha-mesa">
									<button
										type="button"
										class="botao-reacao botao-trilha-mesa"
										class:ativa={estadoTrilha.estado === 'tocando'}
										disabled={!trilhaSelecionadaId}
										onclick={alternarTrilha}
									>
										<span class="tecla-reacao" aria-hidden="true">M</span>
										<span>{estadoTrilha.estado === 'tocando' ? 'Pausar' : 'Tocar'}</span>
									</button>
									<select
										class="select-trilha-mesa"
										aria-label="Trilha sonora da cerimônia"
										value={trilhaSelecionadaId}
										onchange={(e) => aoEscolherTrilha(e.currentTarget.value)}
									>
										<option value="">Sem trilha</option>
										{#if audiosTrilha.length > 0}
											<optgroup label="Trilhas sonoras">
												{#each audiosTrilha as item (item.id)}
													<option value={item.id}>{item.nome}</option>
												{/each}
											</optgroup>
										{/if}
										{#if audiosEfeitos.length > 0}
											<optgroup label="Outros áudios">
												{#each audiosEfeitos as item (item.id)}
													<option value={item.id}>{item.nome}</option>
												{/each}
											</optgroup>
										{/if}
									</select>
									<label class="controle-volume-mesa">
										<span>Vol.</span>
										<input
											type="range"
											min="5"
											max="100"
											step="5"
											aria-label="Volume da trilha sonora"
											value={volumeTrilhaPct}
											oninput={(e) => aoMudarVolumeTrilha(Number(e.currentTarget.value))}
										/>
										<span class="pct-volume">{volumeTrilhaPct}%</span>
									</label>
								</div>
							</div>
						{/if}
						{#if audiosEfeitos.length > 0}
							<div class="grupo-reacoes">
								<div class="topo-grupo-reacoes">
									<span class="rotulo-grupo-reacoes">Seus áudios</span>
									{#if audioTocando}
										<button type="button" class="botao-parar-som" onclick={pararSomAtual}>
											<span class="tecla-reacao" aria-hidden="true">0</span>
											<span>Parar áudio</span>
										</button>
									{/if}
								</div>
								<div class="lista-reacoes">
									{#each audiosEfeitos as item (item.id)}
										<button
											type="button"
											class="botao-reacao botao-reacao-custom"
											onclick={() => dispararAudioCustom(item)}
										>
											<Icone nome="som" tamanho={15} />
											<span>{item.nome}</span>
											<span class="tipo-audio-chip">{rotuloTipoAudio(item.tipo)}</span>
										</button>
									{/each}
								</div>
							</div>
						{:else if audioTocando}
							<div class="topo-grupo-reacoes">
								<button type="button" class="botao-parar-som" onclick={pararSomAtual}>
									<span class="tecla-reacao" aria-hidden="true">0</span>
									<span>Parar áudio</span>
								</button>
							</div>
						{/if}
						<div class="grupo-reacoes">
							{#if audiosEfeitos.length > 0 || trilhaSelecionadaId}
								<span class="rotulo-grupo-reacoes">Reações rápidas (1–8)</span>
							{/if}
							<div class="lista-reacoes">
								{#each REACOES_PALCO as r (r.id)}
									<button
										type="button"
										class="botao-reacao"
										onclick={() => dispararReacao(r.id, true)}
									>
										<span class="tecla-reacao" aria-hidden="true">{r.tecla}</span>
										<span>{r.rotulo}</span>
									</button>
								{/each}
							</div>
						</div>
					</div>
				{/if}
				<div
					class="controles"
					class:oculta={barraOculta}
					class:escondidos={!controlesVisiveis && !mesaAberta && !estudioAberto && !ultimaEtapa}
					inert={barraOculta}
					aria-hidden={barraOculta || undefined}
				>
					<button
						type="button"
						class="progresso botao-roteiro"
						aria-expanded={estudioAberto && abaEstudio === 'roteiro'}
						aria-label="Roteiro da cerimônia: {progresso}"
						title="Abrir roteiro para ir direto a abertura, categoria ou encerramento (tecla G)"
						onclick={abrirRoteiro}
					>
						<Icone nome="bussola" tamanho={16} />
						<span>{progresso}</span>
					</button>
					<p class="publicada" role="status">
						{#if publicadaAgora}
							<Icone nome="check" tamanho={18} />
							Resultados publicados
						{/if}
					</p>
					<div class="botoes">
						<button
							type="button"
							class="secundario"
							disabled={indiceAnterior(seq, estado.indice) === estado.indice}
							onclick={(e) => executar('voltar', e.timeStamp)}
						>
							Voltar
						</button>
						{#if rotuloAvancar}
							<button
								type="button"
								class="principal"
								disabled={etapaAtual.tipo === 'suspense'}
								onclick={(e) => executar('avancar', e.timeStamp)}
							>
								{rotuloAvancar}
							</button>
						{:else if edicao.situacao === 'rascunho'}
							<button type="button" class="principal" onclick={abrirPublicar}>
								Publicar resultados
							</button>
						{/if}
						{#if audioTocando}
							<button
								type="button"
								class="secundario botao-parar-barra"
								title="Parar áudio em reprodução (tecla 0)"
								onclick={pararSomAtual}
							>
								Parar som
							</button>
						{/if}
						<button
							type="button"
							class="secundario"
							aria-pressed={mesaAberta}
							onclick={() => {
								mesaAberta = !mesaAberta;
								if (mesaAberta && !somAtivo) {
									somAtivo = true;
									som.desbloquear();
								}
							}}
						>
							Reações
						</button>
						{#if trilhaSelecionadaId}
							<button
								type="button"
								class="secundario botao-icone"
								class:trilha-atenuada={estadoTrilha.estado === 'tocando' && estadoTrilha.atenuada}
								aria-pressed={estadoTrilha.estado === 'tocando'}
								aria-label={estadoTrilha.estado === 'tocando'
									? 'Pausar trilha sonora'
									: 'Tocar trilha sonora'}
								title={estadoTrilha.estado === 'tocando'
									? estadoTrilha.atenuada
										? 'Trilha tocando · volume reduzido pelo efeito (tecla M)'
										: 'Pausar trilha sonora (tecla M)'
									: 'Tocar trilha sonora (tecla M)'}
								onclick={alternarTrilha}
							>
								<Icone nome="musica" tamanho={18} />
							</button>
						{/if}
						<button
							type="button"
							class="secundario botao-icone"
							aria-pressed={somAtivo}
							aria-label={somAtivo ? 'Desligar som da cerimônia' : 'Ligar som da cerimônia'}
							title={somAtivo ? 'Som ligado (teclas 1–8 disparam reações)' : 'Som desligado'}
							onclick={alternarSom}
						>
							<Icone nome={somAtivo ? 'som' : 'som_mudo'} tamanho={18} />
						</button>
						<button
							type="button"
							class="secundario"
							aria-pressed={estudioAberto}
							title="Abrir Estúdio Visual 3D (tecla C)"
							onclick={() => {
								estudioAberto = !estudioAberto;
								mostrarControles();
							}}
						>
							Estúdio 3D
						</button>
						{#if suportaTelaCheia}
							<button
								type="button"
								class="secundario"
								aria-pressed={emTelaCheia}
								onclick={alternarTelaCheia}
							>
								Tela cheia
							</button>
						{/if}
						<button
							type="button"
							class="secundario botao-ocultar"
							aria-label="Ocultar barra"
							title="Ocultar barra de controles (tecla H)"
							onclick={alternarBarraOculta}
						>
							<Icone nome="olho_fechado" tamanho={17} />
							<span>Ocultar</span>
						</button>
						<button type="button" class="secundario" onclick={sair}>Sair</button>
					</div>
				</div>
				{#if barraOculta}
					<button
						type="button"
						class="botao-mostrar-barra"
						class:visivel={controlesVisiveis || ultimaEtapa}
						aria-label="Mostrar barra"
						title="Mostrar barra de controles (tecla H)"
						onclick={alternarBarraOculta}
					>
						<Icone nome="olho" tamanho={16} />
						<span>Mostrar barra</span>
					</button>
				{/if}
			</Palco>
			<p class="visualmente-oculto anuncio" aria-live="polite">{anuncio}</p>
		</main>
	{:else}
		<main class="preparo">
			<div class="coluna">
				{#if edicao && (fase === 'preparando' || fase === 'pronta')}
					<a href="/hall-da-fama/premiacoes/{edicao.ano}" class="voltar">
						<Icone nome="seta_esquerda" tamanho={16} />
						<span>Voltar ao cadastro</span>
					</a>
				{/if}

				<header class="cabeca-preparo">
					<h1>Eagles Awards{ano !== null ? ` ${ano}` : ''}</h1>
					{#if edicao && (fase === 'preparando' || fase === 'pronta')}
						<BadgeStatus
							texto={edicao.situacao === 'publicada' ? 'Publicada' : 'Ensaio: rascunho'}
							tom={edicao.situacao === 'publicada' ? 'sucesso' : 'aviso'}
						/>
					{/if}
				</header>

				{#if fase === 'carregando'}
					<p class="nota">Carregando a premiação…</p>
				{:else if fase === 'sem-permissao'}
					<Vazio
						icone="cadeado"
						titulo="Só líderes e conselheiros abrem a cerimônia."
						acao={voltarAoHall}
					/>
				{:else if fase === 'nao-encontrada'}
					<Vazio
						titulo="Premiação não encontrada"
						descricao="Ela pode ter sido apagada, ou este ano ainda não tem premiação."
						acao={verPremiacoes}
					/>
				{:else if fase === 'erro'}
					<Aviso tom="erro">{erroCarga}</Aviso>
					<div>
						<Botao variante="secundario" onclick={() => carregar(ano)}>Tentar de novo</Botao>
					</div>
				{:else if edicao}
					{#if total > 0}
						<BarraProgresso
							valor={feitas}
							maximo={total}
							rotulo="Preparando as imagens"
							mostrarCabecalho
							textoValor="{feitas} de {total}"
						/>
					{/if}
					{#if fase === 'pronta' && falhas > 0}
						<Aviso tom="aviso">
							{falhas === 1 ? '1 imagem não carregou.' : `${falhas} imagens não carregaram.`}
							Os retratos aparecem com as iniciais, e os troféus, sem a imagem.
						</Aviso>
					{/if}
					{#if fase === 'pronta' && falhasAudio > 0}
						<Aviso tom="aviso">
							{falhasAudio === 1
								? '1 áudio personalizado não carregou.'
								: `${falhasAudio} áudios personalizados não carregaram.`}
							Nos momentos em que faltarem, entram os efeitos prontos da cerimônia.
						</Aviso>
					{/if}
					{#if faltas.length > 0}
						<section class="faltas" aria-labelledby="faltas-titulo">
							<h2 id="faltas-titulo">O que falta</h2>
							<ul>
								{#each faltas as falta (falta)}
									<li>{falta}</li>
								{/each}
							</ul>
							<p class="nota">Dá para ensaiar assim. Só publicar exige tudo.</p>
						</section>
					{/if}
					<div class="campo-select">
						<label for="comecar-por">Começar por</label>
						<select id="comecar-por" bind:value={inicio}>
							<option value="">Abertura</option>
							{#each edicao.categorias as c, i (i)}
								<option value={String(i)}>{c.nome.trim() || `Categoria ${i + 1}`}</option>
							{/each}
						</select>
						<p class="nota">Para retomar do meio, se a apresentação parar.</p>
					</div>
					<div class="bloco-som-preparo">
						<label class="opcao-som">
							<input
								type="checkbox"
								bind:checked={somAtivo}
								onchange={() => {
									if (!somAtivo) som.pararTudo(160);
								}}
							/>
							<span>
								<strong>Ativar som e mesa de reações</strong>
								<small>
									Toca a trilha sonora, os efeitos da cerimônia, seus áudios personalizados e libera
									as teclas 1 a 8 para reações ao vivo.
								</small>
							</span>
						</label>
						<div class="painel-trilha-preparo">
							<div class="topo-trilha-preparo">
								<span class="titulo-trilha-preparo">
									<Icone nome="musica" tamanho={16} />
									<strong>Trilha sonora de fundo</strong>
								</span>
								<input
									bind:this={inputTrilhaEl}
									type="file"
									class="visualmente-oculto"
									accept={ACCEPT_AUDIO}
									aria-label="Enviar arquivo de trilha sonora"
									onchange={aoEnviarTrilhaArquivo}
								/>
								<button
									type="button"
									class="btn-inserir-trilha"
									disabled={enviandoTrilha || fase !== 'pronta'}
									onclick={() => inputTrilhaEl?.click()}
								>
									<Icone nome="plus" tamanho={14} />
									<span>{enviandoTrilha ? 'Enviando…' : 'Inserir trilha'}</span>
								</button>
							</div>
							<p class="nota">
								Toca em loop durante a cerimônia e abaixa o volume automaticamente ao tocar os
								efeitos sonoros. Aceita MP3, WAV, OGG, M4A ou WebM (até {MAX_MB_AUDIO} MB).
							</p>
							<div class="campo-select">
								<label for="trilha-cerimonia">Música da cerimônia</label>
								<select
									id="trilha-cerimonia"
									value={trilhaSelecionadaId}
									disabled={fase !== 'pronta'}
									onchange={(e) => aoEscolherTrilha(e.currentTarget.value)}
								>
									<option value="">Sem trilha sonora</option>
									{#if audiosTrilha.length > 0}
										<optgroup label="Trilhas sonoras">
											{#each audiosTrilha as item (item.id)}
												<option value={item.id}>
													{item.nome}{item.padraoDe === 'trilha' ? ' (padrão)' : ''}
												</option>
											{/each}
										</optgroup>
									{/if}
									{#if audiosEfeitos.length > 0}
										<optgroup label="Outros áudios da biblioteca">
											{#each audiosEfeitos as item (item.id)}
												<option value={item.id}>{item.nome}</option>
											{/each}
										</optgroup>
									{/if}
								</select>
							</div>
							{#if trilhaSelecionadaId}
								<div class="linha-volume-trilha">
									<label for="volume-trilha-preparo">Volume da trilha</label>
									<input
										id="volume-trilha-preparo"
										type="range"
										min="5"
										max="100"
										step="5"
										value={volumeTrilhaPct}
										oninput={(e) => aoMudarVolumeTrilha(Number(e.currentTarget.value))}
									/>
									<span class="pct-volume">{volumeTrilhaPct}%</span>
								</div>
								<div class="acoes-previa-trilha">
									<button
										type="button"
										class="btn-previa-trilha"
										class:ativo={estadoTrilha.estado === 'tocando'}
										onclick={alternarTrilha}
									>
										<Icone
											nome={estadoTrilha.estado === 'tocando' ? 'som_mudo' : 'musica'}
											tamanho={15}
										/>
										<span>
											{estadoTrilha.estado === 'tocando' ? 'Parar prévia' : 'Ouvir trilha'}
										</span>
									</button>
									{#if estadoTrilha.estado === 'tocando'}
										<button
											type="button"
											class="btn-previa-trilha"
											onclick={testarEfeitoSobreTrilha}
										>
											<Icone nome="som" tamanho={15} />
											<span>Testar efeito</span>
										</button>
										{#if estadoTrilha.atenuada}
											<span class="badge-ducking">Volume reduzido</span>
										{/if}
									{/if}
								</div>
								{#if !somAtivo && trilhaAtualItem}
									<p class="nota">
										Marque “Ativar som e mesa de reações” acima para iniciar “{trilhaAtualItem.nome}”
										ao começar.
									</p>
								{/if}
							{/if}
							{#if erroTrilha}
								<p class="erro-trilha" role="alert">{erroTrilha}</p>
							{/if}
						</div>
						<div class="rodape-som-preparo">
							<span class="nota">
								{#if audios.length === 0}
									Nenhum áudio personalizado cadastrado ainda.
								{:else if audios.length === 1}
									1 áudio personalizado pronto offline.
								{:else}
									{audios.length} áudios personalizados prontos offline.
								{/if}
							</span>
							<a class="link-audios-preparo" href="/hall-da-fama/premiacoes/audios">
								Gerenciar áudios
							</a>
						</div>
					</div>
					<div class="bloco-visual-preparo">
						<div class="topo-visual-preparo">
							<span>
								<strong>Visual 3D &amp; iluminação do palco ({edicao.ano})</strong>
								<small>
									{#if visualEdicao.temaProprioSalvo}
										Tema fixo desta edição: {nomeTemaEdicao} (preservado mesmo ao mudar o Hall global).
									{:else}
										Usando padrão global ({nomeTemaEdicao}) — salve no Estúdio 3D para fixar um tema
										próprio de {edicao.ano}.
									{/if}
								</small>
							</span>
							<button
								type="button"
								class="btn-estudio-preparo"
								onclick={() => (estudioAberto = true)}
							>
								<Icone nome="paleta" tamanho={16} />
								<span>Estúdio 3D</span>
							</button>
						</div>
						<div class="faixa-presets-preparo" role="group" aria-label="Temas rápidos da cerimônia">
							{#each PRESETS_VISUAIS as preset (preset.id)}
								<button
									type="button"
									class="chip-preset-preparo"
									class:ativo={cfgVisual.preset === preset.id}
									onclick={() => visualEdicao.aplicarPreset(preset.id, true)}
								>
									<span class="amostras-mini" aria-hidden="true">
										{#each preset.amostras as cor, idx (idx)}
											<span style:background={cor}></span>
										{/each}
									</span>
									<span>{preset.nome}</span>
								</button>
							{/each}
						</div>
						{#if trofeus.length > 0}
							<div class="linha-trofeus-preparo">
								<span class="rotulo-trofeus-preparo">
									<strong>Troféus de {edicao.ano}</strong>
									<small>
										Exiba todos juntos na vitrine ou um por um em 3D com foto e descrição.
									</small>
								</span>
								<div
									class="faixa-modo-trofeus"
									role="group"
									aria-label="Como exibir os troféus na cerimônia"
								>
									{#each MODOS_TROFEUS_CERIMONIA as modoTrofeu (modoTrofeu)}
										<button
											type="button"
											class="chip-preset-preparo"
											class:ativo={cfgVisual.efeitos3d.exibicaoTrofeus === modoTrofeu}
											aria-pressed={cfgVisual.efeitos3d.exibicaoTrofeus === modoTrofeu}
											onclick={() =>
												visualEdicao.atualizar(
													(c) => (c.efeitos3d.exibicaoTrofeus = modoTrofeu as ModoTrofeusCerimonia),
													false
												)}
										>
											{ROTULO_MODO_TROFEUS_CERIMONIA[modoTrofeu]}
										</button>
									{/each}
								</div>
							</div>
						{/if}
					</div>
					<Botao largura="cheia" desabilitado={fase !== 'pronta'} onclick={comecar}>Começar</Botao>
					<p class="nota">
						Na apresentação, a seta para a direita, o espaço e o Page Down avançam; a seta para a
						esquerda e o Page Up voltam; F alterna a tela cheia, H oculta ou mostra a barra, G abre
						o roteiro de cenas, C abre o Estúdio 3D, M pausa ou retoma a trilha sonora, Esc sai, 1–8
						disparam reações e 0 para o efeito atual quando o som está ligado.
					</p>
				{/if}
			</div>
		</main>
	{/if}

	{#if edicao}
		<Confirmacao
			bind:aberta={confirmarPublicar}
			titulo="Publicar resultados de {edicao.ano}?"
			rotuloConfirmar="Publicar"
			carregando={publicando}
			erro={erroPublicar}
			aoConfirmar={publicar}
		>
			Os membros passam a ver os vencedores, e quem ganhou recebe o selo no cartão.
			{#if problemasPublicar.length > 0}
				<ul class="problemas">
					{#each problemasPublicar as problema (problema)}
						<li>{problema}</li>
					{/each}
				</ul>
			{/if}
		</Confirmacao>
	{/if}
	<EstudioVisual
		bind:aberto={estudioAberto}
		bind:secao={abaEstudio}
		podeGerenciar={true}
		contexto="cerimonia"
		controladorEdicao={edicao ? visualEdicao : null}
		somenteEdicao={true}
		aoTestarExplosao={fase === 'apresentando' ? () => dispararExplosao('vencedor') : undefined}
		{destinosRoteiro}
		aoIrParaDestino={saltarParaDestino}
	/>
</div>

<style>
	/* O rodapé das telas: a 16 px do pé do palco (topo perto de y 684), abaixo da grade de
	   categorias (até y 648), dos troféus (624) e dos cards (576); acima da cena. */
	.rodape-palco {
		position: absolute;
		left: 140px;
		right: 140px;
		bottom: 16px;
		z-index: 10;
		margin: 0;
		font-size: 15px;
		font-weight: 600;
		line-height: 1.3;
		letter-spacing: 0.04em;
		text-align: center;
		color: #f6e7c8;
		text-shadow:
			0 0 12px rgba(242, 193, 78, 0.55),
			0 2px 8px rgba(0, 0, 0, 0.9);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		pointer-events: none;
		transition:
			opacity 0.28s var(--ease-saida),
			visibility 0.28s;
	}

	/* Com a barra de controles à vista (pelo mouse ou pelo foco num botão dela), o rodapé sai de
	   baixo dos botões; volta quando ela se esconde. */
	.apresentacao:has(.controles:not(.escondidos):not(.oculta)) .rodape-palco,
	.apresentacao:has(.controles:not(.oculta):focus-within) .rodape-palco {
		opacity: 0;
		visibility: hidden;
	}

	/* Sempre escura, nos dois temas: é um palco. */
	.cerimonia {
		position: fixed;
		inset: 0;
		overflow-y: auto;
		background: var(--hall-fundo-1, #0a0304);
		color: var(--cor-texto);
		color-scheme: dark;
	}

	.apresentacao.sem-cursor {
		cursor: none;
	}

	/* ---- Preparo ---- */
	.preparo {
		box-sizing: border-box;
		min-height: 100%;
		display: flex;
		justify-content: center;
		padding: calc(var(--esp-6) + env(safe-area-inset-top, 0px))
			calc(var(--esp-4) + env(safe-area-inset-right, 0px))
			calc(var(--esp-6) + env(safe-area-inset-bottom, 0px))
			calc(var(--esp-4) + env(safe-area-inset-left, 0px));
		background: radial-gradient(
			ellipse 80% 60% at 50% 0%,
			var(--hall-fundo-2, #3a1219) 0%,
			var(--hall-fundo-1, #1d0b0e) 58%,
			#050203 100%
		);
	}

	.coluna {
		width: 100%;
		max-width: 34rem;
		display: flex;
		flex-direction: column;
		gap: var(--esp-5);
	}

	.voltar {
		align-self: flex-start;
	}

	.cabeca-preparo {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--esp-2);
	}

	.cabeca-preparo h1 {
		margin: 0;
		font-family: var(--fonte-titulo);
		font-weight: 700;
		font-size: var(--texto-3xl);
		line-height: 1.1;
		color: var(--hall-ouro, #f2c14e);
	}

	.nota {
		margin: 0;
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.faltas {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding: var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
	}

	.faltas h2 {
		margin: 0;
		font-family: var(--fonte-titulo);
		font-weight: 700;
		font-size: var(--texto-lg);
	}

	.faltas ul {
		margin: 0;
		padding-left: 1.2em;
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

	/* A seta clara do select escuro, também quando o aparelho está no tema claro. */
	.campo-select select {
		background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 16 16' fill='none' stroke='%23cbb5b8' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4 6l4 4 4-4'/%3E%3C/svg%3E");
	}

	.opcao-som {
		display: flex;
		align-items: flex-start;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		cursor: pointer;
	}

	.opcao-som input {
		width: 20px;
		height: 20px;
		margin: 2px 0 0;
		flex: none;
		accent-color: #f2c14e;
	}

	.opcao-som span {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.opcao-som small {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.bloco-visual-preparo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.24);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
	}

	.topo-visual-preparo {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
	}

	.topo-visual-preparo span {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.topo-visual-preparo small {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.btn-estudio-preparo {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		min-height: 40px;
		padding: 0 14px;
		border-radius: 999px;
		border: 1px solid var(--hall-ouro, #f2c14e);
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.16);
		color: var(--hall-brilho, #fff1b8);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 700;
		cursor: pointer;
	}

	.btn-estudio-preparo:hover {
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.28);
	}

	.faixa-presets-preparo {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.chip-preset-preparo {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		height: 32px;
		padding: 0 10px;
		border-radius: 999px;
		border: 1px solid var(--cor-linha);
		background: rgba(255, 255, 255, 0.03);
		color: var(--cor-texto);
		font: inherit;
		font-size: 12px;
		font-weight: 600;
		cursor: pointer;
	}

	.chip-preset-preparo.ativo {
		border-color: var(--hall-ouro, #f2c14e);
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.2);
		color: var(--hall-brilho, #fff1b8);
	}

	.amostras-mini {
		display: inline-flex;
		gap: 2px;
	}

	.amostras-mini span {
		width: 9px;
		height: 9px;
		border-radius: 50%;
		border: 1px solid rgba(255, 255, 255, 0.25);
	}

	.linha-trofeus-preparo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding-top: var(--esp-3);
		border-top: 1px solid rgba(255, 255, 255, 0.08);
	}

	.rotulo-trofeus-preparo {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.rotulo-trofeus-preparo strong {
		font-size: var(--texto-sm);
		color: var(--cor-texto);
	}

	.rotulo-trofeus-preparo small {
		font-size: var(--texto-xs, 12px);
		color: var(--cor-texto-2);
	}

	.faixa-modo-trofeus {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.bloco-som-preparo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.painel-trilha-preparo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
	}

	.topo-trilha-preparo {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	.titulo-trilha-preparo {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		color: #f2c14e;
	}

	.titulo-trilha-preparo strong {
		color: var(--cor-texto);
	}

	.btn-inserir-trilha {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 36px;
		padding: 0 12px;
		border-radius: 999px;
		border: 1px solid rgba(242, 193, 78, 0.55);
		background: rgba(242, 193, 78, 0.14);
		color: #fff1b8;
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
	}

	.btn-inserir-trilha:hover:not(:disabled) {
		background: rgba(242, 193, 78, 0.24);
		border-color: #f2c14e;
	}

	.btn-inserir-trilha:disabled {
		opacity: 0.5;
		cursor: wait;
	}

	.btn-inserir-trilha:focus-visible,
	.btn-previa-trilha:focus-visible {
		outline: 2px solid #f2c14e;
		outline-offset: 2px;
	}

	.linha-volume-trilha {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
	}

	.linha-volume-trilha label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
		white-space: nowrap;
	}

	.linha-volume-trilha input[type='range'],
	.controle-volume-mesa input[type='range'] {
		flex: 1;
		min-width: 90px;
		accent-color: #f2c14e;
		cursor: pointer;
	}

	.pct-volume {
		min-width: 38px;
		text-align: right;
		font-size: var(--texto-sm);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		color: #f2c14e;
	}

	.acoes-previa-trilha {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
	}

	.btn-previa-trilha {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		height: 36px;
		padding: 0 12px;
		border-radius: 999px;
		border: 1px solid var(--cor-linha);
		background: rgba(255, 255, 255, 0.04);
		color: var(--cor-texto);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
	}

	.btn-previa-trilha:hover {
		border-color: rgba(242, 193, 78, 0.6);
		background: rgba(242, 193, 78, 0.12);
	}

	.btn-previa-trilha.ativo {
		border-color: #f2c14e;
		background: rgba(242, 193, 78, 0.18);
		color: #fff1b8;
	}

	.badge-ducking {
		display: inline-flex;
		align-items: center;
		padding: 3px 10px;
		border-radius: 999px;
		background: rgba(242, 193, 78, 0.16);
		border: 1px solid rgba(242, 193, 78, 0.42);
		color: #fff1b8;
		font-size: 12px;
		font-weight: 600;
	}

	.erro-trilha {
		margin: 0;
		font-size: var(--texto-sm);
		color: var(--cor-erro, #ff8a8a);
	}

	.rodape-som-preparo {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
		padding: 0 var(--esp-1);
	}

	.link-audios-preparo {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: #f2c14e;
		text-decoration: none;
	}

	.link-audios-preparo:hover {
		text-decoration: underline;
	}

	.link-audios-preparo:focus-visible {
		outline: 2px solid #f2c14e;
		outline-offset: 2px;
		border-radius: 4px;
	}

	.mesa-reacoes {
		position: absolute;
		right: calc(24px + env(safe-area-inset-right, 0px));
		bottom: calc(84px + env(safe-area-inset-bottom, 0px));
		z-index: 11;
		display: flex;
		flex-direction: column;
		gap: 12px;
		max-width: min(
			820px,
			calc(100% - 48px - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px))
		);
		max-height: min(62dvh, 460px);
		overflow-y: auto;
		padding: 14px;
		border: 1px solid #5c3a0c;
		border-radius: 18px;
		background: rgba(14, 5, 7, 0.92);
		-webkit-backdrop-filter: blur(12px);
		backdrop-filter: blur(12px);
		box-shadow: 0 18px 36px rgba(0, 0, 0, 0.55);
	}

	.grupo-reacoes {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.topo-grupo-reacoes {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.rotulo-grupo-reacoes {
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: rgba(242, 193, 78, 0.82);
	}

	.rotulo-com-icone {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.grupo-trilha-mesa {
		padding-bottom: 10px;
		border-bottom: 1px solid rgba(242, 193, 78, 0.18);
	}

	.status-trilha-mesa {
		font-size: 11px;
		font-weight: 700;
		padding: 2px 9px;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.08);
		color: #cbb5b8;
	}

	.status-trilha-mesa.tocando {
		background: rgba(242, 193, 78, 0.18);
		color: #fff1b8;
	}

	.status-trilha-mesa.atenuada {
		background: rgba(239, 90, 102, 0.22);
		color: #ffd9d9;
	}

	.controles-trilha-mesa {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.botao-trilha-mesa.ativa {
		border-color: #f2c14e;
		background: rgba(242, 193, 78, 0.22);
		color: #fff1b8;
	}

	.select-trilha-mesa {
		flex: 1 1 170px;
		min-width: 140px;
		height: 44px;
		padding: 0 34px 0 14px;
		border: 1px solid rgba(242, 193, 78, 0.35);
		border-radius: 999px;
		background-color: rgba(58, 18, 25, 0.72);
		background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 16 16' fill='none' stroke='%23cbb5b8' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4 6l4 4 4-4'/%3E%3C/svg%3E");
		color: #f4eeee;
		font: inherit;
		font-size: 13px;
		font-weight: 600;
	}

	@media (hover: none), (max-width: 720px) {
		.select-trilha-mesa {
			font-size: 16px;
		}
	}

	.controle-volume-mesa {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		height: 44px;
		padding: 0 12px;
		border: 1px solid rgba(242, 193, 78, 0.25);
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.04);
		font-size: 12px;
		font-weight: 600;
		color: #cbb5b8;
	}

	.lista-reacoes {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.botao-reacao-custom {
		border-color: rgba(242, 193, 78, 0.52);
		background: rgba(92, 58, 12, 0.32);
	}

	.tipo-audio-chip {
		font-size: 11px;
		font-weight: 600;
		color: #f2c14e;
		opacity: 0.85;
	}

	.botao-parar-som {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		height: 32px;
		padding: 0 12px;
		border: 1px solid rgba(255, 138, 138, 0.55);
		border-radius: 999px;
		background: rgba(164, 38, 44, 0.35);
		color: #ffd9d9;
		font: inherit;
		font-size: 12px;
		font-weight: 700;
		cursor: pointer;
		touch-action: manipulation;
	}

	.botao-parar-som:hover {
		background: rgba(164, 38, 44, 0.55);
	}

	.botao-parar-som:focus-visible {
		outline: 3px solid #f2c14e;
		outline-offset: 2px;
	}

	.botoes .botao-parar-barra {
		border-color: rgba(255, 138, 138, 0.65);
		color: #ffd9d9;
		background: rgba(164, 38, 44, 0.28);
	}

	.botao-reacao {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		height: 44px;
		padding: 0 14px;
		border: 1px solid rgba(242, 193, 78, 0.35);
		border-radius: 999px;
		background: rgba(58, 18, 25, 0.72);
		color: #f4eeee;
		font: inherit;
		font-size: 14px;
		font-weight: 600;
		cursor: pointer;
		touch-action: manipulation;
		transition:
			transform var(--dur-toque) var(--ease-saida),
			background-color 140ms var(--ease-saida),
			border-color 140ms var(--ease-saida);
	}

	@media (hover: hover) {
		.botao-reacao:hover {
			background: rgba(242, 193, 78, 0.2);
			border-color: #f2c14e;
			color: #fff1b8;
		}
	}

	.botao-reacao:active {
		transform: scale(0.95);
	}

	.botao-reacao:focus-visible {
		outline: 3px solid #f2c14e;
		outline-offset: 2px;
	}

	.tecla-reacao {
		width: 22px;
		height: 22px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border-radius: 6px;
		background: rgba(242, 193, 78, 0.2);
		color: #f2c14e;
		font-size: 12px;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.problemas {
		margin: var(--esp-3) 0 0;
		padding-left: 1.2em;
	}

	/* ---- Linha de progresso discreta no rodapé do palco ---- */
	.linha-progresso {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		height: 3px;
		z-index: 11;
		background: rgba(242, 193, 78, 0.14);
		pointer-events: none;
		transition: opacity 0.25s var(--ease-saida);
	}

	.linha-progresso.oculta {
		opacity: 0;
	}

	.linha-progresso-fill {
		display: block;
		width: 100%;
		height: 100%;
		transform-origin: left center;
		background: linear-gradient(90deg, #c8902a, #f2c14e, #fff1b8);
		transition: transform 320ms var(--ease-saida);
	}

	/* ---- Botões na tela, dentro do palco (como no protótipo) ---- */
	.controles {
		position: absolute;
		left: calc(24px + env(safe-area-inset-left, 0px));
		right: calc(24px + env(safe-area-inset-right, 0px));
		bottom: calc(18px + env(safe-area-inset-bottom, 0px));
		z-index: 10;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		font-size: 16px;
		transition: opacity 0.28s var(--ease-saida);
	}

	.controles.escondidos {
		opacity: 0;
		pointer-events: none;
	}

	.controles:focus-within {
		opacity: 1;
		pointer-events: auto;
	}

	.controles.oculta,
	.controles.oculta:focus-within {
		opacity: 0;
		visibility: hidden;
		pointer-events: none;
	}

	.botao-mostrar-barra {
		position: absolute;
		right: calc(18px + env(safe-area-inset-right, 0px));
		bottom: calc(18px + env(safe-area-inset-bottom, 0px));
		z-index: 12;
		display: inline-flex;
		align-items: center;
		gap: 7px;
		height: 38px;
		padding: 0 14px;
		border: 1px solid rgba(242, 193, 78, 0.35);
		border-radius: 999px;
		background: rgba(10, 3, 4, 0.72);
		-webkit-backdrop-filter: blur(8px);
		backdrop-filter: blur(8px);
		color: #f4eeee;
		font: inherit;
		font-size: 13px;
		font-weight: 600;
		cursor: pointer;
		opacity: 0;
		pointer-events: none;
		transition:
			opacity 0.24s var(--ease-saida),
			border-color 150ms var(--ease-saida),
			background-color 150ms var(--ease-saida),
			transform var(--dur-toque) var(--ease-saida);
	}

	.botao-mostrar-barra.visivel,
	.botao-mostrar-barra:hover,
	.botao-mostrar-barra:focus-visible {
		opacity: 0.88;
		pointer-events: auto;
	}

	@media (hover: hover) {
		.botao-mostrar-barra:hover {
			opacity: 1;
			border-color: #f2c14e;
			background: rgba(242, 193, 78, 0.16);
			color: #fff1b8;
		}
	}

	.botao-mostrar-barra:active {
		transform: scale(0.96);
	}

	.botao-mostrar-barra:focus-visible {
		outline: 3px solid #f2c14e;
		outline-offset: 3px;
	}

	.progresso,
	.botoes {
		border: 1px solid #3b1e25;
		border-radius: 999px;
		background: rgba(10, 3, 4, 0.78);
		-webkit-backdrop-filter: blur(8px);
		backdrop-filter: blur(8px);
	}

	.progresso {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		height: 44px;
		padding: 0 18px;
		color: #cbb5b8;
		font: inherit;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	.botao-roteiro {
		cursor: pointer;
		touch-action: manipulation;
		transition:
			border-color 150ms var(--ease-saida),
			background-color 150ms var(--ease-saida),
			color 150ms var(--ease-saida),
			transform var(--dur-toque) var(--ease-saida);
	}

	@media (hover: hover) {
		.botao-roteiro:hover {
			border-color: #f2c14e;
			background: rgba(242, 193, 78, 0.14);
			color: #fff1b8;
		}
	}

	.botao-roteiro[aria-expanded='true'] {
		border-color: #f2c14e;
		background: rgba(242, 193, 78, 0.18);
		color: #fff1b8;
	}

	.botao-roteiro:active {
		transform: scale(0.97);
	}

	.botao-roteiro:focus-visible {
		outline: 3px solid #f2c14e;
		outline-offset: 3px;
	}

	.botoes {
		display: flex;
		gap: 8px;
		padding: 6px;
	}

	.botoes button {
		height: 44px;
		padding: 0 16px;
		border-radius: 999px;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
		touch-action: manipulation;
		transition:
			transform var(--dur-toque) var(--ease-saida),
			background-color 150ms var(--ease-saida),
			border-color 150ms var(--ease-saida),
			filter 150ms var(--ease-saida);
	}

	.botoes .botao-icone {
		width: 44px;
		padding: 0;
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.botoes .botao-ocultar {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		padding: 0 14px;
	}

	.botoes .botao-icone[aria-pressed='true'] {
		border-color: #f2c14e;
		color: #fff1b8;
		background: rgba(242, 193, 78, 0.16);
	}

	.botoes .botao-icone.trilha-atenuada {
		opacity: 0.72;
	}

	@media (hover: hover) {
		.botoes .secundario:not(:disabled):hover {
			border-color: #f2c14e;
			background: rgba(242, 193, 78, 0.12);
		}

		.botoes .principal:not(:disabled):hover {
			filter: brightness(1.08);
		}
	}

	.botoes button:not(:disabled):active {
		transform: scale(0.96);
	}

	.botoes button:disabled {
		cursor: default;
		opacity: 0.45;
	}

	.botoes button:focus-visible {
		outline: 3px solid #f2c14e;
		outline-offset: 3px;
	}

	.secundario {
		border: 1.5px solid #5c3a0c;
		background: transparent;
		color: #f4eeee;
	}

	.principal {
		padding: 0 24px;
		border: 0;
		background: #f2c14e;
		color: #2a1405;
		font-weight: 700;
	}

	.publicada {
		position: absolute;
		right: 0;
		bottom: 66px;
		display: flex;
		align-items: center;
		gap: 6px;
		margin: 0;
		color: #f2c14e;
		font-weight: 700;
		font-size: 18px;
	}
</style>
