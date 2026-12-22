<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Marca from '$ui/Marca.svelte';
	import Arena from '$lib/arena/Arena.svelte';
	import CartaoEagles from '$lib/cadastro/CartaoEagles.svelte';
	import Escolhas from '$lib/cadastro/Escolhas.svelte';
	import FichaEnviada from '$lib/cadastro/FichaEnviada.svelte';
	import { ICONES } from '$lib/cadastro/icones';
	import NotaEixo from '$lib/cadastro/NotaEixo.svelte';
	import TrilhaVoo from '$lib/cadastro/TrilhaVoo.svelte';
	import { entrarEtapa, sairEtapa } from '$lib/cadastro/transicoes';
	import { movimentoReduzido } from '$lib/transicoes';
	import {
		FICHA_VAZIA,
		TITULO_ETAPA,
		apagarRascunho,
		ehMenor,
		etapaDoCampo,
		etapasPara,
		idadeDa,
		lerRascunho,
		paraEnvio,
		salvarRascunho,
		validarEtapa,
		type Erros,
		type Etapa,
		type Ficha
	} from '$lib/cadastro/estado';
	import {
		COMO_CONHECEU,
		DIAS,
		MOTIVO_CEP,
		TALENTOS,
		TURNOS,
		anosDeEntrada,
		formatarCep,
		formatarEntradaEquipe,
		normalizarCep,
		rotuloDe,
		rotuloEdicaoOutside,
		type EdicaoOutside,
		type ModoEntradaEquipe
	} from '$shared/cadastro';
	import { ATRIBUTOS, LATERALIDADES, TAMANHOS_CAMISETA } from '$shared/atributos';
	import { api } from '$lib/api';
	import { fotoParaFicha } from '$lib/imagem';

	const token = page.params.token ?? '';

	type Situacao = 'carregando' | 'invalido' | 'preenchendo' | 'enviado';
	let situacao = $state<Situacao>('carregando');
	let erroLink = $state('');

	let ficha = $state<Ficha>(structuredClone(FICHA_VAZIA));
	let etapa = $state<Etapa>('inicio');
	/** Para a animação: a próxima etapa entra pela direita; voltar, pela esquerda. */
	let direcao = $state<'frente' | 'tras'>('frente');
	let erros = $state<Erros>({});
	let erroEnvio = $state('');
	let enviando = $state(false);
	let rascunhoAchado = $state(false);
	let enviadoMenor = $state(false);
	let edicoesOutside = $state<EdicaoOutside[]>([]);
	const anosEntrada = anosDeEntrada();

	const opcoesEntradaModo = $derived(
		edicoesOutside.length > 0
			? [
					{ chave: 'outside', rotulo: 'Por uma edição do Outside' },
					{ chave: 'ano', rotulo: 'Escolher só o ano' },
					{ chave: 'sem_outside', rotulo: 'Ainda não fui a um Outside' }
				]
			: [
					{ chave: 'ano', rotulo: 'Escolher o ano de entrada' },
					{ chave: 'sem_outside', rotulo: 'Ainda não fui a um Outside' }
				]
	);

	const opcoesOutside = $derived(
		edicoesOutside.map((e) => ({ chave: e.id, rotulo: rotuloEdicaoOutside(e) }))
	);

	const resumoEntrada = $derived.by(() => {
		if (ficha.entradaModo === 'outside' && ficha.entradaOutsideId) {
			const ed = edicoesOutside.find((e) => e.id === ficha.entradaOutsideId);
			return ed
				? formatarEntradaEquipe(
						{ ano: ed.ano, outsideId: ed.id, outsideNome: ed.nome, aindaSemOutside: false },
						{ primeiraPessoa: true }
					)
				: null;
		}
		if (ficha.entradaModo === 'sem_outside') {
			return formatarEntradaEquipe(
				{
					ano: ficha.entradaAno ? Number(ficha.entradaAno) : null,
					outsideId: null,
					outsideNome: null,
					aindaSemOutside: true
				},
				{ primeiraPessoa: true }
			);
		}
		if (ficha.entradaModo === 'ano' && ficha.entradaAno) {
			return formatarEntradaEquipe(
				{
					ano: Number(ficha.entradaAno),
					outsideId: null,
					outsideNome: null,
					aindaSemOutside: false
				},
				{ primeiraPessoa: true }
			);
		}
		return null;
	});

	function selecionarModoEntrada(modo: ModoEntradaEquipe | null) {
		ficha.entradaModo = modo;
		if (modo !== 'outside') ficha.entradaOutsideId = null;
		if (modo === 'outside' || modo === null) ficha.entradaAno = '';
		const { entradaAno: _a, entradaOutsideId: _o, ...resto } = erros;
		erros = resto;
	}

	function selecionarEdicaoOutside(id: string | null) {
		ficha.entradaOutsideId = id;
		const { entradaOutsideId: _, ...resto } = erros;
		erros = resto;
	}

	const etapas = $derived(etapasPara(ficha));
	const posicao = $derived(Math.max(0, etapas.indexOf(etapa)));
	const menor = $derived(ehMenor(ficha));
	const idade = $derived(idadeDa(ficha));
	let tituloEl: HTMLElement | undefined = $state();

	/** Composição do cenário: abertura, etapas (a "câmera" anda a cada etapa) ou final. */
	const cena = $derived(
		situacao === 'enviado'
			? 'final'
			: situacao === 'preenchendo' && etapa !== 'inicio'
				? 'etapas'
				: 'abertura'
	);
	const reduzido = movimentoReduzido();

	onMount(async () => {
		try {
			const res = await api.get(`/api/cadastro/publico/${token}`);
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erroLink = d.erro ?? 'Este link de cadastro não vale mais.';
				situacao = 'invalido';
				return;
			}
			edicoesOutside = Array.isArray(d.edicoesOutside) ? d.edicoesOutside : [];
		} catch {
			erroLink = 'Sem conexão. Abra o link de novo quando tiver internet.';
			situacao = 'invalido';
			return;
		}
		const r = lerRascunho(token);
		if (r && r.etapa !== 'inicio') {
			// Se o rascunho apontava para uma edição do Outside que não está mais ativa, limpa o id.
			if (
				r.ficha.entradaOutsideId &&
				!edicoesOutside.some((e) => e.id === r.ficha.entradaOutsideId)
			) {
				r.ficha.entradaOutsideId = null;
				if (edicoesOutside.length === 0 && r.ficha.entradaModo === 'outside') {
					r.ficha.entradaModo = null;
				}
			}
			ficha = r.ficha;
			rascunhoAchado = true;
		}
		situacao = 'preenchendo';
	});

	// Rascunho no aparelho, a cada mudança (depois de começar).
	let relogio: ReturnType<typeof setTimeout> | undefined;
	$effect(() => {
		const instantaneo = $state.snapshot(ficha);
		const etapaAtual = etapa;
		if (situacao !== 'preenchendo' || etapaAtual === 'inicio') return;
		clearTimeout(relogio);
		relogio = setTimeout(() => salvarRascunho(token, etapaAtual, instantaneo as Ficha), 400);
	});

	// A arte da tela final chega enquanto a pessoa revisa a ficha.
	$effect(() => {
		if (etapa !== 'revisar') return;
		for (const arte of ['brasao-asa', 'brasao-corpo', 'aguia-com-estrela']) {
			new Image().src = `/arte/${arte}.webp`;
		}
	});

	async function irPara(proxima: Etapa, sentido: 'frente' | 'tras') {
		direcao = sentido;
		etapa = proxima;
		erros = {};
		await tick();
		window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
		// Leitor de tela e teclado começam pelo título da nova etapa.
		tituloEl?.focus();
	}

	function continuar() {
		const e = validarEtapa(etapa, ficha);
		erros = e;
		if (Object.keys(e).length > 0) {
			tick().then(() =>
				document.querySelector<HTMLElement>('.etapa [aria-invalid="true"], .etapa .erro')?.focus?.()
			);
			return;
		}
		const lista = etapasPara(ficha);
		const proxima = lista[lista.indexOf(etapa) + 1];
		if (proxima) irPara(proxima, 'frente');
	}

	function voltar() {
		const anterior = etapas[posicao - 1];
		if (anterior) irPara(anterior, 'tras');
	}

	function retomar() {
		const r = lerRascunho(token);
		rascunhoAchado = false;
		if (r) irPara(r.etapa, 'frente');
	}

	function recomecar() {
		apagarRascunho(token);
		ficha = structuredClone(FICHA_VAZIA);
		rascunhoAchado = false;
		situacao = 'preenchendo';
		etapa = 'inicio';
		erros = {};
		erroEnvio = '';
		ultimoCepBuscado = '';
	}

	// --- Foto: reduzida no aparelho, vai no cartão e na ficha ---
	let lendoFoto = $state(false);

	async function escolherFoto(e: Event) {
		const entrada = e.currentTarget as HTMLInputElement;
		const arquivo = entrada.files?.[0];
		// Limpa para que escolher a mesma foto de novo também funcione.
		entrada.value = '';
		if (!arquivo) return;
		lendoFoto = true;
		try {
			ficha.foto = await fotoParaFicha(arquivo);
			const { foto: _, ...resto } = erros;
			erros = resto;
		} catch {
			erros = { ...erros, foto: 'Não conseguimos abrir essa foto. Tente outra, em JPG ou PNG.' };
		} finally {
			lendoFoto = false;
		}
	}

	// --- CEP: bairro e cidade aparecem ao completar os 8 números ---
	type EstadoCep = 'vazio' | 'buscando' | 'achado' | 'nao_existe' | 'indisponivel';
	let estadoCep = $state<EstadoCep>('vazio');
	let ultimoCepBuscado = '';
	$effect(() => {
		const cep = normalizarCep(ficha.cep);
		if (!cep) {
			if (estadoCep !== 'vazio') estadoCep = 'vazio';
			return;
		}
		if (cep === ultimoCepBuscado) return;
		ultimoCepBuscado = cep;
		buscarCep(cep);
	});

	async function buscarCep(cep: string) {
		estadoCep = 'buscando';
		try {
			const res = await api.get(`/api/cadastro/publico/${token}/cep/${cep}`);
			const d = await res.json().catch(() => ({}));
			if (normalizarCep(ficha.cep) !== cep) return; // a pessoa já mudou o CEP
			if (res.ok && d.encontrado) {
				ficha.regiao = { bairro: d.bairro, cidade: d.cidade, uf: d.uf };
				estadoCep = 'achado';
			} else {
				ficha.regiao = null;
				estadoCep = res.status === 404 ? 'nao_existe' : 'indisponivel';
			}
		} catch {
			estadoCep = 'indisponivel';
		}
	}

	function mascararCep(e: Event) {
		const el = e.currentTarget as HTMLInputElement;
		const d = el.value.replace(/\D/g, '').slice(0, 8);
		ficha.cep = d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
	}

	async function enviar() {
		const e = validarEtapa('revisar', ficha);
		erros = e;
		if (Object.keys(e).length > 0) return;
		enviando = true;
		erroEnvio = '';
		try {
			const res = await api.post(`/api/cadastro/publico/${token}`, paraEnvio(ficha));
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				enviadoMenor = Boolean(d.menor);
				apagarRascunho(token);
				situacao = 'enviado';
				window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
				return;
			}
			erroEnvio = d.erro ?? 'Não foi possível enviar. Tente de novo.';
			const destino = etapaDoCampo(d.campo);
			if (destino && destino !== etapa) {
				await irPara(destino, 'tras');
				erros = { [d.campo === 'responsavel' ? 'responsavelNome' : d.campo]: erroEnvio };
			}
		} catch {
			erroEnvio =
				'Sem conexão. Sua ficha está salva neste aparelho: envie quando a internet voltar.';
		} finally {
			enviando = false;
		}
	}

	/** O que vem na ficha, na ordem das etapas (abertura). */
	const ROTEIRO = [
		{ icone: 'ficha', texto: 'Nome, nascimento e contato' },
		{ icone: 'mapa', texto: 'CEP, para escolher locais perto de todo mundo' },
		{ icone: 'agenda', texto: 'Como você chegou, seus horários e talentos' },
		{ icone: 'cartao', texto: 'Sua foto e seu cartão do Draft, para as gincanas' }
	];
	const ICONES_CONDUCAO = { sim: ICONES.carro!, nao: ICONES.a_pe! };
	const ICONES_CARONA = { sim: ICONES.joinha!, nao: ICONES.nao! };

	const simNao = [
		{ chave: 'sim', rotulo: 'Sim' },
		{ chave: 'nao', rotulo: 'Não' }
	];
	const lateralidades = LATERALIDADES.map((l) => ({
		chave: l,
		rotulo: l.charAt(0).toUpperCase() + l.slice(1)
	}));
	const camisetas = TAMANHOS_CAMISETA.map((t) => ({ chave: t, rotulo: t }));

	// Chips trabalham com texto; a ficha guarda sim/não como booleano.
	let conducao = $state<string | null>(null);
	let carona = $state<string | null>(null);
	$effect(() => {
		conducao = ficha.temConducao === null ? null : ficha.temConducao ? 'sim' : 'nao';
		carona = ficha.podeDarCarona === null ? null : ficha.podeDarCarona ? 'sim' : 'nao';
	});
	$effect(() => {
		ficha.temConducao = conducao === null ? null : conducao === 'sim';
	});
	$effect(() => {
		ficha.podeDarCarona = carona === null ? null : carona === 'sim';
	});
</script>

<svelte:head>
	<title>Sua ficha · Eagles</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<Arena {cena} passo={posicao}>
	{#if situacao === 'carregando'}
		<main class="centro">
			<Marca tamanho={48} />
			<p role="status">Abrindo…</p>
		</main>
	{:else if situacao === 'invalido'}
		<main class="centro">
			<Marca tamanho={56} comNome />
			<h1>Link indisponível</h1>
			<p>{erroLink}</p>
		</main>
	{:else if situacao === 'enviado'}
		<FichaEnviada {ficha} menor={enviadoMenor} onrecomecar={recomecar} />
	{:else}
		<div class="grade">
			<main class="formulario">
				<header class="cabecalho">
					<Marca tamanho={30} comNome />
					{#if etapa !== 'inicio'}
						<TrilhaVoo {posicao} total={etapas.length - 1} />
						<!-- No celular, o cartão acompanha em versão compacta. -->
						<div class="cartao-movel"><CartaoEagles {ficha} compacto /></div>
					{/if}
				</header>

				<!-- As duas etapas ficam na mesma célula enquanto uma sai e a outra entra. -->
				<div class="palco">
					{#key etapa}
						<section
							class="etapa cascata"
							class:abertura={etapa === 'inicio'}
							aria-labelledby="titulo-{etapa}"
							in:entrarEtapa={{ direcao, reduzido }}
							out:sairEtapa={{ direcao, reduzido }}
						>
							{#if etapa === 'inicio'}
								<div class="heroi" aria-hidden="true">
									<span class="halo"></span>
									<img
										src="/arte/aguia-logo.webp"
										alt=""
										width="480"
										height="504"
										decoding="async"
									/>
								</div>
							{/if}
							<h1 id="titulo-{etapa}" tabindex="-1" bind:this={tituloEl}>
								{etapa === 'inicio' ? 'Sua ficha nos Eagles' : TITULO_ETAPA[etapa]}
							</h1>

							{#if etapa === 'inicio'}
								<p class="sub">
									Leva uns 3 minutos. O que você contar aqui vai só para a liderança conferir; nada
									fica público.
								</p>
								<ol class="roteiro">
									{#each ROTEIRO as item, i (item.icone)}
										<li>
											<span class="marco" aria-hidden="true">
												<svg viewBox="0 0 24 24"><path d={ICONES[item.icone]} /></svg>
												<span class="numero">{i + 1}</span>
											</span>
											{item.texto}
										</li>
									{/each}
								</ol>
								{#if rascunhoAchado}
									<Aviso tom="info" titulo="Você já tinha começado">
										Guardamos o que você preencheu neste aparelho.
									</Aviso>
									<div class="acoes">
										<Botao largura="cheia" onclick={retomar}>Continuar de onde parei</Botao>
										<Botao variante="texto" largura="cheia" onclick={recomecar}
											>Começar de novo</Botao
										>
									</div>
								{:else}
									<div class="acoes">
										<Botao largura="cheia" onclick={() => irPara('voce', 'frente')}>Começar</Botao>
									</div>
								{/if}
							{:else if etapa === 'voce'}
								<div class="etapa-campos">
									<p class="sub">Para a equipe saber quem é você e como te chamar.</p>
									<Campo
										id="nome"
										rotulo="Nome completo"
										bind:valor={ficha.nome}
										erro={erros.nome}
										obrigatorio
										autocomplete="name"
										maxlength="120"
									/>
									<Campo
										id="apelido"
										rotulo="Como gosta de ser chamado"
										bind:valor={ficha.apelido}
										erro={erros.apelido}
										autocomplete="nickname"
										ajuda="Apelido ou nome abreviado. Opcional — se deixar em branco, usa seu primeiro nome."
										maxlength="80"
									/>
									<Campo
										id="nascimento"
										tipo="date"
										rotulo="Data de nascimento"
										bind:valor={ficha.nascimento}
										erro={erros.nascimento}
										autocomplete="bday"
										obrigatorio
									/>
								</div>
								{#if idade !== null && idade >= 16}
									<p class="idade">{idade} anos</p>
								{/if}
								{#if menor && idade !== null && idade >= 16}
									<Aviso tom="info" titulo="Menor de 18 anos">
										Vamos pedir só o básico e o contato de um responsável. O resto a liderança
										combina com ele pessoalmente, como pede a lei (LGPD).
									</Aviso>
								{/if}
							{:else if etapa === 'contato'}
								<div class="etapa-campos">
									{#if menor}
										<p class="sub">Quem responde por você: pai, mãe ou responsável.</p>
										<Campo
											id="responsavelNome"
											rotulo="Nome do responsável"
											bind:valor={ficha.responsavelNome}
											erro={erros.responsavelNome}
											obrigatorio
											maxlength="120"
										/>
										<Campo
											id="responsavelTelefone"
											tipo="tel"
											inputmode="tel"
											rotulo="Telefone do responsável"
											bind:valor={ficha.responsavelTelefone}
											erro={erros.responsavelTelefone}
											obrigatorio
											ajuda="Com DDD, ex.: (91) 99999-0001."
										/>
									{:else}
										<p class="sub">Para a equipe falar com você.</p>
										<Campo
											id="telefone"
											tipo="tel"
											inputmode="tel"
											rotulo="Celular (WhatsApp)"
											bind:valor={ficha.telefone}
											erro={erros.telefone}
											obrigatorio
											autocomplete="tel"
											ajuda="É por ele que chega o convite para entrar no app."
										/>
										<Campo
											id="email"
											tipo="email"
											inputmode="email"
											rotulo="E-mail"
											bind:valor={ficha.email}
											erro={erros.email}
											autocomplete="email"
											ajuda="Opcional."
										/>
									{/if}
								</div>
							{:else if etapa === 'regiao'}
								<div class="etapa-campos">
									<div class="motivo">
										<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
											<path
												d="M8 14s4.5-4.1 4.5-7.5a4.5 4.5 0 1 0-9 0C3.5 9.9 8 14 8 14z"
												fill="none"
												stroke="currentColor"
												stroke-width="1.4"
											/>
											<circle
												cx="8"
												cy="6.5"
												r="1.4"
												fill="none"
												stroke="currentColor"
												stroke-width="1.4"
											/>
										</svg>
										<p>{MOTIVO_CEP}</p>
									</div>
									<div class="campo-cep">
										<label for="cep"
											>CEP <span class="obrigatorio" aria-hidden="true">*</span></label
										>
										<input
											id="cep"
											inputmode="numeric"
											autocomplete="postal-code"
											placeholder="00000-000"
											value={ficha.cep}
											oninput={mascararCep}
											aria-invalid={erros.cep ? 'true' : undefined}
											aria-describedby="cep-situacao"
										/>
										<p id="cep-situacao" class="situacao-cep" aria-live="polite">
											{#if erros.cep}
												<span class="erro">{erros.cep}</span>
											{:else if estadoCep === 'buscando'}
												Procurando…
											{:else if estadoCep === 'achado' && ficha.regiao}
												<span class="achado">
													<svg class="pino" viewBox="0 0 24 24" aria-hidden="true"
														><path d={ICONES.pino} /></svg
													>
													<span class="surgir"
														>{[ficha.regiao.bairro, `${ficha.regiao.cidade}/${ficha.regiao.uf}`]
															.filter(Boolean)
															.join(' · ')}</span
													>
												</span>
											{:else if estadoCep === 'nao_existe'}
												<span class="erro">Não encontramos esse CEP. Confira os números.</span>
											{:else if estadoCep === 'indisponivel'}
												Não deu para conferir agora, mas pode seguir.
											{/if}
										</p>
									</div>
								</div>
							{:else if etapa === 'chegada'}
								<div class="etapa-campos">
									<p class="sub">
										Ajuda a equipe a saber o que traz gente nova e desde quando você faz parte dos
										Eagles.
									</p>
									<Escolhas
										id="como"
										rotulo="Como você conheceu os Eagles?"
										opcoes={COMO_CONHECEU}
										formato="cartoes"
										icones={ICONES}
										minimo={220}
										bind:selecionada={ficha.comoConheceu}
									/>
									<Campo
										id="convidadoPor"
										rotulo="Quem te convidou?"
										bind:valor={ficha.convidadoPor}
										maxlength="120"
										ajuda="Opcional. Ajuda a liderança a te apresentar para quem você já conhece."
									/>

									<div class="bloco-entrada">
										<Escolhas
											id="entradaModo"
											rotulo="Quando você entrou nos Eagles?"
											ajuda="Opcional. Escolha a edição do Outside em que entrou, o ano ou se ainda não participou de um Outside."
											opcoes={opcoesEntradaModo}
											formato="cartoes"
											icones={ICONES}
											minimo={220}
											bind:selecionada={
												() => ficha.entradaModo,
												(v) => selecionarModoEntrada(v as ModoEntradaEquipe | null)
											}
										/>

										{#if ficha.entradaModo === 'outside'}
											<div class="surgir">
												{#if opcoesOutside.length <= 6}
													<Escolhas
														id="entradaOutside"
														rotulo="Qual edição do Outside?"
														opcoes={opcoesOutside}
														formato="pilulas"
														bind:selecionada={
															() => ficha.entradaOutsideId, (v) => selecionarEdicaoOutside(v)
														}
													/>
												{:else}
													<div class="campo-select-arena">
														<label for="entradaOutside">Qual edição do Outside?</label>
														<select
															id="entradaOutside"
															value={ficha.entradaOutsideId ?? ''}
															onchange={(e) => {
																ficha.entradaOutsideId = e.currentTarget.value || null;
																const { entradaOutsideId: _, ...resto } = erros;
																erros = resto;
															}}
															aria-invalid={erros.entradaOutsideId ? 'true' : undefined}
															aria-describedby={erros.entradaOutsideId
																? 'entrada-outside-erro'
																: undefined}
														>
															<option value="">Selecione a edição do Outside</option>
															{#each edicoesOutside as ed (ed.id)}
																<option value={ed.id}>{rotuloEdicaoOutside(ed)}</option>
															{/each}
														</select>
													</div>
												{/if}
												{#if erros.entradaOutsideId}
													<p id="entrada-outside-erro" class="erro" role="alert">
														{erros.entradaOutsideId}
													</p>
												{/if}
											</div>
										{:else if ficha.entradaModo === 'ano'}
											<div class="campo-select-arena surgir">
												<label for="entradaAno">Em que ano você entrou?</label>
												<select
													id="entradaAno"
													bind:value={ficha.entradaAno}
													onchange={() => {
														const { entradaAno: _, ...resto } = erros;
														erros = resto;
													}}
													aria-invalid={erros.entradaAno ? 'true' : undefined}
													aria-describedby={erros.entradaAno ? 'entrada-ano-erro' : undefined}
												>
													<option value="">Selecione o ano</option>
													{#each anosEntrada as ano (ano)}
														<option value={String(ano)}>{ano}</option>
													{/each}
												</select>
												{#if erros.entradaAno}
													<p id="entrada-ano-erro" class="erro" role="alert">{erros.entradaAno}</p>
												{/if}
											</div>
										{:else if ficha.entradaModo === 'sem_outside'}
											<div class="campo-select-arena surgir">
												<label for="entradaAnoSemOutside"
													>Em que ano você começou a participar? (opcional)</label
												>
												<select
													id="entradaAnoSemOutside"
													bind:value={ficha.entradaAno}
													onchange={() => {
														const { entradaAno: _, ...resto } = erros;
														erros = resto;
													}}
													aria-invalid={erros.entradaAno ? 'true' : undefined}
													aria-describedby={erros.entradaAno ? 'entrada-ano-erro' : undefined}
												>
													<option value="">Não informar o ano</option>
													{#each anosEntrada as ano (ano)}
														<option value={String(ano)}>{ano}</option>
													{/each}
												</select>
												{#if erros.entradaAno}
													<p id="entrada-ano-erro" class="erro" role="alert">{erros.entradaAno}</p>
												{/if}
											</div>
										{/if}
									</div>
								</div>
							{:else if etapa === 'agenda'}
								<div class="etapa-campos">
									<p class="sub">Para marcar PGs e escalas nos dias e horários em que você pode.</p>
									<Escolhas
										id="dias"
										rotulo="Em que dias você consegue ir ao PG?"
										opcoes={DIAS}
										formato="redondos"
										multiplo
										bind:selecionadas={ficha.dias}
									/>
									<Escolhas
										id="turnos"
										rotulo="Em que horários?"
										opcoes={TURNOS}
										formato="cartoes"
										icones={ICONES}
										minimo={96}
										multiplo
										bind:selecionadas={ficha.turnos}
									/>
									<Escolhas
										id="conducao"
										rotulo="Você tem condução própria?"
										opcoes={simNao}
										formato="cartoes"
										icones={ICONES_CONDUCAO}
										minimo={96}
										bind:selecionada={conducao}
									/>
									{#if conducao === 'sim'}
										<div class="surgir">
											<Escolhas
												id="carona"
												rotulo="Pode dar carona de vez em quando?"
												opcoes={simNao}
												formato="cartoes"
												icones={ICONES_CARONA}
												minimo={96}
												bind:selecionada={carona}
											/>
										</div>
									{/if}
								</div>
							{:else if etapa === 'talentos'}
								<div class="etapa-campos">
									<p class="sub">Para a equipe montar as escalas com o que você gosta de fazer.</p>
									<Escolhas
										id="talentos"
										rotulo="Do que você gosta ou sabe fazer?"
										ajuda="Marque quantos quiser."
										opcoes={TALENTOS}
										formato="cartoes"
										icones={ICONES}
										multiplo
										bind:selecionadas={ficha.talentos}
									/>
								</div>
							{:else if etapa === 'foto'}
								<div class="etapa-campos">
									<p class="sub">
										Ela aparece no seu cartão do Draft e ajuda a equipe a te reconhecer. Só a equipe
										vê.
									</p>
									<div class="foto-quadro">
										{#if ficha.foto}
											<img class="foto-previa" src={ficha.foto} alt="Prévia da sua foto" />
										{:else}
											<span class="foto-vazia" aria-hidden="true">
												<svg viewBox="0 0 24 24"><path d={ICONES.retrato} /></svg>
											</span>
										{/if}
										<ul class="dicas" aria-label="Dicas para a foto">
											<li>Rosto de frente.</li>
											<li>Lugar com boa luz.</li>
											<li>Só você na foto.</li>
										</ul>
									</div>
									<div class="foto-botoes" class:ocupado={lendoFoto}>
										{#if ficha.foto}
											<label class="botao-foto">
												<input
													type="file"
													accept="image/*"
													disabled={lendoFoto}
													onchange={escolherFoto}
													aria-invalid={erros.foto ? 'true' : undefined}
													aria-describedby={erros.foto ? 'foto-erro' : undefined}
												/>
												<svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONES.galeria} /></svg
												>
												<span>Trocar foto</span>
											</label>
										{:else}
											<label class="botao-foto principal">
												<input
													type="file"
													accept="image/*"
													capture="user"
													disabled={lendoFoto}
													onchange={escolherFoto}
													aria-invalid={erros.foto ? 'true' : undefined}
													aria-describedby={erros.foto ? 'foto-erro' : undefined}
												/>
												<svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONES.camera} /></svg>
												<span>Tirar foto</span>
											</label>
											<label class="botao-foto">
												<input
													type="file"
													accept="image/*"
													disabled={lendoFoto}
													onchange={escolherFoto}
												/>
												<svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONES.galeria} /></svg
												>
												<span>Escolher da galeria</span>
											</label>
										{/if}
									</div>
									{#if lendoFoto}<p class="sub" aria-live="polite">Preparando a foto…</p>{/if}
									{#if erros.foto}<p id="foto-erro" class="erro" role="alert">{erros.foto}</p>{/if}
								</div>
							{:else if etapa === 'draft'}
								<div class="etapa-campos">
									<p class="sub">
										Para montar times equilibrados nas gincanas e no Outside. Tudo opcional, e a
										liderança confere depois.
									</p>
									<div class="dois">
										<Campo
											id="altura"
											inputmode="numeric"
											rotulo="Altura (cm)"
											bind:valor={ficha.alturaCm}
											erro={erros.alturaCm}
											placeholder="170"
										/>
										<Campo
											id="peso"
											inputmode="numeric"
											rotulo="Peso (kg)"
											bind:valor={ficha.pesoKg}
											erro={erros.pesoKg}
											placeholder="70"
										/>
									</div>
									<Escolhas
										id="lado"
										rotulo="Lado dominante"
										opcoes={lateralidades}
										bind:selecionada={ficha.lateralidade}
									/>
									<Escolhas
										id="camiseta"
										rotulo="Tamanho de camiseta"
										opcoes={camisetas}
										bind:selecionada={ficha.tamanhoCamiseta}
									/>
									<div class="campo-texto">
										<label for="fortes">Seus pontos fortes</label>
										<textarea
											id="fortes"
											rows="2"
											maxlength="280"
											bind:value={ficha.pontosFortes}
											placeholder="Ex.: corrida, memória para versículos, estratégia"
										></textarea>
									</div>
									<h2 class="sub-titulo">Como você se avalia?</h2>
									<p class="sub">
										De 0 a 10, com sinceridade. Não é prova: é só um ponto de partida.
									</p>
									{#each ATRIBUTOS as a (a.chave)}
										<NotaEixo
											id={`auto-${a.chave}`}
											rotulo={a.rotulo}
											descricao={a.descricao}
											bind:valor={ficha.auto[a.chave]}
										/>
									{/each}
								</div>
							{:else if etapa === 'revisar'}
								<div class="etapa-campos">
									<p class="sub">
										{menor
											? 'Confira o que você preencheu antes de enviar.'
											: 'Confira o que você preencheu e diga se autoriza o uso pela equipe.'}
									</p>
									<dl class="resumo">
										{#if !menor && ficha.foto}
											<div>
												<dt>Foto</dt>
												<dd><img class="resumo-foto" src={ficha.foto} alt="Sua foto" /></dd>
											</div>
										{/if}
										<div>
											<dt>Nome</dt>
											<dd>{ficha.nome}</dd>
										</div>
										{#if ficha.apelido.trim()}
											<div>
												<dt>Como gosta de ser chamado</dt>
												<dd>{ficha.apelido}</dd>
											</div>
										{/if}
										<div>
											<dt>Nascimento</dt>
											<dd>{ficha.nascimento.split('-').reverse().join('/')} ({idade} anos)</dd>
										</div>
										{#if menor}
											<div>
												<dt>Responsável</dt>
												<dd>{ficha.responsavelNome} · {ficha.responsavelTelefone}</dd>
											</div>
										{:else}
											<div>
												<dt>Contato</dt>
												<dd>{[ficha.telefone, ficha.email].filter(Boolean).join(' · ')}</dd>
											</div>
											<div>
												<dt>CEP</dt>
												<dd>
													{formatarCep(ficha.cep)}{ficha.regiao
														? ` · ${ficha.regiao.bairro ?? ficha.regiao.cidade}`
														: ''}
												</dd>
											</div>
											{#if ficha.comoConheceu}<div>
													<dt>Chegou</dt>
													<dd>{rotuloDe(COMO_CONHECEU, ficha.comoConheceu)}</dd>
												</div>{/if}
											{#if resumoEntrada}<div>
													<dt>Entrada</dt>
													<dd>{resumoEntrada}</dd>
												</div>{/if}
											{#if ficha.dias.length}<div>
													<dt>Dias</dt>
													<dd>{ficha.dias.map((d) => rotuloDe(DIAS, d)).join(', ')}</dd>
												</div>{/if}
											{#if ficha.talentos.length}<div>
													<dt>Talentos</dt>
													<dd>{ficha.talentos.map((t) => rotuloDe(TALENTOS, t)).join(', ')}</dd>
												</div>{/if}
										{/if}
									</dl>
									<button type="button" class="link" onclick={() => irPara('voce', 'tras')}
										>Corrigir alguma coisa</button
									>

									{#if menor}
										<Aviso tom="info">
											Como você tem {idade} anos, a liderança vai combinar com seu responsável o uso dos
											seus dados antes de completar a ficha.
										</Aviso>
									{:else}
										<ul class="autoriza" aria-label="O que você autoriza">
											<li>
												<strong>Dados cadastrais</strong>
												<span
													>O que você preencheu, para a equipe cuidar de você e organizar agenda e
													escalas.</span
												>
											</li>
											<li>
												<strong>Foto</strong>
												<span>No seu cartão, nas listas e no Hall, só dentro do app.</span>
											</li>
										</ul>
										<p class="sub">Você pode retirar a autorização quando quiser, em Perfil.</p>
										<label class="aceite" class:invalido={erros.aceite}>
											<span class="caixa">
												<input
													type="checkbox"
													bind:checked={ficha.aceite}
													aria-invalid={erros.aceite ? 'true' : undefined}
													aria-describedby={erros.aceite ? 'aceite-erro' : undefined}
												/>
												<svg viewBox="0 0 16 16" aria-hidden="true"
													><path d="M3.5 8.5l3 3 6-7" /></svg
												>
											</span>
											<span>
												Autorizo o uso dos meus dados cadastrais e da minha foto pela equipe, como
												explicado acima.
											</span>
										</label>
										{#if erros.aceite}<p class="erro" role="alert">{erros.aceite}</p>{/if}
									{/if}
									{#if erroEnvio}<Aviso tom="erro" id="envio-erro" role="alert">{erroEnvio}</Aviso
										>{/if}
								</div>
							{/if}

							{#if etapa !== 'inicio'}
								<div class="acoes">
									{#if etapa === 'revisar'}
										<Botao largura="cheia" carregando={enviando} onclick={enviar}
											>Enviar minha ficha</Botao
										>
									{:else}
										<Botao largura="cheia" onclick={continuar}>Continuar</Botao>
									{/if}
									<Botao variante="texto" largura="cheia" desabilitado={enviando} onclick={voltar}
										>Voltar</Botao
									>
								</div>
							{/if}
						</section>
					{/key}
				</div>
			</main>

			<!-- Desktop: o cartão inteiro, ao lado, acompanhando cada resposta. -->
			<aside class="lado-cartao" aria-hidden={etapa === 'inicio'}>
				<CartaoEagles {ficha} />
			</aside>
		</div>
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

	.grade {
		max-width: 1040px;
		margin-inline: auto;
	}

	@media (min-width: 960px) {
		.grade {
			display: grid;
			grid-template-columns: minmax(0, 520px) 340px;
			justify-content: center;
			gap: var(--esp-7);
			padding: var(--esp-6) var(--esp-6) var(--esp-7);
		}
	}

	.formulario {
		padding: var(--esp-4);
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
		min-width: 0;
	}

	.cabecalho {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.cartao-movel {
		display: block;
	}

	.lado-cartao {
		display: none;
	}

	@media (min-width: 960px) {
		.cartao-movel {
			display: none;
		}

		.lado-cartao {
			display: block;
			position: sticky;
			top: var(--esp-6);
			align-self: start;
			padding-top: 88px;
		}
	}

	/* --- A etapa entra no sentido em que a pessoa anda (transicoes.ts). Enquanto
	   uma sai e a outra entra, as duas dividem a mesma célula da grade. --- */
	.palco {
		display: grid;
	}

	.etapa {
		grid-area: 1 / 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	h1 {
		font-size: var(--texto-2xl);
		font-weight: 800;
	}

	/* --- Abertura: a águia da logo olha para o título. --- */
	.heroi {
		position: relative;
		display: flex;
		justify-content: flex-end;
		height: 150px;
		margin-bottom: calc(-1 * var(--esp-6));
		pointer-events: none;
	}

	.heroi img {
		position: relative;
		width: 150px;
		height: auto;
		filter: drop-shadow(0 10px 24px rgb(0 0 0 / 0.45));
		animation: aguia-pousa 900ms var(--ease-saida) both;
	}

	.halo {
		position: absolute;
		right: -40px;
		top: -40px;
		width: 240px;
		height: 240px;
		border-radius: 50%;
		background: radial-gradient(circle, rgb(200 32 47 / 0.32), transparent 65%);
	}

	@keyframes aguia-pousa {
		from {
			opacity: 0;
			transform: translateY(-18px) scale(1.06);
		}
	}

	.abertura h1 {
		position: relative;
		max-width: 11ch;
		font-size: 2.5rem;
		line-height: 1.05;
		letter-spacing: -0.035em;
	}

	@media (min-width: 960px) {
		.heroi {
			height: 190px;
		}

		.heroi img {
			width: 190px;
		}

		.abertura h1 {
			font-size: 3.25rem;
		}
	}

	h1:focus {
		outline: none;
	}

	.sub-titulo {
		font-size: var(--texto-lg);
		margin-top: var(--esp-2);
	}

	.sub {
		color: var(--cor-texto-2);
	}

	/* O roteiro é uma sequência de verdade (as etapas da ficha): numerado. */
	.roteiro {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		color: var(--cor-texto-2);
	}

	.roteiro li {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
	}

	/* Ícone do passo num quadrado, com o número dele no canto. */
	.marco {
		position: relative;
		flex: none;
		display: inline-grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: 12px;
		background: rgb(200 32 47 / 0.14);
		border: 1px solid rgb(239 90 102 / 0.3);
	}

	.marco svg {
		width: 22px;
		height: 22px;
		fill: none;
		stroke: #ef5a66;
		stroke-width: 1.75;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.numero {
		position: absolute;
		top: -7px;
		left: -7px;
		display: inline-grid;
		place-items: center;
		width: 20px;
		height: 20px;
		border-radius: var(--raio-cheio);
		background: #c8202f;
		color: #ffffff;
		font-family: var(--fonte-titulo);
		font-weight: 800;
		font-size: 0.6875rem;
	}

	.idade {
		align-self: flex-start;
		padding: 4px 14px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
		font-family: var(--fonte-titulo);
		font-weight: 800;
		transform-origin: left center;
		animation: idade-pop 380ms cubic-bezier(0.34, 1.56, 0.64, 1) both;
	}

	@keyframes idade-pop {
		from {
			opacity: 0;
			transform: scale(0.6);
		}
	}

	.motivo {
		display: flex;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
		border-radius: var(--raio);
		background: var(--cor-superficie-2);
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.motivo svg {
		flex: none;
		color: var(--cor-marca);
		margin-top: 2px;
	}

	.campo-cep,
	.campo-texto,
	.campo-select-arena {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.bloco-entrada {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding-top: var(--esp-2);
		border-top: 1px solid var(--cor-linha);
	}

	.campo-cep label,
	.campo-texto label,
	.campo-select-arena label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.obrigatorio {
		color: var(--cor-marca);
	}

	.campo-cep input,
	.campo-select-arena select,
	textarea {
		padding: 0 var(--esp-3);
		background-color: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		/* 16px evita o zoom automático do Safari no iPhone. */
		font-size: 16px;
		font-family: inherit;
	}

	.campo-select-arena select {
		min-height: var(--toque-min);
		/* Espaço da setinha. */
		padding-right: 2.5rem;
		color-scheme: dark;
	}

	.campo-cep input {
		min-height: 52px;
		max-width: 220px;
		font-size: 20px;
		font-weight: 700;
		letter-spacing: 0.06em;
		font-variant-numeric: tabular-nums;
	}

	textarea {
		padding: var(--esp-2) var(--esp-3);
		resize: vertical;
	}

	.campo-cep input:focus-visible,
	.campo-select-arena select:focus-visible,
	textarea:focus-visible {
		border-color: var(--cor-foco);
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--cor-foco) 24%, transparent);
		outline: none;
	}

	@media (forced-colors: active) {
		.campo-cep input:focus-visible,
		.campo-select-arena select:focus-visible,
		textarea:focus-visible {
			outline: 1px solid CanvasText;
			outline-offset: 0;
			box-shadow: none;
		}
	}

	[aria-invalid='true'] {
		border-color: var(--cor-erro);
	}

	.situacao-cep {
		min-height: 1.5em;
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.achado {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-weight: 700;
		color: var(--cor-sucesso);
	}

	/* O pino cai no lugar quando o bairro é encontrado. */
	.pino {
		flex: none;
		width: 18px;
		height: 18px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
		animation: pino-cai 460ms cubic-bezier(0.34, 1.56, 0.64, 1) both;
	}

	@keyframes pino-cai {
		from {
			opacity: 0;
			transform: translateY(-10px);
		}
	}

	.erro {
		font-size: var(--texto-sm);
		font-weight: 500;
		color: var(--cor-erro);
	}

	/* minmax(0, …): sem isso o campo não encolhe e estoura a tela de 360 px. */
	.dois {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--esp-3);
	}

	.dois :global(input) {
		width: 100%;
		min-width: 0;
	}

	.resumo {
		display: flex;
		flex-direction: column;
		margin: 0;
		border: 1px solid var(--cor-linha);
		border-top: 3px solid #c8202f;
		border-radius: var(--raio-lg);
		background: rgb(244 238 238 / 0.03);
		overflow: hidden;
	}

	.resumo div {
		display: grid;
		grid-template-columns: 96px 1fr;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
	}

	.resumo div + div {
		border-top: 1px solid var(--cor-linha);
	}

	.resumo dt {
		font-size: var(--texto-sm);
		color: var(--cor-texto-3);
	}

	.resumo dd {
		margin: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.link {
		align-self: flex-start;
		min-height: var(--toque-min);
		padding: 0;
		border: 0;
		background: none;
		color: var(--cor-marca);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.aceite {
		display: flex;
		gap: var(--esp-3);
		align-items: flex-start;
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		font-size: var(--texto-sm);
		cursor: pointer;
	}

	.aceite.invalido {
		border-color: var(--cor-erro);
	}

	.aceite:has(input:checked) {
		border-color: rgb(239 90 102 / 0.55);
		background: rgb(200 32 47 / 0.08);
	}

	.caixa {
		position: relative;
		flex: none;
		width: 24px;
		height: 24px;
		margin-top: 1px;
	}

	.aceite input {
		appearance: none;
		-webkit-appearance: none;
		display: block;
		width: 24px;
		height: 24px;
		margin: 0;
		border: 1.5px solid var(--cor-linha-forte);
		border-radius: 7px;
		background: transparent;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			border-color var(--transicao);
	}

	.aceite input:checked {
		background: #c8202f;
		border-color: #c8202f;
	}

	.aceite input:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	.caixa svg {
		position: absolute;
		inset: 4px;
		pointer-events: none;
		fill: none;
		stroke: #ffffff;
		stroke-width: 2.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	/* O visto se desenha ao marcar. */
	.caixa path {
		stroke-dasharray: 14;
		stroke-dashoffset: 14;
		transition: stroke-dashoffset 260ms var(--ease-saida);
	}

	.aceite input:checked + svg path {
		stroke-dashoffset: 0;
	}

	.acoes {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		margin-top: var(--esp-2);
	}

	/* --- Etapa "Sua foto" --- */
	.foto-quadro {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: var(--esp-4);
		padding: var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
	}

	.foto-previa,
	.foto-vazia {
		width: 112px;
		height: 112px;
		border-radius: 50%;
	}

	/* O mesmo aro vermelho do retrato no cartão. */
	.foto-previa {
		display: block;
		object-fit: cover;
		border: 3px solid var(--cor-marca);
		animation: idade-pop 380ms cubic-bezier(0.34, 1.56, 0.64, 1) both;
	}

	.foto-vazia {
		display: grid;
		place-items: center;
		border: 2px dashed var(--cor-linha-forte);
		color: var(--cor-texto-3);
	}

	.foto-vazia svg,
	.botao-foto svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.75;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.foto-vazia svg {
		width: 56px;
		height: 56px;
	}

	.dicas {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.dicas li {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
	}

	.dicas li::before {
		content: '';
		flex: none;
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--cor-marca);
	}

	/* No celular, um embaixo do outro; na tela larga, lado a lado. */
	.foto-botoes {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		gap: var(--esp-2);
	}

	.foto-botoes.ocupado {
		opacity: 0.6;
		pointer-events: none;
	}

	.botao-foto {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		padding: var(--esp-2) var(--esp-4);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font-weight: 600;
		cursor: pointer;
		transition:
			border-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.botao-foto.principal {
		border-color: var(--cor-marca);
	}

	.botao-foto svg {
		flex: none;
		width: 20px;
		height: 20px;
		color: var(--cor-marca);
	}

	.botao-foto:active {
		transform: scale(0.97);
	}

	.botao-foto:focus-within {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	/* O campo de arquivo fica dentro do botão, fora da vista, mas no teclado. */
	.botao-foto input {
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

	.resumo-foto {
		display: block;
		width: 56px;
		height: 56px;
		border-radius: 50%;
		object-fit: cover;
	}

	/* --- O que a pessoa autoriza, item por item --- */
	.autoriza {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.autoriza li {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: var(--esp-3) var(--esp-4);
		border-radius: var(--raio);
		background: var(--cor-superficie-2);
		font-size: var(--texto-sm);
	}

	.autoriza span {
		color: var(--cor-texto-2);
	}

	/* Wrapper dos campos dentro de cada etapa (mantém espaçamento igual ao .etapa) */
	.etapa-campos {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	/* Movimento reduzido: o visto aparece já desenhado; a águia já pousada. */
	@media (prefers-reduced-motion: reduce) {
		.heroi img,
		.idade,
		.pino,
		.foto-previa {
			animation: none;
		}
		.botao-foto {
			transition: none;
		}
		.caixa path {
			transition: none;
		}
	}
</style>
