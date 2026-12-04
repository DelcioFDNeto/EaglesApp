import { and, eq, isNull } from 'drizzle-orm';
import type { Database } from '$server/db';
import {
	groupMember,
	notificationPreference,
	person as personTable,
	personProfile,
	personRole,
	role as roleTable,
	userAccount
} from '$server/db/schema';
import { naoEhMaster } from '$server/lideranca/regras';
import { enfileirar } from '$server/notificacoes/fila';
import { MAIORIDADE, idadeEm } from '$server/pessoas/menores';
import { consentimentosVigentesDe } from '$server/pessoas/consentimento';
import { metadadoProvedorWhatsapp } from '$shared/integracoes';
import { carregarConfigWhatsapp } from './config';

/**
 * Põe um aviso publicado na fila de envio: uma mensagem no grupo do WhatsApp
 * correspondente (quando mapeado e suportado pelo provedor) ou uma para cada
 * destinatário elegível do público-alvo.
 */
export async function enfileirarAvisoNoWhatsapp(
	banco: Database,
	params: {
		teamId: string;
		anuncio: {
			id: string;
			title: string;
			body: string;
			audienceScope: string;
			groupId: string | null;
			targetStatus: string | null;
			targetRoleKey?: string | null;
		};
		actorPersonId: string;
	}
): Promise<{
	ok: boolean;
	modo: 'grupo' | 'individual' | 'desativado';
	/** Quantas mensagens entraram na fila. */
	mensagens: number;
	erro?: string;
}> {
	const cfg = await carregarConfigWhatsapp(banco, params.teamId);
	if (!cfg.ativo || !cfg.enviarAvisos) {
		return {
			ok: false,
			modo: 'desativado',
			mensagens: 0,
			erro: 'Envio de avisos pelo WhatsApp não está ativo.'
		};
	}

	const comum = {
		teamId: params.teamId,
		canal: 'whatsapp' as const,
		referencia: `anuncio:${params.anuncio.id}`,
		// Quem marcou "disparar no WhatsApp" quer que saia agora.
		respeitarSilencio: false
	};
	const conteudo = {
		mensagem: `*${params.anuncio.title}*\n\n${params.anuncio.body}`,
		tipo: 'aviso' as const,
		actorPersonId: params.actorPersonId
	};
	const meta = metadadoProvedorWhatsapp(cfg.provedor);

	// 1. Se o provedor suporta grupos e há JID configurado para o escopo, envia 1 vez no grupo.
	if (meta.suportaGrupos) {
		const grupoJid =
			params.anuncio.audienceScope === 'all'
				? cfg.grupoGeralJid
				: params.anuncio.audienceScope === 'group' && params.anuncio.groupId
					? (cfg.gruposPorSubgrupo[params.anuncio.groupId] ?? null)
					: null;

		if (grupoJid) {
			const rotulo =
				params.anuncio.audienceScope === 'all' ? 'Grupo geral dos Eagles' : 'Grupo do subgrupo';
			await enfileirar(banco, [
				{ ...comum, personId: null, conteudo: { ...conteudo, grupo: { jid: grupoJid, rotulo } } }
			]);
			return { ok: true, modo: 'grupo', mensagens: 1 };
		}
	}

	// 2. Caso contrário (Meta Cloud API, público por estágio/papel, ou grupo sem JID),
	// envia individualmente para quem tem telefone, consentimento e WhatsApp ativado.
	const pessoas = await banco
		.select({
			id: personTable.id,
			birthDate: personTable.birthDate,
			profileBirthDate: personProfile.birthDate,
			status: personProfile.status,
			whatsapp: personProfile.whatsapp,
			phone: personProfile.phone,
			accountPhone: userAccount.phone,
			disabledAt: userAccount.disabledAt,
			whatsappEnabled: notificationPreference.whatsappEnabled,
			announcementsEnabled: notificationPreference.announcementsEnabled
		})
		.from(personTable)
		.leftJoin(personProfile, eq(personProfile.personId, personTable.id))
		.leftJoin(userAccount, eq(userAccount.personId, personTable.id))
		.leftJoin(notificationPreference, eq(notificationPreference.personId, personTable.id))
		.where(
			and(
				eq(personTable.teamId, params.teamId),
				isNull(personTable.deletedAt),
				naoEhMaster(personTable.id)
			)
		);

	let elegiveis = pessoas.filter(
		(p) =>
			p.disabledAt === null &&
			p.whatsappEnabled !== false &&
			p.announcementsEnabled !== false &&
			Boolean(p.whatsapp || p.phone || p.accountPhone)
	);

	if (params.anuncio.audienceScope === 'group' && params.anuncio.groupId) {
		const membros = await banco
			.select({ personId: groupMember.personId })
			.from(groupMember)
			.where(eq(groupMember.groupId, params.anuncio.groupId));
		const setMembros = new Set(membros.map((m) => m.personId));
		elegiveis = elegiveis.filter((p) => setMembros.has(p.id));
	} else if (params.anuncio.audienceScope === 'status' && params.anuncio.targetStatus) {
		elegiveis = elegiveis.filter((p) => (p.status ?? 'visitante') === params.anuncio.targetStatus);
	} else if (params.anuncio.audienceScope === 'role' && params.anuncio.targetRoleKey) {
		const titulares = await banco
			.select({ personId: personRole.personId, expiresAt: personRole.expiresAt })
			.from(personRole)
			.innerJoin(roleTable, eq(roleTable.id, personRole.roleId))
			.where(
				and(eq(roleTable.teamId, params.teamId), eq(roleTable.key, params.anuncio.targetRoleKey))
			);
		const agora = new Date();
		const setTitulares = new Set(
			titulares.filter((t) => !t.expiresAt || t.expiresAt > agora).map((t) => t.personId)
		);
		elegiveis = elegiveis.filter((p) => setTitulares.has(p.id));
	}

	// Filtra menores sem consentimento `dados_cadastrais` (ADR 0003).
	const menores = elegiveis
		.map((p) => ({ id: p.id, birthDate: p.birthDate ?? p.profileBirthDate }))
		.filter((p) => p.birthDate !== null && idadeEm(p.birthDate) < MAIORIDADE);
	const consentimentos = await consentimentosVigentesDe(banco, menores);
	const bloqueadosLgpd = new Set(
		menores.filter((m) => !consentimentos.get(m.id)?.has('dados_cadastrais')).map((m) => m.id)
	);
	const alvos = elegiveis.filter((p) => !bloqueadosLgpd.has(p.id));
	if (alvos.length === 0) {
		return {
			ok: false,
			modo: 'individual',
			mensagens: 0,
			erro: 'Nenhum destinatário com telefone e WhatsApp ativo encontrado para este público.'
		};
	}

	await enfileirar(
		banco,
		alvos.map((alvo) => ({ ...comum, personId: alvo.id, conteudo }))
	);
	return { ok: true, modo: 'individual', mensagens: alvos.length };
}
