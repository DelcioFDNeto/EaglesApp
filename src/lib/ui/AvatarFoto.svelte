<script lang="ts">
	import { buscarFotoUrl } from '$lib/api';

	let {
		src = null,
		nome,
		tamanho = 36,
		mostrarIniciais = true,
		class: classe = ''
	}: {
		src?: string | null;
		nome: string;
		tamanho?: number;
		mostrarIniciais?: boolean;
		class?: string;
	} = $props();

	let urlResolvida = $state<string | null>(null);
	let falhou = $state(false);

	const iniciais = $derived(
		nome
			.trim()
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((p) => p[0]!.toUpperCase())
			.join('')
	);

	$effect(() => {
		const origem = src?.trim() ?? '';
		falhou = false;
		if (!origem) {
			urlResolvida = null;
			return;
		}
		if (!origem.startsWith('/api/')) {
			urlResolvida = origem;
			return;
		}
		let cancelado = false;
		urlResolvida = null;
		void buscarFotoUrl(origem).then((url) => {
			if (!cancelado) urlResolvida = url;
		});
		return () => {
			cancelado = true;
		};
	});
</script>

{#if urlResolvida && !falhou}
	<span
		class={`avatar-foto ${classe}`.trim()}
		style:width={`${tamanho}px`}
		style:height={`${tamanho}px`}
	>
		<img
			src={urlResolvida}
			alt={`Foto de ${nome}`}
			loading="lazy"
			onerror={() => {
				falhou = true;
			}}
		/>
	</span>
{:else if mostrarIniciais}
	<span
		class={`avatar-foto sem-foto ${classe}`.trim()}
		style:width={`${tamanho}px`}
		style:height={`${tamanho}px`}
		aria-hidden="true"
	>
		{iniciais}
	</span>
{/if}

<style>
	.avatar-foto {
		flex: none;
		border-radius: var(--raio-cheio);
		overflow: hidden;
		background: var(--cor-superficie-2);
		border: 1px solid var(--cor-linha);
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.avatar-foto img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.avatar-foto.sem-foto {
		font-size: 0.72rem;
		font-weight: 700;
		color: var(--cor-marca);
		background: color-mix(in srgb, var(--cor-marca) 14%, transparent);
		border-color: color-mix(in srgb, var(--cor-marca) 28%, transparent);
		letter-spacing: 0.02em;
	}
</style>
