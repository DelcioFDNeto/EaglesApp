import { json } from '@sveltejs/kit';
import { and, count, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { outsideEdition, personProfile } from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { buscarEdicaoOutside, edicaoParaApi } from '$server/cadastro/outside';
import { ANO_ENTRADA_MINIMO, anoDeEntradaValido, anoEntradaMaximo } from '$shared/cadastro';

/**
 * Edição ou remoção de uma edição do Outside.
 *
 * PATCH  — atualiza ano, nome, posição ou arquivamento; se o ano mudar,
 *          mantém `person_profile.entrada_ano` sincronizado.
 * DELETE — remove do banco se ninguém estiver vinculado; caso contrário,
 *          arquiva para não perder o histórico dos membros.
 */

function podeGerenciarOutside(actor: Parameters<typeof can>[0]): boolean {
	return can(actor, 'settings.manage') || can(actor, 'person.create');
}

const editarSchema = z
	.object({
		ano: z.number().int().optional(),
		nome: z
			.string()
			.trim()
			.min(1, 'Informe o nome ou tema da edição.')
			.max(80, 'Use no máximo 80 caracteres.')
			.optional(),
		posicao: z.number().int().min(0).max(99).optional(),
		arquivada: z.boolean().optional()
	})
	.strict();

export const PATCH = async ({ request, params, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	if (!podeGerenciarOutside(actor)) {
		return json(
			{ erro: 'Só a liderança pode gerenciar as edições do Outside.' },
			{ status: 403 }
		);
	}
	if (!isUuid(params.id)) return json({ erro: 'Identificador inválido.' }, { status: 400 });

	const atual = await buscarEdicaoOutside(banco, actor.teamId, params.id);
	if (!atual) return json({ erro: 'Edição do Outside não encontrada.' }, { status: 404 });

	const parsed = editarSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		const issue = parsed.error.issues[0];
		return json(
			{ erro: issue?.message ?? 'Dados inválidos.', campo: issue?.path[0] ?? null },
			{ status: 400 }
		);
	}
	const dados = parsed.data;

	if (dados.ano !== undefined && !anoDeEntradaValido(dados.ano)) {
		return json(
			{
				erro: `Informe um ano entre ${ANO_ENTRADA_MINIMO} e ${anoEntradaMaximo()}.`,
				campo: 'ano'
			},
			{ status: 400 }
		);
	}

	const agora = new Date();
	const atualizada = await banco.transaction(async (tx) => {
		const [linha] = await tx
			.update(outsideEdition)
			.set({
				...(dados.ano !== undefined && { year: dados.ano }),
				...(dados.nome !== undefined && { name: dados.nome }),
				...(dados.posicao !== undefined && { position: dados.posicao }),
				...(dados.arquivada !== undefined && { archivedAt: dados.arquivada ? agora : null }),
				updatedAt: agora
			})
			.where(and(eq(outsideEdition.id, atual.id), eq(outsideEdition.teamId, actor.teamId)))
			.returning();

		if (dados.ano !== undefined && dados.ano !== atual.year) {
			await tx
				.update(personProfile)
				.set({ entradaAno: dados.ano, updatedAt: agora })
				.where(eq(personProfile.entradaOutsideId, atual.id));
		}

		return linha!;
	});

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'cadastro.outside_atualizada',
		entity: 'outside_edition',
		entityId: atual.id,
		before: { ano: atual.year, nome: atual.name, arquivada: atual.archivedAt !== null },
		after: {
			ano: atualizada.year,
			nome: atualizada.name,
			arquivada: atualizada.archivedAt !== null
		},
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	return json({ ok: true, edicao: edicaoParaApi(atualizada) });
};

export const DELETE = async ({ request, params, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	if (!podeGerenciarOutside(actor)) {
		return json(
			{ erro: 'Só a liderança pode gerenciar as edições do Outside.' },
			{ status: 403 }
		);
	}
	if (!isUuid(params.id)) return json({ erro: 'Identificador inválido.' }, { status: 400 });

	const atual = await buscarEdicaoOutside(banco, actor.teamId, params.id);
	if (!atual) return json({ erro: 'Edição do Outside não encontrada.' }, { status: 404 });

	const [{ total } = { total: 0 }] = await banco
		.select({ total: count() })
		.from(personProfile)
		.where(eq(personProfile.entradaOutsideId, atual.id));

	if (Number(total) > 0) {
		await banco
			.update(outsideEdition)
			.set({ archivedAt: new Date(), updatedAt: new Date() })
			.where(and(eq(outsideEdition.id, atual.id), eq(outsideEdition.teamId, actor.teamId)));

		await audit(banco, {
			teamId: actor.teamId,
			actorPersonId: actor.personId,
			action: 'cadastro.outside_arquivada',
			entity: 'outside_edition',
			entityId: atual.id,
			before: { ano: atual.year, nome: atual.name },
			ip: getClientAddress(),
			userAgent: request.headers.get('user-agent')
		});

		return json({
			ok: true,
			arquivada: true,
			mensagem: 'Edição arquivada porque já há pessoas vinculadas a ela.'
		});
	}

	await banco
		.delete(outsideEdition)
		.where(and(eq(outsideEdition.id, atual.id), eq(outsideEdition.teamId, actor.teamId)));

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'cadastro.outside_removida',
		entity: 'outside_edition',
		entityId: atual.id,
		before: { ano: atual.year, nome: atual.name },
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	return json({ ok: true, arquivada: false, mensagem: 'Edição removida.' });
};
