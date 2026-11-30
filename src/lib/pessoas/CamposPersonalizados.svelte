<script lang="ts">
	import { onMount } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import { api } from '$lib/api';

	/**
	 * Campos extras do cadastro e pendências (Onda 3, flag
	 * `campos_personalizados`). Com a funcionalidade desligada, não renderiza.
	 * Usado em `/perfil` (a própria pessoa) e em `/pessoas/[id]`.
	 */

	type Campo = {
		id: string;
		rotulo: string;
		ajuda: string | null;
		tipo: 'texto' | 'numero' | 'selecao' | 'booleano' | 'data';
		opcoes: string[] | null;
		obrigatorio: boolean;
		valor: unknown;
	};

	let {
		pessoaId,
		proprio = false,
		aoSalvar
	}: { pessoaId: string; proprio?: boolean; aoSalvar?: (mensagem: string) => void } = $props();

	let ativo = $state(false);
	let restrito = $state(false);
	let podeEditar = $state(false);
	let campos = $state<Campo[]>([]);
	let pendencias = $state<Array<{ campo: string; rotulo: string; personalizado: boolean }>>([]);
	let editando = $state(false);
	let salvando = $state(false);
	let erro = $state<string | undefined>();
	let form = $state<Record<string, string>>({});

	onMount(carregar);

	async function carregar() {
		try {
			const res = await api.get(`/api/pessoas/${pessoaId}/campos`);
			if (!res.ok) return;
			const d = await res.json();
			ativo = d.ativo;
			restrito = d.restrito ?? false;
			podeEditar = d.podeEditar ?? false;
			campos = d.campos ?? [];
			pendencias = d.pendencias ?? [];
		} catch {
			ativo = false;
		}
	}

	function paraTexto(c: Campo): string {
		if (c.valor === null || c.valor === undefined) return '';
		if (c.tipo === 'booleano') return c.valor ? 'sim' : 'nao';
		return String(c.valor);
	}

	function exibir(c: Campo): string | null {
		if (c.valor === null || c.valor === undefined || c.valor === '') return null;
		if (c.tipo === 'booleano') return c.valor ? 'Sim' : 'Não';
		if (c.tipo === 'data') {
			return new Date(`${c.valor}T12:00:00`).toLocaleDateString('pt-BR');
		}
		if (c.tipo === 'numero') return Number(c.valor).toLocaleString('pt-BR');
		return String(c.valor);
	}

	function abrir() {
		form = Object.fromEntries(campos.map((c) => [c.id, paraTexto(c)]));
		erro = undefined;
		editando = true;
	}

	async function salvar(e: SubmitEvent) {
		e.preventDefault();
		salvando = true;
		erro = undefined;
		const valores: Record<string, unknown> = {};
		for (const c of campos) {
			const t = (form[c.id] ?? '').trim();
			if (t === '') valores[c.id] = null;
			else if (c.tipo === 'booleano') valores[c.id] = t === 'sim';
			else valores[c.id] = t;
		}
		try {
			const res = await api.put(`/api/pessoas/${pessoaId}/campos`, { valores });
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				editando = false;
				await carregar();
				aoSalvar?.(d.mensagem ?? 'Cadastro atualizado.');
			} else {
				erro = d.erro ?? 'Não foi possível salvar.';
			}
		} catch {
			erro = 'Sem conexão. Nada foi salvo.';
		} finally {
			salvando = false;
		}
	}
</script>

{#if ativo}
	<section class="bloco" aria-labelledby="titulo-campos-{pessoaId}">
		<div class="cabecalho-bloco">
			<h2 id="titulo-campos-{pessoaId}">Mais sobre {proprio ? 'você' : 'a pessoa'}</h2>
			{#if podeEditar && campos.length > 0 && !editando}
				<Botao variante="texto" onclick={abrir}>{proprio ? 'Preencher' : 'Editar'}</Botao>
			{/if}
		</div>

		{#if pendencias.length > 0}
			<Aviso tom="aviso" titulo={proprio ? 'Falta completar seu cadastro' : 'Cadastro incompleto'}>
				{proprio ? 'Preencha' : 'Ainda falta'}: {pendencias.map((p) => p.rotulo).join(', ')}.
			</Aviso>
		{/if}

		{#if restrito}
			<p class="sub">
				Menor de 18 anos sem consentimento do responsável: campos extras ficam vazios (LGPD).
			</p>
		{:else if campos.length === 0}
			<p class="sub">Nenhum campo extra configurado.</p>
		{:else if editando}
			<form class="formulario" onsubmit={salvar} novalidate>
				{#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}
				{#each campos as c (c.id)}
					<div class="campo">
						<label for="cp-{c.id}">
							{c.rotulo}{#if c.obrigatorio}<span class="obrigatorio" aria-hidden="true">*</span
								>{/if}
						</label>
						{#if c.tipo === 'selecao'}
							<select id="cp-{c.id}" bind:value={form[c.id]}>
								<option value="">—</option>
								{#each c.opcoes ?? [] as o (o)}
									<option value={o}>{o}</option>
								{/each}
							</select>
						{:else if c.tipo === 'booleano'}
							<select id="cp-{c.id}" bind:value={form[c.id]}>
								<option value="">—</option>
								<option value="sim">Sim</option>
								<option value="nao">Não</option>
							</select>
						{:else}
							<input
								id="cp-{c.id}"
								type={c.tipo === 'data' ? 'date' : 'text'}
								inputmode={c.tipo === 'numero' ? 'decimal' : undefined}
								maxlength={c.tipo === 'texto' ? 500 : undefined}
								bind:value={form[c.id]}
								aria-describedby={c.ajuda ? `cp-${c.id}-ajuda` : undefined}
							/>
						{/if}
						{#if c.ajuda}<p id="cp-{c.id}-ajuda" class="ajuda">{c.ajuda}</p>{/if}
					</div>
				{/each}
				<div class="botoes">
					<Botao tipo="submit" carregando={salvando}>Salvar</Botao>
					<Botao variante="texto" desabilitado={salvando} onclick={() => (editando = false)}>
						Cancelar
					</Botao>
				</div>
			</form>
		{:else}
			<dl class="dados">
				{#each campos as c (c.id)}
					{#if exibir(c)}
						<div class="dado">
							<dt>{c.rotulo}</dt>
							<dd>{exibir(c)}</dd>
						</div>
					{/if}
				{/each}
			</dl>
			{#if !campos.some((c) => exibir(c))}
				<p class="sub">Nada preenchido ainda.</p>
			{/if}
		{/if}
	</section>
{/if}

<style>
	.bloco,
	.formulario {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}
	.cabecalho-bloco {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
	}
	h2 {
		font-size: var(--texto-lg);
	}
	.sub,
	.ajuda {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	.campo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
	.campo label {
		font-size: var(--texto-sm);
		font-weight: 600;
	}
	.obrigatorio {
		color: var(--cor-erro);
		margin-left: 2px;
	}
	.campo input,
	.campo select {
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		font-size: 16px;
		font-family: inherit;
	}
	.botoes {
		display: flex;
		gap: var(--esp-2);
		flex-wrap: wrap;
	}
	.dados {
		display: grid;
		gap: var(--esp-2);
	}
	.dado {
		display: grid;
		grid-template-columns: minmax(120px, 40%) 1fr;
		gap: var(--esp-2);
	}
	.dado dt {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
</style>
