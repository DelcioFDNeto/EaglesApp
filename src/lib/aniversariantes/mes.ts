/** As contas da tela de Aniversariantes: o calendário, quem faz em cada dia e quanto falta. */
import { diaDaFesta } from '$shared/aniversario';
import { diaDe } from '$shared/financeiro/meses';
import type { Aniversariante, Dia, Mes } from './tipos';

export const MESES = [
	'janeiro',
	'fevereiro',
	'março',
	'abril',
	'maio',
	'junho',
	'julho',
	'agosto',
	'setembro',
	'outubro',
	'novembro',
	'dezembro'
];

/** O dia de hoje no fuso da equipe, e não no do aparelho: é ele que o lembrete usa. */
export function hojeDaEquipe(agora: Date = new Date()): Dia {
	const [ano, mes, dia] = diaDe(agora).split('-').map(Number) as [number, number, number];
	return { ano, mes, dia };
}

export const mesmoMes = (a: Mes, b: Mes) => a.ano === b.ano && a.mes === b.mes;

export function outroMes({ ano, mes }: Mes, passo: 1 | -1): Mes {
	const d = new Date(Date.UTC(ano, mes - 1 + passo, 1));
	return { ano: d.getUTCFullYear(), mes: d.getUTCMonth() + 1 };
}

/** As semanas do mês, de domingo a sábado. `null` é dia de outro mês. */
export function semanasDoMes(ano: number, mes: number): (number | null)[][] {
	const antes = new Date(Date.UTC(ano, mes - 1, 1)).getUTCDay();
	const dias = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
	return Array.from({ length: Math.ceil((antes + dias) / 7) }, (_, semana) =>
		Array.from({ length: 7 }, (_, coluna) => {
			const dia = semana * 7 + coluna - antes + 1;
			return dia >= 1 && dia <= dias ? dia : null;
		})
	);
}

/** O dia da semana, por extenso ou curto: "sexta-feira", "sex". */
export const semanaDe = ({ ano, mes, dia }: Dia, curta = false): string =>
	new Date(Date.UTC(ano, mes - 1, dia))
		.toLocaleDateString('pt-BR', { weekday: curta ? 'short' : 'long', timeZone: 'UTC' })
		.replace('.', '');

export const festaDe = (a: Aniversariante, ano: number) => diaDaFesta(a.dia, a.mes, ano);

export const doDia = (lista: readonly Aniversariante[], ano: number, dia: number) =>
	lista.filter((a) => festaDe(a, ano) === dia);

/** Dias até o aniversário no `ano` mostrado. Negativo: já passou. */
export const diasAte = (a: Aniversariante, ano: number, hoje: Dia): number =>
	(Date.UTC(ano, a.mes - 1, festaDe(a, ano)) - Date.UTC(hoje.ano, hoje.mes - 1, hoje.dia)) /
	86_400_000;

/** "hoje", "amanhã", "em 3 dias"; vazio para o que passou. */
export const quandoSera = (dias: number): string =>
	dias < 0 ? '' : dias === 0 ? 'hoje' : dias === 1 ? 'amanhã' : `em ${dias} dias`;

/** A próxima festa depois de hoje, com todos que fazem no mesmo dia. */
export function proximaFesta(
	lista: readonly Aniversariante[],
	ano: number,
	hoje: Dia
): { dias: number; quem: Aniversariante[] } | null {
	const faltam = lista.map((a) => ({ a, dias: diasAte(a, ano, hoje) })).filter((x) => x.dias > 0);
	if (faltam.length === 0) return null;
	const dias = Math.min(...faltam.map((x) => x.dias));
	return { dias, quem: faltam.filter((x) => x.dias === dias).map((x) => x.a) };
}

export const nomeCurto = (a: Pick<Aniversariante, 'nome' | 'apelido'>): string =>
	a.apelido ?? a.nome.split(/\s+/)[0]!;
