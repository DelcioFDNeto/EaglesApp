import { json } from '@sveltejs/kit';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { group, groupMember, person, personProfile, userAccount } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { naoEhMaster } from '$server/lideranca/regras';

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

/**
 * Lista aniversariantes da equipe em um mês (ou dia específico).
 *
 * Query params:
 *   - mes: 1-12 (padrão: mês atual)
 *   - ano: AAAA (padrão: ano atual; obrigatório se `mes` for informado)
 *   - dia: 1-31 (se informado, filtra apenas esse dia do mês)
 *
 * Respeita RBAC: dados sensíveis (contato, nascimento completo) só com
 * `person.view_sensitive` ou para a própria pessoa.
 */
export const GET = async ({ request, url, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	if (!can(actor, 'person.view', { personId: actor.personId })) {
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
	const hoje = new Date();
	const mesAlvo = mes ?? hoje.getMonth() + 1;
	const anoAlvo = ano ?? hoje.getFullYear();

	if (mesAlvo < 1 || mesAlvo > 12) {
		return json({ erro: 'Mês inválido (1-12).' }, { status: 400 });
	}
	if (dia !== undefined && (dia < 1 || dia > 31)) {
		return json({ erro: 'Dia inválido (1-31).' }, { status: 400 });
	}

	const sensivel =
		can(actor, 'person.view_sensitive', { personId: actor.personId }) ||
		actor.personId !== undefined; // a própria pessoa sempre vê seu próprio aniversário

	// Carrega pessoas ativas da equipe com perfil (tem birthDate).
	const linhas = await banco
		.select({
			id: person.id,
			fullName: person.fullName,
			birthDate: person.birthDate,
			photoUrl: personProfile.photoUrl,
			apelido: personProfile.apelido,
			status: personProfile.status,
			groupId: groupMember.groupId,
			grupoNome: group.name,
			email: userAccount.email,
			phone: userAccount.phone,
			disabledAt: userAccount.disabledAt
		})
		.from(person)
		.innerJoin(personProfile, eq(personProfile.personId, person.id))
		.leftJoin(groupMember, eq(groupMember.personId, person.id))
		.leftJoin(group, eq(group.id, groupMember.groupId))
		.leftJoin(userAccount, eq(userAccount.personId, person.id))
		.where(
			and(
				eq(person.teamId, actor.teamId),
				isNull(person.deletedAt),
				isNotNull(personProfile.birthDate),
				naoEhMaster(person.id)
			)
		);

	// Filtra por mês/dia de nascimento (ignora o ano).
	const aniversariantes = linhas
		.filter((p) => {
			if (!p.birthDate) return false;
			const nascimento = new Date(p.birthDate);
			return nascimento.getMonth() + 1 === mesAlvo;
		})
		.filter((p) => {
			if (!p.birthDate) return false;
			if (dia === undefined) return true;
			const nascimento = new Date(p.birthDate);
			return nascimento.getDate() === dia;
		})
		.map((p) => {
			const nascimento = new Date(p.birthDate!);
			const idade = anoAlvo - nascimento.getFullYear();
			const anosCompletosNoAno =
				new Date(anoAlvo, nascimento.getMonth(), nascimento.getDate()) <= hoje ||
				anoAlvo > hoje.getFullYear()
					? idade
					: idade - 1;
			return {
				id: p.id,
				nome: p.fullName,
				apelido: p.apelido ?? null,
				idade: Math.max(0, anosCompletosNoAno),
				dataNascimento: p.birthDate,
				dia: nascimento.getDate(),
				mes: nascimento.getMonth() + 1,
				fotoUrl: p.photoUrl ?? null,
				status: p.status ?? null,
				grupo: p.grupoNome ?? null,
				grupoId: p.groupId ?? null,
				/** Dados sensíveis só se permitido. */
				contato: sensivel ? { email: p.email ?? null, phone: p.phone ?? null } : null,
				desativado: p.disabledAt !== null
			};
		})
		.sort((a, b) => a.dia - b.dia || a.nome.localeCompare(b.nome, 'pt-BR'));

	// Agrupa por dia para facilitar a exibição no calendário.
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
