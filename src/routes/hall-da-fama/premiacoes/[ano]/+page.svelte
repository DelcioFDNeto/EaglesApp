<script lang="ts">
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { buscarArrayBuffer } from '$lib/api';
	import Aviso from '$ui/Aviso.svelte';
	import BadgeStatus from '$ui/BadgeStatus.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Icone from '$ui/Icone.svelte';
	import Segmentos, { type OpcaoSegmento } from '$ui/Segmentos.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { toasts } from '$lib/toasts.svelte';
	import EstudioVisual from '$lib/hall/EstudioVisual.svelte';
	import FolhaRegistro from '$lib/hall/FolhaRegistro.svelte';
	import { criarVisualEdicao, visualHall } from '$lib/hall/visual.svelte';
	import {
		ErroHall,
		apagarEdicao,
		buscarEdicao,
		listarAudios,
		pessoasParaIndicar,
		publicarEdicao,
		salvarEdicao,
		voltarParaRascunho
	} from '$lib/hall/api';
	import {
		fotosPorNome,
		marcarVencedor,
		moverCategoria,
		novaChave,
		paraEntrada,
		paraLocal,
		type CategoriaLocal,
		type MembroLocal
	} from '$lib/hall/edicao-local';
	import { criarSomCerimonia } from '$lib/hall/cerimonia/som';
	import {
		AGUIAS_AWARDS,
		AGUIA_AWARD_PADRAO,
		EFEITOS_SOM_AWARD,
		EFEITO_SOM_PADRAO,
		buscarAguiaAward,
		chaveAudioCustom,
		idDoAudioCustom,
		miniaturaDaAguia,
		rotuloTipoAudio,
		type EfeitoSomCategoria
	} from '$shared/hall/aguias-awards';
	import { edicaoEntrada } from '$shared/hall/esquemas';
	import {
		LIMITE_CATEGORIAS,
		LIMITE_REGISTROS,
		juntarNomes,
		nomeDoRegistro,
		problemasDaEdicao
	} from '$shared/hall/regras';
	import type { AudioAwardApi, EdicaoApi, PessoaParaIndicarApi } from '$shared/hall/tipos';
	import { ASSETS_TEMA_STAR_WARS, nomeDoTemaVisual } from '$shared/hall/visual';

	const FALHA = 'Não foi possível concluir. Tente de novo.';
	const somPrevia = criarSomCerimonia();
	const cacheAudiosPrevia = new Map<string, ArrayBuffer>();
	let previaAtivaChave = $state<string | null>(null);
	let carregandoPreviaChave = $state<string | null>(null);

	onMount(() => {
		void visualHall.sincronizarServidor();
		somPrevia.aoMudarTocando((ativo) => {
			if (!ativo) previaAtivaChave = null;
		});
	});

	onDestroy(() => {
		somPrevia.destruir();
	});

	const ano = $derived.by(() => {
		const texto = page.params.ano ?? '';
		return /^\d{4}$/.test(texto) ? Number(texto) : null;
	});

	type Estado = 'carregando' | 'pronto' | 'sem-permissao' | 'nao-encontrada' | 'erro';
	let estado = $state<Estado>('carregando');
	let erroCarga = $state('');
	let edicao = $state<EdicaoApi | null>(null);
	let estudioAberto = $state(false);
	const visualEdicao = criarVisualEdicao((anoSalvo, visual) => {
		if (edicao && edicao.ano === anoSalvo) {
			edicao = { ...edicao, visual };
		}
	});
	const cfgTema = $derived(visualEdicao.config);
	const nomeTemaAtual = $derived(nomeDoTemaVisual(cfgTema));
	const ehStarWarsTema = $derived(cfgTema.efeitos3d.cenarioTema === 'star-wars');
	const starWarsAssetsTema = $derived(ehStarWarsTema && cfgTema.efeitos3d.usarAssetsTematicos);
	let pessoas = $state<PessoaParaIndicarApi[]>([]);
	let audios = $state<AudioAwardApi[]>([]);
	const audiosEfeito = $derived(audios.filter((a) => a.tipo !== 'trilha'));
	const audiosTrilha = $derived(audios.filter((a) => a.tipo === 'trilha'));
	let categorias = $state<CategoriaLocal[]>([]);

	type Revelacao = 'indicados' | 'direto';
	const REVELACAO: OpcaoSegmento<Revelacao>[] = [
		{ valor: 'indicados', rotulo: 'Com indicados' },
		{ valor: 'direto', rotulo: 'Direto' }
	];
	/** As categorias como estão gravadas: a tela compara com elas para saber se há o que salvar. */
	let gravado = $state('');

	let errosCategoria = $state<Record<string, string>>({});
	let conflito = $state<string | null>(null);
	let erroAcao = $state<string | null>(null);
	let problemasServidor = $state<string[]>([]);
	let salvando = $state(false);
	let saindo = false;

	const conteudo = $derived(paraEntrada(categorias, 0).categorias);
	const assinatura = $derived(JSON.stringify(conteudo));
	const mudou = $derived(estado === 'pronto' && assinatura !== gravado);
	const publicada = $derived(edicao?.situacao === 'publicada');
	// Na publicada valem as regras de publicar até para salvar: os resultados nunca ficam
	// sem vencedor. No rascunho, só o que impede gravar.
	const bloqueios = $derived(problemasDaEdicao(conteudo, publicada ? 'publicar' : 'salvar'));
	const faltas = $derived(
		publicada ? [] : problemasDaEdicao(conteudo, 'publicar').filter((p) => !bloqueios.includes(p))
	);

	// ---- Carregar ----------------------------------------------------------------------
	function aplicar(e: EdicaoApi) {
		edicao = e;
		visualEdicao.sincronizarEdicao(e.ano, e.visual);
		categorias = paraLocal(e);
		gravado = JSON.stringify(paraEntrada(categorias, 0).categorias);
	}

	async function carregar(alvo: number | null) {
		conflito = null;
		erroAcao = null;
		problemasServidor = [];
		errosCategoria = {};
		if (alvo === null) {
			estado = 'nao-encontrada';
			return;
		}
		estado = 'carregando';
		try {
			const [e, lista, listaAudios] = await Promise.all([
				buscarEdicao(alvo),
				pessoasParaIndicar(),
				listarAudios().catch(() => [] as AudioAwardApi[])
			]);
			if (alvo !== ano) return;
			pessoas = lista;
			audios = listaAudios;
			aplicar(e);
			estado = 'pronto';
		} catch (err) {
			if (alvo !== ano) return;
			if (err instanceof ErroHall && err.status === 403) estado = 'sem-permissao';
			else if (err instanceof ErroHall && err.status === 404) estado = 'nao-encontrada';
			else {
				erroCarga = err instanceof ErroHall ? err.message : 'Não foi possível abrir a premiação.';
				estado = 'erro';
			}
		}
	}

	$effect(() => {
		const alvo = ano;
		untrack(() => carregar(alvo));
	});

	let confirmarSaida = $state(false);
	let destinoPendente = $state<string | null>(null);

	beforeNavigate((nav) => {
		if (!mudou || saindo) return;
		// Fechar ou recarregar a aba: o navegador pergunta com a caixa dele.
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

	function confirmarDescartarSaida() {
		const alvo = destinoPendente;
		confirmarSaida = false;
		destinoPendente = null;
		saindo = true;
		if (alvo) void goto(alvo);
	}

	async function focar(id: string) {
		await tick();
		document.getElementById(id)?.focus();
	}

	// ---- Categorias ----------------------------------------------------------------------
	const rotulo = (c: CategoriaLocal, i: number) => c.nome.trim() || `Categoria ${i + 1}`;

	function adicionarCategoria() {
		if (categorias.length >= LIMITE_CATEGORIAS) return;
		const chave = novaChave();
		categorias.push({
			chave,
			nome: '',
			tituloTematico: '',
			revelarDireto: false,
			aguia: AGUIA_AWARD_PADRAO,
			efeitoSom: EFEITO_SOM_PADRAO,
			registros: []
		});
		void focar(`categoria-${chave}-nome`);
	}

	function mover(i: number, para: number) {
		const chave = categorias[i]?.chave;
		if (!chave) return;
		categorias = moverCategoria(categorias, i, para);
		// O foco acompanha a categoria; numa ponta, passa para o botão que ainda anda.
		const botao =
			para === 0
				? 'descer'
				: para === categorias.length - 1
					? 'subir'
					: para < i
						? 'subir'
						: 'descer';
		void focar(`categoria-${chave}-${botao}`);
	}

	function limparErro(chave: string) {
		if (!errosCategoria[chave]) return;
		const copia = { ...errosCategoria };
		delete copia[chave];
		errosCategoria = copia;
	}

	let categoriaParaApagar = $state<{ chave: string; nome: string } | null>(null);
	let confirmarCategoria = $state(false);

	function pedirApagarCategoria(c: CategoriaLocal, i: number) {
		if (c.registros.length === 0) {
			tirarCategoria(c.chave);
			return;
		}
		categoriaParaApagar = { chave: c.chave, nome: rotulo(c, i) };
		confirmarCategoria = true;
	}

	function tirarCategoria(chave: string) {
		categorias = categorias.filter((c) => c.chave !== chave);
		limparErro(chave);
		confirmarCategoria = false;
		void focar('adicionar-categoria');
	}

	// ---- Registros -----------------------------------------------------------------------
	let folhaAberta = $state(false);
	let alvoFolha = $state<{ categoria: string; registro: string | null } | null>(null);
	const categoriaDaFolha = $derived(
		alvoFolha ? (categorias.find((c) => c.chave === alvoFolha?.categoria) ?? null) : null
	);
	const registroDaFolha = $derived(
		categoriaDaFolha && alvoFolha?.registro
			? (categoriaDaFolha.registros.find((r) => r.chave === alvoFolha?.registro) ?? null)
			: null
	);
	/** Quem já está em outro registro da categoria: a folha não deixa escolher de novo. */
	const jaNaCategoria = $derived(
		(categoriaDaFolha?.registros ?? [])
			.filter((r) => r.chave !== alvoFolha?.registro)
			.flatMap((r) => r.membros.flatMap((m) => ('pessoaId' in m ? [m.pessoaId] : [])))
	);

	/** A foto de cada nome digitado: o mesmo nome em outra categoria já vem com ela. */
	const fotosDosNomes = $derived(fotosPorNome(categorias));

	function abrirFolha(categoria: string, registro: string | null) {
		alvoFolha = { categoria, registro };
		folhaAberta = true;
	}

	function salvarRegistro(dados: { nomeGrupo: string; membros: MembroLocal[] }) {
		const categoria = categoriaDaFolha;
		if (!categoria) return;
		if (registroDaFolha) {
			registroDaFolha.nomeGrupo = dados.nomeGrupo;
			registroDaFolha.membros = dados.membros;
		} else if (categoria.registros.length < LIMITE_REGISTROS) {
			// Ninguém entra como vencedor sozinho: quem cadastra marca.
			categoria.registros.push({
				chave: novaChave(),
				nomeGrupo: dados.nomeGrupo,
				venceu: false,
				membros: dados.membros
			});
		}
	}

	function tirarRegistro(c: CategoriaLocal, chave: string) {
		c.registros = c.registros.filter((r) => r.chave !== chave);
		void focar(`categoria-${c.chave}-adicionar`);
	}

	function marcar(i: number, chave: string) {
		const c = categorias[i];
		if (c) categorias[i] = marcarVencedor(c, chave);
	}

	async function ouvirEfeitoCategoria(categoria: CategoriaLocal) {
		if (categoria.efeitoSom === 'nenhum') return;
		const customId = idDoAudioCustom(categoria.efeitoSom);
		if (!customId) {
			previaAtivaChave = null;
			somPrevia.desbloquear();
			somPrevia.vencedor(categoria.efeitoSom);
			return;
		}
		if (previaAtivaChave === categoria.chave) {
			somPrevia.parar(120);
			previaAtivaChave = null;
			return;
		}
		const audio = audios.find((a) => a.id === customId);
		if (!audio) {
			toasts.erro('Este áudio personalizado não está mais disponível.');
			return;
		}
		somPrevia.desbloquear();
		let dados = cacheAudiosPrevia.get(audio.id);
		if (!dados) {
			carregandoPreviaChave = categoria.chave;
			const baixado = await buscarArrayBuffer(audio.url);
			carregandoPreviaChave = null;
			if (!baixado) {
				toasts.erro('Não foi possível baixar este áudio para prévia.');
				return;
			}
			dados = baixado;
			cacheAudiosPrevia.set(audio.id, dados);
			somPrevia.registrarPersonalizado(audio.id, dados);
		}
		previaAtivaChave = categoria.chave;
		const ok = await somPrevia.tocarPersonalizado(audio.id);
		if (!ok) {
			previaAtivaChave = null;
			toasts.erro('O navegador não conseguiu reproduzir este áudio.');
		}
	}

	// ---- Salvar --------------------------------------------------------------------------
	async function mostrarPrimeiroErro() {
		await tick();
		const alvo = document.querySelector<HTMLElement>(
			'.edicao-premiacao [aria-invalid="true"], .edicao-premiacao .bloqueios, .edicao-premiacao .falha'
		);
		if (!alvo) return;
		alvo.scrollIntoView({ block: 'center' });
		alvo.focus({ preventScroll: true });
	}

	async function salvar() {
		const atual = edicao;
		if (!atual || salvando) return;
		conflito = null;
		erroAcao = null;
		problemasServidor = [];
		// O que o servidor recusaria: nome de categoria em branco ou longo demais, e as regras.
		const lido = edicaoEntrada.safeParse(paraEntrada(categorias, atual.revisao));
		const erros: Record<string, string> = {};
		const outros: string[] = [];
		if (!lido.success) {
			for (const issue of lido.error.issues) {
				const [raiz, i, campo] = issue.path;
				const chave =
					raiz === 'categorias' &&
					typeof i === 'number' &&
					campo === 'nome' &&
					issue.path.length === 3
						? categorias[i]?.chave
						: undefined;
				if (chave) erros[chave] ??= issue.message;
				else outros.push(issue.message);
			}
		}
		errosCategoria = erros;
		if (!lido.success || bloqueios.length > 0) {
			if (outros.length > 0) {
				erroAcao = 'Confira a premiação.';
				problemasServidor = [...new Set(outros)];
			}
			await mostrarPrimeiroErro();
			return;
		}
		const enviada = assinatura;
		salvando = true;
		try {
			const { revisao } = await salvarEdicao(atual.ano, lido.data);
			atual.revisao = revisao;
			gravado = enviada;
			toasts.sucesso('Alterações salvas');
		} catch (err) {
			if (err instanceof ErroHall && err.status === 409) conflito = err.message;
			else if (err instanceof ErroHall) {
				erroAcao = err.message;
				problemasServidor = err.problemas;
			} else erroAcao = FALHA;
			await mostrarPrimeiroErro();
		} finally {
			salvando = false;
		}
	}

	// ---- Publicar, voltar para rascunho e apagar -----------------------------------------
	let confirmarPublicar = $state(false);
	let publicando = $state(false);
	let voltando = $state(false);
	let confirmarApagar = $state(false);
	let apagando = $state(false);
	let erroApagar = $state<string | undefined>(undefined);

	async function publicar() {
		const atual = edicao;
		if (!atual) return;
		publicando = true;
		erroAcao = null;
		problemasServidor = [];
		try {
			// Só se publica sem mudança pendente: o que está na tela é o que está gravado.
			edicao = await publicarEdicao(atual.ano, atual.revisao);
			toasts.sucesso(`Resultados de ${atual.ano} publicados`);
		} catch (err) {
			if (err instanceof ErroHall && err.status === 409) conflito = err.message;
			else if (err instanceof ErroHall) {
				erroAcao = err.message;
				problemasServidor = err.problemas;
			} else erroAcao = FALHA;
		} finally {
			publicando = false;
			confirmarPublicar = false;
		}
		if (erroAcao || conflito) await mostrarPrimeiroErro();
	}

	async function paraRascunho() {
		const atual = edicao;
		if (!atual || voltando) return;
		voltando = true;
		erroAcao = null;
		problemasServidor = [];
		try {
			const e = await voltarParaRascunho(atual.ano, atual.revisao);
			// As mudanças ainda não salvas continuam na tela.
			atual.situacao = e.situacao;
			atual.publicadaEm = e.publicadaEm;
			atual.revisao = e.revisao;
			toasts.sucesso('A premiação voltou para rascunho');
		} catch (err) {
			if (err instanceof ErroHall && err.status === 409) conflito = err.message;
			else erroAcao = err instanceof ErroHall ? err.message : FALHA;
			await mostrarPrimeiroErro();
		} finally {
			voltando = false;
		}
	}

	async function apagar() {
		const atual = edicao;
		if (!atual) return;
		apagando = true;
		erroApagar = undefined;
		try {
			await apagarEdicao(atual.ano, atual.revisao);
			saindo = true;
			confirmarApagar = false;
			toasts.sucesso(`Premiação de ${atual.ano} apagada`);
			await goto('/hall-da-fama/premiacoes');
		} catch (err) {
			erroApagar = err instanceof ErroHall ? err.message : FALHA;
		} finally {
			apagando = false;
		}
	}
</script>

<svelte:head>
	<title>{ano ? `Eagles Awards ${ano}` : 'Eagles Awards'} · Eagles</title>
</svelte:head>

<main class="conteudo edicao-premiacao">
	<div class="pilha">
		<a href="/hall-da-fama/premiacoes" class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>Eagles Awards</span>
		</a>

		<header class="cabecalho-tela">
			<div class="titulo">
				<h1>Eagles Awards{ano ? ` ${ano}` : ''}</h1>
				{#if estado === 'pronto' && edicao}
					<BadgeStatus
						texto={publicada ? 'Publicada' : 'Rascunho'}
						tom={publicada ? 'sucesso' : 'aviso'}
					/>
				{/if}
			</div>
			{#if estado === 'pronto'}
				<p class="sub">
					{publicada
						? 'Os membros já veem os vencedores. Mudanças salvas aparecem para eles na hora.'
						: 'A ordem das categorias é a ordem da cerimônia.'}
				</p>
			{/if}
		</header>

		{#if estado === 'carregando'}
			<Esqueleto variante="blocos" linhas={5} rotulo="Carregando premiação" />
		{:else if estado === 'sem-permissao'}
			<Vazio icone="cadeado" titulo="Só líderes e conselheiros cuidam do Eagles Awards." />
		{:else if estado === 'nao-encontrada'}
			<Vazio
				icone="trofeu"
				titulo="Premiação não encontrada"
				descricao="Ela pode ter sido apagada."
			>
				{#snippet acao()}
					<Botao variante="secundario" href="/hall-da-fama/premiacoes">Ver as premiações</Botao>
				{/snippet}
			</Vazio>
		{:else if estado === 'erro'}
			<Aviso tom="erro">{erroCarga}</Aviso>
			<div>
				<Botao variante="secundario" onclick={() => carregar(ano)}>Tentar de novo</Botao>
			</div>
		{:else if edicao}
			<section
				class="cartao-tema-edicao"
				style={visualEdicao.estiloCss}
				aria-label="Tema visual de {edicao.ano}"
			>
				<div class="tema-edicao-info">
					<span class="tema-edicao-amostras" aria-hidden="true">
						<span style:background={cfgTema.cores.fundoSecundario}></span>
						<span style:background={cfgTema.cores.destaque}></span>
						<span style:background={cfgTema.cores.acento}></span>
					</span>
					<div class="tema-edicao-textos">
						<div class="tema-edicao-topo">
							<strong>Tema visual de {edicao.ano}: {nomeTemaAtual}</strong>
							<span class="tema-edicao-selo" class:fixo={visualEdicao.temaProprioSalvo}>
								{visualEdicao.temaProprioSalvo ? 'Tema próprio do ano' : 'Padrão global do Hall'}
							</span>
						</div>
						<p>
							{visualEdicao.temaProprioSalvo
								? `Ao visitar ${edicao.ano} nos resultados ou na cerimônia, este tema fica sempre ativo — independente do Estúdio 3D global.`
								: `Por enquanto esta edição acompanha o visual global. Personalize e salve para fixar o tema exclusivo de ${edicao.ano}.`}
						</p>
					</div>
				</div>
				<div class="tema-edicao-acoes">
					{#if starWarsAssetsTema}
						<img
							class="tema-edicao-brasao"
							src={ASSETS_TEMA_STAR_WARS.brasao}
							alt=""
							width="34"
							height="34"
							aria-hidden="true"
							decoding="async"
						/>
					{/if}
					<button
						type="button"
						class="btn-tema-edicao"
						onclick={() => (estudioAberto = true)}
					>
						<Icone nome="paleta" tamanho={16} />
						<span>Personalizar tema</span>
					</button>
				</div>
			</section>

			{#if categorias.length > 0}
				<ol class="categorias">
					{#each categorias as categoria, i (categoria.chave)}
						{@const nomeVisivel = rotulo(categoria, i)}
						{@const aguiaAtual = buscarAguiaAward(categoria.aguia)}
						{@const thumbAtual = miniaturaDaAguia(aguiaAtual)}
						<li class="categoria">
							<div class="topo-categoria">
								<span class="posicao" aria-hidden="true">{i + 1}</span>
								<div class="nome-categoria">
									<Campo
										id="categoria-{categoria.chave}-nome"
										rotulo="Nome da categoria"
										bind:valor={categoria.nome}
										maxlength={60}
										autocomplete="off"
										erro={errosCategoria[categoria.chave]}
										oninput={() => limparErro(categoria.chave)}
									/>
									<Campo
										id="categoria-{categoria.chave}-tema"
										rotulo="Título temático (opcional)"
										bind:valor={categoria.tituloTematico}
										maxlength={60}
										autocomplete="off"
										ajuda="Aparece acima do nome na cerimônia e nos resultados, como título de filme ou episódio."
									/>
								</div>
							</div>
							<div class="ordem">
								<Botao
									variante="texto"
									tamanho="compacto"
									id="categoria-{categoria.chave}-subir"
									desabilitado={i === 0}
									onclick={() => mover(i, i - 1)}
								>
									Subir
								</Botao>
								<Botao
									variante="texto"
									tamanho="compacto"
									id="categoria-{categoria.chave}-descer"
									desabilitado={i === categorias.length - 1}
									onclick={() => mover(i, i + 1)}
								>
									Descer
								</Botao>
								<Botao
									variante="texto"
									tamanho="compacto"
									class="apagar-categoria"
									onclick={() => pedirApagarCategoria(categoria, i)}
								>
									<Icone nome="lixeira" tamanho={14} />
									Apagar categoria
								</Botao>
							</div>

							{#if categoria.registros.length > 0}
								{@const qtdVencedores = categoria.registros.filter((r) => r.venceu).length}
								<p class="dica">
									{categoria.registros.length > 1
										? qtdVencedores > 1
											? `Empate: ${qtdVencedores} vencedores marcados — cada vencedor terá seu próprio card.`
											: 'Marque um ou mais vencedores (em caso de empate).'
										: categoria.registros[0]?.venceu
											? categoria.registros[0].membros.length > 1
												? 'Um registro em grupo: cada integrante terá seu próprio card.'
												: 'Um registro só: é um título direto.'
											: 'Um registro só: é um título direto. Marque-o como vencedor.'}
								</p>
								<div class="registros" role="group" aria-label="Vencedores de {nomeVisivel}">
									{#each categoria.registros as registro (registro.chave)}
										{@const nome = nomeDoRegistro(registro)}
										{@const grupoComNome =
											registro.membros.length > 1 && !!registro.nomeGrupo.trim()}
										<div class="registro" class:vencedor={registro.venceu}>
											<label class="escolha">
												<input
													type="checkbox"
													name="vencedor-{categoria.chave}"
													value={registro.chave}
													checked={registro.venceu}
													onchange={() => marcar(i, registro.chave)}
												/>
												<span class="nome-registro">
													<span class="nome">{nome}</span>
													{#if grupoComNome}
														<span class="membros"
															>{juntarNomes(registro.membros.map((m) => m.nome))}</span
														>
													{/if}
													{#if registro.venceu}
														<span class="selo" aria-hidden="true">
															<Icone nome="trofeu" tamanho={13} />
															Vencedor
														</span>
													{/if}
												</span>
											</label>
											<div class="acoes-registro">
												<Botao
													variante="texto"
													tamanho="compacto"
													aria-label="Editar {nome}"
													onclick={() => abrirFolha(categoria.chave, registro.chave)}
												>
													Editar
												</Botao>
												<Botao
													variante="texto"
													tamanho="compacto"
													aria-label="Tirar {nome}"
													onclick={() => tirarRegistro(categoria, registro.chave)}
												>
													Tirar
												</Botao>
											</div>
										</div>
									{/each}
								</div>
							{:else}
								<p class="dica">
									Nenhum registro ainda. Com um só, a categoria vira título direto.
								</p>
							{/if}

							<div class="adicionar-registro">
								<Botao
									variante="secundario"
									tamanho="compacto"
									id="categoria-{categoria.chave}-adicionar"
									desabilitado={categoria.registros.length >= LIMITE_REGISTROS}
									onclick={() => abrirFolha(categoria.chave, null)}
								>
									<Icone nome="plus" tamanho={14} />
									Adicionar registro
								</Botao>
								<span class="ajuda">Até {LIMITE_REGISTROS} registros.</span>
							</div>

							<!-- Com um registro só, a categoria já é revelada direto. -->
							{#if categoria.registros.length >= 2}
								<div class="revelacao">
									<span class="rotulo-revelacao" aria-hidden="true">Como revelar na cerimônia</span>
									<Segmentos
										opcoes={REVELACAO}
										valor={categoria.revelarDireto ? 'direto' : 'indicados'}
										rotuloGrupo="Como revelar {nomeVisivel} na cerimônia"
										papel="radiogroup"
										aoTrocar={(v) => (categoria.revelarDireto = v === 'direto')}
									/>
									<p class="dica">
										{categoria.revelarDireto
											? 'Do título direto ao vencedor. Os indicados aparecem só nos cards.'
											: 'Os indicados entram um a um, e depois vem o vencedor.'}
									</p>
								</div>
							{/if}

							<div class="estilo-palco">
								<details class="seletor-aguia">
									<summary class="resumo-aguia">
										<span class="resumo-aguia-esq">
											<span class="miniatura-aguia grande" aria-hidden="true">
												{#if thumbAtual}
													<img
														src={thumbAtual}
														alt=""
														width="40"
														height="40"
														loading="lazy"
														decoding="async"
													/>
												{/if}
											</span>
											<span class="resumo-aguia-texto">
												<span class="rotulo-revelacao">Águia da categoria</span>
												<span class="nome-aguia-atual">{aguiaAtual.rotulo}</span>
											</span>
										</span>
										<span class="trocar-aguia">Trocar</span>
									</summary>
									<div class="grade-aguias" role="radiogroup" aria-label="Águia de {nomeVisivel}">
										{#each AGUIAS_AWARDS as item (item.chave)}
											{@const ativa = categoria.aguia === item.chave}
											{@const thumb = miniaturaDaAguia(item)}
											<button
												type="button"
												role="radio"
												aria-checked={ativa}
												class="opcao-aguia"
												class:ativa
												onclick={(e) => {
													categoria.aguia = item.chave;
													e.currentTarget.closest('details')?.removeAttribute('open');
												}}
											>
												<span class="miniatura-aguia" aria-hidden="true">
													{#if thumb}
														<img
															src={thumb}
															alt=""
															width="44"
															height="44"
															loading="lazy"
															decoding="async"
														/>
													{/if}
												</span>
												<span class="rotulo-aguia">{item.rotulo}</span>
											</button>
										{/each}
									</div>
								</details>

								<div class="campo-estilo">
									<div class="topo-som">
										<label class="rotulo-revelacao" for="categoria-{categoria.chave}-som">
											Efeito sonoro ao revelar
										</label>
										<a class="link-audios" href="/hall-da-fama/premiacoes/audios">
											Gerenciar áudios
										</a>
									</div>
									<div class="linha-som">
										<select
											id="categoria-{categoria.chave}-som"
											value={categoria.efeitoSom}
											onchange={(e) => {
												if (previaAtivaChave === categoria.chave) {
													somPrevia.parar(120);
													previaAtivaChave = null;
												}
												categoria.efeitoSom = e.currentTarget.value as EfeitoSomCategoria;
											}}
										>
											{#if audiosEfeito.length > 0}
												<optgroup label="Áudios personalizados">
													{#each audiosEfeito as a (a.id)}
														<option value={chaveAudioCustom(a.id)}>
															{a.nome} ({rotuloTipoAudio(a.tipo)})
														</option>
													{/each}
												</optgroup>
											{/if}
											{#if audiosTrilha.length > 0}
												<optgroup label="Trilhas sonoras">
													{#each audiosTrilha as a (a.id)}
														<option value={chaveAudioCustom(a.id)}>
															{a.nome} ({rotuloTipoAudio(a.tipo)})
														</option>
													{/each}
												</optgroup>
											{/if}
											<optgroup label="Efeitos prontos">
												{#each EFEITOS_SOM_AWARD as ef (ef.chave)}
													<option value={ef.chave}>{ef.rotulo} — {ef.descricao}</option>
												{/each}
											</optgroup>
										</select>
										<button
											type="button"
											class="testar-som"
											class:tocando={previaAtivaChave === categoria.chave}
											disabled={categoria.efeitoSom === 'nenhum' ||
												carregandoPreviaChave === categoria.chave}
											aria-label={previaAtivaChave === categoria.chave
												? `Parar áudio de ${nomeVisivel}`
												: `Ouvir efeito sonoro de ${nomeVisivel}`}
											onclick={() => ouvirEfeitoCategoria(categoria)}
										>
											<Icone
												nome={previaAtivaChave === categoria.chave ? 'som_mudo' : 'som'}
												tamanho={16}
											/>
											<span>{previaAtivaChave === categoria.chave ? 'Parar' : 'Ouvir'}</span>
										</button>
									</div>
								</div>
							</div>
						</li>
					{/each}
				</ol>
			{/if}

			<div class="adicionar-categoria">
				<Botao
					variante="secundario"
					id="adicionar-categoria"
					desabilitado={categorias.length >= LIMITE_CATEGORIAS}
					onclick={adicionarCategoria}
				>
					<Icone nome="plus" tamanho={16} />
					Adicionar categoria
				</Botao>
				{#if categorias.length >= LIMITE_CATEGORIAS}
					<span class="ajuda">Até {LIMITE_CATEGORIAS} categorias.</span>
				{/if}
			</div>

			<section class="fechamento" aria-label="Salvar e publicar">
				{#if bloqueios.length > 0}
					<Aviso tom="erro" titulo="Para salvar, corrija:" class="bloqueios" tabindex="-1">
						<ul class="problemas">
							{#each bloqueios as p, i (i)}<li>{p}</li>{/each}
						</ul>
					</Aviso>
				{/if}
				{#if faltas.length > 0}
					<Aviso tom="aviso" titulo="Para publicar, falta:">
						<ul class="problemas">
							{#each faltas as p, i (i)}<li>{p}</li>{/each}
						</ul>
					</Aviso>
				{/if}
				{#if conflito}
					<Aviso tom="erro" class="falha" tabindex="-1">{conflito}</Aviso>
					<div>
						<Botao variante="secundario" onclick={() => carregar(ano)}>Recarregar</Botao>
					</div>
				{/if}
				{#if erroAcao}
					{#if problemasServidor.length > 0}
						<Aviso tom="erro" titulo={erroAcao} class="falha" tabindex="-1">
							<ul class="problemas">
								{#each problemasServidor as p, i (i)}<li>{p}</li>{/each}
							</ul>
						</Aviso>
					{:else}
						<Aviso tom="erro" class="falha" tabindex="-1">{erroAcao}</Aviso>
					{/if}
				{/if}

				<div class="acoes-edicao">
					{#if mudou}
						<Botao largura="cheia" carregando={salvando} onclick={salvar}>Salvar alterações</Botao>
					{/if}
					<Botao
						variante="secundario"
						largura="cheia"
						href="/hall-da-fama/cerimonia/{edicao.ano}"
						desabilitado={mudou}
					>
						Abrir cerimônia
					</Botao>
					{#if mudou}
						<p class="ajuda">
							{publicada
								? 'Salve antes de abrir a cerimônia.'
								: 'Salve antes de abrir a cerimônia ou publicar.'}
						</p>
					{/if}
					{#if publicada}
						<Botao
							variante="secundario"
							largura="cheia"
							carregando={voltando}
							onclick={paraRascunho}
						>
							Voltar para rascunho
						</Botao>
					{:else}
						<Botao
							variante="secundario"
							largura="cheia"
							desabilitado={mudou || faltas.length > 0 || bloqueios.length > 0}
							onclick={() => (confirmarPublicar = true)}
						>
							Publicar resultados
						</Botao>
						<Botao variante="texto" largura="cheia" onclick={() => (confirmarApagar = true)}>
							Apagar premiação
						</Botao>
					{/if}
				</div>
			</section>
		{/if}
	</div>
</main>

<FolhaRegistro
	bind:aberta={folhaAberta}
	registro={registroDaFolha}
	{pessoas}
	{jaNaCategoria}
	{fotosDosNomes}
	aoSalvar={salvarRegistro}
/>

<Confirmacao
	bind:aberta={confirmarPublicar}
	titulo="Publicar resultados de {edicao?.ano ?? ano}?"
	rotuloConfirmar="Publicar"
	carregando={publicando}
	aoConfirmar={publicar}
>
	Os membros passam a ver os vencedores, e quem ganhou recebe o selo no cartão.
</Confirmacao>

<Confirmacao
	bind:aberta={confirmarApagar}
	titulo="Apagar a premiação de {edicao?.ano ?? ano}?"
	rotuloConfirmar="Apagar"
	tom="perigo"
	carregando={apagando}
	erro={erroApagar}
	aoConfirmar={apagar}
>
	As categorias e os registros saem junto.
</Confirmacao>

<Confirmacao
	bind:aberta={confirmarCategoria}
	titulo="Apagar a categoria {categoriaParaApagar?.nome ?? ''}?"
	rotuloConfirmar="Apagar"
	tom="perigo"
	aoConfirmar={() => {
		if (categoriaParaApagar) tirarCategoria(categoriaParaApagar.chave);
	}}
>
	Os registros dela saem junto. Nada muda na premiação até você salvar.
</Confirmacao>

<Confirmacao
	bind:aberta={confirmarSaida}
	titulo="Sair sem salvar?"
	rotuloConfirmar="Sair sem salvar"
	tom="perigo"
	aoConfirmar={confirmarDescartarSaida}
>
	As alterações feitas nesta premiação serão descartadas.
</Confirmacao>

<EstudioVisual
	bind:aberto={estudioAberto}
	podeGerenciar={true}
	contexto="hall"
	controladorEdicao={edicao ? visualEdicao : null}
	somenteEdicao={true}
/>

<style>
	.titulo {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2) var(--esp-3);
	}

	.cartao-tema-edicao {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
		border-radius: var(--raio-lg);
		border: 1px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.34);
		background: linear-gradient(
			135deg,
			var(--hall-fundo-2, #251015),
			var(--hall-fundo-1, #14080b)
		);
		color: #f4eeee;
		box-shadow: 0 10px 24px rgba(0, 0, 0, 0.24);
	}

	.tema-edicao-info {
		display: flex;
		align-items: flex-start;
		gap: var(--esp-3);
		flex: 1 1 260px;
		min-width: 0;
	}

	.tema-edicao-amostras {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 4px;
		margin-top: 3px;
		padding: 4px 6px;
		border-radius: 999px;
		border: 1px solid rgba(255, 241, 184, 0.2);
		background: rgba(0, 0, 0, 0.32);
	}

	.tema-edicao-amostras span {
		width: 11px;
		height: 11px;
		border-radius: 50%;
		border: 1px solid rgba(255, 255, 255, 0.28);
	}

	.tema-edicao-textos {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.tema-edicao-topo {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px 10px;
	}

	.tema-edicao-topo strong {
		font-size: var(--texto-sm);
		color: var(--hall-brilho, #fff1b8);
	}

	.tema-edicao-selo {
		padding: 2px 8px;
		border-radius: 999px;
		font-size: 11px;
		font-weight: 700;
		border: 1px solid rgba(255, 241, 184, 0.22);
		background: rgba(255, 255, 255, 0.08);
		color: #e6d6d8;
	}

	.tema-edicao-selo.fixo {
		border-color: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.55);
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.18);
		color: var(--hall-brilho, #fff1b8);
	}

	.tema-edicao-textos p {
		margin: 0;
		font-size: 12.5px;
		line-height: 1.4;
		color: #d6c3c6;
	}

	.tema-edicao-acoes {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
	}

	.tema-edicao-brasao {
		width: 34px;
		height: 34px;
		object-fit: contain;
		filter: drop-shadow(0 0 8px rgba(var(--hall-acento-rgb, 255, 51, 75), 0.6));
	}

	.btn-tema-edicao {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: var(--toque-min);
		padding: 0 14px;
		border-radius: var(--raio);
		border: 1px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.48);
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.16);
		color: var(--hall-brilho, #fff1b8);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 700;
		cursor: pointer;
		white-space: nowrap;
		transition:
			background-color 150ms var(--ease-saida),
			border-color 150ms var(--ease-saida);
	}

	.btn-tema-edicao:hover {
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.28);
		border-color: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.72);
	}

	.categorias {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.categoria {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
	}

	.topo-categoria {
		display: flex;
		align-items: flex-start;
		gap: var(--esp-3);
	}

	/* A posição na cerimônia: a ordem das categorias é a ordem em que elas sobem ao palco. */
	.posicao {
		flex: none;
		width: 36px;
		height: 36px;
		/* Alinha com o input abaixo do rótulo, acompanhando o tamanho da fonte do usuário. */
		margin-top: calc(1.4em + var(--esp-2) + 4px);
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: 50%;
		background: color-mix(in srgb, var(--mod-hall) 16%, transparent);
		color: var(--mod-hall);
		font-family: var(--fonte-titulo);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.nome-categoria {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.ordem {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-1) var(--esp-2);
		margin: calc(-1 * var(--esp-2)) 0 0 calc(-1 * var(--esp-2));
	}

	.ordem :global(.botao.apagar-categoria) {
		margin-left: auto;
		color: var(--cor-erro);
	}

	.dica {
		margin: 0;
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.registros {
		display: flex;
		flex-direction: column;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		overflow: hidden;
	}

	.registro {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		padding: var(--esp-2) var(--esp-2) var(--esp-2) var(--esp-3);
		background: var(--cor-superficie);
	}

	.registro + .registro {
		border-top: 1px solid var(--cor-linha);
	}

	.registro.vencedor {
		background: color-mix(in srgb, var(--mod-hall) 10%, var(--cor-superficie));
	}

	.escolha {
		flex: 1;
		min-width: 0;
		min-height: var(--toque-min);
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		cursor: pointer;
	}

	.escolha input {
		flex: none;
		width: 20px;
		height: 20px;
		accent-color: var(--mod-hall);
	}

	.nome-registro {
		min-width: 0;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 2px;
		padding-block: var(--esp-1);
	}

	.nome {
		font-weight: 600;
		color: var(--cor-texto);
		overflow-wrap: anywhere;
	}

	.membros {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.selo {
		margin-top: 2px;
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 2px 8px;
		border-radius: 999px;
		background: color-mix(in srgb, var(--mod-hall) 18%, transparent);
		color: var(--mod-hall);
		font-size: 12px;
		font-weight: 700;
	}

	.acoes-registro {
		flex: none;
		display: flex;
	}

	.acoes-registro :global(.botao),
	.ordem :global(.botao) {
		padding-inline: var(--esp-2);
	}

	.revelacao {
		display: grid;
		justify-items: start;
		gap: var(--esp-2);
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	.estilo-palco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	.campo-estilo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.seletor-aguia {
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie-2);
	}

	.resumo-aguia {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
		min-height: 54px;
		padding: var(--esp-2) var(--esp-3);
		cursor: pointer;
		list-style: none;
		user-select: none;
	}

	.resumo-aguia::-webkit-details-marker {
		display: none;
	}

	.resumo-aguia:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: -2px;
		border-radius: var(--raio);
	}

	.resumo-aguia-esq {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-width: 0;
	}

	.resumo-aguia-texto {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.nome-aguia-atual {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
		overflow-wrap: anywhere;
	}

	.trocar-aguia {
		flex: none;
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-primaria);
	}

	.grade-aguias {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
		gap: var(--esp-2);
		padding: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
		background: var(--cor-superficie);
		border-radius: 0 0 var(--raio) var(--raio);
	}

	.opcao-aguia {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: flex-start;
		gap: 6px;
		min-height: 88px;
		padding: 8px 6px;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie-2);
		color: var(--cor-texto);
		font: inherit;
		font-size: 12px;
		font-weight: 600;
		line-height: 1.2;
		text-align: center;
		cursor: pointer;
		touch-action: manipulation;
		transition:
			border-color 150ms var(--ease-saida),
			background-color 150ms var(--ease-saida),
			transform var(--dur-toque) var(--ease-saida);
	}

	.opcao-aguia.ativa {
		border-color: var(--mod-hall);
		background: color-mix(in srgb, var(--mod-hall) 16%, var(--cor-superficie));
		box-shadow: 0 0 0 1px color-mix(in srgb, var(--mod-hall) 40%, transparent);
	}

	@media (hover: hover) {
		.opcao-aguia:hover {
			border-color: var(--cor-linha-forte);
		}
	}

	.opcao-aguia:active {
		transform: scale(0.97);
	}

	.opcao-aguia:focus-visible,
	.testar-som:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	.miniatura-aguia {
		width: 48px;
		height: 48px;
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border-radius: 10px;
		background: radial-gradient(circle, #431720 0%, #170809 100%);
		border: 1px solid rgba(242, 193, 78, 0.35);
		overflow: hidden;
		padding: 3px;
		box-sizing: border-box;
	}

	.miniatura-aguia.grande {
		width: 44px;
		height: 44px;
	}

	.miniatura-aguia img {
		width: 100%;
		height: 100%;
		object-fit: contain;
	}

	.rotulo-aguia {
		overflow-wrap: anywhere;
	}

	.topo-som {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--esp-1) var(--esp-2);
	}

	.link-audios {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--mod-hall);
		text-decoration: none;
	}

	.link-audios:hover {
		text-decoration: underline;
	}

	.link-audios:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
		border-radius: 4px;
	}

	.linha-som {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
	}

	.testar-som.tocando {
		border-color: var(--mod-hall);
		background: color-mix(in srgb, var(--mod-hall) 16%, var(--cor-superficie));
		color: var(--mod-hall);
	}

	.linha-som select {
		flex: 1;
		min-width: 0;
	}

	.testar-som {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
		touch-action: manipulation;
		transition:
			background-color 150ms var(--ease-saida),
			border-color 150ms var(--ease-saida),
			transform var(--dur-toque) var(--ease-saida);
	}

	.testar-som:disabled {
		opacity: 0.45;
		cursor: default;
	}

	@media (hover: hover) {
		.testar-som:not(:disabled):hover {
			background: var(--cor-superficie-2);
			border-color: var(--mod-hall);
		}
	}

	.testar-som:not(:disabled):active {
		transform: scale(0.96);
	}

	.rotulo-revelacao {
		font-size: var(--texto-sm);
		font-weight: 600;
	}

	.adicionar-registro,
	.adicionar-categoria {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2) var(--esp-3);
	}

	.ajuda {
		margin: 0;
		font-size: var(--texto-sm);
		color: var(--cor-texto-3);
	}

	.fechamento {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding-top: var(--esp-2);
	}

	.problemas {
		margin: var(--esp-1) 0 0;
		padding-left: 1.1em;
	}

	.acoes-edicao {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	@media (min-width: 720px) {
		.acoes-edicao {
			max-width: 360px;
		}
	}
</style>
