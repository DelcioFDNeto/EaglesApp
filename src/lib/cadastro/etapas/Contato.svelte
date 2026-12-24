<script lang="ts">
	import CampoFicha from '../CampoFicha.svelte';
	import { mascararCelular } from '../digitacao';
	import { ehMenor, validarEtapa, type Erros, type Ficha } from '../estado';

	let {
		ficha = $bindable(),
		erros,
		aoSair
	}: { ficha: Ficha; erros: Erros; aoSair: (campo: string) => void } = $props();

	const atuais = $derived(validarEtapa('contato', ficha));
	const digitos = $derived(ficha.telefone.replace(/\D/g, '').length);
	// Fixo tem 10 números e vale: a ficha pergunta, sem barrar.
	const talvezFalte = $derived(digitos === 10);
</script>

{#if ehMenor(ficha)}
	<CampoFicha
		id="responsavelNome"
		rotulo="Nome do responsável"
		bind:valor={ficha.responsavelNome}
		erro={erros.responsavelNome}
		certo={!atuais.responsavelNome}
		ajuda="Pai, mãe ou quem responde por você."
		aoSair={() => aoSair('responsavelNome')}
		autocomplete="off"
		autocapitalize="words"
		enterkeyhint="next"
		maxlength={120}
	/>
	<CampoFicha
		id="responsavelTelefone"
		tipo="tel"
		rotulo="Telefone do responsável"
		bind:valor={ficha.responsavelTelefone}
		mascara={mascararCelular}
		erro={erros.responsavelTelefone}
		certo={!atuais.responsavelTelefone}
		ajuda="Com DDD, como (91) 99999-0001."
		aoSair={() => aoSair('responsavelTelefone')}
		inputmode="tel"
		autocomplete="off"
		enterkeyhint="go"
	/>
{:else}
	<CampoFicha
		id="telefone"
		tipo="tel"
		rotulo="Celular (WhatsApp)"
		bind:valor={ficha.telefone}
		mascara={mascararCelular}
		erro={erros.telefone}
		certo={!atuais.telefone && !talvezFalte}
		resposta={talvezFalte
			? { texto: 'Celular tem 11 números com o DDD. Faltou algum?', tom: 'neutro' }
			: undefined}
		ajuda="Com DDD. É por ele que chega o convite para entrar no app."
		aoSair={() => aoSair('telefone')}
		inputmode="tel"
		autocomplete="tel"
		enterkeyhint="next"
	/>
	<CampoFicha
		id="email"
		tipo="email"
		rotulo="E-mail"
		opcional
		bind:valor={ficha.email}
		erro={erros.email}
		certo={Boolean(ficha.email.trim()) && !atuais.email}
		aoSair={() => aoSair('email')}
		inputmode="email"
		autocomplete="email"
		autocapitalize="none"
		spellcheck={false}
		enterkeyhint="go"
	/>
{/if}
