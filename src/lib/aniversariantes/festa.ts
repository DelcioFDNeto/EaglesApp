/** O que a tela de Aniversariantes diz, o mês do endereço e o que já foi visto no aparelho. */
import { nomeCurto } from './mes';
import type { Aniversariante, Dia, Mes } from './tipos';

const enumerar = new Intl.ListFormat('pt-BR');
export const nomes = (quem: readonly Aniversariante[]) => enumerar.format(quem.map(nomeCurto));

/** `eu`: quem está olhando. No próprio dia, a festa é dela. */
export function tituloDaFesta(quem: readonly Aniversariante[], eu: string | null): string {
	const meu = quem.find((a) => a.id === eu);
	const outros = quem.filter((a) => a.id !== eu);
	if (!meu) return `Hoje é o dia de ${nomes(quem)}`;
	if (outros.length === 0) return `Hoje é o seu dia, ${nomeCurto(meu)}!`;
	return `Hoje é o seu dia e o de ${nomes(outros)}`;
}

export const parabens = (quem: readonly Aniversariante[]) =>
	`Feliz aniversário, ${nomes(quem)}! Muitas felicidades neste novo ano.`;

export const contagem = ({ dias, quem }: { dias: number; quem: readonly Aniversariante[] }) =>
	dias === 1
		? `Amanhã é o aniversário de ${nomes(quem)}`
		: `Faltam ${dias} dias para o aniversário de ${nomes(quem)}`;

export function porSubgrupo(
	lista: readonly Aniversariante[]
): { nome: string; pessoas: Aniversariante[] }[] {
	const grupos = new Map<string | null, Aniversariante[]>();
	for (const a of lista) {
		const pessoas = grupos.get(a.grupo);
		if (pessoas) pessoas.push(a);
		else grupos.set(a.grupo, [a]);
	}
	return [...grupos]
		.sort(([a], [b]) => Number(a === null) - Number(b === null))
		.map(([nome, pessoas]) => ({ nome: nome ?? 'Sem subgrupo', pessoas }));
}

export function lerMes(busca: URLSearchParams, hoje: Mes): Mes {
	const inteiro = (chave: string, menor: number, maior: number) => {
		const n = Number(busca.get(chave) ?? NaN);
		return Number.isInteger(n) && n >= menor && n <= maior ? n : null;
	};
	const mes = inteiro('mes', 1, 12);
	if (mes === null) return { ano: hoje.ano, mes: hoje.mes };
	return { ano: inteiro('ano', 1900, 2100) ?? hoje.ano, mes };
}

const CHAVE = 'eagles:festa-vista';

/** A luz que baixa e as velas que se acendem rodam uma vez por dia em cada aparelho. */
export function primeiraVezHoje(guarda: Pick<Storage, 'getItem' | 'setItem'>, hoje: Dia): boolean {
	const dia = `${hoje.ano}-${hoje.mes}-${hoje.dia}`;
	try {
		if (guarda.getItem(CHAVE) === dia) return false;
		guarda.setItem(CHAVE, dia);
	} catch {
		// Memória bloqueada ou cheia: a abertura roda de novo na próxima visita.
	}
	return true;
}
