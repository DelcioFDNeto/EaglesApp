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
