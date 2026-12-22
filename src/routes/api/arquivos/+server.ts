import { json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '$server/db';
import { consent, fileAsset, person, personProfile } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { MAIORIDADE, idadeEm, validarIdade } from '$server/pessoas/menores';
import { consentimentosVigentes } from '$server/pessoas/consentimento';
import {
	ehEscopoArquivo,
	ehEscopoAudioHall,
	ehEscopoDoHall,
	lerEntradaUpload,
	sanitizarNomeArquivo,
	validarArquivo
} from '$server/arquivos/validacao';
import { ehImagem } from '$server/arquivos/comprimir-webp';
import { limparFoto, limparNaApi } from '$server/arquivos/limpar-foto';
import { trocarExtensao } from '$server/midias/cliente';
import { respostaDeFalhaDasMidias } from '$server/midias/resposta';
import { escopoDoHall } from '$server/hall/acesso';

/**
 * Upload seguro de arquivos (fotos de perfil, comprovantes, termos de consentimento e as
 * imagens e áudios do Hall da Fama). Toda imagem é refeita antes de ser guardada.
 *
 * Aceita tanto `multipart/form-data` (`file`, `scope`) quanto JSON
 * (`{ scope, filename, mimeType?, dataBase64 }`).
 */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const entrada = await lerEntradaUpload(request);
	if (!entrada.ok) {
		return json({ erro: entrada.erro }, { status: 400 });
	}

	if (!ehEscopoArquivo(entrada.scope)) {
		return json(
			{
				erro: 'Escopo de arquivo inválido. Use perfil_foto, comprovante, consentimento, trofeu_arte, trofeu_foto ou award_audio.'
			},
			{ status: 400 }
		);
	}

	// A arte do convite e o anexo só entram pelas rotas do evento: só o serviço de mídias abre
	// as imagens deles.
	if (entrada.scope === 'evento_convite') {
		return json({ erro: 'A arte do convite se envia na página do evento.' }, { status: 400 });
	}
	if (entrada.scope === 'evento_anexo') {
		return json({ erro: 'O anexo se envia na página do evento.' }, { status: 400 });
	}

	// A foto de quem não tem cadastro no Eagles Awards só entra por /api/hall/fotos, limpa
	// pelo serviço de mídias.
	if (entrada.scope === 'award_foto') {
		return json(
			{ erro: 'A foto de quem não tem cadastro se envia na folha do registro.' },
			{ status: 400 }
		);
	}

	const scope = entrada.scope;
	let dataNascimento: string | null = null;
	let consentimentosFoto: ReadonlySet<string> = new Set();

	// Verificação RBAC por escopo (negação por padrão).
	if (scope === 'perfil_foto') {
		if (!can(actor, 'person.view', { personId: actor.personId })) {
			return json({ erro: 'Sem permissão para enviar foto de perfil.' }, { status: 403 });
		}

		// Regra de idade (ADR 0003 / LGPD): menor de 18 anos só guarda foto com
		// os consentimentos `dados_cadastrais` e `foto` do responsável (RN-31).
		const [[pessoa], [perfil]] = await Promise.all([
			banco
				.select({ birthDate: person.birthDate })
				.from(person)
				.where(eq(person.id, actor.personId))
				.limit(1),
			banco
				.select({ birthDate: personProfile.birthDate })
				.from(personProfile)
				.where(eq(personProfile.personId, actor.personId))
				.limit(1)
		]);

		dataNascimento = pessoa?.birthDate ?? perfil?.birthDate ?? null;
		consentimentosFoto = await consentimentosVigentes(banco, actor.personId, dataNascimento);
		const erroIdade = validarIdade(dataNascimento, ['foto'], false, new Date(), consentimentosFoto);
		if (erroIdade) {
			return json({ erro: erroIdade }, { status: 400 });
		}
	} else if (scope === 'consentimento') {
		// Termo de consentimento: quem cuida do cadastro de alguém (ADR 0003).
		const podeCadastro =
			can(actor, 'person.update') || groupsWhere(actor, 'person.update').length > 0;
		if (!podeCadastro) {
			return json({ erro: 'Sem permissão para enviar termos de consentimento.' }, { status: 403 });
		}
	} else if (ehEscopoDoHall(scope) || ehEscopoAudioHall(scope)) {
		// Imagens e áudios do Hall da Fama: quem gerencia o Hall.
		if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
			return json(
				{
					erro: ehEscopoAudioHall(scope)
						? 'Sem permissão para enviar áudios do Eagles Awards.'
						: 'Sem permissão para enviar imagens do Hall da Fama.'
				},
				{ status: 403 }
			);
		}
	} else if (scope === 'comprovante') {
		// Onda 4: quem pede reembolso também anexa o comprovante do que gastou.
		const podeFinanceiro =
			can(actor, 'finance.create') ||
			groupsWhere(actor, 'finance.create').length > 0 ||
			can(actor, 'finance.request', { personId: actor.personId });
		if (!podeFinanceiro) {
			return json({ erro: 'Sem permissão para enviar comprovantes financeiros.' }, { status: 403 });
		}
	} else {
		return json({ erro: 'Sem permissão para enviar este arquivo.' }, { status: 403 });
	}

	const validado = validarArquivo({
		bytes: entrada.bytes,
		filename: entrada.filename,
		mimeType: entrada.mimeType,
		scope
	});

	if (!validado.ok) {
		return json({ erro: validado.erro }, { status: 400 });
	}

	// Toda imagem é refeita, sem o lugar, a data e o aparelho que o celular põe nela. A de perfil
	// (800 px) e as do Hall (1200 px) encolhem; comprovante e termo continuam grandes para ler.
	// PDF e áudio são salvos como recebidos.
	let bytesParaSalvar = validado.bytes;
	let mimeParaSalvar = validado.mimeType;
	let nomeParaSalvar = validado.filename;
	let limpaEm: Date | null = null;
	if (ehImagem(validado.bytes)) {
		const larguraMaxima = scope === 'perfil_foto' ? 800 : ehEscopoDoHall(scope) ? 1200 : null;
		try {
			const limpa =
				larguraMaxima === null
					? await limparFoto(validado.bytes)
					: await limparNaApi(validado.bytes, { larguraMaxima });
			bytesParaSalvar = limpa.bytes;
			mimeParaSalvar = limpa.mime;
			nomeParaSalvar = sanitizarNomeArquivo(
				trocarExtensao(validado.filename, limpa.mime),
				limpa.mime
			);
			limpaEm = new Date();
		} catch (e) {
			const resposta = respostaDeFalhaDasMidias(e, 'a foto');
			if (resposta) return resposta;
			throw e;
		}
	}

	const [criado] = await banco
		.insert(fileAsset)
		.values({
			teamId: actor.teamId,
			scope,
			ownerPersonId: scope === 'perfil_foto' ? actor.personId : null,
			filename: nomeParaSalvar,
			mimeType: mimeParaSalvar,
			sizeBytes: bytesParaSalvar.byteLength,
			dataBase64: Buffer.from(
				bytesParaSalvar.buffer,
				bytesParaSalvar.byteOffset,
				bytesParaSalvar.byteLength
			).toString('base64'),
			limpaEm,
			uploadedByPersonId: actor.personId
		})
		.returning({
			id: fileAsset.id,
			filename: fileAsset.filename,
			mimeType: fileAsset.mimeType,
			sizeBytes: fileAsset.sizeBytes,
			scope: fileAsset.scope
		});

	if (!criado) {
		return json({ erro: 'Não foi possível salvar o arquivo.' }, { status: 500 });
	}

	// RNF-09: a foto de perfil enviada pelo próprio adulto é o consentimento
	// dele (titular). Fica registrado, e revogá-lo remove a foto (RN-34).
	if (
		scope === 'perfil_foto' &&
		dataNascimento !== null &&
		idadeEm(dataNascimento) >= MAIORIDADE &&
		!consentimentosFoto.has('foto')
	) {
		await banco.insert(consent).values({
			teamId: actor.teamId,
			personId: actor.personId,
			kind: 'foto',
			action: 'concedido',
			grantedBy: 'titular',
			notes: 'Registrado ao enviar a própria foto de perfil.',
			collectedByPersonId: actor.personId
		});
	}

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'file.enviado',
		entity: 'file_asset',
		entityId: criado.id,
		after: {
			scope: criado.scope,
			filename: criado.filename,
			mimeType: criado.mimeType,
			sizeBytes: criado.sizeBytes
		},
		userAgent: request.headers.get('user-agent')
	});

	return json(
		{
			ok: true,
			arquivo: {
				id: criado.id,
				url: `/api/arquivos/${criado.id}`,
				filename: nomeParaSalvar,
				mimeType: mimeParaSalvar,
				sizeBytes: bytesParaSalvar.byteLength,
				scope: criado.scope
			}
		},
		{ status: 201 }
	);
};
