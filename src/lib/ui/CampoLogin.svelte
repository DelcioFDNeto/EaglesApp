<script lang="ts">
	import Campo from './Campo.svelte';

	/**
	 * Com o que a pessoa entra, no mesmo formulário em que ela cria a senha: é daqui que o aparelho
	 * tira o usuário ao oferecer para salvar. À vista, porque nem todo gerenciador lê campo escondido.
	 */
	let { login }: { login: { tipo: 'telefone' | 'email'; valor: string } } = $props();
</script>

<Campo
	id="login"
	rotulo={login.tipo === 'telefone' ? 'Você entra com o telefone' : 'Você entra com o e-mail'}
	valor={login.valor}
	autocomplete="username"
	readonly
/>
