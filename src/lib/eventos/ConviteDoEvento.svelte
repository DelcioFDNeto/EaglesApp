<script lang="ts">
	import { tick } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import { api } from '$lib/api';
	import { reduzirParaEnvio } from '$lib/imagem';
	import { toasts } from '$lib/toasts.svelte';
	import { enviarConvite } from '$lib/eventos/compartilhar-convite';
	import {
		MAX_BYTES_ARTE,
		MAX_TEXTO_CONVITE,
		REDUZIR_ARTE_ACIMA_DE,
		incluirLink,
		semLink,
		tamanhoDoTexto,
		temLink,
		textoPadraoConvite,
		type DadosConvite
	} from '$shared/convite';
	import { NOME_DO_ASSISTENTE } from '$shared/assistente';
	import { linkWhatsapp } from '$shared/whatsapp';

	let {
		evento,
		convite,
		link,
		podeGerenciar,
		iaAtiva = false,
		aoMudar,
		aoMostrar = undefined
	}: {
		evento: {
			id: string;
			title: string;
			startsAt: string;
			location: string | null;
			locationUrl?: string | null;
			description?: string | null;
			tipoNome?: string | null;
			ehPg: boolean;
		};
		convite: DadosConvite;
		/** Onde confirmar presença; `null` quando o encontro não recebe respostas. */
		link: string | null;
		/** Quem gerencia o evento troca a arte e edita o texto. */
		podeGerenciar: boolean;
		/** Feature flag `ia_assistente` ativa para a equipe. */
		iaAtiva?: boolean;
		/** Chamado com o convite novo depois de salvar. */
		aoMudar: (convite: DadosConvite) => void;
		/** Chamado antes de levar a tela até esta seção, que pode estar numa aba fechada. */
		aoMostrar?: () => Promise<void>;
	} = $props();

	let secao: HTMLElement | undefined = $state();
	/** A arte já baixada: o compartilhamento do aparelho precisa dela pronta antes do toque. */
	let arte = $state<File | null>(null);
	let arteLocal = $state<string | null>(null);
	let carregandoArte = $state(false);
	let enviandoArte = $state(false);
	let removendoArte = $state(false);
	let salvandoTexto = $state(false);
	let erro = $state<string | undefined>(undefined);
	let alternativas = $state(false);
	let textoEditado = $state('');

	type TomIa = 'acolhedor' | 'animado' | 'direto';
	const TONS_IA: ReadonlyArray<{ valor: TomIa; rotulo: string }> = [
		{ valor: 'acolhedor', rotulo: 'Acolhedor' },
		{ valor: 'animado', rotulo: 'Animado' },
		{ valor: 'direto', rotulo: 'Direto' }
	];
	let tomIa = $state<TomIa>('acolhedor');
	let gerandoIa = $state(false);
	let variacaoIa = $state(0);
	let anterioresIa = $state<string[]>([]);

	const padrao = () =>
		textoPadraoConvite({
			titulo: evento.title,
			inicio: evento.startsAt,
			local: evento.location,
			localUrl: evento.locationUrl ?? null,
			ehPg: evento.ehPg,
			link
		});

	const tamanho = $derived(tamanhoDoTexto(textoEditado));
	/** Texto próprio, salvo antes ou escrito agora, que não diz onde confirmar. */
	const faltaLink = $derived(
		link !== null && textoEditado.trim() !== '' && !temLink(textoEditado, link)
	);
	/** O link fica fora do que vai para a IA; o app o devolve ao texto gerado. */
	const paraIa = (texto: string) => (link ? semLink(texto, link) : texto);

	// O campo acompanha o texto salvo (ao abrir, ao salvar e ao voltar ao padrão).
	$effect(() => {
		textoEditado = convite.texto ?? padrao();
	});

	// Baixa a arte assim que o convite carrega, nunca dentro do toque em "Enviar convite".
	$effect(() => {
		const url = convite.arteUrl;
		let cancelado = false;
		let objeto: string | null = null;
		arte = null;
		arteLocal = null;
		if (!url) return;
		carregandoArte = true;
		(async () => {
			try {
				const res = await api.get(url);
				if (!res.ok) throw new Error('arte');
				const blob = await res.blob();
				if (cancelado) return;
				const png = blob.type === 'image/png';
				arte = new File([blob], `arte-do-convite.${png ? 'png' : 'jpg'}`, {
					type: png ? 'image/png' : 'image/jpeg'
				});
				objeto = URL.createObjectURL(blob);
				arteLocal = objeto;
			} catch {
				if (!cancelado) erro = 'Não foi possível carregar a arte do convite.';
			} finally {
				if (!cancelado) carregandoArte = false;
			}
		})();
		return () => {
			cancelado = true;
			if (objeto) URL.revokeObjectURL(objeto);
		};
	});

	/** O texto que vai: o que está no campo (para quem edita) ou o salvo, ou o padrão. */
	function textoParaEnviar(): string {
		const editado = textoEditado.trim();
		if (podeGerenciar && editado) return editado;
		return convite.texto ?? padrao();
	}

	async function mostrarAlternativas() {
		alternativas = true;
		await aoMostrar?.();
		await tick();
		const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		secao?.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'start' });
		secao?.querySelector<HTMLElement>('.alternativas a')?.focus({ preventScroll: true });
	}

	/** "Enviar convite" (botão do topo da página). */
	export async function enviar(): Promise<void> {
		erro = undefined;
		const texto = textoParaEnviar();
		// A arte ainda não chegou ao aparelho: sem ela não há como compartilhar junto.
		if (convite.arteUrl && !arte) {
			await mostrarAlternativas();
			return;
		}
		const resultado = await enviarConvite({ texto, arte });
		if (resultado === 'sem-suporte') await mostrarAlternativas();
	}

	async function copiar() {
		try {
			await navigator.clipboard.writeText(textoParaEnviar());
			toasts.sucesso('Texto copiado.');
		} catch {
			toasts.erro('Não foi possível copiar o texto.');
		}
	}

	async function salvarTexto(texto: string | null) {
		// Salvar o próprio texto padrão não o congela: continua sendo gerado na hora.
		const valor = texto !== null && texto.trim() !== padrao().trim() ? texto : null;
		salvandoTexto = true;
		erro = undefined;
		try {
			const res = await api.put(`/api/eventos/${evento.id}/convite`, { texto: valor });
			const data = await res.json().catch(() => ({}));
			if (!res.ok) {
				erro = data.erro ?? 'Não foi possível salvar o texto do convite.';
				return;
			}
			aoMudar({ ...convite, texto: data.texto ?? null });
			if (texto === null) {
				textoEditado = padrao();
				toasts.sucesso('O convite voltou ao texto padrão.');
			} else {
				toasts.sucesso('Texto do convite salvo.');
			}
		} catch {
			erro = 'Sem conexão. O texto não foi salvo; tente de novo.';
		} finally {
			salvandoTexto = false;
		}
	}

	async function escolherArte(e: Event) {
		const campo = e.currentTarget as HTMLInputElement;
		let arquivo = campo.files?.[0];
		campo.value = '';
		if (!arquivo) return;
		erro = undefined;
		enviandoArte = true;
		try {
			if (arquivo.size > REDUZIR_ARTE_ACIMA_DE) arquivo = await reduzirParaEnvio(arquivo);
			if (arquivo.size > MAX_BYTES_ARTE) {
				erro = 'A arte pode ter até 8 MB.';
				return;
			}
			const dados = new FormData();
			dados.append('file', arquivo);
			const res = await api.upload(`/api/eventos/${evento.id}/convite/arte`, dados);
			const data = await res.json().catch(() => ({}));
			if (!res.ok) {
				erro = data.erro ?? 'Não foi possível salvar a arte do convite.';
				return;
			}
			aoMudar({ ...convite, arteUrl: data.arteUrl });
			toasts.sucesso('Arte do convite salva.');
		} catch {
			erro = 'Sem conexão. A arte não foi salva; tente de novo.';
		} finally {
			enviandoArte = false;
		}
	}

	async function removerArte() {
		removendoArte = true;
		erro = undefined;
		try {
			const res = await api.delete(`/api/eventos/${evento.id}/convite/arte`);
			if (!res.ok) {
				const data = await res.json().catch(() => ({}));
				erro = data.erro ?? 'Não foi possível remover a arte do convite.';
				return;
			}
			alternativas = false;
			aoMudar({ ...convite, arteUrl: null });
			toasts.sucesso('Arte do convite removida.');
		} catch {
			erro = 'Sem conexão. A arte não foi removida; tente de novo.';
		} finally {
			removendoArte = false;
		}
	}

	async function gerarTextoComIa() {
		gerandoIa = true;
		erro = undefined;
		try {
			const atual = textoEditado.trim() || null;
			const res = await api.post('/api/eventos/ia-texto', {
				tipo: 'convite',
				titulo: evento.title,
				tipoEvento: evento.tipoNome ?? null,
				ehPg: evento.ehPg,
				inicio: evento.startsAt,
				local: evento.location,
				localUrl: evento.locationUrl ?? null,
				descricao: evento.description ?? null,
				textoBase: paraIa(padrao()),
				textoAnterior: atual && paraIa(atual),
				anteriores: anterioresIa.slice(-5).map(paraIa),
				tom: tomIa,
				variacao: variacaoIa
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok || !data.texto) {
				erro = data.erro ?? `O ${NOME_DO_ASSISTENTE} não conseguiu escrever agora. Tente de novo.`;
				return;
			}
			if (atual && !anterioresIa.includes(atual)) {
				anterioresIa = [...anterioresIa.slice(-5), atual];
			}
			textoEditado = link ? incluirLink(data.texto, link) : data.texto;
			anterioresIa = [...anterioresIa.slice(-5), textoEditado];
			variacaoIa += 1;
			if (data.aviso) toasts.info(data.aviso);
			else toasts.sucesso('Nova versão gerada! Revise e clique em Salvar texto.');
		} catch {
			erro = `Sem conexão. O ${NOME_DO_ASSISTENTE} não conseguiu escrever agora.`;
		} finally {
			gerandoIa = false;
		}
	}
</script>

<section class="convite" aria-labelledby="titulo-convite" bind:this={secao}>
	<div class="cabecalho">
		<h2 id="titulo-convite">Convite</h2>
		<Botao variante="secundario" tamanho="compacto" onclick={copiar}>Copiar texto</Botao>
	</div>

	{#if erro}
		<Aviso tom="erro">{erro}</Aviso>
	{/if}

	{#if alternativas}
		<div class="alternativas" role="group" aria-labelledby="titulo-alternativas">
			<p id="titulo-alternativas">
				Este aparelho não envia a arte junto com o texto. Baixe a arte e mande com o texto pelo
				WhatsApp.
			</p>
			<div class="acoes">
				{#if arteLocal}
					<Botao
						variante="secundario"
						href={arteLocal}
						download={arte?.name ?? 'arte-do-convite.jpg'}
					>
						Baixar arte
					</Botao>
				{/if}
				<Botao href={linkWhatsapp(textoParaEnviar())} target="_blank" rel="noopener noreferrer">
					Abrir WhatsApp
				</Botao>
			</div>
		</div>
	{/if}

	<div class="corpo" class:sem-arte={!arteLocal && !carregandoArte && !podeGerenciar}>
		{#if arteLocal || carregandoArte || podeGerenciar}
			<div class="arte">
				{#if arteLocal}
					<img src={arteLocal} alt="Arte do convite" />
				{:else if carregandoArte}
					<p class="moldura-vazia" aria-busy="true">Carregando a arte…</p>
				{:else}
					<p class="moldura-vazia">Sem arte: o convite vai só com o texto.</p>
				{/if}

				{#if podeGerenciar}
					<div class="acoes">
						<label class="escolher" class:ocupado={enviandoArte}>
							<input
								class="visualmente-oculto"
								type="file"
								accept="image/*"
								disabled={enviandoArte}
								onchange={escolherArte}
							/>
							{enviandoArte ? 'Preparando a arte…' : arteLocal ? 'Trocar arte' : 'Escolher arte'}
						</label>
						{#if convite.arteUrl}
							<Botao
								variante="texto"
								tamanho="compacto"
								carregando={removendoArte}
								onclick={removerArte}
							>
								Remover arte
							</Botao>
						{/if}
					</div>
				{/if}
			</div>
		{/if}

		<div class="texto">
			{#if podeGerenciar}
				<div class="topo-texto">
					<label for="texto-convite">Texto do convite</label>
					{#if iaAtiva}
						<div class="barra-ia">
							<div class="tons-ia" role="group" aria-label="Tom do convite">
								{#each TONS_IA as t (t.valor)}
									<button
										type="button"
										aria-pressed={tomIa === t.valor}
										class="chip-tom"
										class:ativo={tomIa === t.valor}
										onclick={() => (tomIa = t.valor)}
									>
										{t.rotulo}
									</button>
								{/each}
							</div>
							<Botao
								variante="secundario"
								tamanho="compacto"
								carregando={gerandoIa}
								onclick={gerarTextoComIa}
							>
								{variacaoIa > 0 ? 'Gerar outra versão' : `Escrever com o ${NOME_DO_ASSISTENTE}`}
							</Botao>
						</div>
					{/if}
				</div>
				<textarea
					id="texto-convite"
					rows="10"
					bind:value={textoEditado}
					aria-describedby="texto-convite-contagem"
					aria-invalid={tamanho > MAX_TEXTO_CONVITE || undefined}
				></textarea>
				<p id="texto-convite-contagem" class="contagem" class:passou={tamanho > MAX_TEXTO_CONVITE}>
					{tamanho} de {MAX_TEXTO_CONVITE} caracteres
				</p>
				{#if link && faltaLink}
					<div class="falta-link">
						<p>Este texto não diz onde confirmar presença.</p>
						<Botao
							variante="secundario"
							tamanho="compacto"
							onclick={() => (textoEditado = incluirLink(textoEditado, link))}
						>
							Incluir o link
						</Botao>
					</div>
				{/if}
				<div class="acoes">
					<Botao
						tamanho="compacto"
						carregando={salvandoTexto}
						desabilitado={tamanho > MAX_TEXTO_CONVITE}
						onclick={() => salvarTexto(textoEditado)}
					>
						Salvar texto
					</Botao>
					{#if convite.texto !== null}
						<Botao
							variante="texto"
							tamanho="compacto"
							desabilitado={salvandoTexto}
							onclick={() => salvarTexto(null)}
						>
							Voltar ao texto padrão
						</Botao>
					{/if}
				</div>
			{:else}
				<p class="texto-pronto">{convite.texto ?? padrao()}</p>
			{/if}
		</div>
	</div>
</section>

<style>
	.convite {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	.cabecalho {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	.cabecalho h2 {
		font-size: var(--texto-lg);
	}

	.corpo {
		display: grid;
		grid-template-columns: minmax(0, 15rem) minmax(0, 1fr);
		gap: var(--esp-4);
		align-items: start;
	}

	.corpo.sem-arte {
		grid-template-columns: minmax(0, 1fr);
	}

	.arte {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.arte img {
		display: block;
		width: 100%;
		height: auto;
		border-radius: var(--raio);
		border: 1px solid var(--cor-linha);
		background: var(--cor-superficie-2);
	}

	.moldura-vazia {
		display: grid;
		place-items: center;
		padding: var(--esp-3);
		border: 1px dashed var(--cor-linha-forte);
		border-radius: var(--raio);
		color: var(--cor-texto-3);
		font-size: var(--texto-sm);
		text-align: center;
	}

	/* Guarda o lugar da arte que está chegando. */
	.moldura-vazia[aria-busy='true'] {
		aspect-ratio: 4 / 5;
	}

	.acoes {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
	}

	.escolher {
		display: inline-flex;
		align-items: center;
		min-height: 2.25rem;
		padding: 0 var(--esp-3);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
	}

	.escolher:hover {
		border-color: var(--cor-marca-borda);
	}

	.escolher:focus-within {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	.escolher.ocupado {
		cursor: progress;
		color: var(--cor-texto-3);
	}

	.texto {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		min-width: 0;
	}

	.texto label {
		font-size: var(--texto-sm);
		font-weight: 600;
	}

	.topo-texto {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	.barra-ia {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
	}

	.tons-ia {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 4px;
	}

	.chip-tom {
		display: inline-flex;
		align-items: center;
		min-height: 32px;
		padding: 0 var(--esp-2);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie);
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
		font-weight: 600;
		font-family: inherit;
		cursor: pointer;
	}

	.chip-tom.ativo {
		border-color: var(--cor-marca);
		background: var(--cor-marca-suave);
		color: var(--cor-texto);
	}

	@media (pointer: coarse) {
		.chip-tom {
			min-height: var(--toque-min);
		}
	}

	.texto textarea {
		width: 100%;
		resize: vertical;
		line-height: 1.5;
	}

	.contagem {
		font-size: var(--texto-xs);
		color: var(--cor-texto-3);
	}

	.contagem.passou {
		color: var(--cor-erro);
		font-weight: 600;
	}

	.falta-link {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2) var(--esp-3);
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.texto-pronto {
		white-space: pre-line;
		line-height: 1.55;
		padding: var(--esp-3) var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
	}

	.alternativas {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding: var(--esp-3) var(--esp-4);
		background: var(--cor-marca-suave);
		border: 1px solid var(--cor-marca-borda);
		border-radius: var(--raio);
	}

	.alternativas p {
		font-size: var(--texto-sm);
	}

	@media (max-width: 560px) {
		.corpo {
			grid-template-columns: minmax(0, 1fr);
		}

		.arte img,
		.moldura-vazia {
			max-width: 18rem;
		}
	}
</style>
