import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { db } from '$server/db';
import { autenticarAtor, flagAtiva } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import {
	CAMPOS_PADRAO,
	FLAG_CAMPOS,
	ROTULO_TIPO_CAMPO,
	TIPOS_CAMPO,
	campoParaApi,
	ehCampoPadrao,
	lerObrigatoriosPadrao,
	listarCampos,
	salvarObrigatoriosPadrao
} from '$server/cadastro/campos';

/**
 * Configuração do cadastro (ESCOPO §11, §21) — Onda 3.
 *
 * GET — o que o formulário de perfil/ficha precisa: se o recurso está ligado,
 *       quais campos padrão são obrigatórios e os campos personalizados
 *       ativos. Quem tem `settings.manage` vê também os arquivados.
 * PUT — `settings.manage` + flag ligada: define os campos padrão obrigatórios.
 */

export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	const podeVer =
		can(actor, 'person.view') ||
		can(actor, 'person.view', { personId: actor.personId }) ||
		groupsWhere(actor, 'person.view').length > 0;
	if (!podeVer) return json({ erro: 'Sem permissão.' }, { status: 403 });

	const podeGerenciar = can(actor, 'settings.manage');
	const ativo = await flagAtiva(banco, actor.teamId, FLAG_CAMPOS);

	if (!ativo) {
		return json({
			ativo: false,
			podeGerenciar,
			camposPadrao: CAMPOS_PADRAO,
			obrigatoriosPadrao: [],
			tipos: TIPOS_CAMPO.map((t) => ({ key: t, rotulo: ROTULO_TIPO_CAMPO[t] })),
			campos: []
		});
	}

	const [obrigatoriosPadrao, campos] = await Promise.all([
		lerObrigatoriosPadrao(banco, actor.teamId),
		listarCampos(banco, actor.teamId, { incluirArquivados: podeGerenciar })
	]);

	return json({
		ativo: true,
		podeGerenciar,
		camposPadrao: CAMPOS_PADRAO,
		obrigatoriosPadrao,
		tipos: TIPOS_CAMPO.map((t) => ({ key: t, rotulo: ROTULO_TIPO_CAMPO[t] })),
		campos: campos.map(campoParaApi)
	});
};

const putSchema = z
	.object({
		obrigatoriosPadrao: z.array(z.string()).max(CAMPOS_PADRAO.length)
	})
	.strict();

export const PUT = async ({ request, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	if (!can(actor, 'settings.manage')) {
		return json({ erro: 'Só a liderança configura o cadastro.' }, { status: 403 });
	}
	if (!(await flagAtiva(banco, actor.teamId, FLAG_CAMPOS))) {
		return json(
			{ erro: 'Ligue "Campos personalizados do cadastro" nas funcionalidades antes.' },
			{ status: 409 }
		);
	}

	const parsed = putSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return json({ erro: 'Dados inválidos.' }, { status: 400 });

	const invalidos = parsed.data.obrigatoriosPadrao.filter((c) => !ehCampoPadrao(c));
	if (invalidos.length > 0) {
		return json({ erro: `Campo padrão desconhecido: ${invalidos.join(', ')}.` }, { status: 400 });
	}

	const antes = await lerObrigatoriosPadrao(banco, actor.teamId);
	const depois = parsed.data.obrigatoriosPadrao.filter(ehCampoPadrao);
	await salvarObrigatoriosPadrao(banco, actor.teamId, depois, actor.personId);

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'settings.alterada',
		entity: 'setting',
		before: { chave: 'cadastro.campos_obrigatorios', valor: antes },
		after: { chave: 'cadastro.campos_obrigatorios', valor: [...new Set(depois)] },
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	return json({ ok: true, obrigatoriosPadrao: [...new Set(depois)] });
};
