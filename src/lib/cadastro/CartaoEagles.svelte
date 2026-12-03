<script lang="ts">
	import { buscarFotoUrl } from '$lib/api';
	import { ATRIBUTOS } from '$shared/atributos';
	import { TALENTOS, rotuloDe } from '$shared/cadastro';
	import type { Ficha } from './estado';
	import { idadeDa } from './estado';

	/**
	 * O cartão da pessoa nos Eagles, montado ao vivo enquanto ela responde.
	 *
	 * Movimento (skill animate): cada informação SURGE quando é preenchida pela
	 * primeira vez (220 ms, só opacidade e deslocamento). As barras da
	 * autoavaliação NÃO animam: quem arrasta o controle precisa ver a barra
	 * acompanhar o dedo na hora.
	 */
	let { ficha, compacto = false }: { ficha: Ficha; compacto?: boolean } = $props();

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
		ficha.regiao ? [ficha.regiao.bairro, ficha.regiao.cidade].filter(Boolean).join(' · ') : ''
	);
	// Uma frase só: com pedaços separados, a quebra de linha deixava um "·" solto.
	const linha = $derived(
		[idade !== null ? `${idade} anos` : '', regiao].filter(Boolean).join(' · ')
	);
	const temAuto = $derived(Object.values(ficha.auto).some((n) => n !== null));
	const talentosVisiveis = $derived(ficha.talentos.slice(0, 3));

	let fotoResolvida = $state<string | null>(null);
	let fotoFalhou = $state(false);

	$effect(() => {
		const origem = ficha.fotoUrl?.trim() ?? '';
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

<article class="cartao" class:compacto aria-label="Prévia do seu cartão Eagles">
	<header class="faixa">
		<img src="/marca-96.png" alt="" width="22" height="22" />
		<span>EAGLES</span>
		{#if ficha.tamanhoCamiseta}<span class="camiseta surgir">{ficha.tamanhoCamiseta}</span>{/if}
	</header>

	<div class="corpo">
		<div class="identidade">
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
				<span class="avatar" class:vazio={!iniciais} aria-hidden="true">
					{#if iniciais}<span class="surgir">{iniciais}</span>{/if}
				</span>
			{/if}
			<div class="nome-bloco">
				<strong class:placeholder={!ficha.nome.trim()}>
					{ficha.nome.trim() || 'Seu nome aqui'}
				</strong>
				{#if ficha.apelido.trim()}
					<span class="apelido-cartao surgir">{ficha.apelido.trim()}</span>
				{/if}
				<span class="linha">
					{#if linha}<span class="surgir">{linha}</span>{/if}
				</span>
			</div>
		</div>

		{#if !compacto && talentosVisiveis.length > 0}
			<ul class="talentos surgir" aria-label="Talentos">
				{#each talentosVisiveis as t (t)}
					<li class="surgir">{rotuloDe(TALENTOS, t)}</li>
				{/each}
				{#if ficha.talentos.length > 3}<li class="mais">+{ficha.talentos.length - 3}</li>{/if}
			</ul>
		{/if}

		{#if temAuto || !compacto}
			<dl class="eixos" class:apagado={!temAuto}>
				{#each ATRIBUTOS as a (a.chave)}
					{@const nota = ficha.auto[a.chave]}
					<div class="eixo">
						<dt title={a.rotulo}>{a.sigla}</dt>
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
					{temAuto
						? 'Sua autoavaliação. A liderança confere depois.'
						: 'Seus pontos aparecem aqui.'}
				</p>
			{/if}
		{/if}

		{#if !compacto && (ficha.alturaCm || ficha.lateralidade)}
			<p class="extras surgir">
				{[ficha.alturaCm ? `${ficha.alturaCm} cm` : '', ficha.lateralidade ?? '']
					.filter(Boolean)
					.join(' · ')}
			</p>
		{/if}

		{#if !compacto && primeiroNome && !temAuto && talentosVisiveis.length === 0}
			<p class="legenda surgir">Que bom ter você aqui, {primeiroNome}! O cartão vai se montando.</p>
		{/if}
	</div>
</article>

<style>
	.cartao {
		--borda: color-mix(in srgb, var(--cor-marca) 35%, var(--cor-linha));
		width: 100%;
		max-width: 340px;
		border: 1px solid var(--borda);
		border-radius: 18px;
		background: var(--cor-superficie);
		box-shadow: var(--sombra-2);
		overflow: hidden;
	}

	.faixa {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		padding: var(--esp-2) var(--esp-4);
		background: #a91825;
		color: #fff;
		font-family: var(--fonte-titulo);
		font-size: var(--texto-xs);
		font-weight: 800;
		letter-spacing: 0.18em;
	}

	.faixa img {
		border-radius: 5px;
	}

	.camiseta {
		margin-left: auto;
		padding: 1px 8px;
		border-radius: var(--raio-cheio);
		background: rgb(255 255 255 / 0.18);
		letter-spacing: 0.04em;
	}

	.corpo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-4);
	}

	.identidade {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-width: 0;
	}

	.avatar {
		flex: none;
		display: grid;
		place-items: center;
		width: 52px;
		height: 52px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
		font-family: var(--fonte-titulo);
		font-size: var(--texto-lg);
		font-weight: 800;
	}

	.avatar.vazio {
		border: 2px dashed var(--cor-linha-forte);
		background: none;
	}

	.foto-perfil {
		width: 52px;
		height: 52px;
		border-radius: var(--raio-cheio);
		object-fit: cover;
		background: var(--cor-superficie-2);
		border: 1px solid var(--cor-linha-forte);
	}

	.compacto .foto-perfil {
		width: 40px;
		height: 40px;
	}

	.nome-bloco {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.nome-bloco strong {
		font-family: var(--fonte-titulo);
		font-size: var(--texto-lg);
		line-height: 1.2;
		overflow-wrap: anywhere;
	}

	.placeholder {
		color: var(--cor-texto-3);
		font-weight: 600;
	}

	.linha {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--esp-2);
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.apelido-cartao {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
		font-style: italic;
	}

	.talentos {
		list-style: none;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.talentos li {
		padding: 2px 10px;
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-2);
		font-size: var(--texto-xs);
		font-weight: 600;
	}

	.eixos {
		display: flex;
		flex-direction: column;
		gap: 6px;
		margin: 0;
	}

	.eixos.apagado {
		opacity: 0.55;
	}

	.eixo {
		display: grid;
		grid-template-columns: 34px 1fr;
		align-items: center;
		gap: var(--esp-2);
	}

	dt {
		font-size: var(--texto-xs);
		font-weight: 800;
		letter-spacing: 0.06em;
		color: var(--cor-texto-2);
	}

	dd {
		margin: 0;
		display: grid;
		grid-template-columns: 1fr 20px;
		align-items: center;
		gap: var(--esp-2);
	}

	.trilho {
		display: block;
		height: 8px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca-suave);
		overflow: hidden;
	}

	/* scaleX em vez de largura: não recalcula o layout a cada passo do controle. */
	.barra {
		display: block;
		height: 100%;
		background: var(--cor-marca);
		border-radius: var(--raio-cheio);
		transform-origin: left center;
	}

	.nota {
		font-size: var(--texto-sm);
		font-weight: 800;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	.legenda,
	.extras {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	/* --- Compacto: a faixa do topo da tela no celular --- */

	.compacto {
		max-width: none;
		border-radius: var(--raio-lg);
		box-shadow: none;
	}

	.compacto .faixa {
		display: none;
	}

	.compacto .corpo {
		flex-direction: row;
		align-items: center;
		gap: var(--esp-4);
		padding: var(--esp-2) var(--esp-3);
	}

	.compacto .avatar {
		width: 40px;
		height: 40px;
		font-size: var(--texto-sm);
	}

	.compacto .identidade {
		flex: 1;
	}

	.compacto .nome-bloco strong {
		font-size: var(--texto-base);
	}

	.compacto .eixos {
		width: 96px;
		gap: 3px;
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
</style>
