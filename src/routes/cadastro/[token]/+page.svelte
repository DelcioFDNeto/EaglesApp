<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { page } from '$app/state';
	import { pushState, replaceState } from '$app/navigation';
	import Botao from '$ui/Botao.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import Marca from '$ui/Marca.svelte';
	import Arena from '$lib/arena/Arena.svelte';
	import { api } from '$lib/api';
	import Brilho from '$lib/cadastro/Brilho.svelte';
	import CartaoEagles from '$lib/cadastro/CartaoEagles.svelte';
	import { ConsultaCep, type EstadoCep } from '$lib/cadastro/consulta-cep';
	import type { FotoEmUso } from '$lib/cadastro/enquadrar';
	import {
		FICHA_VAZIA,
		apagarRascunho,
		campoNaTela,
		ehMenor,
		errosQueRestam,
		etapaDoCampo,
		etapasPara,
		lerEnviada,
		lerRascunho,
		marcarEnviada,
		paraEnvio,
		podePular,
		primeiraPendente,
		salvarRascunho,
		tituloDa,
		trilhaDe,
		validarEtapa,
		type Erros,
		type Etapa,
		type Ficha
	} from '$lib/cadastro/estado';
	import Abertura from '$lib/cadastro/etapas/Abertura.svelte';
	import Agenda from '$lib/cadastro/etapas/Agenda.svelte';
	import Avaliacao from '$lib/cadastro/etapas/Avaliacao.svelte';
	import Chegada from '$lib/cadastro/etapas/Chegada.svelte';
	import Conferencia from '$lib/cadastro/etapas/Conferencia.svelte';
	import Contato from '$lib/cadastro/etapas/Contato.svelte';
	import Foto from '$lib/cadastro/etapas/Foto.svelte';
	import Medidas from '$lib/cadastro/etapas/Medidas.svelte';
	import Regiao from '$lib/cadastro/etapas/Regiao.svelte';
	import Talentos from '$lib/cadastro/etapas/Talentos.svelte';
	import Voce from '$lib/cadastro/etapas/Voce.svelte';
	import FichaEnviada from '$lib/cadastro/FichaEnviada.svelte';
	import {
		INICIO,
		abrirEtapa,
		caminhoGuardado,
		caminhosAte,
		entradasAte,
		etapaDe,
		recuarAteValer,
		recuarPara,
		trocarEtapa,
		type Caminho
	} from '$lib/cadastro/passos';
	import { pousar } from '$lib/cadastro/pouso';
	import TopoDaFicha from '$lib/cadastro/TopoDaFicha.svelte';
	import { deslocamento, sairEtapa, type Direcao } from '$lib/cadastro/transicoes';
	import { movimentoReduzido } from '$lib/transicoes';
	import { MOTIVO_CEP, normalizarCep, type EdicaoOutside } from '$shared/cadastro';

	const token = page.params.token ?? '';

	type Situacao = 'carregando' | 'falha' | 'ja_enviada' | 'preenchendo' | 'enviado';
	let situacao = $state<Situacao>('carregando');
	/** Por que a ficha não abriu: o link não vale (pede acesso) ou algo que passa (tenta de novo). */
	type Falha = { titulo: string; texto: string; tentar: boolean };
	let falha = $state<Falha>({ titulo: '', texto: '', tentar: false });
	/** Quando a ficha foi enviada deste aparelho, se foi. */
	let enviadaEm = $state<Date | null>(null);

	let ficha = $state<Ficha>(structuredClone(FICHA_VAZIA));
	let foto = $state.raw<FotoEmUso | null>(null);
	let edicoes = $state<EdicaoOutside[]>([]);
	let erros = $state<Erros>({});
	let erroEnvio = $state('');
	let ocupado = $state(false);
	let enviadoMenor = $state(false);
	let confirmarRecomeco = $state(false);

	// --- Onde a pessoa está: quem manda é o histórico do navegador ------------
	const caminho = $derived<Caminho>(page.state.ficha ?? INICIO);
	let etapa = $state<Etapa>('inicio');
	/** Para a animação: a próxima etapa entra pela direita; voltar, pela esquerda. */
	let direcao = $state<Direcao>('frente');

	const etapas = $derived(etapasPara(ficha));
	const posicao = $derived(Math.max(0, etapas.indexOf(etapa)));
	const menor = $derived(ehMenor(ficha));
	// Quem veio da conferência já fez tudo: a trilha não volta ao começo.
	const trilha = $derived(trilhaDe(caminho.volta ? 'revisar' : etapa, ficha));
	const comecou = $derived(
		Boolean(ficha.nome.trim() || ficha.apelido.trim() || ficha.nascimento.trim())
	);
	/** Partes terminadas nesta visita: cada uma passa um brilho na carta, uma vez. */
	let brilhos = $state(0);
	let partesProntas = 0;

	let formulario: HTMLFormElement | undefined = $state();
	/** Dentro da etapa aberta: a que está saindo ainda divide a tela, inerte. */
	const naEtapa = (seletor: string) =>
		formulario?.querySelector<HTMLElement>(`.etapa:not([inert]) ${seletor}`) ?? null;
	const reduzido = movimentoReduzido();

	/** Composição do cenário: abertura, etapas (a "câmera" anda a cada etapa) ou final. */
	const cena = $derived(
		situacao === 'enviado'
			? 'final'
			: situacao === 'preenchendo' && etapa !== 'inicio'
				? 'etapas'
				: 'abertura'
	);

	onMount(() => {
		// Quem reabre o link depois de enviar quer saber se foi. Já quem está
		// preenchendo outra ficha no mesmo aparelho continua nela.
		enviadaEm = lerRascunho(token) ? null : lerEnviada(token);
		if (enviadaEm) situacao = 'ja_enviada';
		else void abrirFicha();
	});

	async function abrirFicha() {
		situacao = 'carregando';
		try {
			const res = await api.get(`/api/cadastro/publico/${token}`);
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				falha =
					res.status === 404
						? {
								titulo: 'Este link não vale mais',
								texto: 'Peça o link novo a quem te enviou, ou solicite acesso à liderança.',
								tentar: false
							}
						: {
								titulo: 'Não deu para abrir agora',
								texto: d.erro ?? 'Espere um pouco e tente de novo.',
								tentar: true
							};
				situacao = 'falha';
				return;
			}
			edicoes = Array.isArray(d.edicoesOutside) ? d.edicoesOutside : [];
		} catch {
			falha = {
				titulo: 'Sem conexão',
				texto: 'Confira sua internet e tente de novo.',
				tentar: true
			};
			situacao = 'falha';
			return;
		}
		recuperarRascunho();
		situacao = 'preenchendo';
	}

	/** O que ficou guardado no aparelho volta para a tela. */
	function recuperarRascunho() {
		const daqui = caminhoGuardado(history.state);
		const r = lerRascunho(token);
		if (r && r.etapa !== 'inicio') {
			// A edição do Outside escolhida pode ter sido arquivada nesse meio-tempo.
			if (!edicoes.some((e) => e.id === r.ficha.entradaOutsideId)) r.ficha.entradaOutsideId = null;
			if (edicoes.length === 0 && r.ficha.entradaQuando === 'outside') r.ficha.entradaQuando = null;
			ficha = r.ficha;
			const cep = normalizarCep(r.ficha.cep);
			if (cep && r.ficha.regiao) {
				consulta.jaSei(cep);
				estadoCep = 'achado';
			}
		}
		if (!daqui) return;
		// A página recarregou no meio (ou o celular fechou a aba para abrir a
		// câmera): continua na mesma etapa. Sem rascunho, começa de novo, mas
		// sem perder a conta das entradas que já estão no histórico.
		const volta = r ? daqui : trocarEtapa(daqui, 'inicio');
		partesProntas = trilhaDe(etapaDe(volta), ficha).prontas;
		replaceState('', { ficha: volta });
	}

	// ---------------------------------------------------------------------------
	// Andar pela ficha
	// ---------------------------------------------------------------------------

	$effect(() => {
		const aberta = etapaDe(caminho);
		if (situacao === 'preenchendo') untrack(() => mostrar(aberta));
	});

	let errosAoAbrir: Erros | null = null;
	let abertaEm = 0;
	let fichaAoAbrir = '';
	/** A etapa aberta veio de "Mudar", na conferência. */
	let eraMudar = false;
	let trocando: Promise<void> = Promise.resolve();

	function mostrar(nova: Etapa) {
		if (nova === etapa) return;
		if (!etapas.includes(nova)) {
			history.go(recuarAteValer(caminho, ficha));
			return;
		}
		const anterior = etapa;
		direcao = etapas.indexOf(nova) > etapas.indexOf(anterior) ? 'frente' : 'tras';
		const prontas = trilhaDe(nova, ficha).prontas;
		if (prontas > partesProntas) {
			partesProntas = prontas;
			brilhos++;
		}
		etapa = nova;
		erros = errosAoAbrir ?? {};
		errosAoAbrir = null;
		erroEnvio = '';
		trocando = assentar(eraMudar && nova === 'revisar' ? anterior : null);
		eraMudar = Boolean(caminho.volta);
	}

	/** A etapa abriu: topo da tela e foco no título, de onde começa o leitor de tela. */
	async function assentar(mudada: Etapa | null) {
		abertaEm = performance.now();
		fichaAoAbrir = JSON.stringify(ficha);
		await tick();
		window.scrollTo({ top: 0, behavior: 'instant' });
		// De volta de "Mudar": ao mesmo ponto da conferência.
		const botao = mudada && document.getElementById(`mudar-${mudada}`);
		if (Object.keys(erros).length > 0) {
			focarErro();
		} else if (botao) {
			botao.focus({ preventScroll: true });
			botao.closest('section')?.scrollIntoView({ block: 'center', behavior: 'instant' });
		} else {
			naEtapa('h1')?.focus({ preventScroll: true });
		}
	}

	const abrir = (proxima: Etapa, volta = false) =>
		pushState('', { ficha: abrirEtapa(caminho, proxima, volta) });

	/** Faz a troca e espera a tela nova estar no lugar (para o retrato pousar nela). */
	async function andar(fazer: () => void) {
		fazer();
		await tick();
		await trocando;
	}

	const retratoQueSobe = () => naEtapa('[data-pousa]');

	function comecar() {
		return pousar(retratoQueSobe(), () =>
			andar(() => {
				const destino = comecou ? (lerRascunho(token)?.etapa ?? 'voce') : 'voce';
				const caminhos = caminhosAte(destino === 'inicio' ? 'voce' : destino, ficha, caminho);
				partesProntas = trilhaDe(etapaDe(caminhos.at(-1)!), ficha).prontas;
				for (const c of caminhos) pushState('', { ficha: c });
			})
		);
	}

	/** Dois toques seguidos no "Continuar" não pulam a etapa que acabou de abrir. */
	const toqueRepetido = () =>
		performance.now() - abertaEm < 300 && JSON.stringify(ficha) === fichaAoAbrir;

	async function continuar() {
		if (ocupado || toqueRepetido()) return;
		if (etapa === 'inicio') return comecar();
		const daqui = etapa;
		const encontrados = validarEtapa(etapa, ficha);
		if (etapa === 'regiao' && !encontrados.cep && (await cepNaoExiste())) {
			encontrados.cep = CEP_NAO_EXISTE;
		}
		if (etapa !== daqui) return; // voltou enquanto o CEP era conferido
		erros = encontrados;
		if (Object.keys(encontrados).length > 0) {
			await tick();
			focarErro();
			return;
		}
		if (etapa === 'revisar') return enviar();
		const seguir = caminho.volta
			? salvarEVoltar
			: () => abrir(etapas[etapas.indexOf(etapa) + 1] ?? 'revisar');
		if (etapa === 'foto') return pousar(retratoQueSobe(), () => andar(seguir));
		seguir();
	}

	/** De "Mudar" para a conferência, passando pelo que a mudança tiver deixado pendente. */
	function salvarEVoltar() {
		const falta = primeiraPendente(ficha);
		if (falta) {
			replaceState('', { ficha: trocarEtapa(caminho, falta) });
			return;
		}
		history.go(recuarPara(caminho, 'revisar') ?? -1);
	}

	function voltar() {
		const anterior = etapas[posicao - 1] ?? 'inicio';
		const passos = recuarPara(caminho, anterior);
		if (passos === null) replaceState('', { ficha: trocarEtapa(caminho, anterior) });
		else history.go(passos);
	}

	/** Leva ao campo com erro. Num grupo de escolhas, à opção que recebe o Tab. */
	function focarErro() {
		const alvo = naEtapa('[aria-invalid="true"]');
		const campo = alvo?.matches('input, select, textarea')
			? alvo
			: alvo?.querySelector<HTMLElement>('[tabindex="0"]');
		campo?.focus();
	}

	/** "Mudar" segue até o fim o que faltar: o botão diz se ainda há etapa pela frente. */
	const faltaOutra = $derived(
		etapas.some(
			(e) => e !== etapa && e !== 'revisar' && Object.keys(validarEtapa(e, ficha)).length > 0
		)
	);
	const pular = $derived(!caminho.volta && podePular(etapa, ficha));
	const rotuloDoBotao = $derived.by(() => {
		if (etapa === 'inicio') return comecou ? 'Continuar de onde parei' : 'Começar';
		if (etapa === 'revisar') return 'Enviar minha ficha';
		if (caminho.volta) return faltaOutra ? 'Continuar' : 'Salvar e voltar';
		return pular ? 'Pular' : 'Continuar';
	});

	// ---------------------------------------------------------------------------
	// Erros: aparecem ao continuar ou ao sair do campo; somem assim que ele fica certo
	// ---------------------------------------------------------------------------

	let fichaAnterior: Ficha = structuredClone(FICHA_VAZIA);
	$effect(() => {
		const agora = $state.snapshot(ficha) as Ficha;
		untrack(() => {
			erros = errosQueRestam(erros, fichaAnterior, agora, etapa);
			fichaAnterior = agora;
		});
	});

	function conferirCampo(campo: string) {
		const erro = validarEtapa(etapa, ficha)[campo];
		if (erro) erros = { ...erros, [campo]: erro };
	}

	// ---------------------------------------------------------------------------
	// CEP: bairro e cidade aparecem ao completar os 8 números
	// ---------------------------------------------------------------------------

	const CEP_NAO_EXISTE = 'Não encontramos esse CEP. Confira os números.';
	let estadoCep = $state<EstadoCep>('vazio');
	const consulta = new ConsultaCep(
		(cep) => api.get(`/api/cadastro/publico/${token}/cep/${cep}`),
		(estado, regiao) => {
			estadoCep = estado;
			ficha.regiao = regiao;
			if (estado === 'nao_existe' && etapa === 'regiao') erros = { cep: CEP_NAO_EXISTE };
		}
	);
	$effect(() => {
		const cep = normalizarCep(ficha.cep);
		untrack(() => consulta.conferir(cep));
	});

	/** Se a consulta ainda não voltou, espera um pouco; internet lenta não prende ninguém. */
	async function cepNaoExiste(): Promise<boolean> {
		if (estadoCep === 'buscando') {
			ocupado = true;
			await consulta.esperar(4000);
			ocupado = false;
		}
		return consulta.estado === 'nao_existe';
	}

	// ---------------------------------------------------------------------------
	// Rascunho no aparelho
	// ---------------------------------------------------------------------------

	const etapaDoRascunho = $derived<Etapa>(caminho.volta ? 'revisar' : etapa);
	const guardando = $derived(situacao === 'preenchendo' && etapa !== 'inicio');
	let relogio: ReturnType<typeof setTimeout> | undefined;
	$effect(() => {
		const copia = $state.snapshot(ficha) as Ficha;
		const onde = etapaDoRascunho;
		// Antes de tudo: ficha enviada não pode voltar como rascunho.
		clearTimeout(relogio);
		if (guardando) relogio = setTimeout(() => salvarRascunho(token, onde, copia), 400);
	});

	/** Trocou de aplicativo ou abriu a câmera: guarda já. */
	function guardarAoSair() {
		if (document.visibilityState === 'hidden' && guardando) {
			salvarRascunho(token, etapaDoRascunho, $state.snapshot(ficha) as Ficha);
		}
	}

	function recomecar() {
		clearTimeout(relogio);
		apagarRascunho(token);
		foto?.aberta.fechar();
		foto = null;
		ficha = structuredClone(FICHA_VAZIA);
		erros = {};
		erroEnvio = '';
		partesProntas = 0;
		brilhos = 0;
		confirmarRecomeco = false;
		// Quem enviou estava na conferência: sem isto, ela piscaria, vazia.
		etapa = 'inicio';
		situacao = 'preenchendo';
		trocando = assentar(null);
	}

	// ---------------------------------------------------------------------------
	// Enviar
	// ---------------------------------------------------------------------------

	// A arte da tela final chega enquanto a pessoa revisa a ficha.
	$effect(() => {
		if (etapa !== 'revisar') return;
		for (const arte of ['brasao-asa', 'brasao-corpo', 'aguia-com-estrela']) {
			new Image().src = `/arte/${arte}.webp`;
		}
	});

	/** Abre a etapa do problema já com o erro no campo. */
	function corrigir(destino: Etapa, problemas: Erros) {
		if (destino === etapa) {
			erros = problemas;
			tick().then(focarErro);
			return;
		}
		errosAoAbrir = problemas;
		abrir(destino, true);
	}

	async function enviar() {
		const falta = primeiraPendente(ficha);
		if (falta) return corrigir(falta, validarEtapa(falta, ficha));
		ocupado = true;
		erroEnvio = '';
		try {
			const res = await api.post(`/api/cadastro/publico/${token}`, paraEnvio(ficha));
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				enviadoMenor = Boolean(d.menor);
				apagarRascunho(token);
				marcarEnviada(token);
				situacao = 'enviado';
				window.scrollTo({ top: 0, behavior: 'instant' });
				// Desfaz as etapas do histórico: "voltar" agora sai da ficha de uma vez.
				const abertas = entradasAte(caminho);
				if (abertas > 0) history.go(-abertas);
				return;
			}
			const mensagem = d.erro ?? 'Não foi possível enviar. Tente de novo.';
			const destino = etapaDoCampo(d.campo);
			if (destino) corrigir(destino, { [campoNaTela(d.campo)]: mensagem });
			else erroEnvio = mensagem;
		} catch {
			erroEnvio =
				'Sem conexão. Sua ficha está salva neste aparelho: envie quando a internet voltar.';
		} finally {
			ocupado = false;
		}
	}

	/** Por que cada etapa pergunta o que pergunta. */
	const EXPLICACAO: Record<Etapa, string> = {
		inicio:
			'São três partes curtas. Se precisar parar, o que você preencheu fica guardado neste aparelho.',
		voce: 'Para a equipe saber quem é você e como te chamar.',
		contato: 'Para a equipe falar com você. Só a liderança vê.',
		regiao: MOTIVO_CEP,
		chegada: 'Para a equipe te receber bem e conhecer sua história.',
		agenda:
			'Para marcar PGs e escalas quando você pode. PG é o Pequeno Grupo, a reunião da equipe.',
		talentos: 'Para a equipe montar as escalas com o que você gosta de fazer.',
		foto: 'Ela aparece na sua carta e ajuda a equipe a te reconhecer. Só a equipe vê.',
		medidas: 'Para o Draft, que monta times equilibrados nas gincanas e no Outside.',
		avaliacao: 'De 0 a 10, com sinceridade. Não é prova: a liderança confere depois.',
		revisar: 'Confira o que você preencheu e diga se autoriza o uso pela equipe.'
	};
	const explicacao = $derived(
		menor && etapa === 'contato'
			? 'Para a liderança falar com ele. Só ela vê esse contato.'
			: menor && etapa === 'revisar'
				? 'Confira o que você preencheu antes de enviar.'
				: EXPLICACAO[etapa]
	);
	/** Na etapa da foto, ela ainda está na mesa: só chega à carta ao continuar. */
	const fichaDaCarta = $derived(etapa === 'foto' ? { ...ficha, foto: null } : ficha);
</script>

<svelte:head>
	<title>Sua ficha · Eagles</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<svelte:document onvisibilitychange={guardarAoSair} />

<Arena {cena} passo={posicao} luz={cena === 'etapas' ? trilha.prontas / trilha.partes.length : 1}>
	{#if situacao === 'carregando'}
		<main class="centro">
			<Marca tamanho={48} />
			<p role="status">Abrindo…</p>
		</main>
	{:else if situacao === 'falha'}
		<main class="centro">
			<Marca tamanho={56} comNome />
			<h1>{falha.titulo}</h1>
			<p>{falha.texto}</p>
			<div class="saidas">
				{#if falha.tentar}
					<Botao largura="cheia" onclick={abrirFicha}>Tentar de novo</Botao>
				{:else}
					<Botao largura="cheia" href="/solicitar-cadastro">Solicitar acesso</Botao>
				{/if}
			</div>
		</main>
	{:else if situacao === 'ja_enviada'}
		<main class="centro">
			<Marca tamanho={56} comNome />
			<h1>Sua ficha já foi enviada</h1>
			<p>
				Foi em {enviadaEm?.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}. Agora a
				liderança confere e entra em contato.
			</p>
			<div class="saidas">
				<Botao variante="secundario" largura="cheia" onclick={abrirFicha}>
					Preencher a de outra pessoa
				</Botao>
				<Botao variante="texto" largura="cheia" href="/entrar">Já tenho acesso. Entrar</Botao>
			</div>
		</main>
	{:else if situacao === 'enviado'}
		<FichaEnviada {ficha} menor={enviadoMenor} onrecomecar={recomecar} />
	{:else}
		<div class="grade">
			<main>
				<form
					class="tela"
					novalidate
					bind:this={formulario}
					onsubmit={(e) => {
						e.preventDefault();
						void continuar();
					}}
				>
					<!-- Mesma altura na abertura e nas etapas: ao começar, nada pula. -->
					<div class="topo">
						{#if etapa === 'inicio'}
							<Marca tamanho={30} comNome />
						{:else}
							<TopoDaFicha ficha={fichaDaCarta} {trilha} {brilhos} />
						{/if}
					</div>

					<!-- As duas etapas ficam na mesma célula enquanto uma sai e a outra entra. -->
					<div class="palco">
						{#key etapa}
							<section
								class="etapa"
								class:abertura={etapa === 'inicio'}
								aria-labelledby="titulo-{etapa}"
								style="--de: {deslocamento(direcao, reduzido)}"
								out:sairEtapa={{ direcao, reduzido }}
							>
								<div class="titulo">
									<h1 id="titulo-{etapa}" tabindex="-1">
										{tituloDa(etapa, ficha)}
									</h1>
									<p>{explicacao}</p>
								</div>
								{#if erros.envio}<Aviso tom="erro">{erros.envio}</Aviso>{/if}

								{#if etapa === 'inicio'}
									<Abertura {ficha} {comecou} aoRecomecar={() => (confirmarRecomeco = true)} />
								{:else if etapa === 'voce'}
									<Voce bind:ficha {erros} aoSair={conferirCampo} />
								{:else if etapa === 'contato'}
									<Contato bind:ficha {erros} aoSair={conferirCampo} />
								{:else if etapa === 'regiao'}
									<Regiao bind:ficha {erros} {estadoCep} aoSair={conferirCampo} />
								{:else if etapa === 'chegada'}
									<Chegada bind:ficha {erros} {edicoes} />
								{:else if etapa === 'agenda'}
									<Agenda bind:ficha />
								{:else if etapa === 'talentos'}
									<Talentos bind:ficha />
								{:else if etapa === 'foto'}
									<Foto bind:ficha bind:foto {erros} />
								{:else if etapa === 'medidas'}
									<Medidas bind:ficha {erros} aoSair={conferirCampo} />
								{:else if etapa === 'avaliacao'}
									<Avaliacao bind:ficha />
								{:else if etapa === 'revisar'}
									<Conferencia bind:ficha {erros} {edicoes} aoMudar={(e) => abrir(e, true)} />
								{/if}
							</section>
						{/key}
					</div>

					<div class="rodape">
						{#if erroEnvio}<Aviso tom="erro">{erroEnvio}</Aviso>{/if}
						<div class="botoes">
							{#if etapa !== 'inicio' && !caminho.volta}
								<Botao variante="texto" desabilitado={ocupado} onclick={voltar}>Voltar</Botao>
							{/if}
							<Botao
								tipo="submit"
								largura="cheia"
								variante={pular ? 'secundario' : 'primario'}
								carregando={ocupado}>{rotuloDoBotao}</Botao
							>
						</div>
					</div>
				</form>
			</main>

			<!-- Desktop: o cartão inteiro, ao lado, acompanhando cada resposta. -->
			<aside aria-hidden={etapa === 'inicio'}>
				<div class="carta">
					<CartaoEagles ficha={fichaDaCarta} />
					<Brilho vezes={brilhos} />
				</div>
			</aside>
		</div>

		<Confirmacao
			bind:aberta={confirmarRecomeco}
			titulo="Começar de novo?"
			rotuloConfirmar="Apagar e começar"
			tom="perigo"
			aoConfirmar={recomecar}
		>
			O que você já preencheu neste aparelho será apagado.
		</Confirmacao>
	{/if}
</Arena>

<style>
	.centro {
		min-height: 100dvh;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--esp-3);
		padding: var(--esp-6) var(--esp-4);
		text-align: center;
		color: var(--cor-texto-2);
	}

	.centro h1 {
		color: var(--cor-texto);
	}

	.centro p {
		max-width: 34ch;
		text-wrap: balance;
	}

	.saidas {
		width: min(100%, 320px);
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		margin-top: var(--esp-3);
	}

	/* --- Topo, etapa e rodapé: o botão fica sempre no mesmo lugar -------------- */
	.tela {
		min-height: 100dvh;
		display: grid;
		grid-template-rows: auto 1fr auto;
		padding: calc(var(--esp-3) + env(safe-area-inset-top)) var(--esp-4) 0;
	}

	.topo {
		min-height: 92px;
		margin-bottom: var(--esp-3);
	}

	.palco {
		display: grid;
		min-width: 0;
	}

	.etapa {
		grid-area: 1 / 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	/* Uma entrada só: os blocos vêm do lado para onde a pessoa anda. */
	.etapa > :global(*) {
		animation: entrar-bloco var(--dur-etapa) var(--ease-saida) both;
	}

	.etapa > :global(:nth-child(2)) {
		animation-delay: 40ms;
	}

	.etapa > :global(:nth-child(3)) {
		animation-delay: 70ms;
	}

	.etapa > :global(:nth-child(n + 4)) {
		animation-delay: 90ms;
	}

	@keyframes entrar-bloco {
		from {
			opacity: 0;
			transform: translateX(var(--de));
		}
	}

	.titulo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	h1 {
		font-size: var(--texto-2xl);
		font-weight: 800;
		line-height: 1.15;
		overflow-wrap: anywhere;
	}

	h1:focus {
		outline: none;
	}

	.titulo p {
		color: var(--cor-texto-2);
	}

	.abertura h1 {
		font-size: 2.375rem;
		line-height: 1.05;
		letter-spacing: -0.035em;
	}

	.rodape {
		position: sticky;
		bottom: 0;
		z-index: 2;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		margin-inline: calc(-1 * var(--esp-4));
		padding: var(--esp-5) var(--esp-4) calc(var(--esp-3) + env(safe-area-inset-bottom));
		/* O conteúdo passa por trás e some antes do botão. */
		background: linear-gradient(to top, #14080b 72%, rgb(20 8 11 / 0));
		pointer-events: none;
	}

	.rodape > :global(*) {
		pointer-events: auto;
	}

	.botoes {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: auto;
		grid-template-columns: auto;
		gap: var(--esp-2);
	}

	.botoes:has(> :global(:nth-child(2))) {
		grid-template-columns: auto minmax(0, 1fr);
	}

	.botoes :global(.botao) {
		min-height: 52px;
	}

	/* O campo em foco nunca fica atrás do rodapé. */
	.etapa :global(:is(input, select, textarea, button, .surgir)) {
		scroll-margin-bottom: 112px;
	}

	/* Teclado aberto ou celular deitado: a tela que sobra é para escrever. */
	@media (max-height: 500px) {
		.topo {
			min-height: 0;
		}

		.rodape {
			position: static;
			padding-top: var(--esp-3);
		}
	}

	aside {
		display: none;
	}

	@media (min-width: 960px) {
		.grade {
			display: grid;
			grid-template-columns: minmax(0, 520px) 340px;
			justify-content: center;
			gap: var(--esp-7);
			max-width: 1040px;
			margin-inline: auto;
			padding: var(--esp-6);
		}

		.tela {
			min-height: 0;
			padding: 0;
		}

		.topo {
			min-height: 40px;
		}

		/* Altura mínima da etapa mais comum: o botão não anda a cada troca. */
		.palco {
			min-height: 460px;
		}

		.rodape {
			position: static;
			margin-inline: 0;
			padding: var(--esp-4) 0 0;
			background: none;
		}

		.abertura h1 {
			font-size: 3.25rem;
		}

		aside {
			display: block;
			position: sticky;
			top: var(--esp-6);
			align-self: start;
			padding-top: 52px;
		}

		/* O mesmo canto da carta, para o brilho não passar dele. */
		.carta {
			position: relative;
			border-radius: 20px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.etapa > :global(*) {
			animation-duration: 140ms;
			animation-delay: 0ms;
		}
	}
</style>
