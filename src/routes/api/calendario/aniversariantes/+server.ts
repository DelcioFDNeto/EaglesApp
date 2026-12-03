import { json } from '@sveltejs/kit';
import { and, eq, isNotNull, isNull, or } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { group, groupMember, person, personProfile, userAccount } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { naoEhMaster } from '$server/lideranca/regras';
import { MAIORIDADE, idadeEm } from '$shared/idade';

const FUSO_BR = 'America/Sao_Paulo';

const parametrosSchema = z
	.object({
		mes: z
			.string()
			.regex(/^\d{1,2}$/)
			.optional()
			.transform((v) => (v ? Number(v) : undefined)),
		ano: z
			.string()
			.regex(/^\d{4}$/)
			.optional()
			.transform((v) => (v ? Number(v) : undefined)),
		dia: z
			.string()
			.regex(/^\d{1,2}$/)
			.optional()
			.transform((v) => (v ? Number(v) : undefined))
	})
	.strict();

function parseDataIso(
	valor: string | null | undefined
): { ano: number; mes: number; dia: number } | null {
	if (!valor) return null;
	const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor.trim());
	if (!match) return null;
	const ano = Number(match[1]);
	const mes = Number(match[2]);
	const dia = Number(match[3]);
	if (!ano || mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
	return { ano, mes, dia };
}

function hojeSaoPaulo(): { ano: number; mes: number; dia: number } {
	const iso = new Intl.DateTimeFormat('en-CA', {
		timeZone: FUSO_BR,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(new Date());
	const [ano, mes, dia] = iso.split('-').map(Number) as [number, number, number];
	return { ano, mes, dia };
}

/**
 * Lista aniversariantes ativos da equipe em um mês (ou dia específico).
 *
 * Query params:
 *   - mes: 1-12 (padrão: mês atual em America/Sao_Paulo)
 *   - ano: AAAA (padrão: ano atual em America/Sao_Paulo)
 *   - dia: 1-31 (se informado, filtra apenas esse dia do mês)
 *
 * Respeita RBAC e LGPD por pessoa: dados sensíveis (`contato`, `dataNascimento`
 * completa e `idade`) só são expostos com `person.view_sensitive` no escopo da
 * pessoa ou para a própria pessoa autenticada.
 */
export const GET = async ({ request, url, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const podeVer =
		can(actor, 'person.view', { personId: actor.personId }) ||
		groupsWhere(actor, 'person.view').length > 0;
	if (!podeVer) {
		return json({ erro: 'Sem permissão para ver pessoas da equipe.' }, { status: 403 });
	}

	const params = parametrosSchema.safeParse(Object.fromEntries(url.searchParams));
	if (!params.success) {
		const issue = params.error.issues[0];
		return json(
			{ erro: issue?.message ?? 'Parâmetros inválidos.', campo: issue?.path[0] ?? null },
			{ status: 400 }
		);
	}

	const { mes, ano, dia } = params.data;
	const hoje = hojeSaoPaulo();
	const mesAlvo = mes ?? hoje.mes;
	const anoAlvo = ano ?? hoje.ano;

	if (mesAlvo < 1 || mesAlvo > 12) {
		return json({ erro: 'Mês inválido (1-12).' }, { status: 400 });
	}
	if (dia !== undefined && (dia < 1 || dia > 31)) {
		return json({ erro: 'Dia inválido (1-31).' }, { status: 400 });
	}

	// Carrega pessoas ativas da equipe com data de nascimento em `person` ou `person_profile`.
	const linhas = await banco
		.select({
			id: person.id,
			fullName: person.fullName,
			personBirthDate: person.birthDate,
			profileBirthDate: personProfile.birthDate,
			photoUrl: personProfile.photoUrl,
			apelido: personProfile.apelido,
			status: personProfile.status,
			profileEmail: personProfile.email,
			profilePhone: personProfile.phone,
			profileWhatsapp: personProfile.whatsapp,
			groupId: groupMember.groupId,
			grupoNome: group.name,
			accountEmail: userAccount.email,
			accountPhone: userAccount.phone,
			disabledAt: userAccount.disabledAt
		})
		.from(person)
		.leftJoin(personProfile, eq(personProfile.personId, person.id))
		.leftJoin(groupMember, eq(groupMember.personId, person.id))
		.leftJoin(group, eq(group.id, groupMember.groupId))
		.leftJoin(userAccount, eq(userAccount.personId, person.id))
		.where(
			and(
				eq(person.teamId, actor.teamId),
				isNull(person.deletedAt),
				or(isNotNull(person.birthDate), isNotNull(personProfile.birthDate)),
				naoEhMaster(person.id)
			)
		);

	// Deduplica por pessoa (caso haja múltiplos vínculos) e ignora contas desativadas.
	const unicas = new Map<string, (typeof linhas)[number]>();
	for (const linha of linhas) {
		if (linha.disabledAt !== null) continue;
		if (!unicas.has(linha.id)) {
			unicas.set(linha.id, linha);
		}
	}

	const aniversariantes = [...unicas.values()]
		.flatMap((p) => {
			const birthDate = p.personBirthDate ?? p.profileBirthDate;
			const nasc = parseDataIso(birthDate);
			if (!nasc) return [];
			if (nasc.mes !== mesAlvo) return [];
			if (dia !== undefined && nasc.dia !== dia) return [];

			const contexto = { groupId: p.groupId, personId: p.id };
			const podeVerSensivel =
				can(actor, 'person.view_sensitive', contexto) || p.id === actor.personId;
			const podeAbrirPerfil = can(actor, 'person.view', contexto) || p.id === actor.personId;
			const ehMenor = birthDate ? idadeEm(birthDate) < MAIORIDADE : true;

			return [
				{
					id: p.id,
					nome: p.fullName,
					apelido: p.apelido ?? null,
					/** Idade completada em `anoAlvo` (apenas para quem pode ver dados sensíveis). */
					idade: podeVerSensivel ? Math.max(0, anoAlvo - nasc.ano) : null,
					/** Data completa de nascimento (apenas para quem pode ver dados sensíveis). */
					dataNascimento: podeVerSensivel ? birthDate : null,
					dia: nasc.dia,
					mes: nasc.mes,
					// Foto de menor de idade só para quem vê dados sensíveis (ADR 0003).
					fotoUrl: !ehMenor || podeVerSensivel ? (p.photoUrl ?? null) : null,
					status: p.status ?? null,
					grupo: p.grupoNome ?? null,
					grupoId: p.groupId ?? null,
					podeAbrirPerfil,
					/** Dados de contato só para quem tem `person.view_sensitive` no escopo ou é a própria pessoa. */
					contato: podeVerSensivel
						? {
								email: p.accountEmail ?? p.profileEmail ?? null,
								phone: p.accountPhone ?? p.profilePhone ?? p.profileWhatsapp ?? null
							}
						: null,
					desativado: false
				}
			];
		})
		.sort((a, b) => a.dia - b.dia || a.nome.localeCompare(b.nome, 'pt-BR'));

	const porDia = new Map<number, typeof aniversariantes>();
	for (const a of aniversariantes) {
		const lista = porDia.get(a.dia) ?? [];
		lista.push(a);
		porDia.set(a.dia, lista);
	}

	return json({
		mes: mesAlvo,
		ano: anoAlvo,
		total: aniversariantes.length,
		aniversariantes,
		porDia: Object.fromEntries([...porDia.entries()].map(([k, v]) => [String(k), v]))
	});
};
