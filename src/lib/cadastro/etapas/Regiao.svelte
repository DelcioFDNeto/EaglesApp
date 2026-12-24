<script lang="ts">
	import CampoFicha from '../CampoFicha.svelte';
	import type { EstadoCep } from '../consulta-cep';
	import { mascararCep } from '../digitacao';
	import type { Erros, Ficha } from '../estado';

	let {
		ficha = $bindable(),
		erros,
		estadoCep,
		aoSair
	}: {
		ficha: Ficha;
		erros: Erros;
		estadoCep: EstadoCep;
		aoSair: (campo: string) => void;
	} = $props();

	const lugar = $derived(
		ficha.regiao
			? [ficha.regiao.bairro, `${ficha.regiao.cidade}/${ficha.regiao.uf}`]
					.filter(Boolean)
					.join(', ')
			: ''
	);
	const resposta = $derived.by((): { texto: string; tom: 'certo' | 'neutro' } | undefined => {
		if (estadoCep === 'achado' && lugar) return { texto: lugar, tom: 'certo' };
		if (estadoCep === 'buscando') return { texto: 'Procurando…', tom: 'neutro' };
		if (estadoCep === 'indisponivel') {
			return { texto: 'Não deu para conferir agora, mas pode seguir.', tom: 'neutro' };
		}
		return undefined;
	});
</script>

<CampoFicha
	id="cep"
	rotulo="CEP"
	bind:valor={ficha.cep}
	mascara={mascararCep}
	erro={erros.cep}
	certo={estadoCep === 'achado'}
	{resposta}
	ajuda="São 8 números. Ele vem na conta de luz e em encomendas."
	aoSair={() => aoSair('cep')}
	inputmode="numeric"
	autocomplete="postal-code"
	enterkeyhint="go"
/>
