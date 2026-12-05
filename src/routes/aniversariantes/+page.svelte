<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import AvatarFoto from '$ui/AvatarFoto.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { api } from '$lib/api';
	import { sessao } from '$lib/sessao.svelte';
	import { toasts } from '$lib/toasts.svelte';

	type Aniversariante = {
		id: string;
		nome: string;
		apelido: string | null;
		idade: number | null;
		dataNascimento: string | null;
		dia: number;
		mes: number;
		fotoUrl: string | null;
		status: string | null;
		grupo: string | null;
		grupoId: string | null;
		podeAbrirPerfil?: boolean;
		contato: { email: string | null; phone: string | null } | null;
		desativado: boolean;
	};

	const agora = new Date();
	const hojeDia = agora.getDate();
	const hojeMes = agora.getMonth() + 1;
	const hojeAno = agora.getFullYear();

	let aniversariantes: Aniversariante[] = $state([]);
	let carregando = $state(true);
	let notificando = $state(false);
	let erro = $state<string | undefined>(undefined);
	let aviso = $state<string | undefined>(undefined);
	let mes = $state(hojeMes);
	let ano = $state(hojeAno);

	const podeNotificar = $derived(
		(sessao.dados?.permissoes ?? []).some((p) => p === 'announcement.send' || p === 'event.manage')
	);

	const ehMesAtual = $derived(mes === hojeMes && ano === hojeAno);

	const MESES = [
		'Janeiro',
		'Fevereiro',
		'Março',
		'Abril',
		'Maio',
		'Junho',
		'Julho',
		'Agosto',
		'Setembro',
		'Outubro',
		'Novembro',
		'Dezembro'
	];

	const aniversariantesHoje = $derived(
		aniversariantes.filter((a) => a.dia === hojeDia && a.mes === hojeMes && ano === hojeAno)
	);

	const porGrupo = $derived.by(() => {
		const mapa = new Map<string, Aniversariante[]>();
		for (const a of aniversariantes) {
			const chave = a.grupo ?? 'Sem subgrupo';
			const lista = mapa.get(chave) ?? [];
			lista.push(a);
			mapa.set(chave, lista);
		}
		return mapa;
	});

	function mesAnterior() {
		if (mes === 1) {
			mes = 12;
			ano -= 1;
		} else {
			mes -= 1;
		}
		void carregar();
	}

	function mesSeguinte() {
		if (mes === 12) {
			mes = 1;
			ano += 1;
		} else {
			mes += 1;
		}
		void carregar();
	}

	function irParaMesAtual() {
		mes = hojeMes;
		ano = hojeAno;
		void carregar();
	}

	function rotuloIdade(idade: number): string {
		return idade === 1 ? '1 ano' : `${idade} anos`;
	}

	async function carregar() {
		carregando = true;
		erro = undefined;
		try {
			const res = await api.get(`/api/calendario/aniversariantes?mes=${mes}&ano=${ano}`);
			if (res.ok) {
				const d = await res.json();
				aniversariantes = d.aniversariantes ?? [];
			} else {
				const d = await res.json().catch(() => ({}));
				erro = d.erro ?? 'Não foi possível carregar os aniversariantes.';
			}
		} catch (e: any) {
			erro =
				e.message === 'sem_conexao'
					? 'Você está offline. Tente novamente quando a conexão voltar.'
					: 'Não foi possível carregar os aniversariantes.';
		} finally {
			carregando = false;
		}
	}

	async function notificar() {
		if (!podeNotificar || notificando) return;
		notificando = true;
		erro = undefined;
		aviso = undefined;
		try {
			const res = await api.post('/api/calendario/aniversariantes/notificar', {});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				const texto = d.mensagem ?? 'Verificação de aniversariantes concluída.';
				aviso = texto;
				if ((d.total ?? 0) > 0) {
					toasts.sucesso(texto);
				} else {
					toasts.info(texto);
				}
			} else {
				erro = d.erro ?? 'Não foi possível enviar os avisos de aniversário.';
			}
		} catch (e: any) {
			erro =
				e.message === 'sem_conexao'
					? 'Você está offline. Tente novamente quando a conexão voltar.'
					: 'Erro ao enviar avisos.';
		} finally {
			notificando = false;
		}
	}

	onMount(() => {
		const params = new URLSearchParams(page.url.searchParams);
		const m = Number(params.get('mes'));
		const a = Number(params.get('ano'));
		if (Number.isInteger(m) && m >= 1 && m <= 12) mes = m;
		if (Number.isInteger(a) && a >= 1900 && a <= 2100) ano = a;
		void carregar();
	});
</script>

{#snippet identidadeAniversariante(a: Aniversariante)}
	{#if a.podeAbrirPerfil}
		<a href={`/pessoas/${a.id}`} class="nome">
			<AvatarFoto src={a.fotoUrl} nome={a.nome} tamanho={34} />
			<span class="texto-aniversariante">
				{#if a.apelido}
					<span class="apelido">{a.apelido}</span>
				{/if}
				<span class="nome-completo">{a.nome}</span>
				{#if a.idade != null && a.idade > 0}
					<span class="idade">({rotuloIdade(a.idade)})</span>
				{/if}
			</span>
		</a>
	{:else}
		<span class="nome">
			<AvatarFoto src={a.fotoUrl} nome={a.nome} tamanho={34} />
			<span class="texto-aniversariante">
				{#if a.apelido}
					<span class="apelido">{a.apelido}</span>
				{/if}
				<span class="nome-completo">{a.nome}</span>
				{#if a.idade != null && a.idade > 0}
					<span class="idade">({rotuloIdade(a.idade)})</span>
				{/if}
			</span>
		</span>
	{/if}
{/snippet}

<svelte:head>
	<title>Aniversariantes · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<header class="cabecalho-tela">
			<div class="cabecalho-topo">
				<div>
					<h1>Aniversariantes</h1>
					<p class="sub">
						Quem faz aniversário neste mês. Destaque para quem está de parabéns hoje.
					</p>
				</div>
				<div class="acoes-cabecalho">
					<a href="/eventos" class="link-secundario">
						<Icone nome="calendario" tamanho={16} /> Calendário de eventos
					</a>
					{#if podeNotificar}
						<Botao variante="texto" onclick={notificar} desabilitado={carregando || notificando}>
							{notificando ? 'Enviando…' : 'Avisar equipe hoje'}
						</Botao>
					{/if}
				</div>
			</div>
		</header>

		{#if erro}
			<Aviso tom="erro">{erro}</Aviso>
		{/if}
		{#if aviso}
			<Aviso tom="sucesso">{aviso}</Aviso>
		{/if}

		{#if carregando && aniversariantes.length === 0}
			<Esqueleto variante="lista" linhas={4} rotulo="Carregando aniversariantes" />
		{:else}
			<section class="navegacao-mes">
				<button type="button" class="nav-botao" aria-label="Mês anterior" onclick={mesAnterior}>
					<Icone nome="chevron_esquerda" tamanho={18} />
				</button>
				<div class="centro-mes">
					<h2 class="mes-ano">
						{MESES[mes - 1]} <span class="ano">{ano}</span>
					</h2>
					{#if !ehMesAtual}
						<button type="button" class="botao-hoje" onclick={irParaMesAtual}>Mês atual</button>
					{/if}
				</div>
				<button type="button" class="nav-botao" aria-label="Próximo mês" onclick={mesSeguinte}>
					<Icone nome="chevron_direita" tamanho={18} />
				</button>
			</section>

			{#if aniversariantes.length === 0}
				<Vazio
					aguia="asas"
					icone="bolo"
					titulo="Nenhum aniversariante neste mês"
					texto="Navegue para outro mês para conferir quem faz aniversário."
				/>
			{:else}
				{#if aniversariantesHoje.length > 0}
					<section class="destaque-hoje">
						<h3>🎂 Aniversariantes de hoje</h3>
						<ul class="lista-aniversariantes">
							{#each aniversariantesHoje as a (a.id)}
								<li class="item-aniversariante">
									{@render identidadeAniversariante(a)}
								</li>
							{/each}
						</ul>
					</section>
				{/if}

				<section class="por-grupo">
					{#each [...porGrupo.entries()] as [grupo, lista] (grupo)}
						<div class="bloco-grupo">
							<h4 class="titulo-grupo">{grupo}</h4>
							<ul class="lista-aniversariantes">
								{#each lista as a (a.id)}
									<li class="item-aniversariante">
										<span
											class="dia tabular"
											class:hoje={a.dia === hojeDia && a.mes === hojeMes && ano === hojeAno}
										>
											{a.dia}
										</span>
										{@render identidadeAniversariante(a)}
									</li>
								{/each}
							</ul>
						</div>
					{/each}
				</section>
			{/if}
		{/if}
	</div>
</main>

<style>
	.cabecalho-topo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	@media (min-width: 720px) {
		.cabecalho-topo {
			flex-direction: row;
			align-items: flex-start;
			justify-content: space-between;
			gap: var(--esp-4);
		}
	}

	.acoes-cabecalho {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--esp-3);
		flex: none;
	}

	.link-secundario {
		font-size: var(--texto-sm);
		font-weight: 600;
		min-height: var(--toque-min);
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
		text-decoration: none;
		transition:
			transform var(--dur-toque) var(--ease-saida),
			color var(--transicao);
	}

	.link-secundario:active:not(:disabled) {
		transform: scale(0.97);
	}

	.link-secundario :global(svg) {
		color: var(--cor-texto-2);
	}

	.navegacao-mes {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--esp-2);
		padding: var(--esp-4) var(--esp-4) 0;
	}

	.centro-mes {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--esp-1);
	}

	.botao-hoje {
		border: 0;
		background: transparent;
		color: var(--mod-calendario);
		font: inherit;
		font-size: var(--texto-xs);
		font-weight: 600;
		cursor: pointer;
		padding: 2px var(--esp-2);
	}

	.nav-botao {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: var(--toque-min);
		min-height: var(--toque-min);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto-2);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			border-color var(--transicao),
			color var(--transicao);
	}

	.nav-botao:active {
		transform: scale(0.95);
	}

	.mes-ano {
		margin: 0;
		font-size: var(--texto-lg);
		font-weight: 700;
		color: var(--cor-texto);
		white-space: nowrap;
	}

	.ano {
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.destaque-hoje {
		margin: var(--esp-4);
		padding: var(--esp-4);
		background: color-mix(in srgb, var(--mod-calendario) 10%, transparent);
		border: 1px solid color-mix(in srgb, var(--mod-calendario) 40%, transparent);
		border-radius: var(--raio-lg);
	}

	.destaque-hoje h3 {
		margin: 0 0 var(--esp-2) 0;
		font-size: var(--texto-base);
		color: var(--mod-calendario);
		display: flex;
		align-items: center;
		gap: var(--esp-1);
	}

	.por-grupo {
		padding: 0 var(--esp-4) var(--esp-6);
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.bloco-grupo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.titulo-grupo {
		margin: 0;
		font-size: var(--texto-sm);
		font-weight: 700;
		color: var(--cor-texto-2);
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.lista-aniversariantes {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.item-aniversariante {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
		padding: var(--esp-2) var(--esp-3);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		font-size: var(--texto-sm);
		transition:
			border-color var(--transicao),
			background-color var(--transicao);
	}

	.dia {
		flex: none;
		width: 32px;
		height: 32px;
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-2);
		border: 1px solid var(--cor-linha);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		font-size: var(--texto-sm);
		font-weight: 700;
		color: var(--cor-texto-2);
	}

	.dia.hoje {
		color: var(--mod-calendario);
		border-color: color-mix(in srgb, var(--mod-calendario) 55%, transparent);
		background: color-mix(in srgb, var(--mod-calendario) 10%, transparent);
		font-weight: 800;
	}

	.nome {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		text-decoration: none;
		color: inherit;
	}

	.texto-aniversariante {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	@media (hover: hover) and (pointer: fine) {
		a.nome:hover .nome-completo {
			color: var(--mod-calendario);
		}
	}

	.apelido {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
		font-style: italic;
		font-weight: 600;
	}

	.nome-completo {
		font-weight: 700;
		color: var(--cor-texto);
		overflow-wrap: anywhere;
		transition: color var(--transicao);
	}

	.idade {
		flex: none;
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
		font-weight: 600;
	}

	@media (prefers-reduced-motion: reduce) {
		.nav-botao:active,
		.link-secundario:active {
			transform: none;
		}
	}
</style>
