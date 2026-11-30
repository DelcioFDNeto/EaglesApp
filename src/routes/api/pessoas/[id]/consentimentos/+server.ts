import { json } from '@sveltejs/kit';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { consent, fileAsset, person } from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can, type Actor } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { naoEhMaster } from '$server/lideranca/regras';
import { alcancaAlvo, carregarAlvo, type Alvo } from '$server/pessoas/alvo';
import { MAIORIDADE, idadeEm } from '$server/pessoas/menores';
import {
	ROTULO_CONSENTIMENTO,
	TIPOS_CONSENTIMENTO,
	estadoDosConsentimentos,
	historicoDeConsentimento,
	removerDadosCobertos
} from '$server/pessoas/consentimento';

/**
 * Consentimento LGPD de uma pessoa (ADR 0003, RN-30 a RN-35) — Onda 3.
 *
 * GET  — estado vigente por tipo, histórico e o alerta da RN-35 (fez 18 anos
 *        com consentimento parental: recolher com o próprio titular).
 *        A própria pessoa, ou quem vê dados sensíveis dela.
 * POST — `{ tipo, acao: 'conceder' | 'revogar', ... }`.
 *        Conceder: quem edita a pessoa (`person.update` + `person.view_sensitive`,
 *        no alcance dela); um adulto também pode conceder o próprio. De menor,
 *        só o responsável concede — nome dele é obrigatório.
 *        Revogar: quem pode conceder, ou a própria pessoa. A revogação REMOVE
 *        os dados cobertos na mesma transação (RN-34).
 */

function ehMenor(alvo: Alvo): boolean {
	return alvo.birthDate !== null && idadeEm(alvo.birthDate) < MAIORIDADE;
}

function podeVer(actor: Actor, alvo: Alvo): boolean {
	if (alvo.id === actor.personId) return can(actor, 'person.view', { personId: actor.personId });
	return can(actor, 'person.view_sensitive', { groupId: alvo.groupId, personId: alvo.id });
}

function podeGerir(actor: Actor, alvo: Alvo): boolean {
	const ctx = { groupId: alvo.groupId, personId: alvo.id };
	return (
		alvo.id !== actor.personId &&
		can(actor, 'person.update', ctx) &&
		can(actor, 'person.view_sensitive', ctx) &&
		alcancaAlvo(actor, alvo)
	);
}

function proprio(actor: Actor, alvo: Alvo): boolean {
	return alvo.id === actor.personId && can(actor, 'person.view', { personId: actor.personId });
}

export const GET = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;
	if (!isUuid(params.id)) return json({ erro: 'Identificador inválido.' }, { status: 400 });

	const alvo = await carregarAlvo(banco, actor.teamId, params.id);
	if (!alvo) return json({ erro: 'Pessoa não encontrada.' }, { status: 404 });
	if (!podeVer(actor, alvo)) {
		return json({ erro: 'Sem permissão para ver os consentimentos.' }, { status: 403 });
	}

	const historico = await historicoDeConsentimento(banco, alvo.id);
	const estados = estadoDosConsentimentos(historico, alvo.birthDate);

	const autores = [...new Set(historico.map((h) => h.collectedByPersonId))];
	const nomes = new Map(
		autores.length === 0
			? []
			: (
					await banco
						.select({ id: person.id, nome: person.fullName })
						.from(person)
						.where(and(inArray(person.id, autores), naoEhMaster(person.id)))
				).map((p) => [p.id, p.nome])
	);

	const menor = ehMenor(alvo);
	const gere = podeGerir(actor, alvo);
	const eu = proprio(actor, alvo);

	const linha = (h: (typeof historico)[number]) => ({
		id: h.id,
		tipo: h.kind,
		rotulo: ROTULO_CONSENTIMENTO[h.kind as keyof typeof ROTULO_CONSENTIMENTO] ?? h.kind,
		acao: h.action,
		concedidoPor: h.grantedBy,
		responsavelNome: h.guardianName,
		responsavelParentesco: h.guardianRelation,
		evidenciaUrl: h.evidenceFileId ? `/api/arquivos/${h.evidenceFileId}` : null,
		observacao: h.notes,
		registradoPor: nomes.get(h.collectedByPersonId) ?? null,
		em: h.occurredAt
	});

	return json({
		pessoa: {
			id: alvo.id,
			nome: alvo.nome,
			ehMenor: alvo.birthDate === null ? null : menor,
			idade: alvo.birthDate ? idadeEm(alvo.birthDate) : null
		},
		estados: estados.map((e) => ({
			tipo: e.kind,
			rotulo: ROTULO_CONSENTIMENTO[e.kind],
			vigente: e.vigente,
			recoletar: e.recoletar,
			ultimo: e.ultimo ? linha(e.ultimo) : null
		})),
		recoletarComTitular: estados.some((e) => e.recoletar),
		historico: historico.map(linha),
		permissoes: {
			// Menor: só o responsável concede, registrado por quem cuida da pessoa.
			podeConceder: gere || (eu && !menor && alvo.birthDate !== null),
			podeRevogar: gere || eu,
			exigeResponsavel: menor
		}
	});
};

const textoOpcional = (max: number) =>
	z
		.string()
		.trim()
		.max(max)
		.nullable()
		.optional()
		.transform((v) => v || null);

const postSchema = z
	.object({
		tipo: z.enum(TIPOS_CONSENTIMENTO),
		acao: z.enum(['conceder', 'revogar']),
		responsavelNome: textoOpcional(120),
		responsavelParentesco: textoOpcional(60),
		evidenciaArquivoId: z.string().uuid().nullable().optional(),
		observacao: textoOpcional(500)
	})
	.strict();

export const POST = async ({ request, params, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;
	if (!isUuid(params.id)) return json({ erro: 'Identificador inválido.' }, { status: 400 });

	const parsed = postSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		const issue = parsed.error.issues[0];
		return json(
			{ erro: issue?.message ?? 'Dados inválidos.', campo: issue?.path[0] ?? null },
			{ status: 400 }
		);
	}
	const dados = parsed.data;

	const alvo = await carregarAlvo(banco, actor.teamId, params.id);
	if (!alvo) return json({ erro: 'Pessoa não encontrada.' }, { status: 404 });
	if (!podeVer(actor, alvo)) return json({ erro: 'Pessoa não encontrada.' }, { status: 404 });

	const menor = ehMenor(alvo);
	const gere = podeGerir(actor, alvo);
	const eu = proprio(actor, alvo);

	if (dados.acao === 'conceder') {
		if (!gere && !(eu && !menor && alvo.birthDate !== null)) {
			return json(
				{
					erro: menor
						? 'O consentimento de quem tem 16 ou 17 anos é dado pelo responsável e registrado por um conselheiro ou líder.'
						: 'Sem permissão para registrar consentimento desta pessoa.'
				},
				{ status: 403 }
			);
		}
		// Sem nascimento não se sabe quem consente (ADR 0003: idade desconhecida
		// é regime restrito), então o registro espera a data.
		if (alvo.birthDate === null) {
			return json(
				{
					erro: 'Informe a data de nascimento antes: ela define quem dá o consentimento.',
					campo: 'dataNascimento'
				},
				{ status: 400 }
			);
		}
		if (menor && !dados.responsavelNome) {
			return json(
				{
					erro: 'Informe o nome do responsável que deu o consentimento.',
					campo: 'responsavelNome'
				},
				{ status: 400 }
			);
		}
	} else if (!gere && !eu) {
		return json(
			{ erro: 'Sem permissão para revogar consentimento desta pessoa.' },
			{ status: 403 }
		);
	}

	if (dados.evidenciaArquivoId) {
		const [arquivo] = await banco
			.select({ id: fileAsset.id })
			.from(fileAsset)
			.where(
				and(
					eq(fileAsset.id, dados.evidenciaArquivoId),
					eq(fileAsset.teamId, actor.teamId),
					eq(fileAsset.scope, 'consentimento')
				)
			)
			.limit(1);
		if (!arquivo) {
			return json(
				{ erro: 'Evidência não encontrada. Envie o termo como arquivo de consentimento.' },
				{ status: 400 }
			);
		}
	}

	const historico = await historicoDeConsentimento(banco, alvo.id);
	const estado = estadoDosConsentimentos(historico, alvo.birthDate).find(
		(e) => e.kind === dados.tipo
	)!;

	if (dados.acao === 'conceder' && estado.vigente) {
		return json({ ok: true, alterado: false, mensagem: 'Este consentimento já está vigente.' });
	}
	// Revogar o que nunca foi concedido não grava nada; mas um consentimento
	// parental vencido (RN-35) ainda pode ser revogado para limpar os dados.
	if (dados.acao === 'revogar' && estado.ultimo?.action !== 'concedido') {
		return json({
			ok: true,
			alterado: false,
			mensagem: 'Não há consentimento vigente para revogar.'
		});
	}

	const grantedBy = menor ? 'responsavel' : 'titular';
	const resultado = await banco.transaction(async (tx) => {
		const [linha] = await tx
			.insert(consent)
			.values({
				teamId: actor.teamId,
				personId: alvo.id,
				kind: dados.tipo,
				action: dados.acao === 'conceder' ? 'concedido' : 'revogado',
				grantedBy: dados.acao === 'conceder' ? grantedBy : (estado.ultimo?.grantedBy ?? grantedBy),
				guardianName: dados.acao === 'conceder' && menor ? dados.responsavelNome : null,
				guardianRelation: dados.acao === 'conceder' && menor ? dados.responsavelParentesco : null,
				evidenceFileId: dados.evidenciaArquivoId ?? null,
				notes: dados.observacao,
				collectedByPersonId: actor.personId
			})
			.returning({ id: consent.id });

		const removidos =
			dados.acao === 'revogar'
				? await removerDadosCobertos(tx, { personId: alvo.id, kind: dados.tipo, menor })
				: null;
		return { id: linha!.id, removidos };
	});

	// Auditoria sem conteúdo pessoal: tipo, quem consentiu e o que foi removido.
	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: dados.acao === 'conceder' ? 'consent.concedido' : 'consent.revogado',
		entity: 'consent',
		entityId: resultado.id,
		after: {
			personId: alvo.id,
			tipo: dados.tipo,
			concedidoPor: grantedBy,
			comEvidencia: Boolean(dados.evidenciaArquivoId),
			...(resultado.removidos && { removidos: resultado.removidos })
		},
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	return json(
		{
			ok: true,
			alterado: true,
			removidos: resultado.removidos,
			mensagem:
				dados.acao === 'conceder'
					? `Consentimento registrado: ${ROTULO_CONSENTIMENTO[dados.tipo]}.`
					: `Consentimento revogado e dados removidos: ${ROTULO_CONSENTIMENTO[dados.tipo]}.`
		},
		{ status: dados.acao === 'conceder' ? 201 : 200 }
	);
};
