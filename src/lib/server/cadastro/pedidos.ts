import { and, asc, count, eq, inArray, or, sql } from 'drizzle-orm';
import type { Database } from '../db';
import {
	cadastroPendente,
	cadastroRecebido,
	person,
	personProfile,
	userAccount
} from '../db/schema';
import { normalizarTelefone } from '../../shared/telefone';
import type { RespostasFicha } from './ficha';
import { pessoasDoCadastro, semelhantes, type PossivelDuplicado } from './fila';

/**
 * Pedidos de acesso: quem tocou em "Solicitar acesso" na tela de entrada e espera resposta.
 *
 * O pedido é da pessoa quando o e-mail ou o telefone é o dela. Ele sai da lista quando a ficha
 * dela chega, quando ela aceita o convite ou cria a senha pelo link, quando alguém da liderança o
 * tira, na exclusão definitiva ou 90 dias depois (`manutencao.ts`).
 */

type Contatos = {
	emails: Array<string | null | undefined>;
	telefones: Array<string | null | undefined>;
};

export type PedidoDeAcesso = {
	id: string;
	nome: string;
	email: string;
	telefone: string | null;
	criadoEm: Date;
	/** Quem já está no cadastro e pode ser a mesma pessoa. */
	cadastros: PossivelDuplicado[];
	/** Ficha que a pessoa já mandou pelo link e que espera revisão. */
	fichaId: string | null;
};

/** Os contatos de uma ficha. Na de 16 ou 17 anos, quem pede acesso é o responsável. */
export function contatosDaFicha(ficha: {
	email: string | null;
	telefone: string | null;
	respostas: unknown;
}): Contatos {
	const { responsavel } = (ficha.respostas ?? {}) as Pick<Partial<RespostasFicha>, 'responsavel'>;
	return { emails: [ficha.email], telefones: [ficha.telefone, responsavel?.telefone] };
}

/** Os pedidos, os mais antigos primeiro, para ninguém ficar esquecido. */
export async function listarPedidos(banco: Database, teamId: string): Promise<PedidoDeAcesso[]> {
	const pedidos = await banco
		.select()
		.from(cadastroPendente)
		.orderBy(asc(cadastroPendente.criadoEm));
	if (pedidos.length === 0) return [];

	const [pessoas, pendentes] = await Promise.all([
		pessoasDoCadastro(banco, teamId),
		banco
			.select({
				id: cadastroRecebido.id,
				email: cadastroRecebido.email,
				telefone: cadastroRecebido.telefone,
				respostas: cadastroRecebido.respostas
			})
			.from(cadastroRecebido)
			.where(and(eq(cadastroRecebido.teamId, teamId), eq(cadastroRecebido.status, 'pendente')))
	]);
	const fichas = pendentes.map((f) => ({ id: f.id, ...contatosDaFicha(f) }));

	return pedidos.map((p) => {
		// Pedidos de antes de 22/12/2026 guardam o telefone como a pessoa digitou.
		const telefone = p.telefone ? normalizarTelefone(p.telefone) : null;
		const ficha = fichas.find(
			(f) => f.emails.includes(p.email) || (telefone && f.telefones.includes(telefone))
		);
		return {
			id: p.id,
			nome: p.nome,
			email: p.email,
			telefone,
			criadoEm: p.criadoEm,
			cadastros: semelhantes(pessoas, { nome: p.nome, email: p.email, telefone }),
			fichaId: ficha?.id ?? null
		};
	});
}

export async function contarPedidos(banco: Database): Promise<number> {
	const [linha] = await banco.select({ total: count() }).from(cadastroPendente);
	return Number(linha?.total ?? 0);
}

/** Apaga os pedidos feitos com algum destes contatos. */
export async function tirarPedidosDe(tx: Database, contatos: Contatos): Promise<void> {
	const emails = contatos.emails.flatMap((e) => (e ? [e.toLowerCase()] : []));
	const telefones = contatos.telefones.flatMap((t) => (t ? [normalizarTelefone(t)] : []));
	const digitos = sql`regexp_replace(${cadastroPendente.telefone}, '[^0-9]', '', 'g')`;
	await tx.delete(cadastroPendente).where(
		or(
			inArray(cadastroPendente.email, emails),
			inArray(
				digitos,
				telefones.flatMap((t) => [t, `55${t}`])
			)
		)
	);
}

/** Apaga os pedidos de quem está no cadastro, pelos contatos do perfil e do login. */
export async function tirarPedidosDaPessoa(tx: Database, personId: string): Promise<void> {
	const [c] = await tx
		.select({
			email: personProfile.email,
			telefone: personProfile.phone,
			whatsapp: personProfile.whatsapp,
			loginEmail: userAccount.email,
			loginTelefone: userAccount.phone
		})
		.from(person)
		.leftJoin(personProfile, eq(personProfile.personId, person.id))
		.leftJoin(userAccount, eq(userAccount.personId, person.id))
		.where(eq(person.id, personId))
		.limit(1);
	if (!c) return;
	await tirarPedidosDe(tx, {
		emails: [c.email, c.loginEmail],
		telefones: [c.telefone, c.whatsapp, c.loginTelefone]
	});
}
