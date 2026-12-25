<script lang="ts" module>
	import type { NomeIcone as NomeIconeNav } from '$lib/navegacao';

	export type NomeIconeExtra =
		| 'busca'
		| 'chevron_direita'
		| 'chevron_esquerda'
		| 'seta_esquerda'
		| 'fechar'
		| 'copiar'
		| 'check'
		| 'sol'
		| 'lua'
		| 'olho'
		| 'olho_fechado'
		| 'comando'
		| 'calendario'
		| 'pin'
		| 'plus'
		| 'cadeado'
		| 'cadeado_aberto'
		| 'lixeira'
		| 'restaurar'
		| 'grade'
		| 'painel'
		| 'link'
		| 'desligar'
		| 'enviar'
		| 'relogio'
		| 'compartilhar'
		| 'baixar'
		| 'som'
		| 'som_mudo'
		| 'musica'
		| 'microfone'
		| 'expandir'
		| 'bussola'
		| 'paleta'
		| 'cubo3d';

	export type NomeIcone = NomeIconeNav | NomeIconeExtra;

	type Forma =
		| { d: string }
		| { c: [number, number, number] }
		| { r: [number, number, number, number, number] };

	/**
	 * Ícones de traço, grade 16×16, peso consistente (1.5).
	 * Traço em `currentColor`: herdam a cor do texto ao redor.
	 */
	const FORMAS: Record<NomeIcone, Forma[]> = {
		inicio: [
			{ d: 'M2.5 7.2 8 2.8l5.5 4.4V13a.8.8 0 0 1-.8.8H9.6V10H6.4v3.8H3.3a.8.8 0 0 1-.8-.8Z' }
		],
		eventos: [{ r: [2, 3, 12, 11, 1.5] }, { d: 'M5 1.5v3M11 1.5v3M2 6.5h12' }],
		grupos: [
			{ c: [5.5, 5.5, 2.2] },
			{ c: [11, 6, 1.8] },
			{
				d: 'M1.8 13c.4-2.2 1.9-3.3 3.7-3.3S8.8 10.8 9.2 13M9.8 13c.2-1.5 1.1-2.4 2.3-2.4 1 0 1.8.6 2.1 2.4'
			}
		],
		escalas: [{ d: 'M3 4.5h10M3 8h10M3 11.5h6' }, { d: 'M11 11.5l1.2 1.2L14.5 10' }],
		tarefas: [
			{ r: [2.5, 2.5, 4, 4, 0.8] },
			{ d: 'M3.4 4.6l.9.9 1.6-1.8M9 4.5h4.5M9 11.5h4.5' },
			{ r: [2.5, 9.5, 4, 4, 0.8] }
		],
		comunicacao: [
			{
				d: 'M2.5 3.5h11a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1H6.2L3 14.2V12h-.5a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z'
			}
		],
		sino: [
			{
				d: 'M8 2.2a3.6 3.6 0 0 0-3.6 3.6v2.7L3.1 11h9.8l-1.3-2.5V5.8A3.6 3.6 0 0 0 8 2.2Z'
			},
			{ d: 'M6.4 12.6a1.8 1.8 0 0 0 3.2 0' }
		],
		pessoas: [
			{ c: [6, 5.2, 2.4] },
			{ d: 'M1.8 13.5c.6-2.4 2.2-3.6 4.2-3.6 1.3 0 2.4.5 3.2 1.5' },
			{ d: 'M12.5 8.5v5M10 11h5' }
		],
		frequencia: [{ d: 'M2.5 13.5h11' }, { d: 'M4.5 11V8M8 11V4.5M11.5 11V6.5' }],
		draft: [
			{ d: 'M8 2 14 8 8 14 2 8Z' },
			{ d: 'M8 2v12M2 8h12' },
			{ d: 'M8 4.6 11.4 8 8 11.4 4.6 8Z' }
		],
		financeiro: [{ r: [2, 3.5, 12, 9, 1.4] }, { c: [8, 8, 1.8] }],
		assistente: [],
		lideranca: [{ d: 'M2.5 12.5h11M3.5 12.5 2.5 5l3.2 2.6L8 3.5l2.3 4.1L13.5 5l-1 7.5' }],
		admin: [
			{ c: [8, 8, 2.2] },
			{
				d: 'M8 2v1.6M8 12.4V14M2 8h1.6M12.4 8H14M3.8 3.8l1.1 1.1M11.1 11.1l1.1 1.1M12.2 3.8l-1.1 1.1M4.9 11.1l-1.1 1.1'
			}
		],
		perfil: [{ c: [8, 5.2, 2.6] }, { d: 'M3 13.5c.7-2.6 2.6-3.8 5-3.8s4.3 1.2 5 3.8' }],
		sessoes: [{ r: [2, 2.5, 8, 11, 1.4] }, { d: 'M12 5.5h1.5a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H10' }],
		mais: [{ c: [3.5, 8, 0.7] }, { c: [8, 8, 0.7] }, { c: [12.5, 8, 0.7] }],
		sair: [{ d: 'M6 13.5H3.5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1H6M10.5 11l3-3-3-3M13.5 8H6.5' }],
		busca: [{ c: [7.2, 7.2, 4.4] }, { d: 'M10.6 10.6 13.8 13.8' }],
		chevron_direita: [{ d: 'M6 3.5 10.5 8 6 12.5' }],
		chevron_esquerda: [{ d: 'M10 3.5 5.5 8 10 12.5' }],
		seta_esquerda: [{ d: 'M12.5 8H3.8M7.5 4.2 3.7 8l3.8 3.8' }],
		fechar: [{ d: 'M4 4l8 8M12 4l-8 8' }],
		copiar: [
			{ r: [5.5, 5.5, 8, 8, 1.3] },
			{ d: 'M3.5 10.5H3a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v.5' }
		],
		check: [{ d: 'M3.5 8.5l3 3 6-7' }],
		sol: [
			{ c: [8, 8, 2.8] },
			{
				d: 'M8 1.8v1.5M8 12.7v1.5M1.8 8h1.5M12.7 8h1.5M3.6 3.6l1.1 1.1M11.3 11.3l1.1 1.1M12.4 3.6l-1.1 1.1M4.7 11.3l-1.1 1.1'
			}
		],
		lua: [{ d: 'M12.8 9.8A5.2 5.2 0 1 1 6.2 3.2a4.3 4.3 0 0 0 6.6 6.6Z' }],
		olho: [{ d: 'M1.8 8s2.4-4 6.2-4 6.2 4 6.2 4-2.4 4-6.2 4-6.2-4-6.2-4Z' }, { c: [8, 8, 1.8] }],
		olho_fechado: [
			{
				d: 'M2.2 2.2l11.6 11.6M6.6 4.2A6.5 6.5 0 0 1 8 4c3.8 0 6.2 4 6.2 4a11 11 0 0 1-2.1 2.4M4.3 5.7A11 11 0 0 0 1.8 8s2.4 4 6.2 4c.9 0 1.7-.2 2.4-.5'
			}
		],
		comando: [
			{
				d: 'M4.5 6.5a1.5 1.5 0 1 1 1.5-1.5v6a1.5 1.5 0 1 1-1.5-1.5h7a1.5 1.5 0 1 1-1.5 1.5v-6a1.5 1.5 0 1 1 1.5 1.5h-7Z'
			}
		],
		calendario: [{ r: [2, 3, 12, 11, 1.5] }, { d: 'M5 1.5v3M11 1.5v3M2 6.5h12' }],
		bolo: [
			{ r: [2.5, 7.5, 11, 6, 1.5] },
			{ d: 'M2.5 10.3c1.2.9 2.3.9 3.5 0 1.3.9 2.7.9 4 0 1.2.9 2.3.9 3.5 0' },
			{ d: 'M5.5 7.5V5.3M8 7.5V4.8M10.5 7.5V5.3' },
			{ d: 'M5.5 3.4v.4M8 2.8v.5M10.5 3.4v.4' }
		],
		trofeu: [
			{ d: 'M5 2.5h6v3.5a3 3 0 0 1-6 0Z' },
			{ d: 'M5 3.5H3c0 2 1 3 2.3 3.2M11 3.5h2c0 2-1 3-2.3 3.2' },
			{ d: 'M8 9v2.5M5.5 13.5h5l-.6-2H6.1Z' }
		],
		emblema: [
			{
				d: 'M8 1.8c1.6 1 3.4 1.5 5.5 1.6v4.3c0 3.1-2.1 5.4-5.5 6.5-3.4-1.1-5.5-3.4-5.5-6.5V3.4c2.1-.1 3.9-.6 5.5-1.6Z'
			},
			{ d: 'M8 5l.9 1.9 2.1.3-1.5 1.5.4 2.1L8 9.8l-1.9 1 .4-2.1L5 7.2l2.1-.3Z' }
		],
		pin: [
			{ d: 'M8 14s4.5-4.1 4.5-7.5a4.5 4.5 0 1 0-9 0C3.5 9.9 8 14 8 14z' },
			{ c: [8, 6.5, 1.4] }
		],
		plus: [{ d: 'M8 3.2v9.6M3.2 8h9.6' }],
		chave: [{ c: [5.2, 10.8, 2.7] }, { d: 'M7.2 8.8 13.5 2.5M11.2 4.8l1.8 1.8M9.6 6.4l1.3 1.3' }],
		cadeado: [{ r: [3, 7, 10, 7, 1.5] }, { d: 'M5.2 7V5a2.8 2.8 0 0 1 5.6 0v2M8 9.8v1.4' }],
		cadeado_aberto: [{ r: [3, 7, 10, 7, 1.5] }, { d: 'M5.2 7V5a2.8 2.8 0 0 1 5.4-1M8 9.8v1.4' }],
		lixeira: [
			{
				d: 'M2.5 4.5h11M6.5 4.5V3a.8.8 0 0 1 .8-.8h1.4a.8.8 0 0 1 .8.8v1.5M4 4.5l.7 8.7a1 1 0 0 0 1 .9h4.6a1 1 0 0 0 1-.9l.7-8.7M6.8 7v4.5M9.2 7v4.5'
			}
		],
		restaurar: [{ d: 'M3.6 3.4v3.6h3.6' }, { d: 'M3.8 7A5 5 0 1 1 3.9 10.4' }],
		grade: [
			{ r: [2.5, 2.5, 4.5, 4.5, 1.2] },
			{ r: [9, 2.5, 4.5, 4.5, 1.2] },
			{ r: [2.5, 9, 4.5, 4.5, 1.2] },
			{ r: [9, 9, 4.5, 4.5, 1.2] }
		],
		painel: [{ r: [2, 2.5, 12, 11, 1.6] }, { d: 'M6 2.5v11M3.6 5.5h.8M3.6 7.5h.8' }],
		link: [
			{
				d: 'M6.8 9.2l2.4-2.4M7.6 4.6l1-1a2.6 2.6 0 0 1 3.7 3.7l-1 1M8.4 11.4l-1 1a2.6 2.6 0 0 1-3.7-3.7l1-1'
			}
		],
		desligar: [{ d: 'M8 2v5.5' }, { d: 'M4.6 4.4a5 5 0 1 0 6.8 0' }],
		enviar: [{ d: 'M14 2 7 9M14 2 9.5 14 7 9 2 6.5Z' }],
		relogio: [{ c: [8, 8, 5.8] }, { d: 'M8 4.8V8l2.2 1.4' }],
		compartilhar: [
			{ d: 'M8 2.5v7M5.5 5 8 2.5 10.5 5' },
			{ d: 'M3.5 8.5v4a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1v-4' }
		],
		baixar: [
			{ d: 'M8 2.5v7M5.5 7 8 9.5 10.5 7' },
			{ d: 'M3.5 10v2.5a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V10' }
		],
		som: [
			{ d: 'M3 6.2h2.6l3.2-2.7v9l-3.2-2.7H3a.8.8 0 0 1-.8-.8V7a.8.8 0 0 1 .8-.8Z' },
			{ d: 'M11.2 5.6a3.5 3.5 0 0 1 0 4.8M13 3.9a5.8 5.8 0 0 1 0 8.2' }
		],
		som_mudo: [
			{ d: 'M3 6.2h2.6l3.2-2.7v9l-3.2-2.7H3a.8.8 0 0 1-.8-.8V7a.8.8 0 0 1 .8-.8Z' },
			{ d: 'M11 6l3.2 4M14.2 6 11 10' }
		],
		musica: [{ d: 'M6 12V4.2l7-1.4V10.5' }, { c: [4.5, 12, 1.5] }, { c: [11.5, 10.5, 1.5] }],
		microfone: [{ r: [5.8, 1.8, 4.4, 7.6, 2.2] }, { d: 'M3.4 7.6a4.6 4.6 0 0 0 9.2 0M8 12.2v2' }],
		expandir: [{ d: 'M9.8 2.8h3.4v3.4M13.2 2.8 9.2 6.8' }, { d: 'M6.2 13.2H2.8V9.8M2.8 13.2l4-4' }],
		bussola: [{ c: [8, 8, 5.8] }, { d: 'M10.4 5.6 9.1 9.1 5.6 10.4 6.9 6.9 10.4 5.6Z' }],
		paleta: [
			{
				d: 'M8 2.2a5.8 5.8 0 1 0 0 11.6c.9 0 1.5-.6 1.5-1.3 0-.4-.2-.8-.4-1.1-.2-.3-.1-.8.4-.8h1.2a3 3 0 0 0 3.1-3c0-3-2.6-5.4-5.8-5.4Z'
			},
			{ c: [5.5, 6.5, 0.7] },
			{ c: [8, 5, 0.7] },
			{ c: [10.6, 6.6, 0.7] }
		],
		cubo3d: [{ d: 'M8 2 13.2 5v6L8 14 2.8 11V5Z' }, { d: 'M2.8 5 8 8l5.2-3M8 8v6' }]
	};
</script>

<script lang="ts">
	import { ROSTO_DO_ASA } from './arte';

	let {
		nome,
		tamanho = 20,
		class: classe = ''
	}: { nome: NomeIcone; tamanho?: number; class?: string } = $props();
</script>

<svg
	class={classe || undefined}
	viewBox="0 0 16 16"
	width={tamanho}
	height={tamanho}
	aria-hidden="true"
	fill="none"
	stroke="currentColor"
	stroke-width="1.45"
	stroke-linecap="round"
	stroke-linejoin="round"
	overflow={nome === 'assistente' ? 'visible' : undefined}
>
	{#each FORMAS[nome] ?? [] as f, i (i)}
		{#if 'd' in f}
			<path d={f.d} />
		{:else if 'c' in f}
			<circle cx={f.c[0]} cy={f.c[1]} r={f.c[2]} />
		{:else}
			<rect x={f.r[0]} y={f.r[1]} width={f.r[2]} height={f.r[3]} rx={f.r[4]} />
		{/if}
	{/each}
	{#if nome === 'assistente'}
		<!-- O Asa tem rosto: passa do quadro dos traços e enche o ladrilho. -->
		<image href={ROSTO_DO_ASA} x="-6" y="-6" width="28" height="28" />
	{/if}
</svg>
