import { json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { cadastroRecebido } from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { fecharRecebido } from '$server/cadastro/fila';

const schema = z
	.object({
		motivo: z
			.string()
			.trim()
			.max(300)
			.nullable()
			.optional()
			.transform((v) => v || null)
	})
	.strict();

/**
 * Descarta uma ficha (envio repetido, engano, teste). Os dados pessoais dela
 * são apagados na hora; fica só o nome, o motivo e quem descartou.
 */
export const POST = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	if (!can(actor, 'person.create') && groupsWhere(actor, 'person.create').length === 0) {
		return json({ erro: 'Sem permissão para revisar cadastros.' }, { status: 403 });
	}
	if (!isUuid(params.id)) return json({ erro: 'Identificador inválido.' }, { status: 400 });

	const parsed = schema.safeParse(await request.json().catch(() => ({})));
	if (!parsed.success) return json({ erro: 'Motivo longo demais.' }, { status: 400 });

	const [r] = await banco
		.select({
			id: cadastroRecebido.id,
			status: cadastroRecebido.status,
			nome: cadastroRecebido.nome
		})
		.from(cadastroRecebido)
		.where(and(eq(cadastroRecebido.id, params.id), eq(cadastroRecebido.teamId, actor.teamId)))
		.limit(1);
	if (!r) return json({ erro: 'Ficha não encontrada.' }, { status: 404 });
	if (r.status !== 'pendente')
		return json({ erro: 'Esta ficha já foi decidida.' }, { status: 409 });

	await fecharRecebido(banco, r.id, {
		status: 'descartado',
		porPersonId: actor.personId,
		motivo: parsed.data.motivo
	});

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'cadastro.descartado',
		entity: 'cadastro_recebido',
		entityId: r.id,
		after: { motivo: parsed.data.motivo }
	});

	return json({ ok: true, mensagem: `Ficha de ${r.nome.split(' ')[0]} descartada.` });
};
