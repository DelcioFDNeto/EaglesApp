<script lang="ts">
	import { buscarFotoUrl, type CargoPessoa } from '$lib/api';
	import { ARTE } from '$ui/arte';
	import { ATRIBUTOS, ROTULO_LATERALIDADE, type Lateralidade } from '$shared/atributos';
	import { TALENTOS, rotuloDe } from '$shared/cadastro';
	import { ICONES } from './icones';
	import type { Ficha } from './estado';
	import { idadeDa } from './estado';

	/**
	 * O cartão da pessoa nos Eagles, como carta de jogador, montado ao vivo
	 * enquanto ela responde.
	 *
	 * Movimento: cada informação SURGE quando é preenchida pela primeira vez.
	 * As barras da autoavaliação NÃO animam enquanto se preenche: quem arrasta o
	 * controle precisa ver a barra acompanhar o dedo na hora. Só com `revelar`
	 * (a tela final) elas enchem de zero até a nota, uma vez.
	 *
	 * Sem nota geral: a autoavaliação não é nota oficial (regra C-07).
	 * `semDraft`: só nome e idade (menor de 18, que não preenche o Draft).
	 *
	 * `contexto="perfil"`: a carta pronta, no topo do Perfil, só para ver. Nada
	 * surge animado; sem autoavaliação, os eixos somem (a nota oficial já está
	 * logo abaixo, no Draft); e nada de recado de quem ainda está preenchendo.
	 */
	let {
		ficha,
		compacto = false,
		revelar = false,
		semDraft = false,
		contexto = 'cadastro',
		premio = null,
		cargos = []
	}: {
		ficha: Ficha;
		compacto?: boolean;
		revelar?: boolean;
		semDraft?: boolean;
		contexto?: 'cadastro' | 'perfil';
		/** O prêmio mais recente do Eagles Awards, num selo dourado (só no Perfil, por ora). */
		premio?: { categoria: string; ano: number } | null;
		/** Cargos ativos na equipe (ex.: Líder, Conselheiro). */
		cargos?: CargoPessoa[];
	} = $props();

	const noPerfil = $derived(contexto === 'perfil');

	const ESTRELA = 'M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z';

	const idade = $derived(idadeDa(ficha));
	const iniciais = $derived(
		ficha.nome
			.trim()
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((p) => p[0]!.toUpperCase())
			.join('')
	);
	const primeiroNome = $derived(ficha.nome.trim().split(/\s+/)[0] ?? '');
	const regiao = $derived(
		ficha.regiao ? [ficha.regiao.bairro, ficha.regiao.cidade].filter(Boolean).join(', ') : ''
	);
	const temAuto = $derived(Object.values(ficha.auto).some((n) => n !== null));
	const talentosVisiveis = $derived(ficha.talentos.slice(0, 3));

	let fotoResolvida = $state<string | null>(null);
	let fotoFalhou = $state(false);

	$effect(() => {
		// A foto anexada no cadastro (data URL) vem antes da foto do perfil.
		const origem = ficha.foto?.trim() || ficha.fotoUrl?.trim() || '';
		fotoFalhou = false;
		if (!origem) {
			fotoResolvida = null;
			return;
		}
		if (!origem.startsWith('/api/')) {
			fotoResolvida = origem;
			return;
		}
		let cancelado = false;
		fotoResolvida = null;
		void buscarFotoUrl(origem).then((url) => {
			if (!cancelado) fotoResolvida = url;
		});
		return () => {
			cancelado = true;
		};
	});
</script>

<article
	class="cartao"
	class:compacto
	class:revelar
	class:parado={noPerfil}
	aria-label={noPerfil ? 'Seu cartão Eagles' : 'Prévia do seu cartão Eagles'}
>
	{#if !compacto}
		<header class="faixa">
			<img
				class="emblema"
				src={ARTE.emblema.src}
				alt=""
				width={ARTE.emblema.largura}
				height={ARTE.emblema.altura}
				decoding="async"
			/>
			<span class="time">Eagles</span>
			{#if ficha.tamanhoCamiseta}
				<span class="camiseta surgir" title="Tamanho de camiseta">{ficha.tamanhoCamiseta}</span>
			{/if}
		</header>
	{/if}

	<div class="corpo">
		<img
			class="marca-dagua"
			src="/arte/aguia-marca-dagua.svg"
			alt=""
			width="742"
			height="779"
			aria-hidden="true"
		/>

		<div class="identidade">
			<span class="anel" class:vazio={!iniciais && !fotoResolvida}>
				{#if fotoResolvida && !fotoFalhou}
					<img
						src={fotoResolvida}
						alt={`Foto de ${ficha.nome}`}
						class="avatar foto-perfil"
						onerror={() => {
							fotoFalhou = true;
						}}
					/>
				{:else}
					<span class="avatar" aria-hidden="true">
						{#if iniciais}<span class="surgir">{iniciais}</span>{/if}
					</span>
				{/if}
			</span>
			<div class="nome-bloco">
				<strong class:placeholder={!ficha.nome.trim()}>
					{ficha.nome.trim() || 'Seu nome aqui'}
				</strong>
				{#if ficha.apelido.trim()}
					<span class="apelido surgir">“{ficha.apelido.trim()}”</span>
				{/if}
				{#if compacto}
					<span class="linha-compacta">
						{#if idade !== null}<span class="surgir">{idade} anos</span>{/if}
						{#if regiao}<span class="surgir">{ficha.regiao?.bairro ?? ficha.regiao?.cidade}</span
							>{/if}
					</span>
				{/if}
			</div>
		</div>

		{#if !compacto && (idade !== null || regiao || premio || cargos.length > 0)}
			<div class="selos">
				{#each cargos as c (c.chave)}
					<span class={`selo selo-cargo selo-cargo-${c.chave} surgir`}>{c.nome}</span>
				{/each}
				{#if premio}
					<span class="selo selo-premio surgir">
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d={ESTRELA} /></svg>
						<span class="visualmente-oculto">Eagles Awards: </span>{premio.categoria}
						{premio.ano}
					</span>
				{/if}
				{#if idade !== null}<span class="selo surgir">{idade} anos</span>{/if}
				{#if regiao}
					<span class="selo surgir">
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONES.pino} /></svg>
						{regiao}
					</span>
				{/if}
			</div>
		{/if}

		{#if !compacto && !semDraft && talentosVisiveis.length > 0}
			<ul class="talentos" aria-label="Talentos">
				{#each talentosVisiveis as t (t)}
					<li class="surgir">
						{#if ICONES[t]}<svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONES[t]} /></svg
							>{/if}
						{rotuloDe(TALENTOS, t)}
					</li>
				{/each}
				{#if ficha.talentos.length > 3}<li class="mais">+{ficha.talentos.length - 3}</li>{/if}
			</ul>
		{/if}

		{#if !semDraft && (temAuto || (!compacto && !noPerfil))}
			<dl class="eixos" class:apagado={!temAuto}>
				{#each ATRIBUTOS as a, i (a.chave)}
					{@const nota = ficha.auto[a.chave]}
					<div class="eixo" style="--i: {i}">
						<dt title={a.rotulo}>
							<span aria-hidden="true">{a.sigla}</span><span class="visualmente-oculto"
								>{a.rotulo}</span
							>
						</dt>
						<dd>
							<span class="trilho" aria-hidden="true">
								<span class="barra" style="transform: scaleX({(nota ?? 0) / 10})"></span>
							</span>
							<span class="nota">{nota ?? '–'}</span>
						</dd>
					</div>
				{/each}
			</dl>
			{#if !compacto}
				<p class="legenda">
					{#if noPerfil}
						Autoavaliação do cadastro. A nota oficial fica no Draft.
					{:else}
						{temAuto ? 'Autoavaliação. A liderança confere depois.' : 'Seus pontos aparecem aqui.'}
					{/if}
				</p>
			{/if}
		{/if}

		{#if !compacto && !semDraft && (ficha.alturaCm || ficha.lateralidade)}
			<p class="medidas surgir">
				{#if ficha.alturaCm}<span>{ficha.alturaCm} cm</span>{/if}
				{#if ficha.lateralidade}<span
						>{ROTULO_LATERALIDADE[ficha.lateralidade as Lateralidade] ?? ficha.lateralidade}</span
					>{/if}
			</p>
		{/if}

		{#if !compacto && !semDraft && !revelar && !noPerfil && primeiroNome && !temAuto && talentosVisiveis.length === 0}
			<p class="legenda surgir">Que bom ter você aqui, {primeiroNome}! O cartão vai se montando.</p>
		{/if}
	</div>
</article>

<style>
	.cartao {
		position: relative;
		width: 100%;
		max-width: 340px;
		border: 1px solid rgb(239 90 102 / 0.35);
		border-radius: 20px;
		background: linear-gradient(165deg, #2c0f17 0%, #1d0d11 52%, #160a0d 100%);
		box-shadow:
			inset 0 1px 0 rgb(244 238 238 / 0.06),
			0 18px 40px -18px rgb(0 0 0 / 0.8);
		overflow: hidden;
		color: #f4eeee;
	}

	/* --- Faixa do time ------------------------------------------------------ */
	.faixa {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		padding: 10px var(--esp-4);
		background: linear-gradient(90deg, #a91825, #c8202f);
		color: #ffffff;
	}

	.emblema {
		width: 28px;
		height: auto;
		filter: drop-shadow(0 1px 2px rgb(0 0 0 / 0.35));
	}

	.time {
		font-family: var(--fonte-titulo);
		font-size: var(--texto-base);
		font-weight: 800;
		letter-spacing: -0.01em;
	}

	.camiseta {
		margin-left: auto;
		min-width: 30px;
		padding: 2px 8px;
		border-radius: 8px;
		background: rgb(0 0 0 / 0.22);
		font-family: var(--fonte-titulo);
		font-size: var(--texto-sm);
		font-weight: 800;
		text-align: center;
	}

	/* --- Corpo -------------------------------------------------------------- */
	.corpo {
		position: relative;
		/* Cartão baixo (menor de idade): a marca-d'água não sobe para a faixa. */
		overflow: hidden;
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-4);
	}

	.marca-dagua {
		position: absolute;
		right: -46px;
		bottom: -56px;
		width: 210px;
		height: auto;
		opacity: 0.09;
		pointer-events: none;
	}

	.identidade {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-width: 0;
	}

	.anel {
		flex: none;
		display: block;
		box-sizing: border-box;
		width: 64px;
		height: 64px;
		padding: 3px;
		border-radius: var(--raio-cheio);
		overflow: hidden;
		background: linear-gradient(140deg, #ef5a66, #a91825 60%, #580f20);
	}

	.anel.vazio {
		background: none;
		border: 2px dashed rgb(244 238 238 / 0.28);
	}

	.avatar {
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		border-radius: var(--raio-cheio);
		background: #1d0d11;
		color: #ef5a66;
		font-family: var(--fonte-titulo);
		font-size: var(--texto-xl);
		font-weight: 800;
	}

	.foto-perfil {
		display: block;
		width: 100%;
		height: 100%;
		min-width: 0;
		min-height: 0;
		object-fit: cover;
		object-position: center 25%;
	}

	.nome-bloco {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.nome-bloco strong {
		font-family: var(--fonte-titulo);
		font-size: var(--texto-xl);
		font-weight: 800;
		line-height: 1.15;
		letter-spacing: -0.02em;
		overflow-wrap: anywhere;
	}

	.placeholder {
		color: rgb(244 238 238 / 0.7);
		font-weight: 600;
	}

	.apelido {
		font-size: var(--texto-sm);
		color: #cbb5b8;
	}

	/* Idade e bairro em selos separados (nada de "A · B · C"). */
	.selos {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.selo {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-width: 0;
		padding: 3px 10px;
		border-radius: var(--raio-cheio);
		background: rgb(244 238 238 / 0.07);
		font-size: var(--texto-xs);
		font-weight: 600;
		color: #e4d8d8;
		overflow-wrap: anywhere;
	}

	.selo svg,
	.talentos svg {
		flex: none;
		width: 13px;
		height: 13px;
		fill: none;
		stroke: #ef5a66;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	/* O prêmio do Eagles Awards: o mesmo selo, em ouro. */
	.selo-premio {
		background: linear-gradient(100deg, rgb(242 193 78 / 0.22), rgb(200 144 42 / 0.14));
		box-shadow: inset 0 0 0 1px rgb(242 193 78 / 0.45);
		color: #f2c14e;
	}

	.selo-premio svg {
		fill: #f2c14e;
		stroke: none;
	}

	/* Cargos ativos na equipe (Líder, Conselheiro, personalizados). */
	.selo-cargo {
		background: rgb(244 238 238 / 0.12);
		box-shadow: inset 0 0 0 1px rgb(244 238 238 / 0.28);
		color: #f8f2f2;
	}

	.selo-cargo-lider {
		background: linear-gradient(100deg, #c8202f, #a91825);
		box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.24);
		color: #ffffff;
	}

	.selo-cargo-conselheiro {
		background: rgb(239 90 102 / 0.18);
		box-shadow: inset 0 0 0 1px rgb(239 90 102 / 0.5);
		color: #ffd8dc;
	}

	.talentos {
		position: relative;
		list-style: none;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.talentos li {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 3px 10px;
		border-radius: var(--raio-cheio);
		border: 1px solid rgb(239 90 102 / 0.35);
		font-size: var(--texto-xs);
		font-weight: 600;
	}

	.talentos .mais {
		border-style: dashed;
		color: #cbb5b8;
	}

	/* --- Atributos (FIS, BIB, MEN, MOT) ------------------------------------- */
	.eixos {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 7px;
		margin: 0;
		padding-top: var(--esp-3);
		border-top: 1px solid rgb(244 238 238 / 0.08);
	}

	.eixos.apagado {
		opacity: 0.8;
	}

	.eixo {
		display: grid;
		grid-template-columns: 34px 1fr;
		align-items: center;
		gap: var(--esp-2);
	}

	dt {
		font-family: var(--fonte-titulo);
		font-size: var(--texto-xs);
		font-weight: 800;
		letter-spacing: 0.06em;
		color: #cbb5b8;
	}

	dd {
		margin: 0;
		display: grid;
		grid-template-columns: 1fr 22px;
		align-items: center;
		gap: var(--esp-2);
	}

	.trilho {
		display: block;
		height: 8px;
		border-radius: var(--raio-cheio);
		background: rgb(244 238 238 / 0.08);
		overflow: hidden;
	}

	/* scaleX em vez de largura: não recalcula o layout a cada passo do controle. */
	.barra {
		display: block;
		height: 100%;
		border-radius: var(--raio-cheio);
		background: linear-gradient(90deg, #a91825, #ef5a66);
		transform-origin: left center;
	}

	/* Tela final: as barras enchem de zero até a nota, uma vez, em cascata. */
	.revelar .barra {
		animation: encher 700ms var(--ease-saida) both;
		animation-delay: calc(900ms + var(--i) * 80ms);
	}

	@keyframes encher {
		from {
			transform: scaleX(0);
		}
	}

	.nota {
		font-family: var(--fonte-titulo);
		font-size: var(--texto-sm);
		font-weight: 800;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	.legenda,
	.medidas {
		position: relative;
		font-size: var(--texto-xs);
		color: #cbb5b8;
	}

	.medidas {
		display: flex;
		gap: var(--esp-3);
	}

	/* --- Compacto: a faixa do topo da tela no celular ----------------------- */
	.compacto {
		max-width: none;
		border-radius: var(--raio-lg);
		box-shadow: none;
	}

	.compacto .corpo {
		flex-direction: row;
		align-items: center;
		gap: var(--esp-4);
		padding: var(--esp-2) var(--esp-3);
	}

	.compacto .marca-dagua {
		display: none;
	}

	.compacto .anel {
		width: 42px;
		height: 42px;
		padding: 2px;
	}

	.compacto .avatar {
		font-size: var(--texto-sm);
	}

	.compacto .identidade {
		flex: 1;
	}

	.compacto .nome-bloco strong {
		font-size: var(--texto-base);
	}

	.linha-compacta {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--esp-2);
		font-size: var(--texto-sm);
		color: #cbb5b8;
	}

	.compacto .eixos {
		width: 96px;
		gap: 3px;
		padding-top: 0;
		border-top: 0;
	}

	.compacto .eixo {
		grid-template-columns: 1fr;
	}

	.compacto dt,
	.compacto .nota {
		display: none;
	}

	.compacto dd {
		grid-template-columns: 1fr;
	}

	.compacto .trilho {
		height: 5px;
	}

	/* No Perfil a carta já chega pronta: nada surge. */
	.parado .surgir {
		animation: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.revelar .barra {
			animation: none;
		}
	}
</style>
