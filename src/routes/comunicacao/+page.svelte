<script lang="ts">
	import { page } from '$app/state';
	import { onMount, tick } from 'svelte';
	import Abas from '$ui/Abas.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Interruptor from '$ui/Interruptor.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { api } from '$lib/api';
	import { carregamento } from '$lib/carregamento.svelte';
	import { enderecoDoApp } from '$lib/endereco';
	import { pedir, pedirParte, pedirSePuder } from '$lib/pedir';
	import { toasts } from '$lib/toasts.svelte';

	type Aba = 'avisos' | 'modelos' | 'preferencias';

	// `?aba=preferencias` (atalho de Notificações) já abre nela.
	let aba = $state<Aba>(
		page.url.searchParams.get('aba') === 'preferencias' ? 'preferencias' : 'avisos'
	);
	let mensagem = $state<string | undefined>(undefined);

	// Avisos
	let anuncios = $state<any[]>([]);
	let podeCriar = $state(false);
	let podePublicar = $state(false);
	let grupos = $state<any[]>([]);
	let eventos = $state<any[]>([]);

	let abrirAviso = $state(false);
	let novoTitulo = $state('');
	let novoCorpo = $state('');
	let novoEscopo = $state<'all' | 'group' | 'status' | 'role'>('all');
	let novoGrupoId = $state('');
	let novoStatusAlvo = $state('membro');
	let novoPapelAlvo = $state('conselheiro');
	// Onda 3: público por papel (só quem cria avisos globais) e estágios configuráveis.
	let podeDirecionarPorPapel = $state(false);
	let papeisAlvo = $state<Array<{ key: string; nome: string }>>([]);
	let estagiosAlvo = $state<Array<{ key: string; nome: string }>>([]);
	let novoEventoId = $state('');
	let publicarAgora = $state(true);
	let enviarNoWhatsappAoPublicar = $state(true);
	let salvandoAnuncio = $state(false);
	let enviandoAnuncioWppId = $state<string | null>(null);

	// WhatsApp direto (status público retornado pelo servidor)
	let wppStatus = $state<{
		ativo: boolean;
		suportaGrupos: boolean;
		enviarLembretes: boolean;
		enviarAvisos: boolean;
		enviarModelos: boolean;
		temGrupoGeral: boolean;
		gruposMapeados: string[];
	}>({
		ativo: false,
		suportaGrupos: false,
		enviarLembretes: false,
		enviarAvisos: false,
		enviarModelos: false,
		temGrupoGeral: false,
		gruposMapeados: []
	});
	let pessoas = $state<Array<{ id: string; nome: string }>>([]);
	let destinoEscolhido = false;
	let destinoModeloTipo = $state<'grupo_geral' | 'subgrupo' | 'pessoa'>('grupo_geral');
	let destinoModeloSubgrupoId = $state('');
	let destinoModeloPessoaId = $state('');
	let enviandoModeloWpp = $state(false);

	// Modelos & WhatsApp
	let modelos = $state<any[]>([]);
	let modelosPadrao = $state<any[]>([]);
	let variaveis = $state<Array<{ chave: string; descricao: string }>>([]);
	let podeGerenciarModelos = $state(false);

	let modeloSelecionadoKey = $state('');
	let eventoParaTextoId = $state('');
	let textoGerado = $state('');
	let whatsappUrlGerada = $state('');
	let gerandoTexto = $state(false);

	let novoModeloNome = $state('');
	let novoModeloCategoria = $state<'evento' | 'escala' | 'lembrete' | 'aviso'>('evento');
	let novoModeloConteudo = $state('');
	let salvandoModelo = $state(false);

	// Preferências (F6)
	let notificacoesAtivasNoSistema = $state(false);
	let pushDisponivel = $state(false);
	let whatsappDisponivel = $state(false);
	let prefAnuncios = $state(true);
	let prefEventos = $state(true);
	let prefRsvp = $state(true);
	let prefResponsabilidades = $state(true);
	let prefPush = $state(true);
	let prefWhatsapp = $state(true);
	let silencioInicio = $state(22);
	let silencioFim = $state(7);
	let salvandoPref = $state(false);

	const STATUS_ANUNCIO: Record<string, string> = {
		draft: 'Rascunho',
		published: 'Publicado',
		archived: 'Arquivado'
	};

	const CATEGORIA_MODELO: Record<string, string> = {
		evento: 'Encontro',
		escala: 'Escala',
		lembrete: 'Lembrete',
		aviso: 'Aviso'
	};

	const HORAS = Array.from({ length: 24 }, (_, i) => i);

	const tela = carregamento({
		// Em Preferências, o que está na tela pode ainda não ter sido salvo.
		podeAtualizar: () => aba !== 'preferencias',
		buscar: async () => {
			const [dosAvisos, dosModelos, dasPref, dosEventos, dosGrupos, doWpp] = await Promise.all([
				pedir<any>(api.get('/api/comunicacao/anuncios')),
				pedir<any>(api.get('/api/comunicacao/modelos')),
				pedir<any>(api.get('/api/comunicacao/preferencias')),
				pedir<any>(api.get('/api/eventos')),
				pedirSePuder<any>(api.get('/api/grupos')),
				pedirParte<any>(api.get('/api/comunicacao/whatsapp/status'))
			]);
			return { dosAvisos, dosModelos, dasPref, dosEventos, dosGrupos, doWpp };
		},
		mostrar: ({ dosAvisos, dosModelos, dasPref, dosEventos, dosGrupos, doWpp }) => {
			anuncios = dosAvisos.anuncios ?? [];
			podeCriar = Boolean(dosAvisos.podeCriar);
			podePublicar = Boolean(dosAvisos.podePublicar);
			podeDirecionarPorPapel = Boolean(dosAvisos.podeDirecionarPorPapel);
			papeisAlvo = dosAvisos.papeisAlvo ?? [];
			estagiosAlvo = dosAvisos.estagiosAlvo ?? [];

			modelos = dosModelos.modelos ?? [];
			modelosPadrao = dosModelos.modelosPadrao ?? [];
			variaveis = dosModelos.variaveis ?? [];
			podeGerenciarModelos = Boolean(dosModelos.podeGerenciar);
			if (!modeloSelecionadoKey) {
				if (modelos.length > 0) {
					modeloSelecionadoKey = `db:${modelos[0].id}`;
				} else if (modelosPadrao.length > 0) {
					modeloSelecionadoKey = 'padrao:0';
				}
			}

			notificacoesAtivasNoSistema = Boolean(dasPref.notificacoesAtivasNoSistema);
			pushDisponivel = Boolean(dasPref.pushDisponivel);
			whatsappDisponivel = Boolean(dasPref.whatsappDisponivel);
			// Com a aba delas aberta, só a pessoa mexe nas preferências.
			if (dasPref.preferencias && (aba !== 'preferencias' || !tela.carregou)) {
				prefAnuncios = dasPref.preferencias.announcementsEnabled;
				prefEventos = dasPref.preferencias.eventRemindersEnabled;
				prefRsvp = dasPref.preferencias.rsvpRemindersEnabled;
				prefResponsabilidades = dasPref.preferencias.responsibilityRemindersEnabled;
				prefPush = dasPref.preferencias.pushEnabled !== false;
				prefWhatsapp = dasPref.preferencias.whatsappEnabled !== false;
				silencioInicio = dasPref.preferencias.quietStartHour;
				silencioFim = dasPref.preferencias.quietEndHour;
			}

			eventos = dosEventos.eventos ?? [];
			eventoParaTextoId ||= eventos[0]?.id ?? '';
			grupos = dosGrupos?.grupos ?? [];
			novoGrupoId ||= grupos[0]?.id ?? '';

			if (doWpp?.whatsapp) {
				wppStatus = { ...wppStatus, ...doWpp.whatsapp };
				if (!destinoEscolhido) escolherDestino();
			}
			if (podePublicar && wppStatus.enviarModelos && pessoas.length === 0) void buscarPessoas();
		}
	});
	onMount(tela.carregar);

	const falhou = $derived(!tela.carregou && Boolean(tela.erro));
	const itensAba = $derived([
		{ valor: 'avisos' as const, rotulo: 'Avisos', contagem: falhou ? undefined : anuncios.length },
		{ valor: 'modelos' as const, rotulo: 'Modelos e WhatsApp' },
		{ valor: 'preferencias' as const, rotulo: 'Preferências' }
	]);

	/** Para onde o modelo vai, se a pessoa não escolher outro lugar. */
	function escolherDestino() {
		destinoEscolhido = true;
		if (wppStatus.temGrupoGeral) return;
		const subgrupo = wppStatus.gruposMapeados[0];
		destinoModeloTipo = subgrupo ? 'subgrupo' : 'pessoa';
		destinoModeloSubgrupoId = subgrupo ?? '';
	}

	async function buscarPessoas() {
		const d = await pedirParte<any>(api.get('/api/pessoas'));
		pessoas = (d?.pessoas ?? []).map((p: any) => ({ id: p.id, nome: p.nome }));
		destinoModeloPessoaId ||= pessoas[0]?.id ?? '';
	}

	async function mostrarAviso() {
		abrirAviso = true;
		await tick();
		document.getElementById('titulo-aviso')?.focus();
	}

	async function criarAnuncio() {
		if (!novoTitulo.trim() || !novoCorpo.trim()) return;
		salvandoAnuncio = true;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post('/api/comunicacao/anuncios', {
				title: novoTitulo.trim(),
				body: novoCorpo.trim(),
				audienceScope: novoEscopo,
				groupId: novoEscopo === 'group' ? novoGrupoId || null : null,
				targetStatus: novoEscopo === 'status' ? novoStatusAlvo : null,
				targetRoleKey: novoEscopo === 'role' ? novoPapelAlvo : null,
				eventId: novoEventoId || null,
				publicarAgora: podePublicar && publicarAgora,
				enviarWhatsapp:
					podePublicar && publicarAgora && wppStatus.enviarAvisos && enviarNoWhatsappAoPublicar
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				let okMsg = podePublicar && publicarAgora ? 'Aviso publicado.' : 'Rascunho salvo.';
				if (d.whatsappResultado?.ok) {
					const n = d.whatsappResultado.mensagens;
					okMsg =
						d.whatsappResultado.modo === 'grupo'
							? 'Aviso publicado. Ele está sendo enviado no grupo do WhatsApp.'
							: `Aviso publicado. Ele está sendo enviado no WhatsApp para ${n} ${n === 1 ? 'pessoa' : 'pessoas'}.`;
				} else if (d.whatsappResultado?.erro) {
					okMsg = `Aviso publicado no app (WhatsApp: ${d.whatsappResultado.erro})`;
				}
				mensagem = okMsg;
				toasts.sucesso(okMsg);
				novoTitulo = '';
				novoCorpo = '';
				novoEventoId = '';
				abrirAviso = false;
				await tela.carregar();
			} else {
				tela.erro = d.erro ?? 'Não foi possível salvar o aviso.';
			}
		} catch {
			tela.erro = 'Erro ao salvar o aviso.';
		} finally {
			salvandoAnuncio = false;
		}
	}

	async function alterarStatusAnuncio(id: string, status: 'published' | 'archived') {
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.patch(`/api/comunicacao/anuncios/${id}`, { status });
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				const okMsg = status === 'published' ? 'Aviso publicado.' : 'Aviso arquivado.';
				mensagem = okMsg;
				toasts.sucesso(okMsg);
				await tela.carregar();
			} else {
				tela.erro = d.erro ?? 'Não foi possível atualizar o aviso.';
			}
		} catch {
			tela.erro = 'Erro ao atualizar o aviso.';
		}
	}

	async function removerAnuncio(id: string) {
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.delete(`/api/comunicacao/anuncios/${id}`);
			if (res.ok) {
				mensagem = 'Aviso removido.';
				toasts.sucesso('Aviso removido.');
				await tela.carregar();
			} else {
				const d = await res.json().catch(() => ({}));
				tela.erro = d.erro ?? 'Não foi possível remover o aviso.';
			}
		} catch {
			tela.erro = 'Erro ao remover o aviso.';
		}
	}

	async function gerarMensagemWhatsapp() {
		if (!modeloSelecionadoKey) return;
		gerandoTexto = true;
		tela.erro = undefined;
		try {
			const payload: Record<string, unknown> = {
				linkBase: enderecoDoApp()
			};
			if (eventoParaTextoId) payload.eventoId = eventoParaTextoId;

			if (modeloSelecionadoKey.startsWith('db:')) {
				payload.templateId = modeloSelecionadoKey.slice(3);
			} else if (modeloSelecionadoKey.startsWith('padrao:')) {
				const idx = Number.parseInt(modeloSelecionadoKey.slice(7), 10);
				payload.conteudo = modelosPadrao[idx]?.content ?? '';
			}

			const res = await api.post('/api/comunicacao/renderizar', payload);
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				textoGerado = d.texto ?? '';
				whatsappUrlGerada = d.whatsappUrl ?? '';
			} else {
				tela.erro = d.erro ?? 'Não foi possível montar o texto.';
			}
		} catch {
			tela.erro = 'Erro ao montar o texto.';
		} finally {
			gerandoTexto = false;
		}
	}

	async function criarModelo() {
		if (!novoModeloNome.trim() || !novoModeloConteudo.trim()) return;
		salvandoModelo = true;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post('/api/comunicacao/modelos', {
				name: novoModeloNome.trim(),
				category: novoModeloCategoria,
				content: novoModeloConteudo.trim()
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = 'Modelo salvo.';
				toasts.sucesso('Modelo salvo.');
				novoModeloNome = '';
				novoModeloConteudo = '';
				await tela.carregar();
			} else {
				tela.erro = d.erro ?? 'Não foi possível salvar o modelo.';
			}
		} catch {
			tela.erro = 'Erro ao salvar modelo.';
		} finally {
			salvandoModelo = false;
		}
	}

	async function desativarModelo(id: string) {
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.delete(`/api/comunicacao/modelos/${id}`);
			if (res.ok) {
				mensagem = 'Modelo desativado.';
				await tela.carregar();
			} else {
				const d = await res.json().catch(() => ({}));
				tela.erro = d.erro ?? 'Não foi possível desativar o modelo.';
			}
		} catch {
			tela.erro = 'Erro ao desativar modelo.';
		}
	}

	async function enviarAnuncioDiretoWhatsapp(anuncioId: string) {
		enviandoAnuncioWppId = anuncioId;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post('/api/comunicacao/whatsapp/enviar', {
				modo: 'anuncio',
				anuncioId
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				const okMsg = d.mensagem ?? 'Aviso enviado pelo WhatsApp.';
				mensagem = okMsg;
				toasts.sucesso(okMsg);
			} else {
				tela.erro = d.erro ?? 'Não foi possível enviar no WhatsApp. Use o botão Abrir wa.me.';
			}
		} catch {
			tela.erro = 'Erro de rede ao enviar no WhatsApp.';
		} finally {
			enviandoAnuncioWppId = null;
		}
	}

	async function enviarModeloDiretoWhatsapp() {
		if (!textoGerado.trim()) return;
		enviandoModeloWpp = true;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const payload =
				destinoModeloTipo === 'grupo_geral'
					? { modo: 'grupo_geral', mensagem: textoGerado.trim() }
					: destinoModeloTipo === 'subgrupo'
						? { modo: 'subgrupo', groupId: destinoModeloSubgrupoId, mensagem: textoGerado.trim() }
						: { modo: 'pessoa', personId: destinoModeloPessoaId, mensagem: textoGerado.trim() };
			const res = await api.post('/api/comunicacao/whatsapp/enviar', payload);
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				const okMsg = d.mensagem ?? 'Mensagem enviada pelo WhatsApp.';
				mensagem = okMsg;
				toasts.sucesso(okMsg);
			} else {
				tela.erro = d.erro ?? 'Não foi possível enviar diretamente pelo WhatsApp.';
			}
		} catch {
			tela.erro = 'Sem conexão ao enviar mensagem pelo WhatsApp.';
		} finally {
			enviandoModeloWpp = false;
		}
	}

	async function salvarPreferencias() {
		salvandoPref = true;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.put('/api/comunicacao/preferencias', {
				announcementsEnabled: prefAnuncios,
				eventRemindersEnabled: prefEventos,
				rsvpRemindersEnabled: prefRsvp,
				responsibilityRemindersEnabled: prefResponsabilidades,
				pushEnabled: prefPush,
				whatsappEnabled: prefWhatsapp,
				quietStartHour: Number(silencioInicio),
				quietEndHour: Number(silencioFim)
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				const okMsg = d.mensagem ?? 'Preferências salvas.';
				mensagem = okMsg;
				toasts.sucesso(okMsg);
			} else {
				tela.erro = d.erro ?? 'Não foi possível salvar suas preferências.';
			}
		} catch {
			tela.erro = 'Erro ao salvar preferências.';
		} finally {
			salvandoPref = false;
		}
	}

	function abrirWhatsappTexto(texto: string) {
		window.open(
			`https://wa.me/?text=${encodeURIComponent(texto.trim())}`,
			'_blank',
			'noopener,noreferrer'
		);
	}

	async function copiarTexto(texto: string) {
		try {
			await navigator.clipboard.writeText(texto);
			toasts.sucesso('Texto copiado.');
		} catch {
			tela.erro = 'Não foi possível copiar automaticamente. Selecione o texto manualmente.';
		}
	}

	function rotuloPublico(a: any) {
		if (a.audienceScope === 'group') return a.groupName ? `Grupo ${a.groupName}` : 'Grupo';
		if (a.audienceScope === 'status') {
			const nome = estagiosAlvo.find((e) => e.key === a.targetStatus)?.nome ?? a.targetStatus;
			return `Estágio: ${nome ?? ''}`;
		}
		if (a.audienceScope === 'role') {
			const nome = papeisAlvo.find((p) => p.key === a.targetRoleKey)?.nome ?? a.targetRoleKey;
			return `Só ${nome ?? 'papel'}`;
		}
		return 'Todos os Eagles';
	}

	function formatarData(data: string | null) {
		if (!data) return '';
		return new Date(data).toLocaleDateString('pt-BR', {
			day: '2-digit',
			month: '2-digit',
			hour: '2-digit',
			minute: '2-digit'
		});
	}
</script>

<svelte:head>
	<title>Comunicação e avisos · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<header>
			<h1>Comunicação</h1>
			<p class="sub">
				Avisos internos, textos prontos para o WhatsApp e preferências de lembretes.
			</p>
		</header>

		<Abas itens={itensAba} bind:ativa={aba} rotuloLista="Seções de comunicação" />

		{#if tela.erro && tela.carregou}
			<Aviso tom="erro">{tela.erro}</Aviso>
		{/if}
		{#if mensagem}
			<Aviso tom="sucesso">{mensagem}</Aviso>
		{/if}

		{#if tela.carregando}
			<Esqueleto variante="lista" linhas={4} rotulo="Carregando comunicação" />
		{:else if !tela.carregou}
			<FalhaAoCarregar
				icone="comunicacao"
				oQue={aba === 'preferencias' ? 'as suas preferências' : 'os avisos e os modelos'}
				motivo={tela.erro}
				aoTentar={tela.carregar}
			/>
		{:else if aba === 'avisos'}
			<section class="painel" aria-label="Avisos internos">
				{#if podeCriar && !abrirAviso}
					<div>
						<Botao onclick={mostrarAviso}>Novo aviso</Botao>
					</div>
				{:else if podeCriar}
					<section class="novo-aviso surgir">
						<h2>Novo aviso</h2>
						<form
							class="form-bloco"
							onsubmit={(e) => {
								e.preventDefault();
								criarAnuncio();
							}}
						>
							<Campo id="titulo-aviso" rotulo="Título" bind:valor={novoTitulo} obrigatorio />

							<div class="campo-select">
								<label for="escopo-aviso">Público-alvo</label>
								<select id="escopo-aviso" bind:value={novoEscopo}>
									<option value="all">Todos os Eagles</option>
									{#if grupos.length > 0}
										<option value="group">Subgrupo específico</option>
									{/if}
									<option value="status">Por estágio na caminhada</option>
									{#if podeDirecionarPorPapel && papeisAlvo.length > 0}
										<option value="role">Por papel (ex.: só conselheiros)</option>
									{/if}
								</select>
							</div>

							{#if novoEscopo === 'group' && grupos.length > 0}
								<div class="campo-select">
									<label for="grupo-aviso">Subgrupo</label>
									<select id="grupo-aviso" bind:value={novoGrupoId}>
										{#each grupos as g (g.id)}
											<option value={g.id}>{g.name}</option>
										{/each}
									</select>
								</div>
							{/if}

							{#if novoEscopo === 'status'}
								<div class="campo-select">
									<label for="status-aviso">Estágio alvo</label>
									<select id="status-aviso" bind:value={novoStatusAlvo}>
										{#each estagiosAlvo as e (e.key)}
											<option value={e.key}>{e.nome}</option>
										{/each}
									</select>
								</div>
							{/if}

							{#if novoEscopo === 'role'}
								<div class="campo-select">
									<label for="papel-aviso">Papel alvo</label>
									<select
										id="papel-aviso"
										bind:value={novoPapelAlvo}
										aria-describedby="papel-aviso-ajuda"
									>
										{#each papeisAlvo as p (p.key)}
											<option value={p.key}>{p.nome}</option>
										{/each}
									</select>
									<p id="papel-aviso-ajuda" class="ajuda">
										Só quem tem este papel vê o aviso e recebe a notificação.
									</p>
								</div>
							{/if}

							{#if eventos.length > 0}
								<div class="campo-select">
									<label for="evento-aviso">Vincular encontro (opcional)</label>
									<select id="evento-aviso" bind:value={novoEventoId}>
										<option value="">Sem vínculo</option>
										{#each eventos as ev (ev.id)}
											<option value={ev.id}>{ev.title} — {formatarData(ev.startsAt)}</option>
										{/each}
									</select>
								</div>
							{/if}

							<div class="campo-textarea">
								<label for="corpo-aviso">Mensagem</label>
								<textarea
									id="corpo-aviso"
									rows="4"
									bind:value={novoCorpo}
									placeholder="Escreva o aviso de forma direta e clara…"
									required
								></textarea>
							</div>

							{#if podePublicar}
								<label class="check-linha">
									<input type="checkbox" bind:checked={publicarAgora} />
									<span>Publicar imediatamente para o público selecionado</span>
								</label>
								{#if publicarAgora && wppStatus.enviarAvisos}
									<label class="check-linha">
										<input type="checkbox" bind:checked={enviarNoWhatsappAoPublicar} />
										<span>Disparar também pelo WhatsApp conectado</span>
									</label>
								{/if}
							{/if}

							<div class="acoes-linha">
								<Botao tipo="submit" carregando={salvandoAnuncio}>
									{podePublicar && publicarAgora ? 'Publicar aviso' : 'Salvar rascunho'}
								</Botao>
								<Botao
									variante="texto"
									desabilitado={salvandoAnuncio}
									onclick={() => (abrirAviso = false)}
								>
									Cancelar
								</Botao>
							</div>
						</form>
					</section>
				{/if}

				{#if anuncios.length === 0}
					<Vazio
						aguia="mergulho"
						icone="comunicacao"
						titulo="Nenhum aviso publicado"
						texto="Os avisos importantes da liderança e do seu subgrupo aparecem aqui."
					/>
				{:else}
					<ul class="lista">
						{#each anuncios as a (a.id)}
							<li class="item item-vertical">
								<div class="item-topo">
									<div class="item-info">
										<div class="badges">
											<span class="chip chip-publico">{rotuloPublico(a)}</span>
											{#if a.status !== 'published'}
												<span class="chip chip-{a.status}">
													{STATUS_ANUNCIO[a.status] ?? a.status}
												</span>
											{/if}
										</div>
										<strong>{a.title}</strong>
										<span class="meta">
											Por {a.authorName}
											{#if a.publishedAt}
												· {formatarData(a.publishedAt)}{/if}
										</span>
									</div>
								</div>

								<p class="corpo-aviso">{a.body}</p>

								<div class="acoes-item">
									{#if podePublicar && wppStatus.enviarAvisos && a.status === 'published'}
										<Botao
											variante="texto"
											carregando={enviandoAnuncioWppId === a.id}
											onclick={() => enviarAnuncioDiretoWhatsapp(a.id)}
										>
											Enviar no WhatsApp
										</Botao>
									{/if}
									<Botao
										variante="texto"
										onclick={() => abrirWhatsappTexto(`*${a.title}*\n\n${a.body}`)}
									>
										{wppStatus.enviarAvisos ? 'Abrir wa.me' : 'WhatsApp'}
									</Botao>
									<Botao variante="texto" onclick={() => copiarTexto(`${a.title}\n\n${a.body}`)}>
										Copiar
									</Botao>
									{#if podePublicar && a.status === 'draft'}
										<Botao variante="texto" onclick={() => alterarStatusAnuncio(a.id, 'published')}>
											Publicar
										</Botao>
									{/if}
									{#if podeCriar && a.status === 'published'}
										<Botao variante="texto" onclick={() => alterarStatusAnuncio(a.id, 'archived')}>
											Arquivar
										</Botao>
									{/if}
									{#if podeCriar}
										<Botao variante="destrutivo" onclick={() => removerAnuncio(a.id)}>
											Excluir
										</Botao>
									{/if}
								</div>
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		{:else if aba === 'modelos'}
			<section class="painel" aria-label="Modelos e gerador para WhatsApp">
				<div class="bloco-gerador">
					<h2>Gerar texto pronto para WhatsApp</h2>
					<p class="sub">
						Preenche automaticamente data, local e escala — sem incluir telefone, e-mail ou foto dos
						participantes.
					</p>

					<div class="campo-select">
						<label for="seletor-modelo">Modelo</label>
						<select id="seletor-modelo" bind:value={modeloSelecionadoKey}>
							{#if modelos.length > 0}
								<optgroup label="Modelos da equipe">
									{#each modelos as m (m.id)}
										<option value={`db:${m.id}`}>{m.name}</option>
									{/each}
								</optgroup>
							{/if}
							{#if modelosPadrao.length > 0}
								<optgroup label="Modelos iniciais">
									{#each modelosPadrao as mp, idx (mp.name)}
										<option value={`padrao:${idx}`}>{mp.name}</option>
									{/each}
								</optgroup>
							{/if}
						</select>
					</div>

					{#if eventos.length > 0}
						<div class="campo-select">
							<label for="seletor-evento-texto">Encontro de referência</label>
							<select id="seletor-evento-texto" bind:value={eventoParaTextoId}>
								{#each eventos as ev (ev.id)}
									<option value={ev.id}>{ev.title} — {formatarData(ev.startsAt)}</option>
								{/each}
							</select>
						</div>
					{/if}

					<Botao onclick={gerarMensagemWhatsapp} carregando={gerandoTexto} largura="cheia">
						Montar mensagem
					</Botao>

					{#if textoGerado}
						<div class="preview">
							<label for="texto-pronto">Pré-visualização editável</label>
							<textarea id="texto-pronto" rows="6" bind:value={textoGerado}></textarea>
							{#if podePublicar && wppStatus.enviarModelos}
								<div class="envio-direto-wpp">
									<div class="campo-select">
										<label for="destino-wpp-tipo">Enviar diretamente pelo WhatsApp para</label>
										<select id="destino-wpp-tipo" bind:value={destinoModeloTipo}>
											{#if wppStatus.temGrupoGeral}
												<option value="grupo_geral">Grupo geral dos Eagles</option>
											{/if}
											{#if wppStatus.gruposMapeados.length > 0}
												<option value="subgrupo">Grupo de um subgrupo</option>
											{/if}
											{#if pessoas.length > 0}
												<option value="pessoa">Uma pessoa específica</option>
											{/if}
										</select>
									</div>
									{#if destinoModeloTipo === 'subgrupo'}
										<div class="campo-select">
											<label for="destino-wpp-sub">Subgrupo</label>
											<select id="destino-wpp-sub" bind:value={destinoModeloSubgrupoId}>
												{#each grupos.filter( (g) => wppStatus.gruposMapeados.includes(g.id) ) as g (g.id)}
													<option value={g.id}>{g.name}</option>
												{/each}
											</select>
										</div>
									{:else if destinoModeloTipo === 'pessoa' && pessoas.length > 0}
										<div class="campo-select">
											<label for="destino-wpp-pessoa">Pessoa</label>
											<select id="destino-wpp-pessoa" bind:value={destinoModeloPessoaId}>
												{#each pessoas as p (p.id)}
													<option value={p.id}>{p.nome}</option>
												{/each}
											</select>
										</div>
									{/if}
									<Botao
										onclick={enviarModeloDiretoWhatsapp}
										carregando={enviandoModeloWpp}
										largura="cheia"
									>
										Enviar direto pelo WhatsApp
									</Botao>
								</div>
							{/if}
							<div class="acoes-linha">
								<Botao
									variante={podePublicar && wppStatus.enviarModelos ? 'secundario' : 'primario'}
									onclick={() => abrirWhatsappTexto(textoGerado)}
								>
									Abrir no WhatsApp (wa.me)
								</Botao>
								<Botao variante="secundario" onclick={() => copiarTexto(textoGerado)}>
									Copiar texto
								</Botao>
							</div>
						</div>
					{/if}
				</div>

				{#if modelos.length > 0}
					<section class="subsecao">
						<h2>Modelos salvos</h2>
						<ul class="lista">
							{#each modelos as m (m.id)}
								<li class="item item-vertical">
									<div class="item-topo">
										<div class="item-info">
											<strong>{m.name}</strong>
											<span class="meta">
												{CATEGORIA_MODELO[m.category] ?? m.category}
											</span>
										</div>
										{#if podeGerenciarModelos}
											<Botao variante="destrutivo" onclick={() => desativarModelo(m.id)}>
												Desativar
											</Botao>
										{/if}
									</div>
									<pre class="codigo-modelo">{m.content}</pre>
								</li>
							{/each}
						</ul>
					</section>
				{/if}

				{#if podeGerenciarModelos}
					<section class="subsecao">
						<h2>Novo modelo reutilizável</h2>
						<form
							class="form-bloco"
							onsubmit={(e) => {
								e.preventDefault();
								criarModelo();
							}}
						>
							<Campo
								id="nome-modelo"
								rotulo="Nome do modelo"
								bind:valor={novoModeloNome}
								obrigatorio
							/>
							<div class="campo-select">
								<label for="cat-modelo">Categoria</label>
								<select id="cat-modelo" bind:value={novoModeloCategoria}>
									<option value="evento">Encontro</option>
									<option value="escala">Escala</option>
									<option value="lembrete">Lembrete</option>
									<option value="aviso">Aviso</option>
								</select>
							</div>
							<div class="campo-textarea">
								<label for="conteudo-modelo">Conteúdo com variáveis</label>
								<textarea
									id="conteudo-modelo"
									rows="4"
									bind:value={novoModeloConteudo}
									placeholder="*{'{{evento}}'}* em {'{{data}}'} ({'{{local}}'})"
									required
								></textarea>
								{#if variaveis.length > 0}
									<p class="dica-vars">
										Variáveis disponíveis:
										{variaveis.map((v) => `{{${v.chave}}}`).join(', ')}
									</p>
								{/if}
							</div>
							<Botao tipo="submit" largura="cheia" carregando={salvandoModelo}>Salvar modelo</Botao>
						</form>
					</section>
				{/if}
			</section>
		{:else}
			<section class="painel" aria-label="Preferências de notificação">
				{#if !notificacoesAtivasNoSistema}
					<Aviso tom="aviso">
						Notificações automáticas estão desligadas nas configurações gerais dos Eagles. Suas
						preferências abaixo já ficam salvas para quando forem ativadas.
					</Aviso>
				{/if}

				<form
					class="form-bloco"
					onsubmit={(e) => {
						e.preventDefault();
						salvarPreferencias();
					}}
				>
					<fieldset class="grupo-checks">
						<legend>O que você quer receber</legend>
						<Interruptor
							bind:ligado={prefAnuncios}
							rotulo="Avisos publicados para a comunidade ou meu subgrupo"
						/>
						<Interruptor
							bind:ligado={prefEventos}
							rotulo="Lembretes, mudanças e cancelamentos dos encontros"
						/>
						<Interruptor
							bind:ligado={prefRsvp}
							rotulo="Lembretes quando ainda não confirmei presença"
						/>
						<Interruptor
							bind:ligado={prefResponsabilidades}
							rotulo="Lembretes e mudanças das minhas escalas e, se eu cuido delas, quando alguém não pode"
						/>
					</fieldset>

					<fieldset class="grupo-checks">
						<legend>Canais de entrega</legend>
						<Interruptor
							bind:ligado={prefPush}
							rotulo={pushDisponivel
								? 'Alertas com o app fechado, nos aparelhos em que eu ativar'
								: 'Alertas com o app fechado (quando ativados na equipe)'}
						/>
						<Interruptor
							bind:ligado={prefWhatsapp}
							rotulo={whatsappDisponivel
								? 'Receber lembretes e avisos no meu WhatsApp'
								: 'Receber lembretes no WhatsApp (quando ativado na equipe)'}
						/>
					</fieldset>

					<fieldset class="grupo-checks">
						<legend>Janela de silêncio</legend>
						<p class="sub">
							Avisos e lembretes só chegam ao seu celular depois deste intervalo (padrão: 22h às
							7h).
						</p>
						<div class="grade-horas">
							<div class="campo-select">
								<label for="silencio-inicio">Das</label>
								<select id="silencio-inicio" bind:value={silencioInicio}>
									{#each HORAS as h (h)}
										<option value={h}>{String(h).padStart(2, '0')}h</option>
									{/each}
								</select>
							</div>
							<div class="campo-select">
								<label for="silencio-fim">Até</label>
								<select id="silencio-fim" bind:value={silencioFim}>
									{#each HORAS as h (h)}
										<option value={h}>{String(h).padStart(2, '0')}h</option>
									{/each}
								</select>
							</div>
						</div>
					</fieldset>

					<Botao tipo="submit" largura="cheia" carregando={salvandoPref}>Salvar preferências</Botao>
				</form>
			</section>
		{/if}
	</div>
</main>

<style>
	header {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.sub {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.painel,
	.form-bloco,
	.bloco-gerador,
	.novo-aviso,
	.preview {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.bloco-gerador,
	.novo-aviso {
		padding: var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
	}

	.envio-direto-wpp {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding: var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie-2);
	}

	.bloco-gerador h2,
	.novo-aviso h2,
	.subsecao h2 {
		font-size: var(--texto-lg);
	}

	.campo-select,
	.campo-textarea {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.campo-select label,
	.campo-textarea label,
	.preview label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.dica-vars {
		font-size: var(--texto-xs);
		color: var(--cor-texto-3);
		font-family: var(--fonte-mono);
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
		flex-direction: column;
		gap: var(--esp-2);
		padding: var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
	}

	.item-topo {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--esp-3);
	}

	.item-info {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}

	.badges {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-1);
	}

	.chip {
		font-size: var(--texto-xs);
		font-weight: 700;
		padding: 2px 8px;
		border-radius: var(--raio-cheio);
	}

	.chip-publico {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
	}

	.chip-draft {
		background: var(--cor-aviso-suave);
		color: var(--cor-aviso);
	}

	.chip-archived {
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
	}

	.meta {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.corpo-aviso {
		font-size: var(--texto-sm);
		color: var(--cor-texto);
		white-space: pre-wrap;
	}

	.codigo-modelo {
		font-family: var(--fonte-mono);
		font-size: var(--texto-xs);
		background: var(--cor-superficie-2);
		padding: var(--esp-3);
		border-radius: var(--raio-sm);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.acoes-item,
	.acoes-linha {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.acoes-item {
		padding-top: var(--esp-2);
		border-top: 1px solid var(--cor-linha);
	}

	.subsecao {
		padding-top: var(--esp-4);
		border-top: 1px solid var(--cor-linha);
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.grupo-checks {
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		padding: var(--esp-4);
		background: var(--cor-superficie);
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.grupo-checks legend {
		font-family: var(--fonte-titulo);
		font-weight: 700;
		font-size: var(--texto-base);
		padding-inline: var(--esp-1);
	}

	.check-linha {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		font-size: var(--texto-sm);
		cursor: pointer;
	}

	.grade-horas {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--esp-3);
	}
</style>
