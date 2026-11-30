import { randomBytes } from 'node:crypto';
import { and, eq, gt, isNull, or } from 'drizzle-orm';
import type { Database } from '../db';
import { linkCadastro } from '../db/schema';

/**
 * Link de cadastro da equipe: um ativo por vez. Trocar o link desativa o
 * anterior; desativar fecha o cadastro até alguém criar outro.
 */

/** 16 bytes: curto o bastante para o WhatsApp, longo o bastante para não ser adivinhado. */
export function gerarTokenDeLink(): string {
	return randomBytes(16).toString('base64url');
}

export async function linkAtivo(banco: Database, teamId: string, agora: Date = new Date()) {
	const [link] = await banco
		.select()
		.from(linkCadastro)
		.where(
			and(
				eq(linkCadastro.teamId, teamId),
				isNull(linkCadastro.desativadoEm),
				or(isNull(linkCadastro.expiraEm), gt(linkCadastro.expiraEm, agora))
			)
		)
		.limit(1);
	return link ?? null;
}

/** O link do token, se estiver valendo (ativo e não vencido). */
export async function linkPorToken(banco: Database, token: string, agora: Date = new Date()) {
	if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
	const [link] = await banco
		.select()
		.from(linkCadastro)
		.where(
			and(
				eq(linkCadastro.token, token),
				isNull(linkCadastro.desativadoEm),
				or(isNull(linkCadastro.expiraEm), gt(linkCadastro.expiraEm, agora))
			)
		)
		.limit(1);
	return link ?? null;
}

/** Desativa o link vigente (se houver) e cria outro. Numa transação aberta por quem chama. */
export async function trocarLink(
	tx: Database,
	args: { teamId: string; porPersonId: string; expiraEm: Date | null }
) {
	const agora = new Date();
	await tx
		.update(linkCadastro)
		.set({ desativadoEm: agora, desativadoPorPersonId: args.porPersonId })
		.where(and(eq(linkCadastro.teamId, args.teamId), isNull(linkCadastro.desativadoEm)));

	const [novo] = await tx
		.insert(linkCadastro)
		.values({
			teamId: args.teamId,
			token: gerarTokenDeLink(),
			criadoPorPersonId: args.porPersonId,
			expiraEm: args.expiraEm
		})
		.returning();
	return novo!;
}

export async function desativarLink(banco: Database, teamId: string, porPersonId: string) {
	const desativados = await banco
		.update(linkCadastro)
		.set({ desativadoEm: new Date(), desativadoPorPersonId: porPersonId })
		.where(and(eq(linkCadastro.teamId, teamId), isNull(linkCadastro.desativadoEm)))
		.returning({ id: linkCadastro.id });
	return desativados.length > 0;
}
