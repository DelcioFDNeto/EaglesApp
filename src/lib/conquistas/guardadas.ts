/**
 * As conquistas no perfil: as do servidor, com as que só este aparelho ainda conhece. Fica fora de
 * `regras.ts` para não pesar em quem só recebe o aviso.
 */
import { CHAVES_CONQUISTA, type ConquistaGuardada } from '$shared/conquistas';
import { marcaDaConquista } from './regras';

export function doAparelho(
	armazenamento: Pick<Storage, 'getItem'>,
	personId: string
): ConquistaGuardada[] {
	try {
		return CHAVES_CONQUISTA.flatMap((chave) => {
			const marca = armazenamento.getItem(marcaDaConquista(personId, chave));
			// Até a versão anterior, a marca era só `1`.
			return marca === null ? [] : [{ chave, em: marca === '1' ? null : marca }];
		});
	} catch {
		return [];
	}
}

/** Da mais recente à mais antiga, com as sem dia por último; `faltam` são as que o servidor não tem. */
export function juntar(
	servidor: ConquistaGuardada[],
	aparelho: ConquistaGuardada[]
): { todas: ConquistaGuardada[]; faltam: ConquistaGuardada[] } {
	const conhecidas = servidor.filter((c) => CHAVES_CONQUISTA.includes(c.chave));
	const faltam = aparelho.filter((a) => !conhecidas.some((c) => c.chave === a.chave));
	const todas = [...conhecidas, ...faltam].sort((a, b) => (b.em ?? '').localeCompare(a.em ?? ''));
	return { todas, faltam };
}
