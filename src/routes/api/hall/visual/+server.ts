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
	lerVisualTrofeusAno,
	limparVisualEdicao,
	limparVisualTrofeusAno,
	listarVisuaisTrofeus,
	salvarVisualEdicao,
	salvarVisualHall,
	salvarVisualTrofeusAno
} from '$server/hall/visual';
import { configVisualHallSchema } from '$shared/hall/visual';

const SEM_PERMISSAO_GESTAO = 'Só líderes e conselheiros salvam o visual padrão para a equipe.';

type EscopoVisualApi = 'awards' | 'trofeus';

function extrairAnoOpcional(
	url: URL
): { ok: true; ano: number | null } | { ok: false; resposta: Response } {
	const bruto = url.searchParams.get('ano');
	if (bruto === null || bruto === '') return { ok: true, ano: null };
	const ano = lerAnoDaRota(bruto);
	if (ano === null)
		return { ok: false, resposta: json({ erro: 'Ano inválido.' }, { status: 400 }) };
	return { ok: true, ano };
}

function extrairEscopo(
	url: URL
): { ok: true; escopo: EscopoVisualApi | null } | { ok: false; resposta: Response } {
	const bruto = url.searchParams.get('escopo');
	if (bruto === null || bruto === '') return { ok: true, escopo: null };
	if (bruto === 'awards' || bruto === 'trofeus') return { ok: true, escopo: bruto };
	return { ok: false, resposta: json({ erro: 'Escopo visual inválido.' }, { status: 400 }) };
}

/**
 * Lê a configuração visual:
 * - Global: `GET /api/hall/visual`
 * - Mapa de troféus por ano: `GET /api/hall/visual?escopo=trofeus`
 * - Troféus de um ano: `GET /api/hall/visual?escopo=trofeus&ano=2026`
 * - Edição do Eagles Awards: `GET /api/hall/visual?ano=2026` (ou `?escopo=awards&ano=2026`)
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
	const pedidoEscopo = extrairEscopo(url);
	if (!pedidoEscopo.ok) return pedidoEscopo.resposta;

	if (pedidoEscopo.escopo === 'trofeus') {
		if (pedidoAno.ano !== null) {
			const lido = await lerVisualTrofeusAno(banco, actor.teamId, pedidoAno.ano);
			return json({
				escopo: 'trofeus',
				ano: pedidoAno.ano,
				visual: lido.visual,
				visualAno: lido.visualAno,
				visualGlobal: lido.visualGlobal,
				fixo: lido.visualAno !== null,
				podeGerenciar
			});
		}
		const [visuaisPorAno, visualGlobal] = await Promise.all([
			listarVisuaisTrofeus(banco, actor.teamId),
			lerVisualHall(banco, actor.teamId)
		]);
		return json({
			escopo: 'trofeus',
			visuaisPorAno,
			visual: visualGlobal,
			podeGerenciar
		});
	}

	if (pedidoAno.ano !== null) {
		const lido = await lerVisualEdicao(banco, actor.teamId, pedidoAno.ano, {
			somentePublicada: !podeGerenciar
		});
		if (!lido.existe) {
			return json({ erro: 'Premiação não encontrada.' }, { status: 404 });
		}
		return json({
			escopo: 'awards',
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
 * Salva o visual:
 * - Global: `PUT /api/hall/visual`
 * - Troféus de um ano: `PUT /api/hall/visual?escopo=trofeus&ano=2026`
 * - Edição do Eagles Awards: `PUT /api/hall/visual?ano=2026` (ou `?escopo=awards&ano=2026`)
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
	const pedidoEscopo = extrairEscopo(url);
	if (!pedidoEscopo.ok) return pedidoEscopo.resposta;

	const lido = await lerCorpo(request, configVisualHallSchema);
	if (!lido.ok) return lido.resposta;

	if (pedidoEscopo.escopo === 'trofeus') {
		if (pedidoAno.ano === null) {
			return json({ erro: 'Informe o ano para salvar o tema dos troféus.' }, { status: 400 });
		}
		const salvo = await salvarVisualTrofeusAno(
			banco,
			actor.teamId,
			pedidoAno.ano,
			lido.dados,
			actor.personId
		);
		await audit(banco, {
			teamId: actor.teamId,
			actorPersonId: actor.personId,
			action: 'hall.visual_trofeus_atualizado',
			entity: 'trophy_year_visual',
			entityId: salvo.id,
			after: {
				ano: pedidoAno.ano,
				preset: salvo.visual.preset,
				modo3d: salvo.visual.efeitos3d.modo
			},
			userAgent: request.headers.get('user-agent')
		});
		return json({ escopo: 'trofeus', ano: pedidoAno.ano, visual: salvo.visual, fixo: true });
	}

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
		return json({ escopo: 'awards', ano: pedidoAno.ano, visual: salvo.visual, fixo: true });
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
 * Remove o tema visual fixo de um ano (`DELETE /api/hall/visual?ano=2026` para Awards ou
 * `DELETE /api/hall/visual?escopo=trofeus&ano=2026` para Troféus), voltando a aderir ao global.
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
	const pedidoEscopo = extrairEscopo(url);
	if (!pedidoEscopo.ok) return pedidoEscopo.resposta;
	if (pedidoAno.ano === null) {
		return json({ erro: 'Informe o ano para remover o tema próprio.' }, { status: 400 });
	}

	if (pedidoEscopo.escopo === 'trofeus') {
		const removido = await limparVisualTrofeusAno(banco, actor.teamId, pedidoAno.ano);
		const visualGlobal = await lerVisualHall(banco, actor.teamId);
		if (removido) {
			await audit(banco, {
				teamId: actor.teamId,
				actorPersonId: actor.personId,
				action: 'hall.visual_trofeus_removido',
				entity: 'trophy_year_visual',
				entityId: removido.id,
				after: { ano: pedidoAno.ano },
				userAgent: request.headers.get('user-agent')
			});
		}
		return json({
			ok: true,
			escopo: 'trofeus',
			ano: pedidoAno.ano,
			visual: visualGlobal,
			fixo: false
		});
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

	return json({
		ok: true,
		escopo: 'awards',
		ano: pedidoAno.ano,
		visual: visualGlobal,
		fixo: false
	});
};
