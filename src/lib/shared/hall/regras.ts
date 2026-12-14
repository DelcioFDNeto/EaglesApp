/**
 * Regras do Hall da Fama que valem igual no servidor e na tela: limites, o ano, os
 * problemas de uma premiação e os nomes de um registro.
 */

import { mesDe } from '../financeiro/meses';

export const LIMITE_FOTOS = 8;
export const LIMITE_REGISTROS = 6;
export const LIMITE_MEMBROS = 4;
export const LIMITE_CATEGORIAS = 30;
export const ANO_MINIMO = 1990;
/** Foto de quem não tem cadastro: até 8 MB no envio; acima de 7 MB o aparelho reduz antes. */
export const MAX_BYTES_FOTO_NOME = 8 * 1024 * 1024;
export const REDUZIR_FOTO_NOME_ACIMA_DE = 7 * 1024 * 1024;

/** O ano de agora no relógio de Brasília. */
export function anoAtual(agora: Date = new Date()): number {
	return Number(mesDe(agora).slice(0, 4));
}

export function erroDoAno(ano: number, agora: Date = new Date()): string | null {
	if (!Number.isInteger(ano) || ano < ANO_MINIMO) return 'Ano inválido.';
	if (ano > anoAtual(agora)) return 'O ano não pode ser futuro.';
	return null;
}

export type MembroRegra = { pessoaId: string } | { nome: string };
export type RegistroRegra = { venceu: boolean; membros: MembroRegra[] };
export type CategoriaRegra = { nome: string; registros: RegistroRegra[] };

/**
 * O que impede salvar (modo `salvar`) ou publicar (modo `publicar`) a premiação.
 * Nomes digitados iguais podem ser pessoas diferentes; só a mesma pessoa do cadastro
 * (o mesmo `pessoaId`) não pode aparecer duas vezes na categoria.
 */
export function problemasDaEdicao(
	categorias: CategoriaRegra[],
	modo: 'salvar' | 'publicar'
): string[] {
	const problemas: string[] = [];
	if (modo === 'publicar' && categorias.length === 0) {
		problemas.push('Cadastre ao menos uma categoria.');
	}
	categorias.forEach((categoria, i) => {
		const c = categoria.nome.trim() || `Categoria ${i + 1}`;
		const vencedores = categoria.registros.filter((r) => r.venceu).length;
		if (vencedores > 1) problemas.push(`${c}: só um vencedor por categoria.`);

		const pessoas = categoria.registros.flatMap((r) =>
			r.membros.flatMap((m) => ('pessoaId' in m ? [m.pessoaId] : []))
		);
		if (new Set(pessoas).size < pessoas.length) {
			problemas.push(`${c}: a mesma pessoa aparece duas vezes.`);
		}
		if (categoria.registros.length > LIMITE_REGISTROS) {
			problemas.push(`${c}: no máximo ${LIMITE_REGISTROS} registros.`);
		}
		if (categoria.registros.some((r) => r.membros.length > LIMITE_MEMBROS)) {
			problemas.push(`${c}: no máximo ${LIMITE_MEMBROS} pessoas por registro.`);
		}
		if (modo === 'publicar') {
			if (categoria.registros.length === 0) problemas.push(`${c}: cadastre ao menos um registro.`);
			else if (vencedores === 0) problemas.push(`${c}: falta o vencedor.`);
		}
	});
	return problemas;
}

/** "Ana", "Ana e João", "Ana, João e Bia". */
export function juntarNomes(nomes: string[]): string {
	if (nomes.length <= 1) return nomes[0] ?? '';
	return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}

/** O nome do grupo, se houver; senão, os nomes ligados por "e". */
export function nomeDoRegistro(r: {
	nomeGrupo: string | null;
	membros: { nome: string }[];
}): string {
	const grupo = r.nomeGrupo?.trim();
	return grupo ? grupo : juntarNomes(r.membros.map((m) => m.nome));
}

/** Categoria com um registro só: não tem indicados, só o vencedor. */
export function ehTituloDireto(c: { registros: readonly unknown[] }): boolean {
	return c.registros.length === 1;
}

/** O selo do cartão: o prêmio mais recente e, no mesmo ano, o que vem antes na cerimônia. */
export function escolherSelo(
	premios: { ano: number; posicaoCategoria: number; categoria: string }[]
): { ano: number; categoria: string } | null {
	let melhor: (typeof premios)[number] | null = null;
	for (const p of premios) {
		if (
			!melhor ||
			p.ano > melhor.ano ||
			(p.ano === melhor.ano && p.posicaoCategoria < melhor.posicaoCategoria)
		) {
			melhor = p;
		}
	}
	return melhor ? { ano: melhor.ano, categoria: melhor.categoria } : null;
}
