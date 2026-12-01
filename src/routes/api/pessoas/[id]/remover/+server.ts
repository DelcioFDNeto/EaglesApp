import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { db } from '$server/db';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { alcancaAlvo, carregarAlvo } from '$server/pessoas/alvo';
import { removerPessoa } from '$server/pessoas/remocao';

/**
 * Remove uma pessoa do cadastro (exclusão lógica, restaurável).
 *
 * PERMISSÃO: `person.delete` sobre a pessoa (líderes, por padrão). Não se
 * remove a si mesmo, nem um líder: o mandato se encerra antes, em Liderança.
 *
 * O que muda está em `$server/pessoas/remocao`: some das listas, perde o
 * acesso e sai do subgrupo. Restaurar: `POST /api/pessoas/[id]/restaurar`.
 */

const schema = z
	.object({
		motivo: z
			.string()
			.trim()
			.max(300, 'Motivo longo demais.')
			.optional()
			.transform((v) => v || null)
	})
	.strict();

export const POST = async ({ request, params, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!isUuid(params.id)) return json({ erro: 'Identificador inválido.' }, { status: 400 });

	const corpo = await request.json().catch(() => ({}));
	const parsed = schema.safeParse(corpo ?? {});
	if (!parsed.success) {
		return json({ erro: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }, { status: 400 });
	}

	const alvo = await carregarAlvo(banco, actor.teamId, params.id);
	if (!alvo) return json({ erro: 'Pessoa não encontrada.' }, { status: 404 });

	const contexto = { groupId: alvo.groupId, personId: alvo.id };
	if (!can(actor, 'person.delete', contexto) || !alcancaAlvo(actor, alvo)) {
		return json({ erro: 'Sem permissão para remover esta pessoa.' }, { status: 403 });
	}

	if (alvo.id === actor.personId) {
		return json({ erro: 'Você não pode remover o seu próprio cadastro.' }, { status: 400 });
	}

	if (alvo.topo) {
		return json(
			{
				erro: 'Esta pessoa é da liderança. Encerre o mandato em Liderança antes de removê-la.',
				codigo: 'alvo_lideranca'
			},
			{ status: 409 }
		);
	}

	const resultado = await removerPessoa(banco, {
		alvo,
		atorId: actor.personId,
		teamId: actor.teamId,
		motivo: parsed.data.motivo
	});

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'person.removida',
		entity: 'person',
		entityId: alvo.id,
		before: { nome: alvo.nome, grupo: alvo.grupoNome },
		after: { motivo: parsed.data.motivo, acessoEstavaAtivo: resultado.acessoEstavaAtivo },
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	return json({
		ok: true,
		mensagem: `${alvo.nome} foi removida do cadastro. Dá para restaurar em Administração → Contas.`,
		...resultado
	});
};
