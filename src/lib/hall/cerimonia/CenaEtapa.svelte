<script lang="ts">
	/**
	 * O que aparece no palco em cada etapa da cerimônia, portado de `Cerimonia.dc.html`. Cada etapa
	 * monta a sua cena (a página troca a cena por etapa); as animações de uma etapa começam de onde a
	 * anterior parou, então a troca não aparece. Com `calmo`, cada cena já nasce no estado final.
	 *
	 * Fica dentro do Palco, entre o piso e a cortina; a abertura e o encerramento ficam por cima
	 * da cortina fechada (z-index 9).
	 */
	import { browser } from '$app/environment';
	import { cubicOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';
	import { AGUIA_AWARD_PADRAO, buscarAguiaAward } from '$shared/hall/aguias-awards';
	import { ROTULO_METAL, modeloExclusivoDaForma } from '$shared/hall/colecao';
	import { expandirVencedoresIndividuais, juntarNomes, nomeDoRegistro } from '$shared/hall/regras';
	import type { EdicaoApi, MembroApi, TrofeuApi } from '$shared/hall/tipos';
	import {
		ASSETS_TEMA_STAR_WARS,
		CONFIG_VISUAL_PADRAO,
		ROTULO_CURVA_ANIMACAO,
		misturarHex,
		type ConfigVisualHall
	} from '$shared/hall/visual';
	import { animarDecodificacao } from '../efeitos';
	import QuadroArte from '../QuadroArte.svelte';
	import Retrato from '../Retrato.svelte';
	import Trofeu from '../Trofeu.svelte';
	import Trofeu3D from '../Trofeu3D.svelte';
	import AguiaCategoria from './AguiaCategoria.svelte';
	import {
		arranjoDosIndicados,
		arranjoDosVencedores,
		colunasDaGrade,
		type LugarDoIndicado
	} from './palco';
	import type { Etapa } from './sequencia';
	import CreditosCerimonia from './CreditosCerimonia.svelte';
	import { creditosDaEdicao } from './encerramento';
	import { despedidaDaNoite, nomeDaCategoria } from './textos';
	import TextoOuro from './TextoOuro.svelte';

	type GsapLib = typeof import('gsap').default;
	let gsapCache: GsapLib | null = null;
	async function carregarGsap(): Promise<GsapLib | null> {
		if (!browser) return null;
		if (gsapCache) return gsapCache;
		const mod = await import('gsap');
		gsapCache = mod.default;
		return gsapCache;
	}
	if (browser) void carregarGsap();

	let {
		etapa,
		edicao,
		trofeus,
		imagens,
		calmo,
		config = CONFIG_VISUAL_PADRAO,
		aoConcluirIntro = undefined
	}: {
		etapa: Etapa;
		edicao: EdicaoApi;
		/** Os troféus do ano da premiação. */
		trofeus: TrofeuApi[];
		/** A URL de cada foto e arte (como a API manda) para a cópia já baixada. */
		imagens: Map<string, string>;
		calmo: boolean;
		/** Configuração visual 100% customizável do Estúdio 3D. */
		config?: ConfigVisualHall;
		/** Chamado quando a introdução em crawl termina naturalmente para iniciar a próxima etapa. */
		aoConcluirIntro?: () => void;
	} = $props();

	let raizCena = $state<HTMLDivElement | null>(null);
	const ritmo = $derived(Math.max(0.5, Math.min(2, config.tempos.velocidadeGeral)));
	const intervaloIndicadoSeg = $derived(config.tempos.intervaloIndicadoMs / 1000 / ritmo);
	const duracaoSuspenseMs = $derived(Math.round((config.tempos.suspenseMs / ritmo) * 0.89));
	const corOuroMedio = $derived(misturarHex(config.cores.destaque, '#000000', 0.22));
	const corOuroEscuro = $derived(misturarHex(config.cores.destaque, '#000000', 0.54));
	const usarGsap3D = $derived(!calmo && config.efeitos3d.modo !== 'classico');
	const ehStarWars = $derived(config.efeitos3d.cenarioTema === 'star-wars');
	const starWarsAssets = $derived(ehStarWars && config.efeitos3d.usarAssetsTematicos);
	const formatoFoto = $derived(config.efeitos3d.formatoFotoCard);
	const intro = $derived(config.introducao);
	const paragrafosIntro = $derived(
		intro.historia
			.split(/\n+/)
			.map((p) => p.trim())
			.filter(Boolean)
	);
	const duracaoCrawlSeg = $derived(
		Math.max(8, Math.round((intro.duracaoCrawlSeg / ritmo) * 10) / 10)
	);
	const gradeCategoriasCols = $derived(colunasDaGrade(edicao.categorias.length));
	const gradeCategoriasCompacta = $derived(edicao.categorias.length > 8);
	const gradeCategoriasDensa = $derived(edicao.categorias.length > 15);
	/** Ritmo pausado 1 por 1 para o anúncio geral das categorias da noite (em segundos, antes do fator de velocidade). */
	const passoCategoriaSeg = $derived.by(() => {
		const n = edicao.categorias.length;
		if (n <= 6) return 0.72;
		if (n <= 12) return 0.58;
		if (n <= 18) return 0.46;
		return 0.36;
	});
	const atrasoInicioCategoriasSeg = 1.3;
	const despedida = $derived(despedidaDaNoite(config.encerramento));
	const mensagemEncerramento = $derived(config.encerramento.mensagem.trim());

	$effect(() => {
		const el = raizCena;
		const tipo = etapa.tipo;
		if (!el || !usarGsap3D) return;
		const curva = (ROTULO_CURVA_ANIMACAO[config.tempos.curva] ?? ROTULO_CURVA_ANIMACAO.cinematica)
			.gsap;
		const prof = config.efeitos3d.profundidade;
		const ritmoAtual = ritmo;
		const intervaloAtual = intervaloIndicadoSeg;
		let cancelado = false;
		let ctx: { revert: () => void } | null = null;

		const rodar = (gsap: GsapLib) => {
			if (cancelado) return;
			ctx = gsap.context(() => {
				if (tipo === 'indicados') {
					const cardsEl = el.querySelectorAll<HTMLElement>('.card.entra');
					if (cardsEl.length > 0) {
						const meio = (cardsEl.length - 1) / 2;
						gsap.fromTo(
							cardsEl,
							{
								autoAlpha: 0,
								y: -76,
								z: -160 * prof,
								rotationX: -24 * prof,
								rotationY: (i: number) => (i - meio) * 14 * prof,
								scale: 0.78
							},
							{
								autoAlpha: 1,
								y: 0,
								z: 0,
								rotationX: 0,
								rotationY: 0,
								scale: 1,
								duration: 0.82 / ritmoAtual,
								delay: 0.28 / ritmoAtual,
								stagger: intervaloAtual,
								ease: curva,
								clearProps: 'transform,opacity,visibility'
							}
						);
					}
				} else if (tipo === 'trofeus') {
					const itens = el.querySelectorAll<HTMLElement>('.item-trofeu');
					if (itens.length > 0) {
						gsap.fromTo(
							itens,
							{
								autoAlpha: 0,
								y: 44,
								z: -120 * prof,
								rotationX: 16 * prof,
								scale: 0.86
							},
							{
								autoAlpha: 1,
								y: 0,
								z: 0,
								rotationX: 0,
								scale: 1,
								duration: 0.78 / ritmoAtual,
								delay: 0.95 / ritmoAtual,
								stagger: 0.22 / ritmoAtual,
								ease: curva,
								clearProps: 'transform,opacity,visibility'
							}
						);
					}
				} else if (tipo === 'trofeu') {
					const cabeca = el.querySelector<HTMLElement>('.cabeca-trofeu-ind');
					const palco3d = el.querySelector<HTMLElement>('.palco-trofeu-3d-cena');
					const quadroFoto = el.querySelector<HTMLElement>('.quadro-foto-trofeu');
					const descricao = el.querySelector<HTMLElement>('.descricao-trofeu-ind');
					if (cabeca) {
						gsap.fromTo(
							cabeca,
							{ autoAlpha: 0, y: -22, scale: 0.96 },
							{
								autoAlpha: 1,
								y: 0,
								scale: 1,
								duration: 0.72 / ritmoAtual,
								delay: 0.14 / ritmoAtual,
								ease: 'power3.out',
								clearProps: 'transform,opacity,visibility'
							}
						);
					}
					if (palco3d) {
						gsap.fromTo(
							palco3d,
							{ autoAlpha: 0, x: -34 * prof, scale: 0.86 },
							{
								autoAlpha: 1,
								x: 0,
								scale: 1,
								duration: 0.86 / ritmoAtual,
								delay: 0.24 / ritmoAtual,
								ease: curva,
								clearProps: 'transform,opacity,visibility'
							}
						);
					}
					if (quadroFoto) {
						gsap.fromTo(
							quadroFoto,
							{
								autoAlpha: 0,
								x: 42 * prof,
								z: -90 * prof,
								rotationY: -12 * prof,
								scale: 0.9
							},
							{
								autoAlpha: 1,
								x: 0,
								z: 0,
								rotationY: 0,
								scale: 1,
								duration: 0.9 / ritmoAtual,
								delay: 0.36 / ritmoAtual,
								ease: curva,
								clearProps: 'transform,opacity,visibility'
							}
						);
					}
					if (descricao) {
						gsap.fromTo(
							descricao,
							{ autoAlpha: 0, y: 26, scale: 0.97 },
							{
								autoAlpha: 1,
								y: 0,
								scale: 1,
								duration: 0.78 / ritmoAtual,
								delay: 0.48 / ritmoAtual,
								ease: 'power3.out',
								clearProps: 'transform,opacity,visibility'
							}
						);
					}
				} else if (tipo === 'categorias') {
					const itensCat = el.querySelectorAll<HTMLElement>('.item-cat-anuncio');
					if (itensCat.length > 0) {
						const passoAtual = passoCategoriaSeg / ritmoAtual;
						gsap.fromTo(
							itensCat,
							{
								autoAlpha: 0,
								y: 26,
								z: -48 * prof,
								rotationX: 10 * prof,
								scale: 0.93,
								filter: 'blur(5px)'
							},
							{
								autoAlpha: 1,
								y: 0,
								z: 0,
								rotationX: 0,
								scale: 1,
								filter: 'blur(0px)',
								duration: 0.92 / ritmoAtual,
								delay: atrasoInicioCategoriasSeg / ritmoAtual,
								stagger: passoAtual,
								ease: 'power3.out',
								clearProps: 'transform,filter'
							}
						);
					}
				} else if (tipo === 'vencedor') {
					// Aplica a inclinação 3D no `.miolo` interno para não competir com o `transform`
					// da animação CSS `da-origem` (voo do lugar de indicado para o centro do palco).
					const miolosVencedor = el.querySelectorAll<HTMLElement>('.card.vence .miolo');
					if (miolosVencedor.length > 0) {
						const meio = (miolosVencedor.length - 1) / 2;
						gsap.fromTo(
							miolosVencedor,
							{
								transformPerspective: 900,
								rotationY: (i: number) =>
									miolosVencedor.length === 1 ? -18 * prof : (i - meio) * 14 * prof,
								rotationX: 10 * prof
							},
							{
								rotationY: 0,
								rotationX: 0,
								duration: 0.95 / ritmoAtual,
								delay: 0.3 / ritmoAtual,
								stagger: miolosVencedor.length > 1 ? 0.1 / ritmoAtual : 0,
								ease: curva,
								clearProps: 'transform'
							}
						);
					}
				}
			}, el);
		};

		if (gsapCache) {
			rodar(gsapCache);
		} else {
			void carregarGsap().then((g) => {
				if (g) rodar(g);
			});
		}

		return () => {
			cancelado = true;
			ctx?.revert();
		};
	});

	const uid = $props.id();
	const ouro = `url(#ouro-${uid})`;

	const PALAVRAS_SUSPENSE = ['E', 'o', 'vencedor', 'é…'] as const;

	let anoExibido = $state('');

	$effect(() => {
		const textoAno = String(edicao.ano);
		if (etapa.tipo !== 'abertura' || calmo) {
			anoExibido = textoAno;
			return;
		}
		anoExibido = textoAno;
		return animarDecodificacao(textoAno, 560, 1020, (t) => {
			anoExibido = t;
		});
	});

	const indice = $derived('indice' in etapa ? etapa.indice : -1);
	const trofeuAtual = $derived(etapa.tipo === 'trofeu' ? trofeus[etapa.indiceTrofeu] : undefined);
	const modeloExclusivoTrofeu = $derived(modeloExclusivoDaForma(trofeuAtual?.forma));
	type MidiaTrofeu = {
		chave: string;
		tipo: 'foto' | 'arte';
		src: string;
		rotulo: string;
		alt: string;
	};
	const midiasTrofeu = $derived.by((): MidiaTrofeu[] => {
		const t = trofeuAtual;
		if (!t) return [];
		const itens: MidiaTrofeu[] = [];
		// Só o que chegou no preparo: o endereço original pede o login, que o `<img>` não envia.
		const fotos = t.fotos.filter((f) => imagens.has(f.url));
		fotos.forEach((f, idx) => {
			itens.push({
				chave: `foto-${f.arquivoId}`,
				tipo: 'foto',
				src: imagens.get(f.url)!,
				rotulo: fotos.length > 1 ? `Foto ${idx + 1} de ${fotos.length}` : 'Foto da conquista',
				alt:
					fotos.length > 1
						? `Foto ${idx + 1} da conquista ${t.nome}`
						: `Foto da conquista ${t.nome}`
			});
		});
		if (t.arte) {
			const srcArte = imagens.get(t.arte.url);
			if (srcArte) {
				itens.push({
					chave: `arte-${t.arte.arquivoId}`,
					tipo: 'arte',
					src: srcArte,
					rotulo: 'Arte do evento',
					alt: `Arte do evento de ${t.nome}`
				});
			}
		}
		return itens;
	});
	let indiceMidiaTrofeu = $state(0);
	$effect(() => {
		void trofeuAtual?.id;
		indiceMidiaTrofeu = 0;
	});
	const midiaTrofeuAtiva = $derived(
		midiasTrofeu[Math.min(indiceMidiaTrofeu, Math.max(0, midiasTrofeu.length - 1))] ?? null
	);
	const descricaoTrofeuAtual = $derived.by(() => {
		const t = trofeuAtual;
		if (!t) return '';
		const texto = t.texto?.trim() ?? '';
		if (texto) return texto;
		if (t.evento?.titulo.trim()) {
			return `Conquista da equipe em ${t.evento.titulo.trim()} (${t.ano}).`;
		}
		const exclusivo = modeloExclusivoDaForma(t.forma);
		if (exclusivo) {
			return `Troféu exclusivo ${exclusivo.rotulo} conquistado pela equipe em ${t.ano}.`;
		}
		return `Troféu de ${ROTULO_METAL[t.metal].toLowerCase()} conquistado pela equipe em ${t.ano}.`;
	});
	function navegarMidiaTrofeu(delta: -1 | 1, e: MouseEvent) {
		e.stopPropagation();
		if (midiasTrofeu.length <= 1) return;
		indiceMidiaTrofeu = (indiceMidiaTrofeu + delta + midiasTrofeu.length) % midiasTrofeu.length;
	}
	const categoria = $derived(indice >= 0 ? edicao.categorias[indice] : undefined);
	const nomeCategoria = $derived(categoria ? nomeDaCategoria(categoria, indice) : '');
	/** Título temático (como de filme ou episódio): vazio, a categoria aparece como antes. */
	const temaCategoria = $derived(categoria?.tituloTematico.trim() ?? '');
	const aguiaCategoria = $derived(categoria?.aguia ?? AGUIA_AWARD_PADRAO);
	const arteAguiaCategoria = $derived(buscarAguiaAward(aguiaCategoria));
	const registros = $derived(categoria?.registros ?? []);
	const lugares = $derived(arranjoDosIndicados(registros.length));
	/**
	 * Um registro só (o título direto), nenhum (no ensaio) ou a categoria revelada direto: o
	 * palco não mostra indicados, e o(s) vencedor(es) surgem no centro.
	 */
	const semIndicados = $derived(registros.length < 2 || !!categoria?.revelarDireto);
	const indicesVencedores = $derived(registros.flatMap((r, i) => (r.venceu ? [i] : [])));
	const registrosVencedores = $derived(registros.filter((r) => r.venceu));
	const vencedoresIndividuais = $derived(expandirVencedoresIndividuais(registros));
	const temVencedor = $derived(vencedoresIndividuais.length > 0);
	const multiVencedores = $derived(vencedoresIndividuais.length > 1);
	const ehEmpate = $derived(registrosVencedores.length > 1);
	const lugaresVencedores = $derived(arranjoDosVencedores(vencedoresIndividuais.length));
	const multiLinhasVencedores = $derived(lugaresVencedores.some((l) => l.linha === 1));
	const tituloVencedores = $derived(juntarNomes(registrosVencedores.map(nomeDoRegistro)));
	const aguiaVencedorPos = $derived.by(() => {
		if (!multiVencedores || lugaresVencedores.length === 0) {
			return { left: 716, top: 196 };
		}
		const bordaDireita = Math.max(...lugaresVencedores.map((l) => l.x + l.largura / 2));
		const topo = Math.min(...lugaresVencedores.map((l) => l.y - l.altura / 2));
		return {
			left: Math.min(1042, Math.round(bordaDireita - 36)),
			top: Math.max(176, Math.round(topo - 44))
		};
	});

	const seg = (n: number) => `${n.toFixed(2)}s`;

	function membrosParaRetrato(membros: MembroApi[]) {
		return membros.map((m) => ({
			nome: m.nome,
			foto: m.fotoUrl ? (imagens.get(m.fotoUrl) ?? null) : null
		}));
	}

	function fotosDosMembros(membros: MembroApi[]): string[] {
		return membros
			.map((m) => (m.fotoUrl ? (imagens.get(m.fotoUrl) ?? null) : null))
			.filter((u): u is string => Boolean(u));
	}

	/** Nomes longos ficam menores, para caber no palco em até duas linhas. */
	function tamanhoDoTexto(texto: string, grande: number): number {
		if (texto.length <= 22) return grande;
		if (texto.length <= 34) return Math.round(grande * 0.75);
		return Math.round(grande * 0.58);
	}

	// ---- Os cards de cada etapa -----------------------------------------------------------
	type Card = {
		chave: string;
		membros: MembroApi[];
		rotulo: string;
		seloGrupo?: string | null;
		lugar: LugarDoIndicado;
		classe: string;
		estilo: string;
		flash: number | null;
	};

	const cards = $derived.by((): Card[] => {
		if (etapa.tipo === 'indicados') {
			return registros.map((registro, i) => ({
				chave: `ind-${i}`,
				membros: registro.membros,
				rotulo: nomeDoRegistro(registro),
				lugar: lugares[i]!,
				classe: 'entra',
				estilo: `animation-delay: ${seg(0.35 / ritmo + i * intervaloIndicadoSeg)}`,
				flash: 0.6 / ritmo + i * intervaloIndicadoSeg
			}));
		}
		if (etapa.tipo === 'suspense') {
			if (semIndicados) return [];
			return registros.map((registro, i) => ({
				chave: `susp-${i}`,
				membros: registro.membros,
				rotulo: nomeDoRegistro(registro),
				lugar: lugares[i]!,
				classe: 'pulsa',
				estilo: `animation-delay: ${seg(i * 0.15)}`,
				flash: null
			}));
		}
		if (etapa.tipo === 'vencedor') {
			const saidas: Card[] = semIndicados
				? []
				: registros.flatMap((registro, i) =>
						registro.venceu
							? []
							: [
									{
										chave: `sai-${i}`,
										membros: registro.membros,
										rotulo: nomeDoRegistro(registro),
										lugar: lugares[i]!,
										classe: temVencedor ? 'sai' : 'apaga',
										estilo: '',
										flash: null
									}
								]
					);

			const ganhadores: Card[] = vencedoresIndividuais.map((item, idx) => {
				const destino = lugaresVencedores[idx]!;
				const seloGrupo = ehEmpate && item.nomeGrupo ? item.nomeGrupo : null;
				const base = multiVencedores ? 'vence multi-vencedor' : 'vence';
				if (semIndicados) {
					return {
						chave: `venc-${item.indiceRegistro}-${item.indiceMembro}`,
						membros: [item.membro],
						rotulo: item.membro.nome,
						seloGrupo,
						lugar: destino,
						classe: `${base} unico`,
						estilo: multiVencedores ? `animation-delay: ${seg(0.28 + idx * 0.14)}` : '',
						flash: null
					};
				}
				const origem = lugares[item.indiceRegistro]!;
				const de = `translate(${origem.x - destino.x}px, ${origem.y - destino.y}px) scale(${origem.largura / destino.largura})`;
				return {
					chave: `venc-${item.indiceRegistro}-${item.indiceMembro}`,
					membros: [item.membro],
					rotulo: item.membro.nome,
					seloGrupo,
					lugar: destino,
					classe: base,
					estilo: multiVencedores
						? `--de: ${de}; animation-delay: ${seg(0.28 + idx * 0.1)}`
						: `--de: ${de}`,
					flash: null
				};
			});

			return [...saidas, ...ganhadores];
		}
		return [];
	});

	// ---- O foco de luz do suspense ------------------------------------------------------------
	// Uma camada escura com um furo de luz, movida por transform. Com o furo em (888, 480) e
	// 1776×900, ela cobre o palco inteiro em qualquer ponto por onde o foco passa
	// (x de 392 a 888, y de 300 a 480).
	const FOCO = { cx: 888, cy: 480 };

	const rotaDoFoco = $derived.by((): { x: number; y: number }[] => {
		if (semIndicados) {
			// Palco vazio: o foco varre e para no meio, sem mostrar quem venceu.
			return [
				{ x: 392, y: 361 },
				{ x: 888, y: 361 },
				{ x: 640, y: 361 }
			];
		}
		const n = lugares.length;
		const ordem = [0, n - 1, Math.floor((n - 1) / 2), 0, n - 1].filter(
			(v, i, lista) => i === 0 || v !== lista[i - 1]
		);
		const pontos = ordem.map((i) => ({ x: lugares[i]!.x, y: lugares[i]!.y }));
		const fim =
			indicesVencedores.length === 1
				? { x: lugares[indicesVencedores[0]!]!.x, y: lugares[indicesVencedores[0]!]!.y }
				: { x: 640, y: (lugares[0]!.y + lugares[n - 1]!.y) / 2 };
		return [...pontos, fim];
	});

	const focoPequeno = $derived(!semIndicados && lugares[0]!.largura < 200);
	const fimDoFoco = $derived(rotaDoFoco[rotaDoFoco.length - 1]!);

	function procurar(
		no: HTMLElement,
		params: { rota: { x: number; y: number }[]; duracaoMs: number }
	) {
		const criar = (p: { rota: { x: number; y: number }[]; duracaoMs: number }) =>
			no.animate(
				p.rota.map((pt) => ({
					transform: `translate(${pt.x - FOCO.cx}px, ${pt.y - FOCO.cy}px)`,
					easing: 'ease-in-out'
				})),
				{ duration: Math.max(600, p.duracaoMs), fill: 'both' }
			);
		let animacao = criar(params);
		return {
			update(novo: { rota: { x: number; y: number }[]; duracaoMs: number }) {
				animacao.cancel();
				animacao = criar(novo);
			},
			destroy() {
				animacao.cancel();
			}
		};
	}

	// ---- Troféus do ano ------------------------------------------------------------------------
	const vaga = $derived(
		trofeus.length === 0
			? 220
			: Math.max(88, Math.min(220, (1120 - 24 * (trofeus.length - 1)) / trofeus.length))
	);
	const larguraTrofeu = $derived(Math.round(Math.min(120, vaga * 0.62)));
	const escalaArte = $derived(Math.min(1.15, vaga / 140));

	// ---- Penas da águia ---------------------------------------------------------------------------
	/** O rastro do mergulho da abertura: poucas penas soltas pelo caminho, uma vez só. */
	const PENAS_ABERTURA = [
		{ x: 1010, y: 110, giro: 160, atraso: 0.55, clara: false },
		{ x: 800, y: 240, giro: -140, atraso: 0.75, clara: true },
		{ x: 560, y: 370, giro: 200, atraso: 0.95, clara: false },
		{ x: 320, y: 490, giro: -180, atraso: 1.15, clara: true }
	];

	/** Penas que caem com o confete do vencedor, girando devagar. */
	const PENAS_VENCEDOR = Array.from({ length: 9 }, (_, i) => ({
		x: 90 + ((i * 137) % 1100),
		largura: 18 + (i % 3) * 4,
		clara: i % 2 === 1,
		giro: (i % 2 === 0 ? 1 : -1) * (140 + (i % 3) * 60),
		duracao: 5.4 + (i % 4) * 0.7,
		atraso: 1.3 + (i % 5) * 0.55
	}));

	// ---- Confete (duas camadas com profundidade) + estrelas do vencedor ---------------------------
	const CONFETES = $derived(
		Array.from({ length: 34 }, (_, i) => ({
			x: (i * 39 + 13) % 1280,
			largura: i % 3 === 0 ? 11 : 7,
			altura: i % 2 === 0 ? 15 : 10,
			cor: [config.cores.destaque, config.cores.brilho, config.cores.acento, corOuroMedio][i % 4]!,
			lado: i % 2 === 0 ? 'a' : 'b',
			duracao: (2.9 + (i % 5) * 0.52) / ritmo,
			atraso: 0.45 + (i % 7) * 0.3
		}))
	);

	const ESTRELAS_VENCEDOR = [
		{ x: 470, y: 245, tam: 22, atraso: 0.8 },
		{ x: 785, y: 270, tam: 18, atraso: 1.25 },
		{ x: 455, y: 425, tam: 16, atraso: 1.6 },
		{ x: 808, y: 440, tam: 20, atraso: 1.05 },
		{ x: 635, y: 192, tam: 18, atraso: 1.45 }
	];
</script>

{#snippet louros(classe: string)}
	<svg class="louros {classe}" viewBox="0 0 120 100" width="120" height="100" aria-hidden="true">
		<path
			d="M60 94C32 90 14 70 16 38M60 94C88 90 106 70 104 38"
			fill="none"
			stroke="#c8902a"
			stroke-width="3"
			stroke-linecap="round"
		/>
		<g fill={ouro}>
			<ellipse cx="44" cy="88" rx="9" ry="4" transform="rotate(-20 44 88)" />
			<ellipse cx="30" cy="79" rx="9" ry="4" transform="rotate(-42 30 79)" />
			<ellipse cx="21" cy="66" rx="9" ry="4" transform="rotate(-62 21 66)" />
			<ellipse cx="16" cy="52" rx="9" ry="4" transform="rotate(-80 16 52)" />
			<ellipse cx="76" cy="88" rx="9" ry="4" transform="rotate(20 76 88)" />
			<ellipse cx="90" cy="79" rx="9" ry="4" transform="rotate(42 90 79)" />
			<ellipse cx="99" cy="66" rx="9" ry="4" transform="rotate(62 99 66)" />
			<ellipse cx="104" cy="52" rx="9" ry="4" transform="rotate(80 104 52)" />
		</g>
		<path
			d="M60 22l6.5 13.2 14.5 2.1-10.5 10.2 2.5 14.5L60 55.2l-13 6.8 2.5-14.5L39 37.3l14.5-2.1z"
			fill={ouro}
			stroke="#7a4f10"
			stroke-width="1.5"
			stroke-linejoin="round"
		/>
	</svg>
{/snippet}

{#snippet card(c: Card)}
	{@const fotos = fotosDosMembros(c.membros)}
	{@const usarFotoInteira = formatoFoto !== 'circulo' && fotos.length > 0}
	<div
		class="card {c.classe}"
		class:pequeno={c.lugar.largura < 180}
		class:com-foto-inteira={usarFotoInteira}
		class:foto-preencher={usarFotoInteira && formatoFoto === 'preencher'}
		style="left: {c.lugar.x - c.lugar.largura / 2}px; top: {c.lugar.y -
			c.lugar.altura / 2}px; width: {c.lugar.largura}px; height: {c.lugar.altura}px; {c.estilo}"
	>
		<div class="miolo">
			{#if usarFotoInteira}
				<div class="quadro-foto" aria-hidden="true">
					{#if fotos.length === 1}
						{#if formatoFoto === 'inteira'}
							<img class="foto-fundo-blur" src={fotos[0]} alt="" draggable="false" />
						{/if}
						<img class="foto-inteira-img" src={fotos[0]} alt="" draggable="false" />
					{:else}
						<div class="mosaico-fotos" class:dois={fotos.length === 2}>
							{#each fotos as src, idx (idx)}
								<span class="celula-foto">
									{#if formatoFoto === 'inteira'}
										<img class="foto-fundo-blur" {src} alt="" draggable="false" />
									{/if}
									<img class="foto-inteira-img" {src} alt="" draggable="false" />
								</span>
							{/each}
						</div>
					{/if}
				</div>
				<span class="nome-card nome-card-barra">
					{#if c.seloGrupo}
						<span class="selo-grupo-card">{c.seloGrupo}</span>
					{/if}
					<span class="nome-texto">{c.rotulo}</span>
				</span>
			{:else}
				<!-- O lugar do rosto tem a altura de um rosto sozinho: o grupo, menor, fica no meio dele. -->
				<span class="lugar-retrato">
					<Retrato
						membros={membrosParaRetrato(c.membros)}
						tamanho={c.lugar.largura < 180 ? 66 : 112}
					/>
				</span>
				<!-- O corte em duas linhas fica no texto, sem o respiro da plaquinha: senão o começo da
				     terceira linha aparece no respiro de baixo. -->
				<span class="nome-card">
					{#if c.seloGrupo}
						<span class="selo-grupo-card">{c.seloGrupo}</span>
					{/if}
					<span class="nome-texto">{c.rotulo}</span>
				</span>
			{/if}
			{#if c.flash !== null}
				<span class="flash-card" style="animation-delay: {seg(c.flash)}" aria-hidden="true"></span>
			{/if}
		</div>
	</div>
{/snippet}

<div
	bind:this={raizCena}
	class="cena"
	class:calmo
	class:com-gsap={usarGsap3D}
	class:star-wars={ehStarWars}
>
	<svg class="definicoes" width="0" height="0" aria-hidden="true">
		<defs>
			<linearGradient id="ouro-{uid}" x1="0" y1="0" x2="1" y2="1">
				<stop offset="0" stop-color={config.cores.brilho} />
				<stop offset=".35" stop-color={config.cores.destaque} />
				<stop offset=".72" stop-color={corOuroMedio} />
				<stop offset="1" stop-color={corOuroEscuro} />
			</linearGradient>
		</defs>
	</svg>

	{#if etapa.tipo === 'abertura'}
		{#if !calmo}
			<!-- A águia mergulha de trás do bandô até embaixo à esquerda, antes do título surgir. -->
			<img class="voo-abertura" src="/arte/aguia-mergulho.webp" alt="" width="560" height="586" />
			{#if config.particulas.chuvaPenas}
				{#each PENAS_ABERTURA as p, i (i)}
					<img
						class="pena-solta"
						src={p.clara ? '/arte/pena-clara.webp' : '/arte/pena.webp'}
						alt=""
						width="84"
						height={p.clara ? 368 : 371}
						style="left: {p.x}px; top: {p.y}px; --giro: {p.giro}deg; animation-delay: {seg(
							p.atraso
						)}"
					/>
				{/each}
			{/if}
		{/if}
		<div class="abertura">
			{#if starWarsAssets}
				<img
					class="brasao-galatico-abertura brota-abertura"
					src={ASSETS_TEMA_STAR_WARS.brasao}
					alt=""
					width="112"
					height="112"
					aria-hidden="true"
				/>
				<p class="eyebrow-galaxia">Há muito tempo, numa galáxia distante…</p>
			{:else}
				{@render louros('brota-abertura')}
			{/if}
			<p class="titulo-abertura">
				<TextoOuro texto="Eagles Awards" atraso={1.6} brilhar={!calmo} sombra />
			</p>
			<p class="ano-abertura" aria-label={String(edicao.ano)}>
				<TextoOuro texto={anoExibido || String(edicao.ano)} atraso={1.9} brilhar={!calmo} />
			</p>
		</div>
	{:else if etapa.tipo === 'introducao'}
		{#if intro.estilo === 'crawl-star-wars'}
			<div
				class="intro-palco intro-crawl"
				style:--dur-crawl="{duracaoCrawlSeg}s"
				in:fade|global={{ duration: calmo ? 0 : 620, easing: cubicOut }}
				out:fade|global={{ duration: calmo ? 0 : 560, easing: cubicOut }}
			>
				{#if !calmo}
					<p class="crawl-frase-inicial">{intro.fraseAbertura}</p>
					<div class="crawl-logo-zoom" aria-hidden="true">
						{#if starWarsAssets}
							<img
								class="crawl-logo-brasao"
								src={ASSETS_TEMA_STAR_WARS.brasao}
								alt=""
								width="124"
								height="124"
							/>
						{/if}
						<span class="crawl-logo-titulo">Eagles Awards</span>
						<span class="crawl-logo-ano">{edicao.ano}</span>
					</div>
				{/if}
				<div class="crawl-janela">
					<div
						class="crawl-trilho"
						onanimationend={(e) => {
							if (
								!calmo &&
								e.target === e.currentTarget &&
								e.animationName.includes('subir-crawl')
							) {
								aoConcluirIntro?.();
							}
						}}
					>
						{#if intro.subtitulo}
							<p class="crawl-episodio">{intro.subtitulo}</p>
						{/if}
						{#if intro.tituloHistoria}
							<h2 class="crawl-titulo">{intro.tituloHistoria}</h2>
						{/if}
						{#each paragrafosIntro as texto, pIdx (pIdx)}
							<p class="crawl-paragrafo">{texto}</p>
						{/each}
					</div>
				</div>
			</div>
		{:else if intro.estilo === 'holonet'}
			<div
				class="intro-palco intro-holonet"
				in:fade|global={{ duration: calmo ? 0 : 620, easing: cubicOut }}
				out:fade|global={{ duration: calmo ? 0 : 560, easing: cubicOut }}
			>
				<div class="holonet-moldura">
					<span class="holonet-scan" aria-hidden="true"></span>
					<div class="holonet-topo">
						{#if starWarsAssets}
							<img
								class="holonet-brasao"
								src={ASSETS_TEMA_STAR_WARS.brasao}
								alt=""
								width="56"
								height="56"
								aria-hidden="true"
							/>
						{/if}
						<div>
							<p class="holonet-codigo">
								TRANSMISSÃO OFICIAL · {intro.subtitulo || `EAGLES ${edicao.ano}`}
							</p>
							<h2 class="holonet-titulo">
								{intro.tituloHistoria || `Eagles Awards ${edicao.ano}`}
							</h2>
						</div>
					</div>
					{#if intro.fraseAbertura}
						<p class="holonet-frase">{intro.fraseAbertura}</p>
					{/if}
					<div class="holonet-corpo">
						{#each paragrafosIntro as texto, pIdx (pIdx)}
							<p class="holonet-paragrafo" style="animation-delay: {seg(0.45 + pIdx * 0.45)}">
								{texto}
							</p>
						{/each}
					</div>
				</div>
			</div>
		{:else}
			<div
				class="intro-palco intro-cinema"
				in:fade|global={{ duration: calmo ? 0 : 620, easing: cubicOut }}
				out:fade|global={{ duration: calmo ? 0 : 560, easing: cubicOut }}
			>
				{#if intro.fraseAbertura}
					<p class="cinema-eyebrow">{intro.fraseAbertura}</p>
				{/if}
				{#if intro.subtitulo}
					<p class="cinema-sub">{intro.subtitulo}</p>
				{/if}
				<h2 class="cinema-titulo">
					<TextoOuro
						texto={intro.tituloHistoria || `Eagles Awards ${edicao.ano}`}
						atraso={0.9}
						brilhar={!calmo}
						sombra
					/>
				</h2>
				<span class="cinema-linha" aria-hidden="true"></span>
				<div class="cinema-corpo">
					{#each paragrafosIntro as texto, pIdx (pIdx)}
						<p class="cinema-paragrafo" style="animation-delay: {seg(0.55 + pIdx * 0.45)}">
							{texto}
						</p>
					{/each}
				</div>
			</div>
		{/if}
	{:else if etapa.tipo === 'categorias'}
		<div
			class="anuncio-categorias"
			class:compacta={gradeCategoriasCompacta}
			class:densa={gradeCategoriasDensa}
			in:fade|global={{ duration: calmo ? 0 : 760, delay: calmo ? 0 : 200, easing: cubicOut }}
			out:fade|global={{ duration: calmo ? 0 : 520, easing: cubicOut }}
		>
			<div class="anuncio-cabeca">
				<p class="anuncio-eyebrow">
					{ehStarWars ? 'Missões desta noite · Galáxia Eagles' : `Eagles Awards ${edicao.ano}`}
				</p>
				<h2 class="anuncio-titulo">
					<TextoOuro texto="Categorias da noite" atraso={1.65} brilhar={!calmo} sombra />
				</h2>
				<span class="anuncio-divisor" aria-hidden="true"></span>
				<p class="anuncio-sub">
					{edicao.categorias.length}
					{edicao.categorias.length === 1 ? 'categoria em disputa' : 'categorias em disputa'}
				</p>
			</div>
			<ol class="grade-cat-anuncio" style:--cols={gradeCategoriasCols}>
				{#each edicao.categorias as cat, cIdx (cIdx)}
					{@const aguiaCat = buscarAguiaAward(cat.aguia)}
					{@const iconeSrc =
						aguiaCat.miniatura ??
						aguiaCat.src ??
						(starWarsAssets ? ASSETS_TEMA_STAR_WARS.brasao : '/arte/p/aguia-logo-56.webp')}
					{@const atrasoCatSeg = (atrasoInicioCategoriasSeg + cIdx * passoCategoriaSeg) / ritmo}
					<li
						class="item-cat-anuncio"
						style="animation-delay: {seg(atrasoCatSeg)}; --atraso-brilho-cat: {seg(
							atrasoCatSeg + 0.14
						)}"
					>
						<span class="cat-num">{String(cIdx + 1).padStart(2, '0')}</span>
						<img
							class="cat-icone"
							src={iconeSrc}
							alt=""
							width="42"
							height="42"
							aria-hidden="true"
						/>
						<span class="cat-textos">
							{#if !gradeCategoriasDensa && cat.tituloTematico.trim()}
								<span class="cat-tema">{cat.tituloTematico.trim()}</span>
							{/if}
							<span class="cat-nome">{nomeDaCategoria(cat, cIdx)}</span>
						</span>
					</li>
				{/each}
			</ol>
		</div>
	{:else if etapa.tipo === 'trofeus'}
		<div
			class="trofeus"
			in:fade|global={{ duration: calmo ? 0 : 620, delay: calmo ? 0 : 140, easing: cubicOut }}
			out:fade|global={{ duration: calmo ? 0 : 520, easing: cubicOut }}
		>
			<p class="titulo-trofeus">
				<TextoOuro texto="Troféus de {edicao.ano}" atraso={2} brilhar={!calmo} sombra />
			</p>
			<ul class="fila-trofeus">
				{#each trofeus as t, i (t.id)}
					<li
						class="item-trofeu"
						style="width: {vaga}px; animation-delay: {seg(1.2 + i * 0.25)}; --brilho-atraso: {seg(
							2.4 + i * 0.6
						)}"
					>
						<span class="parede-arte">
							{#if t.arte}
								<span class="quadro" style="transform: scale({escalaArte})">
									<QuadroArte
										src={imagens.get(t.arte.url) ?? null}
										formato={t.arte.formato}
										tamanho="parede"
										alt={t.nome}
									/>
								</span>
							{/if}
						</span>
						<Trofeu forma={t.forma} emblema={t.emblema} metal={t.metal} largura={larguraTrofeu} />
						<span class="nome-trofeu">{t.nome}</span>
					</li>
				{/each}
			</ul>
		</div>
	{:else if etapa.tipo === 'trofeu' && trofeuAtual}
		<div
			class="trofeu-individual"
			data-trofeu-id={trofeuAtual.id}
			in:fade|global={{ duration: calmo ? 0 : 560, delay: calmo ? 0 : 120, easing: cubicOut }}
			out:fade|global={{ duration: calmo ? 0 : 480, easing: cubicOut }}
		>
			<header class="cabeca-trofeu-ind">
				<div class="meta-trofeu-ind">
					<span class="chip-trofeu-ind contador">
						Troféus de {edicao.ano} · {String(etapa.indiceTrofeu + 1).padStart(2, '0')} / {String(
							trofeus.length
						).padStart(2, '0')}
					</span>
					{#if modeloExclusivoTrofeu}
						<span class="chip-trofeu-ind exclusivo">
							<span class="ponto-metal" aria-hidden="true"></span>
							<span>Exclusivo · {modeloExclusivoTrofeu.rotulo}</span>
						</span>
					{:else}
						<span class="chip-trofeu-ind metal-{trofeuAtual.metal}">
							<span class="ponto-metal" aria-hidden="true"></span>
							<span>{ROTULO_METAL[trofeuAtual.metal]}</span>
						</span>
					{/if}
					{#if trofeuAtual.evento?.titulo.trim()}
						<span class="chip-trofeu-ind evento">{trofeuAtual.evento.titulo.trim()}</span>
					{/if}
				</div>
				<h2 class="titulo-trofeu-ind" style="font-size: {tamanhoDoTexto(trofeuAtual.nome, 44)}px">
					<TextoOuro texto={trofeuAtual.nome} atraso={1.1} brilhar={!calmo} sombra />
				</h2>
			</header>

			<div
				class="vitrine-trofeu-ind"
				class:com-midia={midiaTrofeuAtiva !== null}
				class:sem-midia={midiaTrofeuAtiva === null}
			>
				<div class="palco-trofeu-3d-cena">
					<span class="aura-trofeu-3d" aria-hidden="true"></span>
					<span class="base-trofeu-3d" aria-hidden="true"></span>
					<div class="caixa-trofeu-3d">
						<Trofeu3D
							forma={trofeuAtual.forma}
							emblema={trofeuAtual.emblema}
							metal={trofeuAtual.metal}
							{config}
							{calmo}
							direcaoEntrada={1}
							larguraFallback={168}
						/>
					</div>
					{#if config.efeitos3d.modo !== 'classico' && config.efeitos3d.orbitarTrofeu && !calmo}
						<span class="dica-orbita-trofeu" aria-hidden="true">3D interativo · arraste 360°</span>
					{/if}
				</div>

				{#if midiaTrofeuAtiva}
					<figure class="quadro-foto-trofeu" class:eh-arte={midiaTrofeuAtiva.tipo === 'arte'}>
						<div class="moldura-foto-trofeu" class:com-abas={midiasTrofeu.length > 1}>
							<img
								class="foto-trofeu-fundo"
								src={midiaTrofeuAtiva.src}
								alt=""
								aria-hidden="true"
								decoding="async"
							/>
							{#key midiaTrofeuAtiva.chave}
								<img
									class="foto-trofeu-img"
									src={midiaTrofeuAtiva.src}
									alt={midiaTrofeuAtiva.alt}
									decoding="async"
									in:fade={{ duration: calmo ? 0 : 240 }}
								/>
							{/key}
							<span class="selo-midia-trofeu">{midiaTrofeuAtiva.rotulo}</span>
							{#if midiasTrofeu.length > 1}
								<button
									type="button"
									class="nav-midia-trofeu prev"
									aria-label="Mídia anterior da conquista"
									onclick={(e) => navegarMidiaTrofeu(-1, e)}
								>
									‹
								</button>
								<button
									type="button"
									class="nav-midia-trofeu next"
									aria-label="Próxima mídia da conquista"
									onclick={(e) => navegarMidiaTrofeu(1, e)}
								>
									›
								</button>
								<div
									class="abas-midia-trofeu"
									role="tablist"
									aria-label="Fotos e arte da conquista"
								>
									{#each midiasTrofeu as item, mIdx (item.chave)}
										<button
											type="button"
											role="tab"
											class="aba-midia-trofeu"
											class:ativa={mIdx === indiceMidiaTrofeu}
											aria-selected={mIdx === indiceMidiaTrofeu}
											onclick={(e) => {
												e.stopPropagation();
												indiceMidiaTrofeu = mIdx;
											}}
										>
											{item.tipo === 'arte' ? 'Arte' : `Foto ${mIdx + 1}`}
										</button>
									{/each}
								</div>
							{/if}
						</div>
					</figure>
				{/if}
			</div>

			<div
				class="descricao-trofeu-ind"
				class:texto-longo={descricaoTrofeuAtual.length > 170}
				class:sem-texto-custom={!trofeuAtual.texto?.trim()}
			>
				<p>{descricaoTrofeuAtual}</p>
			</div>
		</div>
	{:else if etapa.tipo === 'categoria'}
		<div class="categoria">
			<!-- A águia da categoria chega com feixe de ignição e halo dourado ao abrir a cortina. -->
			<div class="palco-aguia-categoria">
				<span class="feixe-ignicao" aria-hidden="true"></span>
				<span class="clarao-ignicao" aria-hidden="true"></span>
				<span class="halo-categoria" aria-hidden="true"></span>
				<span class="anel-categoria" aria-hidden="true"></span>
				<span class="brasao-categoria">
					{#if starWarsAssets && aguiaCategoria === 'padrao'}
						<img
							class="simbolo-resistencia-categoria"
							src={ASSETS_TEMA_STAR_WARS.brasao}
							alt=""
							width="196"
							height="196"
							aria-hidden="true"
						/>
					{:else}
						<AguiaCategoria
							aguia={aguiaCategoria}
							tamanho={aguiaCategoria === 'padrao' ? 166 : 216}
							animar={!calmo}
							atraso={1350}
						/>
					{/if}
				</span>
			</div>
			<h2
				class="titulo-categoria"
				style="font-size: {tamanhoDoTexto(temaCategoria || nomeCategoria, 76)}px"
			>
				<TextoOuro texto={temaCategoria || nomeCategoria} atraso={2.3} brilhar={!calmo} sombra />
			</h2>
			<span class="ornamento-categoria" aria-hidden="true">
				<span class="traco"></span>
				<svg viewBox="0 0 16 16" width="14" height="14">
					<path d="M8 0l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#f2c14e" />
				</svg>
				<span class="traco"></span>
			</span>
			{#if temaCategoria}
				<p class="nome-sob-titulo">{nomeCategoria}</p>
			{/if}
			<p class="numero-categoria">Categoria {indice + 1} de {edicao.categorias.length}</p>
		</div>
	{:else if etapa.tipo === 'indicados' || etapa.tipo === 'suspense' || etapa.tipo === 'vencedor'}
		{#if etapa.tipo === 'vencedor' && temVencedor}
			<span class="raios" aria-hidden="true"></span>
			<span class="onda-revelacao" aria-hidden="true"></span>
			<span class="brilho-piso" aria-hidden="true"></span>
			{#each ESTRELAS_VENCEDOR as e, i (i)}
				<svg
					class="estrela-vencedor"
					viewBox="0 0 16 16"
					width={e.tam}
					height={e.tam}
					style="left: {e.x}px; top: {e.y}px; animation-delay: {seg(e.atraso)}"
					aria-hidden="true"
				>
					<path d="M8 0l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#fff1b8" />
				</svg>
			{/each}
			<!-- A águia chega com a estrela e pousa no canto do card do vencedor (ou do último card
			     em múltiplos vencedores), por trás dele, abaixo do título da categoria. -->
			<img
				class="aguia-vencedor"
				class:jedi={starWarsAssets}
				src={starWarsAssets ? ASSETS_TEMA_STAR_WARS.mascote : '/arte/aguia-com-estrela.webp'}
				alt=""
				width={starWarsAssets ? 512 : 600}
				height={starWarsAssets ? 442 : 566}
				style="left: {aguiaVencedorPos.left}px; top: {aguiaVencedorPos.top}px"
			/>
		{/if}

		{#each cards as c (c.chave)}
			{@render card(c)}
		{/each}

		{#if etapa.tipo === 'suspense' && !calmo}
			<span
				class="foco"
				class:pequeno={focoPequeno}
				style="transform: translate({fimDoFoco.x - FOCO.cx}px, {fimDoFoco.y - FOCO.cy}px)"
				use:procurar={{ rota: rotaDoFoco, duracaoMs: duracaoSuspenseMs }}
				aria-hidden="true"
			></span>
		{/if}

		<div class="cabeca">
			<div class="cabeca-titulo">
				{#if arteAguiaCategoria.src}
					<img
						class="mini-aguia-cabeca"
						src={arteAguiaCategoria.src}
						alt=""
						width="46"
						height="46"
						aria-hidden="true"
					/>
				{/if}
				<!-- Com título temático, as duas linhas ocupam a altura da linha de hoje (46 px): o
				     card de um vencedor só, ampliado, começa perto de y 196. -->
				<h2
					class="titulo-pequeno"
					class:com-tema={!!temaCategoria}
					class:surge={etapa.tipo === 'indicados' || (etapa.tipo === 'suspense' && semIndicados)}
					style="font-size: {temaCategoria
						? tamanhoDoTexto(temaCategoria, 28)
						: tamanhoDoTexto(nomeCategoria, 38)}px"
				>
					{#if temaCategoria}
						<span class="titulo-tematico-pequeno">
							<TextoOuro texto={temaCategoria} atraso={1} brilhar={!calmo} />
						</span>
						<span class="nome-sob-tema">{nomeCategoria}</span>
					{:else}
						<TextoOuro texto={nomeCategoria} atraso={1} brilhar={!calmo} />
					{/if}
				</h2>
			</div>
			{#if etapa.tipo === 'indicados'}
				<p class="subtitulo surge-tarde">Os indicados são</p>
			{:else if etapa.tipo === 'suspense'}
				<p class="subtitulo suspense-manifesto">
					{#each PALAVRAS_SUSPENSE as palavra, w (w)}
						<span class="palavra-suspense" style:--w-atraso="{(0.22 + w * 0.65).toFixed(2)}s">
							{palavra}
						</span>
					{/each}
				</p>
			{:else if etapa.tipo === 'vencedor' && ehEmpate}
				<p class="selo-empate-palco">
					Empate · {vencedoresIndividuais.length} vencedores
				</p>
			{/if}
		</div>

		{#if etapa.tipo === 'vencedor'}
			{#if temVencedor}
				<span class="clarao" aria-hidden="true"></span>
				<p
					class="nome-vencedor"
					class:multi-linhas={multiLinhasVencedores}
					style="font-size: {tamanhoDoTexto(tituloVencedores, multiLinhasVencedores ? 46 : 64)}px"
				>
					<TextoOuro texto={tituloVencedores} atraso={2} brilhar={!calmo} sombra />
				</p>
				{#if config.particulas.chuvaPenas}
					{#each PENAS_VENCEDOR as p, i (i)}
						<img
							class="pena-vencedor"
							src={p.clara ? '/arte/pena-clara.webp' : '/arte/pena.webp'}
							alt=""
							width="84"
							height={p.clara ? 368 : 371}
							style="left: {p.x}px; width: {p.largura}px; --giro: {p.giro}deg; animation-duration: {seg(
								p.duracao / ritmo
							)}; animation-delay: {seg(p.atraso)}"
						/>
					{/each}
				{/if}
				{#if config.particulas.explosao > 0.05}
					{#each CONFETES as f, i (i)}
						<span
							class="confete {f.lado}"
							style="left: {f.x}px; width: {f.largura}px; height: {f.altura}px; background: {f.cor}; animation-duration: {seg(
								f.duracao
							)}; animation-delay: {seg(f.atraso)}"
							aria-hidden="true"
						></span>
					{/each}
				{/if}
			{:else}
				<p class="sem-vencedor">Vencedor ainda não definido</p>
			{/if}
		{/if}
	{:else if etapa.tipo === 'encerramento'}
		{#if !calmo}
			<!-- A águia volta: mergulha de trás do bandô até o pouso, acima da despedida. -->
			<img
				class="voo-encerramento"
				src="/arte/aguia-mergulho.webp"
				alt=""
				width="560"
				height="586"
			/>
		{/if}
		<div class="encerramento">
			<div class="pouso">
				{#if starWarsAssets}
					<img
						class="brasao-galatico-encerramento brota-encerramento"
						src={ASSETS_TEMA_STAR_WARS.brasao}
						alt=""
						width="108"
						height="108"
						aria-hidden="true"
					/>
				{:else}
					{@render louros('brota-encerramento')}
				{/if}
				<img
					class="aguia-pousada"
					src="/arte/aguia-asas-abertas.webp"
					alt=""
					width="760"
					height="475"
				/>
			</div>
			<p class="fim" style="font-size: {tamanhoDoTexto(despedida, 76)}px">
				<TextoOuro texto={despedida} atraso={1.9} brilhar={!calmo} sombra />
			</p>
			{#if mensagemEncerramento}
				<p class="mensagem-encerramento">{mensagemEncerramento}</p>
			{/if}
			<p class="assinatura">Eagles Awards {edicao.ano}</p>
		</div>
	{:else if etapa.tipo === 'creditos'}
		<CreditosCerimonia
			creditos={creditosDaEdicao(edicao.categorias)}
			perspectiva={config.introducao.estilo === 'crawl-star-wars'}
			{calmo}
			velocidadeGeral={config.tempos.velocidadeGeral}
		>
			{#if starWarsAssets}
				<img
					class="brasao-galatico-creditos"
					src={ASSETS_TEMA_STAR_WARS.brasao}
					alt=""
					width="108"
					height="108"
					aria-hidden="true"
				/>
			{:else}
				{@render louros('louros-creditos')}
			{/if}
			<p class="assinatura-creditos">Eagles Awards {edicao.ano}</p>
		</CreditosCerimonia>
	{/if}
</div>

<style>
	/* Sem caixa própria: os filhos ficam na pilha do palco, entre o piso e a cortina. */
	.cena {
		display: contents;
	}

	.cena.calmo :global(*) {
		animation: none !important;
		transition: none !important;
	}

	.definicoes {
		position: absolute;
	}

	p,
	h2 {
		margin: 0;
	}

	.titulo-abertura,
	.ano-abertura,
	.titulo-trofeus,
	.titulo-categoria,
	.titulo-pequeno,
	.nome-vencedor,
	.fim {
		font-family: var(--fonte-titulo);
		font-weight: 700;
		line-height: 1.1;
	}

	/* ---- Abertura e encerramento, por cima da cortina fechada ---- */
	.abertura {
		position: absolute;
		left: 0;
		right: 0;
		top: 196px;
		z-index: 9;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		text-align: center;
	}

	.brota-abertura {
		animation: brotar 1.1s cubic-bezier(0.2, 0.9, 0.3, 1.2) 0.4s both;
	}

	.titulo-abertura {
		font-size: 96px;
		line-height: 1.05;
		animation: surgir 0.9s ease-out 0.7s both;
	}

	.cena.star-wars .abertura {
		top: 136px;
	}

	.brasao-galatico-abertura {
		width: 134px;
		height: 134px;
		object-fit: contain;
		margin-bottom: 4px;
		filter: drop-shadow(0 0 18px rgba(255, 46, 76, 0.72))
			drop-shadow(0 0 36px rgba(var(--hall-acento-rgb, 56, 232, 255), 0.45));
	}

	/* No tema galáctico, atrás da águia pousada, no lugar dos louros. */
	.brasao-galatico-encerramento {
		position: absolute;
		left: calc(50% - 80px);
		top: -4px;
		width: 160px;
		height: 160px;
		object-fit: contain;
		filter: drop-shadow(0 0 18px rgba(255, 46, 76, 0.72))
			drop-shadow(0 0 30px rgba(var(--hall-acento-rgb, 56, 232, 255), 0.45));
	}

	.simbolo-resistencia-categoria {
		width: 196px;
		height: 196px;
		object-fit: contain;
		filter: drop-shadow(0 0 22px rgba(255, 46, 76, 0.75))
			drop-shadow(0 0 40px rgba(var(--hall-acento-rgb, 56, 232, 255), 0.42));
	}

	.eyebrow-galaxia {
		margin: 0 0 6px;
		font-family: var(--fonte-titulo);
		font-size: 19px;
		font-weight: 700;
		letter-spacing: 0.16em;
		text-transform: uppercase;
		color: var(--hall-brilho, #fff4d4);
		text-shadow:
			0 0 18px rgba(var(--hall-acento-rgb, 255, 51, 75), 0.8),
			0 2px 12px rgba(0, 0, 0, 0.85);
		animation: surgir 0.9s ease-out 0.55s both;
	}

	.cena.star-wars .card .miolo {
		box-shadow:
			0 18px 46px rgba(0, 0, 0, 0.72),
			0 0 28px rgba(var(--hall-acento-rgb, 56, 232, 255), 0.28),
			inset 0 0 0 1px rgba(var(--hall-acento-rgb, 56, 232, 255), 0.35);
	}

	.cena.star-wars .aguia-vencedor.jedi {
		filter: drop-shadow(0 0 22px rgba(var(--hall-acento-rgb, 56, 232, 255), 0.72))
			drop-shadow(0 16px 26px rgba(0, 0, 0, 0.75));
	}

	.ano-abertura {
		font-size: 52px;
		font-variant-numeric: tabular-nums;
		animation: surgir 0.9s ease-out 1s both;
	}

	/* Abaixo do bandô (145 px) e acima da barra de controles (a partir de 644 px). */
	.encerramento {
		position: absolute;
		left: 0;
		right: 0;
		top: 168px;
		z-index: 9;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 10px;
		text-align: center;
	}

	/* O ponto do pouso: a águia (300 px) com os louros, ou o brasão, atrás. */
	.pouso {
		position: relative;
		width: 300px;
		height: 188px;
	}

	.aguia-pousada {
		position: relative;
		z-index: 1;
		display: block;
		width: 300px;
		height: auto;
		max-width: none;
		filter: drop-shadow(0 14px 22px rgba(0, 0, 0, 0.6));
		animation: pousar-encerramento 0.7s cubic-bezier(0.2, 0.8, 0.3, 1) 1.2s both;
	}

	.pouso .louros {
		position: absolute;
		left: calc(50% - 130px);
		bottom: -26px;
		width: 260px;
		height: auto;
	}

	.brota-encerramento {
		animation: brotar 1.1s cubic-bezier(0.2, 0.9, 0.3, 1.2) 1.4s both;
	}

	.fim {
		max-width: 1100px;
		line-height: 1.05;
		animation: surgir 0.9s ease-out 1.6s both;
	}

	.mensagem-encerramento {
		max-width: 900px;
		margin: 0;
		font-size: 24px;
		line-height: 1.35;
		white-space: pre-line;
		color: #f6e7c8;
		text-shadow: 0 2px 12px rgba(0, 0, 0, 0.85);
		animation: surgir 0.9s ease-out 2s both;
	}

	.assinatura {
		font-size: 28px;
		font-weight: 600;
		color: #f4eeee;
		animation: surgir 0.9s ease-out 2.3s both;
	}

	/* O fecho dos créditos: grande no fim da rolagem, pequeno ao pé da lista parada. */
	.louros-creditos {
		width: 150px;
		height: auto;
	}

	.brasao-galatico-creditos {
		width: 120px;
		height: 120px;
		object-fit: contain;
		filter: drop-shadow(0 0 18px rgba(255, 46, 76, 0.72))
			drop-shadow(0 0 30px rgba(var(--hall-acento-rgb, 56, 232, 255), 0.45));
	}

	.assinatura-creditos {
		font-family: var(--fonte-titulo);
		font-size: 40px;
		font-weight: 800;
		color: var(--hall-brilho, #fff4d4);
		text-shadow: 0 2px 14px rgba(0, 0, 0, 0.9);
	}

	.cena.calmo .louros-creditos {
		width: 54px;
	}

	.cena.calmo .brasao-galatico-creditos {
		width: 48px;
		height: 48px;
	}

	.cena.calmo .assinatura-creditos {
		font-size: 22px;
	}

	/* ---- Troféus do ano, no palco atrás da cortina ---- */
	.trofeus {
		position: absolute;
		inset: 0;
		z-index: 3;
	}

	.titulo-trofeus {
		position: absolute;
		left: 0;
		right: 0;
		top: 150px;
		text-align: center;
		font-size: 44px;
		animation: surgir 0.6s ease-out 0.9s both;
	}

	.fila-trofeus {
		position: absolute;
		left: 80px;
		right: 80px;
		top: 220px;
		bottom: 96px;
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		justify-content: center;
		align-items: flex-end;
		gap: 24px;
	}

	.item-trofeu {
		--brilho: running;
		display: flex;
		flex: none;
		flex-direction: column;
		align-items: center;
		animation: surgir 0.8s ease-out both;
	}

	.parede-arte {
		display: flex;
		align-items: flex-end;
		justify-content: center;
		height: 170px;
		margin-bottom: 14px;
	}

	.quadro {
		display: block;
		transform-origin: 50% 100%;
	}

	.nome-trofeu {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		max-width: 100%;
		box-sizing: border-box;
		margin-top: 10px;
		padding: 5px 12px;
		border: 1px solid #7a4f10;
		border-radius: 6px;
		background: #1d0d11;
		font-family: var(--fonte-titulo);
		font-weight: 700;
		font-size: 16px;
		line-height: 1.2;
		color: #f2c14e;
		text-align: center;
		overflow-wrap: anywhere;
	}

	/* ---- Troféu / conquista individual em 3D com foto e descrição abaixo ---- */
	/* A franja do bandô desce até y 145; as etiquetas começam 8 px depois, o vão que há entre elas.
	   A barra de controles começa em y 644: a descrição termina 8 px antes. */
	.trofeu-individual {
		position: absolute;
		left: 72px;
		right: 72px;
		top: 153px;
		bottom: 84px;
		z-index: 4;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		perspective: 1200px;
	}

	.cena.star-wars .trofeu-individual {
		top: 108px;
	}

	.cabeca-trofeu-ind {
		flex: none;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 7px;
		text-align: center;
		max-width: 1040px;
	}

	.meta-trofeu-ind {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 8px;
	}

	.chip-trofeu-ind {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 4px 12px;
		border-radius: 999px;
		border: 1px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.36);
		background: rgba(14, 5, 9, 0.72);
		-webkit-backdrop-filter: blur(8px);
		backdrop-filter: blur(8px);
		font-family: var(--fonte-titulo);
		font-size: 13px;
		font-weight: 700;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--hall-brilho, #fff1b8);
		text-shadow: 0 1px 6px rgba(0, 0, 0, 0.85);
	}

	.chip-trofeu-ind.evento {
		border-color: rgba(255, 255, 255, 0.22);
		color: #f3e8d8;
		letter-spacing: 0.06em;
	}

	.cena.star-wars .chip-trofeu-ind.contador {
		border-color: rgba(var(--hall-acento-rgb, 255, 51, 75), 0.55);
		box-shadow: 0 0 14px rgba(var(--hall-acento-rgb, 255, 51, 75), 0.25);
	}

	.ponto-metal {
		width: 8px;
		height: 8px;
		border-radius: 999px;
		background: var(--hall-ouro, #f2c14e);
		box-shadow: 0 0 8px rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.8);
	}

	.chip-trofeu-ind.metal-prata .ponto-metal {
		background: #dbe6f5;
		box-shadow: 0 0 8px rgba(219, 230, 245, 0.8);
	}

	.chip-trofeu-ind.metal-bronze .ponto-metal {
		background: #dd945d;
		box-shadow: 0 0 8px rgba(221, 148, 93, 0.8);
	}

	.chip-trofeu-ind.exclusivo {
		border-color: rgba(24, 160, 144, 0.62);
		box-shadow: 0 0 14px rgba(24, 160, 144, 0.25);
	}

	.chip-trofeu-ind.exclusivo .ponto-metal {
		background: #27cbb6;
		box-shadow: 0 0 9px rgba(39, 203, 182, 0.9);
	}

	.titulo-trofeu-ind {
		margin: 0;
		line-height: 1.08;
		max-width: 1000px;
	}

	.vitrine-trofeu-ind {
		flex: 1;
		min-height: 0;
		width: 100%;
		max-width: 1060px;
	}

	/* A linha fica com a altura livre: com textos compridos, o troféu e a foto encolhem em vez de
	   entrar por baixo da descrição. */
	.vitrine-trofeu-ind.com-midia {
		display: grid;
		grid-template-columns: 390px minmax(0, 1fr);
		grid-template-rows: minmax(0, 1fr);
		align-items: center;
		gap: 28px;
	}

	.vitrine-trofeu-ind.sem-midia {
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.palco-trofeu-3d-cena {
		position: relative;
		width: 100%;
		max-width: 460px;
		height: 100%;
		max-height: 334px;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.aura-trofeu-3d {
		position: absolute;
		inset: 8% 10%;
		border-radius: 50%;
		background: radial-gradient(
			circle,
			rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.28) 0%,
			rgba(var(--hall-acento-rgb, 239, 90, 102), 0.1) 46%,
			transparent 72%
		);
		filter: blur(18px);
		pointer-events: none;
	}

	.base-trofeu-3d {
		position: absolute;
		left: 16%;
		right: 16%;
		bottom: 16px;
		height: 28px;
		border-radius: 50%;
		border: 1px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.34);
		background: radial-gradient(
			ellipse at center,
			rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.3) 0%,
			rgba(0, 0, 0, 0) 74%
		);
		box-shadow: 0 0 26px rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.24);
		pointer-events: none;
	}

	.cena.star-wars .base-trofeu-3d {
		border-color: rgba(var(--hall-acento-rgb, 255, 51, 75), 0.55);
		box-shadow:
			0 0 28px rgba(var(--hall-acento-rgb, 255, 51, 75), 0.35),
			inset 0 0 18px rgba(var(--hall-ouro-rgb, 255, 212, 71), 0.25);
	}

	.caixa-trofeu-3d {
		position: relative;
		z-index: 2;
		width: 100%;
		height: 100%;
	}

	.dica-orbita-trofeu {
		position: absolute;
		bottom: 2px;
		left: 50%;
		transform: translateX(-50%);
		z-index: 3;
		padding: 3px 10px;
		border-radius: 999px;
		background: rgba(10, 4, 7, 0.64);
		border: 1px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.24);
		font-size: 11px;
		font-weight: 600;
		letter-spacing: 0.05em;
		color: rgba(255, 241, 184, 0.78);
		white-space: nowrap;
		pointer-events: none;
	}

	.quadro-foto-trofeu {
		margin: 0;
		width: 100%;
		height: 100%;
		max-height: 318px;
		display: flex;
		align-items: center;
		justify-content: center;
		transform-style: preserve-3d;
	}

	.moldura-foto-trofeu {
		position: relative;
		width: 100%;
		height: 100%;
		box-sizing: border-box;
		border-radius: 18px;
		overflow: hidden;
		border: 2px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.55);
		background: linear-gradient(155deg, rgba(20, 8, 13, 0.88), rgba(8, 3, 6, 0.94));
		box-shadow:
			0 22px 54px rgba(0, 0, 0, 0.72),
			0 0 32px rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.2),
			inset 0 0 0 1px rgba(255, 244, 214, 0.16);
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.moldura-foto-trofeu.com-abas {
		padding: 12px 14px 48px;
	}

	.cena.star-wars .moldura-foto-trofeu {
		border-color: rgba(var(--hall-ouro-rgb, 255, 212, 71), 0.62);
		box-shadow:
			0 22px 54px rgba(0, 0, 0, 0.78),
			0 0 32px rgba(var(--hall-acento-rgb, 255, 51, 75), 0.3),
			inset 0 0 0 1px rgba(var(--hall-acento-rgb, 255, 51, 75), 0.35);
	}

	.foto-trofeu-fundo {
		position: absolute;
		inset: -14px;
		width: calc(100% + 28px);
		height: calc(100% + 28px);
		object-fit: cover;
		filter: blur(22px) brightness(0.42) saturate(1.15);
		transform: scale(1.06);
		pointer-events: none;
	}

	.foto-trofeu-img {
		position: relative;
		z-index: 1;
		width: 100%;
		height: 100%;
		object-fit: contain;
		display: block;
		filter: drop-shadow(0 10px 24px rgba(0, 0, 0, 0.6));
	}

	.selo-midia-trofeu {
		position: absolute;
		top: 12px;
		left: 12px;
		z-index: 3;
		padding: 4px 11px;
		border-radius: 999px;
		background: rgba(10, 4, 7, 0.76);
		border: 1px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.42);
		-webkit-backdrop-filter: blur(8px);
		backdrop-filter: blur(8px);
		font-family: var(--fonte-titulo);
		font-size: 12px;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--hall-brilho, #fff1b8);
		pointer-events: none;
	}

	.nav-midia-trofeu {
		position: absolute;
		top: 50%;
		transform: translateY(-50%);
		z-index: 4;
		width: 38px;
		height: 38px;
		border-radius: 999px;
		border: 1px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.5);
		background: rgba(12, 5, 8, 0.74);
		color: var(--hall-brilho, #fff1b8);
		font-size: 24px;
		line-height: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		transition:
			background 160ms ease,
			transform 160ms ease;
	}

	.nav-midia-trofeu:hover {
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.28);
	}

	.nav-midia-trofeu.prev {
		left: 12px;
	}

	.nav-midia-trofeu.next {
		right: 12px;
	}

	.abas-midia-trofeu {
		position: absolute;
		bottom: 10px;
		left: 50%;
		transform: translateX(-50%);
		z-index: 4;
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 4px 6px;
		border-radius: 999px;
		background: rgba(10, 4, 7, 0.78);
		border: 1px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.32);
		-webkit-backdrop-filter: blur(8px);
		backdrop-filter: blur(8px);
	}

	.aba-midia-trofeu {
		border: 0;
		border-radius: 999px;
		padding: 4px 10px;
		background: transparent;
		color: rgba(255, 241, 184, 0.76);
		font-family: var(--fonte-titulo);
		font-size: 12px;
		font-weight: 700;
		letter-spacing: 0.04em;
		cursor: pointer;
		transition:
			background 150ms ease,
			color 150ms ease;
	}

	.aba-midia-trofeu.ativa {
		background: var(--hall-ouro, #f2c14e);
		color: #19090d;
	}

	.descricao-trofeu-ind {
		flex: none;
		position: relative;
		width: 100%;
		max-width: 980px;
		box-sizing: border-box;
		padding: 13px 26px;
		border-radius: 14px;
		border: 1px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.38);
		background: linear-gradient(180deg, rgba(18, 7, 11, 0.84) 0%, rgba(9, 3, 6, 0.92) 100%);
		-webkit-backdrop-filter: blur(10px);
		backdrop-filter: blur(10px);
		box-shadow:
			0 14px 36px rgba(0, 0, 0, 0.62),
			inset 0 1px 0 rgba(255, 244, 214, 0.22);
		text-align: center;
	}

	.cena.star-wars .descricao-trofeu-ind {
		border-color: rgba(var(--hall-acento-rgb, 255, 51, 75), 0.44);
		background: linear-gradient(180deg, rgba(10, 10, 18, 0.86) 0%, rgba(5, 6, 12, 0.94) 100%);
		box-shadow:
			0 14px 36px rgba(0, 0, 0, 0.7),
			0 0 24px rgba(var(--hall-acento-rgb, 255, 51, 75), 0.16),
			inset 0 1px 0 rgba(var(--hall-ouro-rgb, 255, 212, 71), 0.34);
	}

	.descricao-trofeu-ind p {
		margin: 0;
		font-size: 18px;
		font-weight: 500;
		line-height: 1.4;
		color: #f8eedc;
		text-shadow: 0 2px 8px rgba(0, 0, 0, 0.8);
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 4;
		line-clamp: 4;
		overflow: hidden;
		white-space: pre-line;
	}

	.descricao-trofeu-ind.texto-longo p {
		font-size: 16px;
		line-height: 1.35;
	}

	.descricao-trofeu-ind.sem-texto-custom p {
		color: rgba(248, 238, 220, 0.82);
		font-style: italic;
	}

	/* ---- Categoria ---- */
	.categoria {
		position: absolute;
		left: 60px;
		right: 60px;
		top: 138px;
		z-index: 3;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 14px;
		text-align: center;
	}

	.palco-aguia-categoria {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 204px;
	}

	/* Feixe vertical de luz que sobe e dispara um clarão ao "acender" a águia da categoria. */
	.feixe-ignicao {
		position: absolute;
		bottom: 50%;
		left: 50%;
		width: 4px;
		height: 260px;
		margin-left: -2px;
		border-radius: 999px;
		background: linear-gradient(
			to top,
			#fff8d6 0%,
			rgba(242, 193, 78, 0.85) 35%,
			rgba(242, 193, 78, 0) 100%
		);
		box-shadow: 0 0 18px 4px rgba(242, 193, 78, 0.55);
		transform-origin: center bottom;
		opacity: 0;
		pointer-events: none;
		animation: subir-feixe 0.68s cubic-bezier(0.19, 1, 0.22, 1) 1.02s both;
	}

	.clarao-ignicao {
		position: absolute;
		width: 240px;
		height: 240px;
		border-radius: 50%;
		background: radial-gradient(
			circle,
			rgba(255, 248, 214, 0.72) 0%,
			rgba(242, 193, 78, 0.3) 38%,
			transparent 70%
		);
		opacity: 0;
		pointer-events: none;
		animation: explodir-ignicao 0.72s var(--ease-saida) 1.3s both;
	}

	.halo-categoria {
		position: absolute;
		width: 280px;
		height: 280px;
		border-radius: 50%;
		background: radial-gradient(
			circle,
			rgba(255, 228, 148, 0.34) 0%,
			rgba(242, 193, 78, 0.12) 45%,
			transparent 70%
		);
		pointer-events: none;
		animation:
			aparecer 0.8s ease-out 1.15s both,
			pulsar-halo 3.6s ease-in-out 2s infinite;
	}

	.anel-categoria {
		position: absolute;
		width: 214px;
		height: 214px;
		border-radius: 50%;
		border: 1.5px solid rgba(242, 193, 78, 0.28);
		box-shadow: inset 0 0 28px rgba(242, 193, 78, 0.12);
		pointer-events: none;
		animation: brotar-anel 0.95s var(--ease-saida) 1.25s both;
	}

	.brasao-categoria {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		animation: brasao-chega 0.72s var(--ease-saida) 1.25s both;
	}

	.titulo-categoria {
		animation: entrar 0.9s var(--ease-saida) 1.3s both;
	}

	.ornamento-categoria {
		display: inline-flex;
		align-items: center;
		gap: 12px;
		animation: surgir 0.55s var(--ease-saida) 1.85s both;
	}

	.ornamento-categoria .traco {
		width: 72px;
		height: 1.5px;
		background: linear-gradient(90deg, transparent, #f2c14e, transparent);
	}

	.nome-sob-titulo {
		max-width: 100%;
		font-family: var(--fonte-titulo);
		font-size: 30px;
		font-weight: 700;
		line-height: 1.15;
		color: #f6e7c8;
		text-shadow: 0 2px 10px rgba(0, 0, 0, 0.6);
		overflow-wrap: anywhere;
		animation: surgir 0.6s var(--ease-saida) 1.95s both;
	}

	.numero-categoria {
		font-size: 18px;
		font-weight: 700;
		letter-spacing: 0.18em;
		text-transform: uppercase;
		font-variant-numeric: tabular-nums;
		color: #e6d1d4;
		animation: surgir 0.6s var(--ease-saida) 2s both;
	}

	/* ---- Indicados, suspense e vencedor ---- */
	/* Logo abaixo da franja do bandô, que desce até y 145: um nome comprido passaria por baixo
	   dela. Os cards começam em y 236. */
	.cabeca {
		position: absolute;
		left: 60px;
		right: 60px;
		top: 146px;
		z-index: 5;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		text-align: center;
	}

	.cabeca-titulo {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 12px;
	}

	.mini-aguia-cabeca {
		flex: none;
		width: 46px;
		height: 46px;
		object-fit: contain;
		filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.55)) drop-shadow(0 0 8px rgba(242, 193, 78, 0.3));
	}

	.titulo-pequeno.surge {
		animation: surgir 0.5s ease-out both;
	}

	.titulo-pequeno.com-tema {
		display: flex;
		flex-direction: column;
		align-items: center;
		max-width: 1040px;
	}

	.titulo-tematico-pequeno {
		display: block;
		max-width: 100%;
		line-height: 1.05;
		white-space: nowrap;
	}

	.nome-sob-tema {
		display: block;
		max-width: 100%;
		font-size: 13px;
		font-weight: 700;
		line-height: 1.2;
		letter-spacing: 0.16em;
		text-transform: uppercase;
		color: #e6d1d4;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.subtitulo {
		font-size: 24px;
		font-weight: 600;
		color: #f4eeee;
	}

	.surge-tarde {
		animation: surgir 0.6s ease-out 0.2s both;
	}

	/* Palavras do suspense acendendo uma a uma em sincronia com o foco e os tambores. */
	.suspense-manifesto {
		display: inline-flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.28em;
	}

	.palavra-suspense {
		display: inline-block;
		color: #b7959a;
		opacity: 0.24;
		animation: acender-palavra 0.52s cubic-bezier(0.19, 1, 0.22, 1) var(--w-atraso, 0s) forwards;
	}

	.cena.calmo .palavra-suspense {
		opacity: 1;
		color: #fff1b8;
	}

	/* Quando GSAP 3D assume a entrada, evitamos competição com os keyframes CSS legados. */
	.cena.com-gsap .card.entra,
	.cena.com-gsap .item-trofeu {
		animation: none;
	}

	.card {
		position: absolute;
		z-index: 3;
		box-sizing: border-box;
		padding: 6px;
		border-radius: 16px;
		background: linear-gradient(
			135deg,
			var(--hall-brilho, #fff1b8),
			var(--hall-ouro, #f2c14e) 35%,
			var(--hall-ouro-medio, #c8902a) 70%,
			var(--hall-ouro-escuro, #7a4f10)
		);
		box-shadow:
			0 22px 46px rgba(0, 0, 0, 0.65),
			0 0 calc(22px * var(--hall-bloom, 0.85)) rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.24);
	}

	.card.pequeno {
		padding: 4px;
		border-radius: 10px;
	}

	.miolo {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		box-sizing: border-box;
		width: 100%;
		height: 100%;
		padding: 22px 8px 14px;
		border-radius: 11px;
		overflow: hidden;
		background: radial-gradient(
			circle at 50% 35%,
			var(--hall-fundo-2, #3a1219),
			var(--hall-fundo-1, #1d0d11) 72%
		);
	}

	.pequeno .miolo {
		gap: 6px;
		padding: 12px 6px 9px;
		border-radius: 7px;
	}

	.lugar-retrato {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		height: 112px;
	}

	.pequeno .lugar-retrato {
		height: 66px;
	}

	.nome-card {
		max-width: 100%;
		box-sizing: border-box;
		padding: 6px 12px;
		border-radius: 6px;
		background: linear-gradient(
			135deg,
			var(--hall-brilho, #fff1b8),
			var(--hall-ouro, #f2c14e) 45%,
			var(--hall-ouro-medio, #c8902a)
		);
		font-family: var(--fonte-titulo);
		font-weight: 700;
		font-size: 18px;
		line-height: 1.15;
		color: #241104;
		text-align: center;
	}

	.nome-texto {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		overflow-wrap: anywhere;
	}

	.pequeno .nome-card {
		padding: 4px 8px;
		font-size: 13px;
	}

	/* ---- Cards de foto inteira (sem corte em bolinha) ---- */
	.card.com-foto-inteira .miolo {
		padding: 0;
		gap: 0;
		justify-content: flex-end;
		background: #0a0407;
	}

	.quadro-foto {
		position: relative;
		flex: 1;
		width: 100%;
		min-height: 0;
		overflow: hidden;
		background: #0a0407;
	}

	.foto-fundo-blur {
		position: absolute;
		inset: -14px;
		width: calc(100% + 28px);
		height: calc(100% + 28px);
		object-fit: cover;
		filter: blur(14px) brightness(0.42) saturate(1.15);
		pointer-events: none;
	}

	.foto-inteira-img {
		position: relative;
		z-index: 1;
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}

	.card.foto-preencher .foto-inteira-img {
		object-fit: cover;
		object-position: center 18%;
	}

	.mosaico-fotos {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 2px;
		width: 100%;
		height: 100%;
		background: #090306;
	}

	.celula-foto {
		position: relative;
		display: block;
		overflow: hidden;
		background: #0b0407;
	}

	.nome-card-barra {
		position: relative;
		z-index: 2;
		width: 100%;
		padding: 6px 10px 7px;
		border-radius: 0;
		border-top: 1.5px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.72);
		background: linear-gradient(
			180deg,
			rgba(var(--hall-fundo-2-rgb, 38, 9, 18), 0.94),
			rgba(var(--hall-fundo-1-rgb, 12, 4, 7), 0.98)
		);
		color: var(--hall-brilho, #fff4d4);
		font-size: 16px;
		text-shadow: 0 1px 6px rgba(0, 0, 0, 0.85);
	}

	.pequeno .nome-card-barra {
		padding: 4px 6px;
		font-size: 11.5px;
	}

	.selo-grupo-card {
		display: block;
		margin-bottom: 2px;
		font-size: 10.5px;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: #4a2705;
		opacity: 0.85;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.nome-card-barra .selo-grupo-card {
		color: var(--hall-ouro, #ffd447);
		opacity: 0.92;
	}

	.selo-empate-palco {
		display: inline-flex;
		align-items: center;
		padding: 3px 14px;
		border-radius: 999px;
		border: 1px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.6);
		background: rgba(var(--hall-fundo-1-rgb, 18, 6, 10), 0.72);
		font-family: var(--fonte-titulo);
		font-size: 13px;
		font-weight: 700;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--hall-brilho, #fff4d4);
		box-shadow: 0 0 18px rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.28);
		animation: surgir 0.55s ease-out 0.45s both;
	}

	.card.vence.com-foto-inteira {
		transform: translateY(-10px) scale(1.24);
	}

	.card.vence.multi-vencedor,
	.card.vence.multi-vencedor.com-foto-inteira {
		transform: translateY(-4px) scale(1);
	}

	/* ---- Introdução global da cerimônia (Crawl 3D Star Wars, Cinema Clássico e Holonet) ---- */
	.intro-palco {
		position: absolute;
		inset: 0;
		z-index: 5;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding: 72px 76px 84px;
		box-sizing: border-box;
		overflow: hidden;
	}

	.intro-crawl {
		padding: 0;
	}

	.crawl-frase-inicial {
		position: absolute;
		left: 110px;
		right: 110px;
		top: 50%;
		transform: translateY(-50%);
		text-align: center;
		font-family: var(--fonte-titulo);
		font-size: 38px;
		font-weight: 600;
		line-height: 1.3;
		letter-spacing: 0.04em;
		color: var(--hall-brilho, #fff4d4);
		text-shadow:
			0 0 26px rgba(var(--hall-acento-rgb, 255, 51, 75), 0.65),
			0 4px 20px rgba(0, 0, 0, 0.9);
		opacity: 0;
		animation: intro-frase 3.3s ease-in-out 0.15s both;
	}

	.crawl-logo-zoom {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 8px;
		opacity: 0;
		pointer-events: none;
		animation: intro-logo-recuar 3.4s cubic-bezier(0.22, 0.65, 0.25, 1) 3.15s both;
	}

	.crawl-logo-brasao {
		width: 124px;
		height: 124px;
		object-fit: contain;
		filter: drop-shadow(0 0 24px rgba(var(--hall-acento-rgb, 255, 51, 75), 0.8));
	}

	.crawl-logo-titulo {
		font-family: var(--fonte-titulo);
		font-size: 86px;
		font-weight: 900;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--hall-ouro, #ffd447);
		text-shadow:
			0 0 32px rgba(var(--hall-ouro-rgb, 255, 212, 71), 0.55),
			0 6px 26px rgba(0, 0, 0, 0.92);
	}

	.crawl-logo-ano {
		font-family: var(--fonte-titulo);
		font-size: 42px;
		font-weight: 800;
		letter-spacing: 0.22em;
		color: var(--hall-brilho, #fff4d4);
	}

	.crawl-janela {
		position: absolute;
		inset: 58px 0 0 0;
		display: flex;
		justify-content: center;
		perspective: 360px;
		overflow: hidden;
		-webkit-mask-image: linear-gradient(
			to bottom,
			transparent 0%,
			rgba(0, 0, 0, 0.12) 14%,
			#000 34%,
			#000 90%,
			transparent 100%
		);
		mask-image: linear-gradient(
			to bottom,
			transparent 0%,
			rgba(0, 0, 0, 0.12) 14%,
			#000 34%,
			#000 90%,
			transparent 100%
		);
	}

	.crawl-trilho {
		position: relative;
		width: 820px;
		transform-origin: 50% 100%;
		color: var(--hall-ouro, #ffd447);
		font-family: var(--fonte-titulo);
		text-align: justify;
		text-shadow: 0 3px 16px rgba(0, 0, 0, 0.92);
		transform: rotateX(24deg) translateY(720px);
		animation: subir-crawl var(--dur-crawl, 28s) linear 5.4s forwards;
	}

	.crawl-episodio {
		text-align: center;
		font-size: 32px;
		font-weight: 700;
		letter-spacing: 0.2em;
		text-transform: uppercase;
		margin-bottom: 10px;
		color: var(--hall-brilho, #fff4d4);
	}

	.crawl-titulo {
		text-align: center;
		font-size: 58px;
		font-weight: 900;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		line-height: 1.08;
		margin: 0 0 34px;
		color: var(--hall-ouro, #ffd447);
	}

	.crawl-paragrafo {
		font-size: 32px;
		font-weight: 700;
		line-height: 1.55;
		margin: 0 0 32px;
	}

	.cena.calmo .crawl-janela {
		perspective: none;
		-webkit-mask-image: none;
		mask-image: none;
		align-items: center;
		padding: 40px 96px;
	}

	.cena.calmo .crawl-trilho {
		transform: none;
		animation: none;
		width: 100%;
		max-width: 880px;
		text-align: center;
	}

	.cena.calmo .crawl-titulo {
		font-size: 44px;
		margin-bottom: 18px;
	}

	.cena.calmo .crawl-paragrafo {
		font-size: 22px;
		margin-bottom: 16px;
	}

	/* Estilo global Cinema Clássico */
	.intro-cinema {
		text-align: center;
		gap: 10px;
	}

	.cinema-eyebrow {
		font-family: var(--fonte-titulo);
		font-size: 18px;
		font-weight: 700;
		letter-spacing: 0.18em;
		text-transform: uppercase;
		color: var(--hall-brilho, #fff4d4);
		opacity: 0.9;
		animation: surgir 0.8s ease-out 0.15s both;
	}

	.cinema-sub {
		font-family: var(--fonte-titulo);
		font-size: 16px;
		font-weight: 600;
		letter-spacing: 0.24em;
		text-transform: uppercase;
		color: var(--hall-acento, #ff334b);
		animation: surgir 0.8s ease-out 0.28s both;
	}

	.cinema-titulo {
		font-family: var(--fonte-titulo);
		font-size: 58px;
		font-weight: 800;
		line-height: 1.08;
		margin-bottom: 4px;
		animation: surgir 0.9s ease-out 0.4s both;
	}

	.cinema-linha {
		width: 240px;
		height: 2px;
		margin: 6px 0 18px;
		background: linear-gradient(
			90deg,
			transparent,
			var(--hall-ouro, #ffd447),
			var(--hall-acento, #ff334b),
			transparent
		);
		animation: aparecer 0.8s ease-out 0.5s both;
	}

	.cinema-corpo {
		max-width: 860px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.cinema-paragrafo {
		font-size: 24px;
		line-height: 1.5;
		color: #f6eeee;
		text-shadow: 0 2px 16px rgba(0, 0, 0, 0.85);
		animation: surgir 0.85s ease-out both;
	}

	/* Estilo Holonet (transmissão galáctica) */
	.holonet-moldura {
		position: relative;
		width: 100%;
		max-width: 900px;
		padding: 32px 42px;
		border-radius: 18px;
		border: 1.5px solid rgba(var(--hall-ouro-rgb, 255, 212, 71), 0.45);
		background: rgba(var(--hall-fundo-1-rgb, 9, 3, 6), 0.82);
		box-shadow:
			0 24px 60px rgba(0, 0, 0, 0.72),
			0 0 36px rgba(var(--hall-acento-rgb, 255, 51, 75), 0.22),
			inset 0 1px 0 rgba(var(--hall-brilho-rgb, 255, 244, 212), 0.2);
		overflow: hidden;
		animation: surgir 0.7s var(--hall-ease, ease-out) both;
	}

	.holonet-scan {
		position: absolute;
		left: 0;
		right: 0;
		top: 0;
		height: 3px;
		background: linear-gradient(
			90deg,
			transparent,
			var(--hall-acento, #ff334b),
			var(--hall-ouro, #ffd447),
			transparent
		);
		opacity: 0.85;
	}

	.holonet-topo {
		display: flex;
		align-items: center;
		gap: 18px;
		margin-bottom: 18px;
		padding-bottom: 14px;
		border-bottom: 1px solid rgba(var(--hall-ouro-rgb, 255, 212, 71), 0.2);
	}

	.holonet-brasao {
		width: 56px;
		height: 56px;
		object-fit: contain;
		flex: none;
	}

	.holonet-codigo {
		font-family: var(--fonte-mono);
		font-size: 13px;
		font-weight: 700;
		letter-spacing: 0.16em;
		text-transform: uppercase;
		color: var(--hall-acento, #ff334b);
		margin-bottom: 4px;
	}

	.holonet-titulo {
		font-family: var(--fonte-titulo);
		font-size: 36px;
		font-weight: 800;
		color: var(--hall-ouro, #ffd447);
	}

	.holonet-frase {
		font-family: var(--fonte-titulo);
		font-size: 19px;
		font-style: italic;
		color: var(--hall-brilho, #fff4d4);
		margin-bottom: 16px;
	}

	.holonet-corpo {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.holonet-paragrafo {
		font-size: 21px;
		line-height: 1.5;
		color: #f4eeee;
		animation: surgir 0.75s ease-out both;
	}

	/* ---- Anúncio geral de todas as categorias ---- */
	.anuncio-categorias {
		position: absolute;
		inset: 0;
		z-index: 4;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 22px;
		padding: 132px 88px 66px;
		box-sizing: border-box;
		perspective: 1200px;
	}

	.cena.star-wars .anuncio-categorias {
		padding-top: 94px;
	}

	.anuncio-cabeca {
		text-align: center;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
	}

	.anuncio-eyebrow {
		font-family: var(--fonte-titulo);
		font-size: 15px;
		font-weight: 700;
		letter-spacing: 0.2em;
		text-transform: uppercase;
		color: var(--hall-brilho, #fff4d4);
		text-shadow: 0 0 14px rgba(var(--hall-acento-rgb, 255, 51, 75), 0.75);
		animation: surgir-suave 0.9s cubic-bezier(0.22, 1, 0.36, 1) 0.22s both;
	}

	.anuncio-titulo {
		font-family: var(--fonte-titulo);
		font-size: 56px;
		font-weight: 800;
		line-height: 1.06;
		animation: surgir-suave 1s cubic-bezier(0.22, 1, 0.36, 1) 0.42s both;
	}

	.anuncio-divisor {
		display: block;
		width: 220px;
		height: 1.5px;
		margin: 4px 0 2px;
		background: linear-gradient(
			90deg,
			transparent,
			rgba(var(--hall-ouro-rgb, 255, 212, 71), 0.82),
			rgba(var(--hall-acento-rgb, 255, 51, 75), 0.7),
			transparent
		);
		transform-origin: center;
		animation: abrir-divisor 0.9s cubic-bezier(0.22, 1, 0.36, 1) 0.58s both;
	}

	.anuncio-sub {
		font-size: 18px;
		color: #e6d5d8;
		opacity: 0.88;
		animation: surgir-suave 0.85s cubic-bezier(0.22, 1, 0.36, 1) 0.66s both;
	}

	.grade-cat-anuncio {
		list-style: none;
		margin: 0;
		padding: 0;
		width: 100%;
		max-width: 1080px;
		display: grid;
		grid-template-columns: repeat(var(--cols, 3), minmax(0, 1fr));
		gap: 14px;
	}

	.item-cat-anuncio {
		position: relative;
		overflow: hidden;
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 14px 16px;
		border-radius: 14px;
		border: 1px solid rgba(var(--hall-ouro-rgb, 255, 212, 71), 0.34);
		background: linear-gradient(
			145deg,
			rgba(var(--hall-fundo-2-rgb, 38, 9, 18), 0.86),
			rgba(var(--hall-fundo-1-rgb, 12, 4, 7), 0.92)
		);
		box-shadow:
			0 14px 30px rgba(0, 0, 0, 0.52),
			inset 0 1px 0 rgba(var(--hall-brilho-rgb, 255, 244, 212), 0.16);
		animation: surgir-suave 0.92s cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	.item-cat-anuncio::after {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(
			108deg,
			transparent 24%,
			rgba(var(--hall-brilho-rgb, 255, 244, 212), 0.24) 48%,
			rgba(var(--hall-ouro-rgb, 255, 212, 71), 0.14) 56%,
			transparent 76%
		);
		transform: translateX(-130%);
		pointer-events: none;
		animation: brilho-cat-varrer 1.05s cubic-bezier(0.22, 1, 0.36, 1) var(--atraso-brilho-cat, 1.4s)
			both;
	}

	.cena.calmo .item-cat-anuncio::after {
		display: none;
	}

	.cena.com-gsap:not(.calmo) .item-cat-anuncio {
		animation: none;
		opacity: 0;
		visibility: hidden;
	}

	.cat-num {
		font-family: var(--fonte-mono);
		font-size: 13px;
		font-weight: 700;
		color: var(--hall-acento, #ff334b);
		flex: none;
		opacity: 0.92;
	}

	.cat-icone {
		width: 42px;
		height: 42px;
		object-fit: contain;
		flex: none;
		filter: drop-shadow(0 0 10px rgba(var(--hall-ouro-rgb, 255, 212, 71), 0.4));
	}

	.cat-nome {
		font-family: var(--fonte-titulo);
		font-size: 20px;
		font-weight: 700;
		line-height: 1.18;
		color: var(--hall-brilho, #fff4d4);
		overflow-wrap: anywhere;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}

	.anuncio-categorias.compacta .anuncio-titulo {
		font-size: 46px;
	}

	.anuncio-categorias.compacta .grade-cat-anuncio {
		gap: 10px;
	}

	.anuncio-categorias.compacta .item-cat-anuncio {
		padding: 10px 12px;
		gap: 9px;
	}

	.anuncio-categorias.compacta .cat-icone {
		width: 34px;
		height: 34px;
	}

	.anuncio-categorias.compacta .cat-nome {
		font-size: 16px;
	}

	.cat-textos {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	/* Fora da grade densa: o título temático pequeno, acima do nome. */
	.cat-tema {
		font-size: 12px;
		font-weight: 700;
		line-height: 1.2;
		color: var(--hall-ouro, #f2c14e);
		overflow-wrap: anywhere;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}

	.anuncio-categorias.compacta .cat-tema {
		font-size: 11px;
	}

	/* Com seis fileiras (até 30 categorias), o cabeçalho subiria até a franja do bandô (y 145). */
	.anuncio-categorias.densa {
		padding-top: 150px;
	}

	.anuncio-categorias.densa .item-cat-anuncio {
		padding: 8px 10px;
		gap: 8px;
	}

	.anuncio-categorias.densa .cat-icone {
		width: 26px;
		height: 26px;
	}

	.anuncio-categorias.densa .cat-nome {
		font-size: 14px;
	}

	@keyframes surgir-suave {
		from {
			opacity: 0;
			transform: translateY(22px) scale(0.95);
			filter: blur(5px);
		}
		to {
			opacity: 1;
			transform: none;
			filter: blur(0);
		}
	}

	@keyframes brilho-cat-varrer {
		0% {
			transform: translateX(-130%);
			opacity: 0;
		}
		25% {
			opacity: 1;
		}
		100% {
			transform: translateX(135%);
			opacity: 0;
		}
	}

	@keyframes abrir-divisor {
		from {
			opacity: 0;
			transform: scaleX(0);
		}
		to {
			opacity: 1;
			transform: scaleX(1);
		}
	}

	@keyframes intro-frase {
		0% {
			opacity: 0;
			transform: translateY(-46%);
		}
		18%,
		78% {
			opacity: 1;
			transform: translateY(-50%);
		}
		100% {
			opacity: 0;
			transform: translateY(-52%);
		}
	}

	@keyframes intro-logo-recuar {
		0% {
			opacity: 0;
			transform: scale(1.35);
		}
		15% {
			opacity: 1;
			transform: scale(1.12);
		}
		80% {
			opacity: 0.9;
			transform: scale(0.32);
		}
		100% {
			opacity: 0;
			transform: scale(0.12);
		}
	}

	@keyframes subir-crawl {
		0% {
			transform: rotateX(24deg) translateY(720px);
			opacity: 1;
		}
		92% {
			opacity: 1;
		}
		100% {
			transform: rotateX(24deg) translateY(-1450px);
			opacity: 0;
		}
	}

	.flash-card {
		position: absolute;
		inset: 0;
		background: #ffffff;
		opacity: 0;
		animation: flash 0.8s ease-out both;
	}

	.entra {
		animation: entrar 0.8s cubic-bezier(0.2, 0.9, 0.3, 1.2) both;
	}

	.pulsa {
		animation: batida 0.9s ease-in-out infinite;
	}

	.vence {
		z-index: 4;
		transform: translateY(-8px) scale(1.18);
		box-shadow:
			0 26px 64px rgba(0, 0, 0, 0.74),
			0 0 calc(54px * var(--hall-bloom, 1)) rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.56),
			0 0 0 2px rgba(var(--hall-brilho-rgb, 255, 241, 184), 0.65);
		animation: da-origem calc(0.85s / var(--hall-velocidade, 1))
			var(--hall-ease, cubic-bezier(0.22, 1.12, 0.36, 1)) 0.3s both;
	}

	.vence.unico {
		animation: revelar-unico calc(0.85s / var(--hall-velocidade, 1))
			var(--hall-ease, cubic-bezier(0.22, 1.12, 0.36, 1)) 0.3s both;
	}

	.vence.multi-vencedor.unico {
		animation: revelar-multi calc(0.85s / var(--hall-velocidade, 1))
			var(--hall-ease, cubic-bezier(0.22, 1.12, 0.36, 1)) both;
	}

	.onda-revelacao {
		position: absolute;
		left: 640px;
		top: 356px;
		z-index: 3;
		width: 240px;
		height: 240px;
		margin: -120px 0 0 -120px;
		border-radius: 50%;
		border: 3px solid rgba(var(--hall-brilho-rgb, 255, 241, 184), 0.85);
		box-shadow: 0 0 36px rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.58);
		opacity: 0;
		pointer-events: none;
		animation: expandir-onda 1.15s var(--hall-ease, var(--ease-saida)) 0.32s both;
	}

	.estrela-vencedor {
		position: absolute;
		z-index: 5;
		opacity: 0;
		pointer-events: none;
		filter: drop-shadow(0 0 8px rgba(255, 241, 184, 0.8));
		animation: cintilar-estrela 2.4s ease-in-out infinite;
	}

	.sai {
		transform: scale(0.92);
		opacity: 0;
		animation: sair 0.9s cubic-bezier(0.3, 1.2, 0.4, 1) 0.35s both;
	}

	/* Ensaio sem vencedor: os indicados ficam, apagados. */
	.apaga {
		transform: scale(0.92);
		opacity: 0.45;
		animation: sair 0.9s ease-out both;
	}

	.foco {
		position: absolute;
		left: 0;
		top: 0;
		z-index: 4;
		width: 1776px;
		height: 900px;
		pointer-events: none;
		background: radial-gradient(
			circle 190px at 888px 480px,
			rgba(6, 2, 3, 0) 0,
			rgba(6, 2, 3, 0) 120px,
			rgba(6, 2, 3, 0.86) 190px
		);
	}

	.foco.pequeno {
		background: radial-gradient(
			circle 125px at 888px 480px,
			rgba(6, 2, 3, 0) 0,
			rgba(6, 2, 3, 0) 80px,
			rgba(6, 2, 3, 0.86) 125px
		);
	}

	.raios {
		position: absolute;
		left: 260px;
		top: -19px;
		z-index: 3;
		width: 760px;
		height: 760px;
		border-radius: 50%;
		background: repeating-conic-gradient(
			from 0deg,
			rgba(var(--hall-ouro-rgb, 242, 193, 78), calc(0.3 * var(--hall-bloom, 1))) 0deg 6deg,
			rgba(var(--hall-ouro-rgb, 242, 193, 78), 0) 6deg 18deg
		);
		-webkit-mask-image: radial-gradient(circle, #000 0, #000 28%, transparent 68%);
		mask-image: radial-gradient(circle, #000 0, #000 28%, transparent 68%);
		animation:
			girar-raios calc(26s / var(--hall-vel-luzes, 1)) linear infinite,
			aparecer 1s ease-out 0.7s both;
	}

	.brilho-piso {
		position: absolute;
		left: 390px;
		top: 548px;
		z-index: 2;
		width: 500px;
		height: 130px;
		border-radius: 50%;
		background: radial-gradient(
			ellipse at center,
			rgba(var(--hall-luz-rgb, 255, 224, 170), calc(0.32 * var(--hall-holofotes, 1))),
			rgba(var(--hall-luz-rgb, 255, 224, 170), 0) 70%
		);
		opacity: 0.45;
		animation: aparecer 1s ease-out 0.3s both;
	}

	.clarao {
		position: absolute;
		inset: 0;
		z-index: 5;
		background: var(--hall-brilho, #fff1b8);
		opacity: 0;
		pointer-events: none;
		animation: flash 0.9s ease-out 0.3s both;
	}

	.nome-vencedor {
		position: absolute;
		left: 40px;
		right: 40px;
		top: 548px;
		z-index: 5;
		text-align: center;
		animation: surgir 0.7s cubic-bezier(0.2, 0.9, 0.3, 1.2) 1.1s both;
	}

	.nome-vencedor.multi-linhas {
		top: 586px;
	}

	.sem-vencedor {
		position: absolute;
		left: 0;
		right: 0;
		top: 560px;
		z-index: 5;
		text-align: center;
		font-size: 32px;
		font-weight: 600;
		color: #f4eeee;
		animation: surgir 0.7s ease-out 0.4s both;
	}

	.confete {
		position: absolute;
		top: 0;
		z-index: 5;
		border-radius: 2px;
		opacity: 0;
		animation-name: chuva-a;
		animation-timing-function: linear;
		animation-iteration-count: infinite;
	}

	.confete.b {
		animation-name: chuva-b;
	}

	/* ---- A águia ---- */
	.voo-abertura,
	.pena-solta,
	.aguia-vencedor,
	.pena-vencedor,
	.voo-encerramento {
		position: absolute;
		height: auto;
		max-width: none;
		pointer-events: none;
	}

	/* Por cima da cortina fechada e por trás do título (9) e do bandô (8, depois no palco). */
	.voo-abertura {
		left: 0;
		top: 0;
		z-index: 8;
		width: 380px;
		opacity: 0;
		animation: mergulho 1.5s cubic-bezier(0.45, 0.05, 0.55, 1) 0.1s both;
	}

	.pena-solta {
		z-index: 8;
		width: 20px;
		opacity: 0;
		animation: pena-cai 2.6s ease-in both;
	}

	/* Do lado direito do card do vencedor (que cresce até 758px), abaixo do título (188px). */
	.aguia-vencedor {
		left: 716px;
		top: 196px;
		z-index: 3;
		width: 210px;
		animation: pousar 1s cubic-bezier(0.2, 0.8, 0.3, 1) 1.05s both;
	}

	.pena-vencedor {
		top: -70px;
		z-index: 5;
		opacity: 0;
		animation-name: pena-chove;
		animation-timing-function: linear;
		animation-iteration-count: infinite;
	}

	/* Como na abertura, por cima da cortina fechada e atrás do bandô; termina no pouso. */
	.voo-encerramento {
		left: 0;
		top: 0;
		z-index: 8;
		width: 380px;
		opacity: 0;
		animation: mergulho-encerramento 1.3s cubic-bezier(0.45, 0.05, 0.55, 1) 0.1s both;
	}

	@keyframes mergulho {
		0% {
			opacity: 0;
			transform: translate(1180px, -360px) rotate(10deg) scale(0.55);
		}
		15%,
		80% {
			opacity: 1;
		}
		100% {
			opacity: 0;
			transform: translate(-420px, 620px) rotate(-8deg) scale(1.15);
		}
	}

	@keyframes pena-cai {
		0% {
			opacity: 0;
			transform: translate(0, 0) rotate(0deg);
		}
		12% {
			opacity: 0.9;
		}
		100% {
			opacity: 0;
			transform: translate(-60px, 260px) rotate(var(--giro));
		}
	}

	@keyframes pousar {
		0% {
			opacity: 0;
			transform: translate(460px, -330px) rotate(16deg) scale(0.6);
		}
		25% {
			opacity: 1;
		}
		75% {
			transform: translate(-6px, 8px) rotate(-3deg) scale(1.02);
		}
		100% {
			transform: none;
		}
	}

	@keyframes pena-chove {
		0% {
			opacity: 0;
			transform: translate(0, 0) rotate(0deg);
		}
		8%,
		88% {
			opacity: 0.95;
		}
		50% {
			transform: translate(34px, 400px) rotate(calc(var(--giro) * 0.5));
		}
		100% {
			opacity: 0;
			transform: translate(-20px, 820px) rotate(var(--giro));
		}
	}

	/* O centro da imagem (380 × 398) termina no centro do pouso: x 640, y 262. */
	@keyframes mergulho-encerramento {
		0% {
			opacity: 0;
			transform: translate(1180px, -360px) rotate(12deg) scale(0.55);
		}
		15%,
		75% {
			opacity: 1;
		}
		100% {
			opacity: 0;
			transform: translate(450px, 63px) rotate(-4deg) scale(0.8);
		}
	}

	@keyframes pousar-encerramento {
		0% {
			opacity: 0;
			transform: translateY(-36px) scale(0.86);
		}
		60% {
			opacity: 1;
			transform: translateY(6px) scale(1.02);
		}
		100% {
			transform: none;
		}
	}

	@keyframes brasao-chega {
		from {
			opacity: 0;
			transform: translateY(10px) scale(0.7);
		}
	}

	@keyframes surgir {
		from {
			opacity: 0;
			transform: translateY(16px);
		}
	}

	@keyframes aparecer {
		from {
			opacity: 0;
		}
	}

	@keyframes entrar {
		from {
			opacity: 0;
			transform: translateY(-70px) scale(0.9);
		}
		60% {
			opacity: 1;
			transform: translateY(8px) scale(1.02);
		}
	}

	@keyframes brotar {
		from {
			opacity: 0;
			transform: scale(0.3) rotate(-30deg);
		}
		70% {
			opacity: 1;
			transform: scale(1.08) rotate(4deg);
		}
	}

	@keyframes flash {
		from {
			opacity: 0.95;
		}
		to {
			opacity: 0;
		}
	}

	@keyframes batida {
		0%,
		100% {
			transform: scale(1);
		}
		50% {
			transform: scale(1.035);
		}
	}

	@keyframes subir-feixe {
		0% {
			opacity: 0;
			transform: translateY(150px) scaleY(0.25);
		}
		35% {
			opacity: 1;
		}
		100% {
			opacity: 0;
			transform: translateY(-20px) scaleY(1.1);
		}
	}

	@keyframes explodir-ignicao {
		0% {
			opacity: 0;
			transform: scale(0.35);
		}
		28% {
			opacity: 1;
		}
		100% {
			opacity: 0;
			transform: scale(1.75);
		}
	}

	@keyframes acender-palavra {
		0% {
			opacity: 0.24;
			color: #b7959a;
			transform: translateY(4px);
		}
		100% {
			opacity: 1;
			color: #fff1b8;
			text-shadow: 0 0 18px rgba(242, 193, 78, 0.55);
			transform: none;
		}
	}

	@keyframes da-origem {
		from {
			transform: var(--de);
		}
	}

	@keyframes sair {
		from {
			transform: none;
			opacity: 1;
		}
	}

	@keyframes revelar-unico {
		from {
			opacity: 0;
			transform: scale(0.6);
		}
		60% {
			opacity: 1;
			transform: translateY(-8px) scale(1.24);
		}
	}

	@keyframes revelar-multi {
		from {
			opacity: 0;
			transform: translateY(24px) scale(0.72);
		}
		65% {
			opacity: 1;
			transform: translateY(-6px) scale(1.04);
		}
	}

	@keyframes girar-raios {
		to {
			transform: rotate(360deg);
		}
	}

	@keyframes chuva-a {
		from {
			opacity: 1;
			transform: translate(0, -40px) rotate(0);
		}
		50% {
			transform: translate(18px, 360px) rotate(360deg);
		}
		to {
			opacity: 1;
			transform: translate(-10px, 780px) rotate(720deg);
		}
	}

	@keyframes pulsar-halo {
		0%,
		100% {
			transform: scale(0.95);
			opacity: 0.78;
		}
		50% {
			transform: scale(1.07);
			opacity: 1;
		}
	}

	@keyframes brotar-anel {
		from {
			opacity: 0;
			transform: scale(0.62);
		}
		to {
			opacity: 1;
			transform: scale(1);
		}
	}

	@keyframes expandir-onda {
		0% {
			opacity: 0.92;
			transform: scale(0.55);
		}
		100% {
			opacity: 0;
			transform: scale(3.2);
		}
	}

	@keyframes cintilar-estrela {
		0%,
		100% {
			opacity: 0;
			transform: scale(0.3) rotate(0deg);
		}
		50% {
			opacity: 1;
			transform: scale(1.1) rotate(90deg);
		}
	}

	@keyframes chuva-b {
		from {
			opacity: 1;
			transform: translate(0, -40px) rotate(0);
		}
		50% {
			transform: translate(-18px, 360px) rotate(-360deg);
		}
		to {
			opacity: 1;
			transform: translate(10px, 780px) rotate(-720deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.palavra-suspense {
			opacity: 1;
			color: #fff1b8;
			animation: none;
		}

		.feixe-ignicao,
		.clarao-ignicao {
			display: none;
		}
	}
</style>
