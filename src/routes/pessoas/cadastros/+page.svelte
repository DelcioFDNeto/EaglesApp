<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Icone from '$ui/Icone.svelte';
	import { api } from '$lib/api';
	import PedidosDeAcesso from '$lib/cadastro/PedidosDeAcesso.svelte';
	import type { PedidoDeAcesso } from '$lib/cadastro/pedidos';
	import { carregamento } from '$lib/carregamento.svelte';
	import { pedir, pedirParte, pedirSePuder } from '$lib/pedir';
	import { toasts } from '$lib/toasts.svelte';
	import { anosDeEntrada, rotuloEdicaoOutside, type EdicaoOutside } from '$shared/cadastro';
	import { iniciais } from '$shared/nome';
	import { haQuantosDias } from '$shared/tempo';

	type Pendente = {
		id: string;
		nome: string;
		idade: number | null;
		menor: boolean;
		regiao: string | null;
		criadoEm: string;
	};
	type Decidido = {
		id: string;
		nome: string;
		status: 'aprovado' | 'descartado';
		decididoEm: string;
		personId: string | null;
		decididoPor: string | null;
	};

	type Regiao = { bairro: string | null; cidade: string; uf: string; pessoas: number };

	let link = $state<{ token: string; criadoEm: string; expiraEm: string | null } | null>(null);
	let podeGerenciarLink = $state(false);
	let pedidos = $state<PedidoDeAcesso[]>([]);
	/** Havia pedidos ao abrir: a seção fica até sair da tela, mesmo depois de tirar o último. */
	let comPedidos = $state(false);
	let pendentes = $state<Pendente[]>([]);
	let decididos = $state<Decidido[]>([]);
	let regioes = $state<Regiao[]>([]);
	let edicoesOutside = $state<EdicaoOutside[]>([]);
	let podeGerenciarOutside = $state(false);
	let mostrarArquivadasOutside = $state(false);
	let novoAnoOutside = $state(String(new Date().getFullYear()));
	let novoNomeOutside = $state('');
	let salvandoOutside = $state(false);
	let erroOutside = $state<string | undefined>();
	let editandoOutsideId = $state<string | null>(null);
	let editAnoOutside = $state('');
	let editNomeOutside = $state('');
	const anosEntrada = anosDeEntrada();

	const edicoesAtivas = $derived(edicoesOutside.filter((e) => !e.arquivada));
	const edicoesArquivadas = $derived(edicoesOutside.filter((e) => e.arquivada));
	const previaNovaEdicao = $derived(
		novoNomeOutside.trim()
			? rotuloEdicaoOutside({ ano: Number(novoAnoOutside), nome: novoNomeOutside.trim() })
			: ''
	);
	let mensagem = $state<string | undefined>();
	let ocupado = $state(false);
	let copiado = $state(false);
	let confirmandoTroca = $state(false);
	let validade = $state<'sem' | '30'>('sem');

	const url = $derived(link ? `${page.url.origin}/cadastro/${link.token}` : '');
	const textoWhatsApp = $derived(
		`Oi! Preencha sua ficha dos Eagles por este link (leva uns 3 minutos): ${url}`
	);
	const maiorRegiao = $derived(Math.max(1, ...regioes.map((r) => r.pessoas)));

	type Outside = { edicoes?: EdicaoOutside[]; podeGerenciar?: boolean };
	function mostrarOutside(d: Outside | null) {
		edicoesOutside = d?.edicoes ?? [];
		podeGerenciarOutside = Boolean(d?.podeGerenciar);
	}

	const tela = carregamento({
		buscar: () =>
			Promise.all([
				pedir<{ link: typeof link; podeGerenciarLink: boolean }>(api.get('/api/cadastro/link')),
				pedirSePuder<{ pedidos: PedidoDeAcesso[] }>(api.get('/api/cadastro/pedidos')),
				pedirSePuder<{ pendentes: Pendente[]; decididos: Decidido[] }>(
					api.get('/api/cadastro/recebidos')
				),
				pedirSePuder<{ regioes: Regiao[] }>(api.get('/api/cadastro/regioes')),
				pedirSePuder<Outside>(api.get('/api/cadastro/outside'))
			]),
		mostrar: ([oLink, osPedidos, fila, asRegioes, outside]) => {
			link = oLink.link;
			podeGerenciarLink = oLink.podeGerenciarLink;
			pedidos = osPedidos?.pedidos ?? [];
			comPedidos ||= pedidos.length > 0;
			pendentes = fila?.pendentes ?? [];
			decididos = fila?.decididos ?? [];
			regioes = asRegioes?.regioes ?? [];
			mostrarOutside(outside);
		}
	});
	onMount(tela.carregar);

	async function criarLink() {
		ocupado = true;
		tela.erro = mensagem = undefined;
		try {
			const res = await api.post('/api/cadastro/link', {
				validadeDias: validade === '30' ? 30 : null
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				link = d.link;
				mensagem = confirmandoTroca
					? 'Link trocado. O anterior parou de funcionar.'
					: 'Link criado. Copie ou mande pelo WhatsApp.';
				confirmandoTroca = false;
			} else tela.erro = d.erro ?? 'Não foi possível criar o link.';
		} catch {
			tela.erro = 'Sem conexão. O link não foi criado.';
		} finally {
			ocupado = false;
		}
	}

	async function desativar() {
		ocupado = true;
		tela.erro = mensagem = undefined;
		try {
			await pedir(api.delete('/api/cadastro/link'), 'Não foi possível desativar o link.');
			link = null;
			mensagem = 'Link desativado. Ninguém mais consegue enviar ficha por ele.';
		} catch (e) {
			tela.erro = (e as Error).message;
		} finally {
			ocupado = false;
		}
	}

	async function copiar() {
		try {
			await navigator.clipboard.writeText(url);
			copiado = true;
			toasts.sucesso('Link copiado.');
			setTimeout(() => (copiado = false), 2000);
		} catch {
			tela.erro = 'Não deu para copiar. Toque e segure no link para copiar.';
		}
	}

	/** Já aparece: se a lista nova demorar ou não vier, o que foi gravado não parece perdido. */
	async function outsideMudou(edicoes: EdicaoOutside[]) {
		edicoesOutside = edicoes;
		const outside = await pedirParte<Outside>(api.get('/api/cadastro/outside'));
		if (outside) mostrarOutside(outside);
	}
	const comEdicao = (id: string, mudou: Partial<EdicaoOutside>) =>
		edicoesOutside.map((ed) => (ed.id === id ? { ...ed, ...mudou } : ed));

	async function adicionarOutside(e: SubmitEvent) {
		e.preventDefault();
		const nomeLimpo = novoNomeOutside.trim();
		const anoNum = Number(novoAnoOutside);
		if (!nomeLimpo) {
			erroOutside = 'Informe o nome ou tema da edição (ex.: Star Wars).';
			return;
		}
		salvandoOutside = true;
		erroOutside = undefined;
		try {
			const res = await api.post('/api/cadastro/outside', { ano: anoNum, nome: nomeLimpo });
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erroOutside = d.erro ?? 'Não foi possível adicionar a edição.';
				return;
			}
			novoNomeOutside = '';
			toasts.sucesso('Edição do Outside adicionada.');
			await outsideMudou([d.edicao, ...edicoesOutside]);
		} catch {
			erroOutside = 'Sem conexão. A edição não foi salva.';
		} finally {
			salvandoOutside = false;
		}
	}

	function abrirEdicaoOutside(ed: EdicaoOutside) {
		editandoOutsideId = ed.id;
		editAnoOutside = String(ed.ano);
		editNomeOutside = ed.nome;
		erroOutside = undefined;
	}

	async function salvarEdicaoOutside(id: string) {
		const nomeLimpo = editNomeOutside.trim();
		if (!nomeLimpo) {
			erroOutside = 'Informe o nome ou tema da edição.';
			return;
		}
		salvandoOutside = true;
		erroOutside = undefined;
		try {
			const res = await api.patch(`/api/cadastro/outside/${id}`, {
				ano: Number(editAnoOutside),
				nome: nomeLimpo
			});
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erroOutside = d.erro ?? 'Não foi possível atualizar a edição.';
				return;
			}
			editandoOutsideId = null;
			toasts.sucesso('Edição atualizada.');
			await outsideMudou(comEdicao(id, d.edicao));
		} catch {
			erroOutside = 'Sem conexão. Nada mudou.';
		} finally {
			salvandoOutside = false;
		}
	}

	async function removerOuArquivarOutside(ed: EdicaoOutside) {
		salvandoOutside = true;
		erroOutside = undefined;
		try {
			const res = await api.delete(`/api/cadastro/outside/${ed.id}`);
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erroOutside = d.erro ?? 'Não foi possível remover a edição.';
				return;
			}
			toasts.sucesso(d.mensagem ?? 'Edição atualizada.');
			await outsideMudou(
				d.arquivada
					? comEdicao(ed.id, { arquivada: true })
					: edicoesOutside.filter((x) => x.id !== ed.id)
			);
		} catch {
			erroOutside = 'Sem conexão. Nada mudou.';
		} finally {
			salvandoOutside = false;
		}
	}

	async function restaurarOutside(ed: EdicaoOutside) {
		salvandoOutside = true;
		erroOutside = undefined;
		try {
			const res = await api.patch(`/api/cadastro/outside/${ed.id}`, { arquivada: false });
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erroOutside = d.erro ?? 'Não foi possível restaurar a edição.';
				return;
			}
			toasts.sucesso('Edição restaurada.');
			await outsideMudou(comEdicao(ed.id, d.edicao));
		} catch {
			erroOutside = 'Sem conexão. Nada mudou.';
		} finally {
			salvandoOutside = false;
		}
	}
</script>

<svelte:head>
	<title>Cadastros pelo link · Eagles</title>
</svelte:head>

<main class="conteudo largo">
	<div class="pilha">
		<a href="/pessoas" class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>Pessoas</span>
		</a>
		<header>
			<h1>Cadastros pelo link</h1>
			<p class="sub">
				Mande o link no grupo do WhatsApp. Cada pessoa preenche a própria ficha, e ela só entra no
				cadastro depois que alguém da liderança conferir.
			</p>
		</header>

		{#if tela.erro && tela.carregou}<Aviso tom="erro">{tela.erro}</Aviso>{/if}
		{#if mensagem}<Aviso tom="sucesso">{mensagem}</Aviso>{/if}

		{#if tela.carregando}
			<Esqueleto variante="cartoes" linhas={2} rotulo="Carregando cadastros" />
		{:else if !tela.carregou}
			<FalhaAoCarregar
				icone="pessoas"
				oQue="os cadastros"
				motivo={tela.erro}
				aoTentar={tela.carregar}
			/>
		{:else}
			<div class="colunas">
				<!-- O que espera resposta vem primeiro: no celular, antes do link e das edições. -->
				<div class="coluna espera">
					{#if comPedidos}
						<PedidosDeAcesso bind:pedidos urlDaFicha={url} podeCriarLink={podeGerenciarLink} />
					{/if}

					<!-- Fila -->
					<section class="bloco" aria-labelledby="titulo-fila">
						<div class="cabecalho-bloco">
							<h2 id="titulo-fila">Fichas para revisar</h2>
							{#if pendentes.length > 0}<span class="contador">{pendentes.length}</span>{/if}
						</div>
						{#if pendentes.length === 0}
							<p class="detalhe">Nenhuma ficha esperando. As novas aparecem aqui.</p>
						{:else}
							<ul class="fila">
								{#each pendentes as p (p.id)}
									<li>
										<a href={`/pessoas/cadastros/${p.id}`} class="item">
											<span class="avatar" aria-hidden="true">{iniciais(p.nome)}</span>
											<span class="item-texto">
												<strong>{p.nome}</strong>
												<span class="detalhe">
													{[
														p.idade !== null ? `${p.idade} anos` : null,
														p.regiao,
														haQuantosDias(p.criadoEm)
													]
														.filter(Boolean)
														.join(' · ')}
												</span>
											</span>
											{#if p.menor}<span class="selo">Menor</span>{/if}
											<Icone nome="chevron_direita" tamanho={16} class="seta-icone" />
										</a>
									</li>
								{/each}
							</ul>
						{/if}
					</section>
				</div>

				<div class="coluna ferramentas">
					<!-- O link -->
					<section class="bloco cartao-link" aria-labelledby="titulo-link">
						<h2 id="titulo-link">Link da equipe</h2>
						{#if link}
							<p class="url" title={url}>{url}</p>
							<p class="detalhe">
								{link.expiraEm
									? `Vale até ${new Date(link.expiraEm).toLocaleDateString('pt-BR')}.`
									: 'Vale até alguém trocar ou desativar.'}
							</p>
							<div class="botoes">
								<Botao onclick={copiar}>{copiado ? 'Copiado ✓' : 'Copiar link'}</Botao>
								<Botao
									variante="secundario"
									href={`https://wa.me/?text=${encodeURIComponent(textoWhatsApp)}`}
									target="_blank"
									rel="noopener"
								>
									Mandar no WhatsApp
								</Botao>
							</div>
							{#if podeGerenciarLink}
								{#if confirmandoTroca}
									<div class="confirmar surgir">
										<p>
											O link atual para de funcionar na hora. Quem ainda não preencheu vai precisar
											do novo.
										</p>
										<div class="botoes">
											<Botao variante="destrutivo" carregando={ocupado} onclick={criarLink}>
												Trocar link
											</Botao>
											<Botao variante="texto" onclick={() => (confirmandoTroca = false)}>
												Manter
											</Botao>
										</div>
									</div>
								{:else}
									<div class="botoes">
										<Botao variante="texto" onclick={() => (confirmandoTroca = true)}>
											Trocar link
										</Botao>
										<Botao variante="texto" carregando={ocupado} onclick={desativar}>
											Desativar
										</Botao>
									</div>
								{/if}
							{/if}
						{:else if podeGerenciarLink}
							<p class="detalhe">Nenhum link ativo. Crie um para começar a receber fichas.</p>
							<fieldset class="validade">
								<legend>Validade</legend>
								<label><input type="radio" bind:group={validade} value="sem" /> Até eu trocar</label
								>
								<label><input type="radio" bind:group={validade} value="30" /> 30 dias</label>
							</fieldset>
							<Botao carregando={ocupado} onclick={criarLink}>Criar link de cadastro</Botao>
						{:else}
							<p class="detalhe">Nenhum link ativo. Peça a um líder para criar.</p>
						{/if}
					</section>

					<!-- Edições do Outside -->
					<section class="bloco cartao-outside" aria-labelledby="titulo-outside">
						<h2 id="titulo-outside">Edições do Outside</h2>
						<p class="detalhe">
							Lista oferecida na etapa “Como você chegou” do cadastro, no perfil e na ficha das
							pessoas para registrar quando cada membro entrou na equipe.
						</p>
						{#if erroOutside}<Aviso tom="erro">{erroOutside}</Aviso>{/if}

						{#if edicoesAtivas.length === 0}
							<p class="detalhe">
								Nenhuma edição cadastrada ainda. Sem edições, quem preenche ainda pode informar o
								ano ou marcar que ainda não foi a um Outside.
							</p>
						{:else}
							<ul class="lista-outside">
								{#each edicoesAtivas as ed (ed.id)}
									<li>
										{#if editandoOutsideId === ed.id}
											<form
												class="form-outside-inline"
												onsubmit={(e) => {
													e.preventDefault();
													salvarEdicaoOutside(ed.id);
												}}
											>
												<div class="campos-outside">
													<select aria-label="Ano da edição" bind:value={editAnoOutside}>
														{#each anosEntrada as a (a)}
															<option value={String(a)}>{a}</option>
														{/each}
													</select>
													<input
														aria-label="Nome ou tema da edição"
														bind:value={editNomeOutside}
														maxlength="80"
														placeholder="Ex.: Star Wars"
													/>
												</div>
												<div class="botoes">
													<Botao tipo="submit" tamanho="compacto" carregando={salvandoOutside}
														>Salvar</Botao
													>
													<Botao
														variante="texto"
														tamanho="compacto"
														desabilitado={salvandoOutside}
														onclick={() => (editandoOutsideId = null)}>Cancelar</Botao
													>
												</div>
											</form>
										{:else}
											<div class="linha-outside">
												<div class="outside-info">
													<strong>{rotuloEdicaoOutside(ed)}</strong>
													{#if ed.pessoas !== undefined}
														<span class="detalhe tabular">
															{ed.pessoas}
															{ed.pessoas === 1 ? 'pessoa' : 'pessoas'}
														</span>
													{/if}
												</div>
												{#if podeGerenciarOutside}
													<div class="outside-acoes">
														<Botao
															variante="texto"
															tamanho="compacto"
															desabilitado={salvandoOutside}
															onclick={() => abrirEdicaoOutside(ed)}>Editar</Botao
														>
														<Botao
															variante="texto"
															tamanho="compacto"
															desabilitado={salvandoOutside}
															onclick={() => removerOuArquivarOutside(ed)}
														>
															{(ed.pessoas ?? 0) > 0 ? 'Arquivar' : 'Remover'}
														</Botao>
													</div>
												{/if}
											</div>
										{/if}
									</li>
								{/each}
							</ul>
						{/if}

						{#if podeGerenciarOutside}
							<form class="form-outside" onsubmit={adicionarOutside}>
								<div class="campos-outside">
									<div class="campo-inline">
										<label for="outside-ano">Ano</label>
										<select id="outside-ano" bind:value={novoAnoOutside}>
											{#each anosEntrada as a (a)}
												<option value={String(a)}>{a}</option>
											{/each}
										</select>
									</div>
									<div class="campo-inline campo-cresce">
										<label for="outside-nome">Nome ou tema da edição</label>
										<input
											id="outside-nome"
											bind:value={novoNomeOutside}
											maxlength="80"
											placeholder="Ex.: Star Wars, Legado, Edição 10"
										/>
									</div>
								</div>
								{#if previaNovaEdicao}
									<p class="detalhe">Aparece como: <strong>{previaNovaEdicao}</strong></p>
								{/if}
								<div>
									<Botao tipo="submit" variante="secundario" carregando={salvandoOutside}>
										Adicionar edição
									</Botao>
								</div>
							</form>
						{/if}

						{#if podeGerenciarOutside && edicoesArquivadas.length > 0}
							<div class="arquivadas-outside">
								<Botao
									variante="texto"
									tamanho="compacto"
									onclick={() => (mostrarArquivadasOutside = !mostrarArquivadasOutside)}
								>
									{mostrarArquivadasOutside ? 'Ocultar' : 'Ver'} arquivadas ({edicoesArquivadas.length})
								</Botao>
								{#if mostrarArquivadasOutside}
									<ul class="lista-outside arquivadas">
										{#each edicoesArquivadas as ed (ed.id)}
											<li>
												<div class="linha-outside">
													<div class="outside-info">
														<span>{rotuloEdicaoOutside(ed)}</span>
														{#if ed.pessoas !== undefined}
															<span class="detalhe tabular">
																{ed.pessoas}
																{ed.pessoas === 1 ? 'pessoa' : 'pessoas'}
															</span>
														{/if}
													</div>
													<Botao
														variante="texto"
														tamanho="compacto"
														desabilitado={salvandoOutside}
														onclick={() => restaurarOutside(ed)}>Restaurar</Botao
													>
												</div>
											</li>
										{/each}
									</ul>
								{/if}
							</div>
						{/if}
					</section>

					<!-- Regiões -->
					{#if regioes.length > 0}
						<section class="bloco" aria-labelledby="titulo-regioes">
							<h2 id="titulo-regioes">Onde as pessoas moram</h2>
							<p class="detalhe">Pelo CEP. Ajuda a escolher locais perto de todo mundo.</p>
							<ul class="medidores">
								{#each regioes.slice(0, 8) as r (`${r.cidade}-${r.bairro}`)}
									<li>
										<div class="linha-nome">
											<span>{r.bairro ?? r.cidade}</span>
											<span class="numero">{r.pessoas}</span>
										</div>
										<div class="trilho" aria-hidden="true">
											<span style="transform: scaleX({r.pessoas / maiorRegiao})"></span>
										</div>
										{#if r.bairro}<span class="detalhe">{r.cidade}/{r.uf}</span>{/if}
									</li>
								{/each}
							</ul>
						</section>
					{/if}
				</div>

				{#if decididos.length > 0}
					<div class="coluna decisoes">
						<section class="bloco" aria-labelledby="titulo-decididos">
							<h2 id="titulo-decididos">Últimas decisões</h2>
							<ul class="decididos">
								{#each decididos as d (d.id)}
									<li>
										<span class="selo selo-{d.status}">
											{d.status === 'aprovado' ? 'Aprovada' : 'Descartada'}
										</span>
										{#if d.personId}
											<a href={`/pessoas/${d.personId}`}>{d.nome}</a>
										{:else}
											<span>{d.nome}</span>
										{/if}
										<span class="detalhe">{d.decididoPor ? `por ${d.decididoPor}` : ''}</span>
									</li>
								{/each}
							</ul>
						</section>
					</div>
				{/if}
			</div>
		{/if}
	</div>
</main>

<style>
	header {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.sub,
	.detalhe {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.colunas,
	.coluna {
		display: flex;
		flex-direction: column;
		gap: var(--esp-5);
	}

	@media (min-width: 1180px) {
		.colunas {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			grid-template-rows: auto 1fr;
			align-items: start;
			gap: var(--esp-5) var(--esp-6);
		}

		.ferramentas {
			grid-area: 1 / 1 / span 2;
		}

		.espera {
			grid-area: 1 / 2;
		}

		.decisoes {
			grid-area: 2 / 2;
		}
	}

	.bloco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.bloco h2 {
		font-size: var(--texto-lg);
	}

	.cartao-link,
	.cartao-outside {
		padding: var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
	}

	.lista-outside {
		list-style: none;
		padding: 0;
		margin: var(--esp-1) 0 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.lista-outside li {
		padding: var(--esp-2) var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie-2);
	}

	.lista-outside.arquivadas li {
		opacity: 0.78;
	}

	.linha-outside {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
		flex-wrap: wrap;
	}

	.outside-info {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.outside-acoes {
		display: flex;
		align-items: center;
		gap: var(--esp-1);
	}

	.form-outside,
	.form-outside-inline {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		margin-top: var(--esp-2);
	}

	.form-outside {
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	.campos-outside {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.campo-inline {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.campo-cresce {
		flex: 1 1 180px;
		min-width: 0;
	}

	.campo-inline label {
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.campos-outside select,
	.campos-outside input {
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		background-color: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		font-size: 16px;
		font-family: inherit;
	}

	/* Espaço da setinha. */
	.campos-outside select {
		padding-right: 2.5rem;
	}

	.arquivadas-outside {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding-top: var(--esp-2);
		border-top: 1px solid var(--cor-linha);
	}

	.url {
		padding: var(--esp-2) var(--esp-3);
		border-radius: var(--raio);
		background: var(--cor-superficie-2);
		font-family: var(--fonte-mono);
		font-size: var(--texto-sm);
		overflow-wrap: anywhere;
		user-select: all;
	}

	.botoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.confirmar {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding: var(--esp-3);
		border-radius: var(--raio);
		background: var(--cor-erro-suave);
		font-size: var(--texto-sm);
	}

	.validade {
		border: 0;
		padding: 0;
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-4);
		font-size: var(--texto-sm);
	}

	.validade legend {
		font-weight: 600;
		color: var(--cor-texto-2);
		margin-bottom: var(--esp-1);
	}

	.validade label {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
	}

	.cabecalho-bloco {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
	}

	.contador {
		min-width: 24px;
		height: 24px;
		padding: 0 8px;
		display: inline-grid;
		place-items: center;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
		font-size: var(--texto-xs);
		font-weight: 800;
	}

	.fila,
	.decididos,
	.medidores {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.item {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		text-decoration: none;
		transition:
			border-color var(--transicao),
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.item:active {
		transform: scale(0.985);
	}

	@media (hover: hover) and (pointer: fine) {
		.item:hover {
			border-color: var(--cor-marca-borda);
			background: var(--cor-superficie-2);
			opacity: 1;
		}
	}

	.avatar {
		flex: none;
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
		font-family: var(--fonte-titulo);
		font-weight: 800;
		font-size: var(--texto-sm);
	}

	.item-texto {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.item-texto strong {
		overflow-wrap: anywhere;
	}

	.selo {
		flex: none;
		padding: 2px 8px;
		border-radius: var(--raio-cheio);
		background: var(--cor-aviso-suave);
		color: var(--cor-aviso);
		font-size: var(--texto-xs);
		font-weight: 700;
	}

	.selo-aprovado {
		background: var(--cor-sucesso-suave);
		color: var(--cor-sucesso);
	}

	.selo-descartado {
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
	}

	.decididos li {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
	}

	.decididos a {
		font-weight: 600;
		color: var(--cor-texto);
	}

	.medidores {
		gap: var(--esp-3);
		margin-top: var(--esp-1);
	}

	.medidores li {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.linha-nome {
		display: flex;
		justify-content: space-between;
		font-weight: 600;
	}

	.numero {
		font-variant-numeric: tabular-nums;
		color: var(--cor-texto-2);
	}

	.trilho {
		height: 8px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca-suave);
		overflow: hidden;
	}

	.trilho span {
		display: block;
		height: 100%;
		background: var(--cor-marca);
		border-radius: var(--raio-cheio);
		transform-origin: left center;
	}

	@media (prefers-reduced-motion: reduce) {
		.item:active {
			transform: none;
		}
	}
</style>
