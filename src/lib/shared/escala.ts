/**
 * Resposta de quem está na escala: a própria pessoa diz se pode fazer a função, e quem cuida da
 * escala vê onde falta gente. Peças puras, do servidor e da tela.
 */

export const RESPOSTAS_DA_ESCALA = ['posso', 'nao_posso'] as const;
export type RespostaDaEscala = (typeof RESPOSTAS_DA_ESCALA)[number];

/** Tamanho máximo do motivo do "Não posso" (o banco confere o mesmo). */
export const MAX_MOTIVO = 200;

/** `nao_vai`: não respondeu pela função, mas disse que não vai ao encontro. */
export type SituacaoNaEscala = 'pode' | 'nao_pode' | 'nao_vai' | 'sem_resposta';

/** A função de quem está usando o app, com a resposta dela. */
export type MinhaFuncao = {
	escalaId: string;
	funcao: string;
	status: string;
	resposta: RespostaDaEscala | null;
	motivo: string | null;
	situacao: SituacaoNaEscala | null;
	/** Falso em proposta, função cumprida e encontro cancelado ou que já terminou. */
	podeResponder: boolean;
};

/** Um encontro em que a pessoa serviu, com o que ela fez nele. */
export type Servico = {
	eventoId: string;
	titulo: string;
	inicio: string;
	funcoes: string[];
};

/**
 * O que se sabe de quem está num item da escala. Vale o que a pessoa disse da função; sem isso, o
 * "Não vou" ao encontro já diz que ela não vai fazer. Em proposta, que ninguém respondeu ainda, e
 * no encontro que não recebe mais resposta (`aberto` falso), só importa quem não pode ou não vai.
 * `null` quando não há o que esperar da pessoa.
 */
export function situacaoNaEscala(
	item: { status: string; personId: string | null; resposta: string | null },
	presenca: string | null | undefined,
	aberto = true
): SituacaoNaEscala | null {
	if (!item.personId || item.status === 'cumprida' || item.status === 'trocada') return null;
	if (item.resposta === 'nao_posso') return 'nao_pode';
	if (item.resposta !== 'posso' && presenca === 'nao_vou') return 'nao_vai';
	if (!aberto || item.status === 'proposta') return null;
	return item.resposta === 'posso' ? 'pode' : 'sem_resposta';
}

/** A função precisa de outra pessoa? */
export function precisaDeOutraPessoa(situacao: SituacaoNaEscala | null | undefined): boolean {
	return situacao === 'nao_pode' || situacao === 'nao_vai';
}

/** Fim do aviso de quem está na escala e ainda não respondeu. */
export const PEDE_RESPOSTA = 'Diga se você pode.';

/**
 * A escala no texto que vai para o grupo, uma linha por pessoa. Quem não pode fica de fora, e a
 * função que ficou sem ninguém aparece "a definir". Só nomes: nada de contato ou foto (RN-33).
 */
export function linhasDaEscala(
	itens: ReadonlyArray<{
		responsabilidadeNome: string;
		pessoaNome: string;
		status?: string;
		situacao?: SituacaoNaEscala | null;
	}>
): string[] {
	const ativos = itens.filter((i) => i.status !== 'trocada');
	const comGente = new Set(
		ativos.filter((i) => !precisaDeOutraPessoa(i.situacao)).map((i) => i.responsabilidadeNome)
	);
	const linhas: string[] = [];
	for (const { responsabilidadeNome: funcao, pessoaNome, status, situacao } of ativos) {
		if (!precisaDeOutraPessoa(situacao)) {
			linhas.push(`• ${funcao}: ${pessoaNome}${status === 'proposta' ? ' (proposta)' : ''}`);
		} else if (!comGente.has(funcao)) {
			comGente.add(funcao);
			linhas.push(`• ${funcao}: a definir`);
		}
	}
	return linhas;
}
