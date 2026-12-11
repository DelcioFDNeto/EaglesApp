/**
 * Exportação de evento para agenda pessoal:
 *   - arquivo `.ics` (RFC 5545 — Apple Calendar, Outlook, Android/iOS);
 *   - link direto para Google Agenda.
 *
 * Puro e sem dependências externas.
 */

export type EventoAgenda = {
	id: string;
	titulo: string;
	inicio: string | Date;
	fim?: string | Date | null;
	local?: string | null;
	localUrl?: string | null;
	descricao?: string | null;
	urlEvento?: string | null;
};

const DURACAO_PADRAO_MS = 2 * 60 * 60 * 1000;

const dois = (n: number) => String(n).padStart(2, '0');

/** Formata um instante em UTC no padrão iCalendar (`YYYYMMDDTHHMMSSZ`). */
function dataIcsUtc(d: Date): string {
	return (
		`${d.getUTCFullYear()}${dois(d.getUTCMonth() + 1)}${dois(d.getUTCDate())}` +
		`T${dois(d.getUTCHours())}${dois(d.getUTCMinutes())}${dois(d.getUTCSeconds())}Z`
	);
}

/** Escapa caracteres especiais de texto segundo a RFC 5545 (§3.3.11). */
function escaparIcs(texto: string): string {
	return texto
		.replace(/\\/g, '\\\\')
		.replace(/\r\n|\r|\n/g, '\\n')
		.replace(/;/g, '\\;')
		.replace(/,/g, '\\,');
}

function periodoEvento(e: EventoAgenda): { inicio: Date; fim: Date } {
	const inicio = new Date(e.inicio);
	const fimBruto = e.fim ? new Date(e.fim) : null;
	const fim =
		fimBruto && !Number.isNaN(fimBruto.getTime()) && fimBruto > inicio
			? fimBruto
			: new Date(inicio.getTime() + DURACAO_PADRAO_MS);
	return { inicio, fim };
}

function detalhesEvento(e: EventoAgenda): string {
	const partes: string[] = [];
	if (e.descricao?.trim()) partes.push(e.descricao.trim());
	if (e.localUrl?.trim()) partes.push(`Mapa: ${e.localUrl.trim()}`);
	if (e.urlEvento?.trim()) partes.push(`Detalhes no Eagles App: ${e.urlEvento.trim()}`);
	return partes.join('\n\n');
}

/** Gera conteúdo `.ics` (RFC 5545) pronto para download. */
export function gerarArquivoIcs(e: EventoAgenda, agora: Date = new Date()): string {
	const { inicio, fim } = periodoEvento(e);
	const detalhes = detalhesEvento(e);
	const local = e.local?.trim();
	const url = e.urlEvento?.trim() || e.localUrl?.trim();

	const linhas = [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//Eagles App//Eventos//PT-BR',
		'CALSCALE:GREGORIAN',
		'METHOD:PUBLISH',
		'BEGIN:VEVENT',
		`UID:eagles-evento-${e.id}@eagles.app`,
		`DTSTAMP:${dataIcsUtc(agora)}`,
		`DTSTART:${dataIcsUtc(inicio)}`,
		`DTEND:${dataIcsUtc(fim)}`,
		`SUMMARY:${escaparIcs(e.titulo.trim() || 'Evento Eagles')}`,
		local ? `LOCATION:${escaparIcs(local)}` : null,
		detalhes ? `DESCRIPTION:${escaparIcs(detalhes)}` : null,
		url ? `URL:${url}` : null,
		'END:VEVENT',
		'END:VCALENDAR'
	].filter((l): l is string => l !== null);

	return `${linhas.join('\r\n')}\r\n`;
}

/** Link direto para adicionar o evento no Google Agenda. */
export function urlGoogleAgenda(e: EventoAgenda): string {
	const { inicio, fim } = periodoEvento(e);
	const params = new URLSearchParams({
		action: 'TEMPLATE',
		text: e.titulo.trim() || 'Evento Eagles',
		dates: `${dataIcsUtc(inicio)}/${dataIcsUtc(fim)}`
	});
	const detalhes = detalhesEvento(e);
	if (detalhes) params.set('details', detalhes);
	if (e.local?.trim()) params.set('location', e.local.trim());
	return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** Nome seguro para o download do arquivo `.ics`. */
export function nomeArquivoIcs(titulo: string): string {
	const slug = titulo
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 50);
	return `${slug || 'evento-eagles'}.ics`;
}
