import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { escopoDoHall } from '$server/hall/acesso';
import { lerAnoDaRota, lerCorpo } from '$server/hall/respostas';
import {
	lerVisualEdicao,
	lerVisualHall,
	limparVisualEdicao,
	salvarVisualEdicao,
	salvarVisualHall
} from '$server/hall/visual';
import { configVisualHallSchema } from '$shared/hall/visual';

const SEM_PERMISSAO_GESTAO = 'Só líderes e conselheiros salvam o visual padrão para a equipe.';

function extrairAnoOpcional(
	url: URL
): { ok: true; ano: number | null } | { ok: false; resposta: Response } {
	const bruto = url.searchParams.get('ano');
	if (bruto === null || bruto === '') return { ok: true, ano: null };
	const ano = lerAnoDaRota(bruto);
	if (ano === null) return { ok: false, resposta: json({ erro: 'Ano inválido.' }, { status: 400 }) };
	return { ok: true, ano };
}

/**
 * Lê a configuração visual padrão do Hall da Fama (`GET /api/hall/visual`) ou o tema visual
 * de uma edição específica do Eagles Awards (`GET /api/hall/visual?ano=2026`).
 */
export const GET = async ({ request, url, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.view', escopoDoHall(actor, 'hall.view'))) {
		return json({ erro: 'Você não tem acesso ao Hall da Fama.' }, { status: 403 });
	}
	const podeGerenciar = can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'));
	const pedidoAno = extrairAnoOpcional(url);
	if (!pedidoAno.ok) return pedidoAno.resposta;

	if (pedidoAno.ano !== null) {
		const lido = await lerVisualEdicao(banco, actor.teamId, pedidoAno.ano, {
			somentePublicada: !podeGerenciar
		});
		if (!lido.existe) {
			return json({ erro: 'Premiação não encontrada.' }, { status: 404 });
		}
		return json({
			ano: pedidoAno.ano,
			visual: lido.visual,
			visualEdicao: lido.visualEdicao,
			visualGlobal: lido.visualGlobal,
			fixo: lido.visualEdicao !== null,
			podeGerenciar
		});
	}

	const visual = await lerVisualHall(banco, actor.teamId);
	return json({
		visual,
		podeGerenciar
	});
};

/**
 * Salva o visual padrão global do Hall (`PUT /api/hall/visual`) ou fixa o tema visual
 * exclusivo de uma edição anual do Eagles Awards (`PUT /api/hall/visual?ano=2026`).
 */
export const PUT = async ({ request, url, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: SEM_PERMISSAO_GESTAO }, { status: 403 });
	}
	const pedidoAno = extrairAnoOpcional(url);
	if (!pedidoAno.ok) return pedidoAno.resposta;

	const lido = await lerCorpo(request, configVisualHallSchema);
	if (!lido.ok) return lido.resposta;

	if (pedidoAno.ano !== null) {
		const salvo = await salvarVisualEdicao(banco, actor.teamId, pedidoAno.ano, lido.dados);
		if (!salvo) return json({ erro: 'Premiação não encontrada.' }, { status: 404 });
		await audit(banco, {
			teamId: actor.teamId,
			actorPersonId: actor.personId,
			action: 'hall.visual_edicao_atualizado',
			entity: 'award_edition',
			entityId: salvo.id,
			after: {
				ano: pedidoAno.ano,
				preset: salvo.visual.preset,
				modo3d: salvo.visual.efeitos3d.modo
			},
			userAgent: request.headers.get('user-agent')
		});
		return json({ ano: pedidoAno.ano, visual: salvo.visual, fixo: true });
	}

	const visual = await salvarVisualHall(banco, actor.teamId, lido.dados, actor.personId);
	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'hall.visual_atualizado',
		entity: 'setting',
		entityId: actor.teamId,
		after: { preset: visual.preset, modo3d: visual.efeitos3d.modo },
		userAgent: request.headers.get('user-agent')
	});

	return json({ visual });
};

/**
 * Remove o tema visual fixo de uma edição (`DELETE /api/hall/visual?ano=2026`),
 * fazendo a edição voltar a herdar o padrão global do Hall da Fama.
 */
export const DELETE = async ({ request, url, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: SEM_PERMISSAO_GESTAO }, { status: 403 });
	}
	const pedidoAno = extrairAnoOpcional(url);
	if (!pedidoAno.ok) return pedidoAno.resposta;
	if (pedidoAno.ano === null) {
		return json({ erro: 'Informe o ano da edição para remover o tema próprio.' }, { status: 400 });
	}

	const limpo = await limparVisualEdicao(banco, actor.teamId, pedidoAno.ano);
	if (!limpo) return json({ erro: 'Premiação não encontrada.' }, { status: 404 });

	const visualGlobal = await lerVisualHall(banco, actor.teamId);
	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'hall.visual_edicao_removido',
		entity: 'award_edition',
		entityId: limpo.id,
		after: { ano: pedidoAno.ano },
		userAgent: request.headers.get('user-agent')
	});

	return json({ ok: true, ano: pedidoAno.ano, visual: visualGlobal, fixo: false });
};
