import { json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { customFieldDef } from '$server/db/schema';
import { autenticarAtor, flagAtiva, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { FLAG_CAMPOS, campoParaApi, opcoesSchema } from '$server/cadastro/campos';

/**
 * Edita ou arquiva um campo personalizado (`settings.manage`, flag ligada).
 *
 * O tipo não muda: os valores já preenchidos foram validados para ele.
 * Arquivar esconde o campo dos formulários sem apagar os valores.
 */

const schema = z
	.object({
		rotulo: z.string().trim().min(2).max(80).optional(),
		ajuda: z
			.string()
			.trim()
			.max(200)
			.nullable()
			.optional()
			.transform((v) => (v === undefined ? undefined : v || null)),
		opcoes: opcoesSchema.optional(),
		obrigatorio: z.boolean().optional(),
		posicao: z.number().int().min(0).max(10_000).optional(),
		arquivado: z.boolean().optional()
	})
	.strict();

export const PATCH = async ({ request, params, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	if (!can(actor, 'settings.manage')) {
		return json({ erro: 'Só a liderança edita campos do cadastro.' }, { status: 403 });
	}
	if (!(await flagAtiva(banco, actor.teamId, FLAG_CAMPOS))) {
		return json(
			{ erro: 'Ligue "Campos personalizados do cadastro" nas funcionalidades antes.' },
			{ status: 409 }
		);
	}
	if (!isUuid(params.id)) return json({ erro: 'Identificador inválido.' }, { status: 400 });

	const parsed = schema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		const issue = parsed.error.issues[0];
		return json(
			{ erro: issue?.message ?? 'Dados inválidos.', campo: issue?.path[0] ?? null },
			{ status: 400 }
		);
	}
	const dados = parsed.data;

	const [atual] = await banco
		.select()
		.from(customFieldDef)
		.where(and(eq(customFieldDef.id, params.id), eq(customFieldDef.teamId, actor.teamId)))
		.limit(1);
	if (!atual) return json({ erro: 'Campo não encontrado.' }, { status: 404 });

	if (dados.opcoes !== undefined && atual.fieldType !== 'selecao') {
		return json({ erro: 'Só campos de seleção têm opções.', campo: 'opcoes' }, { status: 400 });
	}

	const mudancas: Partial<typeof customFieldDef.$inferInsert> = {
		...(dados.rotulo !== undefined && { label: dados.rotulo }),
		...(dados.ajuda !== undefined && { helpText: dados.ajuda }),
		...(dados.opcoes !== undefined && { options: dados.opcoes }),
		...(dados.obrigatorio !== undefined && { required: dados.obrigatorio }),
		...(dados.posicao !== undefined && { position: dados.posicao }),
		...(dados.arquivado !== undefined && { archivedAt: dados.arquivado ? new Date() : null })
	};
	if (Object.keys(mudancas).length === 0) {
		return json({ ok: true, alterado: false, campo: campoParaApi(atual) });
	}

	const [salvo] = await banco
		.update(customFieldDef)
		.set({ ...mudancas, updatedAt: new Date() })
		.where(eq(customFieldDef.id, atual.id))
		.returning();

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'custom_field.atualizado',
		entity: 'custom_field_def',
		entityId: atual.id,
		before: {
			rotulo: atual.label,
			obrigatorio: atual.required,
			arquivado: atual.archivedAt !== null
		},
		after: { key: atual.key, campos: Object.keys(mudancas) },
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	return json({ ok: true, alterado: true, campo: campoParaApi(salvo!) });
};
