/**
 * O que uma parte do app guarda na memória e não pode ficar para a próxima pessoa que entrar neste
 * aparelho. Quem guarda avisa aqui: assim a sessão limpa tudo sem carregar o código de cada uma
 * no JS inicial.
 */
const limpezas = new Set<() => void>();

export const aoSair = (limpar: () => void): void => void limpezas.add(limpar);

export const limparAoSair = (): void => limpezas.forEach((limpar) => limpar());
