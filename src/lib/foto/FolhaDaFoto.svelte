<script lang="ts">
	import { tick, untrack } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Gaveta from '$ui/Gaveta.svelte';
	import { FOTO_NAO_ABRE, abrirFoto, abrirRecorte, recorteEmArquivo } from '$lib/imagem';
	import { toasts } from '$lib/toasts.svelte';
	import { FORMATOS_DA_FOTO, enviarFotoDePerfil, erroDoArquivo } from './de-perfil';
	import { enquadramentoInicial, recorte, type FotoEmUso } from './enquadrar';
	import QuadroDaFoto from './QuadroDaFoto.svelte';

	/**
	 * Onde a pessoa enquadra a foto de perfil antes de enviar. Quem usa chama `abrir`; `aoEnviar` vem
	 * com a foto já no perfil e a folha fechada.
	 */
	let { aoEnviar }: { aoEnviar: (url: string) => void | Promise<void> } = $props();

	let aberta = $state(false);
	let foto = $state.raw<FotoEmUso | null>(null);
	let abrindo = $state(false);
	let enviando = $state(false);
	let erro = $state('');
	/** Quem escolhe outra enquanto a primeira abre fica com a última. */
	let vez = 0;

	/**
	 * Abre com o arquivo escolhido, ou com o endereço da foto que já está no perfil. Se o arquivo não
	 * é uma imagem, não abre e devolve a frase para a tela.
	 */
	export function abrir(origem: File | string): string | null {
		const problema = typeof origem === 'string' ? null : erroDoArquivo(origem);
		if (problema && !aberta) return problema;
		aberta = true;
		if (problema) erro = problema;
		else void carregar(origem);
		return null;
	}

	async function carregar(origem: File | string) {
		const minha = ++vez;
		erro = '';
		abrindo = true;
		try {
			const nova = await (typeof origem === 'string' ? abrirRecorte(origem) : abrirFoto(origem));
			if (minha !== vez) return nova.fechar();
			foto?.aberta.fechar();
			foto = { aberta: nova, quadro: enquadramentoInicial(nova) };
		} catch {
			if (minha === vez) erro = FOTO_NAO_ABRE;
		}
		if (minha === vez) abrindo = false;
	}

	$effect(() => {
		if (!aberta) untrack(soltar);
	});
	function soltar() {
		vez++;
		foto?.aberta.fechar();
		foto = null;
		abrindo = false;
		erro = '';
	}

	function escolherOutra(e: Event & { currentTarget: HTMLInputElement }) {
		const campo = e.currentTarget;
		const arquivo = campo.files?.[0];
		// Limpa para que escolher a mesma foto de novo também funcione.
		campo.value = '';
		if (arquivo) abrir(arquivo);
	}

	async function usar() {
		if (!foto || enviando) return;
		enviando = true;
		erro = '';
		try {
			const { aberta: original, quadro } = foto;
			const url = await enviarFotoDePerfil(
				await recorteEmArquivo(original, recorte(quadro, original))
			);
			aberta = false;
			await tick();
			await aoEnviar(url);
		} catch (e) {
			const texto = e instanceof Error ? e.message : 'Não foi possível enviar a foto.';
			// Quem fechou a folha no meio do envio também precisa saber.
			if (aberta) erro = texto;
			else toasts.erro(texto);
		} finally {
			enviando = false;
		}
	}
</script>

<Gaveta bind:aberta titulo="Sua foto">
	<div class="folha">
		{#if foto}
			<QuadroDaFoto bind:foto comPrevia />
		{:else}
			<div class="espera" aria-live="polite">
				{#if abrindo}<p>Abrindo a foto…</p>{/if}
			</div>
		{/if}
		{#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}
		<div class="botoes">
			{#if foto}
				<Botao largura="cheia" carregando={enviando} desabilitado={abrindo} onclick={usar}>
					Usar esta foto
				</Botao>
			{/if}
			<label class="outra" class:inativa={enviando}>
				<input
					type="file"
					class="visualmente-oculto"
					accept={FORMATOS_DA_FOTO}
					disabled={enviando}
					onchange={escolherOutra}
				/>
				Escolher outra
			</label>
			<Botao variante="texto" desabilitado={enviando} onclick={() => (aberta = false)}>
				Cancelar
			</Botao>
		</div>
	</div>
</Gaveta>

<style>
	.folha {
		/* Os botões cabem junto com a foto, mesmo no celular baixo. */
		--lado-do-quadro: min(288px, 40dvh);
		display: grid;
		gap: var(--esp-3);
	}

	/* Do tamanho do quadro: a folha não pula quando a foto abre. */
	.espera {
		display: grid;
		place-items: center;
		justify-self: center;
		width: min(100%, var(--lado-do-quadro));
		aspect-ratio: 1;
		border: 2px dashed var(--cor-linha);
		border-radius: 24px;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.botoes {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--esp-2);
	}

	.botoes > :global(.cheia) {
		grid-column: 1 / -1;
	}

	.outra {
		position: relative;
		display: grid;
		place-items: center;
		min-height: var(--toque-min);
		padding: 0 var(--esp-2);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		font-weight: 600;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			opacity var(--transicao);
	}

	.outra:focus-within {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	.outra.inativa {
		opacity: 0.6;
		pointer-events: none;
	}

	@media (hover: hover) and (pointer: fine) {
		.outra:hover {
			background: var(--cor-superficie-2);
		}
	}
</style>
