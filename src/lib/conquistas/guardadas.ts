import { api } from '$lib/api';
import { sessao } from '$lib/sessao.svelte';
import { chaveDoTour } from '$lib/tour/visto';
import {
	CHAVES_CONQUISTA,
	MARCAS_DO_APARELHO,
	type ChaveConquista,
	type ConquistaGuardada,
	type MarcaDoAparelho
} from '$shared/conquistas';
import { marcaDaConquista } from './regras';

/** O que este aparelho sabe que a pessoa fez. */
export function doAparelho(
	armazenamento: Pick<Storage, 'getItem'>,
	personId: string
): Array<{ chave: MarcaDoAparelho; em: string | null }> {
	const ler = (chave: MarcaDoAparelho) =>
		armazenamento.getItem(marcaDaConquista(personId, chave)) ??
		// O tour completo já se guardava, sem o dia.
		(chave === 'tour' ? armazenamento.getItem(chaveDoTour(personId)) : null);
	try {
		return MARCAS_DO_APARELHO.flatMap((chave) => {
			const marca = ler(chave);
			// Já houve marca que era só `1`.
			return marca === null ? [] : [{ chave, em: marca === '1' ? null : marca }];
		});
	} catch {
		return [];
	}
}

/**
 * Leva as conquistas para o servidor, sem esperar. Se não der, elas continuam no aparelho e sobem
 * depois. O visitante não tem perfil: as dele sobem se virar membro.
 */
export function guardarNoServidor(conquistas: ConquistaGuardada[]): void {
	if (!sessao.dados?.permissoes.includes('person.view')) return;
	api.post('/api/conquistas', { conquistas }).catch(() => {});
}

const ehConquista = (c: { chave: string; em: string | null }): c is ConquistaGuardada =>
	CHAVES_CONQUISTA.includes(c.chave as ChaveConquista);

/**
 * As do servidor com as que só este aparelho ainda conhece, da mais recente à mais antiga, com as
 * sem dia por último; `faltam` são as que o servidor não tem.
 */
export function juntar(
	servidor: ConquistaGuardada[],
	aparelho: ReturnType<typeof doAparelho>
): { todas: ConquistaGuardada[]; faltam: ConquistaGuardada[] } {
	const conhecidas = servidor.filter(ehConquista);
	const faltam = aparelho
		.filter(ehConquista)
		.filter((a) => !conhecidas.some((c) => c.chave === a.chave));
	const todas = [...conhecidas, ...faltam].sort((a, b) => (b.em ?? '').localeCompare(a.em ?? ''));
	return { todas, faltam };
}
