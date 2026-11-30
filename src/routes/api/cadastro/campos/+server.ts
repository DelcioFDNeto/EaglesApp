import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { db } from '$server/db';
import { customFieldDef } from '$server/db/schema';
import { autenticarAtor, flagAtiva } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import {
	FLAG_CAMPOS,
	TIPOS_CAMPO,
	campoParaApi,
	chaveDoRotulo,
	listarCampos,
	opcoesSchema
} from '$server/cadastro/campos';

/**
 * Cria um campo personalizado do cadastro (`settings.manage`, flag
 * `campos_personalizados` ligada) — Onda 3.
 */

const criarSchema = z
	.object({
		rotulo: z.string().trim().min(2, 'Informe o nome do campo.').max(80),
		ajuda: z
			.string()
			.trim()
			.max(200)
			.nullable()
			.optional()
			.transform((v) => v || null),
		tipo: z.enum(TIPOS_CAMPO),
		opcoes: opcoesSchema.optional().nullable(),
		obrigatorio: z.boolean().default(false),
		posicao: z.number().int().min(0).max(10_000).optional()
	})
	.strict();

export const POST = async ({ request, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	if (!can(actor, 'settings.manage')) {
		return json({ erro: 'Só a liderança cria campos do cadastro.' }, { status: 403 });
	}
	if (!(await flagAtiva(banco, actor.teamId, FLAG_CAMPOS))) {
		return json(
			{ erro: 'Ligue "Campos personalizados do cadastro" nas funcionalidades antes.' },
			{ status: 409 }
		);
	}

	const parsed = criarSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		const issue = parsed.error.issues[0];
		return json(
			{ erro: issue?.message ?? 'Dados inválidos.', campo: issue?.path[0] ?? null },
			{ status: 400 }
		);
	}
	const dados = parsed.data;

	if (dados.tipo === 'selecao' && !dados.opcoes?.length) {
		return json({ erro: 'Campo de seleção precisa de opções.', campo: 'opcoes' }, { status: 400 });
	}

	const existentes = await listarCampos(banco, actor.teamId, { incluirArquivados: true });
	const base = chaveDoRotulo(dados.rotulo);
	let key = base;
	for (let i = 2; existentes.some((c) => c.key === key); i++) key = `${base.slice(0, 36)}_${i}`;

	const [criado] = await banco
		.insert(customFieldDef)
		.values({
			teamId: actor.teamId,
			key,
			label: dados.rotulo,
			helpText: dados.ajuda,
			fieldType: dados.tipo,
			options: dados.tipo === 'selecao' ? dados.opcoes : null,
			required: dados.obrigatorio,
			position: dados.posicao ?? Math.max(0, ...existentes.map((c) => c.position)) + 10,
			createdByPersonId: actor.personId
		})
		.returning();
	if (!criado) return json({ erro: 'Não foi possível criar o campo.' }, { status: 500 });

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'custom_field.criado',
		entity: 'custom_field_def',
		entityId: criado.id,
		after: { key, rotulo: criado.label, tipo: criado.fieldType, obrigatorio: criado.required },
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	return json({ ok: true, campo: campoParaApi(criado) }, { status: 201 });
};
