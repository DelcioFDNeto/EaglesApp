/**
 * Troféus do Hall da Fama: a estante, o cadastro (com a arte do evento e até 8 fotos), a
 * edição e a exclusão. As imagens são `file_asset` dos escopos `trofeu_arte` e `trofeu_foto`;
 * a que sai de um troféu é apagada junto, na mesma transação.
 */
import { and, asc, desc, eq, gte, inArray, lt, ne } from 'drizzle-orm';
import type { Database } from '../db';
import { event as eventTable, fileAsset, trophy, trophyPhoto } from '../db/schema';
import type { Actor } from '../policy/policy';
import { filtroVisibilidadeEventos, podeVerEvento } from '../eventos/publico';
import type { Emblema, Forma, FormatoArte, Metal } from '$shared/hall/colecao';
import type { TrofeuEntrada } from '$shared/hall/esquemas';
import type { EventoParaTrofeuApi, TrofeuApi } from '$shared/hall/tipos';
import { falha, type Resultado } from './respostas';

const urlDoArquivo = (id: string) => `/api/arquivos/${id}`;

export async function listarTrofeus(banco: Database, actor: Actor): Promise<TrofeuApi[]> {
	const linhas = await banco
		.select({
			id: trophy.id,
			nome: trophy.name,
			ano: trophy.year,
			eventoNome: trophy.eventName,
			forma: trophy.shape,
			emblema: trophy.emblem,
			metal: trophy.metal,
			arteId: trophy.artFileId,
			arteFormato: trophy.artFormat,
			texto: trophy.story,
			eventoId: eventTable.id,
			eventoTitulo: eventTable.title,
			eventoGrupoId: eventTable.groupId,
			eventoResponsavelId: eventTable.responsiblePersonId,
			eventoPublico: eventTable.audienceScope
		})
		.from(trophy)
		.leftJoin(eventTable, eq(eventTable.id, trophy.eventId))
		.where(eq(trophy.teamId, actor.teamId))
		.orderBy(desc(trophy.year), asc(trophy.createdAt), asc(trophy.id));
	if (linhas.length === 0) return [];

	const fotos = await banco
		.select({ trofeuId: trophyPhoto.trophyId, arquivoId: trophyPhoto.fileId })
		.from(trophyPhoto)
		.where(
			inArray(
				trophyPhoto.trophyId,
				linhas.map((l) => l.id)
			)
		)
		.orderBy(asc(trophyPhoto.position));
	const fotosDe = new Map<string, TrofeuApi['fotos']>();
	for (const f of fotos) {
		const lista = fotosDe.get(f.trofeuId) ?? [];
		lista.push({ arquivoId: f.arquivoId, url: urlDoArquivo(f.arquivoId) });
		fotosDe.set(f.trofeuId, lista);
	}

	// O mesmo evento em vários troféus pergunta uma vez só.
	const veEvento = new Map<string, Promise<boolean>>();
	const podeAbrir = (l: (typeof linhas)[number]) => {
		const id = l.eventoId!;
		if (!veEvento.has(id)) {
			veEvento.set(
				id,
				podeVerEvento(banco, actor, {
					id,
					groupId: l.eventoGrupoId,
					responsiblePersonId: l.eventoResponsavelId,
					audienceScope: l.eventoPublico!
				})
			);
		}
		return veEvento.get(id)!;
	};

	return Promise.all(
		linhas.map(async (l): Promise<TrofeuApi> => {
			let evento: TrofeuApi['evento'] = null;
			if (l.eventoId) {
				evento = { titulo: l.eventoTitulo!, id: (await podeAbrir(l)) ? l.eventoId : null };
			} else if (l.eventoNome) {
				evento = { titulo: l.eventoNome, id: null };
			}
			return {
				id: l.id,
				nome: l.nome,
				ano: l.ano,
				evento,
				forma: l.forma as Forma,
				emblema: l.emblema as Emblema,
				metal: l.metal as Metal,
				arte: l.arteId
					? {
							arquivoId: l.arteId,
							url: urlDoArquivo(l.arteId),
							formato: (l.arteFormato ?? 'quadrado') as FormatoArte
						}
					: null,
				texto: l.texto,
				fotos: fotosDe.get(l.id) ?? []
			};
		})
	);
}

/** Cadastra (`id` ausente) ou edita um troféu. Tudo numa transação. */
export async function salvarTrofeu(
	banco: Database,
	actor: Actor,
	entrada: TrofeuEntrada,
	id?: string
): Promise<Resultado<{ id: string }>> {
	return banco.transaction(async (tx) => {
		let arteAnterior: string | null = null;
		let fotosAnteriores: string[] = [];
		if (id) {
			const [atual] = await tx
				.select({ arteId: trophy.artFileId })
				.from(trophy)
				.where(and(eq(trophy.id, id), eq(trophy.teamId, actor.teamId)))
				.limit(1);
			if (!atual) return falha(404, 'Troféu não encontrado.');
			arteAnterior = atual.arteId;
			fotosAnteriores = (
				await tx
					.select({ arquivoId: trophyPhoto.fileId })
					.from(trophyPhoto)
					.where(eq(trophyPhoto.trophyId, id))
			).map((f) => f.arquivoId);
		}

		if (entrada.eventoId) {
			const [evento] = await tx
				.select({ id: eventTable.id })
				.from(eventTable)
				.where(and(eq(eventTable.id, entrada.eventoId), eq(eventTable.teamId, actor.teamId)))
				.limit(1);
			if (!evento) return falha(400, 'Evento não encontrado.');
		}

		const arteId = entrada.arte?.arquivoId ?? null;
		const imagens = [...(arteId ? [arteId] : []), ...entrada.fotos];
		if (new Set(imagens).size !== imagens.length) return falha(400, 'Imagem não encontrada.');
		if (imagens.length > 0) {
			const arquivos = await tx
				.select({ id: fileAsset.id, scope: fileAsset.scope })
				.from(fileAsset)
				.where(and(inArray(fileAsset.id, imagens), eq(fileAsset.teamId, actor.teamId)));
			const escopo = new Map(arquivos.map((a) => [a.id, a.scope]));
			if (
				(arteId && escopo.get(arteId) !== 'trofeu_arte') ||
				entrada.fotos.some((f) => escopo.get(f) !== 'trofeu_foto')
			) {
				return falha(400, 'Imagem não encontrada.');
			}

			const [comoArte] = await tx
				.select({ id: trophy.id })
				.from(trophy)
				.where(and(inArray(trophy.artFileId, imagens), id ? ne(trophy.id, id) : undefined))
				.limit(1);
			const [comoFoto] = await tx
				.select({ id: trophyPhoto.id })
				.from(trophyPhoto)
				.where(
					and(inArray(trophyPhoto.fileId, imagens), id ? ne(trophyPhoto.trophyId, id) : undefined)
				)
				.limit(1);
			if (comoArte || comoFoto) return falha(400, 'Esta imagem já está em outro troféu.');
		}

		const valores = {
			name: entrada.nome,
			year: entrada.ano,
			eventId: entrada.eventoId,
			// Com um evento da agenda, o nome vem dele.
			eventName: entrada.eventoId ? null : entrada.eventoNome,
			shape: entrada.forma,
			emblem: entrada.emblema,
			metal: entrada.metal,
			artFileId: arteId,
			artFormat: entrada.arte?.formato ?? null,
			story: entrada.texto
		};

		let trofeuId: string;
		if (id) {
			await tx
				.update(trophy)
				.set({ ...valores, updatedAt: new Date() })
				.where(eq(trophy.id, id));
			await tx.delete(trophyPhoto).where(eq(trophyPhoto.trophyId, id));
			trofeuId = id;
		} else {
			const [novo] = await tx
				.insert(trophy)
				.values({ ...valores, teamId: actor.teamId, createdByPersonId: actor.personId })
				.returning({ id: trophy.id });
			trofeuId = novo!.id;
		}

		if (entrada.fotos.length > 0) {
			await tx
				.insert(trophyPhoto)
				.values(
					entrada.fotos.map((fileId, position) => ({ trophyId: trofeuId, fileId, position }))
				);
		}

		// A arte trocada ou tirada e as fotos tiradas não ficam sobrando no banco.
		const sairam = [
			...(arteAnterior && arteAnterior !== arteId ? [arteAnterior] : []),
			...fotosAnteriores.filter((f) => !entrada.fotos.includes(f))
		];
		if (sairam.length > 0) {
			await tx
				.delete(fileAsset)
				.where(and(inArray(fileAsset.id, sairam), eq(fileAsset.teamId, actor.teamId)));
		}

		return { ok: true, valor: { id: trofeuId } };
	});
}

/** Apaga o troféu e, na mesma transação, a arte e as fotos dele. */
export async function apagarTrofeu(
	banco: Database,
	actor: Actor,
	id: string
): Promise<Resultado<{ nome: string; ano: number }>> {
	return banco.transaction(async (tx) => {
		const [atual] = await tx
			.select({ nome: trophy.name, ano: trophy.year, arteId: trophy.artFileId })
			.from(trophy)
			.where(and(eq(trophy.id, id), eq(trophy.teamId, actor.teamId)))
			.limit(1);
		if (!atual) return falha(404, 'Troféu não encontrado.');

		const fotos = await tx
			.select({ arquivoId: trophyPhoto.fileId })
			.from(trophyPhoto)
			.where(eq(trophyPhoto.trophyId, id));
		await tx.delete(trophy).where(eq(trophy.id, id));

		const arquivos = [...(atual.arteId ? [atual.arteId] : []), ...fotos.map((f) => f.arquivoId)];
		if (arquivos.length > 0) {
			await tx
				.delete(fileAsset)
				.where(and(inArray(fileAsset.id, arquivos), eq(fileAsset.teamId, actor.teamId)));
		}
		return { ok: true, valor: { nome: atual.nome, ano: atual.ano } };
	});
}

/**
 * Eventos da agenda que o cadastro oferece: os da equipe que começam no ano (no relógio de
 * Brasília, -03:00 fixo como em `src/lib/shared/financeiro/meses.ts`), sem os cancelados e só
 * os que a pessoa enxerga, do mais recente ao mais antigo.
 */
export async function eventosParaTrofeu(
	banco: Database,
	actor: Actor,
	ano: number
): Promise<EventoParaTrofeuApi[]> {
	const inicio = new Date(`${String(ano).padStart(4, '0')}-01-01T03:00:00Z`);
	const fim = new Date(inicio);
	fim.setUTCFullYear(ano + 1);

	const linhas = await banco
		.select({ id: eventTable.id, titulo: eventTable.title, inicio: eventTable.startsAt })
		.from(eventTable)
		.where(
			and(
				eq(eventTable.teamId, actor.teamId),
				gte(eventTable.startsAt, inicio),
				lt(eventTable.startsAt, fim),
				ne(eventTable.status, 'cancelled'),
				await filtroVisibilidadeEventos(banco, actor)
			)
		)
		.orderBy(desc(eventTable.startsAt));
	return linhas.map((l) => ({ id: l.id, titulo: l.titulo, inicio: l.inicio.toISOString() }));
}
