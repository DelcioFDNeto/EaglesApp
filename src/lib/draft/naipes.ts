/** O desenho e a cor de cada naipe. O que cada um quer dizer mora em `$shared/draft`. */
import type { Naipe } from '$shared/draft';

/** Silhuetas cheias numa grade de 24, para se lerem miúdas no canto da carta. */
export const DESENHO: Record<Naipe, string> = {
	// Raio.
	fisico: 'M13.6 1.8 4.4 13.6h5.9L9.4 22.2l10.2-12.6h-6.4l.4-7.8Z',
	// Bíblia aberta.
	biblico:
		'M11.2 6.6C9 5 6 4.3 2.6 4.6v13.9c3.4-.3 6.2.3 8.6 2V6.6Z M12.8 6.6c2.2-1.6 5.2-2.3 8.6-2v13.9c-3.4-.3-6.2.3-8.6 2V6.6Z',
	// Torre do xadrez.
	mental:
		'M5.6 2.8h3v2.1h1.9V2.8h3v2.1h1.9V2.8h3v5.4l-2.2 2.1v5.5l2.4 2.3v3.1H5.4v-3.1l2.4-2.3v-5.5L5.6 8.2V2.8Z',
	// Alvo.
	coordenacaoMotora:
		'M12 2.4a9.6 9.6 0 1 0 0 19.2 9.6 9.6 0 0 0 0-19.2Zm0 3.1a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13Zm0 3.2a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6Z',
	// Quatro losangos, um de cada cor (NaipeIcone pinta um por um).
	coringa:
		'M12 1.8l4.2 4.9L12 11.6 7.8 6.7Z M17.3 7.8l4.9 4.2-4.9 4.2-4.9-4.2Z M12 12.4l4.2 4.9-4.2 4.9-4.2-4.9Z M6.7 7.8l4.9 4.2-4.9 4.2L1.8 12Z'
};

const TOKEN: Record<Exclude<Naipe, 'coringa'>, string> = {
	fisico: 'fisico',
	biblico: 'biblico',
	mental: 'mental',
	coordenacaoMotora: 'coordenacao'
};

/** As quatro cores, na ordem dos losangos do Coringa. */
export const CORES_DO_CORINGA = Object.values(TOKEN).map((t) => `var(--naipe-${t})`);

export function corDoNaipe(naipe: Naipe): string {
	return naipe === 'coringa' ? 'var(--cor-texto)' : `var(--naipe-${TOKEN[naipe]})`;
}
