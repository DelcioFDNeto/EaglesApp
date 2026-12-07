import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { escopoDoHall } from '$server/hall/acesso';
import { criarEdicao, listarEdicoes } from '$server/hall/premiacoes';
import { lerCorpo, responderFalha } from '$server/hall/respostas';
import { novaEdicaoEntrada } from '$shared/hall/esquemas';

const SEM_PERMISSAO = 'Só líderes e conselheiros cuidam do Eagles Awards.';

/** As premiações da equipe, da mais recente à mais antiga. */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: SEM_PERMISSAO }, { status: 403 });
	}
	return json({ edicoes: await listarEdicoes(banco, actor.teamId) });
};

/** Cria a premiação de um ano, vazia ou com as categorias da anterior. */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: SEM_PERMISSAO }, { status: 403 });
	}

	const lido = await lerCorpo(request, novaEdicaoEntrada);
	if (!lido.ok) return lido.resposta;

	const criada = await criarEdicao(banco, actor, lido.dados);
	if (!criada.ok) return responderFalha(criada);

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'hall.premiacao_criada',
		entity: 'award_edition',
		entityId: criada.valor.id,
		after: { ano: criada.valor.ano, copiarAnterior: lido.dados.copiarAnterior },
		userAgent: request.headers.get('user-agent')
	});
	return json({ ano: criada.valor.ano }, { status: 201 });
};
