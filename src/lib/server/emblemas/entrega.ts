import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { Database } from '$server/db';
import { emblema, emblemaPessoa, groupMember, notification, person } from '$server/db/schema';
import { falha, type Resultado } from '$server/hall/respostas';
import { naoEhMaster } from '$server/lideranca/regras';
import { cancelarEnvios } from '$server/notificacoes/fila';
import { notificarPessoa } from '$server/notificacoes/motor';
import type { Actor } from '$server/policy/policy';
import { NAO_ENCONTRADO } from './catalogo';

/** A liderança entrega à mão: o que a pessoa fez fora do app, ou antes dele. */

const chaveDoAviso = (emblemaId: string, personId: string) => `emblema:${emblemaId}:${personId}`;

/** As pessoas pedidas que estão na equipe, com o subgrupo, que decide quem pode entregar a elas. */
export function pessoasDaEntrega(
	banco: Database,
	teamId: string,
	ids: string[]
): Promise<Array<{ personId: string; groupId: string | null }>> {
	return banco
		.select({ personId: person.id, groupId: groupMember.groupId })
		.from(person)
		.leftJoin(groupMember, eq(groupMember.personId, person.id))
		.where(
			and(
				inArray(person.id, ids),
				eq(person.teamId, teamId),
				isNull(person.deletedAt),
				naoEhMaster(person.id)
			)
		);
}

/** Quem já tem fica como está. `novas` são as que ganharam agora. */
export async function entregarEmblema(
	banco: Database,
	actor: Actor,
	id: string,
	{ pessoas, motivo }: { pessoas: string[]; motivo: string | null }
): Promise<Resultado<{ nome: string; novas: string[] }>> {
	const [encontrado] = await banco
		.select({ nome: emblema.nome, ativo: emblema.ativo })
		.from(emblema)
		.where(and(eq(emblema.id, id), eq(emblema.teamId, actor.teamId)));
	if (!encontrado) return falha(404, NAO_ENCONTRADO);
	const { nome, ativo } = encontrado;
	if (!ativo) return falha(409, 'Este emblema não está mais sendo entregue.');

	const entregues = await banco
		.insert(emblemaPessoa)
		.values(
			pessoas.map((personId) => ({
				emblemaId: id,
				personId,
				em: new Date(),
				daLideranca: true,
				motivo,
				entreguePorPersonId: actor.personId
			}))
		)
		.onConflictDoNothing()
		.returning({ personId: emblemaPessoa.personId });
	const novas = entregues.map((e) => e.personId);
	for (const personId of novas) {
		// Só o nome do emblema: o motivo não aparece na tela bloqueada.
		await notificarPessoa(banco, {
			teamId: actor.teamId,
			personId,
			kind: 'sistema',
			title: 'Você ganhou um emblema',
			body: nome,
			href: '/perfil#emblemas',
			dedupeKey: chaveDoAviso(id, personId),
			skipWhatsapp: true
		});
	}
	return { ok: true, valor: { nome, novas } };
}

/** Desfaz uma entrega, com o aviso dela. O que o app deu não sai: a pessoa fez o que ele pede. */
export async function retirarEmblema(
	banco: Database,
	actor: Actor,
	id: string,
	personId: string
): Promise<Resultado<{ nome: string }>> {
	const [entrega] = await banco
		.select({
			id: emblemaPessoa.id,
			nome: emblema.nome,
			daLideranca: emblemaPessoa.daLideranca
		})
		.from(emblemaPessoa)
		.innerJoin(emblema, eq(emblema.id, emblemaPessoa.emblemaId))
		.where(
			and(
				eq(emblema.id, id),
				eq(emblema.teamId, actor.teamId),
				eq(emblemaPessoa.personId, personId)
			)
		);
	if (!entrega) return falha(404, 'Esta pessoa não tem este emblema.');
	if (!entrega.daLideranca)
		return falha(409, 'Este quem deu foi o app: a pessoa fez o que ele pede.');

	await banco.delete(emblemaPessoa).where(eq(emblemaPessoa.id, entrega.id));
	const chave = chaveDoAviso(id, personId);
	await banco
		.delete(notification)
		.where(and(eq(notification.personId, personId), eq(notification.dedupeKey, chave)));
	await cancelarEnvios(banco, actor.teamId, chave);
	return { ok: true, valor: { nome: entrega.nome } };
}
