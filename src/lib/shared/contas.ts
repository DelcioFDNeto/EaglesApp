/**
 * Estado da conta de acesso de uma pessoa, do jeito que a liderança precisa
 * enxergar para dar suporte. Compartilhado entre a API e a tela.
 *
 * A ordem de precedência importa: uma conta desativada continua desativada
 * mesmo que também esteja bloqueada por senha errada — reativar é o primeiro
 * passo, e a tela deve dizer isso.
 */

export type EstadoConta = 'ativo' | 'convidado' | 'sem_acesso' | 'bloqueado' | 'desativado';

export type DadosEstadoConta = {
	/** A pessoa tem linha em `user_account`? */
	temConta: boolean;
	/** Já definiu senha (aceitou o convite ou recebeu uma provisória)? */
	temSenha: boolean;
	desativadaEm: Date | string | null;
	bloqueadaAte: Date | string | null;
	/** Há convite aberto (não usado, não revogado, não expirado)? */
	conviteAberto: boolean;
};

export function estadoDaConta(d: DadosEstadoConta, agora: Date = new Date()): EstadoConta {
	if (!d.temConta) return d.conviteAberto ? 'convidado' : 'sem_acesso';
	if (d.desativadaEm) return 'desativado';
	if (d.bloqueadaAte && new Date(d.bloqueadaAte) > agora) return 'bloqueado';
	if (d.temSenha) return 'ativo';
	return d.conviteAberto ? 'convidado' : 'sem_acesso';
}

export const ROTULO_ESTADO_CONTA: Record<EstadoConta, string> = {
	ativo: 'Com acesso',
	convidado: 'Convite enviado',
	sem_acesso: 'Sem acesso',
	bloqueado: 'Bloqueada',
	desativado: 'Desativada'
};

/** Explica, em uma frase, o que o estado significa para quem dá suporte. */
export const AJUDA_ESTADO_CONTA: Record<EstadoConta, string> = {
	ativo: 'Entra normalmente com e-mail ou telefone e senha.',
	convidado: 'Recebeu o link, mas ainda não criou a senha.',
	sem_acesso: 'Está no cadastro, mas não tem como entrar no app.',
	bloqueado: 'Errou a senha várias vezes. Desbloqueie ou gere um link de nova senha.',
	desativado: 'O acesso foi desligado pela liderança. Os dados continuam no cadastro.'
};

/** Validade do link de nova senha gerado pelo suporte (enviado por WhatsApp). */
export const VALIDADE_LINK_SUPORTE_HORAS = 24;

/** Prazo máximo para a pessoa usar uma senha provisória antes de ela expirar. */
export const VALIDADE_SENHA_PROVISORIA_HORAS = 24;

/** Ações de suporte disponíveis numa conta. */
export type AcaoConta =
	| 'link_senha'
	| 'senha_provisoria'
	| 'desbloquear'
	| 'desconectar'
	| 'desativar'
	| 'reativar'
	| 'contato'
	| 'remover_acesso'
	| 'dispensar_pedido';

/**
 * O que um líder pode fazer pela conta de OUTRO líder: apenas desbloquear ou
 * desconectar aparelhos. Link de nova senha (entrega token cru), definir senha,
 * desligar ou trocar contato de login ficam só com o Master — senão um líder
 * conseguiria assumir a conta do outro.
 */
export const ACOES_PERMITIDAS_NO_TOPO: readonly AcaoConta[] = ['desbloquear', 'desconectar'];

/**
 * Sugestão de senha provisória fácil de ditar ou digitar: duas palavras e
 * quatro números (ex.: "Aguia-voo-4821"). Só uma sugestão: o servidor valida
 * como qualquer senha, e a pessoa troca por uma dela ao entrar.
 */
const PALAVRAS = [
	'aguia',
	'voo',
	'norte',
	'rocha',
	'brasa',
	'trilha',
	'monte',
	'vento',
	'farol',
	'ponte',
	'cedro',
	'onda',
	'lume',
	'pedra',
	'serra',
	'ninho',
	'campo',
	'nuvem',
	'chuva',
	'fonte',
	'lagoa',
	'vale',
	'porto',
	'barco',
	'vela',
	'cabo',
	'ilha',
	'costa',
	'praia',
	'duna',
	'mata',
	'pinho',
	'folha',
	'galho',
	'fruta',
	'semente',
	'flora',
	'trevo',
	'lago',
	'riacho',
	'fogo',
	'chama',
	'fagulha',
	'brilho',
	'astro',
	'luna',
	'solar',
	'aurora',
	'tarde',
	'noite',
	'pulso',
	'ritmo',
	'canto',
	'verso',
	'corda',
	'sino',
	'torre',
	'muro',
	'arco',
	'chave',
	'mapa',
	'rumo',
	'passo',
	'marco'
];

export function sugerirSenhaProvisoria(
	aleatorio: (max: number) => number = aleatorioSeguro
): string {
	const idxA = aleatorio(PALAVRAS.length);
	let idxB = aleatorio(PALAVRAS.length - 1);
	if (idxB >= idxA) idxB += 1;
	const a = PALAVRAS[idxA]!;
	const b = PALAVRAS[idxB]!;
	const numero = String(1000 + aleatorio(9000));
	// Primeira letra maiúscula: a regra da senha pede maiúscula e minúscula.
	return `${a[0]!.toUpperCase()}${a.slice(1)}-${b}-${numero}`;
}

/** Inteiro uniforme em [0, max) via rejection sampling (sem viés de módulo). */
function aleatorioSeguro(max: number): number {
	const limite = Math.floor(0x1_0000_0000 / max) * max;
	const buf = new Uint32Array(1);
	while (true) {
		globalThis.crypto.getRandomValues(buf);
		if (buf[0]! < limite) return buf[0]! % max;
	}
}
