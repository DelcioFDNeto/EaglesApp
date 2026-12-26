/**
 * Datas para leitura rápida ("há 3 dias", "agora há pouco"), em pt-BR.
 * Puro (sem DOM): serve à tela e aos testes.
 */

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;

export function tempoRelativo(
	quando: string | Date | null | undefined,
	agora: Date = new Date()
): string | null {
	if (!quando) return null;
	const data = typeof quando === 'string' ? new Date(quando) : quando;
	const ms = agora.getTime() - data.getTime();
	if (!Number.isFinite(ms)) return null;

	const futuro = ms < 0;
	const d = Math.abs(ms);
	const fmt = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });
	const sinal = futuro ? 1 : -1;

	if (d < MINUTO) return futuro ? 'em instantes' : 'agora há pouco';
	if (d < HORA) return fmt.format(sinal * Math.round(d / MINUTO), 'minute');
	if (d < DIA) return fmt.format(sinal * Math.round(d / HORA), 'hour');
	if (d < 30 * DIA) return fmt.format(sinal * Math.round(d / DIA), 'day');
	if (d < 365 * DIA) return fmt.format(sinal * Math.round(d / (30 * DIA)), 'month');
	return fmt.format(sinal * Math.round(d / (365 * DIA)), 'year');
}

/** "hoje", "ontem", "há 5 dias": pelo calendário de quem olha, e não por 24 horas corridas. */
export function haQuantosDias(quando: string | Date, agora: Date = new Date()): string {
	const dia = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DIA;
	const dias = dia(agora) - dia(new Date(quando));
	if (dias <= 0) return 'hoje';
	return dias === 1 ? 'ontem' : `há ${dias} dias`;
}

/** "hoje, 8h05", "ontem, 22h", "19/12, 10h30": com o ano, só se for outro. */
export function diaEHora(quando: number, agora: Date = new Date()): string {
	const data = new Date(quando);
	const minutos = data.getMinutes();
	const hora = `${data.getHours()}h${minutos ? String(minutos).padStart(2, '0') : ''}`;
	const dia = haQuantosDias(data, agora);
	if (dia === 'hoje' || dia === 'ontem') return `${dia}, ${hora}`;
	const outroAno = data.getFullYear() !== agora.getFullYear();
	return `${data.toLocaleDateString('pt-BR', {
		day: '2-digit',
		month: '2-digit',
		...(outroAno && { year: 'numeric' })
	})}, ${hora}`;
}

/** Quando a pessoa usou o app pela última vez. Por dia, que é o que o servidor registra. */
export function ultimoUso(
	quando: string | Date | null | undefined,
	agora: Date = new Date()
): string | null {
	if (!quando) return null;
	const recente = agora.getTime() - new Date(quando).getTime() < 30 * DIA;
	return recente ? haQuantosDias(quando, agora) : tempoRelativo(quando, agora);
}

export function dataHoraCurta(quando: string | Date | null | undefined): string | null {
	if (!quando) return null;
	const data = typeof quando === 'string' ? new Date(quando) : quando;
	return data.toLocaleString('pt-BR', {
		day: '2-digit',
		month: '2-digit',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit'
	});
}
