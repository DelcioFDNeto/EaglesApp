<script lang="ts">
	import { afterNavigate, goto, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount, tick, type Snippet } from 'svelte';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import Abas, { type ItemAba } from '$ui/Abas.svelte';
	import AvatarFoto from '$ui/AvatarFoto.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Icone from '$ui/Icone.svelte';
	import VistoDesenhado from '$ui/VistoDesenhado.svelte';
	import { abrirOuBaixar, baixar } from '$lib/abrir-arquivo';
	import { api, buscarBlobUrl } from '$lib/api';
	import { linkDoEvento } from '$lib/endereco';
	import { abaAberta, chegouAHora, type AbaDoEncontro } from '$lib/eventos/abas-do-encontro';
	import { comparecimento } from '$lib/eventos/comparecimento';
	import { extrairCodigoCheckin, gerarSvgQr } from '$lib/eventos/qrcode';
	import { LIMITE_ARQUIVO, reduzirFoto } from '$lib/imagem';
	import { ordemDosPedidos } from '$lib/ordem-dos-pedidos';
	import { toasts } from '$lib/toasts.svelte';
	import { emblemas } from '$lib/emblemas/estado.svelte';
	import { opcaoConfirma } from '$shared/rsvp';
	import type { CategoriaDoEvento } from '$shared/categorias';
	import AviseOGrupo from '$lib/eventos/AviseOGrupo.svelte';
	import CategoriasDoEncontro from '$lib/eventos/CategoriasDoEncontro.svelte';
	import ChipDaEscala from '$lib/eventos/ChipDaEscala.svelte';
	import ConviteDoEvento from '$lib/eventos/ConviteDoEvento.svelte';
	import MomentosDoEvento from '$lib/eventos/MomentosDoEvento.svelte';
	import QuemFaltaResponder from '$lib/eventos/QuemFaltaResponder.svelte';
	import RespostaDaEscala from '$lib/eventos/RespostaDaEscala.svelte';
	import OfertaDoApp from '$lib/alertas/OfertaDoApp.svelte';
	import { aoMudar } from '$lib/mudancas';
	import { sessao } from '$lib/sessao.svelte';
	import type { MudancaDoEncontro, PessoaSemResposta } from '$shared/recados-do-encontro';
	import { linhasDaEscala, type MinhaFuncao } from '$shared/escala';
	import { linkWhatsapp } from '$shared/whatsapp';
	import { urlAbrirNoMapa } from '$shared/local-evento';
	import { gerarArquivoIcs, nomeArquivoIcs, urlGoogleAgenda } from '$shared/calendario-ics';

	interface BarcodeDetectorResultado {
		rawValue?: string;
	}
	interface BarcodeDetectorInstancia {
		detect(fonte: HTMLVideoElement): Promise<BarcodeDetectorResultado[]>;
	}
	interface BarcodeDetectorCtor {
		new (opcoes?: { formats?: string[] }): BarcodeDetectorInstancia;
		getSupportedFormats?: () => Promise<string[]>;
	}

	type MeuCheckin = {
		id: string;
		status: string;
		metodo: string;
		registradoEm?: string;
	};

	type QrAtivo = {
		qrCode: string;
		expiresAt: string;
		isActive: boolean;
	};

	type AnexoEvento = {
		id: string;
		fileAssetId: string;
		titulo: string;
		url: string;
		filename: string;
		mimeType: string;
		sizeBytes: number;
		criadoEm: string;
	};

	const MIMES_ANEXO = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

	let evento = $state<any>(null);
	/** A seção Convite: o botão do topo pede a ela para enviar. */
	let conviteEl = $state<ReturnType<typeof ConviteDoEvento>>();
	let inscricoes: any[] = $state([]);
	/** Só para quem organiza, e enquanto dá para responder; com a API antiga, não vem. */
	let semResposta = $state<PessoaSemResposta[] | null>(null);
	let presencas: any[] = $state([]);
	/** Chamada: integrantes do PG e quem respondeu, ainda sem registro. */
	let paraChamada: any[] = $state([]);
	// Chamada rápida (Onda 4): busca instantânea, filtro por subgrupo e o resto da equipe.
	let outrosDaEquipe: any[] = $state([]);
	let buscaChamada = $state('');
	let filtroGrupoChamada = $state('');
	const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
	const confere = (p: { nome: string }) =>
		!buscaChamada.trim() || semAcento(p.nome).includes(semAcento(buscaChamada.trim()));
	const gruposNaChamada = $derived(
		[
			...new Map(
				paraChamada.filter((p) => p.grupo).map((p) => [p.grupo.id, p.grupo.nome as string])
			).entries()
		].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
	);
	/** Quem está sendo gravado: a chamada anda rápido, e há mais de um ao mesmo tempo. */
	const salvandoPresencas = new SvelteSet<string>();
	/** Por que a presença da pessoa não foi gravada: fica ao lado dela até dar certo. */
	const errosPresenca = new SvelteMap<string, string>();
	const chamadaFiltrada = $derived(
		paraChamada.filter(
			(p) =>
				// Quem não foi gravado continua à vista, mesmo que a busca ou o subgrupo mude.
				errosPresenca.has(p.id) ||
				(confere(p) &&
					(!filtroGrupoChamada ||
						(filtroGrupoChamada === '__sem__' ? !p.grupo : p.grupo?.id === filtroGrupoChamada)))
		)
	);
	// Fora da lista: só aparece quando a busca tem ao menos 2 letras.
	const outrosFiltrados = $derived(
		outrosDaEquipe
			.filter((p) => errosPresenca.has(p.id) || (buscaChamada.trim().length >= 2 && confere(p)))
			.slice(0, 20)
	);
	/** Quem trocou de resposta (RN-12), para quem cuida do PG. */
	let mudancasDeResposta: any[] = $state([]);
	let escalas: any[] = $state([]);
	/** Categorias do encontro (PG): null quando o tipo do evento não tem categorias. */
	let categorias = $state<CategoriaDoEvento[] | null>(null);
	/** Itens da escala de responsabilidades que não são categorias deste tipo. */
	const escalasForaDasCategorias = $derived(
		categorias
			? escalas.filter(
					(e) => !categorias!.some((c) => c.responsabilidadeId === e.responsabilidadeId)
				)
			: escalas
	);
	let resumoPresenca = $state<any>(null);
	const taxaDeComparecimento = $derived(resumoPresenca && comparecimento(resumoPresenca));
	let permissoesEvento = $state({
		podeGerenciarEvento: false,
		podeRegistrarPresenca: false,
		podeVerRelatorio: false,
		podeGerenciarEscala: false,
		podeResponderPresenca: false
	});

	let carregando = $state(true);
	let salvandoRsvp = $state(false);
	let erroRsvp = $state<string | undefined>(undefined);
	let erro = $state<string | undefined>(undefined);
	let mensagem = $state<string | undefined>(undefined);
	let minhaInscricao = $state<any>(null);
	let minhasFuncoes = $state<MinhaFuncao[]>([]);
	/** Depois do "Vou" ou do "Posso", a hora em que um lembrete faz sentido. */
	let oferecendo = $state(false);
	let editandoRsvp = $state(false);
	/** Resposta salva nesta visita: o bloco faz o "pop" e o visto se desenha. */
	let recemConfirmada = $state(false);
	let selecionandoOpcao = $state('');
	let qtdConvidados = $state(0);
	let notasInscricao = $state('');

	// Cancelar / reativar (só quem gerencia o evento vê os botões; o servidor confere).
	let perguntando = $state<'cancelar' | 'reativar' | null>(null);
	let tituloPergunta = $state<HTMLElement | null>(null);
	let motivoCancelamento = $state('');
	let mudandoStatus = $state(false);
	type Alcance = 'ocorrencia' | 'futuras';
	// Série recorrente (Onda 4): muda só este ou este e os próximos.
	let alcance = $state<Alcance>('ocorrencia');
	/** Com as notificações ligadas, cancelar ou reativar avisa as pessoas. */
	let avisaMudancas = $state(false);
	/** A mudança que acabou de ser feita, aqui ou na edição: abre o recado do grupo. */
	let mudanca = $state<MudancaDoEncontro | null>(page.state.mudanca ?? null);
	// Vale para esta visita: voltar pelo histórico reabriria um recado que já pode estar velho.
	afterNavigate(() => {
		if (page.state.mudanca) replaceState('', {});
	});

	// Check-in opcional por QR Code (RN-14 / RN-29): só aparece quando a flag está ligada.
	let checkinQrAtivo = $state(false);
	let iaAtiva = $state(false);
	let menuAgendaEl = $state<HTMLDetailsElement | undefined>(undefined);

	const linkMapaEvento = $derived(
		evento ? urlAbrirNoMapa(evento.location, evento.locationUrl) : null
	);

	/** Pede confirmação, não foi cancelado e ainda não terminou. */
	const recebeRespostas = $derived(
		Boolean(evento?.rsvpEnabled && evento.status !== 'cancelled' && !evento.encerrado)
	);

	/** Quem cuida de alguma parte do encontro vê a página em abas; para os outros, ela é uma só. */
	const lidera = $derived(
		permissoesEvento.podeGerenciarEvento ||
			permissoesEvento.podeGerenciarEscala ||
			permissoesEvento.podeRegistrarPresenca ||
			permissoesEvento.podeVerRelatorio
	);
	const mostraCheckin = $derived(
		checkinQrAtivo &&
			evento?.status !== 'cancelled' &&
			(permissoesEvento.podeRegistrarPresenca || permissoesEvento.podeResponderPresenca)
	);
	const mostraPresenca = $derived(permissoesEvento.podeVerRelatorio || presencas.length > 0);
	const abas = $derived<ItemAba<AbaDoEncontro>[]>([
		{ valor: 'encontro', rotulo: 'Encontro' },
		{ valor: 'escala', rotulo: 'Escala' },
		{ valor: 'respostas', rotulo: 'Respostas' },
		...(mostraCheckin || mostraPresenca ? [{ valor: 'chamada' as const, rotulo: 'Chamada' }] : [])
	]);
	/** Vale a hora em que a página abriu: a aba não muda sozinha debaixo do dedo. */
	const abertaEm = Date.now();
	const naHora = $derived(
		Boolean(evento) && evento.status !== 'cancelled' && chegouAHora(evento.startsAt, abertaEm)
	);
	const aba = $derived(
		abaAberta(page.url, {
			abas: abas.map((a) => a.valor),
			checkin: mostraCheckin,
			horaDaChamada: naHora && permissoesEvento.podeRegistrarPresenca
		})
	);

	/** A aba fica no endereço: recarregar e voltar abrem na mesma. */
	async function mostrarAba(nova: AbaDoEncontro) {
		if (!lidera || nova === aba) return;
		const url = new URL(page.url);
		url.searchParams.set('aba', nova);
		url.hash = '';
		await goto(url, { replaceState: true, keepFocus: true, noScroll: true });
	}

	const dadosAgenda = $derived.by(() => {
		if (!evento) return null;
		return {
			id: evento.id,
			titulo: evento.title,
			inicio: evento.startsAt,
			fim: evento.endsAt ?? null,
			local: evento.location ?? null,
			localUrl: evento.locationUrl ?? null,
			descricao: evento.description ?? null,
			urlEvento: linkDoEvento(evento.id)
		};
	});

	const linkGoogleAgenda = $derived(dadosAgenda ? urlGoogleAgenda(dadosAgenda) : null);

	function baixarIcs() {
		if (!dadosAgenda) return;
		const conteudo = gerarArquivoIcs(dadosAgenda);
		const blob = new Blob([conteudo], { type: 'text/calendar;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = nomeArquivoIcs(dadosAgenda.titulo);
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		if (menuAgendaEl) menuAgendaEl.open = false;
		toasts.sucesso('Arquivo de agenda (.ics) baixado.');
	}
	let meuCheckin = $state<MeuCheckin | null>(null);
	let qrAtivo = $state<QrAtivo | null>(null);
	let validadeMinutos = $state(120);
	let gerandoQr = $state(false);
	let erroCheckin = $state<string | undefined>(undefined);
	let mensagemCheckin = $state<string | undefined>(undefined);
	let codigoCopiado = $state(false);
	let codigoCheckin = $state('');
	let enviandoCheckin = $state(false);
	let suportaCameraQr = $state(false);
	let escaneandoCamera = $state(false);
	let videoEl = $state<HTMLVideoElement | null>(null);

	let cameraStream: MediaStream | null = null;
	let timerScan: ReturnType<typeof setTimeout> | null = null;
	let timerCopiado: ReturnType<typeof setTimeout> | null = null;

	// Anexos do evento (§8): PDF e imagens até 3 MB.
	let anexos = $state<AnexoEvento[]>([]);
	let tituloAnexo = $state('');
	let arquivoAnexo = $state<File | null>(null);
	let inputAnexoEl = $state<HTMLInputElement | null>(null);
	let enviandoAnexo = $state(false);
	let tituloAnexos = $state<HTMLElement | null>(null);
	let anexoParaRemover = $state<AnexoEvento | null>(null);
	let confirmandoRemocao = $state(false);
	let removendoAnexo = $state(false);
	let erroRemocao = $state<string | undefined>(undefined);
	let abrindoAnexoId = $state<string | null>(null);
	let erroAnexo = $state<string | undefined>(undefined);
	let mensagemAnexo = $state<string | undefined>(undefined);
	let blobUrlsAbertas: string[] = [];

	const OPCOES_VALIDADE_QR = [
		{ minutos: 30, rotulo: '30 minutos' },
		{ minutos: 120, rotulo: '2 horas' },
		{ minutos: 240, rotulo: '4 horas' }
	] as const;

	let qrExpirado = $state(false);
	// O código vence com a página aberta. Com o celular bloqueado o relógio dela para: confere na
	// volta. Sem código, NaN: nunca vence.
	$effect(() => {
		const vence = qrAtivo ? Date.parse(qrAtivo.expiresAt) : NaN;
		const conferir = () => (qrExpirado = Date.now() >= vence);
		conferir();
		const relogio = setTimeout(conferir, vence - Date.now() + 1000);
		document.addEventListener('visibilitychange', conferir);
		return () => {
			clearTimeout(relogio);
			document.removeEventListener('visibilitychange', conferir);
		};
	});

	function conteudoQrCode(codigo: string): string {
		if (evento?.id) {
			const link = `${linkDoEvento(evento.id)}?checkin=${encodeURIComponent(codigo)}`;
			if (new TextEncoder().encode(link).length <= 250) {
				return link;
			}
		}
		return codigo;
	}

	const qrSvg = $derived.by(() => {
		if (!qrAtivo) return '';
		try {
			return gerarSvgQr(conteudoQrCode(qrAtivo.qrCode), 240);
		} catch {
			return gerarSvgQr(qrAtivo.qrCode, 240);
		}
	});

	const STATUS_EVENTO: Record<string, string> = {
		scheduled: 'Agendado',
		ongoing: 'Em andamento',
		completed: 'Concluído',
		cancelled: 'Cancelado'
	};

	/** Passou e ninguém mudou o status: já aconteceu, não está mais "Agendado". */
	const statusExibido = $derived(
		evento?.status === 'scheduled' && evento.encerrado ? 'completed' : evento?.status
	);

	const STATUS_PRESENCA: Record<string, string> = {
		present: 'Presente',
		absent: 'Ausente',
		late: 'Atrasado'
	};

	const METODO_PRESENCA: Record<string, string> = {
		manual: 'Manual',
		qr_code: 'QR Code',
		self: 'Pelo app'
	};

	async function carregarEvento() {
		const eventoId = page.params.id ?? '';
		if (!eventoId) {
			erro = 'Evento não identificado.';
			carregando = false;
			return;
		}

		carregando = true;
		erro = undefined;
		const vale = pedirRespostas();
		try {
			const res = await api.get(`/api/eventos/${eventoId}`);
			if (res.ok) {
				const data = await res.json();
				evento = data.evento;
				if (vale()) mostrarRespostas(data);
				checkinQrAtivo = Boolean(data.checkinQrAtivo);
				iaAtiva = Boolean(data.iaAtiva);
				avisaMudancas = Boolean(data.avisaMudancas);
				meuCheckin = data.meuCheckin ?? null;
				if (data.permissoesEvento) {
					permissoesEvento = data.permissoesEvento;
				}
			} else {
				const data = await res.json().catch(() => ({}));
				erro = data.erro ?? 'Não foi possível carregar o evento.';
			}
		} catch (e: any) {
			erro =
				e.message === 'sem_conexao'
					? 'Você está offline. Os dados do evento podem estar desatualizados.'
					: 'Erro ao carregar o evento.';
		}

		await Promise.allSettled([
			carregarPresencas(eventoId),
			carregarEscalas(eventoId),
			carregarAnexos(eventoId),
			checkinQrAtivo && evento?.status !== 'cancelled' && permissoesEvento.podeRegistrarPresenca
				? carregarQrAtivo(eventoId)
				: Promise.resolve()
		]);

		carregando = false;
	}

	const pedirEscalas = ordemDosPedidos();
	async function carregarEscalas(eventoId: string) {
		const vale = pedirEscalas();
		const res = await api.get(`/api/escalas?eventoId=${encodeURIComponent(eventoId)}`);
		if (!res.ok) return;
		const data = await res.json();
		if (vale()) escalas = (data.escalas ?? []).filter((e: any) => e.status !== 'trocada');
	}

	const pedirRespostas = ordemDosPedidos();

	/** Quem respondeu e quem faz o quê. */
	function mostrarRespostas(data: any) {
		categorias = data.categorias ?? null;
		inscricoes = data.inscricoes ?? [];
		semResposta = data.semResposta ?? null;
		minhasFuncoes = data.minhasFuncoes ?? [];
		// A mesma resposta de antes não apaga o que a pessoa está escrevendo no formulário.
		if (minhaInscricao?.updatedAt === data.minhaInscricao?.updatedAt) return;
		minhaInscricao = data.minhaInscricao ?? null;
		selecionandoOpcao = minhaInscricao?.option ?? '';
		qtdConvidados = minhaInscricao?.guests ?? 0;
		notasInscricao = minhaInscricao?.notes ?? '';
		editandoRsvp = false;
	}

	/** Só respostas, escala e o número do menu, sem recarregar a página. */
	async function recarregarRespostas() {
		if (!evento) return;
		void sessao.atualizar();
		const vale = pedirRespostas();
		// Sem conexão, fica o que já está na tela.
		await Promise.allSettled([
			api.get(`/api/eventos/${evento.id}`).then(async (res) => {
				if (!res.ok) return;
				const data = await res.json();
				if (vale()) mostrarRespostas(data);
			}),
			carregarEscalas(evento.id)
		]);
	}

	/** A pessoa respondeu por uma função dela: o nome dela na escala muda junto. */
	function guardarFuncao(funcao: MinhaFuncao) {
		minhasFuncoes = minhasFuncoes.map((f) => (f.escalaId === funcao.escalaId ? funcao : f));
		if (funcao.situacao === 'pode') oferecendo = true;
		void recarregarRespostas();
	}

	async function carregarQrAtivo(eventoId = evento?.id) {
		if (!eventoId) return;
		try {
			const res = await api.get(`/api/eventos/${eventoId}/checkin`);
			if (res.ok) {
				const data = await res.json();
				qrAtivo = {
					qrCode: data.qrCode,
					expiresAt: data.expiresAt,
					isActive: Boolean(data.isActive)
				};
			} else if (res.status === 404) {
				qrAtivo = null;
			}
		} catch {
			// Offline ou indisponível: mantém o estado atual sem bloquear o evento.
		}
	}

	async function gerarQrCode() {
		if (!evento?.id) return;
		gerandoQr = true;
		erroCheckin = undefined;
		mensagemCheckin = undefined;
		codigoCopiado = false;
		try {
			const res = await api.post(`/api/eventos/${evento.id}/checkin`, {
				expiresInMinutes: validadeMinutos
			});
			const data = await res.json().catch(() => ({}));
			if (res.ok) {
				qrAtivo = {
					qrCode: data.qrCode,
					expiresAt: data.expiresAt,
					isActive: Boolean(data.isActive)
				};
				mensagemCheckin = 'QR Code pronto para uso.';
			} else {
				erroCheckin = data.erro ?? 'Não foi possível gerar o QR Code.';
			}
		} catch {
			erroCheckin = 'Sem conexão. Não foi possível gerar o QR Code.';
		} finally {
			gerandoQr = false;
		}
	}

	async function copiarCodigoQr() {
		if (!qrAtivo?.qrCode) return;
		erroCheckin = undefined;
		try {
			await navigator.clipboard.writeText(qrAtivo.qrCode);
			codigoCopiado = true;
			toasts.sucesso('Código copiado.');
			if (timerCopiado) clearTimeout(timerCopiado);
			timerCopiado = setTimeout(() => {
				codigoCopiado = false;
			}, 2500);
		} catch {
			erroCheckin = 'Não foi possível copiar automaticamente. Selecione o código abaixo.';
		}
	}

	function pararCamera() {
		if (timerScan) {
			clearTimeout(timerScan);
			timerScan = null;
		}
		if (cameraStream) {
			for (const track of cameraStream.getTracks()) {
				track.stop();
			}
			cameraStream = null;
		}
		if (videoEl) {
			videoEl.srcObject = null;
		}
		escaneandoCamera = false;
	}

	async function iniciarCamera() {
		if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
		const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor })
			.BarcodeDetector;
		if (!Detector) return;

		erroCheckin = undefined;
		mensagemCheckin = undefined;
		escaneandoCamera = true;
		await tick();

		try {
			const stream = await navigator.mediaDevices.getUserMedia({
				video: { facingMode: { ideal: 'environment' } },
				audio: false
			});

			// Usuário pode ter fechado a câmera enquanto a permissão estava aberta.
			if (!escaneandoCamera) {
				for (const track of stream.getTracks()) track.stop();
				return;
			}

			cameraStream = stream;
			if (videoEl) {
				videoEl.srcObject = stream;
				await videoEl.play();
			}

			const detector = new Detector({ formats: ['qr_code'] });

			const lerQuadro = async () => {
				if (!escaneandoCamera || !videoEl) return;
				try {
					if (videoEl.readyState >= 2) {
						const achados = await detector.detect(videoEl);
						const valor = achados[0]?.rawValue;
						if (valor) {
							pararCamera();
							const codigo = extrairCodigoCheckin(valor);
							codigoCheckin = codigo;
							await confirmarCheckin(codigo);
							return;
						}
					}
				} catch {
					// Quadro inválido ou câmera reiniciando; tenta o próximo.
				}
				if (escaneandoCamera) {
					timerScan = setTimeout(lerQuadro, 220);
				}
			};

			timerScan = setTimeout(lerQuadro, 250);
		} catch {
			pararCamera();
			erroCheckin =
				'Não foi possível abrir a câmera. Verifique a permissão ou digite o código abaixo.';
		}
	}

	async function confirmarCheckin(entrada = codigoCheckin) {
		if (!evento?.id) return;
		const codigo = extrairCodigoCheckin(entrada);
		if (!codigo) {
			erroCheckin = 'Informe o código de check-in do encontro.';
			return;
		}

		enviandoCheckin = true;
		erroCheckin = undefined;
		mensagemCheckin = undefined;
		try {
			const res = await api.post(`/api/eventos/${evento.id}/checkin-scan`, {
				qrCode: codigo
			});
			const data = await res.json().catch(() => ({}));
			if (res.ok) {
				meuCheckin = {
					id: 'self',
					status: 'present',
					metodo: 'qr_code',
					registradoEm: new Date().toISOString()
				};
				mensagemCheckin = data.mensagem ?? 'Check-in realizado com sucesso.';
				codigoCheckin = '';
				await carregarPresencas();
			} else {
				erroCheckin = data.erro ?? 'Não foi possível confirmar o check-in.';
			}
		} catch {
			erroCheckin = 'Sem conexão. Tente novamente ou avise quem está fazendo a chamada.';
		} finally {
			enviandoCheckin = false;
		}
	}

	/** Carrega a lista de anexos do evento. */
	async function carregarAnexos(eventoId = evento?.id) {
		if (!eventoId) return;
		try {
			const res = await api.get(`/api/eventos/${eventoId}/anexos`);
			if (res.ok) {
				const data = await res.json();
				anexos = data.anexos ?? [];
			}
		} catch {
			// Offline ou indisponível: mantém o estado atual sem bloquear o evento.
		}
	}

	async function selecionarArquivoAnexo(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const selecionado = input.files?.[0] ?? null;
		erroAnexo = undefined;
		mensagemAnexo = undefined;
		arquivoAnexo = null;

		if (!selecionado) return;
		if (selecionado.size === 0) {
			erroAnexo = 'O arquivo selecionado está vazio.';
			input.value = '';
			return;
		}
		if (selecionado.type && !MIMES_ANEXO.includes(selecionado.type)) {
			erroAnexo = 'Envie um PDF ou imagem (JPEG, PNG ou WebP).';
			input.value = '';
			return;
		}

		const pronto = await reduzirFoto(selecionado);
		// Escolheu outro arquivo enquanto este era reduzido.
		if (input.files?.[0] !== selecionado) return;
		if (pronto.size > LIMITE_ARQUIVO) {
			erroAnexo = 'O arquivo excede o limite máximo de 3 MB.';
			input.value = '';
			return;
		}

		arquivoAnexo = pronto;
	}

	async function enviarAnexo() {
		if (!evento?.id || !arquivoAnexo) return;
		enviandoAnexo = true;
		erroAnexo = undefined;
		mensagemAnexo = undefined;
		try {
			const formData = new FormData();
			formData.append('file', arquivoAnexo);
			if (tituloAnexo.trim()) {
				formData.append('titulo', tituloAnexo.trim());
			}

			const res = await api.upload(`/api/eventos/${evento.id}/anexos`, formData);
			const data = await res.json().catch(() => ({}));
			if (res.ok) {
				tituloAnexo = '';
				arquivoAnexo = null;
				if (inputAnexoEl) inputAnexoEl.value = '';
				mensagemAnexo = 'Anexo adicionado ao evento.';
				await carregarAnexos(evento.id);
			} else {
				erroAnexo = data.erro ?? 'Não foi possível enviar o anexo.';
			}
		} catch {
			erroAnexo = 'Sem conexão. Não foi possível enviar o anexo.';
		} finally {
			enviandoAnexo = false;
		}
	}

	async function abrirAnexo(anexo: AnexoEvento, forcarDownload = false) {
		abrindoAnexoId = anexo.id;
		erroAnexo = undefined;
		try {
			const blobUrl = await buscarBlobUrl(anexo.url);
			if (!blobUrl) {
				erroAnexo = 'Não foi possível carregar o anexo.';
				return;
			}
			if (forcarDownload) {
				baixar(blobUrl, anexo.filename);
				if (blobUrl.startsWith('blob:')) {
					setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
				}
				return;
			}

			if (blobUrl.startsWith('blob:')) {
				blobUrlsAbertas.push(blobUrl);
			}
			abrirOuBaixar(blobUrl, anexo.filename);
		} catch {
			erroAnexo = 'Sem conexão. Não foi possível baixar o anexo.';
		} finally {
			abrindoAnexoId = null;
		}
	}

	function pedirRemocao(anexo: AnexoEvento) {
		anexoParaRemover = anexo;
		erroRemocao = undefined;
		confirmandoRemocao = true;
	}

	async function removerAnexo() {
		const anexo = anexoParaRemover;
		if (!evento?.id || !anexo) return;
		removendoAnexo = true;
		erroRemocao = undefined;
		erroAnexo = undefined;
		mensagemAnexo = undefined;
		try {
			const res = await api.delete(`/api/eventos/${evento.id}/anexos/${anexo.id}`);
			const data = await res.json().catch(() => ({}));
			if (!res.ok) {
				erroRemocao = data.erro ?? 'Não foi possível remover o anexo.';
				return;
			}
			anexos = anexos.filter((a) => a.id !== anexo.id);
			mensagemAnexo = 'Anexo removido.';
			confirmandoRemocao = false;
			// O botão que abriu a pergunta saiu da tela.
			await tick();
			tituloAnexos?.focus();
		} catch {
			erroRemocao = 'Sem conexão. O anexo não foi removido.';
		} finally {
			removendoAnexo = false;
		}
	}

	function formatarTamanhoArquivo(bytes: number): string {
		if (bytes < 1024) return `${bytes} B`;
		if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
		return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
	}

	function rotuloTipoArquivo(mime: string): string {
		if (mime === 'application/pdf') return 'PDF';
		if (mime === 'image/jpeg') return 'JPEG';
		if (mime === 'image/png') return 'PNG';
		if (mime === 'image/webp') return 'WebP';
		return 'Arquivo';
	}

	const pedirPresencas = ordemDosPedidos();
	/** Só a presença: cada toque na chamada não recarrega o evento inteiro. */
	async function carregarPresencas(eventoId = evento?.id) {
		if (!eventoId) return;
		const vale = pedirPresencas();
		// Sem conexão, fica o que já está na tela.
		await Promise.allSettled([
			api.get(`/api/eventos/${eventoId}/presenca`).then(async (res) => {
				if (!res.ok) return;
				const d = await res.json();
				if (!vale()) return;
				presencas = d.presencas ?? [];
				paraChamada = d.paraChamada ?? [];
				outrosDaEquipe = d.outrosDaEquipe ?? [];
				resumoPresenca = d.resumo ?? null;
			}),
			permissoesEvento.podeVerRelatorio &&
				api.get(`/api/eventos/${eventoId}/relatorio-presenca`).then(async (res) => {
					if (!res.ok) return;
					const r = await res.json();
					if (vale()) mudancasDeResposta = r.mudancasDeResposta ?? [];
				})
		]);
	}

	onMount(() => {
		const checkinParam = page.url.searchParams.get('checkin');
		if (checkinParam) {
			codigoCheckin = extrairCodigoCheckin(checkinParam);
		}

		if (
			typeof window !== 'undefined' &&
			typeof navigator !== 'undefined' &&
			Boolean(navigator.mediaDevices?.getUserMedia) &&
			'BarcodeDetector' in window
		) {
			const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor })
				.BarcodeDetector;
			if (Detector?.getSupportedFormats) {
				Detector.getSupportedFormats()
					.then((formatos) => {
						suportaCameraQr = formatos.includes('qr_code');
					})
					.catch(() => {
						suportaCameraQr = true;
					});
			} else {
				suportaCameraQr = true;
			}
		}

		carregarEvento();
		const pararDeOuvir = aoMudar(() => {
			void recarregarRespostas();
			void carregarPresencas();
		});

		return () => {
			pararDeOuvir();
			pararCamera();
			if (timerCopiado) clearTimeout(timerCopiado);
			for (const url of blobUrlsAbertas) {
				URL.revokeObjectURL(url);
			}
			blobUrlsAbertas = [];
		};
	});

	async function fazerInscricao() {
		if (!selecionandoOpcao) {
			erroRsvp = 'Selecione uma opção de participação.';
			return;
		}
		salvandoRsvp = true;
		erroRsvp = undefined;
		mensagem = undefined;

		try {
			const res = await api.post(`/api/eventos/${evento?.id}/inscricoes`, {
				option: selecionandoOpcao,
				guests: selecionandoOpcao === 'convidado' ? qtdConvidados : 0,
				// Vazia também vai: é assim que se apaga a observação anterior.
				notes: notasInscricao.trim()
			});
			const data = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = 'Participação registrada.';
				toasts.sucesso('Participação registrada.');
				editandoRsvp = false;
				recemConfirmada = true;
				const escolhida = (evento?.rsvpOptions ?? []).find(
					(o: { key: string }) => o.key === selecionandoOpcao
				);
				const vai = Boolean(escolhida && opcaoConfirma(escolhida));
				emblemas.fez(vai ? 'presenca' : undefined);
				await carregarEvento();
				oferecendo = vai;
			} else {
				erroRsvp = data.erro ?? 'Não foi possível registrar sua participação.';
			}
		} catch {
			erroRsvp = 'Sem conexão. Sua participação não foi registrada.';
		} finally {
			salvandoRsvp = false;
		}
	}

	/**
	 * Grava a mudança de uma pessoa na chamada. Gravou: ela sai da lista na hora, sem esperar a
	 * lista nova. Não gravou: o motivo fica ao lado dela.
	 */
	async function gravarPresenca(
		personId: string,
		enviar: (rota: string) => Promise<Response>,
		aoGravar: () => void,
		falha: { recusa: string; semConexao: string }
	) {
		if (!evento?.id) return;
		salvandoPresencas.add(personId);
		errosPresenca.delete(personId);
		try {
			const res = await enviar(`/api/eventos/${evento.id}/presenca`);
			if (res.ok) {
				// As listas que ainda vêm são de antes desta mudança.
				pedirPresencas()();
				aoGravar();
				void carregarPresencas();
			} else {
				const data = await res.json().catch(() => ({}));
				errosPresenca.set(personId, data.erro ?? falha.recusa);
			}
		} catch {
			errosPresenca.set(personId, falha.semConexao);
		} finally {
			salvandoPresencas.delete(personId);
		}
	}

	const registrarPresenca = (personId: string, status: 'present' | 'late' | 'absent') =>
		gravarPresenca(
			personId,
			(rota) => api.post(rota, { personId, status, registrationMethod: 'manual' }),
			() => {
				paraChamada = paraChamada.filter((p) => p.id !== personId);
				outrosDaEquipe = outrosDaEquipe.filter((p) => p.id !== personId);
			},
			{
				recusa: 'Não foi possível registrar presença.',
				semConexao: 'Sem conexão. A presença não foi registrada.'
			}
		);

	const desfazerPresenca = (personId: string) =>
		gravarPresenca(
			personId,
			(rota) => api.delete(rota, { body: JSON.stringify({ personId }) }),
			() => (presencas = presencas.filter((p) => p.personId !== personId)),
			{ recusa: 'Não foi possível desfazer.', semConexao: 'Sem conexão. Nada foi desfeito.' }
		);

	function dataHora(iso: string) {
		return new Date(iso).toLocaleDateString('pt-BR', {
			weekday: 'short',
			day: '2-digit',
			month: 'short',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	/** Cancelar ou reativar. Numa série, o alcance começa sempre em "só este". */
	async function perguntar(acao: 'cancelar' | 'reativar') {
		perguntando = acao;
		alcance = 'ocorrencia';
		await tick();
		tituloPergunta?.focus();
	}

	/** Com a série de pé, só este está cancelado: não há o que perguntar. */
	const reativar = () =>
		evento?.serie?.encerrada ? perguntar('reativar') : mudarStatus('scheduled', 'ocorrencia');

	async function mudarStatus(status: 'cancelled' | 'scheduled', escopo: Alcance) {
		if (!evento?.id) return;
		mudandoStatus = true;
		erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.patch(`/api/eventos/${evento.id}`, {
				status,
				...(status === 'cancelled' && { motivoCancelamento: motivoCancelamento.trim() || null }),
				...(evento.serie && { escopo })
			});
			const data = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = data.mensagem;
				mudanca = data.mudanca ?? null;
				perguntando = null;
				motivoCancelamento = '';
				void sessao.atualizar();
				await carregarEvento();
			} else {
				erro = data.erro ?? 'Não foi possível mudar o evento.';
			}
		} catch {
			erro = 'Sem conexão. Nada foi alterado; tente de novo.';
		} finally {
			mudandoStatus = false;
		}
	}

	/** O texto que o antigo "Compartilhar no WhatsApp" mandava: dados, escala e link. */
	function textoDaEscala(): string {
		if (!evento) return '';
		const linhas = [
			`*${evento.title}*`,
			`Data: ${formatarData(evento.startsAt)}`,
			evento.location ? `Local: ${evento.location}` : null,
			escalas.length > 0 ? `\n*Escala:*\n${linhasDaEscala(escalas).join('\n')}` : null,
			`\nConfirme presença no Eagles App: ${linkDoEvento(evento.id)}`
		].filter(Boolean);

		return linhas.join('\n');
	}

	function formatarData(data: string | null) {
		if (!data) return 'Data não definida';
		return new Date(data).toLocaleDateString('pt-BR', {
			weekday: 'short',
			day: '2-digit',
			month: '2-digit',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	function rotuloOpcao(key: string) {
		const achada = (evento?.rsvpOptions ?? []).find((o: any) => o.key === key);
		return achada?.label ?? key;
	}
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape' && menuAgendaEl?.open) {
			e.preventDefault();
			menuAgendaEl.open = false;
			menuAgendaEl.querySelector('summary')?.focus();
		}
	}}
/>

<svelte:head>
	<title>{evento?.title || 'Evento'} · Eagles</title>
</svelte:head>

{#snippet participacao()}
	{#if evento.rsvpEnabled && evento.status !== 'cancelled' && !permissoesEvento.podeResponderPresenca}
		<!-- Quem abre o evento pela escala, fora do público, vê o evento mas não confirma. -->
		<p class="nota-publico">A confirmação de presença é só para o público do evento.</p>
	{:else if evento.rsvpEnabled && evento.status !== 'cancelled'}
		<section class="bloco-rsvp">
			{#if minhaInscricao && !editandoRsvp}
				<div class="rsvp-confirmado" class:pop={recemConfirmada}>
					<div class="resposta">
						{#if recemConfirmada}
							<VistoDesenhado />
						{/if}
						<div>
							<span class="rotulo-pequeno">Sua resposta</span>
							<strong>{rotuloOpcao(minhaInscricao.option)}</strong>
							{#if minhaInscricao.guests > 0}
								<span class="detalhe-rsvp">
									+{minhaInscricao.guests}
									{minhaInscricao.guests === 1 ? 'convidado' : 'convidados'}
								</span>
							{/if}
						</div>
					</div>
					{#if !evento.encerrado}
						<Botao
							variante="texto"
							onclick={() => {
								editandoRsvp = true;
								recemConfirmada = false;
								erroRsvp = undefined;
							}}
						>
							Alterar resposta
						</Botao>
					{/if}
				</div>
			{:else if evento.encerrado}
				<p class="sub">Este encontro já aconteceu. As confirmações estão encerradas.</p>
			{:else}
				<h2>Sua participação</h2>
				<form
					onsubmit={(e) => {
						e.preventDefault();
						fazerInscricao();
					}}
				>
					<div class="opcoes-rsvp" role="radiogroup" aria-label="Opções de participação">
						{#each evento.rsvpOptions ?? [] as opcao (opcao.key)}
							<label class="opcao-label" class:selecionada={selecionandoOpcao === opcao.key}>
								<input
									type="radio"
									name="opcao"
									value={opcao.key}
									checked={selecionandoOpcao === opcao.key}
									onchange={() => (selecionandoOpcao = opcao.key)}
								/>
								<span>{opcao.label}</span>
							</label>
						{/each}
					</div>

					{#if selecionandoOpcao === 'convidado'}
						<div class="campo-extra">
							<label for="convidados">Quantos convidados?</label>
							<input id="convidados" type="number" min="0" max="50" bind:value={qtdConvidados} />
						</div>
					{/if}

					<div class="campo-extra">
						<label for="notas">Observações (opcional)</label>
						<textarea
							id="notas"
							bind:value={notasInscricao}
							placeholder="Ex.: chego 15 min depois, restrição alimentar…"
							rows="2"
						></textarea>
					</div>

					{#if erroRsvp}
						<div class="erro-rsvp"><Aviso tom="erro">{erroRsvp}</Aviso></div>
					{/if}
					<div class="acoes-rsvp">
						<Botao tipo="submit" largura="cheia" carregando={salvandoRsvp}>
							{minhaInscricao ? 'Atualizar participação' : 'Confirmar participação'}
						</Botao>
						{#if minhaInscricao}
							<Botao variante="texto" largura="cheia" onclick={() => (editandoRsvp = false)}>
								Cancelar
							</Botao>
						{/if}
					</div>
				</form>
			{/if}
		</section>
	{/if}

	{#if minhasFuncoes.length > 0 && evento.status !== 'cancelled' && !evento.encerrado}
		<section class="bloco-rsvp" aria-label="Suas funções neste encontro">
			{#each minhasFuncoes as funcao (funcao.escalaId)}
				<div class="minha-funcao">
					<RespostaDaEscala {funcao} aoResponder={guardarFuncao} />
				</div>
			{/each}
		</section>
	{/if}

	{#if oferecendo}
		<OfertaDoApp />
	{/if}
{/snippet}

{#snippet checkin()}
	{#if mostraCheckin}
		<section class="secao" aria-labelledby="titulo-checkin-qr">
			<div class="cabecalho-checkin">
				<h2 id="titulo-checkin-qr">Check-in por QR Code</h2>
				<p class="sub">Opcional: quem não usar o app entra na chamada normalmente.</p>
			</div>

			{#if erroCheckin}
				<Aviso tom="erro">{erroCheckin}</Aviso>
			{/if}
			{#if mensagemCheckin && !qrExpirado}
				<Aviso tom="sucesso">{mensagemCheckin}</Aviso>
			{/if}

			{#if permissoesEvento.podeRegistrarPresenca}
				<div class="bloco-checkin">
					<div class="controles-qr">
						<div class="campo-validade">
							<label for="validade-qr">Validade do QR Code</label>
							<select id="validade-qr" bind:value={validadeMinutos}>
								{#each OPCOES_VALIDADE_QR as opcao (opcao.minutos)}
									<option value={opcao.minutos}>{opcao.rotulo}</option>
								{/each}
							</select>
						</div>
						<Botao variante="primario" carregando={gerandoQr} onclick={gerarQrCode}>
							{qrAtivo ? 'Gerar novo QR Code' : 'Gerar QR Code'}
						</Botao>
					</div>

					{#if qrAtivo && qrExpirado}
						<Aviso tom="aviso">
							Este QR Code expirou. Gere um novo código para liberar novos check-ins.
						</Aviso>
					{:else if qrAtivo}
						<div class="qr-apresentacao">
							<div class="qr-moldura">
								{@html qrSvg}
							</div>
							<p class="qr-validade">Válido até {formatarData(qrAtivo.expiresAt)}</p>
						</div>

						<div class="qr-codigo-linha">
							<code class="qr-codigo-texto">{qrAtivo.qrCode}</code>
							<Botao variante="secundario" onclick={copiarCodigoQr}>
								{codigoCopiado ? 'Código copiado' : 'Copiar código'}
							</Botao>
						</div>
					{/if}
				</div>
			{/if}

			{#if permissoesEvento.podeResponderPresenca}
				<div class="bloco-checkin">
					{#if meuCheckin}
						<Aviso
							tom="sucesso"
							titulo={meuCheckin.metodo === 'qr_code'
								? 'Presença registrada por QR Code'
								: 'Presença registrada'}
						>
							{#if meuCheckin.status === 'late'}
								Presença registrada com atraso neste encontro.
							{:else if meuCheckin.registradoEm}
								Confirmado em {formatarData(meuCheckin.registradoEm)}.
							{:else}
								Sua presença neste encontro já está confirmada.
							{/if}
						</Aviso>
					{:else}
						{#if suportaCameraQr}
							{#if escaneandoCamera}
								<div class="camera-previa">
									<video
										bind:this={videoEl}
										playsinline
										muted
										aria-label="Prévia da câmera para leitura do QR Code"
									></video>
									<Botao variante="texto" largura="cheia" onclick={pararCamera}>
										Fechar câmera
									</Botao>
								</div>
							{:else}
								<Botao variante="secundario" largura="cheia" onclick={iniciarCamera}>
									Escanear com a câmera
								</Botao>
							{/if}
						{:else}
							<p class="sub">
								Aponte a câmera do celular para o QR Code do encontro ou informe o código abaixo.
							</p>
						{/if}

						<form
							class="form-checkin"
							onsubmit={(e) => {
								e.preventDefault();
								confirmarCheckin();
							}}
						>
							<div class="campo-extra">
								<label for="codigo-checkin">Ou digite/cole o código do encontro</label>
								<input
									id="codigo-checkin"
									type="text"
									bind:value={codigoCheckin}
									placeholder="eagles-checkin-..."
									autocomplete="off"
									autocapitalize="off"
									spellcheck="false"
								/>
							</div>
							<Botao
								tipo="submit"
								largura="cheia"
								carregando={enviandoCheckin}
								desabilitado={!codigoCheckin.trim()}
							>
								Confirmar check-in
							</Botao>
						</form>
					{/if}
				</div>
			{/if}
		</section>
	{/if}
{/snippet}

{#snippet categoriasDoTipo()}
	{#if categorias}
		<CategoriasDoEncontro
			eventoId={evento.id}
			titulo={evento.title}
			inicio={evento.startsAt}
			ehPg={Boolean(evento.ehPg)}
			{categorias}
			podeGerenciar={Boolean(permissoesEvento.podeGerenciarEscala)}
			aoMudar={recarregarRespostas}
		/>
	{/if}
{/snippet}

{#snippet convite()}
	{#if evento.status !== 'cancelled' && evento.convite}
		<ConviteDoEvento
			bind:this={conviteEl}
			evento={{
				id: evento.id,
				title: evento.title,
				startsAt: evento.startsAt,
				location: evento.location ?? null,
				locationUrl: evento.locationUrl ?? null,
				description: evento.description ?? null,
				tipoNome: evento.eventType?.name ?? null,
				ehPg: Boolean(evento.ehPg)
			}}
			convite={evento.convite}
			link={recebeRespostas ? linkDoEvento(evento.id) : null}
			podeGerenciar={Boolean(permissoesEvento.podeGerenciarEvento)}
			{iaAtiva}
			aoMudar={(novo) => (evento.convite = novo)}
			aoMostrar={() => mostrarAba('encontro')}
		/>
	{/if}
{/snippet}

{#snippet escala()}
	{#if !categorias || escalasForaDasCategorias.length > 0}
		<section class="secao">
			<div class="cabecalho-secao">
				<h2>{categorias ? 'Outras responsabilidades' : 'Escala do encontro'}</h2>
				{#if !categorias && evento.status !== 'cancelled'}
					<Botao
						variante="secundario"
						tamanho="compacto"
						href={linkWhatsapp(textoDaEscala())}
						target="_blank"
						rel="noopener noreferrer"
					>
						Enviar escala no WhatsApp
					</Botao>
				{/if}
				{#if permissoesEvento.podeGerenciarEscala && !categorias}
					<a href={`/responsabilidades?eventoId=${evento.id}`} class="link-acao">
						Gerenciar escala
					</a>
				{/if}
			</div>

			{#if escalasForaDasCategorias.length === 0}
				<p class="texto-vazio">Nenhuma responsabilidade atribuída ainda para este encontro.</p>
			{:else}
				<ul class="lista">
					{#each escalasForaDasCategorias as esc (esc.id)}
						<li class="item">
							<div class="item-info">
								<strong>{esc.responsabilidadeNome}</strong>
								<span class="subitem">{esc.pessoaNome}</span>
								{#if esc.motivoResposta}
									<span class="subitem">Motivo: {esc.motivoResposta}</span>
								{/if}
								{#if esc.observacoes}
									<span class="subitem">{esc.observacoes}</span>
								{/if}
							</div>
							<ChipDaEscala status={esc.status} situacao={esc.situacao} />
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}
{/snippet}

{#snippet momentos()}
	<MomentosDoEvento eventoId={evento.id} />
{/snippet}

{#snippet anexosDoEncontro()}
	<section class="secao" aria-labelledby="titulo-anexos">
		<div class="cabecalho-secao">
			<h2 id="titulo-anexos" bind:this={tituloAnexos} tabindex="-1">Anexos</h2>
			{#if anexos.length > 0}
				<span class="contador">
					{anexos.length}
					{anexos.length === 1 ? 'arquivo' : 'arquivos'}
				</span>
			{/if}
		</div>

		{#if erroAnexo}
			<Aviso tom="erro">{erroAnexo}</Aviso>
		{/if}
		{#if mensagemAnexo}
			<Aviso tom="sucesso">{mensagemAnexo}</Aviso>
		{/if}

		{#if permissoesEvento.podeGerenciarEvento}
			<form
				class="form-anexo"
				onsubmit={(e) => {
					e.preventDefault();
					enviarAnexo();
				}}
			>
				<div class="campo-extra">
					<label for="anexo-titulo">Título do anexo (opcional)</label>
					<input
						id="anexo-titulo"
						type="text"
						maxlength="160"
						bind:value={tituloAnexo}
						placeholder="Ex.: Roteiro, mapa do local, orientação em PDF"
					/>
				</div>
				<div class="campo-extra">
					<label for="anexo-arquivo">Arquivo (imagem, ou PDF de até 3 MB)</label>
					<input
						id="anexo-arquivo"
						bind:this={inputAnexoEl}
						type="file"
						accept="application/pdf,image/jpeg,image/png,image/webp"
						onchange={selecionarArquivoAnexo}
						disabled={enviandoAnexo}
					/>
				</div>
				<Botao
					tipo="submit"
					variante="secundario"
					carregando={enviandoAnexo}
					desabilitado={!arquivoAnexo}
				>
					Adicionar anexo
				</Botao>
			</form>
		{/if}

		{#if anexos.length === 0}
			<p class="texto-vazio">Nenhum anexo disponível para este evento.</p>
		{:else}
			<ul class="lista">
				{#each anexos as anexo (anexo.id)}
					<li class="item item-acoes">
						<div class="item-info">
							<strong>{anexo.titulo}</strong>
							<span class="subitem">
								{rotuloTipoArquivo(anexo.mimeType)} · {formatarTamanhoArquivo(anexo.sizeBytes)}
								{#if anexo.filename !== anexo.titulo}
									· {anexo.filename}
								{/if}
							</span>
						</div>
						<div class="acoes-anexo">
							<Botao
								variante="secundario"
								carregando={abrindoAnexoId === anexo.id}
								onclick={() => abrirAnexo(anexo, false)}
								aria-label={`Abrir anexo ${anexo.titulo}`}
							>
								Abrir
							</Botao>
							<Botao
								variante="texto"
								desabilitado={abrindoAnexoId === anexo.id}
								onclick={() => abrirAnexo(anexo, true)}
								aria-label={`Baixar anexo ${anexo.titulo}`}
							>
								Baixar
							</Botao>
							{#if permissoesEvento.podeGerenciarEvento}
								<Botao
									variante="destrutivo"
									desabilitado={abrindoAnexoId === anexo.id}
									onclick={() => pedirRemocao(anexo)}
									aria-label={`Remover anexo ${anexo.titulo}`}
								>
									Remover
								</Botao>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<Confirmacao
		bind:aberta={confirmandoRemocao}
		titulo="Remover este anexo?"
		rotuloConfirmar="Remover anexo"
		tom="perigo"
		carregando={removendoAnexo}
		erro={erroRemocao}
		aoConfirmar={removerAnexo}
	>
		<p>
			“{anexoParaRemover?.titulo}” sai do encontro para todos e é apagado do servidor. Não dá para
			desfazer.
		</p>
	</Confirmacao>
{/snippet}

{#snippet alcanceNaSerie(acao: string, desfecho: string)}
	<fieldset class="escopo-serie">
		<legend>Este encontro se repete</legend>
		<label>
			<input type="radio" name="alcance" value="ocorrencia" bind:group={alcance} />
			{acao} só este
		</label>
		<label>
			<input type="radio" name="alcance" value="futuras" bind:group={alcance} />
			{acao} este e os próximos ({evento?.serie?.proximas}) — {desfecho}
		</label>
	</fieldset>
{/snippet}

{#snippet quemRespondeu()}
	<section class="secao">
		<div class="cabecalho-secao">
			<h2>Quem respondeu</h2>
			<span class="contador">
				{inscricoes.length}
				{inscricoes.length === 1 ? 'resposta' : 'respostas'}
			</span>
		</div>

		{#if inscricoes.length === 0}
			<p class="texto-vazio">Ninguém respondeu ainda.</p>
		{:else}
			<ul class="lista">
				{#each inscricoes as i (i.id)}
					<li class="item">
						<div class="item-info">
							<strong>{i.person.nome}</strong>
							{#if i.person.whatsapp}
								<span class="subitem">{i.person.whatsapp}</span>
							{/if}
							{#if i.guests > 0}
								<span class="convidados">
									+{i.guests}
									{i.guests === 1 ? 'convidado' : 'convidados'}
								</span>
							{/if}
						</div>
						<span class="chip opcao-{i.option}">{rotuloOpcao(i.option)}</span>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/snippet}

{#snippet quemFalta()}
	<!-- Lista vazia sem nenhuma resposta: o encontro não convida ninguém ativo. -->
	{#if semResposta && (semResposta.length > 0 || inscricoes.length > 0)}
		<QuemFaltaResponder
			titulo={evento.title}
			inicio={evento.startsAt}
			link={linkDoEvento(evento.id)}
			pessoas={semResposta}
			minhaPessoaId={sessao.dados?.pessoaId ?? null}
		/>
	{/if}
{/snippet}

{#snippet erroDaPresenca(personId: string)}
	{#if errosPresenca.has(personId)}
		<p class="erro-presenca" role="alert">{errosPresenca.get(personId)}</p>
	{/if}
{/snippet}

{#snippet marcarPresenca(p: { id: string; nome: string })}
	<div class="botoes-presenca">
		<Botao
			variante="primario"
			carregando={salvandoPresencas.has(p.id)}
			onclick={() => registrarPresenca(p.id, 'present')}
			aria-label={`${p.nome} veio`}
		>
			Veio
		</Botao>
		<Botao
			variante="secundario"
			desabilitado={salvandoPresencas.has(p.id)}
			onclick={() => registrarPresenca(p.id, 'late')}
			aria-label={`${p.nome} atrasou`}
		>
			Atrasou
		</Botao>
		<Botao
			variante="texto"
			desabilitado={salvandoPresencas.has(p.id)}
			onclick={() => registrarPresenca(p.id, 'absent')}
			aria-label={`${p.nome} faltou`}
		>
			Faltou
		</Botao>
	</div>
	{@render erroDaPresenca(p.id)}
{/snippet}

{#snippet chamada()}
	{#if permissoesEvento.podeRegistrarPresenca && (paraChamada.length > 0 || outrosDaEquipe.length > 0)}
		<section class="secao" aria-labelledby="titulo-chamada">
			<h2 id="titulo-chamada">Chamada</h2>
			<p class="subitem">
				{#if evento.groupId}
					Integrantes do subgrupo e quem respondeu. Marque quem veio: depois da chamada, quem é do
					subgrupo e não foi marcado conta como falta neste encontro.
				{:else}
					Membros ativos dos Eagles e quem respondeu. Marque quem veio: depois da chamada, quem é
					membro ativo e não foi marcado conta como falta neste encontro.
				{/if}
			</p>

			<div class="busca-chamada">
				<label for="busca-chamada">Buscar pelo nome</label>
				<input
					id="busca-chamada"
					type="search"
					bind:value={buscaChamada}
					placeholder="Digite parte do nome"
					autocomplete="off"
					aria-describedby="busca-chamada-ajuda"
				/>
				<p id="busca-chamada-ajuda" class="subitem">
					Também procura na equipe toda: quem veio de outro subgrupo pode ser marcado aqui.
				</p>
			</div>

			{#if gruposNaChamada.length > 1}
				<div class="filtro-grupos" role="group" aria-label="Filtrar por subgrupo">
					<button
						type="button"
						class="filtro"
						aria-pressed={filtroGrupoChamada === ''}
						onclick={() => (filtroGrupoChamada = '')}>Todos</button
					>
					{#each gruposNaChamada as [gid, gnome] (gid)}
						<button
							type="button"
							class="filtro"
							aria-pressed={filtroGrupoChamada === gid}
							onclick={() => (filtroGrupoChamada = gid)}>{gnome}</button
						>
					{/each}
					<button
						type="button"
						class="filtro"
						aria-pressed={filtroGrupoChamada === '__sem__'}
						onclick={() => (filtroGrupoChamada = '__sem__')}>Sem subgrupo</button
					>
				</div>
			{/if}

			<p class="subitem" aria-live="polite">
				{chamadaFiltrada.length} de {paraChamada.length} para marcar
			</p>

			<ul class="lista">
				{#each chamadaFiltrada as p (p.id)}
					<li class="item item-acoes">
						<div class="item-info">
							<strong>{p.nome}</strong>
							<span class="subitem">
								{p.rsvpOption ? `Respondeu: ${rotuloOpcao(p.rsvpOption)}` : 'Não respondeu'}{p.grupo
									? ` · ${p.grupo.nome}`
									: ''}
							</span>
						</div>
						{@render marcarPresenca(p)}
					</li>
				{/each}
			</ul>

			{#if outrosFiltrados.length > 0}
				<h3 class="titulo-outros">Na equipe toda</h3>
				<ul class="lista">
					{#each outrosFiltrados as p (p.id)}
						<li class="item item-acoes">
							<div class="item-info">
								<strong>{p.nome}</strong>
								<span class="subitem">{p.grupo ? p.grupo.nome : 'Sem subgrupo'}</span>
							</div>
							{@render marcarPresenca(p)}
						</li>
					{/each}
				</ul>
			{:else if buscaChamada.trim().length >= 2 && chamadaFiltrada.length === 0}
				<p class="subitem">Ninguém com esse nome na equipe.</p>
			{/if}
		</section>
	{/if}
{/snippet}

{#snippet presenca()}
	{#if mostraPresenca}
		<section class="secao">
			<h2>{permissoesEvento.podeVerRelatorio ? 'Presença efetiva' : 'Sua presença'}</h2>

			{#if resumoPresenca}
				<div class="resumo-presenca">
					<div class="stat">
						<span class="stat-valor">{resumoPresenca.totalInscritos}</span>
						<span class="stat-label">Confirmados</span>
					</div>
					<div class="stat">
						<span class="stat-valor">{resumoPresenca.totalPresencas}</span>
						<span class="stat-label">Presentes</span>
					</div>
					<div class="stat">
						<span class="stat-valor">{resumoPresenca.totalAusentes}</span>
						<span class="stat-label">Ausentes</span>
					</div>
					<div class="stat">
						<span class="stat-valor">
							{#if taxaDeComparecimento}
								{taxaDeComparecimento}
							{:else}
								<span aria-hidden="true">—</span>
								<span class="visualmente-oculto">Ninguém confirmou no app</span>
							{/if}
						</span>
						<span class="stat-label">Comparecimento</span>
					</div>
				</div>
			{/if}

			{#if presencas.length > 0}
				<ul class="lista">
					{#each presencas as p (p.id)}
						<li class="item item-presenca">
							<div class="item-pessoa">
								<AvatarFoto src={p.fotoUrl} nome={p.nome} tamanho={30} />
								<div class="item-info">
									<strong>{p.nome}</strong>
									<span class="subitem">{METODO_PRESENCA[p.metodo] ?? p.metodo}</span>
								</div>
							</div>
							<span class="chip status-presenca-{p.status}">
								{STATUS_PRESENCA[p.status] ?? p.status}
							</span>
							{#if permissoesEvento.podeRegistrarPresenca}
								<Botao
									variante="texto"
									desabilitado={salvandoPresencas.has(p.personId)}
									onclick={() => desfazerPresenca(p.personId)}
									aria-label={`Desfazer o registro de ${p.nome}`}
								>
									Desfazer
								</Botao>
								{@render erroDaPresenca(p.personId)}
							{/if}
						</li>
					{/each}
				</ul>
			{:else if !carregando}
				<p class="texto-vazio">Nenhuma presença registrada ainda.</p>
			{/if}

			{#if mudancasDeResposta.length > 0}
				<details class="mudancas">
					<summary>
						{mudancasDeResposta.length}
						{mudancasDeResposta.length === 1
							? 'pessoa mudou de resposta'
							: 'pessoas mudaram de resposta'}
					</summary>
					<ul class="lista">
						{#each mudancasDeResposta as m (m.personId)}
							<li class="item">
								<div class="item-info">
									<strong>{m.nome}</strong>
									<span class="subitem">
										{m.respostas
											.map((r: any) => `${rotuloOpcao(r.option)} (${dataHora(r.em)})`)
											.join(' → ')}
									</span>
								</div>
							</li>
						{/each}
					</ul>
				</details>
			{/if}
		</section>
	{/if}
{/snippet}

{#snippet abaEncontro()}
	{@render participacao()}
	{#if naHora}
		{@render momentos()}
		{@render convite()}
	{:else}
		{@render convite()}
		{@render momentos()}
	{/if}
	{@render anexosDoEncontro()}
{/snippet}

{#snippet abaEscala()}
	{@render categoriasDoTipo()}
	{@render escala()}
{/snippet}

{#snippet abaRespostas()}
	{@render quemFalta()}
	{@render quemRespondeu()}
{/snippet}

{#snippet abaChamada()}
	{@render checkin()}
	{#if carregando && !resumoPresenca}
		<Esqueleto variante="lista" linhas={4} rotulo="Carregando a chamada" />
	{:else}
		{@render chamada()}
		{@render presenca()}
	{/if}
{/snippet}

<!-- Todas ficam montadas: trocar de aba não perde um texto nem interrompe um envio de fotos. -->
{#snippet painel(valor: AbaDoEncontro, conteudo: Snippet)}
	<div
		id="encontro-painel-{valor}"
		class="pilha painel"
		role="tabpanel"
		aria-labelledby="encontro-aba-{valor}"
		hidden={aba !== valor}
	>
		{@render conteudo()}
	</div>
{/snippet}

<main class="conteudo">
	<div class="pilha">
		<a href="/eventos" class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>Eventos</span>
		</a>

		{#if erro}
			<Aviso tom="erro">{erro}</Aviso>
		{/if}
		{#if mensagem}
			<Aviso tom="sucesso">{mensagem}</Aviso>
		{/if}
		{#if mudanca}
			{#key mudanca}
				<AviseOGrupo {mudanca} aoFechar={() => (mudanca = null)} />
			{/key}
		{/if}

		{#if carregando && !evento}
			<Esqueleto variante="blocos" linhas={4} rotulo="Carregando evento" />
		{:else if evento}
			<header class="cabecalho-evento">
				<div class="badges">
					{#if evento.eventType}
						<span class="tipo" style="--cor: {evento.eventType.color ?? '#A91825'}">
							{evento.eventType.name}
						</span>
					{/if}
					{#if evento.grupoNome}
						<span class="status status-completed">{evento.grupoNome}</span>
					{/if}
					<span class="status status-{statusExibido}">
						{STATUS_EVENTO[statusExibido] ?? statusExibido}
					</span>
				</div>

				<h1>{evento.title}</h1>
				{#if evento.description}<p class="sub">{evento.description}</p>{/if}

				<div class="metas">
					<p class="meta">
						<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
							<rect
								x="2"
								y="3"
								width="12"
								height="11"
								rx="1.5"
								fill="none"
								stroke="currentColor"
								stroke-width="1.3"
							/>
							<path
								d="M5 1.5v3M11 1.5v3M2 6.5h12"
								fill="none"
								stroke="currentColor"
								stroke-width="1.3"
								stroke-linecap="round"
							/>
						</svg>
						{formatarData(evento.startsAt)}
						{#if evento.endsAt}
							— {formatarData(evento.endsAt)}{/if}
					</p>
					{#if evento.location || linkMapaEvento}
						<p class="meta meta-local">
							<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
								<path
									d="M8 14s4.5-4.1 4.5-7.5a4.5 4.5 0 1 0-9 0C3.5 9.9 8 14 8 14z"
									fill="none"
									stroke="currentColor"
									stroke-width="1.3"
								/>
								<circle
									cx="8"
									cy="6.5"
									r="1.4"
									fill="none"
									stroke="currentColor"
									stroke-width="1.3"
								/>
							</svg>
							<span>
								{evento.location || 'Local no mapa'}
								{#if linkMapaEvento}
									<a
										class="link-maps"
										href={linkMapaEvento}
										target="_blank"
										rel="noopener noreferrer"
									>
										Abrir no Maps
										<span class="visualmente-oculto"> (abre em nova aba)</span>
									</a>
								{/if}
							</span>
						</p>
					{/if}
				</div>

				{#if evento.responsavelNome}
					<p class="meta">Responsável: {evento.responsavelNome}</p>
				{/if}

				{#if evento.publico}
					<p class="meta publico-evento">
						<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
							<circle cx="6" cy="5" r="2.2" fill="none" stroke="currentColor" stroke-width="1.3" />
							<path
								d="M2 13c0-2.2 1.8-3.6 4-3.6s4 1.4 4 3.6M11 6.2a2 2 0 0 1 3 1.8M11.5 9.6c1.6.2 2.8 1.3 2.8 3.2"
								fill="none"
								stroke="currentColor"
								stroke-width="1.3"
								stroke-linecap="round"
							/>
						</svg>
						Público: {evento.publico.titulo}
					</p>
					{#if evento.publico.detalhe && !evento.encerrado}
						<p class="meta detalhe-publico">{evento.publico.detalhe}</p>
					{/if}
				{/if}

				{#if evento.serie}
					<p class="meta">
						<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
							<path
								d="M3 8a5 5 0 0 1 8.5-3.5L13 6M13 3v3h-3M13 8a5 5 0 0 1-8.5 3.5L3 10M3 13v-3h3"
								fill="none"
								stroke="currentColor"
								stroke-width="1.3"
								stroke-linecap="round"
								stroke-linejoin="round"
							/>
						</svg>
						{evento.serie.frequenciaRotulo}{evento.serie.encerrada
							? ' · série encerrada'
							: evento.serie.ate
								? ` · até ${new Date(`${evento.serie.ate}T12:00:00`).toLocaleDateString('pt-BR')}`
								: ''}
					</p>
				{/if}

				{#if evento.cancelamento}
					<Aviso tom="aviso" titulo="Evento cancelado">
						{#if evento.cancelamento.motivo}{evento.cancelamento.motivo}.{/if}
						{#if evento.cancelamento.por}
							Cancelado por {evento.cancelamento.por} em
							{formatarData(evento.cancelamento.em)}.
						{/if}
						As respostas de presença continuam guardadas.
					</Aviso>
				{/if}

				<div class="acoes-topo">
					{#if evento.status !== 'cancelled' && evento.convite}
						<Botao variante="secundario" tamanho="compacto" onclick={() => conviteEl?.enviar()}>
							Enviar convite
						</Botao>
					{/if}
					{#if evento.status !== 'cancelled' && linkGoogleAgenda}
						<details class="menu-agenda" bind:this={menuAgendaEl}>
							<summary class="botao-agenda">
								<Icone nome="calendario" tamanho={15} />
								<span>Salvar na agenda</span>
							</summary>
							<div class="opcoes-agenda">
								<a
									href={linkGoogleAgenda}
									target="_blank"
									rel="noopener noreferrer"
									onclick={() => {
										if (menuAgendaEl) menuAgendaEl.open = false;
									}}
								>
									Google Agenda
									<span class="visualmente-oculto"> (abre em nova aba)</span>
								</a>
								<button type="button" onclick={baixarIcs}>Baixar arquivo (.ics)</button>
							</div>
						</details>
					{/if}
					{#if permissoesEvento.podeGerenciarEvento}
						<Botao variante="secundario" tamanho="compacto" href={`/eventos/${evento.id}/editar`}
							>Editar</Botao
						>
						<Botao
							variante="secundario"
							tamanho="compacto"
							href={`/eventos/novo?duplicar=${evento.id}`}
						>
							Duplicar
						</Botao>
						{#if evento.status === 'cancelled'}
							{#if perguntando !== 'reativar'}
								<Botao
									variante="secundario"
									tamanho="compacto"
									carregando={mudandoStatus}
									onclick={reativar}
								>
									Reativar evento
								</Botao>
							{/if}
						{:else if perguntando !== 'cancelar'}
							<Botao variante="texto" tamanho="compacto" onclick={() => perguntar('cancelar')}>
								Cancelar evento
							</Botao>
						{/if}
					{/if}
				</div>

				{#if evento.status === 'cancelled' && permissoesEvento.podeGerenciarEvento && avisaMudancas && !evento.encerrado}
					<p class="sub">Ao reativar, o app avisa as pessoas.</p>
				{/if}

				{#if perguntando === 'cancelar' && evento.status !== 'cancelled'}
					<div class="confirmar-mudanca perigo" role="group" aria-labelledby="titulo-cancelar">
						<h2 id="titulo-cancelar" bind:this={tituloPergunta} tabindex="-1">
							Cancelar este evento?
						</h2>
						<p class="sub">
							Ninguém mais poderá responder. As respostas que já existem ficam guardadas, e você
							pode reativar o evento depois.
							{#if avisaMudancas && !evento.encerrado}O app avisa as pessoas.{/if}
						</p>
						{#if evento.serie}
							{@render alcanceNaSerie('Cancelar', 'a série termina aqui')}
						{/if}
						<label for="motivo-cancelamento">Motivo (opcional, aparece para todos)</label>
						<textarea
							id="motivo-cancelamento"
							bind:value={motivoCancelamento}
							rows="2"
							maxlength="500"
							placeholder="Ex.: chuva forte, mudamos para a semana que vem"
						></textarea>
						<div class="acoes-rsvp">
							<Botao
								variante="destrutivo"
								largura="cheia"
								carregando={mudandoStatus}
								onclick={() => mudarStatus('cancelled', alcance)}
							>
								Cancelar evento
							</Botao>
							<Botao
								variante="texto"
								largura="cheia"
								desabilitado={mudandoStatus}
								onclick={() => (perguntando = null)}
							>
								Manter evento
							</Botao>
						</div>
					</div>
				{:else if perguntando === 'reativar' && evento.status === 'cancelled'}
					<div class="confirmar-mudanca" role="group" aria-labelledby="titulo-reativar">
						<h2 id="titulo-reativar" bind:this={tituloPergunta} tabindex="-1">
							Reativar este evento?
						</h2>
						<p class="sub">A série foi encerrada. Volta só este encontro, ou os próximos também?</p>
						{@render alcanceNaSerie('Reativar', 'a série continua')}
						<div class="acoes-rsvp">
							<Botao
								largura="cheia"
								carregando={mudandoStatus}
								onclick={() => mudarStatus('scheduled', alcance)}
							>
								Reativar evento
							</Botao>
							<Botao
								variante="texto"
								largura="cheia"
								desabilitado={mudandoStatus}
								onclick={() => (perguntando = null)}
							>
								Deixar cancelado
							</Botao>
						</div>
					</div>
				{/if}
			</header>

			{#if lidera}
				<Abas
					itens={abas}
					ativa={aba}
					rotuloLista="Partes do encontro"
					idBase="encontro"
					cheia
					aoTrocar={mostrarAba}
				/>
				{@render painel('encontro', abaEncontro)}
				{@render painel('escala', abaEscala)}
				{@render painel('respostas', abaRespostas)}
				{@render painel('chamada', abaChamada)}
			{:else}
				{@render participacao()}
				{@render checkin()}
				{@render categoriasDoTipo()}
				{@render convite()}
				{@render escala()}
				{@render momentos()}
				{@render anexosDoEncontro()}
				{@render quemRespondeu()}
				{@render presenca()}
			{/if}
		{/if}
	</div>
</main>

<style>
	.voltar {
		font-size: var(--texto-sm);
		font-weight: 600;
		min-height: var(--toque-min);
		display: inline-flex;
		align-items: center;
		align-self: flex-start;
	}

	.cabecalho-evento {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.badges {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.tipo {
		font-size: var(--texto-xs);
		font-weight: 700;
		color: var(--cor-texto);
		background: color-mix(in srgb, var(--cor) 18%, transparent);
		border: 1px solid color-mix(in srgb, var(--cor) 45%, transparent);
		padding: 2px 8px;
		border-radius: var(--raio-cheio);
	}

	.status {
		font-size: var(--texto-xs);
		font-weight: 700;
		padding: 2px 8px;
		border-radius: var(--raio-cheio);
	}

	.status-scheduled {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
	}

	.status-ongoing {
		background: var(--cor-sucesso-suave);
		color: var(--cor-sucesso);
	}

	.status-completed {
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
	}

	.status-cancelled {
		background: var(--cor-erro-suave);
		color: var(--cor-erro);
	}

	.sub {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.metas {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.meta {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.detalhe-publico {
		font-size: var(--texto-xs);
		color: var(--cor-texto-3);
		margin-left: calc(15px + var(--esp-2));
	}

	.acoes-topo {
		margin-top: var(--esp-2);
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.confirmar-mudanca {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding: var(--esp-4);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
	}

	.confirmar-mudanca.perigo {
		border-color: var(--cor-erro);
		background: var(--cor-erro-suave);
	}

	.confirmar-mudanca h2 {
		font-size: var(--texto-lg);
	}

	.confirmar-mudanca label {
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.busca-chamada {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.busca-chamada label {
		font-size: var(--texto-sm);
		font-weight: 600;
	}

	.busca-chamada input {
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		font-size: 16px;
	}

	.filtro-grupos {
		display: flex;
		gap: var(--esp-2);
		overflow-x: auto;
		padding-bottom: var(--esp-1);
	}

	.filtro {
		flex: none;
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border-radius: var(--raio-cheio);
		border: 1px solid var(--cor-linha-forte);
		background: var(--cor-superficie);
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			border-color var(--transicao),
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.filtro:active,
	.opcao-label:active {
		transform: scale(0.97);
	}

	@media (hover: hover) and (pointer: fine) {
		.filtro:hover:not([aria-pressed='true']),
		.opcao-label:hover:not(.selecionada) {
			border-color: var(--cor-texto-3);
			background: var(--cor-superficie-2);
		}
	}

	.filtro[aria-pressed='true'] {
		background: var(--cor-marca);
		border-color: var(--cor-marca);
		color: var(--cor-sobre-marca);
	}

	.titulo-outros {
		font-size: var(--texto-sm);
		margin-top: var(--esp-2);
	}

	.escopo-serie {
		border: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.escopo-serie legend {
		font-size: var(--texto-sm);
		font-weight: 600;
		margin-bottom: var(--esp-1);
	}

	.confirmar-mudanca .escopo-serie label {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		font-size: var(--texto-sm);
		font-weight: 400;
		color: var(--cor-texto);
	}

	.confirmar-mudanca textarea {
		padding: var(--esp-2) var(--esp-3);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		font-size: 16px;
		font-family: inherit;
	}

	.nota-publico {
		margin: 0;
		padding: var(--esp-3) var(--esp-4);
		border: 1px dashed var(--cor-linha);
		border-radius: var(--raio-lg);
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.bloco-rsvp {
		padding: var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.minha-funcao + .minha-funcao {
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	.rsvp-confirmado {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
		flex-wrap: wrap;
	}

	.resposta {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
	}

	.resposta > div {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.rotulo-pequeno {
		font-size: var(--texto-xs);
		color: var(--cor-texto-3);
		font-weight: 600;
	}

	.detalhe-rsvp {
		font-size: var(--texto-xs);
		color: var(--cor-marca);
		font-weight: 600;
	}

	.opcoes-rsvp {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		margin-bottom: var(--esp-3);
	}

	.opcao-label {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		cursor: pointer;
		font-size: var(--texto-sm);
		font-weight: 500;
		transition:
			border-color var(--transicao),
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.opcao-label.selecionada {
		border-color: var(--cor-marca);
		background: var(--cor-marca-suave);
		color: var(--cor-texto);
	}

	.campo-extra {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
		margin-bottom: var(--esp-3);
	}

	.campo-extra label {
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.campo-extra input,
	.campo-extra textarea {
		padding: var(--esp-2) var(--esp-3);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		font-size: 16px;
		font-family: inherit;
	}

	.campo-extra input {
		min-height: var(--toque-min);
	}

	.acoes-rsvp {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.cabecalho-checkin {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.cabecalho-checkin h2 {
		font-size: var(--texto-lg);
	}

	.bloco-checkin {
		padding: var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.controles-qr {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--esp-3);
	}

	.campo-validade {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
		flex: 1;
		min-width: 150px;
	}

	.campo-validade label {
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.qr-apresentacao {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--esp-2);
	}

	/* Fundo branco fixo mesmo no tema escuro para leitura confiável pela câmera. */
	.qr-moldura {
		background: #ffffff;
		padding: var(--esp-3);
		border-radius: var(--raio);
		border: 1px solid var(--cor-linha);
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.qr-moldura :global(svg) {
		display: block;
		width: min(240px, 100%);
		height: auto;
	}

	.qr-validade {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
		text-align: center;
	}

	.qr-codigo-linha {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
	}

	.qr-codigo-texto {
		flex: 1;
		min-width: 180px;
		padding: var(--esp-2) var(--esp-3);
		background: var(--cor-superficie-2);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-sm);
		font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
		font-size: var(--texto-xs);
		word-break: break-all;
		user-select: all;
	}

	.camera-previa {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.camera-previa video {
		width: 100%;
		max-height: 320px;
		object-fit: cover;
		border-radius: var(--raio);
		border: 1px solid var(--cor-linha-forte);
		background: #000000;
	}

	.form-checkin {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.form-checkin .campo-extra {
		margin-bottom: 0;
	}

	.secao {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	.cabecalho-secao {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	.cabecalho-secao h2,
	.secao > h2 {
		font-size: var(--texto-lg);
	}

	.contador {
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-texto-3);
	}

	.link-acao {
		font-size: var(--texto-sm);
		font-weight: 600;
		min-height: var(--toque-min);
		display: inline-flex;
		align-items: center;
	}

	.texto-vazio {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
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
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
	}

	.item-acoes,
	.item-presenca {
		flex-wrap: wrap;
	}

	/* Uma linha só para o motivo, embaixo dos botões da pessoa. */
	.erro-presenca {
		flex-basis: 100%;
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-erro);
	}

	.erro-rsvp {
		margin-bottom: var(--esp-3);
	}

	.item-info {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 140px;
	}

	.subitem {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.convidados {
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-marca);
	}

	.chip {
		flex: none;
		font-size: var(--texto-xs);
		font-weight: 700;
		padding: 2px 8px;
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
	}

	.opcao-confirmado,
	.status-presenca-present {
		background: var(--cor-sucesso-suave);
		color: var(--cor-sucesso);
	}

	.opcao-talvez,
	.opcao-atrasado,
	.status-presenca-late {
		background: var(--cor-aviso-suave);
		color: var(--cor-aviso);
	}

	.opcao-nao_vou,
	.status-presenca-absent {
		background: var(--cor-erro-suave);
		color: var(--cor-erro);
	}

	.opcao-convidado {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
	}

	.resumo-presenca {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--esp-2);
	}

	@media (min-width: 560px) {
		.resumo-presenca {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}

	.stat {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
		padding: var(--esp-3) var(--esp-2);
		background: var(--cor-superficie-2);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
	}

	.stat-valor {
		font-family: var(--fonte-titulo);
		font-size: var(--texto-xl);
		font-weight: 800;
		font-variant-numeric: tabular-nums;
	}

	.stat-label {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.item-pessoa {
		flex: 1;
		/* Cabe ao lado de "Desfazer" a partir de 375 px; abaixo disso, o botão desce. */
		min-width: 120px;
		display: flex;
		align-items: center;
		gap: var(--esp-2);
	}

	.painel[hidden] {
		display: none;
	}

	/* A linha das abas já separa a primeira seção do que vem antes. */
	.painel > :global(section:first-child:not(.bloco-rsvp)) {
		padding-top: 0;
		border-top: 0;
	}

	.mudancas summary {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-marca);
		cursor: pointer;
		min-height: var(--toque-min);
		display: flex;
		align-items: center;
	}

	.botoes-presenca,
	.acoes-anexo {
		display: flex;
		gap: var(--esp-2);
		flex-wrap: wrap;
	}

	.form-anexo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding: var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
	}

	.form-anexo .campo-extra {
		margin-bottom: 0;
	}

	.form-anexo input[type='file'] {
		display: flex;
		align-items: center;
		padding: var(--esp-2);
	}

	/* O endereço pode ter duas linhas: o alfinete fica na altura da primeira. */
	.meta-local {
		align-items: flex-start;
	}

	.meta-local svg {
		flex: none;
		margin-top: 3px;
	}

	.link-maps {
		/* Num texto corrido o respiro não afasta as linhas: só aumenta a área de toque. */
		position: relative;
		padding-block: 14px;
		white-space: nowrap;
		color: var(--cor-marca);
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 2px;
		margin-left: var(--esp-1);
	}

	.menu-agenda {
		position: relative;
	}

	.botao-agenda {
		list-style: none;
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		padding: 0 var(--esp-4);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
		user-select: none;
	}

	.botao-agenda::-webkit-details-marker {
		display: none;
	}

	.botao-agenda:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	.opcoes-agenda {
		position: absolute;
		top: calc(100% + 6px);
		left: 0;
		z-index: 20;
		min-width: 13rem;
		max-width: calc(100vw - 2rem);
		display: flex;
		flex-direction: column;
		padding: var(--esp-1);
		background: var(--cor-superficie-elevada);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		box-shadow: var(--sombra-2);
	}

	.opcoes-agenda a,
	.opcoes-agenda button {
		display: flex;
		align-items: center;
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border: 0;
		border-radius: var(--raio-sm);
		background: transparent;
		color: var(--cor-texto);
		font-size: var(--texto-sm);
		font-weight: 500;
		font-family: inherit;
		text-decoration: none;
		text-align: left;
		cursor: pointer;
	}

	@media (hover: hover) and (pointer: fine) {
		.opcoes-agenda a:hover,
		.opcoes-agenda button:hover {
			background: var(--cor-superficie-2);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.filtro:active,
		.opcao-label:active {
			transform: none;
		}
	}
</style>
