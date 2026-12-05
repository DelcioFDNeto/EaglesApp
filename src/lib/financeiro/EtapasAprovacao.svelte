<!--
	As etapas da aprovação de despesas (Onda 4), na tela de Ajustes: se o conselheiro
	revisa antes da liderança e a partir de que valor cada etapa entra.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Interruptor from '$ui/Interruptor.svelte';
	import { api } from '$lib/api';
	import { toasts } from '$lib/toasts.svelte';

	let ativa = $state(false);
	let podeConfigurar = $state(false);
	let carregado = $state(false);
	let erro = $state<string | undefined>();
	let erroCarga = $state<string | null>(null);
	let consAtiva = $state(false);
	let consAcima = $state('0,00');
	let liderAcima = $state('0,00');
	let salvando = $state(false);

	const paraCentavos = (t: string) => {
		const n = Number(t.replace(/\./g, '').replace(',', '.'));
		return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
	};
	const paraTexto = (c: number) => (c / 100).toFixed(2).replace('.', ',');

	onMount(async () => {
		try {
			const res = await api.get('/api/financeiro/aprovacoes');
			if (!res.ok) {
				erroCarga = 'Não foi possível carregar as etapas.';
				return;
			}
			const d = await res.json();
			ativa = d.ativa;
			podeConfigurar = d.podeConfigurar;
			consAtiva = d.config.conselheiro.ativa;
			consAcima = paraTexto(d.config.conselheiro.acimaDeCentavos);
			liderAcima = paraTexto(d.config.lider.acimaDeCentavos);
		} catch {
			erroCarga = 'Sem conexão. Não foi possível carregar as etapas.';
		} finally {
			carregado = true;
		}
	});

	async function salvar() {
		const c = paraCentavos(consAcima);
		const l = paraCentavos(liderAcima);
		if (c === null || l === null) {
			erro = 'Informe valores válidos (ex.: 100,00).';
			return;
		}
		salvando = true;
		erro = undefined;
		try {
			const res = await api.put('/api/financeiro/aprovacoes', {
				conselheiro: { ativa: consAtiva, acimaDeCentavos: c },
				lider: { acimaDeCentavos: l }
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) toasts.sucesso(d.mensagem ?? 'Etapas salvas.');
			else erro = d.erro ?? 'Não foi possível salvar.';
		} catch {
			erro = 'Sem conexão. Nada foi salvo.';
		} finally {
			salvando = false;
		}
	}
</script>

{#if erroCarga}
	<Aviso tom="erro">{erroCarga}</Aviso>
{:else if carregado && podeConfigurar}
	<form
		class="etapas-aprovacao"
		onsubmit={(e) => {
			e.preventDefault();
			void salvar();
		}}
	>
		{#if !ativa}
			<Aviso tom="info">
				O fluxo de aprovação está desligado. Ligue "Aprovação de despesas" em Administração →
				Funcionalidades para as etapas valerem.
			</Aviso>
		{/if}
		{#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}
		<Interruptor bind:ligado={consAtiva} rotulo="Conselheiro revisa antes da liderança" />
		{#if consAtiva}
			<Campo
				id="cfg-cons"
				rotulo="Revisão do conselheiro a partir de (R$)"
				ajuda="0,00 = toda despesa passa pelo conselheiro do subgrupo."
				inputmode="decimal"
				bind:valor={consAcima}
			/>
		{/if}
		<Campo
			id="cfg-lider"
			rotulo="Aprovação da liderança a partir de (R$)"
			ajuda="Abaixo disso, a despesa lançada por quem cuida do subgrupo entra direto. Pedido de membro sempre passa por alguém."
			inputmode="decimal"
			bind:valor={liderAcima}
		/>
		<div>
			<Botao tipo="submit" carregando={salvando}>Salvar etapas</Botao>
		</div>
		<p class="meta">
			Mudanças valem para as próximas despesas; as que já estão na fila seguem como foram lançadas.
		</p>
	</form>
{:else if carregado}
	<p class="meta">Só quem configura o app muda as etapas da aprovação.</p>
{/if}

<style>
	.etapas-aprovacao {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.meta {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
</style>
