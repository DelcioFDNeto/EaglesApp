import { json } from '@sveltejs/kit';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import {
	conquista,
	fileAsset,
	groupMember,
	person,
	personAttribute,
	personProfile,
	personStatusHistory,
	userAccount
} from '$server/db/schema';
import { autenticarAtor, flagAtiva } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { naoEhMaster } from '$server/lideranca/regras';
import { audit } from '$server/audit/log';
import {
	CAMPOS_RESTRITOS_MENOR,
	MAIORIDADE,
	MENSAGEM_DATA_MENOR,
	idadeEm,
	validarIdade
} from '$server/pessoas/menores';
import { consentimentosVigentes } from '$server/pessoas/consentimento';
import { FLAG_CAMPOS, calcularPendencias, lerObrigatoriosPadrao } from '$server/cadastro/campos';
import { buscarEdicaoOutside, resolverEntradaEquipe } from '$server/cadastro/outside';
import { apagarFotosSemUso } from '$server/arquivos/fotos';
import { cargosDaPessoa } from '$server/pessoas/cargos';
import { ondeServiu } from '$server/responsabilidades/servico';
import { seloDaPessoa } from '$server/hall/selo';
import { ehUrlFotoValida } from '$server/arquivos/validacao';
import {
	atributosBasicosSchema,
	pesoParaDecimos,
	serializarAtributos
} from '$server/draft/atributos';

const atualizarPerfilSchema = z.object({
	nome: z.string().trim().min(1).max(200).optional(),
	telefone: z.string().trim().max(40).optional().nullable(),
	whatsapp: z.string().trim().max(40).optional().nullable(),
	email: z
		.union([z.string().trim().email(), z.literal('')])
		.optional()
		.nullable(),
	dataNascimento: z.string().trim().optional().nullable(),
	fotoUrl: z
		.string()
		.trim()
		.refine(ehUrlFotoValida, {
			message: 'URL da foto inválida. Informe um endereço http(s) ou envie uma imagem.'
		})
		.optional()
		.nullable(),
	relacionamento: z.string().trim().max(80).optional().nullable(),
	irmaos: z.string().trim().max(250).optional().nullable(),
	vinculosFamiliares: z.string().trim().max(500).optional().nullable(),
	apelido: z.string().trim().max(80).optional().nullable(),
	// O estágio na jornada não muda aqui: é de líder/conselheiro, com histórico
	// (POST /api/pessoas/[id]/estagio). Aceito e ignorado, por compatibilidade.
	status: z.string().optional(),
	observacoes: z.string().trim().max(1000).optional().nullable(),
	entradaAno: z.number().int().optional().nullable(),
	entradaOutsideId: z.string().uuid('Escolha uma edição do Outside válida.').optional().nullable(),
	aindaSemOutside: z.boolean().optional().nullable(),
	// Dados complementares do perfil de atributos (notas 0–10 continuam restritas à liderança/conselheiros).
	...atributosBasicosSchema.shape
});

function vazioParaNull(v: string | null | undefined): string | null {
	if (v == null) return null;
	const limpo = v.trim();
	return limpo.length > 0 ? limpo : null;
}

/**
 * Retorna o perfil completo da pessoa autenticada e seu histórico de status.
 */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const [vinculoProprio] = await banco
		.select({ groupId: groupMember.groupId })
		.from(groupMember)
		.where(eq(groupMember.personId, actor.personId))
		.limit(1);
	const contextoProprio = { groupId: vinculoProprio?.groupId ?? null, personId: actor.personId };
	if (!can(actor, 'person.view', contextoProprio)) {
		return json({ erro: 'Sem permissão para ver este perfil.' }, { status: 403 });
	}

	const [pessoa] = await banco
		.select({
			id: person.id,
			fullName: person.fullName,
			birthDate: person.birthDate,
			createdAt: person.createdAt
		})
		.from(person)
		.where(eq(person.id, actor.personId))
		.limit(1);

	if (!pessoa) {
		return json({ erro: 'Pessoa não encontrada.' }, { status: 404 });
	}

	const [[perfil], [linhaAtributo], historico, premio, cargos, servicos, conquistas] =
		await Promise.all([
			banco.select().from(personProfile).where(eq(personProfile.personId, actor.personId)).limit(1),
			banco
				.select()
				.from(personAttribute)
				.where(eq(personAttribute.personId, actor.personId))
				.limit(1),
			banco
				.select()
				.from(personStatusHistory)
				.where(eq(personStatusHistory.personId, actor.personId))
				.orderBy(desc(personStatusHistory.occurredAt))
				.limit(30),
			// O selo do cartão: o prêmio mais recente no Eagles Awards (Hall da Fama).
			seloDaPessoa(banco, actor.teamId, actor.personId),
			cargosDaPessoa(banco, actor.personId),
			ondeServiu(banco, actor),
			banco
				.select({ chave: conquista.chave, em: conquista.conquistadaEm })
				.from(conquista)
				.where(eq(conquista.personId, actor.personId))
		]);

	let avaliadoPorNome: string | null = null;
	if (linhaAtributo?.evaluatedByPersonId) {
		const [autor] = await banco
			.select({ nome: person.fullName })
			.from(person)
			.where(and(eq(person.id, linhaAtributo.evaluatedByPersonId), naoEhMaster(person.id)))
			.limit(1);
		avaliadoPorNome = autor?.nome ?? null;
	}
	const edicaoEntrada = perfil?.entradaOutsideId
		? await buscarEdicaoOutside(banco, actor.teamId, perfil.entradaOutsideId)
		: null;

	return json({
		id: pessoa.id,
		nome: pessoa.fullName,
		dataNascimento: pessoa.birthDate,
		criadoEm: pessoa.createdAt,
		podeAlterarStatus: false,
		podeAvaliarAtributos: can(actor, 'person.update', contextoProprio),
		atributos: serializarAtributos(linhaAtributo, avaliadoPorNome),
		premio,
		cargos,
		ondeServiu: servicos,
		conquistas,
		perfil: perfil
			? {
					telefone: perfil.phone,
					whatsapp: perfil.whatsapp,
					email: perfil.email,
					// A data que vale é a de `person` (ADR 0003).
					dataNascimento: pessoa.birthDate ?? perfil.birthDate,
					fotoUrl: perfil.photoUrl,
					relacionamento: perfil.relationshipStatus,
					irmaos: perfil.siblings,
					vinculosFamiliares: perfil.familyTies,
					status: perfil.status,
					dataEntrada: perfil.joinedAt,
					frequencia: perfil.frequency,
					apelido: perfil.apelido,
					observacoes: perfil.notes,
					bairro: perfil.bairro,
					cidade: perfil.cidade,
					uf: perfil.uf,
					talentos: perfil.talentos ?? [],
					entradaAno: perfil.entradaAno,
					entradaOutsideId: perfil.entradaOutsideId,
					entradaOutsideNome: edicaoEntrada?.name ?? null,
					aindaSemOutside: perfil.aindaSemOutside
				}
			: null,
		historico: historico.map((h) => ({
			id: h.id,
			deStatus: h.fromStatus,
			paraStatus: h.toStatus,
			motivo: h.reason,
			mudadoPor: h.changedByPersonId,
			eventoId: h.eventId,
			grupoId: h.groupId,
			ocorridoEm: h.occurredAt
		}))
	});
};

/**
 * Atualiza o perfil da pessoa autenticada (cadastro progressivo).
 * Mudança de status só é permitida a quem tem `person.update` global (RN-04).
 */
export const PUT = async ({ request, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const [vinculoProprio] = await banco
		.select({ groupId: groupMember.groupId })
		.from(groupMember)
		.where(eq(groupMember.personId, actor.personId))
		.limit(1);
	const contextoProprio = { groupId: vinculoProprio?.groupId ?? null, personId: actor.personId };
	if (!can(actor, 'person.view', contextoProprio)) {
		return json({ erro: 'Sem permissão para editar este perfil.' }, { status: 403 });
	}

	let corpo: unknown;
	try {
		corpo = await request.json();
	} catch {
		return json({ erro: 'Corpo da requisição inválido.' }, { status: 400 });
	}

	const resultado = atualizarPerfilSchema.safeParse(corpo);
	if (!resultado.success) {
		return json(
			{ erro: 'Dados inválidos.', detalhes: resultado.error.flatten().fieldErrors },
			{ status: 400 }
		);
	}

	const dados = resultado.data;

	const [[perfilExistente], [eu], [attrExistente]] = await Promise.all([
		banco.select().from(personProfile).where(eq(personProfile.personId, actor.personId)).limit(1),
		banco
			.select({ birthDate: person.birthDate })
			.from(person)
			.where(eq(person.id, actor.personId))
			.limit(1),
		banco
			.select()
			.from(personAttribute)
			.where(eq(personAttribute.personId, actor.personId))
			.limit(1)
	]);

	const enviouAtributoBasico =
		dados.alturaCm !== undefined ||
		dados.pesoKg !== undefined ||
		dados.lateralidade !== undefined ||
		dados.tamanhoCamiseta !== undefined ||
		dados.pontosFortes !== undefined;

	const attrParaSalvar = {
		heightCm: dados.alturaCm !== undefined ? dados.alturaCm : (attrExistente?.heightCm ?? null),
		weightTenthsKg:
			dados.pesoKg !== undefined
				? pesoParaDecimos(dados.pesoKg)
				: (attrExistente?.weightTenthsKg ?? null),
		dominantSide:
			dados.lateralidade !== undefined ? dados.lateralidade : (attrExistente?.dominantSide ?? null),
		shirtSize:
			dados.tamanhoCamiseta !== undefined
				? dados.tamanhoCamiseta
				: (attrExistente?.shirtSize ?? null),
		strengths:
			dados.pontosFortes !== undefined ? dados.pontosFortes : (attrExistente?.strengths ?? null)
	};

	const valor = <T>(novo: string | null | undefined, atual: T | null | undefined) =>
		novo !== undefined ? vazioParaNull(novo) : (atual ?? null);

	// A data que vale é a de `person` (ADR 0003); o perfil guarda uma cópia.
	const nascimentoAtual = eu?.birthDate ?? perfilExistente?.birthDate ?? null;

	const enviouEntrada =
		dados.entradaAno !== undefined ||
		dados.entradaOutsideId !== undefined ||
		dados.aindaSemOutside !== undefined;
	let entradaParaSalvar = {
		entradaAno: perfilExistente?.entradaAno ?? null,
		entradaOutsideId: perfilExistente?.entradaOutsideId ?? null,
		aindaSemOutside: perfilExistente?.aindaSemOutside ?? null
	};
	if (enviouEntrada) {
		const resolvida = await resolverEntradaEquipe(
			banco,
			actor.teamId,
			{
				entradaAno: dados.entradaAno,
				entradaOutsideId: dados.entradaOutsideId,
				aindaSemOutside: dados.aindaSemOutside
			},
			{ outsideAtualId: perfilExistente?.entradaOutsideId ?? null }
		);
		if (!resolvida.ok) {
			return json(
				{
					erro: resolvida.erro,
					campo: resolvida.campo,
					detalhes: { [resolvida.campo]: [resolvida.erro] }
				},
				{ status: 400 }
			);
		}
		entradaParaSalvar = {
			entradaAno: resolvida.valor.entradaAno,
			entradaOutsideId: resolvida.valor.entradaOutsideId,
			aindaSemOutside: resolvida.valor.aindaSemOutside
		};
	}

	const perfilParaSalvar = {
		personId: actor.personId,
		phone: valor(dados.telefone, perfilExistente?.phone),
		whatsapp: valor(dados.whatsapp, perfilExistente?.whatsapp),
		email: valor(dados.email, perfilExistente?.email),
		birthDate: valor(dados.dataNascimento, nascimentoAtual),
		photoUrl: valor(dados.fotoUrl, perfilExistente?.photoUrl),
		relationshipStatus: valor(dados.relacionamento, perfilExistente?.relationshipStatus),
		siblings: valor(dados.irmaos, perfilExistente?.siblings),
		familyTies: valor(dados.vinculosFamiliares, perfilExistente?.familyTies),
		notes: valor(dados.observacoes, perfilExistente?.notes),
		apelido: valor(dados.apelido, perfilExistente?.apelido),
		entradaAno: entradaParaSalvar.entradaAno,
		entradaOutsideId: entradaParaSalvar.entradaOutsideId,
		aindaSemOutside: entradaParaSalvar.aindaSemOutside,
		updatedAt: new Date()
	};

	const mudaNascimento = perfilParaSalvar.birthDate !== nascimentoAtual;
	if (mudaNascimento && nascimentoAtual !== null && idadeEm(nascimentoAtual) < MAIORIDADE) {
		return json(
			{ erro: MENSAGEM_DATA_MENOR, detalhes: { dataNascimento: [MENSAGEM_DATA_MENOR] } },
			{ status: 403 }
		);
	}

	// Regra de idade (ADR 0003). Quem está logado tem conta com contato, então
	// um menor sem consentimento do responsável não passa daqui.
	const [conta] = await banco
		.select({ email: userAccount.email, phone: userAccount.phone })
		.from(userAccount)
		.where(eq(userAccount.personId, actor.personId))
		.limit(1);
	const restritos = {
		telefone: perfilParaSalvar.phone,
		whatsapp: perfilParaSalvar.whatsapp,
		email: perfilParaSalvar.email,
		observacoes: perfilParaSalvar.notes,
		relacionamento: perfilParaSalvar.relationshipStatus,
		irmaos: perfilParaSalvar.siblings,
		vinculosFamiliares: perfilParaSalvar.familyTies
	};
	const restritosLista: string[] = CAMPOS_RESTRITOS_MENOR.filter((c) => restritos[c] !== null);
	if (perfilParaSalvar.photoUrl !== null) {
		restritosLista.push('foto');
	}
	if (Object.values(attrParaSalvar).some((v) => v !== null)) {
		restritosLista.push('atributos');
	}
	if (
		perfilParaSalvar.entradaAno !== null ||
		perfilParaSalvar.entradaOutsideId !== null ||
		perfilParaSalvar.aindaSemOutside === true
	) {
		restritosLista.push('entradaEquipe');
	}
	const consentimentos = await consentimentosVigentes(
		banco,
		actor.personId,
		perfilParaSalvar.birthDate
	);
	const erroIdade = validarIdade(
		perfilParaSalvar.birthDate,
		restritosLista,
		Boolean(conta?.email || conta?.phone),
		new Date(),
		consentimentos
	);
	if (erroIdade) {
		return json({ erro: erroIdade, detalhes: { dataNascimento: [erroIdade] } }, { status: 400 });
	}

	// Campos padrão obrigatórios (Onda 3, flag `campos_personalizados`). Só no
	// autoatendimento: quem cadastra outra pessoa vê pendências, não é barrado.
	if (await flagAtiva(banco, actor.teamId, FLAG_CAMPOS)) {
		const nascimento = perfilParaSalvar.birthDate;
		const pendencias = calcularPendencias({
			obrigatoriosPadrao: await lerObrigatoriosPadrao(banco, actor.teamId),
			valoresPadrao: {
				telefone: perfilParaSalvar.phone,
				whatsapp: perfilParaSalvar.whatsapp,
				email: perfilParaSalvar.email,
				dataNascimento: nascimento,
				fotoUrl: perfilParaSalvar.photoUrl,
				relacionamento: perfilParaSalvar.relationshipStatus,
				irmaos: perfilParaSalvar.siblings,
				vinculosFamiliares: perfilParaSalvar.familyTies
			},
			campos: [],
			valores: new Map(),
			restritoMenor:
				nascimento !== null &&
				idadeEm(nascimento) < MAIORIDADE &&
				!consentimentos.has('dados_cadastrais')
		});
		if (pendencias.length > 0) {
			return json(
				{
					erro: `Preencha os campos obrigatórios: ${pendencias.map((p) => p.rotulo).join(', ')}.`,
					detalhes: Object.fromEntries(pendencias.map((p) => [p.campo, ['Campo obrigatório.']]))
				},
				{ status: 400 }
			);
		}
	}

	await banco.transaction(async (tx) => {
		if (dados.nome !== undefined || dados.dataNascimento !== undefined) {
			await tx
				.update(person)
				.set({
					...(dados.nome !== undefined && { fullName: dados.nome }),
					...(dados.dataNascimento !== undefined && { birthDate: perfilParaSalvar.birthDate }),
					updatedAt: new Date()
				})
				.where(eq(person.id, actor.personId));
		}

		if (perfilExistente) {
			await tx
				.update(personProfile)
				.set(perfilParaSalvar)
				.where(eq(personProfile.personId, actor.personId));
		} else {
			await tx.insert(personProfile).values(perfilParaSalvar);
		}

		// Foto trocada ou removida não fica guardada.
		if (perfilParaSalvar.photoUrl !== (perfilExistente?.photoUrl ?? null)) {
			await apagarFotosSemUso(tx, eq(fileAsset.ownerPersonId, actor.personId));
		}

		if (enviouAtributoBasico) {
			const agora = new Date();
			if (attrExistente) {
				await tx
					.update(personAttribute)
					.set({ ...attrParaSalvar, updatedAt: agora })
					.where(eq(personAttribute.id, attrExistente.id));
			} else {
				await tx.insert(personAttribute).values({
					personId: actor.personId,
					...attrParaSalvar,
					updatedAt: agora
				});
			}
		}
	});

	if (mudaNascimento) {
		await audit(banco, {
			teamId: actor.teamId,
			actorPersonId: actor.personId,
			action: 'person.atualizada',
			entity: 'person',
			entityId: actor.personId,
			after: { campos: ['dataNascimento'] },
			ip: getClientAddress(),
			userAgent: request.headers.get('user-agent')
		});
	}

	return json({ ok: true, mensagem: 'Perfil atualizado com sucesso.' });
};
