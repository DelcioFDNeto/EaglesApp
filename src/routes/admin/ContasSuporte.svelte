<script lang="ts">
	import { onMount, tick } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Icone, { type NomeIcone } from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { api } from '$lib/api';
	import { sessao } from '$lib/sessao.svelte';
	import { movimentoReduzido } from '$lib/transicoes';
	import { ROTULO_ESTADO_CONTA, type EstadoConta } from '$shared/contas';
	import { ultimoUso } from '$shared/tempo';
	import PainelConta from './PainelConta.svelte';
	import PessoasRemovidas from './PessoasRemovidas.svelte';

	/**
	 * Administração → Contas: suporte a quem usa o app.
	 *
	 * Uma lista de todo mundo da equipe com o estado do acesso (com acesso,
	 * convite enviado, bloqueada, desativada, sem acesso) e quem pediu senha
	 * nova, filtros que já dizem quantos são, busca por nome/telefone/e-mail e,
	 * ao tocar numa pessoa, o painel com o que dá para fazer por ela.
	 */
	type Conta = {
		personId: string;
		nome: string;
		grupo: string | null;
		papeis: string[];
		topo: boolean;
		eu: boolean;
		estado: EstadoConta;
		login: { email: string | null; telefone: string | null } | null;
		ultimoAcesso: string | null;
		trocaObrigatoria: boolean;
		/** Só vem para quem pode mandar o link. A API anterior não manda. */
		pediuSenhaEm?: string | null;
	};

	type Filtro = 'todas' | 'pediu_senha' | EstadoConta;

	type Resposta = {
		contas: Conta[];
		resumo: Record<EstadoConta, number>;
		total: number;
		podeRemoverPessoas: boolean;
		ehMaster: boolean;
	};

	let {
		pessoaInicial = null,
		filtroInicial = null
	}: { pessoaInicial?: string | null; filtroInicial?: string | null } = $props();

	let dados = $state<Resposta | null>(null);
	let carregando = $state(true);
	let erro = $state<string | undefined>(undefined);
	let filtro = $state<Filtro>('todas');
	let busca = $state('');
	let aberta = $state<string | null>(null);
	let versaoRemovidas = $state(0);
	let whatsappDiretoAtivo = $state(false);

	const ESTADOS: ReadonlyArray<{ chave: EstadoConta; icone: NomeIcone }> = [
		{ chave: 'ativo', icone: 'check' },
		{ chave: 'convidado', icone: 'enviar' },
		{ chave: 'bloqueado', icone: 'cadeado' },
		{ chave: 'desativado', icone: 'desligar' },
		{ chave: 'sem_acesso', icone: 'perfil' }
	];
	const ICONE_ESTADO = Object.fromEntries(ESTADOS.map((e) => [e.chave, e.icone])) as Record<
		EstadoConta,
		NomeIcone
	>;

	const normalizar = (t: string) =>
		t
			.toLocaleLowerCase('pt-BR')
			.normalize('NFD')
			.replace(/\p{Diacritic}/gu, '');

	const pediramSenha = $derived((dados?.contas ?? []).filter((c) => c.pediuSenhaEm));

	const passaNoFiltro = (c: Conta) =>
		filtro === 'todas' ||
		(filtro === 'pediu_senha' ? Boolean(c.pediuSenhaEm) : c.estado === filtro);

	const filtradas = $derived.by(() => {
		const lista = dados?.contas ?? [];
		const termo = normalizar(busca.trim());
		const digitos = busca.replace(/\D/g, '');
		return lista.filter((c) => {
			// A conta aberta fica: resolver o pedido a tira do filtro, e o link gerado sumiria junto.
			if (!passaNoFiltro(c) && c.personId !== aberta) return false;
			if (!termo) return true;
			return (
				normalizar(c.nome).includes(termo) ||
				normalizar(c.grupo ?? '').includes(termo) ||
				(c.login?.email ?? '').toLowerCase().includes(termo) ||
				(digitos.length >= 3 && (c.login?.telefone ?? '').replace(/\D/g, '').includes(digitos))
			);
		});
	});

	onMount(async () => {
		await carregar();
		let abrir = pessoaInicial;
		if (filtroInicial === 'pediu_senha' && pediramSenha.length > 0) {
			filtro = 'pediu_senha';
			if (pediramSenha.length === 1) abrir = pediramSenha[0]!.personId;
		}
		if (abrir && dados?.contas.some((c) => c.personId === abrir)) {
			aberta = abrir;
			await tick();
			document.getElementById(`conta-${abrir}`)?.scrollIntoView({
				block: 'start',
				behavior: movimentoReduzido() ? 'auto' : 'smooth'
			});
		}
	});

	async function carregar(mostrarCarregando = true) {
		if (mostrarCarregando) carregando = true;
		erro = undefined;
		try {
			const [res, resWpp] = await Promise.all([
				api.get('/api/admin/contas'),
				api.get('/api/comunicacao/whatsapp/status').catch(() => null)
			]);
			const d = await res.json().catch(() => ({}));
			if (res.ok) dados = d;
			else
				erro =
					res.status === 403
						? 'O suporte a contas é dos líderes.'
						: (d.erro ?? 'Não foi possível carregar as contas.');
			if (resWpp?.ok) {
				const dw = await resWpp.json().catch(() => ({}));
				whatsappDiretoAtivo = Boolean(dw.whatsapp?.enviarConvitesESenha);
			}
		} catch (e: any) {
			erro =
				e?.message === 'sem_conexao'
					? 'O suporte a contas precisa de internet.'
					: 'Não foi possível carregar as contas.';
		} finally {
			carregando = false;
		}
	}

	function iniciais(nome: string) {
		return nome
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((p) => p[0]!.toUpperCase())
			.join('');
	}

	function alternar(id: string) {
		aberta = aberta === id ? null : id;
	}

	function filtrar(novo: Filtro) {
		filtro = filtro === novo ? 'todas' : novo;
		aberta = null;
	}

	async function recarregar() {
		const antes = pediramSenha.length;
		await carregar(false);
		// O número ao lado de Administração acompanha.
		if (pediramSenha.length !== antes) void sessao.atualizar();
	}

	async function aposRemover() {
		aberta = null;
		versaoRemovidas++;
		await recarregar();
	}
</script>

<section class="contas" aria-label="Suporte a contas">
	<p class="nota">
		Ajude quem esqueceu a senha, ficou bloqueado ou trocou de celular. Tudo o que for feito aqui
		fica na auditoria.
	</p>

	{#if carregando && !dados}
		<Esqueleto variante="lista" linhas={6} rotulo="Carregando contas" />
	{:else if erro && !dados}
		<Aviso tom="erro">{erro}</Aviso>
		<Botao variante="texto" onclick={() => carregar()}>Tentar de novo</Botao>
	{:else if dados}
		<div class="filtros" role="group" aria-label="Filtrar por estado do acesso">
			<button
				type="button"
				class="filtro"
				aria-pressed={filtro === 'todas'}
				onclick={() => filtrar('todas')}
			>
				<span>Todas</span>
				<span class="numero">{dados.total}</span>
			</button>
			{#if pediramSenha.length > 0 || filtro === 'pediu_senha'}
				<button
					type="button"
					class="filtro"
					aria-pressed={filtro === 'pediu_senha'}
					onclick={() => filtrar('pediu_senha')}
				>
					<Icone nome="chave" tamanho={14} />
					<span>Pediram senha</span>
					<span class="numero">{pediramSenha.length}</span>
				</button>
			{/if}
			{#each ESTADOS as e (e.chave)}
				{#if dados.resumo[e.chave] > 0 || filtro === e.chave}
					<button
						type="button"
						class="filtro estado-{e.chave}"
						aria-pressed={filtro === e.chave}
						onclick={() => filtrar(e.chave)}
					>
						<Icone nome={e.icone} tamanho={14} />
						<span>{ROTULO_ESTADO_CONTA[e.chave]}</span>
						<span class="numero">{dados.resumo[e.chave]}</span>
					</button>
				{/if}
			{/each}
		</div>

		<Campo
			id="busca-contas"
			rotulo="Buscar"
			tipo="search"
			bind:valor={busca}
			placeholder="Nome, subgrupo, telefone ou e-mail"
			autocomplete="off"
		/>

		<p class="visualmente-oculto" aria-live="polite">
			{filtradas.length}
			{filtradas.length === 1 ? 'conta encontrada' : 'contas encontradas'}
		</p>

		{#if filtradas.length === 0}
			<Vazio
				icone="busca"
				titulo="Ninguém por aqui"
				texto={busca
					? `Nenhuma conta com “${busca.trim()}”${filtro !== 'todas' ? ' neste filtro' : ''}.`
					: 'Nenhuma conta neste filtro.'}
			/>
		{:else}
			<ul class="lista">
				{#each filtradas as c (c.personId)}
					{@const estaAberta = aberta === c.personId}
					<li class="conta" class:aberta={estaAberta} id="conta-{c.personId}">
						<button
							type="button"
							class="linha"
							aria-expanded={estaAberta}
							aria-controls="painel-{c.personId}"
							onclick={() => alternar(c.personId)}
						>
							<span class="avatar estado-{c.estado}" aria-hidden="true">{iniciais(c.nome)}</span>
							<span class="info">
								<strong>
									{c.nome}
									{#if c.eu}<span class="marcador">você</span>{/if}
									{#if c.topo}<span class="marcador marcador-lider">liderança</span>{/if}
									{#if !c.topo && c.papeis.includes('Conselheiro')}
										<span class="marcador marcador-conselheiro">conselheiro</span>
									{/if}
									{#if c.pediuSenhaEm}<span class="marcador marcador-pedido">pediu senha</span>{/if}
								</strong>
								<span class="meta">
									{c.login?.telefone ?? c.login?.email ?? 'Sem login'}{c.grupo
										? ` · ${c.grupo}`
										: ''}
								</span>
							</span>
							<span class="lado">
								<span class="selo-estado estado-{c.estado}">
									<Icone nome={ICONE_ESTADO[c.estado]} tamanho={13} />
									{ROTULO_ESTADO_CONTA[c.estado]}
								</span>
								<span class="quando">
									{c.ultimoAcesso ? `Usou o app ${ultimoUso(c.ultimoAcesso)}` : 'Nunca entrou'}
								</span>
							</span>
							<Icone nome="chevron_direita" tamanho={16} class="seta-conta" />
						</button>
						{#if estaAberta}
							<PainelConta
								conta={c}
								ehMaster={dados.ehMaster}
								podeRemoverPessoas={dados.podeRemoverPessoas}
								{whatsappDiretoAtivo}
								aoMudar={recarregar}
								aoRemover={aposRemover}
							/>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}

		{#if dados.podeRemoverPessoas}
			<PessoasRemovidas versao={versaoRemovidas} aoRestaurar={() => carregar(false)} />
		{/if}
	{/if}
</section>

<style>
	.contas {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.nota {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	/* --- Filtros com contagem -------------------------------------------- */

	.filtros {
		display: flex;
		gap: var(--esp-2);
		overflow-x: auto;
		scrollbar-width: none;
		padding-bottom: 2px;
	}

	.filtros::-webkit-scrollbar {
		display: none;
	}

	.filtro {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-cheio);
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

	.filtro:active {
		transform: scale(0.97);
	}

	.filtro[aria-pressed='true'] {
		border-color: var(--cor-texto);
		background: var(--cor-texto);
		color: var(--cor-fundo);
	}

	.numero {
		min-width: 20px;
		padding: 0 6px;
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-2);
		color: var(--cor-texto);
		font-size: var(--texto-xs);
		font-weight: 800;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}

	.filtro[aria-pressed='true'] .numero {
		background: color-mix(in srgb, var(--cor-fundo) 22%, transparent);
		color: inherit;
	}

	@media (hover: hover) and (pointer: fine) {
		.filtro:hover:not([aria-pressed='true']) {
			border-color: var(--cor-linha-forte);
			color: var(--cor-texto);
		}
	}

	/* --- Lista ----------------------------------------------------------- */

	.lista {
		list-style: none;
		padding: 0;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		overflow: hidden;
	}

	.conta + .conta {
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.linha {
		width: 100%;
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-height: 64px;
		padding: var(--esp-2) var(--esp-3) var(--esp-2) var(--esp-4);
		border: 0;
		background: transparent;
		color: var(--cor-texto);
		text-align: left;
		cursor: pointer;
		transition: background-color var(--transicao);
	}

	.conta.aberta .linha {
		background: var(--cor-superficie-2);
	}

	@media (hover: hover) and (pointer: fine) {
		.linha:hover {
			background: var(--cor-superficie-2);
		}
	}

	.linha :global(.seta-conta) {
		flex: none;
		color: var(--cor-texto-3);
		transition: transform var(--dur-entrada) var(--ease-saida);
	}

	.conta.aberta .linha :global(.seta-conta) {
		transform: rotate(90deg);
	}

	.avatar {
		display: inline-grid;
		place-items: center;
		flex: none;
		width: 40px;
		height: 40px;
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
		font-family: var(--fonte-titulo);
		font-size: var(--texto-xs);
		font-weight: 800;
	}

	.avatar.estado-ativo {
		background: var(--cor-sucesso-suave);
		color: var(--cor-sucesso);
	}
	.avatar.estado-convidado {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
	}
	.avatar.estado-bloqueado {
		background: var(--cor-aviso-suave);
		color: var(--cor-aviso);
	}
	.avatar.estado-desativado {
		background: var(--cor-erro-suave);
		color: var(--cor-erro);
	}

	.info {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 1px;
	}

	.info strong {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 4px 6px;
		font-size: var(--texto-sm);
	}

	.marcador {
		padding: 0 6px;
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-3);
		color: var(--cor-texto-2);
		font-size: 0.6875rem;
		font-weight: 700;
	}

	.marcador-lider {
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
	}

	.marcador-conselheiro {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
	}

	.marcador-pedido {
		background: var(--cor-aviso-suave);
		color: var(--cor-aviso);
	}

	.meta,
	.quando {
		font-size: var(--texto-xs);
		color: var(--cor-texto-3);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.lado {
		flex: none;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 3px;
		max-width: 46%;
	}

	.selo-estado {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 2px 8px;
		border-radius: var(--raio-cheio);
		font-size: var(--texto-xs);
		font-weight: 700;
		white-space: nowrap;
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
	}

	.selo-estado.estado-ativo {
		background: var(--cor-sucesso-suave);
		color: var(--cor-sucesso);
	}
	.selo-estado.estado-convidado {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
	}
	.selo-estado.estado-bloqueado {
		background: var(--cor-aviso-suave);
		color: var(--cor-aviso);
	}
	.selo-estado.estado-desativado {
		background: var(--cor-erro-suave);
		color: var(--cor-erro);
	}

	@media (max-width: 520px) {
		.quando {
			display: none;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.filtro:active {
			transform: none;
		}
		.linha :global(.seta-conta) {
			transition: none;
		}
	}
</style>
