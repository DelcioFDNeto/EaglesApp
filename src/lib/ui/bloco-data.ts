/**
 * A data em bloco do ingresso: dia da semana, dia e mês, curtos e em
 * maiúsculas (QUA / 09 / DEZ). Sem `timeZone`, vale o fuso do aparelho, como
 * nas outras datas do app.
 */
export type PartesData = { semana: string; dia: string; mes: string };

const formatadores = new Map<string, Intl.DateTimeFormat>();

function formatador(timeZone?: string): Intl.DateTimeFormat {
	const chave = timeZone ?? '';
	let f = formatadores.get(chave);
	if (!f) {
		f = new Intl.DateTimeFormat('pt-BR', {
			weekday: 'short',
			day: '2-digit',
			month: 'short',
			timeZone
		});
		formatadores.set(chave, f);
	}
	return f;
}

export function partesDaData(iso: string, timeZone?: string): PartesData | null {
	const data = new Date(iso);
	if (Number.isNaN(data.getTime())) return null;
	const partes = formatador(timeZone).formatToParts(data);
	// "qua." → "QUA": sem o ponto da abreviação.
	const parte = (tipo: Intl.DateTimeFormatPartTypes) =>
		(partes.find((p) => p.type === tipo)?.value ?? '').replace('.', '').toUpperCase();
	return { semana: parte('weekday'), dia: parte('day'), mes: parte('month') };
}
