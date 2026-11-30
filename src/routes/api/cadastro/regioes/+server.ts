import { json } from '@sveltejs/kit';
import { and, count, desc, eq, isNotNull, isNull } from 'drizzle-orm';
import { db } from '$server/db';
import { person, personProfile } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { naoEhMaster } from '$server/lideranca/regras';

/**
 * Onde as pessoas moram, por bairro e cidade: só contagens, nenhum nome.
 * É a finalidade dita a quem informa o CEP: escolher locais das programações
 * mais perto de todo mundo.
 *
 * Exige `person.view` global (líderes e conselheiros).
 */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	if (!can(actor, 'person.view')) {
		return json({ erro: 'Sem permissão para ver a distribuição por região.' }, { status: 403 });
	}

	const linhas = await banco
		.select({
			cidade: personProfile.cidade,
			uf: personProfile.uf,
			bairro: personProfile.bairro,
			pessoas: count()
		})
		.from(personProfile)
		.innerJoin(person, eq(person.id, personProfile.personId))
		.where(
			and(
				eq(person.teamId, actor.teamId),
				isNull(person.deletedAt),
				isNotNull(personProfile.cidade),
				naoEhMaster(person.id)
			)
		)
		.groupBy(personProfile.cidade, personProfile.uf, personProfile.bairro)
		.orderBy(desc(count()))
		.limit(40);

	const comRegiao = linhas.reduce((s, l) => s + Number(l.pessoas), 0);
	return json({
		comRegiao,
		regioes: linhas.map((l) => ({
			bairro: l.bairro,
			cidade: l.cidade,
			uf: l.uf,
			pessoas: Number(l.pessoas)
		}))
	});
};
