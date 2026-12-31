<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import AvatarFoto from '$ui/AvatarFoto.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import BadgeStatus, { type TomBadge } from '$ui/BadgeStatus.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { api, type CargoPessoa } from '$lib/api';
	import { resumoDeCadastros } from '$lib/cadastro/resumo';
	import { carregamento } from '$lib/carregamento.svelte';
	import { SEM_CONEXAO, pedir, pedirParte } from '$lib/pedir';
	import { sessao } from '$lib/sessao.svelte';
	import { toasts } from '$lib/toasts.svelte';
	import { formatarEntradaEquipe } from '$shared/cadastro';

	type Acesso = 'ativo' | 'convidado' | 'sem_acesso';
	type Pessoa = {
		id: string;
		nome: string;
		grupo: string | null;
		status: string;
		cargos?: CargoPessoa[];
		acesso: Acesso;
		temContato: boolean;
		podeConvidar: boolean;
		fotoUrl: string | null;
		entradaAno?: number | null;
		entradaOutsideId?: string | null;
		entradaOutsideNome?: string | null;
		aindaSemOutside?: boolean | null;
	};
	type ConvitePronto = {
		personId: string;
		nome: string;
		url: string;
		whatsapp: string;
		expiraEm: string;
		login: { tipo: 'telefone' | 'email'; valor: string };
		whatsappEnviado?: boolean;
		whatsappErro?: string | null;
	};

	const ROTULO_ACESSO: Record<Acesso, string> = {
		ativo: 'Com acesso',
		convidado: 'Convite enviado',
		sem_acesso: 'Sem acesso'
	};

	const TOM_ACESSO: Record<Acesso, TomBadge> = {
		ativo: 'sucesso',
		convidado: 'aviso',
		sem_acesso: 'neutro'
	};

	type Estagio = string;
	type EstagioInfo = {
		key: string;
		label: string;
		description: string | null;
		baseRole: 'visitante' | 'membro';
	};

	const ROTULO_ESTAGIO: Record<string, string> = {
		visitante: 'Visitante',
		recorrente: 'Recorrente',
		membro: 'Membro Eagles',
		conselheiro: 'Membro Eagles',
		lider: 'Membro Eagles'
	};

	const DESCRICAO_ESTAGIO: Record<string, string> = {
		visitante: 'Primeiro contato. Só vê os eventos.',
		recorrente: 'Já participa dos PGs. Por enquanto, o mesmo acesso de visitante.',
		membro: 'Entrada nos Eagles. Vê os subgrupos, as escalas e o próprio financeiro.'
	};

	let estagios = $state<EstagioInfo[]>([]);
	const rotuloEstagio = (key: string) =>
		estagios.find((e) => e.key === key)?.label ?? ROTULO_ESTAGIO[key] ?? key;

	function descricaoEstagio(key: string): string {
		if (key in DESCRICAO_ESTAGIO) return DESCRICAO_ESTAGIO[key]!;
		const info = estagios.find((e) => e.key === key);
		const acesso =
			info?.baseRole === 'membro'
				? 'Vê os subgrupos, as escalas e o próprio financeiro.'
				: 'O mesmo acesso de visitante.';
		return info?.description ? `${info.description} ${acesso}` : acesso;
	}

	let pessoas = $state<Pessoa[]>([]);
	let grupos = $state<Array<{ id: string; nome: string }>>([]);
	let podeCadastrar = $state(false);
	let busca = $state('');
	let ordenacao = $state<'nome' | 'antigos' | 'recentes'>('nome');

	// Convite
	let convidandoId = $state<string | null>(null);
	let pedindoContatoId = $state<string | null>(null);
	let telefoneConvite = $state('');
	let erroConvite = $state<string | undefined>();
	let convitePronto = $state<ConvitePronto | null>(null);
	let copiado = $state(false);
	let whatsappConvitesAtivo = $state(false);

	// Cadastro
	let abrirCadastro = $state(false);
	let nome = $state('');
	let apelido = $state('');
	let telefone = $state('');
	let email = $state('');
	let grupoId = $state('');
	let estagio = $state<Estagio>('visitante');
	let estagiosParaCadastro = $state<Estagio[]>(['visitante']);
	let convidarEmSeguida = $state(true);
	let cadastrando = $state(false);
	let errosCadastro = $state<Record<string, string>>({});
	let erroCadastro = $state<string | undefined>();
	let sucessoCadastro = $state<string | undefined>();
	type RemovidaEncontrada = {
		id: string;
		nome: string;
		motivo: 'telefone' | 'email' | 'nome';
		temConta: boolean;
		contatoBloqueado: boolean;
		podeRestaurar: boolean;
		erro: string;
	};
	let removidaEncontrada = $state<RemovidaEncontrada | null>(null);
	let restaurandoRemovida = $state(false);

	const temEntradaRegistrada = $derived(
		pessoas.some(
			(p) => p.entradaAno != null || p.entradaOutsideId != null || p.aindaSemOutside === true
		)
	);

	const filtradas = $derived.by(() => {
		const termo = busca
			.trim()
			.toLocaleLowerCase('pt-BR')
			.normalize('NFD')
			.replace(/\p{Diacritic}/gu, '');
		const base = termo
			? pessoas.filter((p) =>
					p.nome
						.toLocaleLowerCase('pt-BR')
						.normalize('NFD')
						.replace(/\p{Diacritic}/gu, '')
						.includes(termo)
				)
			: [...pessoas];
		if (ordenacao === 'antigos') {
			base.sort((a, b) => {
				const aa = a.entradaAno ?? Number.POSITIVE_INFINITY;
				const bb = b.entradaAno ?? Number.POSITIVE_INFINITY;
				return aa - bb || a.nome.localeCompare(b.nome, 'pt-BR');
			});
		} else if (ordenacao === 'recentes') {
			base.sort((a, b) => {
				const aa = a.entradaAno ?? Number.NEGATIVE_INFINITY;
				const bb = b.entradaAno ?? Number.NEGATIVE_INFINITY;
				return bb - aa || a.nome.localeCompare(b.nome, 'pt-BR');
			});
		}
		return base;
	});

	function textoEntradaLista(p: Pessoa): string | null {
		return formatarEntradaEquipe({
			ano: p.entradaAno ?? null,
			outsideId: p.entradaOutsideId ?? null,
			outsideNome: p.entradaOutsideNome ?? null,
			aindaSemOutside: p.aindaSemOutside ?? null
		});
	}

	const semAcesso = $derived(pessoas.filter((p) => p.acesso !== 'ativo').length);

	/** Quem veio de um pedido de acesso (Pessoas › Cadastros) para receber o convite. */
	const pessoaPedida = page.url.searchParams.get('pessoa');
	let pedidaForaDaLista = $state(false);

	let fichasPendentes = $state<number | null>(null);
	let pedidosPendentes = $state(0);
	let temLink = $state(false);

	type Lista = {
		pessoas?: Pessoa[];
		gruposParaCadastro?: typeof grupos;
		podeCadastrar?: boolean;
		estagiosParaCadastro?: Estagio[];
		estagios?: EstagioInfo[];
	};
	type LinkDeCadastro = { link: object | null; pendentes: number; pedidos?: number };
	const tela = carregamento({
		buscar: () =>
			Promise.all([
				pedir<Lista>(api.get('/api/pessoas')),
				// Junto com a lista, para o atalho não entrar depois e empurrar tudo para baixo.
				sessao.dados?.permissoes.includes('person.create') === false
					? null
					: pedirParte<LinkDeCadastro>(api.get('/api/cadastro/link'))
			]),
		mostrar: ([data, link]) => {
			if (link) {
				fichasPendentes = link.pendentes;
				pedidosPendentes = link.pedidos ?? 0;
				temLink = Boolean(link.link);
			}
			pessoas = data.pessoas ?? [];
			grupos = data.gruposParaCadastro ?? [];
			podeCadastrar = Boolean(data.podeCadastrar);
			estagiosParaCadastro = data.estagiosParaCadastro ?? ['visitante'];
			estagios = data.estagios ?? [];
			if (!estagiosParaCadastro.includes(estagio)) estagio = 'visitante';
			if (!grupoId && grupos.length === 1) grupoId = grupos[0]!.id;
			if (!tela.carregou && pessoaPedida) {
				const pedida = pessoas.find((p) => p.id === pessoaPedida);
				if (pedida) busca = pedida.nome;
				else pedidaForaDaLista = true;
			}
			void carregarWhatsapp();
		}
	});
	onMount(tela.carregar);

	async function carregarWhatsapp() {
		const res = await api.get('/api/comunicacao/whatsapp/status').catch(() => null);
		if (!res?.ok) return;
		const { whatsapp } = await res.json().catch(() => ({}));
		whatsappConvitesAtivo = Boolean(whatsapp?.enviarConvitesESenha);
	}

	async function convidar(pessoa: Pick<Pessoa, 'id' | 'nome'>, contato?: { telefone: string }) {
		convidandoId = pessoa.id;
		erroConvite = undefined;
		copiado = false;
		try {
			const payload = {
				...(contato ?? {}),
				...(whatsappConvitesAtivo ? { enviarWhatsappDireto: true } : {})
			};
			const res = await api.post(`/api/pessoas/${pessoa.id}/convite`, payload);
			const data = await res.json().catch(() => ({}));

			if (res.ok) {
				convitePronto = { personId: pessoa.id, nome: pessoa.nome, ...data };
				pedindoContatoId = null;
				telefoneConvite = '';
				pessoas = pessoas.map((p) =>
					p.id === pessoa.id ? { ...p, acesso: 'convidado', temContato: true } : p
				);
				toasts.sucesso(
					data.whatsappEnviado
						? `Convite enviado direto no WhatsApp para ${pessoa.nome.split(' ')[0]}.`
						: `Convite gerado para ${pessoa.nome.split(' ')[0]}.`
				);
				await tick();
				document.getElementById('convite-pronto')?.focus();
				return;
			}

			if (data.codigo === 'sem_contato') {
				pedindoContatoId = pessoa.id;
				await tick();
				document.getElementById(`telefone-${pessoa.id}`)?.focus();
				return;
			}
			erroConvite = data.erro ?? 'Não foi possível gerar o convite.';
			if (pedindoContatoId !== pessoa.id) pedindoContatoId = null;
		} catch {
			erroConvite = SEM_CONEXAO;
		} finally {
			convidandoId = null;
		}
	}

	async function copiarLink() {
		if (!convitePronto) return;
		try {
			await navigator.clipboard.writeText(convitePronto.url);
			copiado = true;
			toasts.sucesso('Link do convite copiado.');
		} catch {
			(document.getElementById('link-convite') as HTMLInputElement | null)?.select();
		}
	}

	async function mostrarCadastro() {
		sucessoCadastro = undefined;
		abrirCadastro = true;
		await tick();
		document.getElementById('nome')?.focus();
	}

	async function cadastrar(e: SubmitEvent) {
		e.preventDefault();
		await enviarCadastro(false);
	}

	async function enviarCadastro(ignorarRemovida: boolean) {
		cadastrando = true;
		errosCadastro = {};
		erroCadastro = undefined;
		sucessoCadastro = undefined;
		removidaEncontrada = null;

		try {
			const res = await api.post('/api/pessoas', {
				nome: nome.trim(),
				apelido: apelido.trim() || undefined,
				telefone: telefone.trim() || undefined,
				email: email.trim() || undefined,
				grupoId: grupoId || undefined,
				estagio,
				...(ignorarRemovida ? { ignorarRemovida: true } : {})
			});
			const data = await res.json().catch(() => ({}));

			if (!res.ok) {
				if (data.codigo === 'pessoa_removida_encontrada' && data.removida) {
					removidaEncontrada = {
						...data.removida,
						contatoBloqueado: Boolean(data.contatoBloqueado),
						podeRestaurar: Boolean(data.podeRestaurar),
						erro: data.erro
					};
					return;
				}
				if (data.campo) errosCadastro = { [data.campo]: data.erro };
				else erroCadastro = data.erro ?? 'Não foi possível cadastrar.';
				return;
			}

			const criada = { id: data.pessoa.id as string, nome: data.pessoa.nome as string };
			const tinhaContato = Boolean(telefone.trim() || email.trim());
			sucessoCadastro = `${criada.nome} foi cadastrado(a).`;
			toasts.sucesso(sucessoCadastro);
			abrirCadastro = false;
			nome = apelido = telefone = email = '';
			await tela.carregar();

			if (convidarEmSeguida && tinhaContato) await convidar(criada);
		} catch {
			erroCadastro = SEM_CONEXAO;
		} finally {
			cadastrando = false;
		}
	}

	async function restaurarEncontrada() {
		if (!removidaEncontrada) return;
		restaurandoRemovida = true;
		erroCadastro = undefined;
		try {
			const res = await api.post(`/api/pessoas/${removidaEncontrada.id}/restaurar`, {
				reativarAcesso: false
			});
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erroCadastro = d.erro ?? 'Não foi possível restaurar o cadastro.';
				return;
			}
			const msg: string = d.mensagem ?? `${removidaEncontrada.nome} voltou ao cadastro.`;
			sucessoCadastro = msg;
			toasts.sucesso(msg);
			removidaEncontrada = null;
			abrirCadastro = false;
			nome = apelido = telefone = email = '';
			await tela.carregar();
		} catch {
			erroCadastro = SEM_CONEXAO;
		} finally {
			restaurandoRemovida = false;
		}
	}

	function dataCurta(iso: string) {
		return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' });
	}
</script>

<svelte:head>
	<title>Pessoas · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<header class="cabecalho-tela">
			<h1>Pessoas</h1>
			<p class="sub">
				Cadastre quem chega e mande o convite pelo WhatsApp. A pessoa cria a própria senha pelo
				link.
			</p>
		</header>

		{#if fichasPendentes !== null}
			{@const esperando = pedidosPendentes + fichasPendentes}
			<a href="/pessoas/cadastros" class="atalho-link">
				<span class="atalho-texto">
					<strong>Cadastro pelo link</strong>
					<span>
						{esperando > 0
							? `Para revisar: ${resumoDeCadastros(pedidosPendentes, fichasPendentes)}`
							: temLink
								? 'Link ativo · nenhuma ficha esperando'
								: 'Crie um link para cada pessoa preencher a própria ficha'}
					</span>
				</span>
				{#if esperando > 0}<span class="contador tabular">{esperando}</span>{/if}
				<Icone nome="chevron_direita" tamanho={16} class="seta-icone" />
			</a>
		{/if}

		{#if tela.erro && tela.carregou}
			<Aviso tom="erro">{tela.erro}</Aviso>
		{/if}
		{#if pedidaForaDaLista}
			<Aviso tom="aviso">
				Esta pessoa não está na sua lista. Se ela for de outro subgrupo, peça a um líder para gerar
				o convite.
			</Aviso>
		{/if}

		{#if convitePronto}
			<section
				id="convite-pronto"
				class="convite-pronto surgir"
				tabindex="-1"
				aria-labelledby="titulo-convite"
			>
				<h2 id="titulo-convite">Convite pronto para {convitePronto.nome.split(' ')[0]}</h2>
				{#if convitePronto.whatsappEnviado}
					<Aviso tom="sucesso">Convite enviado diretamente pelo WhatsApp conectado.</Aviso>
				{:else if convitePronto.whatsappErro}
					<Aviso tom="aviso">
						Envio automático indisponível ({convitePronto.whatsappErro}). Use o botão abaixo para
						enviar pelo WhatsApp.
					</Aviso>
				{/if}
				<p>
					Vale até {dataCurta(convitePronto.expiraEm)} e funciona uma vez só. Depois de criar a senha,
					{convitePronto.nome.split(' ')[0]} entra com o
					{convitePronto.login.tipo === 'telefone' ? 'telefone' : 'e-mail'}
					<strong>{convitePronto.login.valor}</strong>.
				</p>
				<div class="acoes-convite">
					<Botao href={convitePronto.whatsapp} target="_blank" rel="noopener" largura="cheia">
						Enviar pelo WhatsApp<span class="visualmente-oculto"> (abre em nova aba)</span>
					</Botao>
					<Botao variante="secundario" largura="cheia" onclick={copiarLink}>
						{copiado ? 'Link copiado' : 'Copiar link'}
					</Botao>
				</div>
				<label class="link-rotulo" for="link-convite">Link do convite</label>
				<input
					id="link-convite"
					class="link-convite"
					readonly
					value={convitePronto.url}
					onfocus={(e) => e.currentTarget.select()}
				/>
				<Botao variante="texto" onclick={() => (convitePronto = null)}>Fechar</Botao>
			</section>
		{/if}

		{#if erroConvite}
			<Aviso tom="erro">{erroConvite}</Aviso>
		{/if}

		{#if tela.carregando}
			<Esqueleto variante="lista" linhas={5} rotulo="Carregando pessoas" />
		{:else if !tela.carregou}
			<FalhaAoCarregar
				icone="pessoas"
				oQue="as pessoas"
				motivo={tela.erro}
				aoTentar={tela.carregar}
			/>
		{:else}
			{#if podeCadastrar}
				{#if sucessoCadastro}
					<Aviso tom="sucesso">{sucessoCadastro}</Aviso>
				{/if}
				{#if !abrirCadastro}
					<div>
						<Botao onclick={mostrarCadastro}>Cadastrar pessoa</Botao>
					</div>
				{:else}
					<section class="cadastro surgir" aria-labelledby="titulo-cadastro">
						<h2 id="titulo-cadastro">Cadastrar pessoa</h2>
						<p class="sub">Só o nome é obrigatório. O resto pode ser completado depois.</p>

						{#if erroCadastro}
							<Aviso tom="erro">{erroCadastro}</Aviso>
						{/if}
						{#if removidaEncontrada}
							<div class="aviso-removida surgir">
								<Aviso tom="aviso" titulo="Cadastro removido encontrado">
									{removidaEncontrada.erro}
								</Aviso>
								<div class="acoes-linha">
									{#if removidaEncontrada.podeRestaurar}
										<Botao
											tamanho="compacto"
											carregando={restaurandoRemovida}
											desabilitado={cadastrando}
											onclick={restaurarEncontrada}
										>
											Restaurar {removidaEncontrada.nome.split(' ')[0]}
										</Botao>
									{/if}
									{#if !removidaEncontrada.contatoBloqueado}
										<Botao
											variante="secundario"
											tamanho="compacto"
											carregando={cadastrando}
											desabilitado={restaurandoRemovida}
											onclick={() => enviarCadastro(true)}
										>
											Criar outro cadastro mesmo assim
										</Botao>
									{/if}
									<Botao
										variante="texto"
										tamanho="compacto"
										desabilitado={restaurandoRemovida || cadastrando}
										onclick={() => (removidaEncontrada = null)}
									>
										Cancelar
									</Botao>
								</div>
							</div>
						{/if}

						<form onsubmit={cadastrar}>
							<Campo
								id="nome"
								rotulo="Nome completo"
								bind:valor={nome}
								erro={errosCadastro.nome}
								autocomplete="off"
								obrigatorio
							/>
							<Campo
								id="apelido"
								rotulo="Como gosta de ser chamado"
								bind:valor={apelido}
								ajuda="Apelido ou nome abreviado. Opcional — se deixar em branco, usa o primeiro nome."
								maxlength="80"
							/>
							<Campo
								id="telefone"
								rotulo="Telefone (WhatsApp)"
								tipo="tel"
								inputmode="tel"
								autocomplete="off"
								ajuda="Com DDD. Vira o login da pessoa e o destino do convite."
								bind:valor={telefone}
								erro={errosCadastro.telefone}
							/>
							<Campo
								id="email"
								rotulo="E-mail"
								tipo="email"
								inputmode="email"
								autocomplete="off"
								bind:valor={email}
								erro={errosCadastro.email}
							/>

							{#if grupos.length > 0}
								<div class="campo-select">
									<label for="grupo">Subgrupo</label>
									<select
										id="grupo"
										bind:value={grupoId}
										aria-invalid={errosCadastro.grupoId ? 'true' : undefined}
										aria-describedby={errosCadastro.grupoId ? 'grupo-erro' : undefined}
									>
										<option value="">Sem subgrupo por enquanto</option>
										{#each grupos as g (g.id)}
											<option value={g.id}>{g.nome}</option>
										{/each}
									</select>
									{#if errosCadastro.grupoId}
										<p id="grupo-erro" class="erro-campo" role="alert">{errosCadastro.grupoId}</p>
									{/if}
								</div>
							{/if}

							{#if estagiosParaCadastro.length > 1}
								<fieldset class="papel">
									<legend>Em que ponto da caminhada a pessoa está</legend>
									{#each estagiosParaCadastro as e (e)}
										<label>
											<input type="radio" name="estagio" value={e} bind:group={estagio} />
											<span>
												<strong>{rotuloEstagio(e)}</strong>
												<small>{descricaoEstagio(e)}</small>
											</span>
										</label>
									{/each}
								</fieldset>
							{/if}

							<label class="marcar">
								<input type="checkbox" bind:checked={convidarEmSeguida} />
								<span>Gerar o convite logo depois (precisa de telefone ou e-mail)</span>
							</label>

							<div class="acoes-linha">
								<Botao tipo="submit" carregando={cadastrando}>Cadastrar</Botao>
								<Botao
									variante="texto"
									desabilitado={cadastrando}
									onclick={() => (abrirCadastro = false)}
								>
									Cancelar
								</Botao>
							</div>
						</form>
					</section>
				{/if}
			{/if}

			{#if pessoas.length > 0}
				<div class="barra-lista">
					<Campo
						id="busca"
						tipo="search"
						rotulo="Buscar por nome"
						placeholder="Digite o nome…"
						limpavel
						bind:valor={busca}
						autocomplete="off"
					/>
					<div class="resumo-linha">
						<p class="resumo tabular" role="status" aria-live="polite">
							{#if busca.trim()}
								{filtradas.length} de {pessoas.length}
								{pessoas.length === 1 ? 'pessoa' : 'pessoas'}
							{:else}
								{pessoas.length}
								{pessoas.length === 1 ? 'pessoa' : 'pessoas'}{#if semAcesso > 0}, {semAcesso} ainda sem
									acesso{/if}
							{/if}
						</p>
						{#if temEntradaRegistrada}
							<label class="ordenar">
								<span>Ordenar</span>
								<select bind:value={ordenacao}>
									<option value="nome">Nome (A–Z)</option>
									<option value="antigos">Mais tempo na equipe</option>
									<option value="recentes">Entrada mais recente</option>
								</select>
							</label>
						{/if}
					</div>
				</div>

				{#if filtradas.length === 0}
					<Vazio
						icone="busca"
						titulo="Ninguém encontrado"
						texto={`Ninguém com “${busca.trim()}” no nome.`}
					>
						<Botao variante="secundario" onclick={() => (busca = '')}>Limpar busca</Botao>
					</Vazio>
				{:else}
					<ul class="lista">
						{#each filtradas as p (p.id)}
							{@const entrada = textoEntradaLista(p)}
							<li class="pessoa">
								<div class="linha">
									<div class="identidade-pessoa">
										<AvatarFoto src={p.fotoUrl} nome={p.nome} tamanho={40} />
										<div class="info">
											<div class="nome-linha">
												<a class="nome" href={`/pessoas/${p.id}`}>
													<span>{p.nome}</span>
													<Icone nome="chevron_direita" tamanho={15} class="seta-icone" />
												</a>
												{#each p.cargos ?? [] as cargo (cargo.chave)}
													<span class="tag-cargo tag-cargo-{cargo.chave}">{cargo.nome}</span>
												{/each}
											</div>
											<span class="detalhe">
												{rotuloEstagio(p.status)} · {p.grupo ?? 'Sem subgrupo'}{#if entrada}
													· {entrada}{/if}
											</span>
										</div>
									</div>

									<div class="lado-direito">
										<BadgeStatus texto={ROTULO_ACESSO[p.acesso]} tom={TOM_ACESSO[p.acesso]} ponto />
										{#if p.podeConvidar && pedindoContatoId !== p.id}
											<Botao
												variante="secundario"
												tamanho="compacto"
												carregando={convidandoId === p.id}
												onclick={() => convidar(p)}
												aria-label={`${p.acesso === 'convidado' ? 'Reenviar convite para' : 'Convidar'} ${p.nome}`}
											>
												{p.acesso === 'convidado' ? 'Reenviar' : 'Convidar'}
											</Botao>
										{/if}
									</div>
								</div>

								{#if pedindoContatoId === p.id}
									<form
										class="pedir-contato surgir"
										onsubmit={(e) => {
											e.preventDefault();
											convidar(p, { telefone: telefoneConvite });
										}}
									>
										<Campo
											id={`telefone-${p.id}`}
											rotulo={`Telefone de ${p.nome.split(' ')[0]}`}
											tipo="tel"
											inputmode="tel"
											autocomplete="off"
											ajuda="É com ele que a pessoa vai entrar no app."
											bind:valor={telefoneConvite}
											obrigatorio
										/>
										<div class="acoes-linha">
											<Botao tipo="submit" carregando={convidandoId === p.id}>Gerar convite</Botao>
											<Botao
												variante="texto"
												onclick={() => {
													pedindoContatoId = null;
													telefoneConvite = '';
												}}
											>
												Cancelar
											</Botao>
										</div>
									</form>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
			{:else}
				<Vazio
					aguia="mergulho"
					icone="pessoas"
					titulo="Ninguém cadastrado ainda"
					texto={podeCadastrar
						? 'Cadastre a primeira pessoa e mande o convite.'
						: 'Quando a liderança cadastrar pessoas no seu subgrupo, elas aparecem aqui.'}
				/>
			{/if}
		{/if}
	</div>
</main>

<style>
	.atalho-link {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-height: 56px;
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		text-decoration: none;
		transition:
			border-color var(--transicao),
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.atalho-link:active {
		transform: scale(0.985);
	}

	@media (hover: hover) and (pointer: fine) {
		.atalho-link:hover {
			border-color: var(--cor-marca-borda);
			background: var(--cor-superficie-2);
			opacity: 1;
		}
	}

	.atalho-texto {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.atalho-texto span {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.atalho-link .contador {
		min-width: 26px;
		height: 26px;
		padding: 0 8px;
		display: inline-grid;
		place-items: center;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
		font-size: var(--texto-xs);
		font-weight: 800;
	}

	h2 {
		font-size: var(--texto-lg);
	}

	/* --- Convite pronto ---------------------------------------------------- */

	.convite-pronto {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-4);
		background: var(--cor-sucesso-suave);
		border: 1px solid var(--cor-sucesso);
		border-radius: var(--raio-lg);
	}

	.convite-pronto:focus-visible {
		outline: 3px solid var(--cor-foco);
		outline-offset: 2px;
	}

	.convite-pronto p {
		font-size: var(--texto-sm);
		margin: 0;
		text-wrap: pretty;
	}

	.acoes-convite {
		display: grid;
		gap: var(--esp-2);
	}

	@media (min-width: 30rem) {
		.acoes-convite {
			grid-template-columns: 1fr 1fr;
		}
	}

	.link-rotulo {
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-texto-2);
		margin-bottom: calc(var(--esp-2) * -1);
	}

	.link-convite {
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		font-size: var(--texto-sm);
		font-family: inherit;
		color: var(--cor-texto);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		text-overflow: ellipsis;
	}

	/* --- Lista ------------------------------------------------------------- */

	.barra-lista {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.resumo-linha {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.ordenar {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.ordenar select {
		min-height: 36px;
		padding: 0 var(--esp-2);
		font-size: var(--texto-sm);
	}

	@media (hover: none), (max-width: 720px) {
		.ordenar select {
			min-height: var(--toque-min);
			font-size: 16px;
		}
	}

	.resumo {
		font-size: var(--texto-sm);
		color: var(--cor-texto-3);
		margin: 0;
	}

	.lista {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.pessoa {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		transition: border-color var(--transicao);
	}

	@media (hover: hover) and (pointer: fine) {
		.pessoa:hover {
			border-color: var(--cor-linha-forte);
		}
	}

	.linha {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--esp-2) var(--esp-3);
	}

	.identidade-pessoa {
		flex: 1 1 200px;
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-width: 0;
	}

	.info {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.nome-linha {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 4px 8px;
	}

	.tag-cargo {
		display: inline-flex;
		align-items: center;
		padding: 1px 8px;
		border-radius: var(--raio-cheio);
		font-size: 0.6875rem;
		font-weight: 700;
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
		border: 1px solid var(--cor-linha);
	}

	.tag-cargo-lider {
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
		border-color: var(--cor-marca);
	}

	.tag-cargo-conselheiro {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
		border-color: var(--cor-marca-borda, var(--cor-marca));
	}

	.info .nome {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		align-self: flex-start;
		font-weight: 700;
		color: var(--cor-texto);
		text-decoration: none;
		overflow-wrap: anywhere;
		padding-block: 4px;
		transition:
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.info .nome:active {
		transform: scale(0.985);
	}

	@media (hover: hover) and (pointer: fine) {
		.info .nome:hover {
			color: var(--cor-marca);
			opacity: 1;
		}
	}

	.detalhe {
		font-size: var(--texto-xs);
		color: var(--cor-texto-3);
		font-weight: 600;
	}

	.lado-direito {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.pedir-contato {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.acoes-linha {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.aviso-removida {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	/* --- Cadastro ---------------------------------------------------------- */

	.cadastro {
		padding: var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.cadastro .sub {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	form {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.campo-select {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.campo-select label,
	.papel legend {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	select[aria-invalid='true'] {
		border-color: var(--cor-erro);
	}

	.erro-campo {
		font-size: var(--texto-sm);
		color: var(--cor-erro);
		font-weight: 600;
	}

	.papel {
		border: 0;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.papel legend {
		margin-bottom: var(--esp-2);
	}

	.papel label,
	.marcar {
		display: flex;
		align-items: flex-start;
		gap: var(--esp-3);
		min-height: var(--toque-min);
		cursor: pointer;
	}

	.papel label {
		padding: var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		transition:
			border-color var(--transicao),
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.papel label:active {
		transform: scale(0.99);
	}

	@media (hover: hover) and (pointer: fine) {
		.papel label:hover {
			border-color: var(--cor-linha-forte);
		}
	}

	.papel label:has(input:checked) {
		border-color: var(--cor-marca);
		background: var(--cor-marca-suave);
	}

	.papel span {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.papel small {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.marcar span {
		font-size: var(--texto-sm);
	}

	input[type='radio'],
	input[type='checkbox'] {
		width: 20px;
		height: 20px;
		margin-top: 1px;
		flex: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.atalho-link:active,
		.info .nome:active,
		.papel label:active {
			transform: none;
		}
	}
</style>
