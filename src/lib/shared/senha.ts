/**
 * Constantes de senha compartilhadas entre servidor e navegador.
 *
 * Ficam aqui, e não em `$server/auth/password`, porque a tela precisa delas
 * para montar o guia embaixo do campo — e importar `$server` no cliente
 * arrastaria o Argon2id e a conexão de banco para o bundle do navegador.
 * O SvelteKit bloqueia esse import, e com razão.
 */

export const MIN_PASSWORD_LENGTH = 6;

export type PasswordProblem = 'curta' | 'sem_maiuscula' | 'sem_minuscula' | 'comum' | 'contem_nome';

export const PASSWORD_PROBLEM_MESSAGE: Record<PasswordProblem, string> = {
	curta: `A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`,
	sem_maiuscula: 'A senha precisa ter pelo menos uma letra maiúscula.',
	sem_minuscula: 'A senha precisa ter pelo menos uma letra minúscula.',
	comum: 'Essa senha é muito comum. Escolha outra que só você saiba.',
	contem_nome: 'A senha não pode conter o seu nome.'
};

/** Um item do guia embaixo do campo de senha. */
export type RequisitoSenha = {
	chave: 'tamanho' | 'maiuscula' | 'minuscula';
	texto: string;
	ok: boolean;
};

/**
 * O que a senha já cumpre, na ordem do guia. É a mesma conta do servidor
 * (`validatePassword`): espaços nas pontas não contam, e letras com acento
 * valem como maiúscula ou minúscula.
 */
export function requisitosDaSenha(senha: string): RequisitoSenha[] {
	const limpa = senha.trim();
	return [
		{
			chave: 'tamanho',
			texto: `Pelo menos ${MIN_PASSWORD_LENGTH} caracteres`,
			ok: limpa.length >= MIN_PASSWORD_LENGTH
		},
		{ chave: 'maiuscula', texto: 'Uma letra maiúscula', ok: /\p{Lu}/u.test(limpa) },
		{ chave: 'minuscula', texto: 'Uma letra minúscula', ok: /\p{Ll}/u.test(limpa) }
	];
}

/** O primeiro requisito do guia que falta, como problema de senha; null se cumpre os três. */
export function faltaNaSenha(senha: string): 'curta' | 'sem_maiuscula' | 'sem_minuscula' | null {
	const PROBLEMA = {
		tamanho: 'curta',
		maiuscula: 'sem_maiuscula',
		minuscula: 'sem_minuscula'
	} as const;
	const falta = requisitosDaSenha(senha).find((r) => !r.ok);
	return falta ? PROBLEMA[falta.chave] : null;
}
