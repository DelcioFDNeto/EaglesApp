<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Chips from '$ui/Chips.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Icone from '$ui/Icone.svelte';
	import { api } from '$lib/api';
	import { carregamento } from '$lib/carregamento.svelte';
	import { pedir } from '$lib/pedir';
	import { toasts } from '$lib/toasts.svelte';
	import {
		COMO_CONHECEU,
		DIAS,
		MOTIVO_SEMELHANTE,
		TALENTOS,
		TURNOS,
		formatarCep,
		formatarEntradaEquipe,
		rotuloDe
	} from '$shared/cadastro';
	import { ATRIBUTOS } from '$shared/atributos';
	import { formatarTelefone } from '$shared/telefone';

	const id = page.params.id ?? '';

	let ficha = $state<any>(null);
	let duplicados = $state<
		Array<{
			id: string;
			nome: string;
			motivo: keyof typeof MOTIVO_SEMELHANTE;
			removida?: boolean;
		}>
	>([]);
	let podeRestaurar = $state(false);
	let estagios = $state<Array<{ key: string; label: string }>>([]);
	let grupos = $state<Array<{ id: string; nome: string }>>([]);

	let estagio = $state<string | null>('visitante');
	let grupoId = $state('');
	let agindo = $state<'aprovar' | 'descartar' | 'juntar' | null>(null);
	let descartando = $state(false);
	let motivo = $state('');

	// Depois de aprovar: o próximo passo natural é o convite.
	let aprovada = $state<{ personId: string; mensagem: string; podeConvidar: boolean } | null>(null);
	let convite = $state<{ whatsapp: string; url: string } | null>(null);
	let convidando = $state(false);

	const tela = carregamento({
		buscar: () => pedir<any>(api.get(`/api/cadastro/recebidos/${id}`)),
		mostrar: (d) => {
			ficha = d.ficha;
			duplicados = d.duplicados;
			podeRestaurar = Boolean(d.podeRestaurar);
			estagios = d.estagios;
			grupos = d.grupos;
		},
		// Aprovada, a ficha esvazia no servidor: a tela já mostra o próximo passo.
		podeAtualizar: () => !aprovada
	});
	onMount(tela.carregar);

	async function aprovar(pessoaExistenteId: string | null = null) {
		agindo = pessoaExistenteId ? 'juntar' : 'aprovar';
		tela.erro = undefined;
		try {
			const res = await api.post(`/api/cadastro/recebidos/${id}/aprovar`, {
				...(pessoaExistenteId
					? { pessoaExistenteId }
					: { estagio: estagio ?? 'visitante', grupoId: grupoId || null })
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				aprovada = { personId: d.personId, mensagem: d.mensagem, podeConvidar: d.podeConvidar };
				toasts.sucesso(d.mensagem ?? 'Ficha aprovada.');
			} else tela.erro = d.erro ?? 'Não foi possível aprovar.';
		} catch {
			tela.erro = 'Sem conexão. Nada mudou.';
		} finally {
			agindo = null;
		}
	}

	async function descartar() {
		agindo = 'descartar';
		tela.erro = undefined;
		try {
			const res = await api.post(`/api/cadastro/recebidos/${id}/descartar`, {
				motivo: motivo.trim() || null
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				window.location.href = '/pessoas/cadastros';
				return;
			}
			tela.erro = d.erro ?? 'Não foi possível descartar.';
		} catch {
			tela.erro = 'Sem conexão. Nada mudou.';
		} finally {
			agindo = null;
		}
	}

	async function convidar() {
		if (!aprovada) return;
		convidando = true;
		tela.erro = undefined;
		try {
			convite = await pedir<NonNullable<typeof convite>>(
				api.post(`/api/pessoas/${aprovada.personId}/convite`, {}),
				'Não foi possível gerar o convite.'
			);
		} catch (e) {
			tela.erro = (e as Error).message;
		} finally {
			convidando = false;
		}
	}

	const r = $derived(ficha?.respostas ?? null);
	const textoEntrada = $derived(
		r
			? formatarEntradaEquipe(
					{
						ano: r.entradaAno ?? null,
						outsideId: r.entradaOutsideId ?? null,
						outsideNome: r.entradaOutsideNome ?? null,
						aindaSemOutside: r.aindaSemOutside ?? null
					},
					{ comTempo: true }
				)
			: null
	);
	const lista = (
		chaves: string[] | undefined,
		fonte: ReadonlyArray<{ chave: string; rotulo: string }>
	) => (chaves ?? []).map((c) => rotuloDe(fonte, c)).join(', ');
	const simNao = (v: boolean | null | undefined) =>
		v === null || v === undefined ? null : v ? 'Sim' : 'Não';
</script>

<svelte:head>
	<title>{ficha?.nome ?? 'Ficha'} · Cadastros · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<a href="/pessoas/cadastros" class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>Cadastros pelo link</span>
		</a>

		{#if tela.carregando}
			<Esqueleto variante="blocos" linhas={4} rotulo="Carregando ficha" />
		{:else if !tela.carregou}
			<FalhaAoCarregar icone="pessoas" oQue="a ficha" motivo={tela.erro} aoTentar={tela.carregar} />
		{:else}
			<header>
				{#if ficha.foto}
					<!-- Só na ficha pendente: ao aprovar, vira a foto de perfil; ao descartar, some. -->
					<img class="foto" src={ficha.foto} alt={`Foto enviada por ${ficha.nome}`} />
				{/if}
				<div class="titulo">
					<h1>{ficha.nome}</h1>
					<p class="sub">
						{ficha.idade !== null ? `${ficha.idade} anos · ` : ''}enviada em {new Date(
							ficha.criadoEm
						).toLocaleDateString('pt-BR')}
					</p>
				</div>
			</header>

			{#if aprovada}
				<section class="feito surgir" aria-live="polite">
					<Aviso tom="sucesso">{aprovada.mensagem}</Aviso>
					{#if tela.erro}<Aviso tom="erro">{tela.erro}</Aviso>{/if}
					<div class="botoes">
						<Botao variante="secundario" href={`/pessoas/${aprovada.personId}`}>Abrir a ficha</Botao
						>
						{#if aprovada.podeConvidar && !convite}
							<Botao carregando={convidando} onclick={convidar}>Gerar convite de acesso</Botao>
						{/if}
						{#if convite}
							<Botao href={convite.whatsapp} target="_blank" rel="noopener"
								>Mandar convite no WhatsApp</Botao
							>
						{/if}
					</div>
					<a href="/pessoas/cadastros" class="link">Voltar para a fila</a>
				</section>
			{:else if ficha.status !== 'pendente'}
				<Aviso tom="info">
					Esta ficha já foi {ficha.status === 'aprovado' ? 'aprovada' : 'descartada'}. Os dados dela
					saíram da fila.
				</Aviso>
			{:else}
				{#if tela.erro}<Aviso tom="erro">{tela.erro}</Aviso>{/if}

				{#if ficha.menor}
					<Aviso tom="aviso" titulo="16 ou 17 anos">
						A ficha veio só com nome e responsável (LGPD). Depois de aprovar, registre na ficha da
						pessoa o consentimento do responsável para completar o cadastro.
					</Aviso>
				{/if}

				<!-- Os dados -->
				<dl class="dados">
					{#if ficha.menor}
						<div>
							<dt>Responsável</dt>
							<dd>{r?.responsavel?.nome} · {formatarTelefone(r?.responsavel?.telefone ?? '')}</dd>
						</div>
					{:else}
						<div>
							<dt>Celular</dt>
							<dd>{formatarTelefone(ficha.telefone)}</dd>
						</div>
						{#if ficha.email}<div>
								<dt>E-mail</dt>
								<dd>{ficha.email}</dd>
							</div>{/if}
						{#if r?.cep}
							<div>
								<dt>Região</dt>
								<dd>
									{[r.bairro, r.cidade && `${r.cidade}/${r.uf}`].filter(Boolean).join(' · ') ||
										'Não conferida'}
									<span class="detalhe">CEP {formatarCep(r.cep)}</span>
								</dd>
							</div>
						{/if}
						{#if r?.comoConheceu}
							<div>
								<dt>Como chegou</dt>
								<dd>
									{rotuloDe(COMO_CONHECEU, r.comoConheceu)}{r.convidadoPor
										? ` · convite de ${r.convidadoPor}`
										: ''}
								</dd>
							</div>
						{/if}
						{#if textoEntrada}
							<div>
								<dt>Entrada</dt>
								<dd>{textoEntrada}</dd>
							</div>
						{/if}
						{#if r?.dias?.length || r?.turnos?.length}
							<div>
								<dt>Disponível</dt>
								<dd>
									{[lista(r.dias, DIAS), lista(r.turnos, TURNOS)].filter(Boolean).join(' · ')}
								</dd>
							</div>
						{/if}
						{#if simNao(r?.temConducao)}
							<div>
								<dt>Condução</dt>
								<dd>
									{simNao(r.temConducao)}{r.podeDarCarona ? ' · pode dar carona' : ''}
								</dd>
							</div>
						{/if}
						{#if r?.talentos?.length}<div>
								<dt>Talentos</dt>
								<dd>{lista(r.talentos, TALENTOS)}</dd>
							</div>{/if}
					{/if}
				</dl>

				{#if r?.draft}
					<section class="bloco" aria-labelledby="titulo-draft">
						<h2 id="titulo-draft">Draft</h2>
						<p class="detalhe">
							{[
								r.draft.alturaCm && `${r.draft.alturaCm} cm`,
								r.draft.pesoKg && `${String(r.draft.pesoKg).replace('.', ',')} kg`,
								r.draft.lateralidade,
								r.draft.tamanhoCamiseta && `camiseta ${r.draft.tamanhoCamiseta}`
							]
								.filter(Boolean)
								.join(' · ') || 'Sem dados complementares.'}
						</p>
						{#if r.draft.pontosFortes}<p>“{r.draft.pontosFortes}”</p>{/if}
						{#if Object.values(r.draft.autoavaliacao ?? {}).some((n) => n !== null)}
							<dl class="eixos">
								{#each ATRIBUTOS as a (a.chave)}
									{@const n = r.draft.autoavaliacao[a.chave]}
									<div>
										<dt>{a.rotulo}</dt>
										<dd>
											<span class="trilho" aria-hidden="true"
												><span style="transform: scaleX({(n ?? 0) / 10})"></span></span
											>
											<strong>{n ?? '–'}</strong>
										</dd>
									</div>
								{/each}
							</dl>
							<p class="detalhe">
								Autoavaliação. Vai para a ficha como referência; a nota oficial do Draft continua
								sendo a sua avaliação.
							</p>
						{/if}
					</section>
				{/if}

				<!-- Duplicados -->
				{#if duplicados.length > 0}
					<section class="bloco duplicados" aria-labelledby="titulo-dup">
						<h2 id="titulo-dup">Pode já estar no cadastro</h2>
						<p class="detalhe">
							Juntar completa a ficha que já existe com o que veio agora, sem apagar nada do que a
							liderança anotou.{duplicados.some((d) => d.removida)
								? ' Para quem está em Pessoas removidas, você pode restaurar e completar a ficha em um toque.'
								: ''}
						</p>
						<ul>
							{#each duplicados as d (d.id)}
								<li>
									<span>
										{#if d.removida}
											<span class="dup-nome">
												<strong>{d.nome}</strong>
												<span class="selo-removida">Removida</span>
											</span>
										{:else}
											<a href={`/pessoas/${d.id}`} target="_blank" rel="noopener">{d.nome}</a>
										{/if}
										<span class="detalhe">{MOTIVO_SEMELHANTE[d.motivo]}</span>
									</span>
									{#if d.removida && !podeRestaurar}
										<span class="detalhe">Restaurar requer liderança</span>
									{:else}
										<Botao
											variante="secundario"
											carregando={agindo === 'juntar'}
											desabilitado={agindo !== null}
											onclick={() => aprovar(d.id)}
										>
											{d.removida ? 'Restaurar e juntar' : 'Juntar'}
										</Botao>
									{/if}
								</li>
							{/each}
						</ul>
					</section>
				{/if}

				<!-- Decisão -->
				<section class="bloco decisao" aria-labelledby="titulo-decisao">
					<h2 id="titulo-decisao">
						{duplicados.length > 0 ? 'Ou aprovar como pessoa nova' : 'Aprovar'}
					</h2>
					<Chips
						id="estagio"
						rotulo="Estágio na caminhada"
						opcoes={estagios.map((e) => ({ chave: e.key, rotulo: e.label }))}
						bind:selecionada={estagio}
						podeLimpar={false}
					/>
					{#if grupos.length > 0}
						<div class="campo-select">
							<label for="grupo">Subgrupo</label>
							<select id="grupo" bind:value={grupoId}>
								<option value="">Sem subgrupo por enquanto</option>
								{#each grupos as g (g.id)}<option value={g.id}>{g.nome}</option>{/each}
							</select>
						</div>
					{/if}
					<Botao
						largura="cheia"
						carregando={agindo === 'aprovar'}
						desabilitado={agindo !== null}
						onclick={() => aprovar()}
					>
						Aprovar e cadastrar
					</Botao>

					{#if descartando}
						<div class="descartar surgir">
							<label for="motivo">Motivo (opcional)</label>
							<input
								id="motivo"
								bind:value={motivo}
								maxlength="300"
								placeholder="Ex.: enviou duas vezes"
							/>
							<p class="detalhe">Os dados desta ficha são apagados na hora.</p>
							<div class="botoes">
								<Botao variante="destrutivo" carregando={agindo === 'descartar'} onclick={descartar}
									>Descartar ficha</Botao
								>
								<Botao variante="texto" onclick={() => (descartando = false)}>Manter</Botao>
							</div>
						</div>
					{:else}
						<Botao
							variante="texto"
							largura="cheia"
							desabilitado={agindo !== null}
							onclick={() => (descartando = true)}
						>
							Descartar
						</Botao>
					{/if}
				</section>
			{/if}
		{/if}
	</div>
</main>

<style>
	header {
		display: flex;
		align-items: center;
		gap: var(--esp-4);
	}

	.titulo {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.foto {
		flex: none;
		width: 88px;
		height: 88px;
		border-radius: 50%;
		object-fit: cover;
		border: 3px solid var(--cor-marca);
	}

	.sub,
	.detalhe {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.dados {
		margin: 0;
		display: flex;
		flex-direction: column;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		overflow: hidden;
	}

	.dados div {
		display: grid;
		grid-template-columns: 112px 1fr;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
	}

	.dados div + div {
		border-top: 1px solid var(--cor-linha);
	}

	.dados dt {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.dados dd {
		margin: 0;
		font-weight: 600;
		display: flex;
		flex-direction: column;
		overflow-wrap: anywhere;
	}

	.bloco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.bloco h2 {
		font-size: var(--texto-lg);
	}

	.eixos {
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.eixos div {
		display: grid;
		grid-template-columns: 150px 1fr;
		align-items: center;
		gap: var(--esp-3);
		font-size: var(--texto-sm);
	}

	.eixos dd {
		margin: 0;
		display: grid;
		grid-template-columns: 1fr 24px;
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

	.trilho span {
		display: block;
		height: 100%;
		background: var(--cor-marca);
		border-radius: var(--raio-cheio);
		transform-origin: left center;
	}

	.duplicados {
		padding: var(--esp-4);
		border: 1px solid var(--cor-aviso);
		border-radius: var(--raio-lg);
		background: var(--cor-aviso-suave);
	}

	.duplicados ul {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.duplicados li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
	}

	.duplicados li > span {
		display: flex;
		flex-direction: column;
	}

	.dup-nome {
		display: inline-flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.selo-removida {
		font-size: var(--texto-xs);
		font-weight: 700;
		padding: 1px 8px;
		border-radius: var(--raio-cheio);
		background: var(--cor-aviso-suave);
		color: var(--cor-aviso);
	}

	.duplicados a {
		font-weight: 700;
		color: var(--cor-texto);
	}

	.decisao {
		gap: var(--esp-4);
		padding-top: var(--esp-4);
		border-top: 1px solid var(--cor-linha);
	}

	.campo-select,
	.descartar {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.campo-select label,
	.descartar label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.descartar input {
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		font-size: 16px;
		font-family: inherit;
	}

	.descartar {
		padding: var(--esp-3);
		border-radius: var(--raio);
		background: var(--cor-erro-suave);
	}

	.botoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.feito {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.link {
		font-weight: 600;
		align-self: flex-start;
	}
</style>
