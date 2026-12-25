/**
 * O que um pedido cita e só a equipe explica: as pessoas e as funções. Serve ao pedido de agora e à
 * mensagem seguinte: depois de "coloca o Fulano na recepção do PG", "quem vai?" é do PG.
 */
import { and, eq, isNull } from 'drizzle-orm';
import type { Database } from '$server/db';
import { groupMember, person, personProfile } from '$server/db/schema';
import { naoEhMaster } from '$server/lideranca/regras';
import { nascimentoQueVale } from '$server/pessoas/nascimento';
import { can, type Actor } from '$server/policy/policy';
import { MAIORIDADE, idadeEm } from '$shared/idade';
import { citadasEm, funcoesDaEquipe } from '../direto/servico';
import { palavrasDosNomes } from '../grafia';
import type { Conhecidos } from '../leitura';
import { encontroDoPedido } from './leitura';
import type { PessoaCitavel } from './pedido';

/** Quem um pedido pode citar pelo nome: os adultos, e os menores que a pessoa vê nas telas. */
export async function pessoasCitaveis(
	banco: Database,
	actor: Actor,
	agora: Date,
	textos: readonly string[]
): Promise<PessoaCitavel[]> {
	const equipe = await banco
		.select({
			id: person.id,
			nome: person.fullName,
			nascimento: nascimentoQueVale,
			groupId: groupMember.groupId
		})
		.from(person)
		.leftJoin(personProfile, eq(personProfile.personId, person.id))
		.leftJoin(groupMember, eq(groupMember.personId, person.id))
		.where(and(eq(person.teamId, actor.teamId), isNull(person.deletedAt), naoEhMaster(person.id)));
	const citaveis = equipe.filter(
		({ nascimento, groupId }) =>
			nascimento === null ||
			idadeEm(nascimento, agora) >= MAIORIDADE ||
			can(actor, 'person.view', { groupId })
	);
	const nomes = palavrasDosNomes(
		citaveis.map((x) => x.nome),
		textos
	);
	return citaveis.map(({ id }, i) => ({ id, palavras: nomes[i]! }));
}

/** Para ler as mensagens de antes de `textos`; sem nenhuma, não há o que buscar. */
export async function conhecidosDe(
	banco: Database,
	actor: Actor,
	textos: readonly string[],
	agora: Date,
	citaveis?: readonly PessoaCitavel[]
): Promise<Conhecidos | undefined> {
	if (textos.length < 2) return undefined;
	const pessoas = citaveis ?? (await pessoasCitaveis(banco, actor, agora, textos));
	const funcoes = await funcoesDaEquipe(banco, actor.teamId);
	return {
		doPedido: (texto, contexto) => encontroDoPedido(texto, { ...contexto, agora, pessoas }),
		semFuncoes: (l) => {
			const { usou } = citadasEm(funcoes, l.sobra);
			return { ...l, sobra: l.sobra.filter((w) => !usou.has(w)) };
		}
	};
}
