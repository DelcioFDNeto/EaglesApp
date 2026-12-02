import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { db } from '$server/db';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { ehMaster } from '$server/lideranca/regras';
import {
	carregarPessoaParaExclusaoPermanente,
	excluirPessoaPermanentemente
} from '$server/pessoas/remocao';

/**
 * Exclui definitivamente uma pessoa do banco de dados (irreversível).
 *
 * PERMISSÃO: `person.delete` + exclusivo do Master (`ehMaster`). Só conclui
 * quando não há histórico financeiro, registros na auditoria como ator ou
 * vínculos operacionais/administrativos — caso contrário devolve 409 com os
 * motivos, preservando RN-21 e RN-28.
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
	if (!can(actor, 'person.delete') || !ehMaster(actor)) {
		return json(
			{ erro: 'A exclusão permanente é exclusiva do Master.', codigo: 'apenas_master' },
			{ status: 403 }
		);
	}
	if (!isUuid(params.id)) return json({ erro: 'Identificador inválido.' }, { status: 400 });

	const corpo = await request.json().catch(() => ({}));
	const parsed = schema.safeParse(corpo ?? {});
	if (!parsed.success) {
		return json({ erro: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }, { status: 400 });
	}

	if (params.id === actor.personId) {
		return json({ erro: 'Você não pode excluir o seu próprio cadastro.' }, { status: 400 });
	}

	const alvo = await carregarPessoaParaExclusaoPermanente(banco, actor.teamId, params.id);
	if (!alvo) return json({ erro: 'Pessoa não encontrada.' }, { status: 404 });

	if (alvo.topo) {
		return json(
			{
				erro: 'Esta pessoa é da liderança. Retire a liderança antes de excluí-la permanentemente.',
				codigo: 'alvo_lideranca'
			},
			{ status: 409 }
		);
	}

	const resultado = await excluirPessoaPermanentemente(banco, {
		personId: alvo.id,
		teamId: actor.teamId
	});
	if (!resultado.ok) {
		return json(
			{ erro: resultado.erro, codigo: resultado.codigo, impedimentos: resultado.impedimentos },
			{ status: 409 }
		);
	}

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'person.excluida_permanentemente',
		entity: 'person',
		entityId: alvo.id,
		before: { nome: alvo.nome, estavaRemovida: alvo.removida },
		after: { motivo: parsed.data.motivo },
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	return json({
		ok: true,
		mensagem: `${alvo.nome} foi excluída permanentemente do banco de dados.`
	});
};
