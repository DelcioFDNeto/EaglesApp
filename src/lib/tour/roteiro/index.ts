/**
 * O roteiro do tour guiado: módulo por módulo, tela por tela e botão por
 * botão, cada parte com a permissão que a abre.
 *
 * Só entra no app quando alguém começa o tour (ver `estado.svelte.ts`).
 */
import { ADMIN, LIDERANCA } from './administrar';
import { CONTA, NOTIFICACOES } from './conta';
import { ANIVERSARIANTES, DRAFT, HALL } from './convivio';
import { ASSISTENTE, EMBLEMAS, FINANCEIRO, FREQUENCIA, PESSOAS } from './cuidar';
import { montarParadas } from './curto';
import { AVISOS, ESCALAS, GRUPOS, TAREFAS } from './equipe';
import { EVENTOS } from './eventos';
import { INICIO, MENU } from './inicio';
import { escolher, montar, permissoesCitadas } from './montar';
import type { ModuloEscrito, ModuloTour, PapelTour, PassoTour, PlataformaTour } from './tipos';

export { montarPassos, NIVEL_DA_PERMISSAO } from './montar';
export type * from './tipos';

/** Na ordem do menu, com a conta no fim. */
const ROTEIRO: readonly ModuloEscrito[] = [
	INICIO,
	MENU,
	EVENTOS,
	GRUPOS,
	ESCALAS,
	TAREFAS,
	AVISOS,
	DRAFT,
	ANIVERSARIANTES,
	HALL,
	PESSOAS,
	FREQUENCIA,
	EMBLEMAS,
	FINANCEIRO,
	ASSISTENTE,
	LIDERANCA,
	ADMIN,
	NOTIFICACOES,
	CONTA
];

/** A mesma largura em que o app troca a barra de baixo pelo menu lateral. */
export function detectarPlataforma(largura: number): PlataformaTour {
	return largura >= 960 ? 'desktop' : 'mobile';
}

/** O que a pessoa abre no app, com o que ela pode fazer em cada módulo. */
export function montarModulos(
	permissoes: readonly string[],
	plataforma: PlataformaTour
): ModuloTour[] {
	return montar(ROTEIRO, permissoes, plataforma);
}

export function montarPassosDoCurto(
	permissoes: readonly string[],
	plataforma: PlataformaTour
): PassoTour[] {
	return montarParadas(
		montarModulos(permissoes, plataforma),
		plataforma,
		(texto) => escolher(texto, { permissoes, plataforma }) ?? ''
	);
}

/** O nível em que a pessoa está, para dizer na capa o que o tour vai mostrar. */
export function papelDasPermissoes(permissoes: readonly string[]): PapelTour {
	const tem = (p: string) => permissoes.includes(p);
	// Só os líderes (e o Master) podem ter esta: é regra do sistema.
	if (tem('rbac.manage')) return 'lider';
	if (tem('person.create')) return 'conselheiro';
	return tem('person.view') ? 'membro' : 'visitante';
}

/** Tempo de ler com calma, para o tour que anda sozinho. */
export function tempoDeLeitura(texto: string): number {
	return Math.min(14_000, Math.max(3_000, 2_500 + texto.length * 45));
}

export const permissoesDoRoteiro = (): string[] => permissoesCitadas(ROTEIRO);
