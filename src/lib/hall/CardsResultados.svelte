<script module lang="ts">
	/** Um ponto no círculo do retrato (centro 52, 46), como no protótipo. */
	function ponto(graus: number, raio: number): [number, number] {
		const a = (graus * Math.PI) / 180;
		return [52 + raio * Math.cos(a), 46 + raio * Math.sin(a)];
	}

	const n1 = (v: number) => v.toFixed(1);

	/** Uma folha: duas curvas entre as pontas, abertas para os lados. */
	function folha(x: number, y: number, giro: number, comp: number): string {
		const a = (giro * Math.PI) / 180;
		const dx = (Math.cos(a) * comp) / 2;
		const dy = (Math.sin(a) * comp) / 2;
		const px = -Math.sin(a) * comp * 0.42;
		const py = Math.cos(a) * comp * 0.42;
		return (
			`M${n1(x - dx)} ${n1(y - dy)}Q${n1(x + px)} ${n1(y + py)} ${n1(x + dx)} ${n1(y + dy)}` +
			`Q${n1(x - px)} ${n1(y - py)} ${n1(x - dx)} ${n1(y - dy)}Z`
		);
	}

	// A coroa de louros em volta do retrato: as folhas do lado esquerdo e o espelho delas no
	// direito, de 110° a 218°, cada uma um pouco menor.
	const FOLHAS = [110, 128, 146, 164, 182, 200, 218]
		.map((t, k) => {
			const comp = 15 - k * 0.9;
			const [ex, ey] = ponto(t, 38);
			const [dx, dy] = ponto(180 - t, 38);
			return folha(ex, ey, t + 65, comp) + folha(dx, dy, 115 - t, comp);
		})
		.join('');

	const HASTES = (() => {
		const [e0x, e0y] = ponto(104, 36);
		const [e1x, e1y] = ponto(226, 36);
		const [d0x, d0y] = ponto(76, 36);
		const [d1x, d1y] = ponto(-46, 36);
		return (
			`M52 82L${n1(e0x)} ${n1(e0y)}A36 36 0 0 1 ${n1(e1x)} ${n1(e1y)}` +
			`M52 82L${n1(d0x)} ${n1(d0y)}A36 36 0 0 0 ${n1(d1x)} ${n1(d1y)}` +
			'M52 82l-7 9M52 82l7 9'
		);
	})();

	const seg = (n: number) => `${n.toFixed(2)}s`;

	/** As penas que a águia solta ao pousar na faixa: posição, deriva, giro e atraso fixos. */
	const PENAS = [
		{ x: 22, deriva: -14, giro: 150, atraso: 0.9, clara: false },
		{ x: 40, deriva: 18, giro: -170, atraso: 1.05, clara: true },
		{ x: 12, deriva: 26, giro: 200, atraso: 1.25, clara: false }
	];
</script>

<script lang="ts">
	/**
	 * Os resultados de um ano do Eagles Awards em cards, como em `ResultadosCards.dc.html`: a faixa
	 * do ano e um card por categoria, com quem venceu na frente e os indicados no verso. Sempre
	 * escuro, nos dois temas: é um palco.
	 */
	import { onMount } from 'svelte';
	import { movimentoReduzido } from '$lib/transicoes';
	import { ARTE } from '$ui/arte';
	import { buscarAguiaAward } from '$shared/hall/aguias-awards';
	import {
		ehTituloDireto,
		expandirVencedoresIndividuais,
		juntarNomes,
		nomeDoRegistro
	} from '$shared/hall/regras';
	import type { EdicaoApi, MembroApi, RegistroApi } from '$shared/hall/tipos';
	import {
		ASSETS_TEMA_STAR_WARS,
		estiloCssDoHall,
		type ConfigVisualHall
	} from '$shared/hall/visual';
	import TextoOuro from './cerimonia/TextoOuro.svelte';
	import AtmosferaHall3D from './AtmosferaHall3D.svelte';
	import { inclinacao3d } from './efeitos';
	import Retrato from './Retrato.svelte';
	import { visualHall } from './visual.svelte';

	let {
		edicao,
		imagens,
		meuPessoaId = null,
		config = undefined
	}: {
		edicao: EdicaoApi;
		/** Da `fotoUrl` da API para a URL local que a página já carregou. */
		imagens: Map<string, string>;
		/** Quando preenchido, destaca os cards em que a pessoa logada venceu ou concorreu. */
		meuPessoaId?: string | null;
		/** Tema visual específico desta edição (quando omitido, cai no tema global do Hall). */
		config?: ConfigVisualHall;
	} = $props();

	const uid = $props.id();

	let calmo = $state(false);
	onMount(() => {
		calmo = movimentoReduzido();
	});
	const cfg = $derived(config ?? visualHall.config);
	const estiloCss = $derived(estiloCssDoHall(cfg));
	const ehStarWars = $derived(cfg.efeitos3d.cenarioTema === 'star-wars');
	const starWarsAssets = $derived(ehStarWars && cfg.efeitos3d.usarAssetsTematicos);
	const formatoFoto = $derived(cfg.efeitos3d.formatoFotoCard);

	/** Os cards virados, por ano e categoria: outro ano começa com todos de frente. */
	let virados = $state<Record<string, boolean>>({});

	const totalCategorias = $derived(edicao.categorias.length);
	const resumoEdicao = $derived(
		`${totalCategorias} ${totalCategorias === 1 ? 'categoria' : 'categorias'}`
	);

	function temPessoa(r: RegistroApi | null, id: string | null): boolean {
		if (!r || !id) return false;
		return r.membros.some((m) => m.pessoaId === id);
	}

	type CardResultado = {
		chave: string;
		idDescricao: string;
		categoria: string;
		/** Título temático da categoria ('' sem título): não entra no nome acessível do card. */
		tituloTematico: string;
		aguiaSrc: string | null;
		registros: RegistroApi[];
		membro: MembroApi | null;
		foto: string | null;
		membrosGrupo: MembroApi[];
		nome: string;
		nomeTituloDireto: string;
		seloContexto: string | null;
		direto: boolean;
		todosVenceram: boolean;
		voceVenceu: boolean;
		voceConcorreu: boolean;
		sozinho: boolean;
		rotulo: string;
		descricao: string;
		atraso: number;
		luz: number;
	};

	type CardResultadoBase = Omit<CardResultado, 'sozinho' | 'atraso' | 'luz'>;

	const cards = $derived.by((): CardResultado[] => {
		const base: CardResultadoBase[] = edicao.categorias.flatMap((c, i): CardResultadoBase[] => {
			const individuais = expandirVencedoresIndividuais(c.registros);
			const direto = ehTituloDireto(c);
			const todosVenceram = c.registros.length >= 2 && c.registros.every((r) => r.venceu);
			const aguia = buscarAguiaAward(c.aguia);
			const aguiaSrc = aguia.src ? (aguia.miniatura ?? aguia.src) : null;

			if (individuais.length === 0) {
				const nome = 'Vencedor ainda não definido';
				const chave = `${edicao.ano}:${i}:vazio`;
				return [
					{
						chave,
						idDescricao: chave.replaceAll(':', '-'),
						categoria: c.nome,
						tituloTematico: c.tituloTematico.trim(),
						aguiaSrc,
						registros: c.registros,
						membro: null,
						foto: null,
						membrosGrupo: [] as MembroApi[],
						nome,
						nomeTituloDireto: nome,
						seloContexto: null,
						direto,
						todosVenceram,
						voceVenceu: false,
						voceConcorreu: c.registros.some((r) => temPessoa(r, meuPessoaId)),
						rotulo: direto
							? `${c.nome}: ${nome}. Toque para ver detalhes.`
							: `${c.nome}: ${nome}. Toque para ver os indicados.`,
						descricao: direto
							? 'Nesta categoria só o vencedor foi registrado.'
							: `Indicados: ${juntarNomes(c.registros.map(nomeDoRegistro))}.`
					}
				];
			}

			return individuais.map((item) => {
				const regVencedor = c.registros[item.indiceRegistro]!;
				const membrosGrupo = direto && regVencedor.membros.length > 1 ? regVencedor.membros : [];
				const nome = item.membro.nome;
				const nomeTituloDireto = nomeDoRegistro(regVencedor);
				const seloContexto = item.nomeGrupo ? item.nomeGrupo : item.ehEmpate ? 'Empate' : null;
				const nomeAcessivel = item.nomeGrupo ? `${nome} (${item.nomeGrupo})` : nome;
				const voceVenceu = meuPessoaId !== null && item.membro.pessoaId === meuPessoaId;
				const voceConcorreu = !voceVenceu && c.registros.some((r) => temPessoa(r, meuPessoaId));
				const foto = item.membro.fotoUrl ? (imagens.get(item.membro.fotoUrl) ?? null) : null;
				const chave = `${edicao.ano}:${i}:${item.indiceRegistro}:${item.indiceMembro}`;
				return {
					chave,
					idDescricao: chave.replaceAll(':', '-'),
					categoria: c.nome,
					tituloTematico: c.tituloTematico.trim(),
					aguiaSrc,
					registros: c.registros,
					membro: item.membro,
					foto,
					membrosGrupo,
					nome,
					nomeTituloDireto,
					seloContexto,
					direto,
					todosVenceram,
					voceVenceu,
					voceConcorreu,
					rotulo: direto
						? `${c.nome}: ${nomeAcessivel}. Toque para ver detalhes.`
						: `${c.nome}: ${nomeAcessivel}. Toque para ver os indicados.`,
					descricao: direto
						? membrosGrupo.length > 0
							? `Integrantes: ${juntarNomes(membrosGrupo.map((m) => m.nome))}.`
							: 'Nesta categoria só o vencedor foi registrado.'
						: `Indicados: ${juntarNomes(c.registros.map(nomeDoRegistro))}.`
				};
			});
		});

		return base.map((item, idx, lista) => ({
			...item,
			sozinho: lista.length % 2 === 1 && idx === lista.length - 1,
			// A pessoa no fim da lista não espera mais que um segundo e pouco.
			atraso: 0.16 + Math.min(idx, 8) * 0.08,
			luz: -idx * 1.1
		}));
	});

	function virar(chave: string) {
		virados[chave] = !virados[chave];
	}
</script>

{#snippet iconeVirar()}
	<svg
		viewBox="0 0 24 24"
		aria-hidden="true"
		fill="none"
		stroke="currentColor"
		stroke-width="2.2"
		stroke-linecap="round"
		stroke-linejoin="round"
	>
		<path d="M20 11a8 8 0 0 0-14.6-4.4M4 4v4h4M4 13a8 8 0 0 0 14.6 4.4M20 20v-4h-4" />
	</svg>
{/snippet}

{#snippet estrela()}
	<svg viewBox="0 0 24 24" aria-hidden="true">
		<path
			d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"
			fill="#f2c14e"
		/>
	</svg>
{/snippet}

<section
	class="resultados"
	class:calmo
	class:star-wars={ehStarWars}
	style={estiloCss}
	aria-labelledby="titulo-{uid}"
>
	{#if starWarsAssets}
		<img
			class="fundo-tematico-resultados"
			src={ASSETS_TEMA_STAR_WARS.fundo}
			alt=""
			aria-hidden="true"
			decoding="async"
		/>
	{/if}
	<AtmosferaHall3D config={cfg} {calmo} />
	<svg width="0" height="0" class="defs" aria-hidden="true">
		<defs>
			<linearGradient id="ouro-{uid}" x1="0" y1="0" x2="1" y2="1">
				<stop offset="0" stop-color={cfg.cores.brilho} />
				<stop offset=".35" stop-color={cfg.cores.destaque} />
				<stop offset=".72" stop-color={cfg.cores.destaque} stop-opacity=".8" />
				<stop offset="1" stop-color="#5c3a0c" />
			</linearGradient>
		</defs>
	</svg>

	{#key edicao.ano}
		<div class="faixa">
			<!-- A águia chega com a estrela e pousa na faixa; algumas penas caem, uma vez só. -->
			<img
				class="aguia-faixa"
				class:jedi={starWarsAssets}
				src={starWarsAssets ? ASSETS_TEMA_STAR_WARS.mascote : ARTE.estrela.src}
				alt=""
				width="64"
				height="60"
				decoding="async"
			/>
			{#each PENAS as p, i (i)}
				<img
					class="pena-faixa"
					src={p.clara ? '/arte/pena-clara.webp' : '/arte/pena.webp'}
					alt=""
					width="84"
					height={p.clara ? 368 : 371}
					style="left: {p.x}px; --deriva: {p.deriva}px; --giro: {p.giro}deg; animation-delay: {seg(
						p.atraso
					)}"
				/>
			{/each}
			<div>
				{#if ehStarWars}
					<p class="eyebrow-sw">Galáxia Eagles · Edição Especial</p>
				{/if}
				<h2 class="titulo" id="titulo-{uid}">
					<TextoOuro texto="Eagles Awards {edicao.ano}" atraso={0.5} brilhar={!calmo} />
				</h2>
				<p class="sub">
					Premiação do último PG do ano · <span class="contagem">{resumoEdicao}</span>
				</p>
			</div>
			{#if starWarsAssets}
				<img
					class="brasao-sw-faixa"
					src={ASSETS_TEMA_STAR_WARS.brasao}
					alt=""
					width="54"
					height="54"
					aria-hidden="true"
					decoding="async"
				/>
			{/if}
		</div>

		<ul class="cards">
			{#each cards as c (c.chave)}
				{@const virado = !!virados[c.chave]}
				{@const mostrarFotoInteira = formatoFoto !== 'circulo' && Boolean(c.foto)}
				<li class="lugar" class:sozinho={c.sozinho} style="animation-delay: {seg(c.atraso)}">
					<button
						type="button"
						class="card"
						class:virado
						class:com-foto-inteira={mostrarFotoInteira}
						class:meu-destaque={c.voceVenceu || c.voceConcorreu}
						use:inclinacao3d={{
							maxGrausX: Math.round(cfg.efeitos3d.inclinacaoMax * 0.78),
							maxGrausY: cfg.efeitos3d.inclinacaoMax,
							desativado: calmo || virado
						}}
						aria-pressed={virado}
						aria-label={c.rotulo}
						aria-describedby="descricao-{uid}-{c.idDescricao}"
						onclick={() => virar(c.chave)}
					>
						<span class="inclinacao">
							<span class="giro">
								<span class="face frente" aria-hidden={virado}>
									<span class="luz" style="animation-delay: {seg(c.luz)}"></span>
									<span class="miolo">
										<span class="fundo-miolo" aria-hidden="true">
											<span class="varredura" style="animation-delay: {seg(c.atraso + 0.45)}"
											></span>
											<span class="foil-holo"></span>
											<span class="brilho-cursor"></span>
										</span>
										{#if c.aguiaSrc || starWarsAssets}
											<img
												class="selo-aguia"
												src={c.aguiaSrc ?? ASSETS_TEMA_STAR_WARS.brasao}
												alt=""
												width="28"
												height="28"
												loading="lazy"
												decoding="async"
												aria-hidden="true"
											/>
										{/if}
										{#if c.voceVenceu || c.voceConcorreu}
											<span class="selo-voce" class:venceu={c.voceVenceu}>
												{c.voceVenceu ? 'Você venceu' : 'Você concorreu'}
											</span>
										{/if}
										{#if c.tituloTematico}
											<span class="categoria-tema">{c.tituloTematico}</span>
										{/if}
										<span class="categoria">{c.categoria}</span>
										{#if c.seloContexto}
											<span class="selo-contexto">{c.seloContexto}</span>
										{/if}
										{#if mostrarFotoInteira && c.foto}
											<span
												class="moldura-foto-card"
												class:preencher={formatoFoto === 'preencher'}
												style="animation-delay: {seg(c.atraso + 0.2)}"
												aria-hidden="true"
											>
												{#if formatoFoto === 'inteira'}
													<img class="foto-card-blur" src={c.foto} alt="" draggable="false" />
												{/if}
												<img class="foto-card-inteira" src={c.foto} alt="" draggable="false" />
											</span>
										{:else}
											<span class="coroa" style="animation-delay: {seg(c.atraso + 0.2)}">
												{#if c.voceVenceu && !calmo}
													<span class="selo-vitoria-anel" aria-hidden="true"></span>
													<span class="faisca-vitoria f1" aria-hidden="true"></span>
													<span class="faisca-vitoria f2" aria-hidden="true"></span>
													<span class="faisca-vitoria f3" aria-hidden="true"></span>
												{/if}
												<svg viewBox="0 0 104 92" width="104" height="92" aria-hidden="true">
													<path
														d={HASTES}
														fill="none"
														stroke="#c8902a"
														stroke-width="3"
														stroke-linecap="round"
														stroke-linejoin="round"
													/>
													<path d={FOLHAS} fill="url(#ouro-{uid})" />
													<circle cx="52" cy="82" r="3.5" fill="#f2c14e" />
												</svg>
												{#if c.membro}
													<span class="rosto">
														<Retrato
															membros={[{ nome: c.membro.nome, foto: c.foto }]}
															tamanho={46}
														/>
													</span>
												{/if}
											</span>
										{/if}
										<span class="vencedor">{c.nome}</span>
										<span class="dica">
											{@render iconeVirar()}{c.direto
												? c.membrosGrupo.length > 0
													? 'Integrantes'
													: 'Detalhes'
												: c.todosVenceram
													? 'Vencedores'
													: 'Indicados'}
										</span>
									</span>
								</span>

								<span class="face verso" aria-hidden={!virado}>
									<span class="brasao-verso"></span>
									{#if c.tituloTematico}
										<span class="categoria-tema-verso">{c.tituloTematico}</span>
									{/if}
									<span class="categoria-verso">{c.categoria}</span>
									{#if c.direto}
										<span class="selo-direto">Título direto</span>
										<span class="lista">
											<span class="linha venceu"
												>{@render estrela()}<span>{c.nomeTituloDireto}</span></span
											>
										</span>
										{#if c.membrosGrupo.length > 0}
											<span class="rotulo">Integrantes</span>
											<span class="lista">
												{#each c.membrosGrupo as m, j (j)}
													<span
														class="linha"
														class:voce={meuPessoaId !== null && m.pessoaId === meuPessoaId}
													>
														{@render estrela()}
														<span>{m.nome}</span>
													</span>
												{/each}
											</span>
										{:else}
											<span class="so-vencedor">Nesta categoria só o vencedor foi registrado.</span>
										{/if}
									{:else}
										<span class="rotulo"
											>{c.todosVenceram ? 'Vencedores (empate)' : 'Indicados'}</span
										>
										<span class="lista">
											{#each c.registros as r, j (j)}
												<span
													class="linha"
													class:venceu={r.venceu}
													class:voce={temPessoa(r, meuPessoaId)}
												>
													{@render estrela()}
													<span>
														{nomeDoRegistro(r)}{#if r.venceu}<span class="visualmente-oculto"
																>, vencedor</span
															>{/if}
													</span>
												</span>
											{/each}
										</span>
									{/if}
									<span class="dica dica-verso">{@render iconeVirar()}Voltar</span>
								</span>
							</span>
						</span>
					</button>
					<!-- Para leitores de tela, que leem o nome do botão e não o que está dentro dele. -->
					<span id="descricao-{uid}-{c.idDescricao}" hidden>{c.descricao}</span>
				</li>
			{/each}
		</ul>
	{/key}
</section>

<style>
	/* O palco dos resultados: moldura de galeria 3D reagindo ao Estúdio Visual. */
	.resultados {
		position: relative;
		overflow: hidden;
		width: 100%;
		max-width: 640px;
		margin-inline: auto;
		box-sizing: border-box;
		padding: 16px 13px 18px;
		border-radius: 18px;
		border: 1px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.28);
		border-top: 2px solid var(--hall-ouro-escuro, #5c3a0c);
		background: linear-gradient(180deg, var(--hall-fundo-2, #1d0d11), var(--hall-fundo-1, #14080b));
		box-shadow:
			0 26px 52px rgba(0, 0, 0, 0.54),
			0 0 calc(28px * var(--hall-bloom, 0.85)) rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.14),
			inset 0 1px 0 rgba(var(--hall-brilho-rgb, 255, 241, 184), 0.12);
		color: #f4eeee;
	}

	.faixa,
	.cards {
		position: relative;
		z-index: 1;
	}

	.fundo-tematico-resultados {
		position: absolute;
		inset: 0;
		z-index: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		opacity: 0.74;
		pointer-events: none;
		user-select: none;
	}

	.eyebrow-sw {
		margin: 0 0 2px;
		font-size: 10.5px;
		font-weight: 700;
		letter-spacing: 0.16em;
		text-transform: uppercase;
		color: var(--hall-brilho, #fff4d4);
		text-shadow: 0 0 12px rgba(var(--hall-acento-rgb, 255, 51, 75), 0.78);
	}

	.brasao-sw-faixa {
		margin-left: auto;
		width: 56px;
		height: 56px;
		object-fit: contain;
		flex: none;
		filter: drop-shadow(0 0 12px rgba(var(--hall-acento-rgb, 255, 51, 75), 0.72))
			drop-shadow(0 0 18px rgba(var(--hall-ouro-rgb, 255, 212, 71), 0.4));
	}

	.resultados.star-wars .brasao-verso {
		right: -8%;
		bottom: -6%;
		width: 72%;
		aspect-ratio: 1;
		background: url('/arte/awards/resistencia.webp') center / contain no-repeat;
		-webkit-mask: none;
		mask: none;
		opacity: 0.28;
		filter: drop-shadow(0 0 14px rgba(255, 51, 75, 0.45));
	}

	.resultados.star-wars .frente {
		box-shadow:
			0 12px 30px rgba(0, 0, 0, 0.58),
			0 0 20px rgba(var(--hall-acento-rgb, 56, 232, 255), 0.24);
	}

	.aguia-faixa.jedi {
		filter: drop-shadow(0 0 12px rgba(var(--hall-acento-rgb, 56, 232, 255), 0.65));
	}

	.defs {
		position: absolute;
	}

	.faixa {
		position: relative;
		display: flex;
		align-items: center;
		gap: 12px;
		margin: 2px 4px 14px;
	}

	/* Chega do alto à direita e pousa ao lado do título (para onde a águia olha é a esquerda). */
	.aguia-faixa {
		flex: none;
		width: 64px;
		height: auto;
		animation: pousar 0.8s cubic-bezier(0.2, 0.8, 0.3, 1) 0.3s both;
	}

	@keyframes pousar {
		0% {
			opacity: 0;
			transform: translate(46px, -40px) rotate(10deg) scale(0.7);
		}
		35% {
			opacity: 1;
		}
		75% {
			transform: translate(-2px, 3px) rotate(-2deg);
		}
	}

	/* Caem por cima dos cards e somem antes do fim da faixa: nada sai do palco. */
	.pena-faixa {
		position: absolute;
		top: 34px;
		z-index: 2;
		width: 11px;
		height: auto;
		max-width: none;
		opacity: 0;
		pointer-events: none;
		animation: pena-cai 2.2s ease-in both;
	}

	@keyframes pena-cai {
		0% {
			opacity: 0;
			transform: translate(0, 0) rotate(0deg);
		}
		15% {
			opacity: 0.9;
		}
		100% {
			opacity: 0;
			transform: translate(var(--deriva), 130px) rotate(var(--giro));
		}
	}

	.titulo {
		margin: 0;
		font-family: var(--fonte-titulo);
		font-weight: 700;
		font-size: 26px;
		line-height: 1.1;
	}

	.sub {
		margin: 2px 0 0;
		font-size: 13px;
		color: #cbb5b8;
	}

	.contagem {
		font-variant-numeric: tabular-nums;
	}

	.cards {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 12px;
	}

	.lugar {
		min-height: 212px;
		animation: distribuir 0.52s var(--ease-saida) both;
	}

	/* Quando sobra um, o último fica no meio. */
	.lugar.sozinho {
		grid-column: 1 / -1;
		justify-self: center;
		width: calc(50% - 6px);
	}

	@media (max-width: 340px) {
		.cards {
			grid-template-columns: minmax(0, 1fr);
		}

		.lugar.sozinho {
			width: 100%;
		}
	}

	.card {
		display: block;
		width: 100%;
		height: 100%;
		padding: 0;
		border: 0;
		border-radius: 18px;
		background: transparent;
		color: #f4eeee;
		font: inherit;
		text-align: center;
		perspective: var(--hall-perspectiva, 960px);
		cursor: pointer;
		touch-action: manipulation;
		transition: transform 180ms var(--hall-ease, var(--ease-saida));
	}

	@media (hover: hover) and (pointer: fine) {
		.card:hover {
			transform: translateY(-5px);
		}
	}

	.card:active {
		transform: scale(0.98);
		transition-duration: var(--dur-toque);
	}

	.card:focus-visible {
		outline: 3px solid var(--hall-ouro, #f2c14e);
		outline-offset: 3px;
	}

	/* Inclinação 3D separada do flip 180° para não competir com o giro do verso. */
	.inclinacao {
		display: block;
		height: 100%;
		transform-style: preserve-3d;
		transform: rotateX(var(--tilt-rx, 0deg)) rotateY(var(--tilt-ry, 0deg));
		transition: transform var(--tilt-dur, 320ms) var(--hall-ease, var(--ease-saida));
	}

	/* As duas faces ocupam a mesma célula: o card tem a altura da face mais alta. */
	.giro {
		display: grid;
		height: 100%;
		transform-style: preserve-3d;
		transition: transform calc(0.62s / var(--hall-velocidade, 1))
			var(--hall-ease, var(--ease-saida));
	}

	.virado .giro {
		transform: rotateY(180deg);
	}

	.face {
		grid-area: 1 / 1;
		position: relative;
		box-sizing: border-box;
		border-radius: 18px;
		overflow: hidden;
		-webkit-backface-visibility: hidden;
		backface-visibility: hidden;
	}

	/* ---- Frente ---- */
	.frente {
		display: flex;
		padding: 1.5px;
		transform-style: preserve-3d;
		background: linear-gradient(
			145deg,
			rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.45),
			rgba(var(--hall-fundo-2-rgb, 59, 30, 37), 0.9) 48%,
			rgba(var(--hall-acento-rgb, 239, 90, 102), 0.28)
		);
		box-shadow: 0 14px 30px rgba(0, 0, 0, 0.42);
	}

	/* A luz dourada da borda fica pronta, mas só anima no hover/foco ou no card pessoal
	   (evita 10+ repaints contínuos em 60fps no celular). */
	.luz {
		position: absolute;
		left: 50%;
		top: 50%;
		width: 200%;
		aspect-ratio: 1;
		margin: -100% 0 0 -100%;
		background: conic-gradient(
			from 0deg,
			rgba(var(--hall-ouro-rgb, 242, 193, 78), 0) 0deg,
			rgba(var(--hall-ouro-rgb, 242, 193, 78), 0) 220deg,
			var(--hall-ouro-escuro, #7a4f10) 270deg,
			var(--hall-ouro, #f2c14e) 316deg,
			var(--hall-brilho, #fff1b8) 342deg,
			rgba(var(--hall-ouro-rgb, 242, 193, 78), 0) 360deg
		);
		animation: girar calc(4.2s / var(--hall-vel-luzes, 1)) linear infinite;
		animation-play-state: paused;
	}

	.card.meu-destaque:not(.virado) .luz,
	.card:not(.virado):focus-visible .luz {
		animation-play-state: running;
	}

	@media (hover: hover) {
		.card:not(.virado):hover .luz {
			animation-play-state: running;
		}
	}

	.card.virado .luz {
		animation-play-state: paused;
	}

	.selo-aguia {
		position: absolute;
		top: 7px;
		right: 7px;
		width: 26px;
		height: 26px;
		object-fit: contain;
		opacity: 0.9;
		pointer-events: none;
		filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.5));
	}

	.selo-voce {
		position: relative;
		padding: 2px 8px;
		border-radius: 999px;
		border: 1px solid rgba(255, 241, 184, 0.35);
		background: rgba(255, 241, 184, 0.1);
		color: #f4eeee;
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.02em;
		line-height: 1.3;
	}

	.selo-voce.venceu {
		border-color: rgba(242, 193, 78, 0.7);
		background: rgba(242, 193, 78, 0.2);
		color: #fff1b8;
	}

	.miolo {
		position: relative;
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: space-between;
		gap: 6px;
		box-sizing: border-box;
		padding: 12px 10px 10px;
		border-radius: 16.5px;
		transform-style: preserve-3d;
		background: radial-gradient(
			120% 78% at 50% 38%,
			var(--hall-fundo-2, #3a161d) 0%,
			var(--hall-fundo-1, #1d0d11) 66%,
			color-mix(in srgb, var(--hall-fundo-1, #160a0d) 82%, #000000) 100%
		);
	}

	.fundo-miolo {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		overflow: hidden;
		pointer-events: none;
	}

	.varredura {
		position: absolute;
		inset: 0;
		background: linear-gradient(
			105deg,
			rgba(var(--hall-brilho-rgb, 255, 241, 184), 0) 30%,
			rgba(var(--hall-brilho-rgb, 255, 241, 184), calc(0.22 * var(--hall-reflexo, 1))) 50%,
			rgba(var(--hall-brilho-rgb, 255, 241, 184), 0) 70%
		);
		transform: translateX(120%);
		animation: varrer 1.2s ease-in-out both;
		pointer-events: none;
	}

	/* Foil holográfico prismático que reage ao ângulo 3D do ponteiro sobre o card. */
	.foil-holo {
		position: absolute;
		inset: -30%;
		pointer-events: none;
		opacity: calc(var(--tilt-ativo, 0) * 0.34 * var(--hall-reflexo, 1));
		mix-blend-mode: color-dodge;
		background: conic-gradient(
			from 120deg at var(--brilho-x, 50%) var(--brilho-y, 40%),
			rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.65),
			rgba(var(--hall-acento-rgb, 239, 90, 102), 0.55),
			rgba(var(--hall-brilho-rgb, 255, 241, 184), 0.7),
			rgba(var(--hall-recorte-rgb, 255, 158, 107), 0.5),
			rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.65)
		);
		transition: opacity 220ms var(--ease-saida);
	}

	/* Reflexo especular dourado acompanhando o ponteiro sobre o card (Cards com Holofote). */
	.brilho-cursor {
		position: absolute;
		inset: 0;
		pointer-events: none;
		opacity: calc(var(--tilt-ativo, 0) * var(--hall-reflexo, 1));
		background: radial-gradient(
			circle 138px at var(--brilho-x, 50%) var(--brilho-y, 40%),
			rgba(var(--hall-brilho-rgb, 255, 241, 184), 0.24),
			rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.09) 48%,
			transparent 74%
		);
		transition: opacity 200ms var(--ease-saida);
	}

	.categoria {
		position: relative;
		min-height: 33px;
		display: flex;
		align-items: center;
		font-size: 13px;
		font-weight: 700;
		line-height: 1.25;
		color: var(--hall-ouro, #f2c14e);
		overflow-wrap: anywhere;
		transform: translateZ(calc(12px * var(--hall-profundidade, 1) * var(--tilt-ativo, 0)));
		transition: transform 200ms var(--ease-saida);
	}

	.selo-contexto {
		position: relative;
		margin-top: -3px;
		padding: 1.5px 8px;
		border-radius: 999px;
		border: 1px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.36);
		background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.12);
		color: var(--hall-brilho, #fff1b8);
		font-size: 10.5px;
		font-weight: 700;
		letter-spacing: 0.04em;
		line-height: 1.3;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.coroa {
		position: relative;
		flex: none;
		width: 104px;
		height: 92px;
		scale: var(--tilt-escala, 1);
		transform: translateZ(calc(26px * var(--hall-profundidade, 1) * var(--tilt-ativo, 0)));
		animation: brotar 0.56s var(--hall-ease, var(--ease-saida)) both;
		transition:
			scale 220ms var(--ease-saida),
			transform 200ms var(--ease-saida);
	}

	/* Moldura de foto inteira (sem corte em círculo) para retratos detalhados/pôsteres. */
	.moldura-foto-card {
		position: relative;
		display: block;
		width: 100%;
		height: 232px;
		border-radius: 11px;
		overflow: hidden;
		border: 1.5px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.5);
		background: #0a0407;
		box-shadow:
			0 10px 24px rgba(0, 0, 0, 0.52),
			inset 0 0 0 1px rgba(255, 255, 255, 0.08);
		transform: translateZ(calc(22px * var(--hall-profundidade, 1) * var(--tilt-ativo, 0)));
		animation: brotar 0.56s var(--hall-ease, var(--ease-saida)) both;
		transition: transform 200ms var(--ease-saida);
	}

	.foto-card-blur {
		position: absolute;
		inset: -12px;
		width: calc(100% + 24px);
		height: calc(100% + 24px);
		object-fit: cover;
		filter: blur(14px) brightness(0.42) saturate(1.15);
		pointer-events: none;
	}

	.foto-card-inteira {
		position: relative;
		z-index: 1;
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}

	.moldura-foto-card.preencher .foto-card-inteira {
		object-fit: cover;
		object-position: center 18%;
	}

	/* Halo giratório sutil e faíscas para o card em que a pessoa logada venceu. */
	.selo-vitoria-anel {
		position: absolute;
		left: 52px;
		top: 46px;
		width: 84px;
		height: 84px;
		margin: -42px 0 0 -42px;
		border-radius: 50%;
		border: 1px dashed rgba(255, 241, 184, 0.34);
		pointer-events: none;
		animation: girar 18s linear infinite;
	}

	.faisca-vitoria {
		position: absolute;
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: radial-gradient(circle, #fff8d6 0%, #f2c14e 65%, transparent 100%);
		opacity: 0;
		pointer-events: none;
		animation: cintilar-card 2.6s ease-in-out infinite;
	}

	.faisca-vitoria.f1 {
		left: 6px;
		top: 14px;
		animation-delay: 0.2s;
	}

	.faisca-vitoria.f2 {
		right: 6px;
		top: 22px;
		animation-delay: 1.1s;
	}

	.faisca-vitoria.f3 {
		right: 16px;
		bottom: 8px;
		animation-delay: 1.9s;
	}

	.coroa svg {
		display: block;
	}

	/* O retrato no meio da coroa (o centro do círculo das folhas, em 52, 46). */
	.rosto {
		position: absolute;
		left: 52px;
		top: 46px;
		display: flex;
		transform: translate(-50%, -50%);
	}

	.vencedor {
		position: relative;
		font-family: var(--fonte-titulo);
		font-weight: 700;
		font-size: 16px;
		line-height: 1.2;
		overflow-wrap: anywhere;
		transform: translateZ(calc(20px * var(--hall-profundidade, 1) * var(--tilt-ativo, 0)));
		transition: transform 200ms var(--ease-saida);
	}

	.dica {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 5px;
		font-size: 12px;
		font-weight: 600;
		color: #cbb5b8;
	}

	.dica svg,
	.linha svg {
		flex: none;
		width: 14px;
		height: 14px;
	}

	/* ---- Verso ---- */
	.verso {
		transform: rotateY(180deg);
		display: flex;
		flex-direction: column;
		padding: 12px 11px 10px;
		border: 1.5px solid var(--hall-ouro-medio, #c8902a);
		background:
			repeating-linear-gradient(
				45deg,
				rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.06) 0 1.5px,
				rgba(var(--hall-ouro-rgb, 242, 193, 78), 0) 1.5px 12px
			),
			repeating-linear-gradient(
				-45deg,
				rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.06) 0 1.5px,
				rgba(var(--hall-ouro-rgb, 242, 193, 78), 0) 1.5px 12px
			),
			linear-gradient(180deg, var(--hall-fundo-2, #1d0d11), var(--hall-fundo-1, #14080b));
		text-align: left;
	}

	/* O brasão dos Eagles (a cabeça da águia) em ouro, apagado, no canto do verso. */
	.brasao-verso {
		position: absolute;
		z-index: -1;
		right: -16%;
		bottom: -12%;
		width: 76%;
		aspect-ratio: 742 / 779;
		background: linear-gradient(
			135deg,
			var(--hall-brilho, #fff1b8),
			var(--hall-ouro, #f2c14e) 35%,
			var(--hall-ouro-medio, #c8902a) 72%,
			var(--hall-ouro-escuro, #7a4f10)
		);
		-webkit-mask: url('/arte/aguia-marca-dagua.svg') center / contain no-repeat;
		mask: url('/arte/aguia-marca-dagua.svg') center / contain no-repeat;
		opacity: 0.18;
		pointer-events: none;
	}

	/* O título temático, pequeno, acima do nome da categoria (frente e verso). */
	.categoria-tema,
	.categoria-tema-verso {
		position: relative;
		font-size: 11px;
		font-weight: 600;
		font-style: italic;
		line-height: 1.25;
		color: var(--hall-brilho, #fff1b8);
		overflow-wrap: anywhere;
	}

	.categoria-tema {
		margin-bottom: -6px;
		transform: translateZ(calc(12px * var(--hall-profundidade, 1) * var(--tilt-ativo, 0)));
		transition: transform 200ms var(--ease-saida);
	}

	.categoria-verso {
		font-size: 13px;
		font-weight: 700;
		line-height: 1.25;
		color: var(--hall-ouro, #f2c14e);
		overflow-wrap: anywhere;
	}

	.rotulo {
		margin-top: 10px;
		font-size: 12px;
		font-weight: 600;
		color: #cbb5b8;
	}

	.selo-direto {
		align-self: flex-start;
		margin-top: 8px;
		padding: 2px 8px;
		border-radius: 999px;
		border: 1px solid rgba(242, 193, 78, 0.45);
		background: rgba(242, 193, 78, 0.14);
		color: #fff1b8;
		font-size: 11px;
		font-weight: 700;
	}

	.so-vencedor {
		margin-top: 10px;
		font-size: 13px;
		line-height: 1.35;
		color: #cbb5b8;
	}

	.lista {
		margin-top: 6px;
		display: flex;
		flex-direction: column;
		gap: 5px;
	}

	.linha {
		display: flex;
		align-items: flex-start;
		gap: 6px;
		font-size: 13px;
		font-weight: 500;
		line-height: 1.25;
		color: #cbb5b8;
		overflow-wrap: anywhere;
	}

	.linha.voce:not(.venceu) {
		color: #f4eeee;
		font-weight: 600;
	}

	.linha svg {
		margin-top: 1px;
		visibility: hidden;
	}

	.linha.venceu {
		font-weight: 700;
		color: #f2c14e;
	}

	.linha.venceu svg {
		visibility: visible;
	}

	.dica-verso {
		justify-content: flex-start;
		margin-top: auto;
		padding-top: 10px;
	}

	@keyframes distribuir {
		from {
			opacity: 0;
			transform: translateY(28px) scale(0.95);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@keyframes varrer {
		from {
			transform: translateX(-120%);
		}
	}

	@keyframes girar {
		to {
			transform: rotate(360deg);
		}
	}

	@keyframes brotar {
		from {
			opacity: 0;
			transform: scale(0.76);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@keyframes cintilar-card {
		0%,
		100% {
			opacity: 0;
			transform: scale(0.4);
		}
		50% {
			opacity: 0.95;
			transform: scale(1.15);
		}
	}

	/* Movimento reduzido: tudo já no lugar, e o card vira sem girar. */
	.calmo
		:is(
			.aguia-faixa,
			.pena-faixa,
			.lugar,
			.luz,
			.varredura,
			.coroa,
			.selo-vitoria-anel,
			.faisca-vitoria
		) {
		animation: none;
	}

	.calmo .giro,
	.calmo .inclinacao,
	.calmo .brilho-cursor {
		transition: none;
		transform: none;
	}

	@media (prefers-reduced-motion: reduce) {
		:is(
			.aguia-faixa,
			.pena-faixa,
			.lugar,
			.luz,
			.varredura,
			.coroa,
			.selo-vitoria-anel,
			.faisca-vitoria
		) {
			animation: none;
		}

		.giro,
		.inclinacao,
		.brilho-cursor {
			transition: none;
			transform: none;
		}
	}
</style>
