import { and, eq } from 'drizzle-orm';
import type { Database } from '$server/db';
import { eventRegistration } from '$server/db/schema';
import type { Actor } from '$server/policy/policy';
import type { MinhaResposta, OpcaoRsvp } from '$shared/rsvp';
import { carregarPublico, grupoAtualDaPessoa, podeResponderPresenca } from './publico';
import { lerOpcoes } from './regras';

/** As opções e a resposta da própria pessoa a um encontro; `null` para quem só o vê. */
export async function respostaAoEncontro(
	banco: Database,
	actor: Actor,
	evento: {
		id: string;
		groupId: string | null;
		audienceScope: string;
		rsvpEnabled: boolean;
		rsvpOptions: unknown;
	}
): Promise<{ opcoes: OpcaoRsvp[]; minha: MinhaResposta | null } | null> {
	if (!evento.rsvpEnabled) return null;
	const [publico, meuGrupoId, [minha]] = await Promise.all([
		carregarPublico(banco, evento),
		grupoAtualDaPessoa(banco, actor.personId),
		banco
			.select({ option: eventRegistration.option, guests: eventRegistration.guests })
			.from(eventRegistration)
			.where(
				and(
					eq(eventRegistration.eventId, evento.id),
					eq(eventRegistration.personId, actor.personId)
				)
			)
			.limit(1)
	]);
	if (!podeResponderPresenca(actor, evento, publico, meuGrupoId)) return null;
	return { opcoes: lerOpcoes(evento.rsvpOptions), minha: minha ?? null };
}
