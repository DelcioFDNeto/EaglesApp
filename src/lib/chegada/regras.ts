import { ehDaApple, lembretesChegam } from '$lib/alertas/oferta';
import { situacaoDosAlertas, type AlertasDaPessoa, type Aparelho } from '$lib/alertas/regras';
import type { EmblemasDaChegada } from '$shared/emblemas';

/**
 * Primeiros passos de quem acabou de criar o acesso: só o que dá para fazer neste aparelho, na ordem
 * em que ajuda. Peças puras.
 */

export type ChavePasso = 'resposta' | 'foto' | 'instalar' | 'alertas';
export type Passo = { chave: ChavePasso; feito: boolean };

/** O que a API sabe da pessoa. `null`: o passo não se aplica a ela. */
export type Chegada = {
	resposta: boolean | null;
	foto: boolean | null;
	/** O emblema que cada passo vale. A API anterior não manda. */
	emblemas?: EmblemasDaChegada;
};

export function passosDaChegada(
	chegada: Chegada,
	aparelho: Aparelho,
	/** `null` quando o servidor não respondeu. */
	pessoa: AlertasDaPessoa | null,
	/** O navegador instala com um toque. */
	podeInstalar: boolean
): Passo[] {
	const passos: [ChavePasso, boolean | null][] = [
		['resposta', chegada.resposta],
		['foto', chegada.foto],
		['instalar', instalado(aparelho, pessoa, podeInstalar)],
		['alertas', recebendo(aparelho, pessoa)]
	];
	return passos.flatMap(([chave, feito]) => (feito === null ? [] : { chave, feito }));
}

function instalado(
	aparelho: Aparelho,
	pessoa: AlertasDaPessoa | null,
	podeInstalar: boolean
): boolean | null {
	if (aparelho.instalado) return true;
	// O link do WhatsApp abre no Safari mesmo para quem já tem o app na tela de início.
	if (aparelho.iphone) return pessoa?.endpoints.some(ehDaApple) ?? false;
	return podeInstalar ? false : null;
}

/** Só vira passo quando ligar aqui faz os lembretes chegarem. */
function recebendo(aparelho: Aparelho, pessoa: AlertasDaPessoa | null): boolean | null {
	if (!pessoa || !lembretesChegam(pessoa)) return null;
	const situacao = situacaoDosAlertas(aparelho, pessoa);
	return situacao === 'ativo' ? true : situacao === 'inativo' ? false : null;
}

/** A frase sob o título, ou `null` quando os passos não valem emblema. */
export function valeEmblema(passos: Passo[], emblemas: EmblemasDaChegada = {}): string | null {
	const valem = passos.filter((p) => emblemas[p.chave]).length;
	if (valem === 0) return null;
	const quais = valem === passos.length ? 'Cada passo vale' : 'Alguns passos valem';
	return `${quais} um emblema no seu perfil.`;
}

/** Os emblemas que o cartão mostra ganhos. O de um passo por fazer pode chegar por outro caminho. */
export const emblemasGanhosAqui = (passos: Passo[], emblemas: EmblemasDaChegada = {}): string[] =>
	passos.flatMap((p) => (p.feito ? (emblemas[p.chave]?.id ?? []) : []));

const ONDE_FICA: Partial<Record<ChavePasso, string>> = {
	foto: 'coloque a foto no seu perfil',
	instalar: 'instale o app pelo Menu',
	alertas: 'ative os alertas em Notificações'
};

/** A frase que fica no lugar do cartão: onde achar depois o que faltou. */
export function depoisDaRecusa(faltam: ChavePasso[]): string {
	const onde = faltam.flatMap((chave) => ONDE_FICA[chave] ?? []);
	if (onde.length === 0) return 'Tudo bem.';
	return `Tudo bem. Quando quiser, ${new Intl.ListFormat('pt-BR').format(onde)}.`;
}
