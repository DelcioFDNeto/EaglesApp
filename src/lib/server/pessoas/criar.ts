import { and, eq } from 'drizzle-orm';
import type { Database } from '../db';
import {
	groupMember,
	groupMemberHistory,
	person,
	personProfile,
	personRole,
	personStatusHistory,
	role,
	userAccount
} from '../db/schema';
import type { PapelBase } from './jornada';

/**
 * Cria uma pessoa com tudo o que ela precisa para existir no app: perfil com o
 * estágio, primeiro registro da jornada, papel base, conta de login (sem
 * senha, se houver contato) e, se houver, o subgrupo com histórico.
 *
 * Um caminho só para o cadastro feito pela liderança (`POST /api/pessoas`) e
 * para a aprovação do cadastro pelo link: os dois seguem as mesmas regras.
 *
 * Não confere permissão nem contato em uso: quem chama já conferiu. Roda
 * dentro de uma transação aberta por quem chama.
 */
export async function criarPessoa(
	tx: Database,
	args: {
		teamId: string;
		porPersonId: string;
		nome: string;
		apelido: string | null | undefined;
		nascimento?: string | null;
		email: string | null;
		telefone: string | null;
		grupoId: string | null;
		estagio: string;
		papelBase: PapelBase;
		/** Vai para o histórico da jornada e do subgrupo. */
		motivo: string;
	}
): Promise<{ id: string }> {
	const [papel] = await tx
		.select({ id: role.id })
		.from(role)
		.where(and(eq(role.teamId, args.teamId), eq(role.key, args.papelBase)))
		.limit(1);
	if (!papel) throw new Error(`papel base "${args.papelBase}" não existe na equipe`);

	const [p] = await tx
		.insert(person)
		.values({ teamId: args.teamId, fullName: args.nome, birthDate: args.nascimento ?? null })
		.returning({ id: person.id });
	if (!p) throw new Error('não foi possível criar a pessoa');

	await tx.insert(personProfile).values({
		personId: p.id,
		phone: args.telefone,
		whatsapp: args.telefone,
		email: args.email,
		birthDate: args.nascimento ?? null,
		groupId: args.grupoId,
		status: args.estagio,
		apelido: args.apelido ?? null,
		...(args.papelBase === 'membro' && { joinedAt: new Date() })
	});

	// Primeiro registro da jornada: o primeiro contato (seção 10).
	await tx.insert(personStatusHistory).values({
		personId: p.id,
		fromStatus: null,
		toStatus: args.estagio,
		reason: args.motivo,
		changedByPersonId: args.porPersonId,
		groupId: args.grupoId
	});

	// A conta nasce sem senha, só com o contato de login: o convite define a
	// senha depois. Sem contato, a conta é criada no convite.
	if (args.email || args.telefone) {
		await tx
			.insert(userAccount)
			.values({ personId: p.id, email: args.email, phone: args.telefone });
	}

	await tx
		.insert(personRole)
		.values({ personId: p.id, roleId: papel.id, scopeType: 'self', scopeId: null });

	if (args.grupoId) {
		await tx
			.insert(groupMember)
			.values({ groupId: args.grupoId, personId: p.id, roleKey: 'membro' });
		await tx.insert(groupMemberHistory).values({
			teamId: args.teamId,
			personId: p.id,
			fromGroupId: null,
			toGroupId: args.grupoId,
			reason: args.motivo,
			origin: 'cadastro',
			changedByPersonId: args.porPersonId
		});
	}

	return p;
}
