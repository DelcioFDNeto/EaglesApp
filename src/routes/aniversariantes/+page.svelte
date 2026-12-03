<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { api } from '$lib/api';

	type Aniversariante = {
		id: string;
		nome: string;
		apelido: string | null;
		idade: number;
		dataNascimento: string | null;
		dia: number;
		mes: number;
		fotoUrl: string | null;
		status: string | null;
		grupo: string | null;
		grupoId: string | null;
		contato: { email: string | null; phone: string | null } | null;
		desativado: boolean;
	};

	let aniversariantes: Aniversariante[] = $state([]);
	let carregando = $state(true);
	let erro = $state<string | undefined>(undefined);
	let mes = $state(new Date().getMonth() + 1);
	let ano = $state(new Date().getFullYear());
	let hojeDia = $state(new Date().getDate());
	let hojeMes = $state(new Date().getMonth() + 1);
	let hojeAno = $state(new Date().getFullYear());
	let podeNotificar = $state(false);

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

	function chaveMes(m: number, a: number): string {
		return `${a}-${String(m).padStart(2, '0')}`;
	}

	function mesAnterior() {
		if (mes === 1) {
			mes = 12;
			ano -= 1;
		} else {
			mes -= 1;
		}
		carregar();
	}

	function mesSeguinte() {
		if (mes === 12) {
			mes = 1;
			ano += 1;
		} else {
			mes += 1;
		}
		carregar();
	}

	function irParaMes(m: number) {
		mes = m;
		carregar();
	}

	function rotuloIdade(a: number): string {
		return a === 1 ? '1 ano' : `${a} anos`;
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
		if (!podeNotificar) return;
		erro = undefined;
		try {
			const res = await api.post('/api/calendario/aniversariantes/notificar', {});
			const d = await res.json();
			if (res.ok) {
				await carregar();
			} else {
				erro = d.erro ?? 'Não foi possível enviar os avisos de aniversário.';
			}
		} catch (e: any) {
			erro =
				e.message === 'sem_conexao'
					? 'Você está offline. Tente novamente quando a conexão voltar.'
					: 'Erro ao enviar avisos.';
		}
	}

	onMount(async () => {
		const params = new URLSearchParams(page.url.searchParams);
		const m = params.get('mes');
		const a = params.get('ano');
		if (m) mes = Number(m);
		if (a) ano = Number(a);
		carregar();

		// Verifica se pode notificar (líder ou conselheiro com announcement.send ou event.manage)
		try {
			const res = await api.get('/api/notificacoes');
			if (res.ok) podeNotificar = true;
		} catch {
			// sem consequência
		}
	});
</script>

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
						<Botao variante="texto" onclick={notificar} desabilitado={carregando}>
							Avisar equipe hoje
						</Botao>
					{/if}
				</div>
			</div>
		</header>

		{#if erro}
			<Aviso tom="erro">{erro}</Aviso>
		{/if}

		{#if carregando && aniversariantes.length === 0}
			<Esqueleto variante="lista" linhas={4} rotulo="Carregando aniversariantes" />
		{:else}
			<section class="navegacao-mes">
				<button type="button" class="nav-botao" aria-label="Mês anterior" onclick={mesAnterior}>
					<Icone nome="chevron_esquerda" tamanho={18} />
				</button>
				<h2 class="mes-ano">
					{MESES[mes - 1]} <span class="ano">{ano}</span>
				</h2>
				<button type="button" class="nav-botao" aria-label="Próximo mês" onclick={mesSeguinte}>
					<Icone nome="chevron_direita" tamanho={18} />
				</button>
			</section>

			{#if aniversariantes.length === 0}
				<Vazio
					icone="bolo"
					titulo="Nenhum aniversariante neste mês"
					texto="Volte no próximo mês para conferir quem faz aniversário."
				/>
			{:else}
				{#if aniversariantesHoje.length > 0}
					<section class="destaque-hoje">
						<h3>🎂 Aniversariantes de hoje</h3>
						<ul class="lista-aniversariantes">
							{#each aniversariantesHoje as a (a.id)}
								<li class="item-aniversariante">
									<a
										href={`/pessoas/${a.id}`}
										class="nome"
										data-dica={a.contato?.phone || a.contato?.email ? 'Ver perfil' : undefined}
									>
										<span class="apelido">{a.apelido ?? a.nome.split(' ')[0]}</span>
										<span class="nome-completo">{a.nome}</span>
										<span class="idade">({rotuloIdade(a.idade)})</span>
									</a>
								</li>
							{/each}
						</ul>
					</section>
				{/if}

				<section class="por-grupo">
					{#each [...porGrupo.entries()] as [grupo, lista] (grupo)}
						<h4 class="titulo-grupo">{grupo}</h4>
						<ul class="lista-aniversariantes">
							{#each lista as a (a.id)}
								<li class="item-aniversariante">
									<span
										class="dia"
										class:hoje={a.dia === hojeDia && a.mes === hojeMes && ano === hojeAno}
									>
										{a.dia}
									</span>
									<a
										href={`/pessoas/${a.id}`}
										class="nome"
										data-dica={a.contato?.phone || a.contato?.email ? 'Ver perfil' : undefined}
									>
										<span class="apelido">{a.apelido ?? a.nome.split(' ')[0]}</span>
										<span class="nome-completo">{a.nome}</span>
										<span class="idade">({rotuloIdade(a.idade)})</span>
									</a>
								</li>
							{/each}
						</ul>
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
		text-decoration: none;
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
		gap: var(--esp-2);
		padding: var(--esp-2) var(--esp-3);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		font-size: var(--texto-sm);
		transition:
			border-color var(--transicao),
			background-color var(--transicao);
	}

	.item-aniversariante:active {
		background: var(--cor-superficie-2);
	}

	.dia.hoje {
		color: var(--mod-calendario);
		font-weight: 800;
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
		font-size: var(--texto-base);
		font-weight: 700;
		color: var(--cor-texto-2);
	}

	.nome {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
		text-decoration: none;
		color: inherit;
	}

	.nome:hover {
		color: var(--mod-calendario);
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
	}

	.idade {
		flex: none;
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
		font-weight: 600;
	}
</style>
