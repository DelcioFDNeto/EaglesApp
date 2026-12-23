import { json } from '@sveltejs/kit';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { person, senhaReset, session, userAccount } from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { audit } from '$server/audit/log';
import {
	hashPassword,
	PASSWORD_PROBLEM_MESSAGE,
	validatePassword,
	verifyPassword
} from '$server/auth/password';
import { checkRateLimit, RULES } from '$server/auth/ratelimit';
import { hasFreshReauth, revokeOtherSessions } from '$server/auth/session';
import { encerrarPedidoDeSenha } from '$server/contas/recuperacao';

/**
 * A própria senha: ver o estado (GET) e trocar (POST).
 *
 * PERMISSÃO: só exige sessão válida — não há permissão de papel porque toda
 * pessoa com acesso pode trocar a PRÓPRIA senha (inclusive visitantes, que
 * não têm `person.view`). O alvo é sempre a conta da sessão, nunca um id do
 * corpo. Por isso a rota está em `ROTAS_PUBLICAS` do teste de permissões.
 *
 * Pede a senha atual, conferida com Argon2id atrás de um limite de tentativas.
 * Exceção: senha provisória (definida pelo suporte) logo depois do login —
 * a pessoa acabou de digitá-la, e a sessão foi autenticada há minutos.
 */

async function contexto(request: Request, locals: App.Locals | undefined) {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return null;

	const personId = auth.actor.personId;
	const sessaoId = auth.payload.sessionId ?? locals?.session?.id ?? null;

	const [linha] = await banco
		.select({ conta: userAccount, nome: person.fullName, teamId: person.teamId })
		.from(userAccount)
		.innerJoin(person, eq(person.id, userAccount.personId))
		.where(eq(userAccount.personId, personId))
		.limit(1);

	const [sessao] = isUuid(sessaoId)
		? await banco.select().from(session).where(eq(session.id, sessaoId)).limit(1)
		: [];

	return { banco, personId, sessaoId: isUuid(sessaoId) ? sessaoId : null, linha, sessao };
}

/** Senha provisória e login há poucos minutos: não pede a provisória de novo. */
function dispensaSenhaAtual(
	conta: typeof userAccount.$inferSelect,
	sessao: typeof session.$inferSelect | undefined
): boolean {
	return conta.mustChangePassword && sessao !== undefined && hasFreshReauth(sessao);
}

export const GET = async ({ request, locals }) => {
	const ctx = await contexto(request, locals);
	if (!ctx) return json({ erro: 'Não autenticado' }, { status: 401 });
	if (!ctx.linha?.conta.passwordHash) {
		return json({ erro: 'Sua conta ainda não tem senha.' }, { status: 404 });
	}
	const { conta } = ctx.linha;
	return json({
		trocaObrigatoria: conta.mustChangePassword,
		exigeSenhaAtual: !dispensaSenhaAtual(conta, ctx.sessao),
		alteradaEm: conta.passwordChangedAt
	});
};

const schema = z.object({
	senhaAtual: z.string().max(200).optional(),
	novaSenha: z.string().min(1, 'Escolha a nova senha.').max(200),
	desconectarOutros: z.boolean().default(true)
});

export const POST = async ({ request, locals, getClientAddress }) => {
	const ctx = await contexto(request, locals);
	if (!ctx) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { banco, personId, linha, sessao, sessaoId } = ctx;
	if (!linha?.conta.passwordHash) {
		return json({ erro: 'Sua conta ainda não tem senha.' }, { status: 404 });
	}
	const { conta, nome, teamId } = linha;

	// Limite ANTES do Argon2id: cada conferência custa ~600 ms de CPU.
	const limite = checkRateLimit(`troca:pessoa:${personId}`, RULES.trocaSenhaPorPessoa);
	if (!limite.allowed) {
		return json(
			{ erro: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' },
			{ status: 429, headers: { 'Retry-After': String(limite.retryAfterSeconds) } }
		);
	}

	const corpo = await request.json().catch(() => null);
	const parsed = schema.safeParse(corpo);
	if (!parsed.success) {
		const issue = parsed.error.issues[0];
		return json(
			{ erro: issue?.message ?? 'Dados inválidos.', campo: issue?.path[0] ?? null },
			{ status: 400 }
		);
	}
	const { senhaAtual, novaSenha, desconectarOutros } = parsed.data;

	const exigeAtual = !dispensaSenhaAtual(conta, sessao);
	if (exigeAtual) {
		if (!senhaAtual) {
			return json({ erro: 'Digite a sua senha atual.', campo: 'senhaAtual' }, { status: 400 });
		}
		if (!(await verifyPassword(conta.passwordHash, senhaAtual))) {
			await audit(banco, {
				teamId,
				actorPersonId: personId,
				action: 'auth.senha_alterada_falhou',
				entity: 'user_account',
				entityId: conta.id,
				ip: getClientAddress(),
				userAgent: request.headers.get('user-agent')
			});
			return json({ erro: 'A senha atual não confere.', campo: 'senhaAtual' }, { status: 400 });
		}
	}

	const problema = validatePassword(novaSenha, nome);
	if (problema) {
		return json({ erro: PASSWORD_PROBLEM_MESSAGE[problema], campo: 'novaSenha' }, { status: 400 });
	}

	const igualAnterior = exigeAtual
		? senhaAtual === novaSenha
		: await verifyPassword(conta.passwordHash, novaSenha);
	if (igualAnterior) {
		return json(
			{ erro: 'A nova senha precisa ser diferente da atual.', campo: 'novaSenha' },
			{ status: 400 }
		);
	}

	const agora = new Date();
	const passwordHash = await hashPassword(novaSenha);
	const revogarOutras = desconectarOutros || conta.mustChangePassword;
	const outrasDesconectadas = await banco.transaction(async (tx) => {
		await tx
			.update(userAccount)
			.set({
				passwordHash,
				mustChangePassword: false,
				passwordChangedAt: agora,
				failedAttempts: 0,
				lockedUntil: null,
				updatedAt: agora
			})
			.where(eq(userAccount.id, conta.id));

		// Um link de "nova senha" que ainda estivesse aberto não vale mais.
		await tx
			.update(senhaReset)
			.set({ usedAt: agora })
			.where(and(eq(senhaReset.personId, personId), isNull(senhaReset.usedAt)));

		return revogarOutras && sessaoId ? await revokeOtherSessions(tx, conta.id, sessaoId) : 0;
	});
	await encerrarPedidoDeSenha(banco, { teamId, personId });

	await audit(banco, {
		teamId,
		actorPersonId: personId,
		action: 'auth.senha_alterada',
		entity: 'user_account',
		entityId: conta.id,
		after: { outrasDesconectadas, eraProvisoria: conta.mustChangePassword },
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	return json({
		ok: true,
		outrasDesconectadas,
		mensagem:
			outrasDesconectadas > 0
				? 'Senha alterada. Os outros aparelhos vão pedir a nova senha.'
				: 'Senha alterada.'
	});
};
