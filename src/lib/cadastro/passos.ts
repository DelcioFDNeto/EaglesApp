/**
 * As etapas da ficha no histórico do navegador: cada etapa aberta é uma
 * entrada, então o "voltar" do celular volta uma etapa em vez de sair da ficha.
 *
 * A entrada guarda o caminho inteiro, da abertura até ela. Com isso dá para
 * saber quantas entradas descer até uma etapa, quantas desfazer ao enviar, e
 * onde a pessoa estava depois de recarregar a página.
 */

import { ETAPAS, etapasPara, type Etapa, type Ficha } from './estado';

export type Caminho = {
	/** Da abertura até a etapa aberta, na ordem em que foram abertas. */
	etapas: Etapa[];
	/** Aberta por "Mudar", na conferência: ao salvar, volta para lá. */
	volta?: boolean;
};

export const INICIO: Caminho = { etapas: ['inicio'] };

export const etapaDe = (c: Caminho): Etapa => c.etapas.at(-1) ?? 'inicio';

/** Quantas entradas a ficha abriu até aqui: desfazer todas leva à abertura. */
export const entradasAte = (c: Caminho): number => c.etapas.length - 1;

export function abrirEtapa(de: Caminho, etapa: Etapa, volta = false): Caminho {
	return { etapas: [...de.etapas, etapa], ...(volta && { volta }) };
}

/** Troca a etapa sem abrir outra entrada. */
export function trocarEtapa(de: Caminho, etapa: Etapa): Caminho {
	return { ...de, etapas: [...de.etapas.slice(0, -1), etapa] };
}

/** Quantas entradas descer (`history.go`) até a etapa, ou null se ela não está no caminho. */
export function recuarPara(de: Caminho, etapa: Etapa): number | null {
	const i = de.etapas.lastIndexOf(etapa, -2);
	return i < 0 ? null : i - entradasAte(de);
}

/**
 * A pessoa mudou de maior para menor (ou o contrário) e o navegador caiu numa
 * etapa que ela não tem mais: quantas entradas descer até uma que valha. A
 * abertura sempre vale, então sempre há para onde ir.
 */
export function recuarAteValer(
	de: Caminho,
	ficha: Pick<Ficha, 'nascimento'>,
	hoje: Date = new Date()
): number {
	const lista = etapasPara(ficha, hoje);
	let i = entradasAte(de) - 1;
	while (i > 0 && !lista.includes(de.etapas[i]!)) i--;
	return i - entradasAte(de);
}

/**
 * As entradas a abrir para continuar numa etapa como se a pessoa tivesse andado
 * até ela. Se a etapa não vale mais (ficou menor de 18), vai à conferência.
 */
export function caminhosAte(
	etapa: Etapa,
	ficha: Pick<Ficha, 'nascimento'>,
	de: Caminho = INICIO,
	hoje: Date = new Date()
): Caminho[] {
	const lista = etapasPara(ficha, hoje);
	const fim = lista.includes(etapa) ? lista.indexOf(etapa) : lista.length - 1;
	let atual = de;
	return lista.slice(1, fim + 1).map((e) => (atual = abrirEtapa(atual, e)));
}

/**
 * O caminho guardado nesta entrada do histórico. Logo depois de recarregar, o
 * SvelteKit ainda não devolveu o estado em `page.state`; o navegador, sim. Se
 * não achar, a ficha abre no começo, com "Continuar de onde parei".
 */
export function caminhoGuardado(estadoDoNavegador: unknown): Caminho | null {
	if (!estadoDoNavegador || typeof estadoDoNavegador !== 'object') return null;
	for (const valor of Object.values(estadoDoNavegador)) {
		const ficha = (valor as { ficha?: Partial<Caminho> } | null)?.ficha;
		const etapas = ficha?.etapas;
		if (Array.isArray(etapas) && etapas.length && etapas.every((e) => ETAPAS.includes(e))) {
			return { etapas, ...(ficha?.volta && { volta: true }) };
		}
	}
	return null;
}
