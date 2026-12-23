/**
 * Alertas por aparelho: cada navegador em que a pessoa ativa os alertas ganha um endereço de envio,
 * e o servidor guarda todos. "Ativo" quer dizer que ESTE aparelho recebe. Peças puras.
 */

/** O que o servidor sabe dos alertas da pessoa. */
export type AlertasDaPessoa = {
	/** Chave pública de envio, ou `null` enquanto o Master não a configura. */
	chave: string | null;
	/** "Notificações e lembretes" ligado em Administração. */
	notificacoesLigadas: boolean;
	/** A pessoa desligou os alertas em Preferências, e isso vale para todos os aparelhos dela. */
	desligadosNasPreferencias: boolean;
	/** O endereço de envio de cada aparelho dela. */
	endpoints: string[];
};

/** O que o navegador conta deste aparelho. */
export type Aparelho = {
	suporta: boolean;
	iphone: boolean;
	/** Aberto pelo ícone da tela de início. */
	instalado: boolean;
	permissao: NotificationPermission;
	endpoint: string | null;
	/** Chave com que a assinatura daqui foi feita. Nem todo navegador diz. */
	chave: string | null;
};

export type SituacaoDosAlertas =
	| 'ativo'
	| 'inativo'
	| 'bloqueado'
	/** O sistema ainda não tem chave de envio: nada chega a aparelho nenhum. */
	| 'sem_chave'
	| 'desligado_nas_preferencias'
	/** iPhone: os alertas só existem no app instalado na tela de início. */
	| 'instalar_antes'
	| 'sem_suporte';

export function situacaoDosAlertas(
	aparelho: Aparelho,
	pessoa: AlertasDaPessoa
): SituacaoDosAlertas {
	if (!aparelho.suporta) {
		return aparelho.iphone && !aparelho.instalado ? 'instalar_antes' : 'sem_suporte';
	}
	if (!pessoa.chave) return 'sem_chave';
	if (pessoa.desligadosNasPreferencias) return 'desligado_nas_preferencias';
	if (aparelho.permissao === 'denied') return 'bloqueado';

	// A assinatura daqui pode ser de quem usou o aparelho antes, ou de uma chave que já foi trocada.
	const registrado = aparelho.endpoint !== null && pessoa.endpoints.includes(aparelho.endpoint);
	return registrado && mesmaChave(aparelho.chave, pessoa.chave) ? 'ativo' : 'inativo';
}

/** Quantos outros aparelhos da pessoa estão registrados. */
export function outrosAparelhos(aparelho: Aparelho, pessoa: AlertasDaPessoa): number {
	return pessoa.endpoints.filter((endpoint) => endpoint !== aparelho.endpoint).length;
}

/** Navegador que não diz a chave da assinatura fica com o benefício da dúvida. */
export function mesmaChave(daAssinatura: string | null, doSistema: string): boolean {
	return daAssinatura === null || daAssinatura === doSistema.replace(/=+$/, '');
}

export function base64UrlParaBytes(texto: string): Uint8Array<ArrayBuffer> {
	const binario = atob(texto.replace(/-/g, '+').replace(/_/g, '/'));
	return Uint8Array.from(binario, (letra) => letra.charCodeAt(0));
}

export function bytesParaBase64Url(bytes: Uint8Array): string {
	return btoa(String.fromCharCode(...bytes))
		.replace(/\+/g, '-')
		.replace(/\//g, '_')
		.replace(/=+$/, '');
}
