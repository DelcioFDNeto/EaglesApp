<script lang="ts">
	import { tick } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Gaveta from '$ui/Gaveta.svelte';
	import { api } from '$lib/api';
	import { novoId, type MensagemTela, type ResultadoAviso } from '$lib/assistente/historico';
	import { NOME_DO_ASSISTENTE } from '$shared/assistente';

	/** Atalho "Redigir aviso": o formulário de sempre; o rascunho entra na conversa. */
	let {
		aberta = $bindable(false),
		onresultado
	}: { aberta: boolean; onresultado: (m: MensagemTela) => void } = $props();

	let tema = $state('');
	let detalhes = $state('');
	let tom = $state<'acolhedor' | 'objetivo' | 'lembrete'>('acolhedor');
	let publico = $state('');
	let gerando = $state(false);
	let erro = $state<string | undefined>();
	const idErro = 'aviso-erro';

	async function gerar() {
		if (!tema.trim() || !detalhes.trim()) return;
		gerando = true;
		erro = undefined;
		try {
			const res = await api.post('/api/ia/redigir', {
				modo: 'aviso',
				tema: tema.trim(),
				detalhes: detalhes.trim(),
				tom,
				publico: publico.trim() || undefined
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok && d.resultado) {
				const r = d.resultado as ResultadoAviso;
				onresultado({
					id: novoId(),
					papel: 'assistente',
					tipo: 'redigido',
					texto: r.textoApp,
					resultado: r,
					aviso: `${d.aviso ? `${d.aviso} ` : ''}Revise antes de publicar ou enviar.`
				});
				aberta = false;
			} else {
				erro = d.erro ?? 'Não foi possível gerar o rascunho.';
				if (!tema.trim()) {
					void tick().then(() => document.getElementById('ia-tema')?.focus());
				} else if (!detalhes.trim()) {
					void tick().then(() => document.getElementById('ia-detalhes')?.focus());
				}
			}
		} catch {
			erro = `O ${NOME_DO_ASSISTENTE} não conseguiu escrever. Verifique a conexão e tente de novo.`;
		} finally {
			gerando = false;
		}
	}
</script>

<Gaveta bind:aberta titulo="Redigir aviso">
	<form
		class="folha"
		onsubmit={(e) => {
			e.preventDefault();
			void gerar();
		}}
	>
		<p class="desc">Gera uma versão para o mural do app e outra para copiar no WhatsApp.</p>
		{#if erro}
			<Aviso tom="erro" id={idErro} role="alert">{erro}</Aviso>
		{/if}
		<Campo
			id="ia-tema"
			rotulo="Tema do aviso"
			placeholder="Ex.: Retiro de fim de ano"
			bind:valor={tema}
			obrigatorio
			aria-invalid={erro && !tema.trim() ? 'true' : undefined}
			aria-describedby={erro ? idErro : undefined}
		/>
		<div class="grade-2">
			<div class="campo-livre">
				<label for="ia-tom">Tom</label>
				<select id="ia-tom" bind:value={tom}>
					<option value="acolhedor">Acolhedor</option>
					<option value="objetivo">Objetivo</option>
					<option value="lembrete">Lembrete rápido</option>
				</select>
			</div>
			<Campo
				id="ia-publico"
				rotulo="Público (opcional)"
				placeholder="Ex.: Subgrupo A"
				bind:valor={publico}
			/>
		</div>
		<div class="campo-livre">
			<label for="ia-detalhes">Informações principais</label>
			<textarea
				id="ia-detalhes"
				rows="3"
				placeholder="Data, horário, local e o que levar…"
				bind:value={detalhes}
				required
				aria-invalid={erro && !detalhes.trim() ? 'true' : undefined}
				aria-describedby={erro ? idErro : undefined}
			></textarea>
		</div>
		<Botao tipo="submit" largura="cheia" carregando={gerando}>Gerar rascunho de aviso</Botao>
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
	.grade-2 {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
		gap: var(--esp-3);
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
