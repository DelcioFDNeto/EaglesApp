import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { db } from '$server/db';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { ehMaster } from '$server/lideranca/regras';
import {
	anonimizarPessoaDefinitivamente,
	carregarPessoaParaExclusaoPermanente
} from '$server/pessoas/remocao';

/**
 * Anonimização definitiva de uma pessoa (LGPD, irreversível).
 *
 * PERMISSÃO: `person.delete` + exclusivo do Master (`ehMaster`). Apaga conta de
 * acesso (liberando telefone e e-mail para reuso), perfil, fotos e dados
 * pessoais, remove a pessoa de "Pessoas removidas" e preserva apenas a linha
 * anônima em `person` para manter íntegros o livro-caixa (RN-21) e a auditoria
 * (RN-28).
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
			{ erro: 'A anonimização definitiva é exclusiva do Master.', codigo: 'apenas_master' },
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
		return json({ erro: 'Você não pode anonimizar o seu próprio cadastro.' }, { status: 400 });
	}

	const alvo = await carregarPessoaParaExclusaoPermanente(banco, actor.teamId, params.id);
	if (!alvo) return json({ erro: 'Pessoa não encontrada.' }, { status: 404 });

	if (alvo.topo) {
		return json(
			{
				erro: 'Esta pessoa é da liderança. Retire a liderança antes de anonimizá-la definitivamente.',
				codigo: 'alvo_lideranca'
			},
			{ status: 409 }
		);
	}

	const resultado = await anonimizarPessoaDefinitivamente(banco, {
		personId: alvo.id,
		teamId: actor.teamId,
		atorId: actor.personId,
		motivo: parsed.data.motivo
	});

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'person.anonimizada',
		entity: 'person',
		entityId: alvo.id,
		before: { nome: alvo.nome, estavaRemovida: alvo.removida },
		after: { motivo: parsed.data.motivo, liberouContato: resultado.liberouContato },
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	return json({
		ok: true,
		mensagem: `${alvo.nome} foi anonimizado(a) definitivamente. Dados pessoais e acesso foram apagados; histórico financeiro e auditoria seguem íntegros.`
	});
};
