import { and, eq, inArray } from 'drizzle-orm';
import type { Database } from '$server/db';
import { eventRegistration, presence } from '$server/db/schema';
import { lerOpcoes } from '$server/eventos/regras';
import { chavesQueConfirmam } from '$shared/rsvp';

/**
 * Quem adiciona foto ou vídeo aos momentos: quem gerencia o evento ou quem
 * participou dele. Evento cancelado não recebe mídia nova, nem de quem gerencia.
 */
export function podeAdicionarMidia(c: {
	gerencia: boolean;
	participou: boolean;
	cancelado: boolean;
}): boolean {
	if (c.cancelado) return false;
	return c.gerencia || c.participou;
}

/** Quem enviou remove a sua; quem gerencia o evento remove qualquer uma. */
export function podeRemoverMidia(c: {
	gerencia: boolean;
	enviadoPor: string | null;
	personId: string;
}): boolean {
	if (c.gerencia) return true;
	return c.enviadoPor !== null && c.enviadoPor === c.personId;
}

/**
 * Participou do evento: presença registrada como presente ou atrasado, ou
 * resposta ao RSVP com uma opção que conta como "vou" (a regra do app).
 */
export async function participouDoEvento(
	banco: Database,
	evento: { id: string; rsvpOptions: unknown },
	personId: string
): Promise<boolean> {
	const [presente] = await banco
		.select({ id: presence.id })
		.from(presence)
		.where(
			and(
				eq(presence.eventId, evento.id),
				eq(presence.personId, personId),
				inArray(presence.status, ['present', 'late'])
			)
		)
		.limit(1);
	if (presente) return true;

	const [inscricao] = await banco
		.select({ option: eventRegistration.option })
		.from(eventRegistration)
		.where(and(eq(eventRegistration.eventId, evento.id), eq(eventRegistration.personId, personId)))
		.limit(1);
	if (!inscricao) return false;
	return chavesQueConfirmam(lerOpcoes(evento.rsvpOptions)).has(inscricao.option);
}
