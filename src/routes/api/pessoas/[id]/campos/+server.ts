import { json } from '@sveltejs/kit';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { customFieldValue } from '$server/db/schema';
import { autenticarAtor, flagAtiva, isUuid } from '$lib/server/auth/middleware';
import { can, type Actor } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { alcancaAlvo, carregarAlvo, type Alvo } from '$server/pessoas/alvo';
import { MAIORIDADE, MENSAGEM_MENOR, idadeEm } from '$server/pessoas/menores';
import { consentimentosVigentes } from '$server/pessoas/consentimento';
import {
	FLAG_CAMPOS,
	calcularPendencias,
	campoParaApi,
	lerObrigatoriosPadrao,
	listarCampos,
	validarValorCampo,
	valoresDaPessoa
} from '$server/cadastro/campos';

/**
 * Campos personalizados de uma pessoa (Onda 3, flag `campos_personalizados`).
 *
 * GET — valores e pendências (campos obrigatórios vazios, padrão e extras).
 *       A própria pessoa, ou quem vê dados sensíveis dela (`person.view_sensitive`).
 * PUT — grava valores. A própria pessoa (e então os obrigatórios precisam
 *       estar preenchidos), ou quem edita a pessoa (`person.update` +
 *       `person.view_sensitive`, no alcance dela — sem barrar por pendência,
 *       porque o cadastro é progressivo).
 *
 * Os valores são dado cadastral: menor sem consentimento de
 * `dados_cadastrais` não guarda nenhum (RN-30).
 */

function podeLer(actor: Actor, alvo: Alvo): boolean {
	if (alvo.id === actor.personId) return can(actor, 'person.view', { personId: actor.personId });
	return can(actor, 'person.view_sensitive', { groupId: alvo.groupId, personId: alvo.id });
}

function podeEscrever(actor: Actor, alvo: Alvo): boolean {
	if (alvo.id === actor.personId) return can(actor, 'person.view', { personId: actor.personId });
	const ctx = { groupId: alvo.groupId, personId: alvo.id };
	return (
		can(actor, 'person.update', ctx) &&
		can(actor, 'person.view_sensitive', ctx) &&
		alcancaAlvo(actor, alvo)
	);
}

async function restritoMenor(banco: ReturnType<typeof db>, alvo: Alvo): Promise<boolean> {
	if (!alvo.birthDate || idadeEm(alvo.birthDate) >= MAIORIDADE) return false;
	return !(await consentimentosVigentes(banco, alvo.id, alvo.birthDate)).has('dados_cadastrais');
}

export const GET = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;
	if (!isUuid(params.id)) return json({ erro: 'Identificador inválido.' }, { status: 400 });

	const alvo = await carregarAlvo(banco, actor.teamId, params.id);
	if (!alvo) return json({ erro: 'Pessoa não encontrada.' }, { status: 404 });
	if (!podeLer(actor, alvo)) {
		return json({ erro: 'Sem permissão para ver o cadastro desta pessoa.' }, { status: 403 });
	}

	if (!(await flagAtiva(banco, actor.teamId, FLAG_CAMPOS))) {
		return json({ ativo: false, campos: [], pendencias: [], podeEditar: false, restrito: false });
	}

	const [campos, valores, obrigatoriosPadrao, restrito] = await Promise.all([
		listarCampos(banco, actor.teamId),
		valoresDaPessoa(banco, alvo.id),
		lerObrigatoriosPadrao(banco, actor.teamId),
		restritoMenor(banco, alvo)
	]);
	const perfil = alvo.perfil;

	const pendencias = calcularPendencias({
		obrigatoriosPadrao,
		valoresPadrao: {
			telefone: perfil?.phone,
			whatsapp: perfil?.whatsapp,
			email: perfil?.email,
			dataNascimento: alvo.birthDate,
			fotoUrl: perfil?.photoUrl,
			relacionamento: perfil?.relationshipStatus,
			irmaos: perfil?.siblings,
			vinculosFamiliares: perfil?.familyTies
		},
		campos,
		valores,
		restritoMenor: restrito
	});

	return json({
		ativo: true,
		restrito,
		podeEditar: podeEscrever(actor, alvo) && !restrito,
		obrigatoriosPadrao,
		campos: campos.map((c) => ({ ...campoParaApi(c), valor: valores.get(c.id) ?? null })),
		pendencias
	});
};

const putSchema = z
	.object({
		valores: z.record(z.string().uuid(), z.unknown())
	})
	.strict();

export const PUT = async ({ request, params, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;
	if (!isUuid(params.id)) return json({ erro: 'Identificador inválido.' }, { status: 400 });

	const alvo = await carregarAlvo(banco, actor.teamId, params.id);
	if (!alvo) return json({ erro: 'Pessoa não encontrada.' }, { status: 404 });
	if (!podeEscrever(actor, alvo)) {
		return json({ erro: 'Sem permissão para editar o cadastro desta pessoa.' }, { status: 403 });
	}
	if (!(await flagAtiva(banco, actor.teamId, FLAG_CAMPOS))) {
		return json({ erro: 'Campos personalizados estão desligados.' }, { status: 409 });
	}

	const parsed = putSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return json({ erro: 'Dados inválidos.' }, { status: 400 });

	const campos = await listarCampos(banco, actor.teamId);
	const porId = new Map(campos.map((c) => [c.id, c]));

	// Normaliza e valida tudo antes de gravar qualquer coisa.
	const normalizados = new Map<string, unknown>();
	for (const [fieldId, bruto] of Object.entries(parsed.data.valores)) {
		const def = porId.get(fieldId);
		if (!def)
			return json({ erro: 'Campo inexistente ou arquivado.', campo: fieldId }, { status: 400 });
		const r = validarValorCampo(def, bruto);
		if (!r.ok) return json({ erro: r.erro, campo: fieldId }, { status: 400 });
		normalizados.set(fieldId, r.valor);
	}

	const atuais = await valoresDaPessoa(banco, alvo.id);
	const finais = new Map(atuais);
	for (const [id, v] of normalizados) {
		if (v === null) finais.delete(id);
		else finais.set(id, v);
	}

	if ([...normalizados.values()].some((v) => v !== null) && (await restritoMenor(banco, alvo))) {
		return json({ erro: MENSAGEM_MENOR, campo: 'dataNascimento' }, { status: 400 });
	}

	// Autoatendimento: os obrigatórios precisam ficar preenchidos.
	if (alvo.id === actor.personId) {
		const faltando = campos.filter(
			(c) => c.required && (finais.get(c.id) === undefined || finais.get(c.id) === null)
		);
		if (faltando.length > 0) {
			return json(
				{
					erro: `Preencha os campos obrigatórios: ${faltando.map((c) => c.label).join(', ')}.`,
					campos: faltando.map((c) => c.id)
				},
				{ status: 400 }
			);
		}
	}

	const mudados = [...normalizados.entries()].filter(
		([id, v]) => JSON.stringify(atuais.get(id) ?? null) !== JSON.stringify(v)
	);
	if (mudados.length === 0) return json({ ok: true, alterado: false, mensagem: 'Nada mudou.' });

	const agora = new Date();
	await banco.transaction(async (tx) => {
		const apagar = mudados.filter(([, v]) => v === null).map(([id]) => id);
		if (apagar.length > 0) {
			await tx
				.delete(customFieldValue)
				.where(
					and(eq(customFieldValue.personId, alvo.id), inArray(customFieldValue.fieldId, apagar))
				);
		}
		for (const [fieldId, valor] of mudados) {
			if (valor === null) continue;
			await tx
				.insert(customFieldValue)
				.values({
					personId: alvo.id,
					fieldId,
					value: valor,
					updatedByPersonId: actor.personId,
					updatedAt: agora
				})
				.onConflictDoUpdate({
					target: [customFieldValue.personId, customFieldValue.fieldId],
					set: { value: valor, updatedByPersonId: actor.personId, updatedAt: agora }
				});
		}
	});

	// Auditoria: QUAIS campos mudaram, nunca o conteúdo (pode ser sensível).
	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'person.campos_atualizados',
		entity: 'person',
		entityId: alvo.id,
		after: { campos: mudados.map(([id]) => porId.get(id)!.key) },
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	return json({ ok: true, alterado: true, mensagem: 'Cadastro atualizado.' });
};
