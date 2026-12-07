import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { escopoDoHall } from '$server/hall/acesso';
import { apagarEdicao, carregarEdicao, salvarConteudo } from '$server/hall/premiacoes';
import { lerAnoDaRota, lerCorpo, responderFalha } from '$server/hall/respostas';
import { edicaoEntrada, revisaoEntrada } from '$shared/hall/esquemas';

const SEM_PERMISSAO = 'Só líderes e conselheiros cuidam do Eagles Awards.';
const ANO_INVALIDO = 'Ano inválido.';

/**
 * A premiação do ano, em rascunho ou publicada, para editar ou para a cerimônia (`?telao=1`, sem a
 * foto de menores).
 */
export const GET = async ({ request, params, locals, url }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: SEM_PERMISSAO }, { status: 403 });
	}
	const ano = lerAnoDaRota(params.ano);
	if (ano === null) return json({ erro: ANO_INVALIDO }, { status: 400 });

	const edicao = await carregarEdicao(banco, actor, ano, {
		somentePublicada: false,
		telao: url.searchParams.get('telao') === '1'
	});
	if (!edicao) return json({ erro: 'Premiação não encontrada.' }, { status: 404 });
	return json(edicao);
};

/** Grava todo o conteúdo da premiação (categorias, registros e vencedores). */
export const PUT = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: SEM_PERMISSAO }, { status: 403 });
	}
	const ano = lerAnoDaRota(params.ano);
	if (ano === null) return json({ erro: ANO_INVALIDO }, { status: 400 });

	const lido = await lerCorpo(request, edicaoEntrada);
	if (!lido.ok) return lido.resposta;

	const salvo = await salvarConteudo(banco, actor, ano, lido.dados);
	if (!salvo.ok) return responderFalha(salvo);
	return json({ revisao: salvo.valor.revisao });
};

/** Apaga a premiação em rascunho. */
export const DELETE = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: SEM_PERMISSAO }, { status: 403 });
	}
	const ano = lerAnoDaRota(params.ano);
	if (ano === null) return json({ erro: ANO_INVALIDO }, { status: 400 });

	const lido = await lerCorpo(request, revisaoEntrada);
	if (!lido.ok) return lido.resposta;

	const apagada = await apagarEdicao(banco, actor, ano, lido.dados.revisao);
	if (!apagada.ok) return responderFalha(apagada);
	return json({ ok: true });
};
