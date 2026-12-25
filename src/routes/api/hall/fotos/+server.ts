import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { fileAsset } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { escopoDoHall } from '$server/hall/acesso';
import { clienteMidias } from '$server/midias/cliente';
import { respostaDeFalhaDasMidias } from '$server/midias/resposta';
import { MAX_BYTES_FOTO_NOME } from '$shared/hall/regras';

/** Onde a foto vai aparecer (campo `uso`). O app antigo não manda, e só tem o Eagles Awards. */
const ESCOPO_DO_USO = new Map([
	['award', 'award_foto'],
	['lider', 'lider_foto']
]);

/**
 * Envia uma foto do Hall (multipart `file`): a de quem não tem cadastro no Eagles Awards ou, com
 * `uso=lider`, a de um retrato do Hall dos Líderes. A imagem passa pelo serviço de mídias (sai
 * sem metadados, até 800 px) e fica guardada até a premiação ou o retrato ser salvo com ela; a
 * que ninguém usar sai na limpeza depois de 24 h.
 */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}
	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: 'Sem permissão para enviar fotos do Hall da Fama.' }, { status: 403 });
	}

	let formData: FormData;
	try {
		formData = await request.formData();
	} catch {
		return json({ erro: 'Formulário de envio inválido.' }, { status: 400 });
	}
	const scope = ESCOPO_DO_USO.get(String(formData.get('uso') ?? 'award'));
	if (!scope) {
		return json({ erro: 'Não dá para usar a foto aí.' }, { status: 400 });
	}
	const arquivo = formData.get('file');
	if (!arquivo || typeof arquivo === 'string') {
		return json({ erro: 'Nenhum arquivo foi enviado.' }, { status: 400 });
	}
	if (arquivo.size === 0) {
		return json({ erro: 'O arquivo enviado está vazio.' }, { status: 400 });
	}
	if (arquivo.size > MAX_BYTES_FOTO_NOME) {
		return json({ erro: 'A foto pode ter até 8 MB.' }, { status: 400 });
	}

	let limpa: Awaited<ReturnType<ReturnType<typeof clienteMidias>['limparImagem']>>;
	try {
		limpa = await clienteMidias().limparImagem(
			new Uint8Array(await arquivo.arrayBuffer()),
			'retrato'
		);
	} catch (e) {
		const resposta = respostaDeFalhaDasMidias(e, 'a foto');
		if (resposta) return resposta;
		throw e;
	}

	const filename = `foto.${limpa.mime === 'image/png' ? 'png' : 'jpg'}`;
	const [criado] = await banco
		.insert(fileAsset)
		.values({
			teamId: actor.teamId,
			scope,
			ownerPersonId: null,
			filename,
			mimeType: limpa.mime,
			sizeBytes: limpa.bytes.byteLength,
			dataBase64: Buffer.from(limpa.bytes).toString('base64'),
			uploadedByPersonId: actor.personId
		})
		.returning({ id: fileAsset.id });

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'file.enviado',
		entity: 'file_asset',
		entityId: criado!.id,
		after: {
			scope,
			filename,
			mimeType: limpa.mime,
			sizeBytes: limpa.bytes.byteLength
		},
		userAgent: request.headers.get('user-agent')
	});

	return json({ arquivo: { id: criado!.id, url: `/api/arquivos/${criado!.id}` } }, { status: 201 });
};
