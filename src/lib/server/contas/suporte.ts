import { and, asc, count, desc, eq, gt, inArray, isNull, like, ne, or } from 'drizzle-orm';
import type { Database } from '../db';
import {
	auditLog,
	group,
	groupMember,
	invite,
	person,
	personProfile,
	personRole,
	role,
	senhaReset,
	session,
	userAccount
} from '../db/schema';
import { env } from '../env';
import { naoEhMaster } from '../lideranca/regras';
import { PAPEL_LIDER, PAPEL_MASTER } from '../policy/roles';
import { descreverAparelho } from '../auth/aparelho';
import { generateToken, hashToken } from '../auth/token';
import { estadoDaConta, VALIDADE_LINK_SUPORTE_HORAS, type EstadoConta } from '$shared/contas';
import { formatarTelefone, linkWhatsApp, telefoneValido } from '$shared/telefone';

/**
 * Suporte a contas de acesso (Administração → Contas).
 *
 * Quem usa: líderes e Master (`account.manage`, reservada). O que resolve: a
 * pessoa esqueceu a senha e entra por telefone (o "esqueci a senha" é só por
 * e-mail), errou a senha demais e ficou bloqueada, perdeu o celular, saiu da
 * equipe e não deve mais entrar.
 *
 * Nada aqui decide permissão: as rotas chamam `can()` antes. Aqui ficam as
 * consultas e os efeitos, para que remover uma pessoa e desativar um acesso
 * encerrem as sessões do MESMO jeito.
 */

export type ContaResumo = {
	personId: string;
	nome: string;
	grupo: string | null;
	papeis: string[];
	/** Tem papel de líder: algumas ações ficam só com o Master. */
	topo: boolean;
	estado: EstadoConta;
	login: { email: string | null; telefone: string | null } | null;
	ultimoAcesso: Date | null;
	senhaAlteradaEm: Date | null;
	trocaObrigatoria: boolean;
	tentativasFalhas: number;
	bloqueadaAte: Date | null;
	desativadaEm: Date | null;
	sessoesAtivas: number;
};

/** Todas as pessoas da equipe (menos o Master) com o estado do acesso de cada uma. */
export async function listarContas(banco: Database, teamId: string): Promise<ContaResumo[]> {
	const agora = new Date();

	const linhas = await banco
		.select({
			personId: person.id,
			nome: person.fullName,
			grupo: group.name,
			contaId: userAccount.id,
			email: userAccount.email,
			telefone: userAccount.phone,
			temSenha: userAccount.passwordHash,
			ultimoAcesso: userAccount.lastLoginAt,
			senhaAlteradaEm: userAccount.passwordChangedAt,
			trocaObrigatoria: userAccount.mustChangePassword,
			tentativasFalhas: userAccount.failedAttempts,
			bloqueadaAte: userAccount.lockedUntil,
			desativadaEm: userAccount.disabledAt
		})
		.from(person)
		.leftJoin(userAccount, eq(userAccount.personId, person.id))
		.leftJoin(groupMember, eq(groupMember.personId, person.id))
		.leftJoin(group, eq(group.id, groupMember.groupId))
		.where(and(eq(person.teamId, teamId), isNull(person.deletedAt), naoEhMaster(person.id)))
		.orderBy(asc(person.fullName));

	const ids = linhas.map((l) => l.personId);
	const contaIds = linhas.map((l) => l.contaId).filter((x): x is string => !!x);

	const [sessoes, convites, papeis] = await Promise.all([
		contaIds.length === 0
			? []
			: banco
					.select({ contaId: session.accountId, total: count() })
					.from(session)
					.where(
						and(
							inArray(session.accountId, contaIds),
							isNull(session.revokedAt),
							gt(session.expiresAt, agora)
						)
					)
					.groupBy(session.accountId),
		ids.length === 0
			? []
			: banco
					.select({ personId: invite.personId })
					.from(invite)
					.where(
						and(
							inArray(invite.personId, ids),
							isNull(invite.usedAt),
							isNull(invite.revokedAt),
							gt(invite.expiresAt, agora)
						)
					),
		ids.length === 0
			? []
			: banco
					.select({ personId: personRole.personId, chave: role.key, nome: role.name })
					.from(personRole)
					.innerJoin(role, eq(role.id, personRole.roleId))
					.where(inArray(personRole.personId, ids))
					.orderBy(asc(role.name))
	]);

	const sessoesPorConta = new Map(sessoes.map((s) => [s.contaId, Number(s.total)]));
	const comConvite = new Set(convites.map((c) => c.personId));
	const papeisPorPessoa = new Map<string, { nomes: Set<string>; topo: boolean }>();
	for (const p of papeis) {
		const atual = papeisPorPessoa.get(p.personId) ?? { nomes: new Set<string>(), topo: false };
		atual.nomes.add(p.nome);
		if (p.chave === PAPEL_LIDER || p.chave === PAPEL_MASTER) atual.topo = true;
		papeisPorPessoa.set(p.personId, atual);
	}

	return linhas.map((l) => {
		const temConta = l.contaId !== null;
		const papel = papeisPorPessoa.get(l.personId);
		return {
			personId: l.personId,
			nome: l.nome,
			grupo: l.grupo,
			papeis: papel ? [...papel.nomes] : [],
			topo: papel?.topo ?? false,
			estado: estadoDaConta(
				{
					temConta,
					temSenha: Boolean(l.temSenha),
					desativadaEm: l.desativadaEm,
					bloqueadaAte: l.bloqueadaAte,
					conviteAberto: comConvite.has(l.personId)
				},
				agora
			),
			login: temConta
				? {
						email: l.email,
						telefone: l.telefone ? formatarTelefone(l.telefone) : null
					}
				: null,
			ultimoAcesso: l.ultimoAcesso,
			senhaAlteradaEm: l.senhaAlteradaEm,
			trocaObrigatoria: l.trocaObrigatoria ?? false,
			tentativasFalhas: l.tentativasFalhas ?? 0,
			bloqueadaAte: l.bloqueadaAte,
			desativadaEm: l.desativadaEm,
			sessoesAtivas: l.contaId ? (sessoesPorConta.get(l.contaId) ?? 0) : 0
		};
	});
}

export type ContaCompleta = typeof userAccount.$inferSelect;

export async function contaDaPessoa(
	banco: Database,
	personId: string
): Promise<ContaCompleta | null> {
	const [conta] = await banco
		.select()
		.from(userAccount)
		.where(eq(userAccount.personId, personId))
		.limit(1);
	return conta ?? null;
}

/** Sessões ativas e últimos eventos de acesso, para o painel de detalhe da conta. */
export async function detalheDeAcesso(
	banco: Database,
	args: { personId: string; contaId: string | null }
) {
	const agora = new Date();
	const sessoes = args.contaId
		? await banco
				.select({
					id: session.id,
					userAgent: session.userAgent,
					criadaEm: session.createdAt,
					expiraEm: session.expiresAt
				})
				.from(session)
				.where(
					and(
						eq(session.accountId, args.contaId),
						isNull(session.revokedAt),
						gt(session.expiresAt, agora)
					)
				)
				.orderBy(desc(session.createdAt))
		: [];

	// O que aconteceu com o acesso desta pessoa: logins, erros, bloqueios e o
	// que o suporte fez. Sem `before`/`after`: aqui só importa o quê e quando.
	const eventos = await banco
		.select({
			id: auditLog.id,
			acao: auditLog.action,
			em: auditLog.at,
			atorId: auditLog.actorPersonId
		})
		.from(auditLog)
		.where(
			or(
				args.contaId
					? and(eq(auditLog.entity, 'user_account'), eq(auditLog.entityId, args.contaId))
					: undefined,
				and(eq(auditLog.actorPersonId, args.personId), like(auditLog.action, 'auth.%')),
				and(
					eq(auditLog.entity, 'person'),
					eq(auditLog.entityId, args.personId),
					inArray(auditLog.action, ['invite.emitido', 'person.removida', 'person.restaurada'])
				)
			)
		)
		.orderBy(desc(auditLog.at))
		.limit(15);

	const autores = [
		...new Set(eventos.map((e) => e.atorId).filter((x): x is string => !!x && x !== args.personId))
	];
	const nomes = new Map(
		autores.length === 0
			? []
			: (
					await banco
						.select({ id: person.id, nome: person.fullName })
						.from(person)
						.where(and(inArray(person.id, autores), naoEhMaster(person.id)))
				).map((p) => [p.id, p.nome])
	);

	return {
		sessoes: sessoes.map((s) => ({
			id: s.id,
			aparelho: descreverAparelho(s.userAgent),
			criadaEm: s.criadaEm,
			expiraEm: s.expiraEm
		})),
		eventos: eventos.map((e) => ({
			id: e.id,
			acao: e.acao,
			em: e.em,
			// A própria pessoa fez (login, troca de senha) ou alguém da liderança.
			// O Master não tem nome para a equipe: aparece como "Suporte".
			por:
				e.atorId === null
					? null
					: e.atorId === args.personId
						? 'a própria pessoa'
						: (nomes.get(e.atorId) ?? 'Suporte')
		}))
	};
}

/**
 * Corta todo acesso em andamento: sessões abertas, links de nova senha e
 * convites ainda não usados. Usado ao desativar, remover o acesso, remover a
 * pessoa e ao definir senha provisória — quem estava conectado com a senha
 * antiga não continua conectado.
 */
export async function encerrarAcessos(
	tx: Database,
	args: { personId: string; contaId: string | null; manterSessaoId?: string | null }
): Promise<{ sessoesEncerradas: number }> {
	const agora = new Date();
	let sessoesEncerradas = 0;

	if (args.contaId) {
		const revogadas = await tx
			.update(session)
			.set({ revokedAt: agora })
			.where(
				and(
					eq(session.accountId, args.contaId),
					isNull(session.revokedAt),
					args.manterSessaoId ? ne(session.id, args.manterSessaoId) : undefined
				)
			)
			.returning({ id: session.id });
		sessoesEncerradas = revogadas.length;
	}

	await tx
		.update(senhaReset)
		.set({ usedAt: agora })
		.where(and(eq(senhaReset.personId, args.personId), isNull(senhaReset.usedAt)));

	await tx
		.update(invite)
		.set({ revokedAt: agora })
		.where(
			and(eq(invite.personId, args.personId), isNull(invite.usedAt), isNull(invite.revokedAt))
		);

	return { sessoesEncerradas };
}

/**
 * Gera um link de nova senha para enviar pelo WhatsApp.
 *
 * Vale 24 h (o "esqueci a senha" por e-mail vale 15 min): a mensagem pode
 * demorar a ser lida. Continua de uso único e só o hash fica no banco; gerar
 * outro invalida o anterior.
 */
export async function emitirLinkDeSenha(
	banco: Database,
	args: { personId: string; nome: string; telefoneContato: string | null }
) {
	const agora = new Date();
	await banco
		.update(senhaReset)
		.set({ usedAt: agora })
		.where(and(eq(senhaReset.personId, args.personId), isNull(senhaReset.usedAt)));

	const token = generateToken();
	const expiraEm = new Date(agora.getTime() + VALIDADE_LINK_SUPORTE_HORAS * 60 * 60 * 1000);
	await banco.insert(senhaReset).values({
		personId: args.personId,
		token: hashToken(token),
		expiresAt: expiraEm
	});

	const link = `${env().PUBLIC_ORIGIN}/resetar-senha?token=${encodeURIComponent(token)}`;
	const primeiroNome = args.nome.trim().split(/\s+/)[0] ?? args.nome;
	const mensagem =
		`Oi, ${primeiroNome}! Aqui está o link para você criar uma nova senha no app dos Eagles. ` +
		`Ele vale por ${VALIDADE_LINK_SUPORTE_HORAS} horas e só funciona uma vez:\n\n${link}`;

	return {
		link,
		expiraEm,
		mensagem,
		whatsapp: linkWhatsApp(mensagem, args.telefoneContato)
	};
}

/** Telefone para abrir o WhatsApp já na conversa: o de login, senão o do perfil. */
export async function telefoneParaContato(
	banco: Database,
	personId: string,
	telefoneLogin: string | null
): Promise<string | null> {
	if (telefoneLogin) return telefoneLogin;
	const [perfil] = await banco
		.select({ whatsapp: personProfile.whatsapp, telefone: personProfile.phone })
		.from(personProfile)
		.where(eq(personProfile.personId, personId))
		.limit(1);
	const candidato = perfil?.whatsapp ?? perfil?.telefone ?? null;
	return candidato && telefoneValido(candidato) ? candidato : null;
}
