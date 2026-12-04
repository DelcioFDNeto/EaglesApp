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

import { IDADE_MINIMA, MAIORIDADE, idadeEm, dataDeNascimentoValida } from '$shared/idade';

// Reexportados: o resto do servidor continua importando daqui.
export { IDADE_MINIMA, MAIORIDADE, idadeEm, dataDeNascimentoValida };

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

/** A data decide se o consentimento do responsável é exigido: o menor não muda a própria. */
export const MENSAGEM_DATA_MENOR =
	'Quem tem menos de 18 anos não muda a própria data de nascimento. Peça a correção à liderança.';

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
