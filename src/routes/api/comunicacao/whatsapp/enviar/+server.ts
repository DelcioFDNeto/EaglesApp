import { json } from '@sveltejs/kit';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { announcement, group as groupTable, person as personTable } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { carregarConfigWhatsapp } from '$server/whatsapp/config';
import {
	enviarAnuncioNoWhatsapp,
	enviarMensagemWhatsapp,
	enviarWhatsappParaPessoa
} from '$server/whatsapp/servico';
import { metadadoProvedorWhatsapp } from '$shared/integracoes';

const enviarSchema = z.discriminatedUnion('modo', [
	z.object({
		modo: z.literal('anuncio'),
		anuncioId: z.string().uuid()
	}),
	z.object({
		modo: z.literal('grupo_geral'),
		mensagem: z.string().trim().min(1, 'Escreva a mensagem.').max(4000)
	}),
	z.object({
		modo: z.literal('subgrupo'),
		groupId: z.string().uuid(),
		mensagem: z.string().trim().min(1, 'Escreva a mensagem.').max(4000)
	}),
	z.object({
		modo: z.literal('pessoa'),
		personId: z.string().uuid(),
		mensagem: z.string().trim().min(1, 'Escreva a mensagem.').max(4000)
	})
]);

/**
 * Envia mensagem diretamente via conexão WhatsApp configurada pelo Master.
 * Exige `announcement.send` no escopo correspondente (global ou subgrupo).
 */
export const POST = async ({ request, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const parsed = enviarSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		return json({ erro: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }, { status: 400 });
	}

	const dados = parsed.data;
	const cfg = await carregarConfigWhatsapp(banco, actor.teamId);
	if (!cfg.ativo) {
		return json(
			{
				erro: 'A conexão direta com o WhatsApp não está configurada. Use o link wa.me ou peça ao administrador do sistema.'
			},
			{ status: 409 }
		);
	}

	if (dados.modo === 'anuncio') {
		if (!cfg.enviarAvisos) {
			return json(
				{ erro: 'O envio direto de avisos pelo WhatsApp está desativado nas integrações.' },
				{ status: 403 }
			);
		}
		const [av] = await banco
			.select()
			.from(announcement)
			.where(and(eq(announcement.id, dados.anuncioId), eq(announcement.teamId, actor.teamId)))
			.limit(1);
		if (!av) return json({ erro: 'Aviso não encontrado.' }, { status: 404 });

		const ctxEscopo = { groupId: av.audienceScope === 'group' ? av.groupId : null };
		if (!can(actor, 'announcement.send', ctxEscopo)) {
			return json({ erro: 'Sem permissão para enviar este aviso no WhatsApp.' }, { status: 403 });
		}

		const res = await enviarAnuncioNoWhatsapp(banco, {
			teamId: actor.teamId,
			anuncio: av,
			actorPersonId: actor.personId
		});

		if (res.enviados > 0) {
			await audit(banco, {
				teamId: actor.teamId,
				actorPersonId: actor.personId,
				action: 'whatsapp.enviado',
				entity: 'announcement',
				entityId: av.id,
				after: { modo: res.modo, enviados: res.enviados, falhas: res.falhas },
				ip: getClientAddress(),
				userAgent: request.headers.get('user-agent')
			});
		}

		if (!res.ok) {
			return json(
				{ erro: res.erro ?? 'Não foi possível enviar no WhatsApp.', resultado: res },
				{ status: 502 }
			);
		}

		return json({
			ok: true,
			resultado: res,
			mensagem:
				res.modo === 'grupo'
					? 'Aviso enviado no grupo do WhatsApp.'
					: `Aviso enviado no WhatsApp para ${res.enviados} ${res.enviados === 1 ? 'pessoa' : 'pessoas'}${res.falhas > 0 ? ` (${res.falhas} falha${res.falhas > 1 ? 's' : ''})` : ''}.`
		});
	}

	if (!cfg.enviarModelos) {
		return json(
			{ erro: 'O envio direto por modelos está desativado nas integrações.' },
			{ status: 403 }
		);
	}

	const meta = metadadoProvedorWhatsapp(cfg.provedor);

	if (dados.modo === 'grupo_geral') {
		if (!can(actor, 'announcement.send')) {
			return json(
				{ erro: 'Apenas quem tem permissão global de envio pode disparar para o grupo geral.' },
				{ status: 403 }
			);
		}
		if (!meta.suportaGrupos || !cfg.grupoGeralJid) {
			return json(
				{ erro: 'Nenhum grupo geral do WhatsApp está configurado nas integrações.' },
				{ status: 409 }
			);
		}
		const res = await enviarMensagemWhatsapp(banco, {
			teamId: actor.teamId,
			destino: cfg.grupoGeralJid,
			mensagem: dados.mensagem,
			tipo: 'modelo',
			rotuloDestino: 'Grupo geral dos Eagles',
			actorPersonId: actor.personId,
			config: cfg
		});
		if (!res.ok) return json({ erro: res.erro }, { status: 502 });

		await audit(banco, {
			teamId: actor.teamId,
			actorPersonId: actor.personId,
			action: 'whatsapp.enviado',
			entity: 'whatsapp',
			after: { modo: 'grupo_geral' },
			ip: getClientAddress(),
			userAgent: request.headers.get('user-agent')
		});
		return json({ ok: true, mensagem: 'Mensagem enviada no grupo geral do WhatsApp.' });
	}

	if (dados.modo === 'subgrupo') {
		if (!can(actor, 'announcement.send', { groupId: dados.groupId })) {
			return json(
				{ erro: 'Sem permissão para enviar mensagens ao grupo deste subgrupo.' },
				{ status: 403 }
			);
		}
		const [grupo] = await banco
			.select({ id: groupTable.id, name: groupTable.name })
			.from(groupTable)
			.where(and(eq(groupTable.id, dados.groupId), eq(groupTable.teamId, actor.teamId)))
			.limit(1);
		if (!grupo) return json({ erro: 'Subgrupo não encontrado.' }, { status: 404 });

		const jid = cfg.gruposPorSubgrupo[grupo.id];
		if (!meta.suportaGrupos || !jid) {
			return json(
				{ erro: `O subgrupo "${grupo.name}" ainda não tem um grupo do WhatsApp vinculado.` },
				{ status: 409 }
			);
		}

		const res = await enviarMensagemWhatsapp(banco, {
			teamId: actor.teamId,
			destino: jid,
			mensagem: dados.mensagem,
			tipo: 'modelo',
			rotuloDestino: `Grupo: ${grupo.name}`,
			actorPersonId: actor.personId,
			config: cfg
		});
		if (!res.ok) return json({ erro: res.erro }, { status: 502 });

		await audit(banco, {
			teamId: actor.teamId,
			actorPersonId: actor.personId,
			action: 'whatsapp.enviado',
			entity: 'group',
			entityId: grupo.id,
			after: { modo: 'subgrupo', grupo: grupo.name },
			ip: getClientAddress(),
			userAgent: request.headers.get('user-agent')
		});
		return json({ ok: true, mensagem: `Mensagem enviada no grupo WhatsApp de ${grupo.name}.` });
	}

	// modo === 'pessoa'
	if (!can(actor, 'announcement.send')) {
		return json(
			{ erro: 'Sem permissão para enviar mensagens individuais pelo WhatsApp.' },
			{ status: 403 }
		);
	}
	const [pessoa] = await banco
		.select({ id: personTable.id, nome: personTable.fullName })
		.from(personTable)
		.where(
			and(
				eq(personTable.id, dados.personId),
				eq(personTable.teamId, actor.teamId),
				isNull(personTable.deletedAt)
			)
		)
		.limit(1);
	if (!pessoa) return json({ erro: 'Pessoa não encontrada.' }, { status: 404 });

	const res = await enviarWhatsappParaPessoa(banco, {
		teamId: actor.teamId,
		personId: pessoa.id,
		mensagem: dados.mensagem,
		tipo: 'modelo',
		actorPersonId: actor.personId,
		ignorarPreferencia: true,
		config: cfg
	});
	if (!res.ok) {
		const status = res.motivo === 'lgpd_menor' ? 403 : res.motivo === 'sem_telefone' ? 400 : 502;
		return json({ erro: res.erro }, { status });
	}

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'whatsapp.enviado',
		entity: 'person',
		entityId: pessoa.id,
		after: { modo: 'pessoa' },
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	return json({ ok: true, mensagem: `Mensagem enviada para ${pessoa.nome} no WhatsApp.` });
};
