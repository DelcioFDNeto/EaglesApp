/**
 * Biblioteca de áudios personalizados do Eagles Awards (aplausos, suspense, tambores,
 * fanfarras, comédia, drama e reações livres). Cada áudio referencia um `file_asset`
 * de escopo `award_audio` da mesma equipe.
 */
import { and, asc, count, eq, inArray, ne } from 'drizzle-orm';
import type { Database } from '../db';
import { awardAudio, awardCategory, awardEdition, fileAsset } from '../db/schema';
import type { Actor } from '../policy/policy';
import {
	EFEITO_SOM_PADRAO,
	LIMITE_AUDIOS_AWARD,
	chaveAudioCustom,
	type SlotAudioAward,
	type TipoAudioAward
} from '$shared/hall/aguias-awards';
import type { AudioAwardCriarEntrada, AudioAwardEditarEntrada } from '$shared/hall/esquemas';
import type { AudioAwardApi } from '$shared/hall/tipos';
import { falha, type Resultado } from './respostas';

const NAO_ENCONTRADO = 'Áudio não encontrado.';

function mapear(row: {
	id: string;
	fileId: string;
	nome: string;
	tipo: string;
	padraoDe: string | null;
	mimeType: string;
	tamanhoBytes: number;
}): AudioAwardApi {
	return {
		id: row.id,
		arquivoId: row.fileId,
		nome: row.nome,
		tipo: row.tipo as TipoAudioAward,
		padraoDe: (row.padraoDe as SlotAudioAward | null) ?? null,
		url: `/api/arquivos/${row.fileId}`,
		mimeType: row.mimeType,
		tamanhoBytes: row.tamanhoBytes
	};
}

/** Lista todos os áudios personalizados da equipe, na ordem em que foram adicionados. */
export async function listarAudios(banco: Database, teamId: string): Promise<AudioAwardApi[]> {
	const linhas = await banco
		.select({
			id: awardAudio.id,
			fileId: awardAudio.fileId,
			nome: awardAudio.name,
			tipo: awardAudio.kind,
			padraoDe: awardAudio.slot,
			mimeType: fileAsset.mimeType,
			tamanhoBytes: fileAsset.sizeBytes
		})
		.from(awardAudio)
		.innerJoin(fileAsset, eq(fileAsset.id, awardAudio.fileId))
		.where(eq(awardAudio.teamId, teamId))
		.orderBy(asc(awardAudio.createdAt), asc(awardAudio.name));
	return linhas.map(mapear);
}

/** Cria um áudio personalizado a partir de um `file_asset` já enviado com escopo `award_audio`. */
export async function criarAudio(
	banco: Database,
	actor: Actor,
	entrada: AudioAwardCriarEntrada
): Promise<Resultado<AudioAwardApi>> {
	return banco.transaction(async (tx) => {
		const [totalRow] = await tx
			.select({ total: count() })
			.from(awardAudio)
			.where(eq(awardAudio.teamId, actor.teamId));
		if (Number(totalRow?.total ?? 0) >= LIMITE_AUDIOS_AWARD) {
			return falha(
				400,
				`A biblioteca suporta no máximo ${LIMITE_AUDIOS_AWARD} áudios personalizados.`
			);
		}

		const [arquivo] = await tx
			.select({
				id: fileAsset.id,
				scope: fileAsset.scope,
				mimeType: fileAsset.mimeType,
				sizeBytes: fileAsset.sizeBytes
			})
			.from(fileAsset)
			.where(and(eq(fileAsset.id, entrada.arquivoId), eq(fileAsset.teamId, actor.teamId)))
			.limit(1);
		if (!arquivo || arquivo.scope !== 'award_audio') {
			return falha(400, 'Arquivo de áudio inválido ou não encontrado.');
		}

		const [jaUsado] = await tx
			.select({ id: awardAudio.id })
			.from(awardAudio)
			.where(eq(awardAudio.fileId, arquivo.id))
			.limit(1);
		if (jaUsado) {
			return falha(409, 'Este arquivo já está cadastrado na biblioteca de áudios.');
		}

		// Se este áudio assumir um slot padrão (cortina/suspense/vencedor), libera o anterior.
		if (entrada.padraoDe) {
			await tx
				.update(awardAudio)
				.set({ slot: null })
				.where(and(eq(awardAudio.teamId, actor.teamId), eq(awardAudio.slot, entrada.padraoDe)));
		}

		const [criado] = await tx
			.insert(awardAudio)
			.values({
				teamId: actor.teamId,
				fileId: arquivo.id,
				name: entrada.nome,
				kind: entrada.tipo,
				slot: entrada.padraoDe,
				createdByPersonId: actor.personId
			})
			.returning({
				id: awardAudio.id,
				fileId: awardAudio.fileId,
				nome: awardAudio.name,
				tipo: awardAudio.kind,
				padraoDe: awardAudio.slot
			});

		return {
			ok: true as const,
			valor: mapear({
				...criado!,
				mimeType: arquivo.mimeType,
				tamanhoBytes: arquivo.sizeBytes
			})
		};
	});
}

/** Atualiza nome, tipo ou slot padrão de um áudio personalizado da equipe. */
export async function editarAudio(
	banco: Database,
	actor: Actor,
	id: string,
	entrada: AudioAwardEditarEntrada
): Promise<Resultado<{ antes: AudioAwardApi; depois: AudioAwardApi }>> {
	return banco.transaction(async (tx) => {
		const [atual] = await tx
			.select({
				id: awardAudio.id,
				fileId: awardAudio.fileId,
				nome: awardAudio.name,
				tipo: awardAudio.kind,
				padraoDe: awardAudio.slot,
				mimeType: fileAsset.mimeType,
				tamanhoBytes: fileAsset.sizeBytes
			})
			.from(awardAudio)
			.innerJoin(fileAsset, eq(fileAsset.id, awardAudio.fileId))
			.where(and(eq(awardAudio.id, id), eq(awardAudio.teamId, actor.teamId)))
			.limit(1);
		if (!atual) return falha(404, NAO_ENCONTRADO);

		const novoSlot = entrada.padraoDe !== undefined ? entrada.padraoDe : atual.padraoDe;
		if (novoSlot) {
			await tx
				.update(awardAudio)
				.set({ slot: null })
				.where(
					and(
						eq(awardAudio.teamId, actor.teamId),
						eq(awardAudio.slot, novoSlot),
						ne(awardAudio.id, id)
					)
				);
		}

		const [atualizado] = await tx
			.update(awardAudio)
			.set({
				name: entrada.nome ?? atual.nome,
				kind: entrada.tipo ?? atual.tipo,
				slot: novoSlot
			})
			.where(and(eq(awardAudio.id, id), eq(awardAudio.teamId, actor.teamId)))
			.returning({
				id: awardAudio.id,
				fileId: awardAudio.fileId,
				nome: awardAudio.name,
				tipo: awardAudio.kind,
				padraoDe: awardAudio.slot
			});

		return {
			ok: true as const,
			valor: {
				antes: mapear(atual),
				depois: mapear({
					...atualizado!,
					mimeType: atual.mimeType,
					tamanhoBytes: atual.tamanhoBytes
				})
			}
		};
	});
}

/**
 * Remove um áudio personalizado, devolve para a fanfarra padrão qualquer categoria
 * que o referenciava e apaga o arquivo subjacente no `file_asset`.
 */
export async function apagarAudio(
	banco: Database,
	actor: Actor,
	id: string
): Promise<Resultado<AudioAwardApi>> {
	return banco.transaction(async (tx) => {
		const [atual] = await tx
			.select({
				id: awardAudio.id,
				fileId: awardAudio.fileId,
				nome: awardAudio.name,
				tipo: awardAudio.kind,
				padraoDe: awardAudio.slot,
				mimeType: fileAsset.mimeType,
				tamanhoBytes: fileAsset.sizeBytes
			})
			.from(awardAudio)
			.innerJoin(fileAsset, eq(fileAsset.id, awardAudio.fileId))
			.where(and(eq(awardAudio.id, id), eq(awardAudio.teamId, actor.teamId)))
			.limit(1);
		if (!atual) return falha(404, NAO_ENCONTRADO);

		const edicoes = await tx
			.select({ id: awardEdition.id })
			.from(awardEdition)
			.where(eq(awardEdition.teamId, actor.teamId));
		if (edicoes.length > 0) {
			await tx
				.update(awardCategory)
				.set({ soundEffect: EFEITO_SOM_PADRAO })
				.where(
					and(
						inArray(
							awardCategory.editionId,
							edicoes.map((e) => e.id)
						),
						eq(awardCategory.soundEffect, chaveAudioCustom(atual.id))
					)
				);
		}

		await tx
			.delete(awardAudio)
			.where(and(eq(awardAudio.id, atual.id), eq(awardAudio.teamId, actor.teamId)));
		await tx
			.delete(fileAsset)
			.where(and(eq(fileAsset.id, atual.fileId), eq(fileAsset.teamId, actor.teamId)));

		return { ok: true as const, valor: mapear(atual) };
	});
}
