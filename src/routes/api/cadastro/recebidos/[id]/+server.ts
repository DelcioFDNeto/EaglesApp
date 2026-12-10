import { json } from '@sveltejs/kit';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { db } from '$server/db';
import { cadastroRecebido, group } from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { idadeEm } from '$server/pessoas/menores';
import { possiveisDuplicados } from '$server/cadastro/fila';
import { estagioParaApi, listarEstagios, podeMudarEstagio } from '$server/pessoas/jornada';

/**
 * Uma ficha da fila, com o que é preciso para decidir: possíveis duplicados,
 * os estágios e subgrupos que quem revisa pode escolher.
 */
export const GET = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	const global = can(actor, 'person.create');
	const doEscopo = groupsWhere(actor, 'person.create');
	if (!global && doEscopo.length === 0) {
		return json({ erro: 'Sem permissão para ver os cadastros recebidos.' }, { status: 403 });
	}
	if (!isUuid(params.id)) return json({ erro: 'Identificador inválido.' }, { status: 400 });

	const [r] = await banco
		.select()
		.from(cadastroRecebido)
		.where(and(eq(cadastroRecebido.id, params.id), eq(cadastroRecebido.teamId, actor.teamId)))
		.limit(1);
	if (!r) return json({ erro: 'Ficha não encontrada.' }, { status: 404 });

	const [duplicados, estagios, grupos] = await Promise.all([
		r.status === 'pendente'
			? possiveisDuplicados(banco, actor.teamId, {
					nome: r.nome,
					email: r.email,
					telefone: r.telefone
				})
			: Promise.resolve([]),
		listarEstagios(banco, actor.teamId),
		banco
			.select({ id: group.id, nome: group.name })
			.from(group)
			.where(and(eq(group.teamId, actor.teamId), isNull(group.archivedAt)))
			.orderBy(asc(group.name))
	]);
	const mapa = new Map(estagios.map((e) => [e.key, e]));

	return json({
		ficha: {
			id: r.id,
			status: r.status,
			nome: r.nome,
			nascimento: r.nascimento,
			idade: r.nascimento ? idadeEm(r.nascimento) : null,
			menor: r.menor,
			email: r.email,
			telefone: r.telefone,
			respostas: r.respostas,
			aceiteEm: r.aceiteEm,
			foto: r.fotoBase64 && r.fotoMime ? `data:${r.fotoMime};base64,${r.fotoBase64}` : null,
			criadoEm: r.criadoEm,
			decididoEm: r.decididoEm,
			personId: r.personId,
			motivoDescarte: r.motivoDescarte
		},
		duplicados,
		podeRestaurar: can(actor, 'person.delete'),
		// Só os estágios que quem revisa pode dar (membro: só líderes).
		estagios: estagios
			.filter(
				(e) =>
					!e.archivedAt &&
					(e.key === 'visitante' || podeMudarEstagio(actor, 'visitante', e.key, null, mapa))
			)
			.map(estagioParaApi),
		grupos: grupos.filter((g) => global || doEscopo.includes(g.id))
	});
};
