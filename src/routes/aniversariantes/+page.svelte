<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import FestaDeHoje from '$lib/aniversariantes/FestaDeHoje.svelte';
	import ListaDoMes from '$lib/aniversariantes/ListaDoMes.svelte';
	import MesEmRostos from '$lib/aniversariantes/MesEmRostos.svelte';
	import Proximo from '$lib/aniversariantes/Proximo.svelte';
	import { lerMes } from '$lib/aniversariantes/festa';
	import {
		MESES,
		doDia,
		festaDe,
		hojeDaEquipe,
		mesmoMes,
		outroMes,
		proximaFesta
	} from '$lib/aniversariantes/mes';
	import type { Aniversariante, Mes } from '$lib/aniversariantes/tipos';
	import { api } from '$lib/api';
	import { aoMudar } from '$lib/mudancas';
	import { pedir } from '$lib/pedir';
	import { sessao } from '$lib/sessao.svelte';
	import { toasts } from '$lib/toasts.svelte';
	import { movimentoReduzido } from '$lib/transicoes';
	import Botao from '$ui/Botao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';

	let hoje = $state.raw(hojeDaEquipe());
	const ver = $derived(lerMes(page.url.searchParams, hoje));

	// --- Os meses já baixados ------------------------------------------------------------------

	const chave = (m: Mes) => `${m.ano}-${m.mes}`;
	let meses = $state.raw<Record<string, Aniversariante[]>>({});
	let erros = $state.raw<Record<string, string>>({});
	const pedindo = new Set<string>();

	function semErro(c: string) {
		const { [c]: _, ...outros } = erros;
		erros = outros;
	}

	/** `sozinha`: a tela se atualiza sem a pessoa pedir, e o que está nela fica até a resposta. */
	async function buscar(m: Mes, sozinha = false) {
		const c = chave(m);
		if ((meses[c] && !sozinha) || pedindo.has(c)) return;
		pedindo.add(c);
		// Tentar de novo tira o erro da tela e mostra que está carregando.
		if (!sozinha) semErro(c);
		try {
			const corpo = await pedir<{ aniversariantes?: Aniversariante[] }>(
				api.get(`/api/calendario/aniversariantes?mes=${m.mes}&ano=${m.ano}`)
			);
			meses = { ...meses, [c]: corpo.aniversariantes ?? [] };
			semErro(c);
		} catch (e) {
			if (!meses[c]) erros = { ...erros, [c]: (e as Error).message };
		} finally {
			pedindo.delete(c);
		}
	}

	onMount(() =>
		aoMudar(() => {
			const naTela = [ver, hoje, outroMes(hoje, 1)].filter(respondeu);
			// Os outros vêm de novo quando a pessoa passar por eles.
			meses = Object.fromEntries(
				Object.entries(meses).filter(([c]) => naTela.some((m) => chave(m) === c))
			);
			for (const m of naTela) void buscar(m, true);
		})
	);

	const lista = $derived(meses[chave(ver)]);
	const erro = $derived(erros[chave(ver)]);
	const nomeDoMes = $derived(`${MESES[ver.mes - 1]} de ${ver.ano}`);
	const quantos = $derived(
		!lista?.length
			? 'Nenhum aniversário'
			: lista.length === 1
				? '1 aniversário'
				: `${lista.length} aniversários`
	);
	const deHoje = $derived(doDia(meses[chave(hoje)] ?? [], hoje.ano, hoje.dia));

	/** Quem vem depois de hoje, neste mês ou no seguinte. */
	const proximo = $derived.by(() => {
		for (const m of [hoje, outroMes(hoje, 1)]) {
			const achou = proximaFesta(meses[chave(m)] ?? [], m.ano, hoje);
			if (achou) return { ...achou, mes: { ano: m.ano, mes: m.mes } };
		}
		return null;
	});

	$effect(() => {
		const alvos = [ver, hoje];
		// Só procura no mês seguinte quando neste não falta mais ninguém.
		if (meses[chave(hoje)] && deHoje.length === 0 && !proximo) alvos.push(outroMes(hoje, 1));
		untrack(() => alvos.forEach((m) => void buscar(m)));
	});

	// A tela aparece inteira de uma vez, para nada empurrar o calendário depois.
	const respondeu = (m: Mes) => chave(m) in meses || chave(m) in erros;
	let pronta = $state(false);
	$effect(() => {
		const topo = deHoje.length > 0 || !!proximo || respondeu(outroMes(hoje, 1));
		if (respondeu(ver) && respondeu(hoje) && (topo || chave(hoje) in erros)) pronta = true;
	});

	// --- Andar pelos meses ---------------------------------------------------------------------

	let sentido = $state(1);
	let escolhido = $state<number | null>(null);
	let raiz: HTMLElement | undefined = $state();

	async function irPara(m: Mes) {
		sentido = m.ano * 12 + m.mes < ver.ano * 12 + ver.mes ? -1 : 1;
		escolhido = null;
		const url = new URL(page.url);
		if (mesmoMes(m, hoje)) {
			url.searchParams.delete('mes');
			url.searchParams.delete('ano');
		} else {
			url.searchParams.set('mes', String(m.mes));
			url.searchParams.set('ano', String(m.ano));
		}
		await goto(url, { replaceState: true, keepFocus: true, noScroll: true });
	}

	/** Leva até quem faz aniversário no dia, na lista. */
	async function escolher(dia: number, evento?: MouseEvent) {
		escolhido = null;
		await tick();
		escolhido = dia;
		await tick();
		const linha = raiz?.querySelector<HTMLElement>(`[data-dia="${dia}"]`);
		// Quem usa o teclado chega na hora, sem esperar a rolagem.
		const direto = movimentoReduzido() || evento?.detail === 0;
		linha?.focus({ preventScroll: true });
		linha?.scrollIntoView({ block: 'nearest', behavior: direto ? 'auto' : 'smooth' });
	}

	async function verProximo() {
		if (!proximo) return;
		const { mes, quem } = proximo;
		if (!mesmoMes(ver, mes)) await irPara(mes);
		await escolher(festaDe(quem[0]!, mes.ano));
	}

	// --- Avisar a equipe -----------------------------------------------------------------------

	const podeAvisar = $derived(
		(sessao.dados?.permissoes ?? []).some((p) => p === 'announcement.send' || p === 'event.manage')
	);
	let avisando = $state(false);

	async function avisar() {
		if (avisando) return;
		avisando = true;
		try {
			const { total } = await pedir<{ total: number }>(
				api.post('/api/calendario/aniversariantes/notificar', {}),
				'Não foi possível enviar os avisos de aniversário.'
			);
			if (total > 0) toasts.sucesso('Aviso de aniversário enviado para a equipe.');
			else toasts.info('A equipe já recebeu o aviso de hoje.');
		} catch (e) {
			toasts.erro((e as Error).message);
		} finally {
			avisando = false;
		}
	}

	/** O app pode passar a noite aberto: ao voltar, a festa é a do dia certo. */
	function aoVoltar() {
		const agora = hojeDaEquipe();
		if (agora.dia !== hoje.dia || !mesmoMes(agora, hoje)) hoje = agora;
	}
</script>

<svelte:head>
	<title>Aniversariantes · Eagles</title>
</svelte:head>
<svelte:document onvisibilitychange={aoVoltar} />

<main class="conteudo largo" bind:this={raiz}>
	<div class="pilha">
		<header class="cabecalho-tela">
			<h1>Aniversariantes</h1>
			<p class="sub">
				O rosto de cada um no dia da festa. Os encontros ficam no
				<a href="/eventos">calendário de eventos</a>.
			</p>
		</header>

		{#if !pronta}
			<Esqueleto variante="lista" linhas={5} rotulo="Carregando aniversariantes" />
		{:else}
			{#if deHoje.length > 0}
				{#key `${chave(hoje)}-${hoje.dia}`}
					<FestaDeHoje
						quem={deHoje}
						{hoje}
						eu={sessao.dados?.pessoaId ?? null}
						{podeAvisar}
						{avisando}
						aoAvisar={avisar}
					/>
				{/key}
			{:else if proximo}
				<Proximo dias={proximo.dias} quem={proximo.quem} ano={proximo.mes.ano} aoVer={verProximo} />
			{/if}

			<div class="mes">
				<section class="calendario" aria-labelledby="titulo-do-mes">
					<div class="topo">
						<div>
							<h2 id="titulo-do-mes">{nomeDoMes}</h2>
							<p>
								{lista ? quantos : erro ? '' : 'Carregando'}
								{#if !mesmoMes(ver, hoje)}
									<button type="button" onclick={() => irPara(hoje)}>Mês atual</button>
								{/if}
							</p>
							<p class="visualmente-oculto" role="status">
								{lista ? `${nomeDoMes}: ${quantos}` : ''}
							</p>
						</div>
						<div class="setas">
							<button
								type="button"
								aria-label="Mês anterior"
								onclick={() => irPara(outroMes(ver, -1))}
							>
								<Icone nome="chevron_esquerda" tamanho={18} />
							</button>
							<button
								type="button"
								aria-label="Próximo mês"
								onclick={() => irPara(outroMes(ver, 1))}
							>
								<Icone nome="chevron_direita" tamanho={18} />
							</button>
						</div>
					</div>
					{#key chave(ver)}
						<div class="chega" style="--de: {sentido}">
							<MesEmRostos mes={ver} {hoje} lista={lista ?? []} {escolhido} aoEscolher={escolher} />
						</div>
					{/key}
				</section>

				{#key chave(ver)}
					<div class="lista chega" style="--de: {sentido}">
						{#if lista && lista.length > 0}
							<ListaDoMes mes={ver} {hoje} {lista} {escolhido} />
						{:else if lista}
							<Vazio
								aguia="asas"
								titulo="Nenhum aniversário em {MESES[ver.mes - 1]}"
								texto="Falta alguém? O dia vem da data de nascimento que está no cadastro."
							/>
						{:else if erro}
							<FalhaAoCarregar
								icone="bolo"
								oQue="os aniversariantes"
								motivo={erro}
								aoTentar={() => buscar(ver)}
							/>
						{:else}
							<Esqueleto variante="lista" linhas={3} rotulo="Carregando aniversariantes" />
						{/if}
					</div>
				{/key}
			</div>
		{/if}
	</div>
</main>

<style>
	.pilha {
		gap: var(--esp-5);
	}

	.sub a {
		color: inherit;
		text-underline-offset: 3px;
	}

	/* O mês que chega vem de lado: o recorte não deixa a página ficar mais larga que a tela. */
	.mes {
		display: grid;
		gap: var(--esp-6);
		margin-inline: calc(-1 * var(--esp-4));
		padding-inline: var(--esp-4);
		overflow-x: clip;
	}

	.calendario {
		display: grid;
		gap: var(--esp-3);
		min-width: 0;
	}

	.topo {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	h2 {
		margin: 0;
		font-size: clamp(1.125rem, 5.6vw, var(--texto-xl));
		font-weight: 800;
		letter-spacing: -0.015em;
		line-height: 1.2;
		white-space: nowrap;
	}

	h2::first-letter {
		text-transform: uppercase;
	}

	.topo p {
		margin: 0;
		min-height: 1.5em;
		font-size: var(--texto-sm);
		line-height: 1.5;
		color: var(--cor-texto-2);
	}

	.topo p button {
		position: relative;
		margin-left: var(--esp-2);
		padding: 0;
		border: 0;
		background: none;
		color: var(--cor-marca);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	/* O alvo do toque é maior que a palavra. */
	.topo p button::after {
		content: '';
		position: absolute;
		inset: -12px;
	}

	.setas {
		flex: none;
		display: flex;
		gap: var(--esp-2);
	}

	.setas button {
		display: grid;
		place-items: center;
		width: var(--toque-min);
		height: var(--toque-min);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto-2);
		cursor: pointer;
		transition:
			background-color var(--transicao),
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.setas button:active {
		transform: scale(0.95);
	}

	@media (hover: hover) and (pointer: fine) {
		.setas button:hover {
			background: var(--cor-superficie-2);
			color: var(--cor-texto);
		}
	}

	.chega {
		animation: chega 260ms var(--ease-saida) both;
	}

	@keyframes chega {
		from {
			opacity: 0;
			transform: translateX(calc(var(--de) * 28px));
		}
	}

	.lista {
		display: grid;
		align-content: start;
		gap: var(--esp-5);
		min-width: 0;
	}

	@media (min-width: 900px) {
		.mes {
			grid-template-columns: minmax(0, 460px) minmax(0, 1fr);
			align-items: start;
		}

		.calendario {
			position: sticky;
			top: calc(var(--altura-topo, 0px) + var(--esp-4));
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.chega {
			animation: none;
		}
	}
</style>
