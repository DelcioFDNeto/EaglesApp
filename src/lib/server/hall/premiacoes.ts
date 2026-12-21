/**
 * Eagles Awards: a premiação de cada ano, com categorias, registros (uma pessoa ou um grupo
 * de até 4) e o vencedor de cada categoria. Quem gerencia o Hall cria, preenche, publica,
 * volta para rascunho e apaga. O conteúdo é trocado inteiro a cada gravação, com controle de
 * revisão para duas pessoas não apagarem o trabalho uma da outra.
 */
import { and, asc, desc, eq, inArray, isNull, lt } from 'drizzle-orm';
import type { Database } from '../db';
import {
	awardAudio,
	awardCategory,
	awardEdition,
	awardEntry,
	awardEntryMember,
	fileAsset,
	groupMember,
	person,
	personProfile
} from '../db/schema';
import { uuidv7 } from '../db/id';
import type { Actor } from '../policy/policy';
import { naoEhMaster } from '../lideranca/regras';
import { podeVerFotoDePerfil } from '../arquivos/fotos';
import { audit } from '../audit/log';
import {
	buscarAguiaAward,
	idDoAudioCustom,
	normalizarEfeitoSom,
	type ChaveAguiaAward
} from '$shared/hall/aguias-awards';
import { nomeDoTemaVisual, normalizarConfigVisual } from '$shared/hall/visual';
import { problemasDaEdicao, type CategoriaRegra } from '$shared/hall/regras';
import type { EdicaoEntrada } from '$shared/hall/esquemas';
import type {
	CategoriaApi,
	EdicaoApi,
	PessoaParaIndicarApi,
	RegistroApi,
	ResumoEdicaoApi
} from '$shared/hall/tipos';
import { falha, type Resultado } from './respostas';

type Situacao = EdicaoApi['situacao'];

const NAO_ENCONTRADA = 'Premiação não encontrada.';

/** Só registro de 2 pessoas ou mais tem nome de grupo. */
const nomeDoGrupo = (nome: string | null, membros: number) =>
	membros >= 2 && nome?.trim() ? nome.trim() : null;

function codigoDoErro(erro: unknown): string | undefined {
	const e = erro as { code?: string; cause?: { code?: string } };
	return e?.code ?? e?.cause?.code;
}

async function edicaoDoAno(banco: Database, teamId: string, ano: number) {
	const [edicao] = await banco
		.select({
			id: awardEdition.id,
			status: awardEdition.status,
			revisao: awardEdition.revision,
			publicadaEm: awardEdition.publishedAt,
			visualConfig: awardEdition.visualConfig
		})
		.from(awardEdition)
		.where(and(eq(awardEdition.teamId, teamId), eq(awardEdition.year, ano)))
		.limit(1);
	return edicao ?? null;
}

/**
 * Categorias, registros e membros pela posição; o nome da pessoa é o do cadastro hoje. A foto vai
 * para quem pode vê-la no app, também na cerimônia: o app é só da equipe, e o telão mostra as
 * mesmas fotos, inclusive de menores (decisão da liderança).
 */
export async function carregarEdicao(
	banco: Database,
	actor: Actor,
	ano: number,
	opcoes: { somentePublicada: boolean }
): Promise<EdicaoApi | null> {
	const edicao = await edicaoDoAno(banco, actor.teamId, ano);
	if (!edicao || (opcoes.somentePublicada && edicao.status !== 'publicada')) return null;

	const categorias = await banco
		.select({
			id: awardCategory.id,
			nome: awardCategory.name,
			tituloTematico: awardCategory.themedTitle,
			revelarDireto: awardCategory.revealDirect,
			aguia: awardCategory.eagleIcon,
			efeitoSom: awardCategory.soundEffect
		})
		.from(awardCategory)
		.where(eq(awardCategory.editionId, edicao.id))
		.orderBy(asc(awardCategory.position));
	const registros =
		categorias.length === 0
			? []
			: await banco
					.select({
						id: awardEntry.id,
						categoriaId: awardEntry.categoryId,
						nomeGrupo: awardEntry.groupLabel,
						venceu: awardEntry.isWinner
					})
					.from(awardEntry)
					.where(
						inArray(
							awardEntry.categoryId,
							categorias.map((c) => c.id)
						)
					)
					.orderBy(asc(awardEntry.position));
	const membros =
		registros.length === 0
			? []
			: await banco
					.select({
						registroId: awardEntryMember.entryId,
						pessoaId: awardEntryMember.personId,
						nomeDigitado: awardEntryMember.typedName,
						fotoDoNome: awardEntryMember.photoFileId,
						nomeDaPessoa: person.fullName,
						nascimento: person.birthDate,
						foto: personProfile.photoUrl,
						grupoId: groupMember.groupId
					})
					.from(awardEntryMember)
					.leftJoin(person, eq(person.id, awardEntryMember.personId))
					.leftJoin(personProfile, eq(personProfile.personId, awardEntryMember.personId))
					.leftJoin(groupMember, eq(groupMember.personId, awardEntryMember.personId))
					.where(
						inArray(
							awardEntryMember.entryId,
							registros.map((r) => r.id)
						)
					)
					.orderBy(asc(awardEntryMember.position));

	const membrosDe = new Map<string, RegistroApi['membros']>();
	for (const m of membros) {
		// Nome digitado: a foto enviada à mão, para quem vê a premiação (sem regra de idade).
		const fotoId = m.pessoaId ? null : m.fotoDoNome;
		const fotoUrl = fotoId
			? `/api/arquivos/${fotoId}`
			: m.pessoaId &&
				  m.foto &&
				  podeVerFotoDePerfil(actor, {
						personId: m.pessoaId,
						nascimento: m.nascimento,
						grupoId: m.grupoId
				  })
				? m.foto
				: null;
		const lista = membrosDe.get(m.registroId) ?? [];
		lista.push({
			pessoaId: m.pessoaId,
			nome: m.pessoaId ? (m.nomeDaPessoa ?? '') : (m.nomeDigitado ?? ''),
			fotoUrl,
			fotoId
		});
		membrosDe.set(m.registroId, lista);
	}
	const registrosDe = new Map<string, RegistroApi[]>();
	for (const r of registros) {
		const doRegistro = membrosDe.get(r.id) ?? [];
		const lista = registrosDe.get(r.categoriaId) ?? [];
		lista.push({
			nomeGrupo: nomeDoGrupo(r.nomeGrupo, doRegistro.length),
			venceu: r.venceu,
			membros: doRegistro
		});
		registrosDe.set(r.categoriaId, lista);
	}

	return {
		ano,
		situacao: edicao.status as Situacao,
		publicadaEm: edicao.publicadaEm?.toISOString() ?? null,
		revisao: edicao.revisao,
		visual: edicao.visualConfig ? normalizarConfigVisual(edicao.visualConfig) : null,
		categorias: categorias.map((c): CategoriaApi => ({
			nome: c.nome,
			tituloTematico: c.tituloTematico,
			revelarDireto: c.revelarDireto,
			aguia: buscarAguiaAward(c.aguia).chave as ChaveAguiaAward,
			efeitoSom: normalizarEfeitoSom(c.efeitoSom),
			registros: registrosDe.get(c.id) ?? []
		}))
	};
}

/** As premiações da equipe, da mais recente à mais antiga. */
export async function listarEdicoes(banco: Database, teamId: string): Promise<ResumoEdicaoApi[]> {
	const edicoes = await banco
		.select({
			id: awardEdition.id,
			ano: awardEdition.year,
			situacao: awardEdition.status,
			visualConfig: awardEdition.visualConfig
		})
		.from(awardEdition)
		.where(eq(awardEdition.teamId, teamId))
		.orderBy(desc(awardEdition.year));
	if (edicoes.length === 0) return [];

	// Uma categoria pode ter vários vencedores (empate): agrupamos por categoria distinta.
	const linhas = await banco
		.select({
			edicaoId: awardCategory.editionId,
			categoriaId: awardCategory.id,
			vencedor: awardEntry.id
		})
		.from(awardCategory)
		.leftJoin(
			awardEntry,
			and(eq(awardEntry.categoryId, awardCategory.id), eq(awardEntry.isWinner, true))
		)
		.where(
			inArray(
				awardCategory.editionId,
				edicoes.map((e) => e.id)
			)
		);

	return edicoes.map((e) => {
		const porCategoria = new Map<string, boolean>();
		for (const l of linhas) {
			if (l.edicaoId !== e.id) continue;
			const tem = porCategoria.get(l.categoriaId) ?? false;
			porCategoria.set(l.categoriaId, tem || l.vencedor !== null);
		}
		let semVencedor = 0;
		for (const tem of porCategoria.values()) {
			if (!tem) semVencedor += 1;
		}
		const base: ResumoEdicaoApi = {
			ano: e.ano,
			situacao: e.situacao as Situacao,
			categorias: porCategoria.size,
			semVencedor
		};
		if (e.visualConfig) {
			const v = normalizarConfigVisual(e.visualConfig);
			base.tema = {
				preset: v.preset,
				nome: nomeDoTemaVisual(v),
				amostras: [v.cores.fundoSecundario, v.cores.destaque, v.cores.acento]
			};
		}
		return base;
	});
}

/** Os anos com premiação publicada, do mais recente ao mais antigo. */
export async function anosPublicados(banco: Database, teamId: string): Promise<number[]> {
	const linhas = await banco
		.select({ ano: awardEdition.year })
		.from(awardEdition)
		.where(and(eq(awardEdition.teamId, teamId), eq(awardEdition.status, 'publicada')))
		.orderBy(desc(awardEdition.year));
	return linhas.map((l) => l.ano);
}

/**
 * Cria a premiação do ano. Com `copiarAnterior`, ela já nasce com os nomes e a ordem das
 * categorias da premiação mais recente de ano menor, sem os registros.
 */
export async function criarEdicao(
	banco: Database,
	actor: Actor,
	entrada: { ano: number; copiarAnterior: boolean }
): Promise<Resultado<{ id: string; ano: number }>> {
	const repetida = falha(409, `Já existe a premiação de ${entrada.ano}.`);
	try {
		return await banco.transaction(async (tx) => {
			const [existe] = await tx
				.select({ id: awardEdition.id })
				.from(awardEdition)
				.where(and(eq(awardEdition.teamId, actor.teamId), eq(awardEdition.year, entrada.ano)))
				.limit(1);
			if (existe) return repetida;

			const [nova] = await tx
				.insert(awardEdition)
				.values({ teamId: actor.teamId, year: entrada.ano })
				.returning({ id: awardEdition.id });

			if (entrada.copiarAnterior) {
				const [anterior] = await tx
					.select({ id: awardEdition.id })
					.from(awardEdition)
					.where(and(eq(awardEdition.teamId, actor.teamId), lt(awardEdition.year, entrada.ano)))
					.orderBy(desc(awardEdition.year))
					.limit(1);
				if (anterior) {
					const categorias = await tx
						.select({
							nome: awardCategory.name,
							revelarDireto: awardCategory.revealDirect,
							aguia: awardCategory.eagleIcon,
							efeitoSom: awardCategory.soundEffect
						})
						.from(awardCategory)
						.where(eq(awardCategory.editionId, anterior.id))
						.orderBy(asc(awardCategory.position));
					if (categorias.length > 0) {
						await tx.insert(awardCategory).values(
							categorias.map((c, position) => ({
								editionId: nova!.id,
								name: c.nome,
								revealDirect: c.revelarDireto,
								eagleIcon: c.aguia,
								soundEffect: c.efeitoSom,
								position
							}))
						);
					}
				}
			}
			return { ok: true as const, valor: { id: nova!.id, ano: entrada.ano } };
		});
	} catch (erro) {
		// Duas pessoas criando o mesmo ano ao mesmo tempo: o índice único decide.
		if (codigoDoErro(erro) === '23505') return repetida;
		throw erro;
	}
}

const MUDOU = 'Esta premiação mudou desde que você abriu. Recarregue para ver a versão atual.';

/**
 * Troca todo o conteúdo da premiação numa transação e soma 1 à revisão. Numa premiação
 * publicada valem as regras de publicar, para os resultados nunca ficarem sem vencedor.
 */
export async function salvarConteudo(
	banco: Database,
	actor: Actor,
	ano: number,
	entrada: EdicaoEntrada
): Promise<Resultado<{ revisao: number }>> {
	const mudou = falha(409, MUDOU);
	return banco.transaction(async (tx) => {
		const [edicao] = await tx
			.select({ id: awardEdition.id, status: awardEdition.status, revisao: awardEdition.revision })
			.from(awardEdition)
			.where(and(eq(awardEdition.teamId, actor.teamId), eq(awardEdition.year, ano)))
			.limit(1);
		if (!edicao) return falha(404, NAO_ENCONTRADA);
		if (entrada.revisao !== edicao.revisao) return mudou;

		// Pessoa removida continua aceita: dá para regravar anos antigos.
		const pessoas = [
			...new Set(
				entrada.categorias.flatMap((c) =>
					c.registros.flatMap((r) =>
						r.membros.flatMap((m) => ('pessoaId' in m ? [m.pessoaId] : []))
					)
				)
			)
		];
		if (pessoas.length > 0) {
			const achadas = await tx
				.select({ id: person.id })
				.from(person)
				.where(
					and(eq(person.teamId, actor.teamId), inArray(person.id, pessoas), naoEhMaster(person.id))
				);
			if (achadas.length !== pessoas.length) return falha(400, 'Pessoa não encontrada.');
		}

		// A foto de nome digitado precisa ser desta equipe e do escopo dela: uma imagem de
		// troféu ou de outra equipe não vira foto de ninguém.
		const fotos = [
			...new Set(
				entrada.categorias.flatMap((c) =>
					c.registros.flatMap((r) =>
						r.membros.flatMap((m) => ('fotoId' in m && m.fotoId ? [m.fotoId] : []))
					)
				)
			)
		];
		if (fotos.length > 0) {
			const achadas = await tx
				.select({ id: fileAsset.id })
				.from(fileAsset)
				.where(
					and(
						eq(fileAsset.teamId, actor.teamId),
						eq(fileAsset.scope, 'award_foto'),
						inArray(fileAsset.id, fotos)
					)
				);
			// A que falta, em geral, foi apagada pela limpeza (enviada e não salva em 24 h): o erro
			// diz de quem é e em qual categoria, para a pessoa achar o registro e enviar de novo.
			const existem = new Set(achadas.map((a) => a.id));
			for (const c of entrada.categorias) {
				for (const r of c.registros) {
					const sem = r.membros.find((m) => 'fotoId' in m && m.fotoId && !existem.has(m.fotoId));
					if (sem && 'nome' in sem) {
						return falha(
							400,
							`A foto de ${sem.nome} na categoria ${c.nome} não foi encontrada. Abra o registro e envie a foto de novo.`
						);
					}
				}
			}
		}

		const audiosCustom = [
			...new Set(
				entrada.categorias
					.map((c) => idDoAudioCustom(c.efeitoSom))
					.filter((id): id is string => id !== null)
			)
		];
		if (audiosCustom.length > 0) {
			const achados = await tx
				.select({ id: awardAudio.id })
				.from(awardAudio)
				.where(and(eq(awardAudio.teamId, actor.teamId), inArray(awardAudio.id, audiosCustom)));
			if (achados.length !== audiosCustom.length) {
				return falha(400, 'Áudio personalizado não encontrado.');
			}
		}

		const problemas = problemasDaEdicao(
			entrada.categorias,
			edicao.status === 'publicada' ? 'publicar' : 'salvar'
		);
		if (problemas.length > 0) return falha(400, 'Confira a premiação.', problemas);

		// A revisão só anda se ninguém gravou nem mudou a situação desde a leitura: quem chegar
		// depois espera a linha e erra, em vez de gravar com a regra da situação antiga.
		const [gravada] = await tx
			.update(awardEdition)
			.set({ revision: edicao.revisao + 1, updatedAt: new Date() })
			.where(
				and(
					eq(awardEdition.id, edicao.id),
					eq(awardEdition.revision, entrada.revisao),
					eq(awardEdition.status, edicao.status)
				)
			)
			.returning({ revisao: awardEdition.revision });
		if (!gravada) return mudou;

		await tx.delete(awardCategory).where(eq(awardCategory.editionId, edicao.id));
		const categorias: (typeof awardCategory.$inferInsert)[] = [];
		const registros: (typeof awardEntry.$inferInsert)[] = [];
		const membros: (typeof awardEntryMember.$inferInsert)[] = [];
		entrada.categorias.forEach((c, posCategoria) => {
			const categoriaId = uuidv7();
			categorias.push({
				id: categoriaId,
				editionId: edicao.id,
				name: c.nome,
				themedTitle: c.tituloTematico,
				revealDirect: c.revelarDireto,
				eagleIcon: c.aguia,
				soundEffect: c.efeitoSom,
				position: posCategoria
			});
			c.registros.forEach((r, posRegistro) => {
				const registroId = uuidv7();
				registros.push({
					id: registroId,
					categoryId: categoriaId,
					groupLabel: nomeDoGrupo(r.nomeGrupo, r.membros.length),
					isWinner: r.venceu,
					position: posRegistro
				});
				r.membros.forEach((m, posMembro) => {
					membros.push({
						entryId: registroId,
						personId: 'pessoaId' in m ? m.pessoaId : null,
						typedName: 'pessoaId' in m ? null : m.nome,
						photoFileId: 'pessoaId' in m ? null : (m.fotoId ?? null),
						position: posMembro
					});
				});
			});
		});
		if (categorias.length > 0) await tx.insert(awardCategory).values(categorias);
		if (registros.length > 0) await tx.insert(awardEntry).values(registros);
		if (membros.length > 0) await tx.insert(awardEntryMember).values(membros);

		return { ok: true as const, valor: { revisao: gravada.revisao } };
	});
}

/** O conteúdo como as regras o veem, para conferir antes de publicar. */
async function conteudoParaRegras(banco: Database, edicaoId: string): Promise<CategoriaRegra[]> {
	const categorias = await banco
		.select({ id: awardCategory.id, nome: awardCategory.name })
		.from(awardCategory)
		.where(eq(awardCategory.editionId, edicaoId))
		.orderBy(asc(awardCategory.position));
	if (categorias.length === 0) return [];
	const registros = await banco
		.select({ id: awardEntry.id, categoriaId: awardEntry.categoryId, venceu: awardEntry.isWinner })
		.from(awardEntry)
		.where(
			inArray(
				awardEntry.categoryId,
				categorias.map((c) => c.id)
			)
		)
		.orderBy(asc(awardEntry.position));
	const membros =
		registros.length === 0
			? []
			: await banco
					.select({
						registroId: awardEntryMember.entryId,
						pessoaId: awardEntryMember.personId,
						nome: awardEntryMember.typedName
					})
					.from(awardEntryMember)
					.where(
						inArray(
							awardEntryMember.entryId,
							registros.map((r) => r.id)
						)
					)
					.orderBy(asc(awardEntryMember.position));

	return categorias.map((c) => ({
		nome: c.nome,
		registros: registros
			.filter((r) => r.categoriaId === c.id)
			.map((r) => ({
				venceu: r.venceu,
				membros: membros
					.filter((m) => m.registroId === r.id)
					.map((m) => (m.pessoaId ? { pessoaId: m.pessoaId } : { nome: m.nome ?? '' }))
			}))
	}));
}

/**
 * Publica a premiação na revisão que a pessoa viu: se alguém gravou depois, responde 409 e não
 * publica um conteúdo que ela não conferiu. Publicar uma já publicada responde ok, sem mudar nada.
 */
export async function publicarEdicao(
	banco: Database,
	actor: Actor,
	ano: number,
	revisao: number
): Promise<Resultado<EdicaoApi>> {
	const edicao = await edicaoDoAno(banco, actor.teamId, ano);
	if (!edicao) return falha(404, NAO_ENCONTRADA);
	if (edicao.revisao !== revisao) return falha(409, MUDOU);

	if (edicao.status !== 'publicada') {
		const problemas = problemasDaEdicao(await conteudoParaRegras(banco, edicao.id), 'publicar');
		if (problemas.length > 0) return falha(400, 'Faltam dados para publicar.', problemas);

		// Se alguém gravou no meio, a revisão andou e nada é publicado.
		const [publicou] = await banco
			.update(awardEdition)
			.set({
				status: 'publicada',
				publishedAt: new Date(),
				publishedByPersonId: actor.personId,
				updatedAt: new Date()
			})
			.where(
				and(
					eq(awardEdition.id, edicao.id),
					eq(awardEdition.status, 'rascunho'),
					eq(awardEdition.revision, revisao)
				)
			)
			.returning({ id: awardEdition.id });
		if (!publicou) {
			const agora = await edicaoDoAno(banco, actor.teamId, ano);
			if (agora?.status !== 'publicada' || agora.revisao !== revisao) return falha(409, MUDOU);
		}
		if (publicou) {
			await audit(banco, {
				teamId: actor.teamId,
				actorPersonId: actor.personId,
				action: 'hall.premiacao_publicada',
				entity: 'award_edition',
				entityId: edicao.id,
				after: { ano }
			});
		}
	}

	const atual = await carregarEdicao(banco, actor, ano, { somentePublicada: false });
	return atual ? { ok: true, valor: atual } : falha(404, NAO_ENCONTRADA);
}

/**
 * Volta a premiação para rascunho, na revisão que a pessoa viu: os resultados somem da tela até
 * publicar de novo.
 */
export async function voltarParaRascunho(
	banco: Database,
	actor: Actor,
	ano: number,
	revisao: number
): Promise<Resultado<EdicaoApi>> {
	const edicao = await edicaoDoAno(banco, actor.teamId, ano);
	if (!edicao) return falha(404, NAO_ENCONTRADA);
	if (edicao.revisao !== revisao) return falha(409, MUDOU);

	const [voltou] = await banco
		.update(awardEdition)
		.set({
			status: 'rascunho',
			publishedAt: null,
			publishedByPersonId: null,
			updatedAt: new Date()
		})
		.where(
			and(
				eq(awardEdition.id, edicao.id),
				eq(awardEdition.status, 'publicada'),
				eq(awardEdition.revision, revisao)
			)
		)
		.returning({ id: awardEdition.id });
	if (!voltou && (await edicaoDoAno(banco, actor.teamId, ano))?.revisao !== revisao) {
		return falha(409, MUDOU);
	}
	if (voltou) {
		await audit(banco, {
			teamId: actor.teamId,
			actorPersonId: actor.personId,
			action: 'hall.premiacao_despublicada',
			entity: 'award_edition',
			entityId: edicao.id,
			after: { ano }
		});
	}

	const atual = await carregarEdicao(banco, actor, ano, { somentePublicada: false });
	return atual ? { ok: true, valor: atual } : falha(404, NAO_ENCONTRADA);
}

/**
 * Apaga a premiação em rascunho com todo o conteúdo, na revisão que a pessoa viu: quem apaga não
 * leva junto o que outra pessoa gravou depois. A publicada volta a rascunho antes.
 */
export async function apagarEdicao(
	banco: Database,
	actor: Actor,
	ano: number,
	revisao: number
): Promise<Resultado<null>> {
	const publicada = falha(409, 'Volte a premiação para rascunho antes de apagar.');
	const edicao = await edicaoDoAno(banco, actor.teamId, ano);
	if (!edicao) return falha(404, NAO_ENCONTRADA);
	if (edicao.status === 'publicada') return publicada;
	if (edicao.revisao !== revisao) return falha(409, MUDOU);

	const [apagada] = await banco
		.delete(awardEdition)
		.where(
			and(
				eq(awardEdition.id, edicao.id),
				eq(awardEdition.status, 'rascunho'),
				eq(awardEdition.revision, revisao)
			)
		)
		.returning({ id: awardEdition.id });
	if (!apagada) {
		const agora = await edicaoDoAno(banco, actor.teamId, ano);
		return agora?.status === 'publicada' ? publicada : falha(409, MUDOU);
	}

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'hall.premiacao_apagada',
		entity: 'award_edition',
		entityId: edicao.id,
		before: { ano }
	});
	return { ok: true, valor: null };
}

/** Quem pode ser indicado: as pessoas da equipe que não saíram nem foram anonimizadas. */
export async function pessoasParaIndicar(
	banco: Database,
	teamId: string
): Promise<PessoaParaIndicarApi[]> {
	const linhas = await banco
		.select({ id: person.id, nome: person.fullName })
		.from(person)
		.where(
			and(
				eq(person.teamId, teamId),
				isNull(person.deletedAt),
				isNull(person.anonymizedAt),
				naoEhMaster(person.id)
			)
		);
	return linhas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}
