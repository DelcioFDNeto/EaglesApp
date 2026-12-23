/** As partes da página do encontro, para quem lidera. */
export type AbaDoEncontro = 'encontro' | 'escala' | 'respostas' | 'chamada';

/** Quem lidera chega antes para preparar: com esta antecedência a chamada já é o que importa. */
const ANTECEDENCIA_MS = 60 * 60_000;

/** Chegou a hora do encontro, e ela não passa: depois dele, continuam valendo a chamada e as fotos. */
export function chegouAHora(inicio: string | Date, agora: number): boolean {
	return agora >= new Date(inicio).getTime() - ANTECEDENCIA_MS;
}

/** A aba que a página mostra: a do endereço ou, sem ela, a que combina com o momento. */
export function abaAberta(
	url: URL,
	contexto: {
		/** As que a pessoa vê. */
		abas: readonly AbaDoEncontro[];
		/** O check-in por QR Code está ligado neste encontro. */
		checkin: boolean;
		/** Chegou a hora, e é esta pessoa que faz a chamada. */
		horaDaChamada: boolean;
	}
): AbaDoEncontro {
	const existe = (aba: string | null): aba is AbaDoEncontro => contexto.abas.some((a) => a === aba);

	const pedida = url.searchParams.get('aba');
	if (existe(pedida)) return pedida;
	// As fotos ficam na primeira aba, e o link delas vale a qualquer hora.
	if (url.hash === '#momentos' || !existe('chamada')) return 'encontro';
	const veioPeloQr = contexto.checkin && url.searchParams.has('checkin');
	return veioPeloQr || contexto.horaDaChamada ? 'chamada' : 'encontro';
}
