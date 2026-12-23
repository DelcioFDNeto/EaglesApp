import * as envPublico from '$env/static/public';
import { caminhoDoEvento, enderecoParaLinks } from '$shared/endereco';

/** Endereço público do app, para links que saem do aparelho. */
export function enderecoDoApp(): string {
	// Por namespace, como em `api.ts`: um import nomeado quebraria o build sem a variável.
	const oficial = (envPublico as Record<string, string | undefined>).PUBLIC_SITE_URL;
	return enderecoParaLinks(oficial, window.location.origin);
}

/** Link do encontro: só o identificador, nunca o que mais estiver no endereço da página. */
export function linkDoEvento(id: string): string {
	return `${enderecoDoApp()}${caminhoDoEvento(id)}`;
}
