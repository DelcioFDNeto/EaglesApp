<!--
	O bolo da festa: dois andares, cobertura que escorre e cinco velas. Só desenho; as chamas ficam
	com quem usa, porque se mexem. `--sombra: 1` deixa na luz das velas: embaixo, quase escuro.
-->
<script module lang="ts">
	/** Onde fica o pavio de cada vela, na medida do desenho (260 de largura, 132 de altura). */
	export const PAVIOS = [76, 103, 130, 157, 184];

	/** Cobertura que escorre: uma faixa reta em cima e gotas de alturas diferentes embaixo. */
	function cobertura(x: number, y: number, largura: number, gotas: number[]): string {
		const passo = largura / gotas.length;
		const cantos = `M${x} ${y + 12}V${y + 9}a9 9 0 0 1 9-9H${x + largura - 9}a9 9 0 0 1 9 9V${y + 12}`;
		return cantos + gotas.map((alto) => `a${passo / 2} ${alto} 0 0 1 ${-passo} 0`).join('') + 'z';
	}

	const EM_CIMA = cobertura(56, 32, 148, [10, 17, 9, 14, 19, 8]);
	const EMBAIXO = cobertura(22, 76, 216, [9, 15, 20, 10, 16, 8, 18, 11, 14]);
	const CORES = ['#f2c14e', '#fff1e0', '#8ab4ff', '#fff1e0', '#6ee7b7'];
</script>

<script lang="ts">
	const id = $props.id();
</script>

<svg class="bolo" viewBox="0 0 260 132" aria-hidden="true">
	<defs>
		<linearGradient id="{id}-cima" x1="0" y1="0" x2="1" y2="0">
			<stop offset="0" stop-color="#d63a78" />
			<stop offset="1" stop-color="#9c1c52" />
		</linearGradient>
		<linearGradient id="{id}-baixo" x1="0" y1="0" x2="1" y2="0">
			<stop offset="0" stop-color="#c22436" />
			<stop offset="1" stop-color="#7c1024" />
		</linearGradient>
		<linearGradient id="{id}-sombra" x1="0" y1="32" x2="0" y2="118" gradientUnits="userSpaceOnUse">
			<stop offset="0" stop-color="#3b0718" stop-opacity="0" />
			<stop offset="0.45" stop-color="#3b0718" stop-opacity="0.3" />
			<stop offset="1" stop-color="#3b0718" stop-opacity="0.76" />
		</linearGradient>
		<pattern
			id="{id}-listras"
			width="7"
			height="9"
			patternUnits="userSpaceOnUse"
			patternTransform="skewY(-28)"
		>
			<rect width="7" height="4" fill="#c22436" fill-opacity="0.75" />
		</pattern>
	</defs>
	<ellipse cx="130" cy="125" rx="126" ry="7" fill="#cdb9b0" />
	<ellipse cx="130" cy="122" rx="126" ry="7" fill="#fff6ea" />
	<rect x="22" y="76" width="216" height="46" rx="9" fill="url(#{id}-baixo)" />
	<path d={EMBAIXO} fill="#fff1e0" />
	<path class="perolas" d="M28 118H234" />
	{#each PAVIOS as x, i (x)}
		<rect x={x - 3.5} y="7" width="7" height="30" rx="1.5" fill={CORES[i]} />
		<rect x={x - 3.5} y="7" width="7" height="30" rx="1.5" fill="url(#{id}-listras)" />
		<path d="M{x} 8V2" stroke="#3a1a12" stroke-width="1.4" stroke-linecap="round" />
	{/each}
	<rect x="56" y="32" width="148" height="46" rx="9" fill="url(#{id}-cima)" />
	<path d={EM_CIMA} fill="#fff6ea" />
	<path class="perolas" d="M62 75H200" />
	<g class="sombra" fill="url(#{id}-sombra)">
		<path
			d="M4 125V122a126 7 0 0 1 18-3.6V85a9 9 0 0 1 9-9H229a9 9 0 0 1 9 9V118.4a126 7 0 0 1 18 3.6V125a126 7 0 0 1-252 0Z"
		/>
		<rect x="56" y="32" width="148" height="46" rx="9" />
	</g>
</svg>

<style>
	.bolo {
		display: block;
		width: 100%;
		height: auto;
	}

	.sombra {
		opacity: var(--sombra, 0);
		transition: opacity var(--luz, 0ms) ease;
	}

	.perolas {
		fill: none;
		stroke: #f2c14e;
		stroke-width: 5;
		stroke-linecap: round;
		stroke-dasharray: 0 8.6;
	}
</style>
