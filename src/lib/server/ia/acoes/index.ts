/**
 * O Asa age no app: do que a pessoa escreveu ao cartão preenchido.
 *
 * `leitura.ts` entende a frase, sem modelo. Aqui, cada leitura vira uma proposta com o que o banco
 * sabe, dentro do que a pessoa pode fazer nas telas. Nada é gravado: quem grava é ela, no cartão,
 * pelas rotas das telas, que conferem tudo de novo.
 */
import { and, eq, isNull } from 'drizzle-orm';
import type { Database } from '$server/db';
import { groupMember, person } from '$server/db/schema';
import { naoEhMaster } from '$server/lideranca/regras';
import { can, type Actor } from '$server/policy/policy';
import { MAIORIDADE, idadeEm } from '$shared/idade';
import { Pedido, type Opcoes } from '../direto/comum';
import { palavrasDe } from '../frase';
import { contextoDaUltima } from '../leitura';
import { lerAcao, type PedidoDeAcao } from './leitura';
import { naoFaz } from './nao-faz';
import type { PessoaCitavel } from './pedido';
import { proporEncontro, proporEscala } from './propor-encontro';
import { proporPresenca, proporServir } from './propor-resposta';
import { proporConclusao, proporTarefa } from './propor-tarefa';
import { SO_UMA, frases, pode, type Proposta } from './proposta';

export type PropostaLida = Omit<Proposta, 'incerta'> & { pedido: PedidoDeAcao['acao'] };

/**
 * `textos`: as mensagens da pessoa nesta conversa, a nova por último. `null` quando ela não pede
 * nada que o app faça, e a mensagem segue para a conversa.
 */
export async function proporAcao(
	banco: Database,
	actor: Actor,
	textos: readonly string[],
	opcoes: Opcoes
): Promise<PropostaLida | null> {
	const { agora, pagina } = opcoes;
	const lidas = lerAcao(textos.at(-1)!, {
		...contextoDaUltima(textos, agora, pagina?.perguntas),
		agora,
		pessoas: await pessoasCitaveis(banco, actor, agora)
	});
	let duvida: PropostaLida | null = null;
	for (const lida of lidas) {
		const achada = await propor(new Pedido(banco, actor, lida.l, opcoes), lida);
		if (!achada) continue;
		const { incerta, ...proposta } = achada;
		const aviso = frases(proposta.aviso, lida.mais && proposta.acao && SO_UMA);
		const pronta = { ...proposta, ...(aviso && { aviso }), pedido: lida.acao };
		if (!incerta) return pronta;
		duvida ??= pronta;
	}
	return duvida;
}

/** O que a pessoa pode pedir, para ele dizer quando perguntam o que ele faz. */
export function oQueFaz(actor: Actor): string[] {
	const dela = { personId: actor.personId };
	return [
		can(actor, 'event.view', dela) && 'a sua resposta a um encontro ou à escala',
		can(actor, 'responsibility.view', dela) && 'a tarefa que você terminou',
		pode(actor, 'responsibility.manage') && 'tarefa nova e nome na escala',
		pode(actor, 'event.manage') && 'encontro novo'
	].filter((x): x is string => x !== false);
}

function propor(p: Pedido, lida: PedidoDeAcao): Promise<Proposta | null> {
	switch (lida.acao) {
		case 'presenca':
			return proporPresenca(p, lida);
		case 'servir':
			return proporServir(p, lida);
		case 'concluir':
			return proporConclusao(p, lida);
		case 'tarefa':
			return proporTarefa(p, lida);
		case 'escalar':
			return proporEscala(p, lida);
		case 'encontro':
			return proporEncontro(p, lida);
		case 'nao_faz':
			return naoFaz(p, lida.oque);
	}
}

/** Quem um pedido pode citar pelo nome: os adultos, e os menores que a pessoa vê nas telas. */
async function pessoasCitaveis(
	banco: Database,
	actor: Actor,
	agora: Date
): Promise<PessoaCitavel[]> {
	const equipe = await banco
		.select({
			id: person.id,
			nome: person.fullName,
			nascimento: person.birthDate,
			groupId: groupMember.groupId
		})
		.from(person)
		.leftJoin(groupMember, eq(groupMember.personId, person.id))
		.where(and(eq(person.teamId, actor.teamId), isNull(person.deletedAt), naoEhMaster(person.id)));
	return equipe
		.filter(
			({ nascimento, groupId }) =>
				nascimento === null ||
				idadeEm(nascimento, agora) >= MAIORIDADE ||
				can(actor, 'person.view', { groupId })
		)
		.map(({ id, nome }) => ({ id, palavras: new Set(palavrasDe(nome)) }));
}
