<script lang="ts">
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Gaveta from '$ui/Gaveta.svelte';
	import { api } from '$lib/api';
	import {
		novoId,
		textoDaAta,
		type MensagemTela,
		type ResultadoAta
	} from '$lib/assistente/historico';
	import { NOME_DO_ASSISTENTE } from '$shared/assistente';

	/** Atalho "Resumir ata": o resumo e as tarefas entram na conversa. */
	let {
		aberta = $bindable(false),
		onresultado
	}: { aberta: boolean; onresultado: (m: MensagemTela) => void } = $props();

	let textoAta = $state('');
	let gerando = $state(false);
	let erro = $state<string | undefined>();

	async function resumir() {
		if (textoAta.trim().length < 10) {
			erro = 'Cole ao menos algumas linhas da ata para resumir.';
			return;
		}
		gerando = true;
		erro = undefined;
		try {
			const res = await api.post('/api/ia/redigir', { modo: 'ata', textoAta: textoAta.trim() });
			const d = await res.json().catch(() => ({}));
			if (res.ok && d.resultado) {
				const r = d.resultado as ResultadoAta;
				onresultado({
					id: novoId(),
					papel: 'assistente',
					tipo: 'ata',
					texto: textoDaAta(r),
					resultado: r,
					aviso: d.aviso ?? null
				});
				aberta = false;
			} else {
				erro = d.erro ?? 'Não foi possível resumir a ata.';
			}
		} catch {
			erro = 'Erro ao processar a ata.';
		} finally {
			gerando = false;
		}
	}
</script>

<Gaveta bind:aberta titulo="Resumir ata">
	<form
		class="folha"
		onsubmit={(e) => {
			e.preventDefault();
			void resumir();
		}}
	>
		<p class="desc">
			Cole os tópicos da reunião (um por linha). O {NOME_DO_ASSISTENTE} separa decisões e tarefas com
			responsável sugerido.
		</p>
		{#if erro}
			<Aviso tom="erro">{erro}</Aviso>
		{/if}
		<div class="campo-livre">
			<label for="ia-ata">Anotações da reunião</label>
			<textarea
				id="ia-ata"
				rows="6"
				placeholder="- Ficou definido o encontro no dia 15&#10;- Ana: confirmar reserva do salão&#10;- Preparar escala de música (João)"
				bind:value={textoAta}
				required
			></textarea>
		</div>
		<Botao tipo="submit" largura="cheia" carregando={gerando}>Resumir ata</Botao>
	</form>
</Gaveta>

<style>
	.folha {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}
	.desc {
		margin: 0;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	.campo-livre {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
	.campo-livre label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}
</style>
