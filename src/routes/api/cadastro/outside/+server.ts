import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { db } from '$server/db';
import { outsideEdition } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { edicaoParaApi, listarEdicoesOutside } from '$server/cadastro/outside';
import { ANO_ENTRADA_MINIMO, anoDeEntradaValido, anoEntradaMaximo } from '$shared/cadastro';

/**
 * Edições do Outside da equipe.
 *
 * GET  — qualquer pessoa com `person.view` (incluindo o próprio perfil) vê as
 *        edições ativas para selecionar em `/perfil` ou na ficha. Quem gerencia
 *        recebe também as arquivadas e a contagem de membros por edição.
 * POST — liderança (`settings.manage` ou `person.create` global) cria uma edição.
 */

function podeGerenciarOutside(actor: Parameters<typeof can>[0]): boolean {
	return can(actor, 'settings.manage') || can(actor, 'person.create');
}

const criarSchema = z
	.object({
		ano: z.number().int(),
		nome: z
			.string()
			.trim()
			.min(1, 'Informe o nome ou tema da edição.')
			.max(80, 'Use no máximo 80 caracteres.'),
		posicao: z.number().int().min(0).max(99).optional().default(0)
	})
	.strict();

export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	const podeVer =
		can(actor, 'person.view') ||
		can(actor, 'person.view', { personId: actor.personId }) ||
		groupsWhere(actor, 'person.view').length > 0;
	if (!podeVer) return json({ erro: 'Sem permissão.' }, { status: 403 });

	const podeGerenciar = podeGerenciarOutside(actor);
	const comContagem = can(actor, 'person.view');
	const edicoes = await listarEdicoesOutside(banco, actor.teamId, {
		incluirArquivadas: podeGerenciar,
		comContagem
	});

	return json({
		edicoes,
		podeGerenciar,
		anoMinimo: ANO_ENTRADA_MINIMO,
		anoMaximo: anoEntradaMaximo()
	});
};

export const POST = async ({ request, locals, getClientAddress }) => {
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

	const parsed = criarSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		const issue = parsed.error.issues[0];
		return json(
			{ erro: issue?.message ?? 'Dados inválidos.', campo: issue?.path[0] ?? null },
			{ status: 400 }
		);
	}

	const maxAno = anoEntradaMaximo();
	if (!anoDeEntradaValido(parsed.data.ano)) {
		return json(
			{ erro: `Informe um ano entre ${ANO_ENTRADA_MINIMO} e ${maxAno}.`, campo: 'ano' },
			{ status: 400 }
		);
	}

	const [criada] = await banco
		.insert(outsideEdition)
		.values({
			teamId: actor.teamId,
			year: parsed.data.ano,
			name: parsed.data.nome,
			position: parsed.data.posicao,
			createdByPersonId: actor.personId
		})
		.returning();

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'cadastro.outside_criada',
		entity: 'outside_edition',
		entityId: criada!.id,
		after: { ano: criada!.year, nome: criada!.name },
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	return json({ ok: true, edicao: edicaoParaApi(criada!, 0) }, { status: 201 });
};
