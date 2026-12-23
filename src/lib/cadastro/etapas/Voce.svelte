<script lang="ts">
	import Aviso from '$ui/Aviso.svelte';
	import CampoFicha from '../CampoFicha.svelte';
	import { campoDaData, dataDoCampo, mascararData } from '../digitacao';
	import { ehMenor, idadeDa, validarEtapa, type Erros, type Ficha } from '../estado';

	let {
		ficha = $bindable(),
		erros,
		aoSair
	}: { ficha: Ficha; erros: Erros; aoSair: (campo: string) => void } = $props();

	const atuais = $derived(validarEtapa('voce', ficha));
	const idade = $derived(idadeDa(ficha));
	const completa = $derived(/^\d{4}-/.test(ficha.nascimento));
	// Com os 8 números, a pessoa já disse a data: o que houver de errado aparece na hora.
	const erroData = $derived(erros.nascimento ?? (completa ? atuais.nascimento : undefined));
</script>

<CampoFicha
	id="nome"
	rotulo="Nome completo"
	bind:valor={ficha.nome}
	erro={erros.nome}
	certo={!atuais.nome}
	aoSair={() => aoSair('nome')}
	autocomplete="name"
	autocapitalize="words"
	enterkeyhint="next"
	maxlength={120}
/>
<CampoFicha
	id="apelido"
	rotulo="Como gosta de ser chamado"
	opcional
	bind:valor={ficha.apelido}
	erro={erros.apelido}
	ajuda="Em branco, usamos seu primeiro nome."
	autocomplete="nickname"
	autocapitalize="words"
	enterkeyhint="next"
	maxlength={80}
/>
<CampoFicha
	id="nascimento"
	rotulo="Data de nascimento"
	bind:valor={() => campoDaData(ficha.nascimento), (v) => (ficha.nascimento = dataDoCampo(v))}
	mascara={mascararData}
	erro={erroData}
	certo={completa && !atuais.nascimento}
	resposta={idade !== null && !atuais.nascimento
		? { texto: `${idade} anos`, tom: 'certo' }
		: undefined}
	ajuda="Dia, mês e ano, como 10/05/2002."
	aoSair={() => aoSair('nascimento')}
	inputmode="numeric"
	autocomplete="bday"
	enterkeyhint="go"
/>
{#if ehMenor(ficha) && !atuais.nascimento}
	<Aviso tom="info" titulo="Menor de 18 anos">
		Vamos pedir só o básico e o contato de um responsável. O resto a liderança combina com ele
		pessoalmente, como pede a lei (LGPD).
	</Aviso>
{/if}
