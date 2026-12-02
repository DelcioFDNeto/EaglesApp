import { json } from '@sveltejs/kit';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { cadastroRecebido, group } from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { fecharRecebido, gravarFicha } from '$server/cadastro/fila';
import type { RespostasFicha } from '$server/cadastro/ficha';
import { criarPessoa } from '$server/pessoas/criar';
import { alcancaAlvo, carregarAlvo } from '$server/pessoas/alvo';
import { contatoEmUso, MENSAGEM_CONTATO_EM_USO } from '$server/pessoas/contato';
import { mapaDeEstagios, podeMudarEstagio } from '$server/pessoas/jornada';

const schema = z
	.object({
		/** Estágio da pessoa nova. Ignorado ao juntar com quem já existe. */
		estagio: z.string().trim().min(1).max(40).default('visitante'),
		grupoId: z.string().uuid().nullable().optional(),
		/** Juntar com uma pessoa que já está no cadastro (completa a ficha dela). */
		pessoaExistenteId: z.string().uuid().nullable().optional()
	})
	.strict();

/**
 * Aprova uma ficha da fila (decisão do usuário, 30/11/2026: fila de revisão).
 *
 * Duas saídas:
 *   - pessoa nova: as mesmas regras do cadastro feito pela liderança
 *     (estágio "membro" só por líderes, subgrupo no alcance de quem aprova,
 *     contato de login que não pode ser de outra pessoa);
 *   - juntar com quem já existe: completa a ficha dela, sem apagar nada que a
 *     liderança já tenha anotado, e sem mexer no estágio nem no subgrupo.
 *
 * Depois, os dados pessoais da ficha saem da fila (minimização).
 */
export const POST = async ({ request, params, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	if (!isUuid(params.id)) return json({ erro: 'Identificador inválido.' }, { status: 400 });

	const parsed = schema.safeParse(await request.json().catch(() => ({})));
	if (!parsed.success) return json({ erro: 'Dados inválidos.' }, { status: 400 });
	const { estagio, grupoId, pessoaExistenteId } = parsed.data;

	const [r] = await banco
		.select()
		.from(cadastroRecebido)
		.where(and(eq(cadastroRecebido.id, params.id), eq(cadastroRecebido.teamId, actor.teamId)))
		.limit(1);
	if (!r) return json({ erro: 'Ficha não encontrada.' }, { status: 404 });
	if (r.status !== 'pendente') {
		return json({ erro: 'Esta ficha já foi decidida.' }, { status: 409 });
	}
	const respostas = r.respostas as RespostasFicha;

	// --- Juntar com quem já existe ---
	if (pessoaExistenteId) {
		const alvo = await carregarAlvo(banco, actor.teamId, pessoaExistenteId);
		if (!alvo) return json({ erro: 'Pessoa não encontrada.' }, { status: 404 });
		if (
			!can(actor, 'person.update', { groupId: alvo.groupId, personId: alvo.id }) ||
			!alcancaAlvo(actor, alvo)
		) {
			return json({ erro: 'Sem permissão para completar a ficha desta pessoa.' }, { status: 403 });
		}

		const preenchidos = await banco.transaction(async (tx) => {
			const campos = await gravarFicha(tx, {
				teamId: actor.teamId,
				personId: alvo.id,
				porPersonId: actor.personId,
				recebido: r,
				respostas,
				pessoaNova: false
			});
			await fecharRecebido(tx, r.id, {
				status: 'aprovado',
				porPersonId: actor.personId,
				personId: alvo.id
			});
			return campos;
		});

		await audit(banco, {
			teamId: actor.teamId,
			actorPersonId: actor.personId,
			action: 'cadastro.aprovado',
			entity: 'person',
			entityId: alvo.id,
			after: { modo: 'juntar', campos: preenchidos },
			ip: getClientAddress(),
			userAgent: request.headers.get('user-agent')
		});

		return json({
			ok: true,
			personId: alvo.id,
			mensagem:
				preenchidos.length > 0
					? `Ficha de ${alvo.nome.split(' ')[0]} completada.`
					: `${alvo.nome.split(' ')[0]} já tinha tudo isso no cadastro.`,
			podeConvidar: !r.menor && Boolean(r.email || r.telefone)
		});
	}

	// --- Pessoa nova ---
	const mapa = await mapaDeEstagios(banco, actor.teamId);
	const estagioDef = mapa.get(estagio);
	if (!estagioDef || estagioDef.archivedAt) {
		return json({ erro: 'Escolha um estágio válido.', campo: 'estagio' }, { status: 400 });
	}
	if (!can(actor, 'person.create', grupoId ? { groupId: grupoId } : {})) {
		return json({ erro: 'Sem permissão para cadastrar pessoas aqui.' }, { status: 403 });
	}
	if (
		estagio !== 'visitante' &&
		!podeMudarEstagio(actor, 'visitante', estagio, grupoId ?? null, mapa)
	) {
		return json(
			{ erro: 'Só os líderes cadastram alguém direto como membro Eagles.', campo: 'estagio' },
			{ status: 403 }
		);
	}
	if (grupoId) {
		if (!can(actor, 'group.assign_member', { groupId: grupoId })) {
			return json({ erro: 'Sem permissão para incluir pessoas neste subgrupo.' }, { status: 403 });
		}
		const [g] = await banco
			.select({ id: group.id })
			.from(group)
			.where(and(eq(group.id, grupoId), eq(group.teamId, actor.teamId), isNull(group.archivedAt)))
			.limit(1);
		if (!g) return json({ erro: 'Subgrupo não encontrado ou arquivado.' }, { status: 404 });
	}

	const emUso = await contatoEmUso(banco, { email: r.email, telefone: r.telefone });
	if (emUso) {
		return json(
			{
				erro: `${MENSAGEM_CONTATO_EM_USO[emUso]} Se for a mesma pessoa, use "Juntar com quem já está no cadastro".`,
				codigo: 'contato_em_uso'
			},
			{ status: 409 }
		);
	}

	const criada = await banco.transaction(async (tx) => {
		const p = await criarPessoa(tx, {
			teamId: actor.teamId,
			porPersonId: actor.personId,
			nome: r.nome,
			apelido: respostas.apelido ?? null,
			nascimento: r.nascimento,
			email: r.email,
			telefone: r.telefone,
			grupoId: grupoId ?? null,
			estagio,
			papelBase: estagioDef.baseRole,
			motivo: 'Cadastro pelo link'
		});
		await gravarFicha(tx, {
			teamId: actor.teamId,
			personId: p.id,
			porPersonId: actor.personId,
			recebido: r,
			respostas,
			pessoaNova: true
		});
		await fecharRecebido(tx, r.id, {
			status: 'aprovado',
			porPersonId: actor.personId,
			personId: p.id
		});
		return p;
	});

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'cadastro.aprovado',
		entity: 'person',
		entityId: criada.id,
		after: { modo: 'nova', estagio, grupoId: grupoId ?? null, menor: r.menor },
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	return json(
		{
			ok: true,
			personId: criada.id,
			mensagem: `${r.nome.split(' ')[0]} entrou no cadastro.`,
			podeConvidar: !r.menor && Boolean(r.email || r.telefone)
		},
		{ status: 201 }
	);
};
