import { ehDaApple, lembretesChegam } from '$lib/alertas/oferta';
import { situacaoDosAlertas, type AlertasDaPessoa, type Aparelho } from '$lib/alertas/regras';

/**
 * Primeiros passos de quem acabou de criar o acesso: só o que dá para fazer neste aparelho, na ordem
 * em que ajuda. Peças puras.
 */

export type ChavePasso = 'resposta' | 'foto' | 'instalar' | 'alertas';
export type Passo = { chave: ChavePasso; feito: boolean };

/** O que a API sabe da pessoa. `null`: o passo não se aplica a ela. */
export type Chegada = { resposta: boolean | null; foto: boolean | null };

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
