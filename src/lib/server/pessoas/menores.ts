/**
 * Regras de idade (ADR 0003, revisão de 18/08/2026).
 *
 *   - Piso de 16 anos: ninguém mais novo entra no cadastro.
 *   - 16 e 17 anos ainda são menores perante a LGPD. Sem o consentimento do
 *     responsável (RN-30), o cadastro fica mínimo: nome e presença. Contato,
 *     observações, família, atributos e conta de acesso são recusados —
 *     ausência do dado, não aviso.
 *   - Onda 3: com consentimento `dados_cadastrais` vigente (registrado em
 *     `/pessoas/[id]`, ver `consentimento.ts`), o cadastro completo libera.
 *     Foto exige, além dele, o consentimento `foto` (RN-31).
 *
 * A data que vale é `person.birth_date`. Idade é sempre calculada na hora,
 * nunca armazenada.
 */

export const IDADE_MINIMA = 16;
export const MAIORIDADE = 18;

/** Idade completa em anos na data `hoje`. */
export function idadeEm(nascimento: string, hoje: Date = new Date()): number {
	const [a, m, d] = nascimento.split('-').map(Number) as [number, number, number];
	let idade = hoje.getFullYear() - a;
	const mes = hoje.getMonth() + 1;
	if (mes < m || (mes === m && hoje.getDate() < d)) idade--;
	return idade;
}

/** `YYYY-MM-DD` válido e não futuro? */
export function dataDeNascimentoValida(valor: string, hoje: Date = new Date()): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
	const [a, m, d] = valor.split('-').map(Number) as [number, number, number];
	const data = new Date(a, m - 1, d);
	if (data.getFullYear() !== a || data.getMonth() !== m - 1 || data.getDate() !== d) return false;
	return a >= 1900 && idadeEm(valor, hoje) >= 0;
}

/** Campos que um menor sem consentimento do responsável não pode ter (RN-30). */
export const CAMPOS_RESTRITOS_MENOR = [
	'telefone',
	'whatsapp',
	'email',
	'observacoes',
	'relacionamento',
	'irmaos',
	'vinculosFamiliares'
] as const;

export const MENSAGEM_MENOR =
	'Pessoas de 16 e 17 anos ficam só com nome e presença até o responsável dar consentimento ' +
	'(LGPD). Registre o consentimento de dados cadastrais na ficha da pessoa para liberar ' +
	'contato, observações e dados de família.';

export const MENSAGEM_FOTO_MENOR =
	'A foto de uma pessoa de 16 ou 17 anos exige o consentimento de foto dado pelo responsável ' +
	'(LGPD), registrado na ficha da pessoa.';

/**
 * Confere a data de nascimento e, para menor, que nenhum campo restrito
 * ficaria preenchido sem o consentimento que o cobre. `restritosPreenchidos`
 * são os nomes dos campos restritos que terão valor depois da gravação
 * (`foto` é tratada à parte: exige `dados_cadastrais` e `foto`).
 * `consentimentos` são os tipos vigentes da pessoa. Devolve o erro, ou null.
 */
export function validarIdade(
	nascimento: string | null,
	restritosPreenchidos: string[],
	temAcessoComContato: boolean,
	hoje: Date = new Date(),
	consentimentos: ReadonlySet<string> = new Set()
): string | null {
	if (!nascimento) return null;
	if (!dataDeNascimentoValida(nascimento, hoje)) return 'Data de nascimento inválida.';

	const idade = idadeEm(nascimento, hoje);
	if (idade < IDADE_MINIMA) {
		return `A idade mínima para participar é de ${IDADE_MINIMA} anos.`;
	}
	if (idade >= MAIORIDADE) return null;

	const temCadastro = consentimentos.has('dados_cadastrais');
	if (!temCadastro && (restritosPreenchidos.length > 0 || temAcessoComContato)) {
		return MENSAGEM_MENOR;
	}
	if (restritosPreenchidos.includes('foto') && !consentimentos.has('foto')) {
		return MENSAGEM_FOTO_MENOR;
	}
	return null;
}
