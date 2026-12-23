<script lang="ts">
	import {
		COMO_CONHECEU,
		anosDeEntrada,
		rotuloEdicaoOutside,
		type EdicaoOutside
	} from '$shared/cadastro';
	import Caixinha from '../Caixinha.svelte';
	import CampoFicha from '../CampoFicha.svelte';
	import Escolhas from '../Escolhas.svelte';
	import { perguntaQuemConvidou, type Erros, type Ficha, type QuandoEntrou } from '../estado';
	import { ICONES } from '../icones';
	import { trazerParaVista } from '../transicoes';

	let {
		ficha = $bindable(),
		erros,
		edicoes
	}: { ficha: Ficha; erros: Erros; edicoes: EdicaoOutside[] } = $props();

	const anos = anosDeEntrada();
	/** Até aqui cabem à vista; acima disso, uma lista. */
	const MAX_A_VISTA = 6;

	const quando = $derived([
		{ chave: 'agora', rotulo: 'Estou chegando agora' },
		...(edicoes.length > 0 ? [{ chave: 'outside', rotulo: 'Por uma edição do Outside' }] : []),
		{ chave: 'antes', rotulo: 'Em outro momento' }
	]);
	const opcoesOutside = $derived(
		edicoes.map((e) => ({ chave: e.id, rotulo: rotuloEdicaoOutside(e) }))
	);
</script>

<div class="grupo">
	<Escolhas
		id="como"
		rotulo="Como você conheceu os Eagles?"
		opcoes={COMO_CONHECEU}
		formato="linhas"
		icones={ICONES}
		bind:selecionada={ficha.comoConheceu}
	/>
	{#if perguntaQuemConvidou(ficha)}
		<div class="surgir" use:trazerParaVista>
			<CampoFicha
				id="convidadoPor"
				rotulo="Quem te convidou?"
				opcional
				bind:valor={ficha.convidadoPor}
				ajuda="Para te apresentar a quem você já conhece."
				autocomplete="off"
				autocapitalize="words"
				enterkeyhint="done"
				maxlength={120}
			/>
		</div>
	{/if}
</div>

<div class="grupo">
	<Escolhas
		id="quando"
		rotulo="Quando você entrou nos Eagles?"
		opcoes={quando}
		formato="linhas"
		icones={ICONES}
		bind:selecionada={
			() => ficha.entradaQuando, (v) => (ficha.entradaQuando = v as QuandoEntrou | null)
		}
	/>
	{#if ficha.entradaQuando === 'outside'}
		<div class="surgir" use:trazerParaVista>
			{#if opcoesOutside.length <= MAX_A_VISTA}
				<Escolhas
					id="edicao"
					rotulo="Qual edição do Outside?"
					opcoes={opcoesOutside}
					erro={erros.entradaOutsideId}
					bind:selecionada={ficha.entradaOutsideId}
				/>
			{:else}
				{@render lista(
					'edicao',
					'Qual edição do Outside?',
					'Escolha a edição',
					opcoesOutside,
					ficha.entradaOutsideId ?? '',
					(v) => (ficha.entradaOutsideId = v || null),
					erros.entradaOutsideId
				)}
			{/if}
		</div>
	{:else if ficha.entradaQuando === 'antes'}
		<div class="surgir" use:trazerParaVista>
			{@render lista(
				'entradaAno',
				'Em que ano você entrou?',
				'Escolha o ano',
				anos.map((a) => ({ chave: String(a), rotulo: String(a) })),
				ficha.entradaAno,
				(v) => (ficha.entradaAno = v),
				erros.entradaAno
			)}
		</div>
	{/if}
	{#if ficha.entradaQuando === 'agora' || ficha.entradaQuando === 'antes'}
		<div class="surgir">
			<Caixinha bind:marcada={ficha.semOutside}>Ainda não fui a um Outside</Caixinha>
		</div>
	{/if}
</div>

{#snippet lista(
	id: string,
	rotulo: string,
	vazio: string,
	opcoes: Array<{ chave: string; rotulo: string }>,
	valor: string,
	mudar: (v: string) => void,
	erro: string | undefined
)}
	<div class="lista">
		<label for={id}>{rotulo}</label>
		<select
			{id}
			value={valor}
			onchange={(e) => mudar(e.currentTarget.value)}
			aria-invalid={erro ? 'true' : undefined}
			aria-describedby={erro ? `${id}-erro` : undefined}
		>
			<option value="">{vazio}</option>
			{#each opcoes as o (o.chave)}
				<option value={o.chave}>{o.rotulo}</option>
			{/each}
		</select>
		{#if erro}<p id="{id}-erro" class="erro surgir" role="alert">{erro}</p>{/if}
	</div>
{/snippet}

<style>
	.grupo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.lista {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	/* Da mesma altura dos campos de digitar. */
	.lista select {
		min-height: 52px;
		font-size: 1.0625rem;
	}

	.lista select[aria-invalid='true'] {
		border-color: var(--cor-erro);
	}

	.erro {
		font-size: var(--texto-sm);
		font-weight: 500;
		color: var(--cor-erro);
	}
</style>
