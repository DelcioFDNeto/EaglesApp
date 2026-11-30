import { json } from '@sveltejs/kit';
import { and, count, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { cadastroRecebido } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { desativarLink, linkAtivo, trocarLink } from '$server/cadastro/link';

/**
 * O link de cadastro da equipe.
 *
 * GET    — o link vigente (se houver) e quantas fichas esperam revisão.
 * POST   — cria um link novo; o anterior para de funcionar na hora.
 * DELETE — desativa o link: ninguém mais consegue enviar ficha.
 *
 * Ver e revisar: `person.create` (líderes e conselheiros). Criar, trocar e
 * desativar o link: `person.create` global, porque ele vale para a equipe toda.
 */

const criarSchema = z
	.object({
		/** Dias até o link vencer; sem valor, não vence (até alguém trocar). */
		validadeDias: z.number().int().min(1).max(365).nullable().optional()
	})
	.strict();

export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	if (!can(actor, 'person.create') && groupsWhere(actor, 'person.create').length === 0) {
		return json({ erro: 'Sem permissão para ver o link de cadastro.' }, { status: 403 });
	}

	const [link, [{ total } = { total: 0 }]] = await Promise.all([
		linkAtivo(banco, actor.teamId),
		banco
			.select({ total: count() })
			.from(cadastroRecebido)
			.where(
				and(eq(cadastroRecebido.teamId, actor.teamId), eq(cadastroRecebido.status, 'pendente'))
			)
	]);

	return json({
		link: link ? { token: link.token, criadoEm: link.criadoEm, expiraEm: link.expiraEm } : null,
		pendentes: Number(total),
		podeGerenciarLink: can(actor, 'person.create')
	});
};

export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	if (!can(actor, 'person.create')) {
		return json({ erro: 'Sem permissão para criar o link de cadastro.' }, { status: 403 });
	}

	const parsed = criarSchema.safeParse(await request.json().catch(() => ({})));
	if (!parsed.success) return json({ erro: 'Validade inválida (1 a 365 dias).' }, { status: 400 });

	const dias = parsed.data.validadeDias ?? null;
	const expiraEm = dias ? new Date(Date.now() + dias * 86_400_000) : null;
	const novo = await banco.transaction((tx) =>
		trocarLink(tx, { teamId: actor.teamId, porPersonId: actor.personId, expiraEm })
	);

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'cadastro.link_criado',
		entity: 'link_cadastro',
		entityId: novo.id,
		after: { expiraEm }
	});

	return json(
		{ ok: true, link: { token: novo.token, criadoEm: novo.criadoEm, expiraEm: novo.expiraEm } },
		{ status: 201 }
	);
};

export const DELETE = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	if (!can(actor, 'person.create')) {
		return json({ erro: 'Sem permissão para desativar o link de cadastro.' }, { status: 403 });
	}

	const desativou = await desativarLink(banco, actor.teamId, actor.personId);
	if (desativou) {
		await audit(banco, {
			teamId: actor.teamId,
			actorPersonId: actor.personId,
			action: 'cadastro.link_desativado',
			entity: 'link_cadastro'
		});
	}
	return json({ ok: true, desativado: desativou });
};
