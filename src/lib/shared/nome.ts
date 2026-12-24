/**
 * Nome de exibição de uma pessoa no app.
 *
 * Quando a pessoa informou um apelido (nome abreviado, como gosta de ser
 * chamado), esse é usado na exibição. Caso contrário, usa-se o primeiro
 * nome do nome completo.
 *
 * O nome completo continua sendo o registro oficial (`fullName`).
 */
export function nomeExibicao(pessoa: {
	fullName: string | null;
	apelido: string | null | undefined;
}): string {
	const apelido = (pessoa.apelido ?? '').trim();
	if (apelido) return apelido;

	const completo = (pessoa.fullName ?? '').trim();
	if (!completo) return '';

	const primeiro = completo.split(/\s+/);
	return primeiro[0] ?? completo;
}

/** Partes do nome que não viram inicial: "Fulano de Tal" é FT. */
const PARTICULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);

/** Até duas iniciais, para o avatar de quem está sem foto. Só letras: emoji e sinais não contam. */
export function iniciais(nome: string): string {
	const palavras = nome
		.split(/\s+/)
		.map((p) => p.replace(/[^\p{L}]/gu, ''))
		.filter(Boolean);
	const nomes = palavras.filter((p) => !PARTICULAS.has(p.toLowerCase()));
	return (nomes.length ? nomes : palavras)
		.slice(0, 2)
		.map((p) => [...p][0]!.toLocaleUpperCase('pt-BR'))
		.join('');
}
