import { json } from '@sveltejs/kit';
import { and, desc, eq, ne } from 'drizzle-orm';
import { db } from '$server/db';
import { cadastroRecebido, person } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { idadeEm } from '$server/pessoas/menores';

/**
 * Fila de fichas recebidas pelo link: as pendentes (mais antigas primeiro,
 * para ninguém ficar esquecido) e as últimas decididas.
 *
 * Exige `person.create` (líderes e conselheiros).
 */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	if (!can(actor, 'person.create') && groupsWhere(actor, 'person.create').length === 0) {
		return json({ erro: 'Sem permissão para ver os cadastros recebidos.' }, { status: 403 });
	}

	const [pendentes, decididos] = await Promise.all([
		// Colunas escolhidas: a lista (até 300 fichas) não carrega as fotos.
		banco
			.select({
				id: cadastroRecebido.id,
				nome: cadastroRecebido.nome,
				nascimento: cadastroRecebido.nascimento,
				menor: cadastroRecebido.menor,
				respostas: cadastroRecebido.respostas,
				criadoEm: cadastroRecebido.criadoEm
			})
			.from(cadastroRecebido)
			.where(
				and(eq(cadastroRecebido.teamId, actor.teamId), eq(cadastroRecebido.status, 'pendente'))
			)
			.orderBy(cadastroRecebido.criadoEm),
		banco
			.select({
				id: cadastroRecebido.id,
				nome: cadastroRecebido.nome,
				status: cadastroRecebido.status,
				decididoEm: cadastroRecebido.decididoEm,
				personId: cadastroRecebido.personId,
				decididoPor: person.fullName
			})
			.from(cadastroRecebido)
			.leftJoin(person, eq(person.id, cadastroRecebido.decididoPorPersonId))
			.where(
				and(eq(cadastroRecebido.teamId, actor.teamId), ne(cadastroRecebido.status, 'pendente'))
			)
			.orderBy(desc(cadastroRecebido.decididoEm))
			.limit(20)
	]);

	return json({
		pendentes: pendentes.map((r) => {
			const respostas = (r.respostas ?? {}) as { bairro?: string | null; cidade?: string | null };
			return {
				id: r.id,
				nome: r.nome,
				idade: r.nascimento ? idadeEm(r.nascimento) : null,
				menor: r.menor,
				regiao: [respostas.bairro, respostas.cidade].filter(Boolean).join(', ') || null,
				criadoEm: r.criadoEm
			};
		}),
		decididos
	});
};
