import { json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { db, type Database } from '$server/db';
import { event as eventTable, fileAsset } from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can, type Actor } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { clienteMidias } from '$server/midias/cliente';
import { respostaDeFalhaDasMidias } from '$server/midias/resposta';
import { MAX_BYTES_ARTE } from '$shared/convite';

/** O evento da equipe, se quem pede pode gerenciá-lo; senão a resposta de erro. */
async function eventoGerenciavel(
	banco: Database,
	actor: Actor,
	eventoId: string | undefined
): Promise<{ id: string } | Response> {
	if (!eventoId || !isUuid(eventoId)) {
		return json({ erro: 'Identificador de evento inválido.' }, { status: 400 });
	}
	const [evento] = await banco
		.select({ id: eventTable.id, groupId: eventTable.groupId })
		.from(eventTable)
		.where(and(eq(eventTable.id, eventoId), eq(eventTable.teamId, actor.teamId)))
		.limit(1);
	if (!evento) {
		return json({ erro: 'Evento não encontrado.' }, { status: 404 });
	}
	if (!can(actor, 'event.manage', { groupId: evento.groupId })) {
		return json(
			{ erro: 'Sem permissão para mudar a arte do convite deste evento.' },
			{ status: 403 }
		);
	}
	return evento;
}

/**
 * Envia ou troca a arte do convite (multipart `file`). A imagem passa pelo
 * serviço de mídias (sai sem metadados, até 3 MB) e a anterior é apagada.
 */
export const POST = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}
	const { actor } = auth;
	const evento = await eventoGerenciavel(banco, actor, params.id);
	if (evento instanceof Response) return evento;

	let formData: FormData;
	try {
		formData = await request.formData();
	} catch {
		return json({ erro: 'Formulário de envio inválido.' }, { status: 400 });
	}
	const arquivo = formData.get('file');
	if (!arquivo || typeof arquivo === 'string') {
		return json({ erro: 'Nenhum arquivo foi enviado.' }, { status: 400 });
	}
	if (arquivo.size === 0) {
		return json({ erro: 'O arquivo enviado está vazio.' }, { status: 400 });
	}
	if (arquivo.size > MAX_BYTES_ARTE) {
		return json({ erro: 'A arte pode ter até 8 MB.' }, { status: 400 });
	}

	let limpa: Awaited<ReturnType<ReturnType<typeof clienteMidias>['limparImagem']>>;
	try {
		limpa = await clienteMidias().limparImagem(new Uint8Array(await arquivo.arrayBuffer()), 'arte');
	} catch (e) {
		const resposta = respostaDeFalhaDasMidias(e, 'a arte');
		if (resposta) return resposta;
		throw e;
	}

	const resultado = await banco.transaction(async (tx) => {
		const [atual] = await tx
			.select({ conviteArquivoId: eventTable.conviteArquivoId })
			.from(eventTable)
			.where(eq(eventTable.id, evento.id))
			.for('update');
		const [novo] = await tx
			.insert(fileAsset)
			.values({
				teamId: actor.teamId,
				scope: 'evento_convite',
				ownerPersonId: null,
				filename: `arte-do-convite.${limpa.mime === 'image/png' ? 'png' : 'jpg'}`,
				mimeType: limpa.mime,
				sizeBytes: limpa.bytes.byteLength,
				dataBase64: Buffer.from(limpa.bytes).toString('base64'),
				uploadedByPersonId: actor.personId
			})
			.returning({ id: fileAsset.id });
		await tx
			.update(eventTable)
			.set({ conviteArquivoId: novo!.id })
			.where(eq(eventTable.id, evento.id));
		const anterior = atual?.conviteArquivoId ?? null;
		if (anterior) await tx.delete(fileAsset).where(eq(fileAsset.id, anterior));
		return { id: novo!.id, anterior };
	});

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'event.convite_arte_alterada',
		entity: 'event',
		entityId: evento.id,
		before: { arquivoId: resultado.anterior },
		after: { arquivoId: resultado.id, mimeType: limpa.mime, sizeBytes: limpa.bytes.byteLength },
		userAgent: request.headers.get('user-agent')
	});

	return json({ arteUrl: `/api/arquivos/${resultado.id}` });
};

/** Tira a arte do convite (o arquivo é apagado). Sem arte, não faz nada. */
export const DELETE = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}
	const { actor } = auth;
	const evento = await eventoGerenciavel(banco, actor, params.id);
	if (evento instanceof Response) return evento;

	const anterior = await banco.transaction(async (tx) => {
		const [atual] = await tx
			.select({ conviteArquivoId: eventTable.conviteArquivoId })
			.from(eventTable)
			.where(eq(eventTable.id, evento.id))
			.for('update');
		if (!atual?.conviteArquivoId) return null;
		await tx.update(eventTable).set({ conviteArquivoId: null }).where(eq(eventTable.id, evento.id));
		await tx.delete(fileAsset).where(eq(fileAsset.id, atual.conviteArquivoId));
		return atual.conviteArquivoId;
	});

	if (anterior) {
		await audit(banco, {
			teamId: actor.teamId,
			actorPersonId: actor.personId,
			action: 'event.convite_arte_removida',
			entity: 'event',
			entityId: evento.id,
			before: { arquivoId: anterior },
			userAgent: request.headers.get('user-agent')
		});
	}

	return new Response(null, { status: 204 });
};
