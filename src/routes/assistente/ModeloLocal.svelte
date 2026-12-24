<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import BarraProgresso from '$ui/BarraProgresso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import { api } from '$lib/api';
	import { NOME_DO_ASSISTENTE } from '$shared/assistente';
	import {
		MODELOS_LOCAIS,
		avisoDeMemoria,
		gb,
		nomeCompleto,
		textoDaBaixa,
		textoDoServidor,
		type SituacaoLocal
	} from '$shared/modelo-local';

	/**
	 * O modelo do nosso servidor: a máquina, os modelos e o download. Quem baixa é o servidor; a tela
	 * acompanha, e fechar não para nada.
	 */
	let {
		modelo = $bindable(),
		pronto = $bindable(false),
		pedido,
		avisar
	}: {
		modelo: string;
		/** `null`: ainda não se sabe, ou o Ollama não respondeu. */
		pronto?: boolean | null;
		/** O formulário inteiro: o endereço que ainda não foi salvo também vale. */
		pedido: () => object;
		/** O que aconteceu, para a folha dizer. `null`: o que ela dizia já não vale. */
		avisar: (texto: string | null) => void;
	} = $props();

	const PAUSA_MS = 2_000;

	let situacao = $state<SituacaoLocal | null>(null);
	let erro = $state<string | null>(null);
	let procurando = $state(false);
	let agindo = $state(false);
	let acompanhou = $state(false);
	let outro = $state(false);
	let lista = $state<HTMLElement>();
	let area = $state<HTMLElement>();
	let relogio: ReturnType<typeof setTimeout> | undefined;
	let consulta = 0;

	const baixa = $derived(situacao?.baixa ?? null);
	const baixando = $derived(
		baixa !== null && baixa.etapa !== 'pronto' && baixa.etapa !== 'erro' ? baixa : null
	);
	const baixados = $derived(new Map(situacao?.modelos.map((m) => [m.nome, m])));
	const opcoes = $derived([
		...MODELOS_LOCAIS.map(({ nome, resumo, download }) => ({ nome, resumo, download })),
		...(situacao?.modelos ?? [])
			.filter((m) => MODELOS_LOCAIS.every((c) => c.nome !== m.nome))
			.map((m) => ({ nome: m.nome, resumo: null, download: null }))
	]);
	const escolhido = $derived(nomeCompleto(modelo));
	const digitando = $derived(outro || opcoes.every((o) => o.nome !== escolhido));
	const aviso = $derived(avisoDeMemoria(situacao?.servidor ?? null, escolhido));

	$effect(() => {
		pronto = situacao?.ok ? baixados.has(escolhido) : null;
	});

	onMount(() => void olhar());
	onDestroy(() => {
		consulta++;
		clearTimeout(relogio);
	});

	export async function olhar(): Promise<void> {
		clearTimeout(relogio);
		const esta = ++consulta;
		const tinhaFoco = Boolean(area?.contains(document.activeElement));
		try {
			const res = await api.post('/api/admin/integracoes/ia/local', pedido());
			const d = await res.json().catch(() => ({}));
			if (esta !== consulta) return;
			if (res.ok) {
				situacao = d;
				erro = null;
			} else {
				erro = d.erro ?? 'Não foi possível ver o servidor.';
			}
		} catch {
			if (esta !== consulta) return;
			// No meio de um download, uma queda da rede do celular não apaga o que já se sabia.
			if (!baixando) erro = 'Sem conexão para ver o servidor.';
		}
		if (baixando) {
			acompanhou = true;
			relogio = setTimeout(olhar, PAUSA_MS);
		} else if (acompanhou && baixa?.etapa === 'pronto') {
			acompanhou = false;
			outro = false;
			avisar(`${baixa.modelo} está pronto. Teste e depois salve.`);
		}
		// O botão que estava com o foco pode ter saído da tela.
		await tick();
		if (tinhaFoco && document.activeElement === document.body) {
			const alvo = baixando ? area : lista?.querySelector<HTMLElement>('input:checked');
			alvo?.focus();
		}
	}

	async function procurar() {
		procurando = true;
		await olhar();
		procurando = false;
	}

	/** Começar e parar são do servidor: depois, a tela só olha de novo. */
	async function pedir(acao: () => Promise<Response>, falha: string) {
		if (agindo) return;
		agindo = true;
		try {
			const res = await acao();
			const d = await res.json().catch(() => ({}));
			if (res.ok) await olhar();
			else erro = d.erro ?? falha;
		} catch {
			erro = falha;
		} finally {
			agindo = false;
		}
	}
	const baixar = () => {
		avisar(null);
		return pedir(
			() => api.post('/api/admin/integracoes/ia/baixar', pedido()),
			'Não foi possível começar o download.'
		);
	};
	const parar = () =>
		pedir(
			() => api.delete('/api/admin/integracoes/ia/baixar'),
			'Não foi possível parar o download.'
		);

	function escolher(nome: string) {
		outro = nome === '';
		modelo = nome;
		avisar(null);
	}
</script>

{#if erro}
	<Aviso tom="erro">{erro}</Aviso>
	<Botao variante="secundario" carregando={procurando} onclick={procurar}>Tentar de novo</Botao>
{:else if !situacao}
	<Esqueleto variante="blocos" linhas={2} rotulo="Procurando o modelo no servidor" />
{:else}
	{#if situacao.servidor}
		<p class="ajuda">O servidor tem {textoDoServidor(situacao.servidor)}</p>
	{/if}

	{#if !situacao.ok}
		<Aviso tom="aviso" titulo="O Ollama não respondeu">
			{situacao.erro} É o programa que roda o modelo: para instalar, siga “Modelo local” no DEPLOY.md.
		</Aviso>
		<Botao variante="secundario" carregando={procurando} onclick={procurar}>Procurar de novo</Botao>
	{:else}
		<fieldset class="modelos" bind:this={lista}>
			<legend>Modelo</legend>
			{#each opcoes as o (o.nome)}
				{@const baixado = baixados.get(o.nome)}
				<label class="modelo">
					<input
						type="radio"
						name="ia-modelo-local"
						value={o.nome}
						checked={!digitando && escolhido === o.nome}
						onchange={() => escolher(o.nome)}
					/>
					<span class="nome">{o.nome}</span>
					<span class="detalhe">
						{#if o.resumo}<span>{o.resumo}</span>{/if}
						{#if baixado}
							<span class="baixado">Baixado, {gb(baixado.tamanho)}</span>
							<span>
								{baixado.ouve
									? `Ouve: a equipe pode falar com o ${NOME_DO_ASSISTENTE} pelo microfone.`
									: 'Não ouve: com ele, a equipe só escreve.'}
							</span>
						{:else if baixando?.modelo === o.nome}
							<span>Baixando agora</span>
						{:else}
							<span>Ainda não baixado: {o.download}</span>
						{/if}
					</span>
				</label>
			{/each}
			<label class="modelo">
				<input
					type="radio"
					name="ia-modelo-local"
					value=""
					checked={digitando}
					onchange={() => escolher('')}
				/>
				<span class="nome">Outro modelo do Ollama</span>
			</label>
			{#if digitando}
				<Campo
					id="ia-modelo"
					rotulo="Nome do modelo"
					autocomplete="off"
					autocapitalize="none"
					spellcheck="false"
					bind:valor={modelo}
					placeholder="nome:versão"
					ajuda="Como aparece em ollama.com/library. Não testamos com as perguntas da equipe."
				/>
			{/if}
		</fieldset>

		<div class="area" bind:this={area} tabindex="-1">
			{#if baixando}
				<p class="etapa">Baixando {baixando.modelo}</p>
				<BarraProgresso
					valor={baixando.baixado}
					maximo={baixando.total || 1}
					rotulo={`Baixando ${baixando.modelo}`}
					textoValor={textoDaBaixa(baixando)}
				/>
				<p class="ajuda tabular">{textoDaBaixa(baixando)}</p>
				<p class="ajuda">Pode fechar esta tela: o servidor continua baixando.</p>
				<Botao variante="secundario" carregando={agindo} onclick={parar}>Parar</Botao>
			{:else if !pronto && modelo.trim()}
				{#if baixa?.etapa === 'erro' && baixa.modelo === modelo.trim()}
					<Aviso tom="erro">{textoDaBaixa(baixa)}</Aviso>
				{/if}
				{#if aviso}<Aviso tom="aviso">{aviso}</Aviso>{/if}
				<Botao variante="secundario" carregando={agindo} onclick={baixar}>
					Baixar {modelo.trim()}
				</Botao>
			{/if}
		</div>
	{/if}
{/if}

<style>
	.ajuda {
		margin: 0;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	.modelos {
		margin: 0;
		padding: 0;
		border: 0;
		display: flex;
		flex-direction: column;
	}
	.modelos legend {
		padding: 0;
		font-size: var(--texto-sm);
		font-weight: 700;
		color: var(--cor-texto-2);
	}
	.modelo {
		display: grid;
		grid-template-columns: auto 1fr;
		column-gap: var(--esp-3);
		align-items: center;
		min-height: var(--toque-min);
		padding: var(--esp-2) 0;
		cursor: pointer;
	}
	.modelo:focus-within {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
		border-radius: var(--raio-sm);
	}
	.modelo input {
		width: 18px;
		height: 18px;
		margin: 0;
		accent-color: var(--cor-marca);
	}
	.nome {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.detalhe {
		grid-column: 2;
		display: flex;
		flex-direction: column;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	.baixado {
		color: var(--cor-sucesso);
		font-weight: 600;
	}
	.area {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--esp-2);
	}
	.area:empty {
		display: none;
	}
	.area:focus {
		outline: none;
	}
	.etapa {
		margin: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}
</style>
