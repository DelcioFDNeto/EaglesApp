<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import Abas from '$ui/Abas.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import BadgeStatus from '$ui/BadgeStatus.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { api } from '$lib/api';
	import ChipDaEscala from '$lib/eventos/ChipDaEscala.svelte';
	import RespostaDaEscala from '$lib/eventos/RespostaDaEscala.svelte';
	import { carregamento } from '$lib/carregamento.svelte';
	import { soOUltimo } from '$lib/ordem-dos-pedidos';
	import { pedirSePuder } from '$lib/pedir';
	import { sessao } from '$lib/sessao.svelte';
	import { toasts } from '$lib/toasts.svelte';
	import { linhasDaEscala, precisaDeOutraPessoa, type MinhaFuncao } from '$shared/escala';

	type Aba = 'minhas' | 'escala' | 'tipos';

	let aba = $state<Aba>('minhas');
	let mensagem = $state<string | undefined>(undefined);

	let podeGerenciar = $state(false);
	let minhasEscalas = $state<any[]>([]);
	let tipos = $state<any[]>([]);
	let eventos = $state<any[]>([]);
	let pessoas = $state<any[]>([]);
	let eventoSelecionadoId = $state('');
	let escalaEvento = $state<any[]>([]);
	/** De que encontro é a escala na tela. */
	let escalaDe = $state('');
	let erroEscala = $state<string | undefined>(undefined);

	// Formulário: novo tipo de responsabilidade (RN-16 / RF-07.6)
	let novoTipoNome = $state('');
	let novoTipoDescricao = $state('');
	let novoTipoIntervalo = $state('14');
	let novoTipoCategoria = $state('');

	// Tipos de evento: uma responsabilidade pode ser categoria fixa de um deles (ex.: PG).
	let tiposEvento = $state<Array<{ id: string; name: string; active: boolean }>>([]);
	let salvandoCategoriaId = $state<string | null>(null);
	const tiposEventoAtivos = $derived(tiposEvento.filter((t) => t.active));
	const nomeDoTipoEvento = (id: string | null | undefined) =>
		tiposEvento.find((t) => t.id === id)?.name ?? null;
	let salvandoTipo = $state(false);

	// Formulário: atribuição manual (RN-17 / RF-07.2)
	let respSelecionadaId = $state('');
	let pessoaSelecionadaId = $state('');
	let obsEscala = $state('');
	let salvandoEscala = $state(false);

	// Geração e confirmação de proposta (RN-18 / RF-07.4)
	let gerandoProposta = $state(false);
	let confirmandoProposta = $state(false);

	type SugestaoSubstituto = {
		personId: string;
		nome: string;
		respeitaIntervalo: boolean;
		rsvp: 'confirmado' | 'talvez' | 'nao_vou' | null;
		carga90Dias: number;
		frequencia90d: number;
		justificativa: string;
	};

	// Troca de responsável (RF-07.5)
	let trocandoId = $state<string | null>(null);
	let substitutoId = $state('');
	let motivoTroca = $state('');
	let salvandoTroca = $state(false);
	let substitutosSugeridos = $state<SugestaoSubstituto[]>([]);
	let carregandoSubstitutos = $state(false);

	const propostasPendentes = $derived(escalaEvento.filter((item) => item.status === 'proposta'));

	const escalaAtiva = $derived(escalaEvento.filter((item) => item.status !== 'trocada'));

	const eventoAtual = $derived(eventos.find((e) => e.id === eventoSelecionadoId) ?? null);
	/** `?eventoId=` abre a escala daquele encontro. */
	function abrirDoEndereco(): boolean {
		const pedido = page.url.searchParams.get('eventoId');
		if (!pedido) return false;
		eventoSelecionadoId = pedido;
		aba = 'escala';
		return true;
	}

	// "Ver escala", no Asa, ou um aviso tocado com esta tela já aberta: só o endereço muda.
	afterNavigate(({ from, to }) => {
		if (from?.route.id === to?.route.id && abrirDoEndereco()) {
			void carregarEscalaDoEvento(eventoSelecionadoId);
		}
	});

	const tela = carregamento({
		buscar: async () => {
			const [dasMinhas, dosTipos, dosEventos, dosTiposEvento] = await Promise.all([
				pedirSePuder<any>(api.get('/api/escalas/minhas')),
				pedirSePuder<any>(api.get('/api/responsabilidades')),
				pedirSePuder<any>(api.get('/api/eventos')),
				pedirSePuder<any>(api.get('/api/eventos/tipos'))
			]);
			const deQual: string = eventoSelecionadoId || dosEventos?.eventos?.[0]?.id || '';
			const [daEquipe, daEscala] = await Promise.all([
				dosTipos?.podeGerenciar ? pedirSePuder<any>(api.get('/api/pessoas')) : null,
				deQual ? buscarEscala(deQual) : null
			]);
			return { dasMinhas, dosTipos, dosEventos, dosTiposEvento, daEquipe, deQual, daEscala };
		},
		mostrar: (d) => {
			minhasEscalas = d.dasMinhas?.escalas ?? [];
			tiposEvento = d.dosTiposEvento?.tipos ?? [];
			tipos = d.dosTipos?.responsabilidades ?? [];
			podeGerenciar = Boolean(d.dosTipos?.podeGerenciar);
			eventos = d.dosEventos?.eventos ?? [];
			pessoas = d.daEquipe?.pessoas ?? [];
			respSelecionadaId ||= tipos[0]?.id ?? '';
			pessoaSelecionadaId ||= pessoas[0]?.id ?? '';
			eventoSelecionadoId ||= d.deQual;
			// A pessoa pode ter escolhido outro encontro enquanto a resposta vinha.
			if (d.daEscala && d.deQual === eventoSelecionadoId) mostrarEscala(d.daEscala, d.deQual);
		}
	});
	const falhou = $derived(!tela.carregou && Boolean(tela.erro));
	const itensAba = $derived([
		{
			valor: 'minhas' as const,
			rotulo: 'Minhas',
			contagem: falhou ? undefined : minhasEscalas.length
		},
		{ valor: 'escala' as const, rotulo: 'Escala por encontro' },
		{ valor: 'tipos' as const, rotulo: 'Tipos', contagem: falhou ? undefined : tipos.length }
	]);

	onMount(() => {
		abrirDoEndereco();
		void tela.carregar();
	});

	const buscarEscala = async (eventoId: string): Promise<any[]> =>
		(await pedirSePuder<any>(api.get(`/api/escalas?eventoId=${encodeURIComponent(eventoId)}`)))
			?.escalas ?? [];

	function mostrarEscala(escalas: any[], eventoId: string) {
		escalaEvento = escalas;
		escalaDe = eventoId;
		erroEscala = undefined;
	}

	const pedirEscala = soOUltimo();

	async function carregarEscalaDoEvento(eventoId: string) {
		const vale = pedirEscala();
		try {
			const escalas = await buscarEscala(eventoId);
			if (vale()) mostrarEscala(escalas, eventoId);
		} catch (e) {
			if (vale()) erroEscala = (e as Error).message;
		}
	}

	/** A escala mudou aqui: o encontro escolhido, as funções da própria pessoa e o número do menu. */
	async function recarregarEscala() {
		void sessao.atualizar();
		const [, resMinhas] = await Promise.all([
			carregarEscalaDoEvento(eventoSelecionadoId),
			api.get('/api/escalas/minhas').catch(() => null)
		]);
		if (resMinhas?.ok) {
			const d = await resMinhas.json();
			minhasEscalas = d.escalas ?? [];
		}
	}

	function guardarFuncao(funcao: MinhaFuncao) {
		minhasEscalas = minhasEscalas.map((e) =>
			e.id === funcao.escalaId ? { ...e, minha: funcao } : e
		);
		void recarregarEscala();
	}

	async function criarTipo() {
		if (!novoTipoNome.trim()) return;
		salvandoTipo = true;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const intervalo = Math.max(0, Number.parseInt(novoTipoIntervalo, 10) || 0);
			const res = await api.post('/api/responsabilidades', {
				nome: novoTipoNome.trim(),
				descricao: novoTipoDescricao.trim() || undefined,
				intervaloMinimoDias: intervalo,
				tipoEventoId: novoTipoCategoria || undefined
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = 'Responsabilidade criada.';
				toasts.sucesso('Responsabilidade criada.');
				novoTipoNome = '';
				novoTipoDescricao = '';
				novoTipoIntervalo = '14';
				novoTipoCategoria = '';
				await tela.carregar();
			} else {
				tela.erro = d.erro ?? 'Não foi possível criar a responsabilidade.';
			}
		} catch {
			tela.erro = 'Erro ao salvar responsabilidade.';
		} finally {
			salvandoTipo = false;
		}
	}

	async function mudarCategoria(id: string, tipoEventoId: string) {
		salvandoCategoriaId = id;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.put(`/api/responsabilidades/${id}`, {
				tipoEventoId: tipoEventoId || null
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				toasts.sucesso(
					tipoEventoId ? 'Agora é categoria fixa desse tipo.' : 'Deixou de ser categoria fixa.'
				);
				await tela.carregar();
			} else {
				tela.erro = d.erro ?? 'Não foi possível mudar a categoria.';
			}
		} catch {
			tela.erro = 'Erro ao mudar a categoria.';
		} finally {
			salvandoCategoriaId = null;
		}
	}

	async function desativarTipo(id: string) {
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.delete(`/api/responsabilidades/${id}`);
			if (res.ok) {
				mensagem = 'Responsabilidade desativada.';
				toasts.sucesso('Responsabilidade desativada.');
				await tela.carregar();
			} else {
				const d = await res.json().catch(() => ({}));
				tela.erro = d.erro ?? 'Não foi possível desativar.';
			}
		} catch {
			tela.erro = 'Erro ao desativar responsabilidade.';
		}
	}

	async function atribuirManual() {
		if (!eventoSelecionadoId || !respSelecionadaId || !pessoaSelecionadaId) {
			tela.erro = 'Selecione evento, responsabilidade e pessoa.';
			return;
		}
		salvandoEscala = true;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post('/api/escalas', {
				eventoId: eventoSelecionadoId,
				responsabilidadeId: respSelecionadaId,
				personId: pessoaSelecionadaId,
				observacoes: obsEscala.trim() || undefined
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = 'Pessoa atribuída à escala.';
				toasts.sucesso('Pessoa atribuída à escala.');
				obsEscala = '';
				await recarregarEscala();
			} else {
				tela.erro = d.erro ?? 'Não foi possível atribuir na escala.';
			}
		} catch {
			tela.erro = 'Erro ao salvar escala.';
		} finally {
			salvandoEscala = false;
		}
	}

	async function gerarProposta() {
		if (!eventoSelecionadoId) return;
		gerandoProposta = true;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post('/api/escalas/gerar', {
				eventoId: eventoSelecionadoId
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = d.mensagem ?? 'Proposta gerada para revisão.';
				await recarregarEscala();
			} else {
				tela.erro = d.erro ?? 'Não foi possível gerar proposta de escala.';
			}
		} catch {
			tela.erro = 'Erro ao gerar proposta de escala.';
		} finally {
			gerandoProposta = false;
		}
	}

	async function decidirProposta(propostaId: string, descartarTodos: boolean) {
		confirmandoProposta = true;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post('/api/escalas/confirmar', {
				propostaId,
				descartarTodos
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				const okMsg =
					d.mensagem ?? (descartarTodos ? 'Proposta descartada.' : 'Proposta confirmada.');
				mensagem = okMsg;
				toasts.sucesso(okMsg);
				await recarregarEscala();
			} else {
				tela.erro = d.erro ?? 'Não foi possível atualizar a proposta.';
			}
		} catch {
			tela.erro = 'Erro ao confirmar proposta.';
		} finally {
			confirmandoProposta = false;
		}
	}

	async function atualizarItemEscala(id: string, acao: 'confirmar' | 'cumprida') {
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.patch(`/api/escalas/${id}`, { acao });
			if (res.ok) {
				const okMsg = acao === 'confirmar' ? 'Atribuição confirmada.' : 'Marcada como cumprida.';
				mensagem = okMsg;
				toasts.sucesso(okMsg);
				await recarregarEscala();
			} else {
				const d = await res.json().catch(() => ({}));
				tela.erro = d.erro ?? 'Não foi possível atualizar.';
			}
		} catch {
			tela.erro = 'Erro ao atualizar escala.';
		}
	}

	async function abrirTroca(item: any) {
		if (trocandoId === item.id) {
			trocandoId = null;
			substitutosSugeridos = [];
			carregandoSubstitutos = false;
			return;
		}
		trocandoId = item.id;
		const inicial = pessoas.find((p) => p.id !== item.personId)?.id ?? '';
		substitutoId = inicial;
		motivoTroca = '';
		substitutosSugeridos = [];
		carregandoSubstitutos = true;
		try {
			const res = await api.get(`/api/escalas/${item.id}/substitutos`);
			if (res.ok && trocandoId === item.id) {
				const d = await res.json();
				substitutosSugeridos = d.substitutos ?? [];
				// Quem já escolheu alguém enquanto as sugestões carregavam fica com a própria escolha.
				if (substitutosSugeridos.length > 0 && substitutoId === inicial) {
					substitutoId = substitutosSugeridos[0]!.personId;
				}
			}
		} catch {
			// Mantém seleção manual no campo caso a sugestão falhe
		} finally {
			if (trocandoId === item.id) {
				carregandoSubstitutos = false;
			}
		}
	}

	async function confirmarTroca(id: string) {
		if (!substitutoId) {
			tela.erro = 'Escolha quem vai assumir a responsabilidade.';
			return;
		}
		salvandoTroca = true;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.patch(`/api/escalas/${id}`, {
				acao: 'trocar',
				novoPersonId: substitutoId,
				motivo: motivoTroca.trim() || undefined
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = 'Troca registrada com histórico preservado.';
				toasts.sucesso('Troca registrada.');
				trocandoId = null;
				substitutoId = '';
				motivoTroca = '';
				substitutosSugeridos = [];
				await recarregarEscala();
			} else {
				tela.erro = d.erro ?? 'Não foi possível registrar a troca.';
			}
		} catch {
			tela.erro = 'Erro ao registrar troca.';
		} finally {
			salvandoTroca = false;
		}
	}

	async function removerItemEscala(id: string) {
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.delete(`/api/escalas/${id}`);
			if (res.ok) {
				mensagem = 'Atribuição removida.';
				await recarregarEscala();
			} else {
				const d = await res.json().catch(() => ({}));
				tela.erro = d.erro ?? 'Não foi possível remover.';
			}
		} catch {
			tela.erro = 'Erro ao remover atribuição.';
		}
	}

	function compartilharEscalaWhatsapp() {
		if (!eventoAtual || escalaAtiva.length === 0) return;
		const linhas = [
			`*Escala — ${eventoAtual.title}*`,
			`Data: ${formatarData(eventoAtual.startsAt)}`,
			eventoAtual.location ? `Local: ${eventoAtual.location}` : null,
			'',
			...linhasDaEscala(escalaAtiva)
		].filter((l) => l !== null);

		window.open(
			`https://wa.me/?text=${encodeURIComponent(linhas.join('\n'))}`,
			'_blank',
			'noopener,noreferrer'
		);
	}

	function formatarData(data: string | null) {
		if (!data) return 'Data não definida';
		return new Date(data).toLocaleDateString('pt-BR', {
			weekday: 'short',
			day: '2-digit',
			month: '2-digit',
			hour: '2-digit',
			minute: '2-digit'
		});
	}
</script>

<svelte:head>
	<title>Responsabilidades e escalas · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<header class="cabecalho-tela">
			<h1>Responsabilidades</h1>
			<p class="sub">
				Acompanhe suas escalas, organize funções de cada encontro e revise sugestões antes de
				confirmar.
			</p>
		</header>

		<Abas itens={itensAba} bind:ativa={aba} rotuloLista="Seções de responsabilidades" />

		{#if tela.erro && tela.carregou}
			<Aviso tom="erro">{tela.erro}</Aviso>
		{/if}
		{#if mensagem}
			<Aviso tom="sucesso">{mensagem}</Aviso>
		{/if}

		{#if tela.carregando}
			<Esqueleto variante="lista" linhas={4} rotulo="Carregando responsabilidades" />
		{:else if !tela.carregou}
			<FalhaAoCarregar
				icone="escalas"
				oQue="as escalas"
				motivo={tela.erro}
				aoTentar={tela.carregar}
			/>
		{:else if aba === 'minhas'}
			<section class="painel" aria-label="Minhas responsabilidades">
				{#if minhasEscalas.length === 0}
					<Vazio
						aguia="asas"
						icone="escalas"
						titulo="Nenhuma responsabilidade atribuída"
						texto="Quando você for escalado para um encontro, suas funções aparecem aqui."
					/>
				{:else}
					<ul class="lista">
						{#each minhasEscalas as item (item.id)}
							<li class="item item-vertical">
								<div class="item-topo">
									<div class="item-info">
										<strong>{item.responsabilidadeNome}</strong>
										<a href={`/eventos/${item.eventId}`} class="link-evento">
											{item.eventoTitulo}
										</a>
										<span class="meta">
											{formatarData(item.eventoInicio)}
											{#if item.eventoLocal}
												· {item.eventoLocal}{/if}
										</span>
										{#if item.observacoes}
											<span class="meta">{item.observacoes}</span>
										{/if}
									</div>
									{#if item.cancelado}
										<BadgeStatus texto="Cancelado" tom="neutro" />
									{:else if !item.minha?.podeResponder}
										<div class="chips-item">
											<ChipDaEscala status={item.status} situacao={item.minha?.situacao} minha />
										</div>
									{/if}
								</div>
								{#if item.minha?.podeResponder}
									<RespostaDaEscala
										funcao={item.minha}
										comNome={false}
										aoResponder={guardarFuncao}
									/>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		{:else if aba === 'escala'}
			<section class="painel" aria-label="Escala por encontro">
				{#if eventos.length === 0}
					<Vazio
						aguia="mergulho"
						icone="eventos"
						titulo="Nenhum encontro cadastrado"
						texto="Crie um encontro primeiro para montar a escala de responsabilidades."
					/>
				{:else}
					<div class="campo-select">
						<label for="seletor-evento">Encontro</label>
						<select
							id="seletor-evento"
							bind:value={eventoSelecionadoId}
							onchange={() => carregarEscalaDoEvento(eventoSelecionadoId)}
						>
							{#each eventos as ev (ev.id)}
								<option value={ev.id}>
									{ev.title} — {formatarData(ev.startsAt)}
								</option>
							{/each}
						</select>
					</div>

					{#if escalaDe === eventoSelecionadoId}
						{#if erroEscala}
							<Aviso tom="erro">A escala não foi atualizada. {erroEscala}</Aviso>
						{/if}

						{#if podeGerenciar}
							<div class="acoes-linha">
								<Botao variante="secundario" carregando={gerandoProposta} onclick={gerarProposta}>
									Gerar sugestão de escala
								</Botao>
								{#if escalaAtiva.length > 0}
									<Botao variante="texto" onclick={compartilharEscalaWhatsapp}>
										Enviar no WhatsApp
									</Botao>
								{/if}
							</div>
						{:else if escalaAtiva.length > 0}
							<div class="acoes-linha">
								<Botao variante="secundario" onclick={compartilharEscalaWhatsapp}>
									Compartilhar escala no WhatsApp
								</Botao>
							</div>
						{/if}

						{#if propostasPendentes.length > 0 && podeGerenciar}
							{@const propostaId = propostasPendentes[0]?.propostaId}
							<div class="caixa-revisao" role="region" aria-label="Revisão de proposta de escala">
								<strong>Proposta aguardando revisão ({propostasPendentes.length})</strong>
								<p>
									Escalas geradas nunca viram oficiais sozinhas. Revise os nomes abaixo e confirme
									ou descarte.
								</p>
								{#if propostaId}
									<div class="acoes-linha">
										<Botao
											carregando={confirmandoProposta}
											onclick={() => decidirProposta(propostaId, false)}
										>
											Confirmar proposta
										</Botao>
										<Botao
											variante="destrutivo"
											desabilitado={confirmandoProposta}
											onclick={() => decidirProposta(propostaId, true)}
										>
											Descartar proposta
										</Botao>
									</div>
								{/if}
							</div>
						{/if}

						{#if escalaAtiva.length === 0}
							<p class="texto-vazio">Nenhuma responsabilidade definida ainda para este encontro.</p>
						{:else}
							<ul class="lista">
								{#each escalaAtiva as item (item.id)}
									{@const precisaTrocar = precisaDeOutraPessoa(item.situacao)}
									<li class="item item-vertical" class:precisa-trocar={precisaTrocar}>
										<div class="item-topo">
											<div class="item-info">
												<strong>{item.responsabilidadeNome}</strong>
												<span class="pessoa">{item.pessoaNome}</span>
												{#if item.motivoResposta}
													<span class="meta">Motivo: {item.motivoResposta}</span>
												{/if}
												{#if item.observacoes}
													<span class="meta">{item.observacoes}</span>
												{/if}
											</div>
											<div class="chips-item">
												<ChipDaEscala status={item.status} situacao={item.situacao} />
											</div>
										</div>

										{#if podeGerenciar}
											<div class="acoes-item">
												{#if precisaTrocar}
													<Botao variante="secundario" onclick={() => abrirTroca(item)}
														>Trocar</Botao
													>
												{/if}
												<!-- Nome digitado (sem cadastro) não tem confirmação nem troca. -->
												{#if item.personId && item.status === 'proposta'}
													<Botao
														variante="texto"
														onclick={() => atualizarItemEscala(item.id, 'confirmar')}
													>
														Confirmar
													</Botao>
												{/if}
												{#if item.personId && item.status === 'confirmada'}
													<Botao
														variante="texto"
														onclick={() => atualizarItemEscala(item.id, 'cumprida')}
													>
														Marcar cumprida
													</Botao>
												{/if}
												{#if item.personId && !precisaTrocar}
													<Botao variante="texto" onclick={() => abrirTroca(item)}>Trocar</Botao>
												{/if}
												<Botao variante="destrutivo" onclick={() => removerItemEscala(item.id)}>
													Remover
												</Botao>
											</div>

											{#if trocandoId === item.id}
												<form
													class="form-troca surgir"
													onsubmit={(e) => {
														e.preventDefault();
														confirmarTroca(item.id);
													}}
												>
													<div class="sugestoes-substituto" aria-live="polite">
														<span class="sugestoes-titulo">Substitutos sugeridos</span>
														{#if carregandoSubstitutos}
															<span class="meta">Calculando melhores opções…</span>
														{:else if substitutosSugeridos.length === 0}
															<span class="meta"
																>Nenhuma sugestão disponível para este encontro.</span
															>
														{:else}
															<div class="lista-sugestoes" role="list">
																{#each substitutosSugeridos as sug (sug.personId)}
																	<button
																		type="button"
																		class="sugestao-btn"
																		class:selecionada={substitutoId === sug.personId}
																		aria-pressed={substitutoId === sug.personId}
																		onclick={() => (substitutoId = sug.personId)}
																	>
																		<span class="sugestao-topo">
																			<strong>{sug.nome}</strong>
																			{#if sug.rsvp === 'confirmado'}
																				<span class="chip chip-confirmada">Confirmado</span>
																			{:else if sug.rsvp === 'talvez'}
																				<span class="chip chip-proposta">Talvez</span>
																			{/if}
																		</span>
																		<span class="meta">{sug.justificativa}</span>
																	</button>
																{/each}
															</div>
														{/if}
													</div>

													<div class="campo-select">
														<label for={`sub-${item.id}`}>Substituir por</label>
														<select id={`sub-${item.id}`} bind:value={substitutoId}>
															{#each substitutosSugeridos.filter((s) => !pessoas.some((p) => p.id === s.personId)) as s (s.personId)}
																<option value={s.personId}>{s.nome}</option>
															{/each}
															{#each pessoas.filter((p) => p.id !== item.personId) as p (p.id)}
																<option value={p.id}>{p.nome}</option>
															{/each}
														</select>
													</div>
													<Campo
														id={`motivo-${item.id}`}
														rotulo="Motivo (opcional)"
														bind:valor={motivoTroca}
													/>
													<div class="acoes-linha">
														<Botao tipo="submit" carregando={salvandoTroca}>Salvar troca</Botao>
														<Botao
															variante="texto"
															onclick={() => {
																trocandoId = null;
																substitutosSugeridos = [];
															}}
														>
															Cancelar
														</Botao>
													</div>
												</form>
											{/if}
										{/if}
									</li>
								{/each}
							</ul>
						{/if}

						{#if podeGerenciar && tipos.length > 0 && pessoas.length > 0}
							<section class="subsecao">
								<h2>Atribuir manualmente</h2>
								<form
									class="form-bloco"
									onsubmit={(e) => {
										e.preventDefault();
										atribuirManual();
									}}
								>
									<div class="campo-select">
										<label for="resp-manual">Responsabilidade</label>
										<select id="resp-manual" bind:value={respSelecionadaId}>
											{#each tipos as t (t.id)}
												<option value={t.id}>{t.nome}</option>
											{/each}
										</select>
									</div>

									<div class="campo-select">
										<label for="pessoa-manual">Pessoa</label>
										<select id="pessoa-manual" bind:value={pessoaSelecionadaId}>
											{#each pessoas as p (p.id)}
												<option value={p.id}>{p.nome}</option>
											{/each}
										</select>
									</div>

									<Campo id="obs-escala" rotulo="Observação (opcional)" bind:valor={obsEscala} />

									<Botao tipo="submit" largura="cheia" carregando={salvandoEscala}>
										Adicionar à escala
									</Botao>
								</form>
							</section>
						{/if}
					{:else if erroEscala}
						<FalhaAoCarregar
							icone="escalas"
							oQue="a escala deste encontro"
							motivo={erroEscala}
							aoTentar={() => carregarEscalaDoEvento(eventoSelecionadoId)}
						/>
					{:else}
						<Esqueleto variante="lista" linhas={3} rotulo="Carregando a escala" />
					{/if}
				{/if}
			</section>
		{:else}
			<section class="painel" aria-label="Tipos de responsabilidade">
				{#if tipos.length === 0}
					<Vazio
						aguia="mergulho"
						icone="escalas"
						titulo="Nenhum tipo cadastrado"
						texto="Cadastre funções como Mensagem, Música, Lanche, Organização ou Recepção."
					/>
				{:else}
					<ul class="lista">
						{#each tipos as t (t.id)}
							<li class="item">
								<div class="item-info">
									<strong>{t.nome}</strong>
									{#if t.descricao}
										<span class="meta">{t.descricao}</span>
									{/if}
									<span class="meta">
										Intervalo mínimo: {t.intervaloMinimoDias}
										{t.intervaloMinimoDias === 1 ? 'dia' : 'dias'}
									</span>
									{#if podeGerenciar}
										<div class="campo-select campo-categoria">
											<label for={`categoria-${t.id}`}>Categoria fixa de</label>
											<select
												id={`categoria-${t.id}`}
												value={t.tipoEventoId ?? ''}
												disabled={salvandoCategoriaId === t.id}
												onchange={(e) => mudarCategoria(t.id, e.currentTarget.value)}
											>
												<option value="">Nenhum tipo de evento</option>
												{#each tiposEvento.filter((te) => te.active || te.id === t.tipoEventoId) as te (te.id)}
													<option value={te.id}>{te.name}</option>
												{/each}
											</select>
										</div>
									{:else if nomeDoTipoEvento(t.tipoEventoId)}
										<span class="meta">Categoria fixa de {nomeDoTipoEvento(t.tipoEventoId)}</span>
									{/if}
								</div>
								{#if podeGerenciar}
									<Botao variante="destrutivo" onclick={() => desativarTipo(t.id)}>Desativar</Botao>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}

				{#if podeGerenciar}
					<section class="subsecao">
						<h2>Novo tipo de responsabilidade</h2>
						<form
							class="form-bloco"
							onsubmit={(e) => {
								e.preventDefault();
								criarTipo();
							}}
						>
							<Campo id="novo-tipo-nome" rotulo="Nome" bind:valor={novoTipoNome} obrigatorio />
							<Campo
								id="novo-tipo-desc"
								rotulo="Descrição (opcional)"
								bind:valor={novoTipoDescricao}
							/>
							<Campo
								id="novo-tipo-intervalo"
								rotulo="Intervalo mínimo entre repetições (dias)"
								ajuda="Usado pela geração de escala para evitar sobrecarga."
								inputmode="numeric"
								bind:valor={novoTipoIntervalo}
							/>
							<div class="campo-select">
								<label for="novo-tipo-categoria">Categoria fixa de</label>
								<select id="novo-tipo-categoria" bind:value={novoTipoCategoria}>
									<option value="">Nenhum tipo de evento</option>
									{#each tiposEventoAtivos as te (te.id)}
										<option value={te.id}>{te.name}</option>
									{/each}
								</select>
								<p class="meta">Aparece em todo evento desse tipo, como as categorias do PG.</p>
							</div>
							<Botao tipo="submit" largura="cheia" carregando={salvandoTipo}>
								Criar responsabilidade
							</Botao>
						</form>
					</section>
				{/if}
			</section>
		{/if}
	</div>
</main>

<style>
	.sub {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.painel {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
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

	.campo-categoria {
		margin-top: var(--esp-2);
		gap: var(--esp-1);
	}

	.acoes-linha {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.caixa-revisao {
		padding: var(--esp-4);
		background: var(--cor-aviso-suave);
		color: var(--cor-aviso);
		border: 1px solid var(--cor-aviso);
		border-radius: var(--raio);
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.caixa-revisao p {
		font-size: var(--texto-sm);
		color: var(--cor-texto);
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

	.item-vertical {
		flex-direction: column;
		align-items: stretch;
	}

	.item-topo {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--esp-3);
	}

	.precisa-trocar {
		border-color: var(--cor-erro);
	}

	.chips-item {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--esp-1);
	}

	.item-info {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.link-evento {
		font-size: var(--texto-sm);
		font-weight: 600;
	}

	.pessoa {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto);
	}

	.meta {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.acoes-item {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-1);
		padding-top: var(--esp-2);
		border-top: 1px solid var(--cor-linha);
	}

	.form-troca {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	.sugestoes-substituto {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.sugestoes-titulo {
		font-size: var(--texto-xs);
		font-weight: 700;
		color: var(--cor-texto-2);
		text-transform: uppercase;
		letter-spacing: 0.03em;
	}

	.lista-sugestoes {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.sugestao-btn {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 4px;
		width: 100%;
		text-align: left;
		padding: var(--esp-2) var(--esp-3);
		min-height: var(--toque-min);
		background: var(--cor-superficie-2);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio-sm);
		color: var(--cor-texto);
		cursor: pointer;
		transition:
			border-color var(--transicao),
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.sugestao-btn:active {
		transform: scale(0.985);
	}

	@media (hover: hover) and (pointer: fine) {
		.sugestao-btn:hover {
			border-color: var(--cor-marca-borda);
		}
	}

	.sugestao-btn.selecionada {
		background: var(--cor-marca-suave);
		border-color: var(--cor-marca);
	}

	.sugestao-topo {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
		width: 100%;
		font-size: var(--texto-sm);
	}

	.chip {
		flex: none;
		font-size: var(--texto-xs);
		font-weight: 700;
		padding: 2px 8px;
		border-radius: var(--raio-cheio);
	}

	.chip-proposta {
		background: var(--cor-aviso-suave);
		color: var(--cor-aviso);
	}

	.chip-confirmada {
		background: var(--cor-sucesso-suave);
		color: var(--cor-sucesso);
	}

	.subsecao {
		padding-top: var(--esp-4);
		border-top: 1px solid var(--cor-linha);
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.subsecao h2 {
		font-size: var(--texto-lg);
	}

	.form-bloco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.texto-vazio {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	@media (prefers-reduced-motion: reduce) {
		.sugestao-btn:active {
			transform: none;
		}
	}
</style>
