import { buscarAlertasDaPessoa, lerAparelho } from '$lib/alertas/aparelho';
import { instalacao } from '$lib/alertas/instalacao.svelte';
import { OFERTA_DISPENSADA } from '$lib/alertas/oferta';
import type { AlertasDaPessoa, Aparelho } from '$lib/alertas/regras';
import { passosDaChegada, type Chegada, type ChavePasso } from './regras';

/** Quanto o Início espera pelo que o servidor sabe dos alertas. Sem isso, o cartão vem sem o passo. */
const PRAZO_MS = 2_000;

export type Preparo = { aparelho: Aparelho; pessoa: AlertasDaPessoa | null };

const chaveDaDispensa = (pessoaId: string) => `eagles:chegada-dispensada:${pessoaId}`;

/** O que o cartão precisa saber deste aparelho antes de aparecer, ou `null` se ele não aparece. */
export async function prepararChegada(chegada: Chegada, pessoaId: string): Promise<Preparo | null> {
	if (localStorage.getItem(chaveDaDispensa(pessoaId)) !== null) return null;
	const [aparelho, pessoa] = await Promise.all([
		lerAparelho(),
		Promise.race([
			buscarAlertasDaPessoa(),
			new Promise<null>((pronto) => setTimeout(pronto, PRAZO_MS, null))
		])
	]);
	const passos = passosDaChegada(chegada, aparelho, pessoa, instalacao.comUmToque);
	return passos.some((p) => !p.feito) ? { aparelho, pessoa } : null;
}

/**
 * O cartão não volta para esta pessoa neste aparelho. Quem ficou sem instalar ou sem os alertas
 * porque não quis também não recebe a oferta de depois do "Vou" por um tempo.
 */
export function dispensarChegada(pessoaId: string, naoQuis: ChavePasso[]): void {
	const agora = String(Date.now());
	localStorage.setItem(chaveDaDispensa(pessoaId), agora);
	if (naoQuis.includes('instalar') || naoQuis.includes('alertas')) {
		localStorage.setItem(OFERTA_DISPENSADA, agora);
	}
}
