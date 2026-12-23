import { json } from '@sveltejs/kit';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '$server/db';
import { event as eventTable, eventAttachment, fileAsset } from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { podeVerEvento } from '$server/eventos/publico';
import { audit } from '$server/audit/log';
import { lerEntradaUpload, sanitizarNomeArquivo, validarArquivo } from '$server/arquivos/validacao';
import { clienteMidias, trocarExtensao } from '$server/midias/cliente';
import { respostaDeFalhaDasMidias } from '$server/midias/resposta';

/**
 * Lista os anexos de um evento (roteiros, avisos em PDF, mapas em imagem).
 */
export const GET = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const eventoId = params.id;
	if (!isUuid(eventoId)) {
		return json({ erro: 'Identificador de evento inválido.' }, { status: 400 });
	}

	const [evento] = await banco
		.select({
			id: eventTable.id,
			groupId: eventTable.groupId,
			responsiblePersonId: eventTable.responsiblePersonId,
			audienceScope: eventTable.audienceScope
		})
		.from(eventTable)
		.where(and(eq(eventTable.id, eventoId), eq(eventTable.teamId, actor.teamId)))
		.limit(1);

	if (!evento) {
		return json({ erro: 'Evento não encontrado.' }, { status: 404 });
	}

	if (!(await podeVerEvento(banco, actor, evento))) {
		return json({ erro: 'Sem permissão para ver os anexos deste evento.' }, { status: 403 });
	}

	const linhas = await banco
		.select({
			id: eventAttachment.id,
			fileAssetId: eventAttachment.fileAssetId,
			titulo: eventAttachment.title,
			filename: fileAsset.filename,
			mimeType: fileAsset.mimeType,
			sizeBytes: fileAsset.sizeBytes,
			criadoEm: eventAttachment.createdAt
		})
		.from(eventAttachment)
		.innerJoin(fileAsset, eq(fileAsset.id, eventAttachment.fileAssetId))
		.where(eq(eventAttachment.eventId, evento.id))
		.orderBy(desc(eventAttachment.createdAt));

	return json({
		anexos: linhas.map((a) => ({
			id: a.id,
			fileAssetId: a.fileAssetId,
			titulo: a.titulo,
			url: `/api/arquivos/${a.fileAssetId}`,
			filename: a.filename,
			mimeType: a.mimeType,
			sizeBytes: a.sizeBytes,
			criadoEm: a.criadoEm
		}))
	});
};

/**
 * Adiciona um anexo (PDF ou imagem até 3 MB) a um evento.
 * Aceita `multipart/form-data` (`file`, `titulo?`) ou JSON (`{ filename, mimeType?, dataBase64, titulo? }`).
 * Imagem passa antes pelo serviço de mídias (sai sem EXIF nem localização); PDF vai como veio.
 */
export const POST = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const eventoId = params.id;
	if (!isUuid(eventoId)) {
		return json({ erro: 'Identificador de evento inválido.' }, { status: 400 });
	}

	const [evento] = await banco
		.select({
			id: eventTable.id,
			groupId: eventTable.groupId
		})
		.from(eventTable)
		.where(and(eq(eventTable.id, eventoId), eq(eventTable.teamId, actor.teamId)))
		.limit(1);

	if (!evento) {
		return json({ erro: 'Evento não encontrado.' }, { status: 404 });
	}

	if (!can(actor, 'event.manage', { groupId: evento.groupId })) {
		return json({ erro: 'Sem permissão para adicionar anexos a este evento.' }, { status: 403 });
	}

	const entrada = await lerEntradaUpload(request);
	if (!entrada.ok) {
		return json({ erro: entrada.erro }, { status: 400 });
	}

	const validado = validarArquivo({
		bytes: entrada.bytes,
		filename: entrada.filename,
		mimeType: entrada.mimeType,
		scope: 'evento_anexo'
	});

	if (!validado.ok) {
		return json({ erro: validado.erro }, { status: 400 });
	}

	const tituloBruto = entrada.titulo?.trim() ?? '';
	if (tituloBruto.length > 160) {
		return json({ erro: 'O título do anexo deve ter no máximo 160 caracteres.' }, { status: 400 });
	}

	const guardar: { filename: string; mimeType: string; sizeBytes: number; dataBase64: string } = {
		filename: validado.filename,
		mimeType: validado.mimeType,
		sizeBytes: validado.sizeBytes,
		dataBase64: validado.dataBase64
	};
	if (validado.mimeType.startsWith('image/')) {
		try {
			const limpa = await clienteMidias().limparImagem(validado.bytes, 'anexo');
			guardar.filename = sanitizarNomeArquivo(
				trocarExtensao(validado.filename, limpa.mime),
				limpa.mime
			);
			guardar.mimeType = limpa.mime;
			guardar.sizeBytes = limpa.bytes.byteLength;
			guardar.dataBase64 = Buffer.from(limpa.bytes).toString('base64');
		} catch (e) {
			const resposta = respostaDeFalhaDasMidias(e, 'a imagem');
			if (resposta) return resposta;
			throw e;
		}
	}
	const titulo = tituloBruto || guardar.filename;

	const resultado = await banco.transaction(async (tx) => {
		const [arquivo] = await tx
			.insert(fileAsset)
			.values({
				teamId: actor.teamId,
				scope: 'evento_anexo',
				ownerPersonId: null,
				filename: guardar.filename,
				mimeType: guardar.mimeType,
				sizeBytes: guardar.sizeBytes,
				dataBase64: guardar.dataBase64,
				limpaEm: guardar.mimeType.startsWith('image/') ? new Date() : null,
				uploadedByPersonId: actor.personId
			})
			.returning({
				id: fileAsset.id,
				filename: fileAsset.filename,
				mimeType: fileAsset.mimeType,
				sizeBytes: fileAsset.sizeBytes
			});

		if (!arquivo) return null;

		const [anexo] = await tx
			.insert(eventAttachment)
			.values({
				eventId: evento.id,
				fileAssetId: arquivo.id,
				title: titulo,
				uploadedByPersonId: actor.personId
			})
			.returning({
				id: eventAttachment.id,
				title: eventAttachment.title,
				createdAt: eventAttachment.createdAt
			});

		if (!anexo) return null;
		return { arquivo, anexo };
	});

	if (!resultado) {
		return json({ erro: 'Não foi possível salvar o anexo.' }, { status: 500 });
	}

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'event.anexo_adicionado',
		entity: 'event_attachment',
		entityId: resultado.anexo.id,
		after: {
			eventId: evento.id,
			fileAssetId: resultado.arquivo.id,
			titulo: resultado.anexo.title,
			filename: resultado.arquivo.filename,
			mimeType: resultado.arquivo.mimeType,
			sizeBytes: resultado.arquivo.sizeBytes
		},
		userAgent: request.headers.get('user-agent')
	});

	return json(
		{
			ok: true,
			anexo: {
				id: resultado.anexo.id,
				fileAssetId: resultado.arquivo.id,
				titulo: resultado.anexo.title,
				url: `/api/arquivos/${resultado.arquivo.id}`,
				filename: resultado.arquivo.filename,
				mimeType: resultado.arquivo.mimeType,
				sizeBytes: resultado.arquivo.sizeBytes,
				criadoEm: resultado.anexo.createdAt
			}
		},
		{ status: 201 }
	);
};
