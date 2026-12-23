import type { Servico } from '$shared/escala';

/** Para quem abre o app de novo à noite ainda encontrar, sem o cartão virar enfeite da semana. */
const NA_TELA_MS = 24 * 3_600_000;

/**
 * O obrigado que ainda vale no Início: um dia, contado da primeira vez que apareceu neste aparelho.
 * Sem ter onde guardar, aparece enquanto o servidor mandar.
 */
export function porAgradecer(
	armazenamento: Pick<Storage, 'getItem' | 'setItem'>,
	pessoaId: string,
	servico: Servico | null | undefined,
	agora = Date.now()
): Servico | undefined {
	if (!servico) return;
	const item = `eagles:obrigado:${pessoaId}`;
	try {
		const [eventoId, desde] = (armazenamento.getItem(item) ?? '').split('|');
		if (eventoId !== servico.eventoId) {
			armazenamento.setItem(item, `${servico.eventoId}|${agora}`);
		} else if (agora - Number(desde) >= NA_TELA_MS) {
			return;
		}
	} catch {
		// Bloqueado ou cheio.
	}
	return servico;
}
