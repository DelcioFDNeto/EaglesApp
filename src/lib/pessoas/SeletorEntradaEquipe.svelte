<script lang="ts">
	import {
		anosDeEntrada,
		edicoesParaEscolher,
		rotuloEdicaoOutside,
		type EdicaoOutside,
		type EntradaEquipe,
		type ModoEntradaEquipe
	} from '$shared/cadastro';

	let {
		edicoes = [],
		atual,
		modo = $bindable<ModoEntradaEquipe | ''>(''),
		outsideId = $bindable(''),
		ano = $bindable(''),
		primeiraPessoa = false,
		erro = undefined,
		idPrefix = 'entrada'
	}: {
		edicoes: EdicaoOutside[];
		/** O que está gravado para a pessoa: a edição dela aparece na lista mesmo arquivada. */
		atual: EntradaEquipe | null | undefined;
		modo: ModoEntradaEquipe | '';
		outsideId: string;
		ano: string;
		primeiraPessoa?: boolean;
		erro?: string;
		idPrefix?: string;
	} = $props();

	const anos = anosDeEntrada();

	const edicoesVisiveis = $derived(edicoesParaEscolher(edicoes, atual));
	const temEdicoes = $derived(edicoesVisiveis.length > 0);

	function aoMudarModo(novoModo: ModoEntradaEquipe | '') {
		modo = novoModo;
		if (novoModo !== 'outside') outsideId = '';
		if (novoModo === 'outside' || novoModo === '') ano = '';
	}
</script>

<fieldset class="entrada-bloco" aria-describedby={erro ? `${idPrefix}-erro` : undefined}>
	<legend>{primeiraPessoa ? 'Quando você entrou nos Eagles?' : 'Entrada nos Eagles'}</legend>
	<p class="ajuda">
		{primeiraPessoa
			? 'Opcional. Informe a edição do Outside em que entrou, apenas o ano ou se ainda não participou de um Outside.'
			: 'Opcional. Ajuda a acompanhar o tempo de equipe de cada membro.'}
	</p>

	<div class="campo-select">
		<label for={`${idPrefix}-modo`}>Como registrar a entrada</label>
		<select
			id={`${idPrefix}-modo`}
			value={modo}
			onchange={(e) => aoMudarModo(e.currentTarget.value as ModoEntradaEquipe | '')}
		>
			<option value="">Não informado</option>
			{#if temEdicoes}
				<option value="outside">Por uma edição do Outside</option>
			{/if}
			<option value="ano">{temEdicoes ? 'Escolher só o ano' : 'Escolher o ano de entrada'}</option>
			<option value="sem_outside">
				{primeiraPessoa ? 'Ainda não fui a um Outside' : 'Ainda não foi a um Outside'}
			</option>
		</select>
	</div>

	{#if modo === 'outside' && temEdicoes}
		<div class="campo-select surgir">
			<label for={`${idPrefix}-outside`}>Edição do Outside</label>
			<select
				id={`${idPrefix}-outside`}
				bind:value={outsideId}
				aria-invalid={erro ? 'true' : undefined}
			>
				<option value="">Selecione a edição do Outside</option>
				{#each edicoesVisiveis as ed (ed.id)}
					<option value={ed.id}>
						{rotuloEdicaoOutside(ed)}{ed.arquivada ? ' (arquivada)' : ''}
					</option>
				{/each}
			</select>
		</div>
	{:else if modo === 'ano'}
		<div class="campo-select surgir">
			<label for={`${idPrefix}-ano`}>Ano de entrada</label>
			<select id={`${idPrefix}-ano`} bind:value={ano} aria-invalid={erro ? 'true' : undefined}>
				<option value="">Selecione o ano</option>
				{#each anos as a (a)}
					<option value={String(a)}>{a}</option>
				{/each}
			</select>
		</div>
	{:else if modo === 'sem_outside'}
		<div class="campo-select surgir">
			<label for={`${idPrefix}-ano-sem-outside`}>
				{primeiraPessoa
					? 'Em que ano você começou a participar? (opcional)'
					: 'Ano em que começou a participar (opcional)'}
			</label>
			<select
				id={`${idPrefix}-ano-sem-outside`}
				bind:value={ano}
				aria-invalid={erro ? 'true' : undefined}
			>
				<option value="">Não informar o ano</option>
				{#each anos as a (a)}
					<option value={String(a)}>{a}</option>
				{/each}
			</select>
		</div>
	{/if}

	{#if erro}
		<p id={`${idPrefix}-erro`} class="erro-campo" role="alert">{erro}</p>
	{/if}
</fieldset>

<style>
	.entrada-bloco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-3);
		margin: 0;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie-2);
	}

	.entrada-bloco legend {
		padding: 0 var(--esp-1);
		font-size: var(--texto-sm);
		font-weight: 700;
		color: var(--cor-texto);
	}

	.ajuda {
		margin: 0;
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.campo-select {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.campo-select label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.erro-campo {
		margin: 0;
		font-size: var(--texto-sm);
		color: var(--cor-erro);
		font-weight: 500;
	}
</style>
