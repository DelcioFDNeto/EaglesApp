import { json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { db, type Database } from '$server/db';
import {
	awardAudio,
	consent,
	event as eventTable,
	eventAttachment,
	fileAsset,
	financeTransaction,
	groupMember,
	person,
	trophy,
	trophyPhoto
} from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { podeVerEvento } from '$server/eventos/publico';
import { audit } from '$server/audit/log';
import {
	cabecalhoContentDisposition,
	ehEscopoAudioHall,
	ehEscopoDoHall,
	ehEscopoFotoAward,
	ehEscopoFotoLider
} from '$server/arquivos/validacao';
import { podeVerFotoDePerfil } from '$server/arquivos/fotos';
import { escopoDoHall } from '$server/hall/acesso';

/**
 * Movimentações que usam o comprovante. Só vale a que foi lançada por quem enviou o
 * arquivo: citar o comprovante de outro não dá acesso a ele nem impede o dono de apagá-lo.
 */
function movimentacoesDoComprovante(
	banco: Database,
	arquivo: { id: string; teamId: string; uploadedByPersonId: string }
) {
	return banco
		.select({ groupId: financeTransaction.groupId, personId: financeTransaction.personId })
		.from(financeTransaction)
		.where(
			and(
				eq(financeTransaction.teamId, arquivo.teamId),
				eq(financeTransaction.receiptUrl, `/api/arquivos/${arquivo.id}`),
				eq(financeTransaction.responsiblePersonId, arquivo.uploadedByPersonId)
			)
		);
}

/**
 * Entrega segura de arquivo autenticado com verificação de equipe e RBAC por escopo.
 */
export const GET = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const arquivoId = params.id;
	if (!isUuid(arquivoId)) {
		return json({ erro: 'Identificador de arquivo inválido.' }, { status: 400 });
	}

	const [row] = await banco
		.select({
			id: fileAsset.id,
			teamId: fileAsset.teamId,
			scope: fileAsset.scope,
			ownerPersonId: fileAsset.ownerPersonId,
			filename: fileAsset.filename,
			mimeType: fileAsset.mimeType,
			sizeBytes: fileAsset.sizeBytes,
			dataBase64: fileAsset.dataBase64,
			uploadedByPersonId: fileAsset.uploadedByPersonId,
			donoNascimento: person.birthDate,
			donoGrupoId: groupMember.groupId
		})
		.from(fileAsset)
		.leftJoin(person, eq(person.id, fileAsset.ownerPersonId))
		.leftJoin(groupMember, eq(groupMember.personId, fileAsset.ownerPersonId))
		.where(and(eq(fileAsset.id, arquivoId), eq(fileAsset.teamId, actor.teamId)))
		.limit(1);

	if (!row) {
		return json({ erro: 'Arquivo não encontrado.' }, { status: 404 });
	}

	let autorizado = false;
	if (row.scope === 'perfil_foto') {
		autorizado = podeVerFotoDePerfil(actor, {
			personId: row.ownerPersonId,
			nascimento: row.donoNascimento,
			grupoId: row.donoGrupoId
		});
	} else if (
		ehEscopoDoHall(row.scope) ||
		ehEscopoFotoAward(row.scope) ||
		ehEscopoFotoLider(row.scope)
	) {
		// A arte e as fotos dos troféus, a foto de quem não tem cadastro no Eagles Awards e a de
		// um líder: quem vê o Hall da Fama (sem regra de idade).
		autorizado = can(actor, 'hall.view', escopoDoHall(actor, 'hall.view'));
	} else if (ehEscopoAudioHall(row.scope)) {
		// Áudios da cerimônia do Eagles Awards: quem gerencia o Hall (apresentadores).
		autorizado = can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'));
	} else if (row.scope === 'evento_anexo') {
		const [dono] = await banco
			.select({
				id: eventTable.id,
				groupId: eventTable.groupId,
				responsiblePersonId: eventTable.responsiblePersonId,
				audienceScope: eventTable.audienceScope
			})
			.from(eventAttachment)
			.innerJoin(eventTable, eq(eventTable.id, eventAttachment.eventId))
			.where(eq(eventAttachment.fileAssetId, row.id))
			.limit(1);
		autorizado = dono ? await podeVerEvento(banco, actor, dono) : false;
	} else if (row.scope === 'evento_convite') {
		// Arte do convite: quem vê o evento que a usa.
		const [dono] = await banco
			.select({
				id: eventTable.id,
				groupId: eventTable.groupId,
				responsiblePersonId: eventTable.responsiblePersonId,
				audienceScope: eventTable.audienceScope
			})
			.from(eventTable)
			.where(and(eq(eventTable.conviteArquivoId, row.id), eq(eventTable.teamId, actor.teamId)))
			.limit(1);
		autorizado = dono ? await podeVerEvento(banco, actor, dono) : false;
	} else if (row.scope === 'comprovante') {
		// Abre para quem vê a movimentação (RN-24) ou decide sobre ela.
		const movimentacoes = await movimentacoesDoComprovante(banco, row);
		const vePropria = can(actor, 'finance.view_own', { personId: actor.personId });
		autorizado =
			row.uploadedByPersonId === actor.personId ||
			can(actor, 'finance.view_all') ||
			movimentacoes.some(
				({ groupId, personId }) =>
					(vePropria && personId === actor.personId) ||
					can(actor, 'finance.view_group', { groupId }) ||
					can(actor, 'finance.review', { groupId }) ||
					can(actor, 'finance.approve', { groupId })
			);
	} else if (row.scope === 'consentimento') {
		// Termo assinado: quem vê dados sensíveis da pessoa a que ele pertence.
		// Ainda sem vínculo (acabou de subir), só quem enviou ou a administração.
		const [vinculo] = await banco
			.select({ personId: consent.personId, groupId: groupMember.groupId })
			.from(consent)
			.leftJoin(groupMember, eq(groupMember.personId, consent.personId))
			.where(eq(consent.evidenceFileId, row.id))
			.limit(1);
		autorizado = vinculo
			? can(actor, 'person.view_sensitive', {
					groupId: vinculo.groupId,
					personId: vinculo.personId
				})
			: row.uploadedByPersonId === actor.personId || can(actor, 'settings.manage');
	}

	if (!autorizado) {
		return json({ erro: 'Sem permissão para acessar este arquivo.' }, { status: 403 });
	}

	const bytes = Buffer.from(row.dataBase64, 'base64');

	return new Response(bytes, {
		status: 200,
		headers: {
			'Content-Type': row.mimeType,
			'Content-Length': String(bytes.byteLength),
			'X-Content-Type-Options': 'nosniff',
			'Content-Disposition': cabecalhoContentDisposition(row.filename),
			'Cache-Control': 'private, max-age=3600'
		}
	});
};

/**
 * Remove um arquivo enviado pelo próprio autor, pela administração, (para anexos)
 * por quem gerencia o evento vinculado ou (para as imagens do Hall) por quem gerencia o Hall.
 */
export const DELETE = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const arquivoId = params.id;
	if (!isUuid(arquivoId)) {
		return json({ erro: 'Identificador de arquivo inválido.' }, { status: 400 });
	}

	const [row] = await banco
		.select({
			id: fileAsset.id,
			teamId: fileAsset.teamId,
			scope: fileAsset.scope,
			filename: fileAsset.filename,
			mimeType: fileAsset.mimeType,
			sizeBytes: fileAsset.sizeBytes,
			uploadedByPersonId: fileAsset.uploadedByPersonId
		})
		.from(fileAsset)
		.where(and(eq(fileAsset.id, arquivoId), eq(fileAsset.teamId, actor.teamId)))
		.limit(1);

	if (!row) {
		return json({ erro: 'Arquivo não encontrado.' }, { status: 404 });
	}

	// A arte do convite só se troca ou remove pelo evento (PUT/DELETE de /convite/arte).
	if (row.scope === 'evento_convite') {
		return json(
			{ erro: 'A arte do convite se troca ou remove na página do evento.' },
			{ status: 403 }
		);
	}

	// A foto de quem não tem cadastro só se troca ou remove na folha do registro do Eagles Awards.
	if (ehEscopoFotoAward(row.scope)) {
		return json(
			{ erro: 'A foto de quem não tem cadastro se troca ou remove na folha do registro.' },
			{ status: 403 }
		);
	}

	if (ehEscopoFotoLider(row.scope)) {
		return json(
			{ erro: 'A foto do retrato se troca ou remove no Hall dos Líderes.' },
			{ status: 403 }
		);
	}

	let podeRemover = row.uploadedByPersonId === actor.personId || can(actor, 'settings.manage');

	if (!podeRemover && (ehEscopoDoHall(row.scope) || ehEscopoAudioHall(row.scope))) {
		podeRemover = can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'));
	}

	if (!podeRemover && row.scope === 'evento_anexo') {
		const [vinculo] = await banco
			.select({ groupId: eventTable.groupId })
			.from(eventAttachment)
			.innerJoin(eventTable, eq(eventTable.id, eventAttachment.eventId))
			.where(eq(eventAttachment.fileAssetId, row.id))
			.limit(1);

		podeRemover = vinculo
			? can(actor, 'event.manage', { groupId: vinculo.groupId })
			: can(actor, 'event.manage');
	}

	if (!podeRemover) {
		return json({ erro: 'Sem permissão para remover este arquivo.' }, { status: 403 });
	}

	// Termo que já sustenta um consentimento é prova: o histórico é append-only.
	if (row.scope === 'consentimento') {
		const [usado] = await banco
			.select({ id: consent.id })
			.from(consent)
			.where(eq(consent.evidenceFileId, row.id))
			.limit(1);
		if (usado) {
			return json(
				{ erro: 'Este termo comprova um consentimento registrado e não pode ser removido.' },
				{ status: 409 }
			);
		}
	}

	// Comprovante já lançado também é prova: o financeiro não se apaga, se estorna (RN-21).
	if (row.scope === 'comprovante' && (await movimentacoesDoComprovante(banco, row)).length > 0) {
		return json(
			{ erro: 'Este comprovante é de uma movimentação registrada e não pode ser removido.' },
			{ status: 409 }
		);
	}

	// Imagens do Hall vinculadas a um troféu só saem ao editar ou apagar o troféu.
	if (ehEscopoDoHall(row.scope)) {
		const [[comoArte], [comoFoto]] = await Promise.all([
			banco.select({ id: trophy.id }).from(trophy).where(eq(trophy.artFileId, row.id)).limit(1),
			banco
				.select({ id: trophyPhoto.id })
				.from(trophyPhoto)
				.where(eq(trophyPhoto.fileId, row.id))
				.limit(1)
		]);
		if (comoArte || comoFoto) {
			return json(
				{ erro: 'Esta imagem está vinculada a um troféu e não pode ser removida diretamente.' },
				{ status: 409 }
			);
		}
	}

	// Áudios do Eagles Awards vinculados à biblioteca só saem ao remover o áudio.
	if (ehEscopoAudioHall(row.scope)) {
		const [vinculado] = await banco
			.select({ id: awardAudio.id })
			.from(awardAudio)
			.where(eq(awardAudio.fileId, row.id))
			.limit(1);
		if (vinculado) {
			return json(
				{
					erro: 'Este áudio está salvo na biblioteca do Eagles Awards e não pode ser removido diretamente.'
				},
				{ status: 409 }
			);
		}
	}

	await banco
		.delete(fileAsset)
		.where(and(eq(fileAsset.id, row.id), eq(fileAsset.teamId, actor.teamId)));

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'file.removido',
		entity: 'file_asset',
		entityId: row.id,
		before: {
			scope: row.scope,
			filename: row.filename,
			mimeType: row.mimeType,
			sizeBytes: row.sizeBytes
		},
		userAgent: request.headers.get('user-agent')
	});

	return json({ ok: true, mensagem: 'Arquivo removido.' });
};
