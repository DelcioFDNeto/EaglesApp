/**
 * Até qual foto a pessoa já viu em cada encontro. Fica só neste aparelho: ninguém mais precisa
 * saber o que cada um viu.
 */
import { DIAS_DE_NOVIDADE, type MomentosNovos } from '$shared/midias';

type Armazenamento = Pick<Storage, 'getItem' | 'setItem'>;

const item = (pessoaId: string) => `eagles:momentos-vistos:${pessoaId}`;

function ler(armazenamento: Armazenamento, pessoaId: string): Record<string, string> {
	try {
		const lido: unknown = JSON.parse(armazenamento.getItem(item(pessoaId)) ?? '{}');
		return lido && typeof lido === 'object' ? (lido as Record<string, string>) : {};
	} catch {
		return {};
	}
}

/** O primeiro encontro com foto ou vídeo que a pessoa ainda não viu. */
export function porVer(
	armazenamento: Armazenamento,
	pessoaId: string,
	novos: MomentosNovos[]
): MomentosNovos | undefined {
	const vistos = ler(armazenamento, pessoaId);
	return novos.find(({ eventoId, ultimaEm }) => !((vistos[eventoId] ?? '') >= ultimaEm));
}

export function marcarVisto(
	armazenamento: Armazenamento,
	pessoaId: string,
	eventoId: string,
	ultimaEm: string,
	agora = Date.now()
): void {
	const corte = new Date(agora - DIAS_DE_NOVIDADE * 86_400_000).toISOString();
	const vistos = { ...ler(armazenamento, pessoaId), [eventoId]: ultimaEm };
	const valendo = Object.entries(vistos).filter(([, quando]) => quando >= corte);
	try {
		armazenamento.setItem(item(pessoaId), JSON.stringify(Object.fromEntries(valendo)));
	} catch {
		// Bloqueado ou cheio: o cartão fica no Início até as fotos deixarem de ser novidade.
	}
}
