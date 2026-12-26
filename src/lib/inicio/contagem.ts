/** Quanto falta para o encontro, em poucas palavras, no Início e na saudação do menu. */

const MINUTO = 60_000;
/** A API antiga não diz quando o encontro termina. */
const SEM_FIM = 120 * MINUTO;

/** Passou do fim. Na cópia guardada no aparelho, o "próximo" pode ser de dias atrás. */
export function jaTerminou(inicio: string, fim?: string, agora = new Date()): boolean {
	return +agora > (fim ? Date.parse(fim) : Date.parse(inicio) + SEM_FIM);
}

/** Começou e ainda não terminou. */
export function emAndamento(inicio: string, fim?: string, agora = new Date()): boolean {
	return +agora >= Date.parse(inicio) && !jaTerminou(inicio, fim, agora);
}

export function contagemDoEncontro(
	inicio: string,
	fim?: string,
	agora = new Date()
): string | null {
	const alvo = new Date(inicio);
	const falta = +alvo - +agora;
	if (Number.isNaN(falta)) return null;
	if ((falta > 0 && falta <= 30 * MINUTO) || emAndamento(inicio, fim, agora)) return 'Agora';
	const dia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
	const dias = Math.round((dia(alvo) - dia(agora)) / 86_400_000);
	if (dias === 0) return 'Hoje';
	if (dias === 1) return 'Amanhã';
	if (dias > 1 && dias <= 14) return `Em ${dias} dias`;
	return null;
}
