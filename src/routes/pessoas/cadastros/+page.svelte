<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Botao from '$ui/Botao.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Marca from '$ui/Marca.svelte';
	import { api } from '$lib/api';

	type Pendente = {
		id: string;
		nome: string;
		idade: number | null;
		menor: boolean;
		regiao: string | null;
		criadoEm: string;
	};
	type Decidido = {
		id: string;
		nome: string;
		status: 'aprovado' | 'descartado';
		decididoEm: string;
		personId: string | null;
		decididoPor: string | null;
	};

	let link = $state<{ token: string; criadoEm: string; expiraEm: string | null } | null>(null);
	let podeGerenciarLink = $state(false);
	let pendentes = $state<Pendente[]>([]);
	let decididos = $state<Decidido[]>([]);
	let regioes = $state<
		Array<{ bairro: string | null; cidade: string; uf: string; pessoas: number }>
	>([]);
	let carregando = $state(true);
	let erro = $state<string | undefined>();
	let mensagem = $state<string | undefined>();
	let ocupado = $state(false);
	let copiado = $state(false);
	let confirmandoTroca = $state(false);
	let validade = $state<'sem' | '30'>('sem');

	const url = $derived(link ? `${page.url.origin}/cadastro/${link.token}` : '');
	const textoWhatsApp = $derived(
		`Oi! Preencha sua ficha dos Eagles por este link (leva uns 3 minutos): ${url}`
	);
	const maiorRegiao = $derived(Math.max(1, ...regioes.map((r) => r.pessoas)));

	onMount(carregar);

	async function carregar() {
		erro = undefined;
		try {
			const [rLink, rFila, rRegioes] = await Promise.all([
				api.get('/api/cadastro/link'),
				api.get('/api/cadastro/recebidos'),
				api.get('/api/cadastro/regioes')
			]);
			const dLink = await rLink.json().catch(() => ({}));
			if (!rLink.ok) {
				erro = dLink.erro ?? 'Não foi possível abrir os cadastros.';
				return;
			}
			link = dLink.link;
			podeGerenciarLink = dLink.podeGerenciarLink;
			if (rFila.ok) {
				const d = await rFila.json();
				pendentes = d.pendentes;
				decididos = d.decididos;
			}
			if (rRegioes.ok) regioes = (await rRegioes.json()).regioes;
		} catch {
			erro = 'Sem conexão. Tente de novo quando a internet voltar.';
		} finally {
			carregando = false;
		}
	}

	async function criarLink() {
		ocupado = true;
		erro = mensagem = undefined;
		try {
			const res = await api.post('/api/cadastro/link', {
				validadeDias: validade === '30' ? 30 : null
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				link = d.link;
				mensagem = confirmandoTroca
					? 'Link trocado. O anterior parou de funcionar.'
					: 'Link criado. Copie ou mande pelo WhatsApp.';
				confirmandoTroca = false;
			} else erro = d.erro ?? 'Não foi possível criar o link.';
		} catch {
			erro = 'Sem conexão. O link não foi criado.';
		} finally {
			ocupado = false;
		}
	}

	async function desativar() {
		ocupado = true;
		erro = mensagem = undefined;
		try {
			const res = await api.delete('/api/cadastro/link');
			if (res.ok) {
				link = null;
				mensagem = 'Link desativado. Ninguém mais consegue enviar ficha por ele.';
			}
		} finally {
			ocupado = false;
		}
	}

	async function copiar() {
		try {
			await navigator.clipboard.writeText(url);
			copiado = true;
			setTimeout(() => (copiado = false), 2000);
		} catch {
			erro = 'Não deu para copiar. Toque e segure no link para copiar.';
		}
	}

	function haQuanto(iso: string) {
		const dias = Math.floor((Date.now() - +new Date(iso)) / 86_400_000);
		if (dias <= 0) return 'hoje';
		if (dias === 1) return 'ontem';
		return `há ${dias} dias`;
	}
</script>

<svelte:head>
	<title>Cadastros pelo link · Eagles</title>
</svelte:head>

<main class="conteudo largo">
	<div class="pilha">
		<a href="/pessoas" class="voltar">← Pessoas</a>
		<header>
			<h1>Cadastros pelo link</h1>
			<p class="sub">
				Mande o link no grupo do WhatsApp. Cada pessoa preenche a própria ficha, e ela só entra no
				cadastro depois que alguém da liderança conferir.
			</p>
		</header>

		{#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}
		{#if mensagem}<Aviso tom="sucesso">{mensagem}</Aviso>{/if}

		{#if carregando}
			<div class="estado">
				<Marca tamanho={44} />
				<p>Carregando…</p>
			</div>
		{:else if !erro}
			<div class="colunas">
				<div class="coluna">
					<!-- O link -->
					<section class="bloco cartao-link" aria-labelledby="titulo-link">
						<h2 id="titulo-link">Link da equipe</h2>
						{#if link}
							<p class="url" title={url}>{url}</p>
							<p class="detalhe">
								{link.expiraEm
									? `Vale até ${new Date(link.expiraEm).toLocaleDateString('pt-BR')}.`
									: 'Vale até alguém trocar ou desativar.'}
							</p>
							<div class="botoes">
								<Botao onclick={copiar}>{copiado ? 'Copiado ✓' : 'Copiar link'}</Botao>
								<Botao
									variante="secundario"
									href={`https://wa.me/?text=${encodeURIComponent(textoWhatsApp)}`}
									target="_blank"
									rel="noopener"
								>
									Mandar no WhatsApp
								</Botao>
							</div>
							{#if podeGerenciarLink}
								{#if confirmandoTroca}
									<div class="confirmar surgir">
										<p>
											O link atual para de funcionar na hora. Quem ainda não preencheu vai precisar
											do novo.
										</p>
										<div class="botoes">
											<Botao variante="destrutivo" carregando={ocupado} onclick={criarLink}>
												Trocar link
											</Botao>
											<Botao variante="texto" onclick={() => (confirmandoTroca = false)}>
												Manter
											</Botao>
										</div>
									</div>
								{:else}
									<div class="botoes">
										<Botao variante="texto" onclick={() => (confirmandoTroca = true)}>
											Trocar link
										</Botao>
										<Botao variante="texto" carregando={ocupado} onclick={desativar}>
											Desativar
										</Botao>
									</div>
								{/if}
							{/if}
						{:else if podeGerenciarLink}
							<p class="detalhe">Nenhum link ativo. Crie um para começar a receber fichas.</p>
							<fieldset class="validade">
								<legend>Validade</legend>
								<label><input type="radio" bind:group={validade} value="sem" /> Até eu trocar</label
								>
								<label><input type="radio" bind:group={validade} value="30" /> 30 dias</label>
							</fieldset>
							<Botao carregando={ocupado} onclick={criarLink}>Criar link de cadastro</Botao>
						{:else}
							<p class="detalhe">Nenhum link ativo. Peça a um líder para criar.</p>
						{/if}
					</section>

					<!-- Regiões -->
					{#if regioes.length > 0}
						<section class="bloco" aria-labelledby="titulo-regioes">
							<h2 id="titulo-regioes">Onde as pessoas moram</h2>
							<p class="detalhe">Pelo CEP. Ajuda a escolher locais perto de todo mundo.</p>
							<ul class="medidores">
								{#each regioes.slice(0, 8) as r (`${r.cidade}-${r.bairro}`)}
									<li>
										<div class="linha-nome">
											<span>{r.bairro ?? r.cidade}</span>
											<span class="numero">{r.pessoas}</span>
										</div>
										<div class="trilho" aria-hidden="true">
											<span style="transform: scaleX({r.pessoas / maiorRegiao})"></span>
										</div>
										{#if r.bairro}<span class="detalhe">{r.cidade}/{r.uf}</span>{/if}
									</li>
								{/each}
							</ul>
						</section>
					{/if}
				</div>

				<div class="coluna">
					<!-- Fila -->
					<section class="bloco" aria-labelledby="titulo-fila">
						<div class="cabecalho-bloco">
							<h2 id="titulo-fila">Para revisar</h2>
							{#if pendentes.length > 0}<span class="contador">{pendentes.length}</span>{/if}
						</div>
						{#if pendentes.length === 0}
							<p class="detalhe">Nenhuma ficha esperando. As novas aparecem aqui.</p>
						{:else}
							<ul class="fila">
								{#each pendentes as p (p.id)}
									<li>
										<a href={`/pessoas/cadastros/${p.id}`} class="item">
											<span class="avatar" aria-hidden="true">
												{p.nome
													.split(' ')
													.slice(0, 2)
													.map((x) => x[0])
													.join('')
													.toUpperCase()}
											</span>
											<span class="item-texto">
												<strong>{p.nome}</strong>
												<span class="detalhe">
													{[
														p.idade !== null ? `${p.idade} anos` : null,
														p.regiao,
														haQuanto(p.criadoEm)
													]
														.filter(Boolean)
														.join(' · ')}
												</span>
											</span>
											{#if p.menor}<span class="selo">Menor</span>{/if}
											<span class="seta" aria-hidden="true">›</span>
										</a>
									</li>
								{/each}
							</ul>
						{/if}
					</section>

					{#if decididos.length > 0}
						<section class="bloco" aria-labelledby="titulo-decididos">
							<h2 id="titulo-decididos">Últimas decisões</h2>
							<ul class="decididos">
								{#each decididos as d (d.id)}
									<li>
										<span class="selo selo-{d.status}">
											{d.status === 'aprovado' ? 'Aprovada' : 'Descartada'}
										</span>
										{#if d.personId}
											<a href={`/pessoas/${d.personId}`}>{d.nome}</a>
										{:else}
											<span>{d.nome}</span>
										{/if}
										<span class="detalhe">{d.decididoPor ? `por ${d.decididoPor}` : ''}</span>
									</li>
								{/each}
							</ul>
						</section>
					{/if}
				</div>
			</div>
		{/if}
	</div>
</main>

<style>
	.voltar {
		font-size: var(--texto-sm);
		font-weight: 600;
		min-height: var(--toque-min);
		display: inline-flex;
		align-items: center;
		align-self: flex-start;
	}

	header {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.sub,
	.detalhe {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.colunas,
	.coluna {
		display: flex;
		flex-direction: column;
		gap: var(--esp-5);
	}

	@media (min-width: 1180px) {
		.colunas {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			align-items: start;
			gap: var(--esp-6);
		}
	}

	.bloco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.bloco h2 {
		font-size: var(--texto-lg);
	}

	.cartao-link {
		padding: var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
	}

	.url {
		padding: var(--esp-2) var(--esp-3);
		border-radius: var(--raio);
		background: var(--cor-superficie-2);
		font-family: var(--fonte-mono);
		font-size: var(--texto-sm);
		overflow-wrap: anywhere;
		user-select: all;
	}

	.botoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.confirmar {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding: var(--esp-3);
		border-radius: var(--raio);
		background: var(--cor-erro-suave);
		font-size: var(--texto-sm);
	}

	.validade {
		border: 0;
		padding: 0;
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-4);
		font-size: var(--texto-sm);
	}

	.validade legend {
		font-weight: 600;
		color: var(--cor-texto-2);
		margin-bottom: var(--esp-1);
	}

	.validade label {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
	}

	.cabecalho-bloco {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
	}

	.contador {
		min-width: 24px;
		height: 24px;
		padding: 0 8px;
		display: inline-grid;
		place-items: center;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
		font-size: var(--texto-xs);
		font-weight: 800;
	}

	.fila,
	.decididos,
	.medidores {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.item {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		text-decoration: none;
		transition:
			border-color var(--transicao),
			background-color var(--transicao);
	}

	@media (hover: hover) and (pointer: fine) {
		.item:hover {
			border-color: var(--cor-marca);
			background: var(--cor-superficie-2);
		}
	}

	.avatar {
		flex: none;
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
		font-family: var(--fonte-titulo);
		font-weight: 800;
		font-size: var(--texto-sm);
	}

	.item-texto {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.item-texto strong {
		overflow-wrap: anywhere;
	}

	.selo {
		flex: none;
		padding: 2px 8px;
		border-radius: var(--raio-cheio);
		background: var(--cor-aviso-suave);
		color: var(--cor-aviso);
		font-size: var(--texto-xs);
		font-weight: 700;
	}

	.selo-aprovado {
		background: var(--cor-sucesso-suave);
		color: var(--cor-sucesso);
	}

	.selo-descartado {
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
	}

	.seta {
		color: var(--cor-texto-3);
		font-size: var(--texto-lg);
	}

	.decididos li {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
	}

	.decididos a {
		font-weight: 600;
		color: var(--cor-texto);
	}

	.medidores {
		gap: var(--esp-3);
		margin-top: var(--esp-1);
	}

	.medidores li {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.linha-nome {
		display: flex;
		justify-content: space-between;
		font-weight: 600;
	}

	.numero {
		font-variant-numeric: tabular-nums;
		color: var(--cor-texto-2);
	}

	.trilho {
		height: 8px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca-suave);
		overflow: hidden;
	}

	.trilho span {
		display: block;
		height: 100%;
		background: var(--cor-marca);
		border-radius: var(--raio-cheio);
		transform-origin: left center;
	}

	.estado {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--esp-3);
		padding: var(--esp-6) var(--esp-4);
		color: var(--cor-texto-2);
	}
</style>
