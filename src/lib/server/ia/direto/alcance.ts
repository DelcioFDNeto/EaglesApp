/** Quem a pessoa que pergunta pode ver, e quem vale a pena procurar. */
import { and, eq, gte, inArray, isNull } from 'drizzle-orm';
import type { Database } from '$server/db';
import { groupMember, person, personProfile, presence } from '$server/db/schema';
import { naoEhMaster } from '$server/lideranca/regras';
import { can, groupsWhere, type Actor } from '$server/policy/policy';
import { detectarSinaisDeAtencao } from '../motor';
import type { PessoaConhecida } from '../pseudonimos';

/** As pessoas que o ator vê na tela Pessoas, ou de quem ele acompanha a frequência. */
export async function pessoasNoAlcance(
	banco: Database,
	actor: Actor,
	permissao: 'ai.use_analytics' | 'person.view'
) {
	const global = can(actor, permissao);
	const grupos = groupsWhere(actor, permissao);
	if (!global && grupos.length === 0) return null;

	const linhas = await banco
		.select({
			id: person.id,
			nome: person.fullName,
			nascimento: person.birthDate,
			status: personProfile.status,
			groupId: groupMember.groupId
		})
		.from(person)
		.leftJoin(personProfile, eq(personProfile.personId, person.id))
		.leftJoin(groupMember, eq(groupMember.personId, person.id))
		.where(and(eq(person.teamId, actor.teamId), isNull(person.deletedAt), naoEhMaster(person.id)));

	return global ? linhas : linhas.filter((l) => l.groupId !== null && grupos.includes(l.groupId));
}

/** Quem vale a pena procurar; `null` sem permissão. */
export async function sinaisDaEquipe(
	banco: Database,
	actor: Actor
): Promise<{
	/** Sem nenhuma chamada em 60 dias, a falta de presença não diz nada. */
	houveChamada: boolean;
	pessoas: Array<PessoaConhecida & { sinal: string; presencas60dias: number }>;
} | null> {
	const pessoas = await pessoasNoAlcance(banco, actor, 'ai.use_analytics');
	if (!pessoas) return null;
	const desde = new Date(Date.now() - 60 * 86_400_000);
	const ids = pessoas.map((x) => x.id);
	const presencas =
		ids.length === 0
			? []
			: await banco
					.select({ personId: presence.personId, status: presence.status })
					.from(presence)
					.where(and(inArray(presence.personId, ids), gte(presence.registeredAt, desde)));
	const conta = new Map<string, number>();
	for (const pr of presencas) {
		if (pr.status === 'present' || pr.status === 'late') {
			conta.set(pr.personId, (conta.get(pr.personId) ?? 0) + 1);
		}
	}
	const { sinais } = detectarSinaisDeAtencao({
		pessoas: pessoas.map((x) => ({
			id: x.id,
			nome: x.nome,
			birthDate: x.nascimento,
			status: x.status ?? 'visitante',
			presencasUltimos60Dias: conta.get(x.id) ?? 0
		}))
	});
	const porId = new Map(pessoas.map((x) => [x.id, x]));
	return {
		houveChamada: presencas.length > 0,
		pessoas: sinais.map((s) => {
			const { id, nome, nascimento } = porId.get(s.personId)!;
			return {
				id,
				nome,
				nascimento,
				sinal:
					s.tipo === 'afastamento' ? 'sem presença em 60 dias' : 'visitante frequente (3+ vezes)',
				presencas60dias: conta.get(id) ?? 0
			};
		})
	};
}
