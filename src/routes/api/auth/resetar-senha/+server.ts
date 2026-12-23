import { json } from '@sveltejs/kit';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { invite, person, senhaReset, session, userAccount } from '$server/db/schema';
import { hashPassword, PASSWORD_PROBLEM_MESSAGE, validatePassword } from '$server/auth/password';
import { createSession } from '$server/auth/session';
import { hashToken } from '$server/auth/token';
import { checkRateLimit, limparLimitesDeLogin, RULES } from '$server/auth/ratelimit';
import { audit } from '$server/audit/log';
import { tirarPedidosDaPessoa } from '$server/cadastro/pedidos';
import { encerrarPedidoDeSenha } from '$server/contas/recuperacao';
import { contatoParaEntrar } from '$server/pessoas/contato';
import { gerarToken } from '$lib/server/auth/jwt';

/**
 * Define a nova senha a partir do link de redefinição.
 *
 * PERMISSÃO: pública, protegida pelo token de uso único (256 bits; 15 min
 * quando o app envia, 24 h quando a liderança manda) e por rate limit por IP.
 *
 *   { token, conferir: true } → o link vale? De quem é, e com o que entrar.
 *                               Não gasta o link.
 *   { token, novaSenha }      → troca a senha e já devolve a sessão, como no
 *                               aceite do convite.
 *
 * Link que não vale responde `valido: false` nos dois casos.
 *
 * Ao trocar a senha, todas as sessões da conta caem: se a senha foi trocada
 * porque alguém a descobriu, esse alguém não pode continuar conectado.
 */

const INVALIDO = 'Link inválido ou expirado. Peça um novo.';

const token = z.string().min(1).max(200);
const schema = z.union([
	z.object({ token, conferir: z.literal(true) }),
	z.object({ token, novaSenha: z.string().min(1).max(200) })
]);

export const POST = async ({ request, getClientAddress }) => {
	const ip = getClientAddress();
	const userAgent = request.headers.get('user-agent');

	const corpo = await request.json().catch(() => null);
	const parsed = schema.safeParse(corpo);
	if (!parsed.success) {
		return json({ erro: INVALIDO }, { status: 400 });
	}
	const dados = parsed.data;

	// Abrir o link não gasta as tentativas de trocar a senha.
	const limite =
		'conferir' in dados
			? checkRateLimit(`resetar:abrir:${ip}`, RULES.linkPorIp)
			: checkRateLimit(`resetar:ip:${ip}`, RULES.resetarPorIp);
	if (!limite.allowed) {
		return json({ erro: 'Muitas tentativas. Aguarde alguns minutos.' }, { status: 429 });
	}

	const banco = db();
	const tokenHash = hashToken(dados.token);

	const [registro] = await banco
		.select({
			id: senhaReset.id,
			personId: senhaReset.personId,
			nome: person.fullName,
			teamId: person.teamId,
			email: userAccount.email,
			telefone: userAccount.phone
		})
		.from(senhaReset)
		.innerJoin(person, eq(senhaReset.personId, person.id))
		.innerJoin(userAccount, eq(userAccount.personId, person.id))
		.where(
			and(
				eq(senhaReset.token, tokenHash),
				isNull(senhaReset.usedAt),
				gt(senhaReset.expiresAt, new Date()),
				isNull(person.deletedAt),
				isNull(userAccount.disabledAt)
			)
		)
		.limit(1);

	if ('conferir' in dados) {
		return json(
			registro
				? { valido: true, nome: registro.nome, login: contatoParaEntrar(registro) }
				: { valido: false }
		);
	}
	if (!registro) {
		return json({ valido: false, erro: INVALIDO }, { status: 400 });
	}

	// Valida ANTES de consumir: uma senha fraca não deve queimar o link.
	const problema = validatePassword(dados.novaSenha, registro.nome);
	if (problema) {
		return json({ erro: PASSWORD_PROBLEM_MESSAGE[problema] }, { status: 400 });
	}

	const passwordHash = await hashPassword(dados.novaSenha);
	const agora = new Date();

	const conta = await banco.transaction(async (tx) => {
		// Consumo condicional: dois envios simultâneos do mesmo link, só um passa.
		const [consumido] = await tx
			.update(senhaReset)
			.set({ usedAt: agora })
			.where(
				and(
					eq(senhaReset.id, registro.id),
					isNull(senhaReset.usedAt),
					gt(senhaReset.expiresAt, agora)
				)
			)
			.returning({ id: senhaReset.id });

		if (!consumido) return null;

		const [atualizada] = await tx
			.update(userAccount)
			.set({
				passwordHash,
				failedAttempts: 0,
				lockedUntil: null,
				mustChangePassword: false,
				passwordChangedAt: agora,
				lastLoginAt: agora,
				updatedAt: agora
			})
			.where(and(eq(userAccount.personId, registro.personId), isNull(userAccount.disabledAt)))
			.returning({ id: userAccount.id });

		if (!atualizada) return null;

		await tx
			.update(session)
			.set({ revokedAt: agora })
			.where(and(eq(session.accountId, atualizada.id), isNull(session.revokedAt)));

		// Quem criou a primeira senha por aqui já não precisa do convite.
		await tx
			.update(invite)
			.set({ usedAt: agora })
			.where(
				and(eq(invite.personId, registro.personId), isNull(invite.usedAt), isNull(invite.revokedAt))
			);

		return atualizada;
	});

	if (!conta) {
		return json({ valido: false, erro: INVALIDO }, { status: 400 });
	}

	limparLimitesDeLogin({ email: registro.email, phone: registro.telefone });
	await encerrarPedidoDeSenha(banco, registro);
	// Como no convite: quem já entrou não espera mais resposta do "Solicitar acesso".
	await tirarPedidosDaPessoa(banco, registro.personId);
	const { record } = await createSession(banco, conta.id, { ip, userAgent });

	await audit(banco, {
		teamId: registro.teamId,
		actorPersonId: registro.personId,
		action: 'auth.senha_redefinida',
		entity: 'user_account',
		entityId: conta.id,
		ip,
		userAgent
	});

	return json({
		ok: true,
		// O app anterior não lê o token: mostra isto e manda entrar.
		mensagem: 'Senha redefinida. Entre com a nova senha.',
		token: gerarToken(
			{ personId: registro.personId, email: registro.email ?? undefined, sessionId: record.id },
			record.expiresAt
		)
	});
};
