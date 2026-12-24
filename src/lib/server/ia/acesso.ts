/** Quem pode conversar com o assistente (RN-26). A flag da equipe é outra pergunta (RN-29). */
import { can, groupsWhere, type Actor } from '$server/policy/policy';

export const podeConversar = (actor: Actor): boolean =>
	can(actor, 'ai.use_basic', { personId: actor.personId }) ||
	groupsWhere(actor, 'ai.use_basic').length > 0;
