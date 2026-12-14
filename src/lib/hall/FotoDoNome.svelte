<!--
	A foto de quem não tem cadastro, na folha do registro do Eagles Awards: a miniatura e os
	botões para adicionar, trocar ou remover. A imagem vai ao servidor na hora (ele a limpa no
	serviço de mídias); a folha só guarda o arquivo para salvar com o registro.
-->
<script lang="ts">
	import AvatarFoto from '$ui/AvatarFoto.svelte';
	import Botao from '$ui/Botao.svelte';
	import { reduzirParaEnvio } from '$lib/imagem';
	import { MAX_BYTES_FOTO_NOME, REDUZIR_FOTO_NOME_ACIMA_DE } from '$shared/hall/regras';
	import { ErroHall, enviarFotoDoNome } from './api';
	import type { FotoLocal } from './edicao-local';

	let {
		nome,
		foto,
		comNome = false,
		abertura,
		enviando = $bindable(false),
		aoMudar,
		aoErro
	}: {
		nome: string;
		foto: FotoLocal | null;
		/** No grupo: o nome aparece ao lado da foto e entra no nome dos botões. */
		comNome?: boolean;
		/** Muda a cada abertura da folha: o envio de uma abertura anterior é descartado. */
		abertura: number;
		enviando?: boolean;
		aoMudar: (foto: FotoLocal | null) => void;
		aoErro: (mensagem: string | null) => void;
	} = $props();

	let campo: HTMLInputElement | undefined = $state();

	const de = $derived(comNome ? ` de ${nome}` : '');
	const acao = $derived(foto ? 'Trocar foto' : 'Adicionar foto');

	function abrir() {
		if (enviando) return;
		campo?.click();
	}

	async function escolher(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		let arquivo = input.files?.[0];
		input.value = '';
		if (!arquivo) return;
		// Se a folha foi fechada e aberta de novo no meio do envio, o registro é outro: o que
		// chega depois fica de fora (a foto não salva sai na limpeza de 24 h).
		const daAbertura = abertura;
		const valeAinda = () => abertura === daAbertura;
		aoErro(null);
		enviando = true;
		try {
			// Foto de celular passa fácil do limite: o aparelho reduz antes de enviar.
			if (arquivo.size > REDUZIR_FOTO_NOME_ACIMA_DE) arquivo = await reduzirParaEnvio(arquivo);
			if (!valeAinda()) return;
			if (arquivo.size > MAX_BYTES_FOTO_NOME) {
				aoErro('A foto pode ter até 8 MB.');
				return;
			}
			const foto = await enviarFotoDoNome(arquivo);
			if (valeAinda()) aoMudar(foto);
		} catch (err) {
			if (valeAinda()) {
				aoErro(
					err instanceof ErroHall ? err.message : 'Não foi possível enviar a foto. Tente de novo.'
				);
			}
		} finally {
			if (valeAinda()) enviando = false;
		}
	}

	function remover() {
		aoErro(null);
		aoMudar(null);
	}
</script>

<div class="foto-do-nome">
	<AvatarFoto src={foto?.url ?? null} {nome} tamanho={40} class="miniatura" />
	<div class="lado">
		{#if comNome}
			<span class="nome">{nome}</span>
		{/if}
		<div class="acoes">
			<Botao
				variante="secundario"
				tamanho="compacto"
				aria-label={comNome ? `${enviando ? 'Enviando foto' : acao}${de}` : undefined}
				aria-disabled={enviando || undefined}
				aria-busy={enviando || undefined}
				onclick={abrir}
			>
				{enviando ? 'Enviando foto…' : acao}
			</Botao>
			{#if foto && !enviando}
				<Botao
					variante="texto"
					tamanho="compacto"
					aria-label={comNome ? `Remover foto${de}` : undefined}
					onclick={remover}
				>
					Remover foto
				</Botao>
			{/if}
		</div>
	</div>
	<input
		bind:this={campo}
		type="file"
		accept="image/jpeg,image/png,image/webp"
		hidden
		onchange={escolher}
	/>
</div>

<style>
	.foto-do-nome {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-width: 0;
	}

	.foto-do-nome :global(.miniatura) {
		flex-shrink: 0;
	}

	/* No grupo, o nome fica em cima dos botões: as linhas se alinham com nome curto ou longo. */
	.lado {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.nome {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.acoes {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-1);
	}
</style>
