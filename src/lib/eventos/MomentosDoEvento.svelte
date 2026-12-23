<script lang="ts">
	import { tick, untrack } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import BarraProgresso from '$ui/BarraProgresso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import Icone from '$ui/Icone.svelte';
	import { api, urlDaApi } from '$lib/api';
	import { toasts } from '$lib/toasts.svelte';
	import { ErroDeEnvio, enviarMidia, tipoDoArquivo } from '$lib/eventos/envio-midia';
	import { marcarVisto } from '$lib/eventos/momentos-vistos';
	import VisualizadorMidia from '$lib/eventos/VisualizadorMidia.svelte';
	import { irParaSecao } from '$lib/ir-para-secao';
	import { sessao } from '$lib/sessao.svelte';
	import { contarMidias, type ListaMidiasApi, type MidiaApi, type TipoMidia } from '$shared/midias';

	let { eventoId }: { eventoId: string } = $props();

	/** Com algo em preparação ou envio, a tela pergunta de novo a cada 4 s. */
	const CONSULTA_MS = 4000;
	/** Os links das mídias valem 30 min: com a tela aberta, eles são renovados antes de vencer. */
	const RENOVAR_LINKS_MS = 25 * 60 * 1000;
	/** Foto ou vídeo que não carrega busca a lista de novo, no máximo uma vez por minuto. */
	const RECARGA_POR_FALHA_MS = 60 * 1000;
	const FALHA_SEM_MOTIVO = 'Não foi possível enviar o arquivo. Tente de novo.';

	let lista = $state<ListaMidiasApi | null>(null);
	let erroLista = $state<string | undefined>();
	let envio = $state<{ atual: number; total: number; fracao: number; tipo: TipoMidia } | null>(
		null
	);
	let errosEnvio = $state<string[]>([]);
	let descartando = $state<string | null>(null);
	let abertoId = $state<string | null>(null);
	let paraRemover = $state<MidiaApi | null>(null);
	let confirmarAberta = $state(false);
	let removendo = $state(false);
	let erroRemover = $state<string | undefined>();
	let secao = $state<HTMLElement>();
	let titulo: HTMLElement | undefined = $state();
	let quadros = $state<HTMLElement>();
	/** A pessoa está vendo as fotos. */
	let naTela = $state(false);

	let consulta: Promise<void> | null = null;
	let consultarDeNovo = false;
	let renovarNaProxima = false;
	let linksDesde = 0;
	let ultimaRecargaPorFalha = 0;

	const itens = $derived(lista?.itens ?? []);
	const grade = $derived(
		itens.filter((m) => m.situacao === 'pronta' || m.situacao === 'processando')
	);
	const prontas = $derived(itens.filter((m) => m.situacao === 'pronta'));
	// O envio que este aparelho está fazendo aparece na barra de progresso; um envio que ficou
	// pela metade (aba fechada, internet caiu) aparece como incompleto, para descartar.
	const problemas = $derived(
		itens.filter((m) => m.situacao === 'recusada' || (m.situacao === 'enviando' && !envio))
	);
	const emAndamento = $derived(
		envio !== null || itens.some((m) => m.situacao === 'processando' || m.situacao === 'enviando')
	);
	// Quem não pode adicionar não vê a seção vazia.
	const mostrar = $derived(
		lista ? lista.podeAdicionar || itens.length > 0 : erroLista !== undefined
	);
	const contagem = $derived.by(() => {
		const fotos = prontas.filter((m) => m.tipo === 'foto').length;
		return contarMidias(fotos, prontas.length - fotos);
	});
	const progresso = $derived(envio ? ((envio.atual - 1 + envio.fracao) / envio.total) * 100 : 0);

	/**
	 * Cada consulta assina links novos. Entre uma e outra, a mídia que já estava pronta mantém o
	 * link de antes, para o navegador não baixar de novo a miniatura que já mostra.
	 */
	function manterLinks(novos: MidiaApi[], antigos: MidiaApi[]): MidiaApi[] {
		const porId = new Map(antigos.map((m) => [m.id, m]));
		return novos.map((m) => {
			const antigo = porId.get(m.id);
			return antigo?.situacao === 'pronta' && m.situacao === 'pronta'
				? { ...m, urls: antigo.urls }
				: m;
		});
	}

	async function buscar(renovarLinks: boolean): Promise<void> {
		try {
			const res = await api.get(`/api/eventos/${eventoId}/midias`);
			const dados = await res.json().catch(() => ({}));
			if (!res.ok) {
				if (!lista) erroLista = dados.erro ?? 'Não foi possível carregar as fotos e vídeos.';
				return;
			}
			const nova = dados as ListaMidiasApi;
			if (renovarLinks || !lista) {
				lista = nova;
				linksDesde = Date.now();
			} else {
				lista = { ...nova, itens: manterLinks(nova.itens, lista.itens) };
			}
			erroLista = undefined;
		} catch {
			if (!lista) erroLista = 'Sem conexão. As fotos e vídeos não carregaram.';
		}
	}

	/** Uma consulta por vez; quem pede durante uma consulta ganha outra logo em seguida. */
	function carregar(renovarLinks = false): Promise<void> {
		renovarNaProxima ||= renovarLinks;
		if (consulta) {
			consultarDeNovo = true;
			return consulta;
		}
		consulta = (async () => {
			do {
				consultarDeNovo = false;
				const renovar = renovarNaProxima;
				renovarNaProxima = false;
				await buscar(renovar);
			} while (consultarDeNovo);
			consulta = null;
		})();
		return consulta;
	}

	function falhouAoCarregar() {
		const agora = Date.now();
		if (agora - ultimaRecargaPorFalha < RECARGA_POR_FALHA_MS) return;
		ultimaRecargaPorFalha = agora;
		void carregar(true);
	}

	// Primeira carga (e de novo se a página trocar de evento).
	$effect(() => {
		void eventoId;
		untrack(() => {
			lista = null;
			erroLista = undefined;
			errosEnvio = [];
			abertoId = null;
			void carregar(true);
		});
	});

	// Enquanto algo sobe ou é preparado, pergunta de novo; com a aba escondida, espera.
	$effect(() => {
		if (!emAndamento) return;
		const relogio = setInterval(() => {
			if (!document.hidden) void carregar();
		}, CONSULTA_MS);
		return () => clearInterval(relogio);
	});

	// Links novos antes de os de agora vencerem, também quando a pessoa volta para a aba.
	$effect(() => {
		const conferir = () => {
			if (!document.hidden && lista && Date.now() - linksDesde > RENOVAR_LINKS_MS) {
				void carregar(true);
			}
		};
		const relogio = setInterval(conferir, 60 * 1000);
		document.addEventListener('visibilitychange', conferir);
		return () => {
			clearInterval(relogio);
			document.removeEventListener('visibilitychange', conferir);
		};
	});

	// Quem vem das fotos novas do Início cai direto nelas, a não ser que já tenha rolado a tela.
	$effect(() => {
		if (!secao || location.hash !== `#${secao.id}` || scrollY > 0) return;
		titulo?.focus({ preventScroll: true });
		return irParaSecao(secao);
	});

	$effect(() => {
		if (!quadros) return;
		const observador = new IntersectionObserver(
			(entradas) => (naTela = entradas.at(-1)!.isIntersecting),
			// Só a pontinha da primeira fileira, no pé da tela, ainda não é ver.
			{ rootMargin: '0px 0px -15% 0px' }
		);
		observador.observe(quadros);
		return () => {
			observador.disconnect();
			naTela = false;
		};
	});

	// Já viu até esta: o Início não mostra mais as fotos deste encontro, até chegar outra.
	$effect(() => {
		const pessoaId = sessao.dados?.pessoaId;
		if (naTela && lista?.ultimaEm && pessoaId) {
			marcarVisto(localStorage, pessoaId, eventoId, lista.ultimaEm);
		}
	});

	async function escolher(e: Event) {
		const campo = e.currentTarget as HTMLInputElement;
		const arquivos = Array.from(campo.files ?? []);
		campo.value = '';
		if (arquivos.length === 0 || !lista || envio) return;
		const limites = lista.limites;
		errosEnvio = [];
		for (const [i, arquivo] of arquivos.entries()) {
			envio = { atual: i + 1, total: arquivos.length, fracao: 0, tipo: tipoDoArquivo(arquivo) };
			try {
				await enviarMidia(eventoId, arquivo, limites, (fracao) => {
					if (envio) envio.fracao = fracao;
				});
			} catch (erro) {
				const motivo = erro instanceof ErroDeEnvio ? erro.message : FALHA_SEM_MOTIVO;
				errosEnvio = [...errosEnvio, `${arquivo.name}: ${motivo}`];
			}
			// O que acabou de subir aparece logo como "Preparando…".
			await carregar();
		}
		envio = null;
	}

	async function descartar(m: MidiaApi) {
		descartando = m.id;
		try {
			const res = await api.delete(`/api/eventos/${eventoId}/midias/${m.id}`);
			if (!res.ok) {
				const dados = await res.json().catch(() => ({}));
				toasts.erro(dados.erro ?? 'Não foi possível descartar agora. Tente de novo.');
				return;
			}
			if (lista) lista = { ...lista, itens: lista.itens.filter((x) => x.id !== m.id) };
		} catch {
			toasts.erro('Sem conexão. Nada foi descartado; tente de novo.');
		} finally {
			descartando = null;
		}
	}

	function pedirRemocao(m: MidiaApi) {
		paraRemover = m;
		erroRemover = undefined;
		confirmarAberta = true;
	}

	async function remover() {
		const m = paraRemover;
		if (!m) return;
		removendo = true;
		erroRemover = undefined;
		try {
			const res = await api.delete(`/api/eventos/${eventoId}/midias/${m.id}`);
			if (!res.ok) {
				const dados = await res.json().catch(() => ({}));
				erroRemover = dados.erro ?? 'Não foi possível remover agora. Tente de novo.';
				return;
			}
			confirmarAberta = false;
			abertoId = null;
			if (lista) lista = { ...lista, itens: lista.itens.filter((x) => x.id !== m.id) };
			toasts.sucesso(m.tipo === 'video' ? 'Vídeo removido.' : 'Foto removida.');
			// A miniatura que abriu a tela cheia saiu: o foco volta para o título da seção.
			await tick();
			titulo?.focus();
		} catch {
			erroRemover = 'Sem conexão. Nada foi removido; tente de novo.';
		} finally {
			removendo = false;
		}
	}

	function rotuloAbrir(m: MidiaApi): string {
		const tipo = m.tipo === 'video' ? 'vídeo' : 'foto';
		return m.enviadoPorNome ? `Abrir ${tipo} de ${m.enviadoPorNome}` : `Abrir ${tipo}`;
	}

	function duracaoCurta(segundos: number): string {
		const s = Math.max(0, Math.round(segundos));
		return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
	}
</script>

{#if mostrar}
	<section id="momentos" class="momentos" aria-labelledby="titulo-momentos" bind:this={secao}>
		<div class="cabecalho">
			<div class="titulo">
				<h2 id="titulo-momentos" tabindex="-1" bind:this={titulo}>Momentos</h2>
				{#if contagem}
					<span class="contador">{contagem}</span>
				{/if}
			</div>
			{#if lista?.podeAdicionar}
				<label class="adicionar" class:ocupado={envio !== null}>
					<Icone nome="plus" tamanho={16} />
					Adicionar fotos e vídeos
					<input
						type="file"
						accept="image/*,video/*"
						multiple
						class="visualmente-oculto"
						disabled={envio !== null}
						onchange={escolher}
					/>
				</label>
			{/if}
		</div>

		{#if erroLista && !lista}
			<div class="falha">
				<p>{erroLista}</p>
				<Botao variante="secundario" tamanho="compacto" onclick={() => carregar(true)}>
					Tentar de novo
				</Botao>
			</div>
		{/if}

		{#if envio}
			<div class="envio">
				<BarraProgresso
					valor={progresso}
					rotulo={envio.tipo === 'video' ? 'Enviando vídeo…' : 'Enviando foto…'}
					mostrarCabecalho
					textoValor={envio.total > 1
						? `${envio.atual} de ${envio.total}`
						: `${Math.round(progresso)}%`}
				/>
				<p class="dica">Mantenha esta tela aberta até o envio terminar.</p>
			</div>
		{/if}

		{#if errosEnvio.length > 0}
			<Aviso
				tom="erro"
				titulo={errosEnvio.length === 1
					? 'Um arquivo não foi enviado'
					: `${errosEnvio.length} arquivos não foram enviados`}
			>
				<ul class="erros">
					{#each errosEnvio as erro, i (i)}
						<li>{erro}</li>
					{/each}
				</ul>
			</Aviso>
		{/if}

		{#if problemas.length > 0}
			<ul class="problemas">
				{#each problemas as m (m.id)}
					<li>
						<p>
							{#if m.situacao === 'recusada'}
								<strong>{m.tipo === 'video' ? 'Vídeo recusado' : 'Foto recusada'}</strong>
								{m.motivo ?? 'Não foi possível preparar este arquivo.'}
							{:else}
								<strong>Envio incompleto</strong>
								O arquivo não chegou inteiro. Se o envio parou, descarte e envie de novo.
							{/if}
						</p>
						<Botao
							variante="secundario"
							tamanho="compacto"
							carregando={descartando === m.id}
							onclick={() => descartar(m)}
						>
							Descartar
						</Botao>
					</li>
				{/each}
			</ul>
		{/if}

		{#if grade.length > 0}
			<ul class="grade" bind:this={quadros}>
				{#each grade as m (m.id)}
					<li>
						{#if m.situacao === 'pronta'}
							{@const miniatura = m.tipo === 'video' ? m.urls.capa : m.urls.miniatura}
							<button
								type="button"
								class="quadro"
								aria-label={rotuloAbrir(m)}
								onclick={() => (abertoId = m.id)}
							>
								{#if miniatura}
									<img
										src={urlDaApi(miniatura)}
										alt=""
										loading="lazy"
										decoding="async"
										onerror={falhouAoCarregar}
									/>
								{/if}
								{#if m.tipo === 'video'}
									<span class="simbolo-play" aria-hidden="true">
										<svg viewBox="0 0 16 16"><path d="M5.6 3.6v8.8L12.6 8Z" /></svg>
									</span>
									{#if m.duracaoSegundos !== null}
										<span class="duracao" aria-hidden="true">{duracaoCurta(m.duracaoSegundos)}</span
										>
									{/if}
								{/if}
							</button>
						{:else}
							<div class="quadro preparando">
								<span class="ponto" aria-hidden="true"></span>
								Preparando…
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		{:else if lista && !envio && problemas.length === 0}
			<p class="vazio">Nenhuma foto ou vídeo ainda.</p>
		{/if}
	</section>

	<VisualizadorMidia
		itens={prontas}
		bind:abertoId
		aoRemover={pedirRemocao}
		aoFalhar={falhouAoCarregar}
	/>

	<Confirmacao
		bind:aberta={confirmarAberta}
		titulo={paraRemover?.tipo === 'video' ? 'Remover este vídeo?' : 'Remover esta foto?'}
		rotuloConfirmar={paraRemover?.tipo === 'video' ? 'Remover vídeo' : 'Remover foto'}
		tom="perigo"
		carregando={removendo}
		erro={erroRemover}
		aoConfirmar={remover}
	>
		<p>
			{paraRemover?.tipo === 'video'
				? 'O vídeo sai dos momentos do evento para todos e é apagado do servidor.'
				: 'A foto sai dos momentos do evento para todos e é apagada do servidor.'}
			Não dá para desfazer.
		</p>
	</Confirmacao>
{/if}

<style>
	.momentos {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
		/* Abaixo da barra do topo, no celular. */
		scroll-margin-top: calc(56px + var(--esp-2));
	}

	.cabecalho {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	.titulo {
		display: flex;
		align-items: baseline;
		gap: var(--esp-2);
	}

	.titulo h2 {
		font-size: var(--texto-lg);
	}

	.titulo h2:focus {
		outline: none;
	}

	.contador {
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-texto-3);
	}

	.adicionar {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: 2.25rem;
		padding: 0 var(--esp-3);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
		touch-action: manipulation;
		transition:
			background-color 150ms var(--ease-saida),
			border-color 150ms var(--ease-saida);
	}

	@media (hover: hover) {
		.adicionar:not(.ocupado):hover {
			border-color: var(--cor-marca-borda);
			background: var(--cor-superficie-2);
		}
	}

	.adicionar:focus-within {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	.adicionar.ocupado {
		opacity: 0.55;
		cursor: default;
	}

	.falha {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.envio {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.dica,
	.vazio {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.erros {
		margin: 0;
		padding-left: var(--esp-4);
		overflow-wrap: anywhere;
	}

	.problemas {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.problemas li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
		padding: var(--esp-2) var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-left: 3px solid var(--cor-erro);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.problemas p {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.problemas strong {
		display: block;
		color: var(--cor-texto);
	}

	.grade {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
		gap: var(--esp-2);
	}

	.quadro {
		position: relative;
		display: block;
		width: 100%;
		aspect-ratio: 1;
		overflow: hidden;
		padding: 0;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie-2);
		color: inherit;
		font: inherit;
	}

	button.quadro {
		cursor: pointer;
		touch-action: manipulation;
		transition: transform var(--dur-toque) var(--ease-saida);
	}

	button.quadro:active {
		transform: scale(0.97);
	}

	button.quadro:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	.quadro img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.simbolo-play {
		position: absolute;
		inset: 0;
		margin: auto;
		width: 2.5rem;
		height: 2.5rem;
		display: grid;
		place-items: center;
		border-radius: 50%;
		background: rgba(0, 0, 0, 0.55);
		box-shadow: 0 0 0 1.5px rgba(255, 255, 255, 0.85);
		color: #fff;
	}

	.simbolo-play svg {
		width: 1.05rem;
		height: 1.05rem;
		fill: currentColor;
		translate: 1px 0;
	}

	.duracao {
		position: absolute;
		right: var(--esp-1);
		bottom: var(--esp-1);
		padding: 0 0.35rem;
		border-radius: var(--raio-sm);
		background: rgba(0, 0, 0, 0.62);
		color: #fff;
		font-size: var(--texto-xs);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		line-height: 1.5;
	}

	.preparando {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--esp-2);
		border-style: dashed;
		border-color: var(--cor-linha-forte);
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-texto-2);
		text-align: center;
	}

	.ponto {
		width: 0.6rem;
		height: 0.6rem;
		border-radius: 50%;
		background: var(--cor-marca);
		animation: pulsar 1.2s ease-in-out infinite;
	}

	@keyframes pulsar {
		0%,
		100% {
			opacity: 0.35;
			transform: scale(0.8);
		}
		50% {
			opacity: 1;
			transform: scale(1);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.ponto {
			animation: none;
		}

		button.quadro {
			transition: none;
		}
	}
</style>
