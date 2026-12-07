import { AGUIAS_AWARDS } from '$shared/hall/aguias-awards';

/**
 * As artes da águia que a cerimônia usa (incluindo todos os ícones cadastrados no catálogo
 * de categorias). O preparo baixa e decodifica todas junto das fotos, para nenhuma águia
 * aparecer pela metade no telão.
 */
const ARTE_BASE = [
	'/arte/aguia-mergulho.webp',
	'/arte/aguia-com-estrela.webp',
	'/arte/brasao-asa.webp',
	'/arte/brasao-corpo.webp',
	'/arte/pena.webp',
	'/arte/pena-clara.webp',
	'/arte/aguia-marca-dagua.svg'
] as const;

export const ARTE_DA_CERIMONIA: readonly string[] = [
	...new Set([...ARTE_BASE, ...AGUIAS_AWARDS.flatMap((a) => (a.src ? [a.src] : []))])
];

/** Nunca rejeita: uma arte que falha ou passa do prazo só aparece quando chegar. */
export function prepararArte(prazoMs: number): Promise<void> {
	return Promise.all(
		ARTE_DA_CERIMONIA.map(
			(src) =>
				new Promise<void>((resolver) => {
					const timer = setTimeout(resolver, prazoMs);
					const img = new Image();
					img.src = src;
					img
						.decode()
						.catch(() => undefined)
						.finally(() => {
							clearTimeout(timer);
							resolver();
						});
				})
		)
	).then(() => undefined);
}
