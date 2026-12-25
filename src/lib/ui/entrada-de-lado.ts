import { tick } from 'svelte';
import { movimentoReduzido } from '$lib/transicoes';

/**
 * Na troca de aba, o conteúdo novo entra do lado para onde a pessoa andou.
 *
 * Quem troca o conteúdo é a página, cada uma do seu jeito: umas põem o painel
 * novo, outras mostram um que estava escondido. Por isso o controle não pede
 * nada a ela: guarda o que estava à vista em volta dele e, depois da troca, vê o
 * que apareceu.
 */

export type No = { parentElement: No | null; children: Iterable<No>; hidden?: boolean };

/** Uma aba dentro de uma barra, dentro de uma seção. Acima disso, já é outra coisa. */
const NIVEIS = 3;

const aVista = (pai: No) => [...pai.children].filter((f) => !f.hidden);

export function oQueEntrou<T extends No>(controle: T): () => T[] {
	const antes: { pai: No; filhos: Set<No> }[] = [];
	for (let pai = controle.parentElement; pai && antes.length < NIVEIS; pai = pai.parentElement) {
		antes.push({ pai, filhos: new Set(aVista(pai)) });
	}
	return () => {
		for (const { pai, filhos } of antes) {
			const novos = aVista(pai).filter((f) => !filhos.has(f));
			if (novos.length > 0) return novos as T[];
		}
		return [];
	};
}

/** Menor que o respiro da tela: o conteúdo não passa da borda no celular. */
const PASSO = 14;
/** Há telas que trocam pelo endereço: o conteúdo aparece alguns quadros depois do toque. */
const ESPERA = 12;

/** Troca o conteúdo e, quando o novo aparece, ele entra vindo de `lado` (1 é a direita). */
export function trocarDeLado(controle: Element, lado: 1 | -1, trocar: () => void): void {
	const novos = movimentoReduzido() ? null : oQueEntrou(controle);
	trocar();
	if (!novos) return;

	let quadros = 0;
	const olhar = () => {
		const entraram = novos();
		if (entraram.length === 0) {
			if (++quadros < ESPERA) requestAnimationFrame(olhar);
			return;
		}
		for (const el of entraram) {
			el.animate(
				[
					{ opacity: 0, transform: `translateX(${lado * PASSO}px)` },
					{ opacity: 1, transform: 'none' }
				],
				{ duration: 200, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
			);
		}
	};
	void tick().then(olhar);
}
