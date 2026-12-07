/**
 * Baixa as imagens da cerimônia antes de ela começar, para nenhum retrato ou arte aparecer pela
 * metade no telão. Nunca rejeita: uma imagem que falha ou volta vazia conta como falha, e quem
 * chamou mostra as iniciais no lugar.
 */
export async function prepararImagens(
	urls: string[],
	carregar: (url: string) => Promise<string | null>,
	aoProgredir: (feitas: number, total: number) => void,
	simultaneas = 4
): Promise<{ mapa: Map<string, string>; falhas: number }> {
	// Uma URL repetida (a mesma pessoa em duas categorias) baixa uma vez só.
	const unicas = [...new Set(urls)];
	const mapa = new Map<string, string>();
	let falhas = 0;
	let feitas = 0;
	let proxima = 0;

	async function trabalhar() {
		while (proxima < unicas.length) {
			const url = unicas[proxima]!;
			proxima += 1;
			try {
				const pronta = await carregar(url);
				if (pronta === null) falhas += 1;
				else mapa.set(url, pronta);
			} catch {
				falhas += 1;
			}
			feitas += 1;
			aoProgredir(feitas, unicas.length);
		}
	}

	const trabalhadores = Math.min(Math.max(1, simultaneas), unicas.length);
	await Promise.all(Array.from({ length: trabalhadores }, trabalhar));
	return { mapa, falhas };
}
