<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import BrasaoAguia from '$lib/arena/BrasaoAguia.svelte';

	onMount(() => {
		const token = localStorage.getItem('eagles_token');
		goto(token ? '/inicio' : '/entrar', { replaceState: true });
	});
</script>

<svelte:head>
	<title>Eagles</title>
</svelte:head>

<main class="abertura tema-escuro">
	<div class="centro">
		<BrasaoAguia tamanho={144} imediato />
		<strong class="nome">EAGLES</strong>
	</div>
</main>

<style>
	.abertura {
		min-height: 100dvh;
		display: grid;
		place-items: center;
		padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px)
			env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px);
		background:
			radial-gradient(ellipse 60% 50% at 50% 24%, rgb(200 32 47 / 0.28), transparent 70%), #14080b;
		color: #f4eeee;
		color-scheme: dark;
	}

	.centro {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--esp-4);
	}

	.nome {
		font-family: var(--fonte-titulo);
		font-size: 2rem;
		font-weight: 800;
		letter-spacing: 0.14em;
		text-indent: 0.14em;
		color: #f4eeee;
	}
</style>
