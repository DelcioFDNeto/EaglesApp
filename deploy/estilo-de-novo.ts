import type { Plugin } from 'vite';

/** O ajudante que o Vite põe no app para baixar as partes que só abrem depois, com o estilo delas. */
const AJUDANTE = '\0vite/preload-helper.js';

/**
 * Ele guarda que já pediu cada estilo, e nunca pede de novo nem espera por um que ainda vem. Aqui,
 * passa a guardar o pedido: quem chega depois espera o mesmo, e o que falhou sai da memória.
 */
const TROCAS: Array<[de: string, para: string]> = [
	['if (dep in seen) return;', 'if (dep in seen) return seen[dep];'],
	['return new Promise((res, rej) => {', 'return seen[dep] = new Promise((res, rej) => {'],
	[
		'() => rej(new Error(`Unable to preload CSS for ${dep}`))',
		`() => {
			delete seen[dep];
			link.remove();
			rej(new Error(\`Unable to preload CSS for \${dep}\`));
		}`
	]
];

/**
 * Nada do app abre sem estilo: com o sinal fraco, a parte cujo estilo não veio avisa que não abriu, e
 * a tentativa seguinte pede o estilo de novo. Sem isto, ela abriria crua até recarregar a página.
 */
export function estiloDeNovo(): Plugin {
	return {
		name: 'eagles:estilo-de-novo',
		apply: 'build',
		transform(codigo, id) {
			if (id !== AJUDANTE) return;
			for (const [de, para] of TROCAS) {
				const partes = codigo.split(de);
				if (partes.length !== 2) {
					this.error(
						`O Vite mudou como baixa os estilos. Reveja deploy/estilo-de-novo.ts: "${de}"`
					);
				}
				codigo = partes.join(para);
			}
			return { code: codigo, map: null };
		}
	};
}
