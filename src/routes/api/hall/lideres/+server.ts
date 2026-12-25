import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { escopoDoHall } from '$server/hall/acesso';
import { carregarMural, salvarLider } from '$server/hall/lideres';
import { lerCorpo, responderFalha } from '$server/hall/respostas';
import { liderEntrada } from '$shared/hall/esquemas';

/** O mural: quem lidera hoje e quem já liderou, do mais recente ao mais antigo. */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.view', escopoDoHall(actor, 'hall.view'))) {
		return json({ erro: 'Você não tem acesso ao Hall da Fama.' }, { status: 403 });
	}
	const cuida = can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'));
	return json(await carregarMural(banco, actor, cuida));
};

/** Põe um retrato no mural, ou acrescenta foto, frase e história a quem já está pelo mandato. */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: 'Só líderes e conselheiros cuidam do mural.' }, { status: 403 });
	}

	const lido = await lerCorpo(request, liderEntrada, { dizerQual: true });
	if (!lido.ok) return lido.resposta;

	const salvo = await salvarLider(banco, actor, lido.dados);
	if (!salvo.ok) return responderFalha(salvo);

	// Sem o nome: quem sai do mural não fica na auditoria.
	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'hall.lider_criado',
		entity: 'lider_hall',
		entityId: salvo.valor.id,
		after: {
			doCadastro: lido.dados.pessoaId !== null,
			periodos: lido.dados.periodos.length,
			oculto: lido.dados.oculto
		},
		userAgent: request.headers.get('user-agent')
	});
	return json({ id: salvo.valor.id }, { status: 201 });
};
