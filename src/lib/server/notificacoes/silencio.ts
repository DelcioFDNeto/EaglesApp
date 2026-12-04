/** Janela de silêncio das notificações, sempre na hora de Brasília. */

const HORA_MS = 3_600_000;

/**
 * Retorna a hora (0–23) no fuso `America/Sao_Paulo` para um instante dado.
 */
export function horaEmSaoPaulo(agora: Date = new Date()): number {
	const partes = new Intl.DateTimeFormat('en-US', {
		timeZone: 'America/Sao_Paulo',
		hour: '2-digit',
		hourCycle: 'h23'
	}).formatToParts(agora);
	const hora = Number(partes.find((p) => p.type === 'hour')?.value ?? '0');
	return Number.isFinite(hora) ? hora % 24 : 0;
}

/**
 * Verifica se o horário atual está dentro da janela de silêncio da pessoa (padrão 22h–7h).
 * Suporta virada de meia-noite (ex.: 22 → 7) e aceita tanto hora inteira (0–23) quanto `Date`.
 */
export function estaEmSilencio(
	horaAtual: number | Date,
	quietStartHour = 22,
	quietEndHour = 7
): boolean {
	const hora =
		horaAtual instanceof Date
			? horaEmSaoPaulo(horaAtual)
			: ((Math.floor(horaAtual) % 24) + 24) % 24;
	const inicio = ((Math.floor(quietStartHour) % 24) + 24) % 24;
	const fim = ((Math.floor(quietEndHour) % 24) + 24) % 24;

	if (inicio === fim) return false;
	if (inicio < fim) return hora >= inicio && hora < fim;
	return hora >= inicio || hora < fim;
}

/** Quando a janela de silêncio termina; `null` se a pessoa não está em silêncio. */
export function fimDoSilencio(agora: Date, quietStartHour = 22, quietEndHour = 7): Date | null {
	if (!estaEmSilencio(agora, quietStartHour, quietEndHour)) return null;
	const faltam = (quietEndHour - horaEmSaoPaulo(agora) + 24) % 24;
	const horaCheia = Math.floor(agora.getTime() / HORA_MS) * HORA_MS;
	return new Date(horaCheia + faltam * HORA_MS);
}
