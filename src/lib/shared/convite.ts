/**
 * Convite do evento (peças puras, usadas no servidor e na tela): o texto
 * padrão, gerado na hora com os dados do evento, e os limites do convite.
 */

/** Tamanho máximo do texto próprio (o banco confere o mesmo, em caracteres). */
export const MAX_TEXTO_CONVITE = 2000;
export const MENSAGEM_TEXTO_LONGO = 'O texto do convite pode ter até 2000 caracteres.';

/** Maior arte que a API aceita antes de limpar (o serviço guarda até 3 MB). */
export const MAX_BYTES_ARTE = 8 * 1024 * 1024;
/**
 * Acima disto o aparelho reduz a arte antes de subir. Fica abaixo de 8 MB
 * porque o envio inteiro (arquivo e envelope do formulário) precisa caber no
 * limite de 8 MB por requisição da API.
 */
export const REDUZIR_ARTE_ACIMA_DE = 7 * 1024 * 1024;

/** Caracteres como o banco conta (um emoji é um caractere). */
export function tamanhoDoTexto(texto: string): number {
	return Array.from(texto).length;
}

const FUSO = 'America/Sao_Paulo';
const DIAS = [
	'domingo',
	'segunda-feira',
	'terça-feira',
	'quarta-feira',
	'quinta-feira',
	'sexta-feira',
	'sábado'
];
const DIAS_EM_INGLES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PARTES = new Intl.DateTimeFormat('en-US', {
	timeZone: FUSO,
	year: 'numeric',
	month: 'numeric',
	day: 'numeric',
	hour: 'numeric',
	minute: 'numeric',
	hourCycle: 'h23',
	weekday: 'short'
});

type Partes = {
	ano: number;
	mes: number;
	dia: number;
	hora: number;
	minuto: number;
	diaDaSemana: number;
};

function emBrasilia(d: Date): Partes {
	const p = Object.fromEntries(PARTES.formatToParts(d).map((x) => [x.type, x.value]));
	return {
		ano: Number(p.year),
		mes: Number(p.month),
		dia: Number(p.day),
		hora: Number(p.hour) % 24,
		minuto: Number(p.minute),
		diaDaSemana: DIAS_EM_INGLES.indexOf(p.weekday ?? '')
	};
}

const doisDigitos = (n: number) => String(n).padStart(2, '0');

/** "sexta-feira, 11/12" */
const dia = (p: Partes) =>
	`${DIAS[p.diaDaSemana] ?? ''}, ${doisDigitos(p.dia)}/${doisDigitos(p.mes)}`;

/** "19h" ou "19h30" */
const hora = (p: Partes) => `${p.hora}h${p.minuto ? doisDigitos(p.minuto) : ''}`;

/** "sexta-feira, 11/12", no fuso de Brasília. */
export const diaDoEncontro = (inicio: string | Date) => dia(emBrasilia(new Date(inicio)));

/** "19h30", no fuso de Brasília. */
export const horaDoEncontro = (inicio: string | Date) => hora(emBrasilia(new Date(inicio)));

/** "sexta-feira, 11/12, às 19h30", no fuso de Brasília. */
export const diaEHora = (inicio: string | Date) =>
	`${diaDoEncontro(inicio)}, às ${horaDoEncontro(inicio)}`;

/** Primeira letra maiúscula, para abrir uma linha. */
export const comMaiuscula = (texto: string) => `${texto.charAt(0).toUpperCase()}${texto.slice(1)}`;

function saudacao(hora: number): string {
	if (hora < 12) return 'Bom dia';
	if (hora < 18) return 'Boa tarde';
	return 'Boa noite';
}

/** "Nesta sexta-feira" / "Neste sábado" nos próximos 6 dias; depois, "No dia 21/12". */
function quando(evento: Partes, agora: Partes): string {
	const dias = Math.round(
		(Date.UTC(evento.ano, evento.mes - 1, evento.dia) -
			Date.UTC(agora.ano, agora.mes - 1, agora.dia)) /
			86_400_000
	);
	if (dias >= 0 && dias <= 6) {
		const fimDeSemana = evento.diaDaSemana === 0 || evento.diaDaSemana === 6;
		return `${fimDeSemana ? 'Neste' : 'Nesta'} ${DIAS[evento.diaDaSemana]}`;
	}
	return `No dia ${doisDigitos(evento.dia)}/${doisDigitos(evento.mes)}`;
}

/** A linha que leva à confirmação: sempre a última do convite. */
export const linhaDoLink = (link: string) => `✅ Confirme sua presença: ${link}`;

/** O texto já leva a este encontro? Link de outro encontro não conta. */
export function temLink(texto: string, link: string): boolean {
	return texto
		.split(link)
		.slice(1)
		.some((depois) => !/^[\w-]/.test(depois));
}

/** O texto com a linha do link no fim; se já leva ao encontro, fica como está. */
export function incluirLink(texto: string, link: string): string {
	if (temLink(texto, link)) return texto;
	return [texto.trimEnd(), linhaDoLink(link)].filter(Boolean).join('\n');
}

/** O texto sem as linhas que levam ao encontro, para mandar à IA. */
export function semLink(texto: string, link: string): string {
	return texto
		.split('\n')
		.filter((linha) => !temLink(linha, link))
		.join('\n');
}

/**
 * O texto padrão do convite, no formato que a liderança manda no grupo.
 * Saudação pela hora de `agora` e datas no fuso de Brasília. `link` só vem
 * quando o encontro ainda recebe respostas.
 */
export function textoPadraoConvite(e: {
	titulo: string;
	inicio: string | Date;
	local: string | null;
	localUrl?: string | null;
	ehPg: boolean;
	link?: string | null;
	agora?: Date;
}): string {
	const inicio = emBrasilia(new Date(e.inicio));
	const agora = emBrasilia(e.agora ?? new Date());
	const ola = saudacao(agora.hora);

	const abertura = e.ehPg
		? `${ola} minhas águias! ${quando(inicio, agora)} temos mais um encontro especial do nosso PG! Vai ser um tempo leve e muito abençoado de comunhão, conversa boa e reflexão na Palavra. Tem um lugar esperando por você — e se quiser convidar um amigo, será super bem-vindo! 💛`
		: `${ola}! Fica o convite para ${e.titulo.trim()}.`;

	const local = e.local?.trim();
	const localUrl = e.localUrl?.trim();
	return [
		abertura,
		`📅 Data: ${comMaiuscula(dia(inicio))}`,
		`⏰ Horário: ${hora(inicio)}`,
		local ? `📍 Local: ${local}` : null,
		localUrl ? `🗺️ Mapa: ${localUrl}` : null,
		e.link ? linhaDoLink(e.link) : null
	]
		.filter((linha) => linha !== null)
		.join('\n');
}

/** O convite como a API entrega no evento: texto próprio (null = padrão) e a arte. */
export type DadosConvite = { texto: string | null; arteUrl: string | null };
