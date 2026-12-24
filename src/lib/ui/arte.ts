/**
 * Águias das telas internas, em versões leves geradas por
 * `node deploy/arte-pequena.mjs` a partir da arte do cadastro.
 *
 * `largura` e `altura` são o tamanho exibido, em px; o arquivo tem o dobro,
 * para telas de alta densidade. Vão sempre no `<img>`, para não pular layout.
 */
export const ARTE = {
	asas: { src: '/arte/p/aguia-asas-abertas-240.webp', largura: 120, altura: 75 },
	mergulho: { src: '/arte/p/aguia-mergulho-160.webp', largura: 80, altura: 84 },
	estrela: { src: '/arte/p/aguia-com-estrela-176.webp', largura: 88, altura: 83 },
	// O emblema da faixa da carta de jogador (cadastro e Perfil).
	emblema: { src: '/arte/p/aguia-logo-56.webp', largura: 28, altura: 29 },
	// O Asa, o assistente, quando a conversa está vazia.
	asa: { src: '/arte/p/asa-320.webp', largura: 160, altura: 159 }
} as const;

/**
 * O rosto do Asa, no botão, no menu e na conversa. Tem o triplo do tamanho exibido e vai na
 * instalação do app: aparece em toda tela.
 */
export const ROSTO_DO_ASA = '/arte/p/asa-rosto-162.webp';

export type NomeArte = keyof typeof ARTE;
