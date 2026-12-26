<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import Abas from '$ui/Abas.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Interruptor from '$ui/Interruptor.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { api } from '$lib/api';
	import { soOUltimo } from '$lib/ordem-dos-pedidos';
	import { pedirSePuder } from '$lib/pedir';
	import { sessao } from '$lib/sessao.svelte';
	import { toasts } from '$lib/toasts.svelte';
	import { rotuloAuditoria } from '$shared/auditoria';
	import EstagiosJornada from './EstagiosJornada.svelte';
	import CadastroConfig from './CadastroConfig.svelte';
	import ContasSuporte from './ContasSuporte.svelte';
	import IntegracoesMaster from './IntegracoesMaster.svelte';

	type Aba = 'contas' | 'flags' | 'jornada' | 'cadastro' | 'rbac' | 'integracoes' | 'auditoria';
	const ABAS: readonly Aba[] = [
		'contas',
		'flags',
		'jornada',
		'cadastro',
		'rbac',
		'integracoes',
		'auditoria'
	];

	// Suporte a contas é a tarefa mais comum da administração: abre nela.
	// `?aba=contas&pessoa=<id>` (atalho da ficha da pessoa e avisos) já abre o painel dela, e
	// `&filtro=pediu_senha` (pendência do Início) mostra só quem pediu senha nova.
	const podeContas = $derived((sessao.dados?.permissoes ?? []).includes('account.manage'));
	const abaPedida = page.url.searchParams.get('aba') as Aba | null;
	let aba = $state<Aba>(
		abaPedida && ABAS.includes(abaPedida)
			? abaPedida
			: (sessao.dados?.permissoes ?? []).includes('account.manage')
				? 'contas'
				: 'flags'
	);
	// Abriu direto em /admin antes da sessão carregar: escolhe a aba uma vez,
	// quando as permissões chegam (nunca depois de a pessoa trocar de aba).
	let abaDecidida = abaPedida !== null || sessao.dados !== null;
	$effect(() => {
		if (!sessao.dados) return;
		if (!podeContas && aba === 'contas') {
			aba = 'flags';
			abaDecidida = true;
			return;
		}
		if (abaDecidida) return;
		abaDecidida = true;
		if (podeContas && aba === 'flags') aba = 'contas';
	});
	// Aviso tocado com a Administração já aberta: só o endereço muda.
	afterNavigate(({ from, to }) => {
		const pedida = to?.url.searchParams.get('aba') as Aba | null;
		if (from?.route.id === to?.route.id && pedida && ABAS.includes(pedida)) aba = pedida;
	});
	let carregou = $state(false);
	let erro = $state<string | undefined>(undefined);
	const carregando = $derived(!carregou && !erro);
	const falhou = $derived(!carregou && !carregando);
	let mensagem = $state<string | undefined>(undefined);

	// Flags
	let flags = $state<any[]>([]);
	let salvandoFlagKey = $state<string | null>(null);

	// RBAC
	let ehMaster = $state(false);
	let catalogoPermissoes = $state<Array<{ key: string; descricao: string; reservada?: boolean }>>(
		[]
	);
	let papeis = $state<any[]>([]);
	// Líder (e Master) não saem da atribuição comum: têm mandato e limite de 2.
	const papeisAtribuiveis = $derived(papeis.filter((r) => !r.reservado));
	let atribuicoes = $state<any[]>([]);
	let pessoas = $state<any[]>([]);
	let grupos = $state<any[]>([]);

	let editandoPapelId = $state<string | null>(null);
	let permsEditando = $state<string[]>([]);
	let salvandoPapel = $state(false);

	let novoPapelKey = $state('');
	let novoPapelNome = $state('');
	let novoPapelDesc = $state('');
	let criandoPapel = $state(false);

	let atribPersonId = $state('');
	let atribRoleId = $state('');
	let atribScopeType = $state<'global' | 'group' | 'self'>('global');
	let atribScopeId = $state('');
	let salvandoAtrib = $state(false);
	const papelAtribSelecionado = $derived(
		papeisAtribuiveis.find((r) => r.id === atribRoleId) ?? null
	);

	function ajustarEscopoPadraoParaPapel(roleId: string) {
		const papel = papeisAtribuiveis.find((r) => r.id === roleId);
		if (!papel) return;
		if (papel.key === 'membro' || papel.key === 'visitante') {
			atribScopeType = 'self';
		} else if (papel.key === 'conselheiro' && atribScopeType === 'self') {
			atribScopeType = 'global';
		}
	}

	// Auditoria
	/** `undefined`: os registros do filtro escolhido ainda não vieram. */
	let registrosAuditoria = $state<any[] | undefined>(undefined);
	let erroAuditoria = $state<string | undefined>(undefined);
	let filtroEntidade = $state('');

	const ESCOPO_LABEL: Record<string, string> = {
		global: 'Global',
		group: 'Subgrupo',
		self: 'Próprio'
	};

	// Confirmação antes de excluir papel, revogar atribuição ou retirar liderança.
	type PedidoAdmin =
		| { tipo: 'papel'; id: string; nome: string }
		| { tipo: 'atribuicao'; id: string; nome: string; papel: string }
		| { tipo: 'retirar_lideranca'; personId: string; nome: string };
	let pedido = $state<PedidoAdmin | null>(null);
	let confirmacaoAberta = $state(false);
	let confirmando = $state(false);
	let erroConfirmacao = $state<string | undefined>(undefined);

	function primeiroNome(nome: string) {
		return nome.trim().split(/\s+/)[0] ?? nome;
	}

	function pedirConfirmacao(p: PedidoAdmin) {
		pedido = p;
		erroConfirmacao = undefined;
		confirmacaoAberta = true;
	}

	async function confirmarPedido() {
		if (!pedido) return;
		confirmando = true;
		erroConfirmacao = undefined;
		try {
			if (pedido.tipo === 'papel') {
				await excluirPapel(pedido.id);
				confirmacaoAberta = false;
			} else if (pedido.tipo === 'atribuicao') {
				await revogarAtribuicao(pedido.id);
				confirmacaoAberta = false;
			} else {
				const ok = await retirarLideranca(pedido.personId);
				if (ok) confirmacaoAberta = false;
			}
		} finally {
			confirmando = false;
		}
	}

	const itensAba = $derived([
		...(podeContas ? [{ valor: 'contas' as const, rotulo: 'Contas' }] : []),
		{
			valor: 'flags' as const,
			rotulo: 'Funcionalidades',
			contagem: falhou ? undefined : flags.length
		},
		{ valor: 'jornada' as const, rotulo: 'Jornada' },
		{ valor: 'cadastro' as const, rotulo: 'Cadastro' },
		{
			valor: 'rbac' as const,
			rotulo: 'Papéis e permissões',
			contagem: falhou ? undefined : papeis.length
		},
		...(ehMaster ? [{ valor: 'integracoes' as const, rotulo: 'Integrações' }] : []),
		{ valor: 'auditoria' as const, rotulo: 'Auditoria', contagem: registrosAuditoria?.length }
	]);

	onMount(() => {
		carregarTudo();
	});

	const pedirAuditoria = soOUltimo();

	async function carregarAuditoria() {
		const vale = pedirAuditoria();
		const qs = filtroEntidade ? `?entidade=${encodeURIComponent(filtroEntidade)}` : '';
		try {
			const d = await pedirSePuder<any>(api.get(`/api/admin/auditoria${qs}`));
			if (!vale()) return;
			registrosAuditoria = d?.registros ?? [];
			erroAuditoria = undefined;
		} catch (e) {
			if (vale()) erroAuditoria = (e as Error).message;
		}
	}

	function filtrarAuditoria() {
		registrosAuditoria = undefined;
		erroAuditoria = undefined;
		void carregarAuditoria();
	}

	/** O que está na tela só troca quando o novo chega. */
	async function carregarTudo() {
		try {
			const [dasFlags, d, dasPessoas, dosGrupos] = await Promise.all([
				pedirSePuder<any>(api.get('/api/admin/flags')),
				pedirSePuder<any>(api.get('/api/admin/papeis')),
				pedirSePuder<any>(api.get('/api/pessoas')),
				pedirSePuder<any>(api.get('/api/grupos'))
			]);

			if (!dasFlags && !d) {
				erro = 'Apenas administradores com permissão podem acessar esta área.';
				return;
			}

			flags = dasFlags?.flags ?? [];
			if (d) {
				ehMaster = Boolean(d.ehMaster);
				if (!ehMaster && aba === 'integracoes') {
					aba = podeContas ? 'contas' : 'flags';
				}
				catalogoPermissoes = d.catalogoPermissoes ?? [];
				papeis = d.papeis ?? [];
				atribuicoes = d.atribuicoes ?? [];
				const primeiro = papeis.find((r) => !r.reservado);
				if (!atribRoleId && primeiro) {
					atribRoleId = primeiro.id;
					if (primeiro.key === 'membro' || primeiro.key === 'visitante') {
						atribScopeType = 'self';
					} else {
						atribScopeType = 'global';
					}
				}
			}
			pessoas = dasPessoas?.pessoas ?? [];
			atribPersonId ||= pessoas[0]?.id ?? '';
			grupos = dosGrupos?.grupos ?? [];
			atribScopeId ||= grupos[0]?.id ?? '';

			await carregarAuditoria();
			carregou = true;
			erro = undefined;
		} catch (e) {
			erro = (e as Error).message;
		}
	}

	async function alternarFlag(flag: any) {
		salvandoFlagKey = flag.key;
		erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.put('/api/admin/flags', {
				key: flag.key,
				enabled: !flag.enabled
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				const okMsg = d.mensagem ?? 'Configuração atualizada.';
				mensagem = okMsg;
				toasts.sucesso(okMsg);
				await carregarTudo();
			} else {
				erro = d.erro ?? 'Não foi possível alterar esta funcionalidade.';
			}
		} catch {
			erro = 'Erro ao atualizar configuração.';
		} finally {
			salvandoFlagKey = null;
		}
	}

	function abrirEdicaoPapel(papel: any) {
		if (editandoPapelId === papel.id) {
			editandoPapelId = null;
			return;
		}
		editandoPapelId = papel.id;
		permsEditando = [...(papel.permissions ?? [])];
	}

	function togglePermissao(chave: string) {
		if (permsEditando.includes(chave)) {
			permsEditando = permsEditando.filter((p) => p !== chave);
		} else {
			permsEditando = [...permsEditando, chave];
		}
	}

	async function salvarPermissoesPapel(id: string) {
		salvandoPapel = true;
		erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.put(`/api/admin/papeis/${id}`, {
				permissions: permsEditando
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = 'Permissões do papel atualizadas.';
				toasts.sucesso('Permissões atualizadas.');
				editandoPapelId = null;
				await carregarTudo();
			} else {
				erro = d.erro ?? 'Não foi possível salvar as permissões.';
			}
		} catch {
			erro = 'Erro ao salvar permissões.';
		} finally {
			salvandoPapel = false;
		}
	}

	async function criarPapelPersonalizado() {
		if (!novoPapelKey.trim() || !novoPapelNome.trim()) return;
		criandoPapel = true;
		erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post('/api/admin/papeis', {
				key: novoPapelKey.trim().toLowerCase(),
				name: novoPapelNome.trim(),
				description: novoPapelDesc.trim() || undefined,
				permissions: ['event.view', 'person.view']
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = 'Papel personalizado criado.';
				toasts.sucesso('Papel criado.');
				novoPapelKey = '';
				novoPapelNome = '';
				novoPapelDesc = '';
				await carregarTudo();
			} else {
				erro = d.erro ?? 'Não foi possível criar o papel.';
			}
		} catch {
			erro = 'Erro ao criar papel.';
		} finally {
			criandoPapel = false;
		}
	}

	async function excluirPapel(id: string) {
		erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.delete(`/api/admin/papeis/${id}`);
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = 'Papel removido.';
				toasts.sucesso('Papel removido.');
				await carregarTudo();
			} else {
				erro = d.erro ?? 'Não foi possível excluir este papel.';
			}
		} catch {
			erro = 'Erro ao excluir papel.';
		}
	}

	async function concederAtribuicao() {
		if (!atribPersonId || !atribRoleId) return;
		salvandoAtrib = true;
		erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post('/api/admin/atribuicoes', {
				personId: atribPersonId,
				roleId: atribRoleId,
				scopeType: atribScopeType,
				scopeId: atribScopeType === 'group' ? atribScopeId || null : null
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = 'Papel atribuído.';
				toasts.sucesso('Papel atribuído.');
				await carregarTudo();
			} else {
				erro = d.erro ?? 'Não foi possível atribuir o papel.';
			}
		} catch {
			erro = 'Erro ao atribuir papel.';
		} finally {
			salvandoAtrib = false;
		}
	}

	async function revogarAtribuicao(id: string) {
		erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.delete(`/api/admin/atribuicoes/${id}`);
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = 'Atribuição revogada.';
				toasts.sucesso('Atribuição revogada.');
				await carregarTudo();
			} else {
				erro = d.erro ?? 'Não foi possível revogar.';
			}
		} catch {
			erro = 'Erro ao revogar atribuição.';
		}
	}

	async function retirarLideranca(personId: string): Promise<boolean> {
		erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post('/api/lideranca/retirar', { personId });
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				const okMsg = d.mensagem ?? 'Liderança retirada.';
				mensagem = okMsg;
				toasts.sucesso(okMsg);
				await carregarTudo();
				return true;
			}
			erroConfirmacao = d.erro ?? 'Não foi possível retirar a liderança.';
			return false;
		} catch {
			erroConfirmacao = 'Sem conexão. Tente de novo quando a internet voltar.';
			return false;
		}
	}

	function formatarDataHora(iso: string | null) {
		if (!iso) return '—';
		return new Date(iso).toLocaleDateString('pt-BR', {
			day: '2-digit',
			month: '2-digit',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		});
	}
</script>

<svelte:head>
	<title>Administração · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<header>
			<h1>Administração</h1>
			<p class="sub">
				Suporte às contas, funcionalidades, jornada, cadastro, papéis com escopo e trilha de
				auditoria imutável.
			</p>
		</header>

		<Abas itens={itensAba} bind:ativa={aba} rotuloLista="Seções de administração" />

		{#if erro && carregou}
			<Aviso tom="erro">{erro}</Aviso>
		{/if}
		{#if mensagem}
			<Aviso tom="sucesso">{mensagem}</Aviso>
		{/if}

		{#if aba === 'contas'}
			{#key page.url.search}
				<ContasSuporte
					pessoaInicial={page.url.searchParams.get('pessoa')}
					filtroInicial={page.url.searchParams.get('filtro')}
				/>
			{/key}
		{:else if carregando}
			<Esqueleto variante="lista" linhas={5} rotulo="Carregando administração" />
		{:else if falhou}
			<FalhaAoCarregar icone="admin" oQue="a administração" motivo={erro} aoTentar={carregarTudo} />
		{:else if aba === 'flags'}
			<section class="painel" aria-label="Chaves de funcionalidade">
				<p class="nota">
					Toda funcionalidade de controle nasce desligada. Ligar qualquer item abaixo é registrado
					na auditoria.
				</p>

				<ul class="lista">
					{#each flags as flag (flag.key)}
						<li class="item">
							<div class="item-topo">
								<div class="item-info">
									<span class="chip chip-neutro">{flag.modulo}</span>
									<strong>{flag.nome}</strong>
									<p class="desc">{flag.descricao}</p>
									{#if flag.updatedAt}
										<span class="meta">
											Atualizado em {formatarDataHora(flag.updatedAt)}
											{#if flag.updatedByName}
												por {flag.updatedByName}{/if}
										</span>
									{/if}
								</div>
								<Interruptor
									ligado={Boolean(flag.enabled)}
									ocupado={salvandoFlagKey === flag.key}
									rotuloAria={`Alternar ${flag.nome}`}
									onclick={() => alternarFlag(flag)}
								/>
							</div>
						</li>
					{/each}
				</ul>
			</section>
		{:else if aba === 'jornada'}
			<EstagiosJornada />
		{:else if aba === 'cadastro'}
			<CadastroConfig aoIrParaFlags={() => (aba = 'flags')} />
		{:else if aba === 'integracoes' && ehMaster}
			<IntegracoesMaster />
		{:else if aba === 'rbac'}
			<section class="painel" aria-label="Papéis e permissões">
				<h2>Papéis da equipe</h2>
				<ul class="lista">
					{#each papeis as papel (papel.id)}
						<li class="item">
							<div class="item-topo">
								<div class="item-info">
									<div class="badges">
										<strong>{papel.name}</strong>
										<span class="chip {papel.isSystem ? 'chip-sistema' : 'chip-neutro'}">
											{papel.reservado ? 'Liderança' : papel.isSystem ? 'Sistema' : 'Personalizado'}
										</span>
									</div>
									{#if papel.description}
										<p class="desc">{papel.description}</p>
									{/if}
									<span class="meta">
										{papel.permissions.length}
										{papel.permissions.length === 1 ? 'permissão' : 'permissões'}
									</span>
								</div>
								<div class="acoes-linha">
									{#if papel.podeEditarPermissoes}
										<Botao variante="texto" onclick={() => abrirEdicaoPapel(papel)}>
											{editandoPapelId === papel.id ? 'Fechar' : 'Permissões'}
										</Botao>
									{/if}
									{#if papel.key === 'lider'}
										<!-- Líder tem regra própria de mandato (2 anos, máximo 2). -->
										<Botao variante="texto" href="/lideranca">Ver liderança</Botao>
									{:else if papel.key === 'master'}
										<span class="meta">Acesso total do catálogo</span>
									{/if}
									{#if !papel.isSystem}
										<Botao
											variante="destrutivo"
											onclick={() =>
												pedirConfirmacao({ tipo: 'papel', id: papel.id, nome: papel.name })}
										>
											Excluir
										</Botao>
									{/if}
								</div>
							</div>

							{#if editandoPapelId === papel.id}
								<div class="editor-perms surgir">
									{#if papel.key === 'lider'}
										<Aviso tom="info">
											Você está editando as permissões do papel Líder. As alterações valem
											imediatamente para os líderes com mandato ativo.
										</Aviso>
									{/if}
									<div class="grade-perms">
										{#each catalogoPermissoes as perm (perm.key)}
											{@const bloqueada = Boolean(perm.reservada && papel.key !== 'lider')}
											<label class="perm-check" class:perm-bloqueada={bloqueada}>
												<input
													type="checkbox"
													checked={permsEditando.includes(perm.key)}
													onchange={() => togglePermissao(perm.key)}
													disabled={bloqueada}
													title={bloqueada ? 'Exclusivo dos líderes' : undefined}
												/>
												<span>
													<strong>{perm.key}</strong>
													<small>{perm.descricao}</small>
												</span>
											</label>
										{/each}
									</div>
									<Botao carregando={salvandoPapel} onclick={() => salvarPermissoesPapel(papel.id)}>
										Salvar permissões
									</Botao>
								</div>
							{/if}
						</li>
					{/each}
				</ul>

				<section class="subsecao">
					<h2>Atribuições ativas</h2>
					{#if atribuicoes.length === 0}
						<p class="desc">Nenhuma atribuição registrada.</p>
					{:else}
						<ul class="lista">
							{#each atribuicoes as a (a.id)}
								<li class="item">
									<div class="item-topo">
										<div class="item-info">
											<strong>{a.personName}</strong>
											<span class="meta">
												{a.roleName} · Escopo: {ESCOPO_LABEL[a.scopeType] ?? a.scopeType}
												{#if a.groupName}
													({a.groupName}){/if}
											</span>
										</div>
										{#if a.roleKey === 'lider'}
											<div class="acoes-linha">
												<Botao variante="texto" href="/lideranca">Mandato</Botao>
												{#if ehMaster}
													<Botao
														variante="destrutivo"
														onclick={() =>
															pedirConfirmacao({
																tipo: 'retirar_lideranca',
																personId: a.personId,
																nome: a.personName
															})}
													>
														Retirar liderança
													</Botao>
												{/if}
											</div>
										{:else}
											<Botao
												variante="destrutivo"
												onclick={() =>
													pedirConfirmacao({
														tipo: 'atribuicao',
														id: a.id,
														nome: a.personName,
														papel: a.roleName
													})}
											>
												Revogar
											</Botao>
										{/if}
									</div>
								</li>
							{/each}
						</ul>
					{/if}

					{#if pessoas.length > 0 && papeisAtribuiveis.length > 0}
						<form
							class="form-bloco"
							onsubmit={(e) => {
								e.preventDefault();
								concederAtribuicao();
							}}
						>
							<h3>Atribuir papel a uma pessoa</h3>
							<div class="grade-2">
								<div class="campo-select">
									<label for="atrib-pessoa">Pessoa</label>
									<select id="atrib-pessoa" bind:value={atribPersonId}>
										{#each pessoas as p (p.id)}
											<option value={p.id}>{p.nome}</option>
										{/each}
									</select>
								</div>
								<div class="campo-select">
									<label for="atrib-papel">Papel</label>
									<select
										id="atrib-papel"
										bind:value={atribRoleId}
										onchange={() => ajustarEscopoPadraoParaPapel(atribRoleId)}
									>
										{#each papeisAtribuiveis as r (r.id)}
											<option value={r.id}>{r.name}</option>
										{/each}
									</select>
								</div>
							</div>
							<div class="grade-2">
								<div class="campo-select">
									<label for="atrib-escopo">Escopo</label>
									<select id="atrib-escopo" bind:value={atribScopeType}>
										<option value="global">Global (toda a equipe)</option>
										{#if grupos.length > 0}
											<option value="group">Subgrupo específico</option>
										{/if}
										<option value="self">Próprio (self)</option>
									</select>
								</div>
								{#if atribScopeType === 'group' && grupos.length > 0}
									<div class="campo-select">
										<label for="atrib-grupo">Subgrupo</label>
										<select id="atrib-grupo" bind:value={atribScopeId}>
											{#each grupos as g (g.id)}
												<option value={g.id}>{g.name}</option>
											{/each}
										</select>
									</div>
								{/if}
							</div>
							{#if papelAtribSelecionado?.key === 'conselheiro' && atribScopeType === 'self'}
								<Aviso tom="aviso">
									O escopo <strong>Próprio (self)</strong> limita o conselheiro apenas ao próprio
									cadastro. Para acompanhar a equipe ou um PG, escolha <strong>Global</strong> ou
									<strong>Subgrupo específico</strong>.
								</Aviso>
							{/if}
							<Botao tipo="submit" largura="cheia" carregando={salvandoAtrib}>Atribuir papel</Botao>
						</form>
					{/if}
				</section>

				<section class="subsecao">
					<h2>Novo papel personalizado</h2>
					<form
						class="form-bloco"
						onsubmit={(e) => {
							e.preventDefault();
							criarPapelPersonalizado();
						}}
					>
						<div class="grade-2">
							<Campo id="papel-nome" rotulo="Nome" bind:valor={novoPapelNome} obrigatorio />
							<Campo
								id="papel-key"
								rotulo="Chave (ex.: tesoureiro)"
								bind:valor={novoPapelKey}
								obrigatorio
							/>
						</div>
						<Campo id="papel-desc" rotulo="Descrição (opcional)" bind:valor={novoPapelDesc} />
						<Botao tipo="submit" largura="cheia" carregando={criandoPapel}>Criar papel</Botao>
					</form>
				</section>
			</section>
		{:else}
			<section class="painel" aria-label="Auditoria imutável">
				<div class="campo-select">
					<label for="filtro-entidade">Filtrar por entidade</label>
					<select id="filtro-entidade" bind:value={filtroEntidade} onchange={filtrarAuditoria}>
						<option value="">Todas as entidades</option>
						<option value="user_account">Contas de acesso</option>
						<option value="person">Pessoas</option>
						<option value="mandato_lider">Liderança (mandatos)</option>
						<option value="role">Papéis</option>
						<option value="person_role">Atribuições de papel</option>
						<option value="group">Subgrupos</option>
						<option value="event">Eventos</option>
						<option value="tarefa">Tarefas</option>
						<option value="feature_flag">Funcionalidades</option>
						<option value="journey_stage">Estágios da jornada</option>
						<option value="custom_field_def">Campos do cadastro</option>
						<option value="consent">Consentimentos (LGPD)</option>
						<option value="finance_transaction">Financeiro — Movimentações</option>
						<option value="finance_account">Financeiro — Contas</option>
						<option value="finance_category">Financeiro — Categorias</option>
						<option value="finance_contributor">Financeiro — Contribuintes</option>
						<option value="contribution_rule">Financeiro — Regras de contribuição</option>
						<option value="trophy">Hall da Fama — Troféus</option>
						<option value="award_edition">Hall da Fama — Premiações</option>
						<option value="file_asset">Arquivos</option>
						<option value="announcement">Avisos</option>
						<option value="escala">Escalas</option>
						<option value="ai_suggestion">Assistente de IA</option>
						<option value="setting">Configurações</option>
					</select>
				</div>

				{#if erroAuditoria}
					<FalhaAoCarregar
						icone="admin"
						oQue="a auditoria"
						motivo={erroAuditoria}
						aoTentar={carregarAuditoria}
					/>
				{:else if !registrosAuditoria}
					<Esqueleto variante="lista" linhas={5} rotulo="Carregando a auditoria" />
				{:else if registrosAuditoria.length === 0}
					<Vazio
						icone="admin"
						titulo="Nenhum registro encontrado"
						texto="Alterações em finanças, papéis, permissões e chaves aparecem aqui em ordem cronológica."
					/>
				{:else}
					<ul class="lista">
						{#each registrosAuditoria as r (r.id)}
							<li class="item">
								<div class="badges">
									<span class="chip chip-sistema" title={r.action}
										>{rotuloAuditoria(r.action).rotulo}</span
									>
									<span class="chip chip-neutro">{r.entity}</span>
								</div>
								<span class="meta">
									{formatarDataHora(r.at)} · {r.actorName ?? 'Sistema'}
								</span>
								{#if r.after}
									<pre class="detalhe-json">{JSON.stringify(r.after)}</pre>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		{/if}
	</div>
</main>

{#if pedido}
	<Confirmacao
		bind:aberta={confirmacaoAberta}
		titulo={pedido.tipo === 'papel'
			? `Excluir o papel ${pedido.nome}?`
			: pedido.tipo === 'retirar_lideranca'
				? `Retirar a liderança de ${pedido.nome}?`
				: `Revogar ${pedido.papel} de ${pedido.nome}?`}
		rotuloConfirmar={pedido.tipo === 'papel'
			? 'Excluir papel'
			: pedido.tipo === 'retirar_lideranca'
				? 'Retirar liderança'
				: 'Revogar'}
		tom="perigo"
		exigirTexto={pedido.tipo === 'retirar_lideranca' ? primeiroNome(pedido.nome) : undefined}
		carregando={confirmando}
		erro={erroConfirmacao}
		aoConfirmar={confirmarPedido}
	>
		<p>
			{pedido.tipo === 'papel'
				? 'Quem tem este papel perde as permissões dele na hora. Fica registrado na auditoria.'
				: pedido.tipo === 'retirar_lideranca'
					? `${pedido.nome} deixa de ser líder agora (sem sucessor) e volta a ter acesso de membro. A vaga fica aberta em Liderança.`
					: `${pedido.nome} perde as permissões deste papel na hora. Dá para atribuir de novo depois.`}
		</p>
	</Confirmacao>
{/if}

<style>
	header {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.sub,
	.nota,
	.desc {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.painel,
	.form-bloco,
	.editor-perms {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.painel h2,
	.subsecao h2 {
		font-size: var(--texto-lg);
	}

	.subsecao h3 {
		font-size: var(--texto-base);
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
		flex-wrap: wrap;
	}

	.item-info {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 180px;
	}

	.badges {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.chip {
		align-self: flex-start;
		font-size: var(--texto-xs);
		font-weight: 700;
		padding: 2px 8px;
		border-radius: var(--raio-cheio);
	}

	.chip-sistema {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
	}

	.chip-neutro {
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
	}

	.meta {
		font-size: var(--texto-xs);
		color: var(--cor-texto-3);
	}

	.editor-perms {
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	.grade-perms {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
		gap: var(--esp-2);
	}

	.perm-check {
		display: flex;
		align-items: flex-start;
		gap: var(--esp-2);
		padding: var(--esp-2);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-sm);
		cursor: pointer;
	}

	.perm-bloqueada {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.perm-check span {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.perm-check strong {
		font-family: var(--fonte-mono);
		font-size: var(--texto-xs);
	}

	.perm-check small {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.subsecao {
		padding-top: var(--esp-4);
		border-top: 1px solid var(--cor-linha);
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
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

	.grade-2 {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
		gap: var(--esp-3);
	}

	.acoes-linha {
		display: flex;
		gap: var(--esp-2);
		flex-wrap: wrap;
	}

	.detalhe-json {
		font-family: var(--fonte-mono);
		font-size: var(--texto-xs);
		background: var(--cor-superficie-2);
		padding: var(--esp-2) var(--esp-3);
		border-radius: var(--raio-sm);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
</style>
