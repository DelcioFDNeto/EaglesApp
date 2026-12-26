import { json } from '@sveltejs/kit';
import { and, asc, eq, gt, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import {
	group,
	groupMember,
	groupMemberHistory,
	invite,
	outsideEdition,
	person,
	personProfile,
	personRole,
	personStatusHistory,
	role,
	userAccount
} from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can, groupsWhere, type Actor } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { criarPessoa } from '$server/pessoas/criar';
import { buscarContatoEmUso, contatoSchema, mensagemContatoEmUso } from '$server/pessoas/contato';
import { buscarRemovidasSemelhantes } from '$server/cadastro/fila';
import { ehLider, ehMaster, naoEhMaster } from '$server/lideranca/regras';
import { cargosDasPessoas } from '$server/pessoas/cargos';
import {
	estagioParaApi,
	mapaDeEstagios,
	mudancaRestrita,
	podeMudarEstagio
} from '$server/pessoas/jornada';

/**
 * Pessoas da equipe.
 *
 * GET  — lista (escalas, presença e a tela de pessoas), com o estado do acesso
 *        de cada uma e se quem pergunta pode convidá-la.
 * POST — cadastro progressivo (RF-02.1): só o nome é obrigatório.
 *
 * PERMISSÃO: `person.view` para listar; `person.create` para cadastrar —
 * global (líder) ou no grupo de destino (conselheiro, só no próprio PG).
 */

type Acesso = 'ativo' | 'convidado' | 'sem_acesso';

/** Grupos em que o ator pode cadastrar: todos da equipe, ou os do escopo dele. */
async function gruposParaCadastro(banco: ReturnType<typeof db>, actor: Actor) {
	const global = can(actor, 'person.create');
	const permitidos = groupsWhere(actor, 'person.create');
	if (!global && permitidos.length === 0) return { global, grupos: [] };

	const grupos = await banco
		.select({ id: group.id, nome: group.name })
		.from(group)
		.where(
			and(
				eq(group.teamId, actor.teamId),
				isNull(group.archivedAt),
				global ? undefined : inArray(group.id, permitidos)
			)
		)
		.orderBy(asc(group.name));

	return { global, grupos };
}

export const GET = async ({ request, url, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const grupoId = url.searchParams.get('grupo');
	const podeVerGlobal = can(actor, 'person.view');
	const gruposPermitidos = groupsWhere(actor, 'person.view');

	if (!podeVerGlobal && gruposPermitidos.length === 0) {
		return json({ erro: 'Sem permissão para listar pessoas.' }, { status: 403 });
	}

	const linhas = await banco
		.select({
			id: person.id,
			nome: person.fullName,
			status: personProfile.status,
			groupId: groupMember.groupId,
			grupoNome: group.name,
			temSenha: userAccount.passwordHash,
			loginEmail: userAccount.email,
			loginTelefone: userAccount.phone,
			contatoTelefone: personProfile.phone,
			contatoEmail: personProfile.email,
			fotoUrl: personProfile.photoUrl,
			entradaAno: personProfile.entradaAno,
			entradaOutsideId: personProfile.entradaOutsideId,
			entradaOutsideNome: outsideEdition.name,
			aindaSemOutside: personProfile.aindaSemOutside
		})
		.from(person)
		.leftJoin(personProfile, eq(personProfile.personId, person.id))
		.leftJoin(outsideEdition, eq(outsideEdition.id, personProfile.entradaOutsideId))
		.leftJoin(groupMember, eq(groupMember.personId, person.id))
		.leftJoin(group, eq(group.id, groupMember.groupId))
		.leftJoin(userAccount, eq(userAccount.personId, person.id))
		// O Master (dev) não aparece para a equipe — nem para ele mesmo aqui.
		.where(and(eq(person.teamId, actor.teamId), isNull(person.deletedAt), naoEhMaster(person.id)))
		.orderBy(asc(person.fullName));

	const filtradas = linhas.filter((p) => {
		if (grupoId && p.groupId !== grupoId) return false;
		if (podeVerGlobal) return true;
		return p.groupId !== null && gruposPermitidos.includes(p.groupId);
	});

	// Convites ainda abertos: a pessoa recebeu o link e não definiu a senha.
	const ids = filtradas.map((p) => p.id);
	const [abertosLista, cargosPorPessoa] = await Promise.all([
		ids.length === 0
			? Promise.resolve([])
			: banco
					.select({ personId: invite.personId })
					.from(invite)
					.where(
						and(
							inArray(invite.personId, ids),
							isNull(invite.usedAt),
							isNull(invite.revokedAt),
							gt(invite.expiresAt, new Date())
						)
					),
		cargosDasPessoas(banco, ids)
	]);
	const abertos = new Set(abertosLista.map((c) => c.personId));

	const { global, grupos } = await gruposParaCadastro(banco, actor);
	const mapa = await mapaDeEstagios(banco, actor.teamId);
	const editaAlguem = can(actor, 'person.update') || groupsWhere(actor, 'person.update').length > 0;
	const ehTopo = can(actor, 'person.update') && (ehLider(actor) || ehMaster(actor));

	return json({
		podeCadastrar: global || grupos.length > 0,
		// Estágios oferecidos no cadastro. Visitante: a porta de entrada.
		// Estágios comuns: quem edita pessoas. Estágios de membro ou "só
		// líderes": só líderes (entrada formal nos Eagles).
		estagiosParaCadastro: [...mapa.values()]
			.filter((e) => !e.archivedAt)
			.filter(
				(e) =>
					e.key === 'visitante' ||
					(mudancaRestrita('visitante', e.key, mapa) ? ehTopo : editaAlguem)
			)
			.map((e) => e.key),
		estagios: [...mapa.values()].map(estagioParaApi),
		gruposParaCadastro: grupos,
		pessoas: filtradas.map((p) => {
			const acesso: Acesso = p.temSenha ? 'ativo' : abertos.has(p.id) ? 'convidado' : 'sem_acesso';
			return {
				id: p.id,
				nome: p.nome,
				status: p.status ?? 'visitante',
				cargos: cargosPorPessoa.get(p.id) ?? [],
				groupId: p.groupId,
				grupo: p.grupoNome,
				fotoUrl: p.fotoUrl ?? null,
				entradaAno: p.entradaAno ?? null,
				entradaOutsideId: p.entradaOutsideId ?? null,
				entradaOutsideNome: p.entradaOutsideNome ?? null,
				aindaSemOutside: p.aindaSemOutside ?? null,
				acesso,
				// Sem isto a tela teria de pedir o contato antes de convidar.
				temContato: Boolean(p.loginEmail || p.loginTelefone || p.contatoTelefone || p.contatoEmail),
				podeConvidar:
					acesso !== 'ativo' &&
					p.id !== actor.personId &&
					can(actor, 'person.invite', { personId: p.id, groupId: p.groupId })
			};
		})
	});
};

const cadastroSchema = z
	.object({
		nome: z.string().trim().min(2, 'Informe o nome.').max(120, 'Nome longo demais.'),
		apelido: z.string().trim().max(80, 'Use no máximo 80 caracteres.').optional().nullable(),
		grupoId: z.string().uuid().optional().nullable(),
		/**
		 * Estágio inicial na jornada. Visitante é o padrão: a porta de entrada.
		 * Cadastrar direto como membro é o mesmo que marcar a entrada nos
		 * Eagles, então segue a regra da jornada (só líderes).
		 */
		estagio: z.string().trim().min(1).max(40).default('visitante'),
		/** Confirmação explícita para criar outro cadastro mesmo havendo pessoa removida com mesmo nome/perfil. */
		ignorarRemovida: z.boolean().optional().default(false)
	})
	.and(contatoSchema);

export const POST = async ({ request, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}
	const { actor } = auth;

	const corpo = await request.json().catch(() => null);
	const parsed = cadastroSchema.safeParse(corpo);
	if (!parsed.success) {
		const issue = parsed.error.issues[0];
		return json(
			{ erro: issue?.message ?? 'Dados inválidos.', campo: issue?.path[0] ?? null },
			{ status: 400 }
		);
	}
	const { nome, apelido, grupoId, estagio, email, telefone, ignorarRemovida } = parsed.data;
	const mapa = await mapaDeEstagios(banco, actor.teamId);
	const estagioDef = mapa.get(estagio);
	if (!estagioDef || estagioDef.archivedAt) {
		return json({ erro: 'Escolha um estágio válido.', campo: 'estagio' }, { status: 400 });
	}
	const papel = estagioDef.baseRole;

	// Conselheiro cadastra só no próprio PG; sem grupo, só quem tem alcance global.
	const contexto = grupoId ? { groupId: grupoId } : {};
	if (!can(actor, 'person.create', contexto)) {
		return json(
			{
				erro: grupoId
					? 'Você não pode cadastrar pessoas neste grupo.'
					: 'Escolha o grupo da pessoa.',
				campo: 'grupoId'
			},
			{ status: 403 }
		);
	}
	if (grupoId && !can(actor, 'group.assign_member', { groupId: grupoId })) {
		return json({ erro: 'Você não pode incluir pessoas neste subgrupo.' }, { status: 403 });
	}
	if (
		estagio !== 'visitante' &&
		!podeMudarEstagio(actor, 'visitante', estagio, grupoId ?? null, mapa)
	) {
		return json(
			{
				erro:
					estagioDef.baseRole === 'membro'
						? 'Só os líderes cadastram alguém direto como membro Eagles.'
						: 'Você não pode cadastrar alguém neste estágio.',
				campo: 'estagio'
			},
			{ status: 403 }
		);
	}

	if (grupoId) {
		const [grupo] = await banco
			.select({ id: group.id })
			.from(group)
			.where(and(eq(group.id, grupoId), eq(group.teamId, actor.teamId), isNull(group.archivedAt)))
			.limit(1);
		if (!grupo) return json({ erro: 'Subgrupo não encontrado ou arquivado.' }, { status: 404 });
	}

	const emUso = await buscarContatoEmUso(banco, { email, telefone });
	if (emUso) {
		if (emUso.removida && emUso.teamId === actor.teamId) {
			return json(
				{
					erro: mensagemContatoEmUso(emUso, actor.teamId),
					campo: emUso.campo,
					codigo: 'pessoa_removida_encontrada',
					contatoBloqueado: true,
					podeRestaurar: can(actor, 'person.delete'),
					removida: {
						id: emUso.personId,
						nome: emUso.nome,
						motivo: emUso.campo,
						temConta: true
					}
				},
				{ status: 409 }
			);
		}
		return json(
			{
				erro: mensagemContatoEmUso(emUso, actor.teamId),
				campo: emUso.campo,
				codigo: 'contato_em_uso'
			},
			{ status: 409 }
		);
	}

	if (!ignorarRemovida) {
		const removidas = await buscarRemovidasSemelhantes(banco, actor.teamId, {
			nome,
			email,
			telefone
		});
		const semelhante = removidas[0];
		if (semelhante) {
			const rotuloMotivo =
				semelhante.motivo === 'telefone'
					? 'mesmo telefone'
					: semelhante.motivo === 'email'
						? 'mesmo e-mail'
						: 'mesmo nome';
			return json(
				{
					erro: `Já existe um cadastro removido para ${semelhante.nome} (${rotuloMotivo}). Restaure o cadastro existente para não duplicar.`,
					codigo: 'pessoa_removida_encontrada',
					contatoBloqueado: false,
					podeRestaurar: can(actor, 'person.delete'),
					removida: semelhante
				},
				{ status: 409 }
			);
		}
	}

	const criada = await banco.transaction((tx) =>
		criarPessoa(tx, {
			teamId: actor.teamId,
			porPersonId: actor.personId,
			nome,
			apelido,
			email,
			telefone,
			grupoId: grupoId ?? null,
			estagio,
			papelBase: papel,
			motivo: 'Cadastro'
		})
	);

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'person.criada',
		entity: 'person',
		entityId: criada.id,
		after: { nome, grupoId: grupoId ?? null, estagio, papel },
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	return json({ ok: true, pessoa: { id: criada.id, nome } }, { status: 201 });
};
