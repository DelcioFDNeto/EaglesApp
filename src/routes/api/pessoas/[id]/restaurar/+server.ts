import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { db } from '$server/db';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { carregarRemovida, restaurarPessoa } from '$server/pessoas/remocao';

/**
 * Devolve ao cadastro uma pessoa removida.
 *
 * PERMISSÃO: `person.delete` GLOBAL. A pessoa removida saiu do subgrupo, então
 * não há grupo para um escopo de grupo conferir — e negar na dúvida é a regra.
 */

const schema = z.object({ reativarAcesso: z.boolean().default(false) }).strict();

export const POST = async ({ request, params, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'person.delete')) {
		return json({ erro: 'Sem permissão para restaurar pessoas.' }, { status: 403 });
	}
	if (!isUuid(params.id)) return json({ erro: 'Identificador inválido.' }, { status: 400 });

	const corpo = await request.json().catch(() => ({}));
	const parsed = schema.safeParse(corpo ?? {});
	if (!parsed.success) return json({ erro: 'Dados inválidos.' }, { status: 400 });

	if (parsed.data.reativarAcesso && !can(actor, 'account.manage')) {
		return json(
			{ erro: 'Sem permissão para reativar contas de acesso ao restaurar.' },
			{ status: 403 }
		);
	}

	const removida = await carregarRemovida(banco, actor.teamId, params.id);
	if (!removida) {
		return json({ erro: 'Pessoa não encontrada entre as removidas.' }, { status: 404 });
	}

	const { acessoReativado } = await restaurarPessoa(banco, {
		personId: removida.id,
		reativarAcesso: parsed.data.reativarAcesso
	});

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'person.restaurada',
		entity: 'person',
		entityId: removida.id,
		after: { acessoReativado },
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	return json({
		ok: true,
		acessoReativado,
		mensagem: acessoReativado
			? `${removida.nome} voltou ao cadastro e já pode entrar no app. Coloque num subgrupo se for o caso.`
			: `${removida.nome} voltou ao cadastro. Coloque num subgrupo se for o caso.`
	});
};
