import type { PolicyContext } from '../policy/permissions';
import { groupsWhere, type Actor } from '../policy/policy';

/**
 * Contexto de permissão do Hall da Fama.
 *
 * O Hall é da equipe inteira, então a permissão vale em qualquer escopo do papel: global,
 * de um PG (conselheiro de grupo) ou `self` (membro). Com este contexto,
 * `can(actor, permissao, escopoDoHall(actor, permissao))` é verdadeiro quando algum papel da
 * pessoa tem a permissão, e falso quando nenhum tem.
 */
export function escopoDoHall(actor: Actor, permissao: 'hall.view' | 'hall.manage'): PolicyContext {
	return { personId: actor.personId, groupId: groupsWhere(actor, permissao)[0] ?? null };
}
