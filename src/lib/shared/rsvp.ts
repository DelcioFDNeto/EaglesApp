/**
 * Opções de resposta de presença: o que cada uma significa.
 *
 * Servidor e tela compartilham isto. A pergunta é sempre a mesma: esta
 * resposta é um "vou"? É ela que alimenta "confirmou e veio" e a taxa de
 * confirmação.
 */

export type OpcaoRsvp = {
	key: string;
	label: string;
	/** Conta como "vou"? Sem valor, vale o padrão da chave (abaixo). */
	confirma?: boolean;
};

/** A resposta de quem está usando o app a um encontro. */
export type MinhaResposta = { option: string; guests: number };

/** Respostas que, sem marcação explícita, contam como "vou". */
const CHAVES_QUE_CONFIRMAM = new Set(['confirmado', 'atrasado', 'convidado']);

/** Chaves que nunca são um "vou" por padrão (negativas ou indecisas). */
const CHAVES_QUE_NAO_CONFIRMAM = /^(nao|talvez)/;

/**
 * A opção conta como confirmação de presença?
 *
 * Opções criadas antes desta marcação existir seguem a chave: as cinco
 * padrão são conhecidas; uma chave nova que comece com "nao" ou "talvez"
 * não confirma; as demais ("vou_de_carona") confirmam.
 */
export function opcaoConfirma(opcao: Pick<OpcaoRsvp, 'key' | 'confirma'>): boolean {
	if (typeof opcao.confirma === 'boolean') return opcao.confirma;
	if (CHAVES_QUE_CONFIRMAM.has(opcao.key)) return true;
	return !CHAVES_QUE_NAO_CONFIRMAM.test(opcao.key);
}

/** Conjunto das chaves que confirmam, a partir das opções do evento. */
export function chavesQueConfirmam(opcoes: readonly OpcaoRsvp[]): Set<string> {
	const chaves = new Set(opcoes.filter(opcaoConfirma).map((o) => o.key));
	// Resposta dada a uma opção padrão que o evento não tem mais segue valendo.
	for (const k of CHAVES_QUE_CONFIRMAM) {
		if (!opcoes.some((o) => o.key === k)) chaves.add(k);
	}
	return chaves;
}

/** Botão que responde num toque: a opção que ele grava e o texto que mostra. */
export type BotaoDeResposta = { key: string; texto: string };

/**
 * "Vou" e "Não vou" para responder num toque, quando a escolha é clara.
 *
 * Sem o Confirmado, "vou" é a única opção que conta como "vou". Se houver mais de uma, ou se ela
 * for levar convidado (falta dizer quantos), `null`: a pessoa escolhe na página do encontro. Texto
 * trocado pela liderança aparece como ela escreveu.
 */
export function respostaRapida(opcoes: readonly OpcaoRsvp[]): {
	vou: BotaoDeResposta | null;
	naoVou: BotaoDeResposta | null;
} {
	const queConfirmam = opcoes.filter(opcaoConfirma);
	const vou =
		queConfirmam.find((o) => o.key === 'confirmado') ??
		(queConfirmam.length === 1 ? queConfirmam.find((o) => o.key !== 'convidado') : undefined);
	const naoVou = opcoes.find((o) => o.key === 'nao_vou' && !opcaoConfirma(o));
	return {
		vou: vou ? { key: vou.key, texto: vou.label === 'Confirmado' ? 'Vou' : vou.label } : null,
		naoVou: naoVou ? { key: naoVou.key, texto: naoVou.label } : null
	};
}

/** A resposta dita à própria pessoa: "Você vai", "Você não vai" ou o texto da opção. */
export function textoDaResposta(opcoes: readonly OpcaoRsvp[], key: string): string {
	const texto = opcoes.find((o) => o.key === key)?.label ?? key;
	if (key === 'confirmado' && texto === 'Confirmado') return 'Você vai';
	if (key === 'nao_vou' && texto === 'Não vou') return 'Você não vai';
	return texto;
}
