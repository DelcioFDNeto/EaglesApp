/**
 * Hall dos Líderes. O mural soma duas fontes: os mandatos da tela Liderança, que mandam no
 * período de quem lidera ou liderou pelo app, e o que a liderança acrescenta aqui (`lider_hall`):
 * quem veio antes do app, a foto, a frase e a história. Regras HL-01 a HL-10 em `docs/02`.
 */
import { and, asc, eq, isNull, ne, or } from 'drizzle-orm';
import type { Database } from '../db';
import { erroDoBanco } from '../db/erro';
import {
	fileAsset,
	groupMember,
	liderHall,
	liderHallPeriodo,
	mandatoLider,
	person,
	personProfile
} from '../db/schema';
import type { Actor } from '../policy/policy';
import { podeVerFotoDePerfil } from '../arquivos/fotos';
import { naoEhMaster } from '../lideranca/regras';
import { diaDe } from '$shared/financeiro/meses';
import type { LiderEntrada } from '$shared/hall/esquemas';
import {
	juntarPeriodos,
	naOrdemDoMural,
	periodosDosMandatos,
	type MandatoDoMural,
	type PeriodoLider
} from '$shared/hall/lideres';
import type { LiderApi, MuralApi } from '$shared/hall/tipos';
import { falha, type Resultado } from './respostas';

const NAO_ENCONTRADO = 'Retrato não encontrado.';

/** Os líderes, os escondidos e, para quem cuida do Hall, o que o formulário precisa. */
export async function carregarMural(
	banco: Database,
	actor: Actor,
	podeGerenciar: boolean
): Promise<MuralApi> {
	const daPessoa = {
		pessoaId: person.id,
		nomeDaPessoa: person.fullName,
		nascimento: person.birthDate,
		fotoDoPerfil: personProfile.photoUrl,
		grupoId: groupMember.groupId
	};
	const [mandatos, registros, periodos] = await Promise.all([
		banco
			.select({
				...daPessoa,
				inicio: mandatoLider.inicio,
				encerradoEm: mandatoLider.encerradoEm,
				motivo: mandatoLider.motivoEncerramento
			})
			.from(mandatoLider)
			.innerJoin(person, eq(person.id, mandatoLider.personId))
			.leftJoin(personProfile, eq(personProfile.personId, person.id))
			.leftJoin(groupMember, eq(groupMember.personId, person.id))
			.where(
				and(
					eq(mandatoLider.teamId, actor.teamId),
					isNull(person.anonymizedAt),
					naoEhMaster(person.id)
				)
			),
		banco
			.select({
				...daPessoa,
				id: liderHall.id,
				nome: liderHall.nome,
				fotoId: liderHall.fotoFileId,
				frase: liderHall.frase,
				legado: liderHall.legado,
				oculto: liderHall.oculto
			})
			.from(liderHall)
			.leftJoin(person, eq(person.id, liderHall.personId))
			.leftJoin(personProfile, eq(personProfile.personId, person.id))
			.leftJoin(groupMember, eq(groupMember.personId, person.id))
			.where(
				and(
					eq(liderHall.teamId, actor.teamId),
					or(isNull(liderHall.personId), and(isNull(person.anonymizedAt), naoEhMaster(person.id)))
				)
			),
		banco
			.select({
				liderId: liderHallPeriodo.liderId,
				inicioAno: liderHallPeriodo.inicioAno,
				inicioMes: liderHallPeriodo.inicioMes,
				fimAno: liderHallPeriodo.fimAno,
				fimMes: liderHallPeriodo.fimMes
			})
			.from(liderHallPeriodo)
			.innerJoin(liderHall, eq(liderHall.id, liderHallPeriodo.liderId))
			.where(eq(liderHall.teamId, actor.teamId))
			.orderBy(asc(liderHallPeriodo.inicioAno), asc(liderHallPeriodo.inicioMes))
	]);

	const aMao = new Map<string, PeriodoLider[]>();
	for (const p of periodos) {
		const lista = aMao.get(p.liderId) ?? [];
		lista.push({
			inicio: { ano: p.inicioAno, mes: p.inicioMes },
			fim: { ano: p.fimAno, mes: p.fimMes }
		});
		aMao.set(p.liderId, lista);
	}

	type Pessoa = {
		pessoaId: string | null;
		nomeDaPessoa: string | null;
		nascimento: string | null;
		fotoDoPerfil: string | null;
		grupoId: string | null;
	};
	type Alguem = {
		pessoa: Pessoa;
		registro: (typeof registros)[number] | null;
		mandatos: MandatoDoMural[];
	};
	const pessoas = new Map<string, Alguem>();
	for (const r of registros) {
		pessoas.set(r.pessoaId ?? r.id, { pessoa: r, registro: r, mandatos: [] });
	}
	for (const m of mandatos) {
		const alguem = pessoas.get(m.pessoaId) ?? { pessoa: m, registro: null, mandatos: [] };
		alguem.mandatos.push({
			inicio: m.inicio,
			encerradoEm: m.encerradoEm ? diaDe(m.encerradoEm) : null,
			renovado: m.motivo === 'renovado'
		});
		pessoas.set(m.pessoaId, alguem);
	}

	const paraATela = ([chave, { pessoa, registro, mandatos }]: [string, Alguem]): LiderApi => {
		const doRegistro = registro ? (aMao.get(registro.id) ?? []) : [];
		const doPerfil =
			pessoa.fotoDoPerfil &&
			podeVerFotoDePerfil(actor, {
				personId: pessoa.pessoaId,
				nascimento: pessoa.nascimento,
				grupoId: pessoa.grupoId
			});
		return {
			chave,
			nome: registro?.nome ?? pessoa.nomeDaPessoa ?? '',
			fotoUrl: registro?.fotoId
				? `/api/arquivos/${registro.fotoId}`
				: doPerfil
					? pessoa.fotoDoPerfil
					: null,
			frase: registro?.frase ?? null,
			legado: registro?.legado ?? null,
			periodos: juntarPeriodos([...doRegistro, ...periodosDosMandatos(mandatos)]),
			edicao: podeGerenciar
				? {
						id: registro?.id ?? null,
						pessoaId: pessoa.pessoaId,
						fotoId: registro?.fotoId ?? null,
						temMandato: mandatos.length > 0,
						periodos: doRegistro
					}
				: null
		};
	};
	const noMural = (oculto: boolean) =>
		naOrdemDoMural(
			[...pessoas]
				.filter(([, { registro }]) => (registro?.oculto ?? false) === oculto)
				.map(paraATela)
				.filter((l) => l.periodos.length > 0)
		);
	return { lideres: noMural(false), ocultos: podeGerenciar ? noMural(true) : [], podeGerenciar };
}

/** Para comparar nomes: sem acento, sem caixa e com um espaço só. */
const chaveDoNome = (nome: string) =>
	nome
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.trim()
		.replace(/\s+/g, ' ');

/** Cadastra (`id` ausente) ou muda um retrato. Tudo numa transação. */
export async function salvarLider(
	banco: Database,
	actor: Actor,
	entrada: LiderEntrada,
	id?: string
): Promise<Resultado<{ id: string }>> {
	const jaEsta = (nome: string) =>
		falha(409, `${nome} já está no mural. Abra o retrato para mudar.`);
	let nome = entrada.nome ?? '';
	try {
		return await banco.transaction(async (tx) => {
			let fotoAnterior: string | null = null;
			if (id) {
				const [atual] = await tx
					.select({ fotoId: liderHall.fotoFileId })
					.from(liderHall)
					.where(and(eq(liderHall.id, id), eq(liderHall.teamId, actor.teamId)))
					.limit(1);
				if (!atual) return falha(404, NAO_ENCONTRADO);
				fotoAnterior = atual.fotoId;
			}

			let temMandato = false;
			if (entrada.pessoaId) {
				const [pessoa] = await tx
					.select({ nome: person.fullName })
					.from(person)
					.where(
						and(
							eq(person.id, entrada.pessoaId),
							eq(person.teamId, actor.teamId),
							isNull(person.anonymizedAt),
							naoEhMaster(person.id)
						)
					)
					.limit(1);
				if (!pessoa) return falha(400, 'Pessoa não encontrada.');
				nome = pessoa.nome;
				const [mandato] = await tx
					.select({ id: mandatoLider.id })
					.from(mandatoLider)
					.where(
						and(
							eq(mandatoLider.teamId, actor.teamId),
							eq(mandatoLider.personId, entrada.pessoaId)
						)
					)
					.limit(1);
				temMandato = mandato !== undefined;
			}
			if (entrada.periodos.length === 0 && !temMandato) {
				return falha(400, 'Diga quando essa pessoa liderou.');
			}

			if (entrada.nome) {
				// O nome digitado pode ser de quem já está no mural, digitado ou do cadastro.
				const chave = chaveDoNome(entrada.nome);
				const nomes = [
					...(await tx
						.select({ digitado: liderHall.nome, doCadastro: person.fullName })
						.from(liderHall)
						.leftJoin(person, eq(person.id, liderHall.personId))
						.where(
							and(eq(liderHall.teamId, actor.teamId), id ? ne(liderHall.id, id) : undefined)
						)),
					...(await tx
						.selectDistinct({ digitado: person.fullName, doCadastro: person.fullName })
						.from(mandatoLider)
						.innerJoin(person, eq(person.id, mandatoLider.personId))
						.where(and(eq(mandatoLider.teamId, actor.teamId), naoEhMaster(person.id))))
				];
				if (nomes.some((n) => chaveDoNome(n.digitado ?? n.doCadastro ?? '') === chave)) {
					return jaEsta(entrada.nome);
				}
			}

			if (entrada.fotoId && entrada.fotoId !== fotoAnterior) {
				const [foto] = await tx
					.select({ id: fileAsset.id })
					.from(fileAsset)
					.where(
						and(
							eq(fileAsset.id, entrada.fotoId),
							eq(fileAsset.teamId, actor.teamId),
							eq(fileAsset.scope, 'lider_foto')
						)
					)
					.limit(1);
				// A enviada e não guardada em 24 h sai na limpeza.
				if (!foto) return falha(400, 'A foto não foi encontrada. Envie de novo.');
				const [emOutro] = await tx
					.select({ id: liderHall.id })
					.from(liderHall)
					.where(eq(liderHall.fotoFileId, entrada.fotoId))
					.limit(1);
				if (emOutro) return falha(400, 'Esta foto já está em outro retrato.');
			}

			const valores = {
				personId: entrada.pessoaId,
				nome: entrada.nome,
				fotoFileId: entrada.fotoId,
				frase: entrada.frase,
				legado: entrada.legado,
				oculto: entrada.oculto
			};
			let liderId = id;
			if (liderId) {
				await tx
					.update(liderHall)
					.set({ ...valores, updatedAt: new Date() })
					.where(eq(liderHall.id, liderId));
				await tx.delete(liderHallPeriodo).where(eq(liderHallPeriodo.liderId, liderId));
			} else {
				const [novo] = await tx
					.insert(liderHall)
					.values({ ...valores, teamId: actor.teamId })
					.returning({ id: liderHall.id });
				liderId = novo!.id;
			}
			if (entrada.periodos.length > 0) {
				await tx.insert(liderHallPeriodo).values(
					entrada.periodos.map(({ inicio, fim }) => ({
						liderId: liderId!,
						inicioAno: inicio.ano,
						inicioMes: inicio.mes,
						fimAno: fim.ano,
						fimMes: fim.mes
					}))
				);
			}
			if (fotoAnterior && fotoAnterior !== entrada.fotoId) {
				await tx.delete(fileAsset).where(eq(fileAsset.id, fotoAnterior));
			}
			return { ok: true as const, valor: { id: liderId } };
		});
	} catch (erro) {
		// A pessoa do cadastro tem um retrato só: o índice do banco decide.
		if (erroDoBanco(erro)?.codigo === '23505') return jaEsta(nome);
		throw erro;
	}
}

/** Tira o retrato do mural, com os períodos e a foto. Quem tem mandato continua, só com o nome. */
export async function tirarLider(
	banco: Database,
	actor: Actor,
	id: string
): Promise<Resultado<null>> {
	return banco.transaction(async (tx) => {
		const [tirado] = await tx
			.delete(liderHall)
			.where(and(eq(liderHall.id, id), eq(liderHall.teamId, actor.teamId)))
			.returning({ fotoId: liderHall.fotoFileId });
		if (!tirado) return falha(404, NAO_ENCONTRADO);
		if (tirado.fotoId) await tx.delete(fileAsset).where(eq(fileAsset.id, tirado.fotoId));
		return { ok: true as const, valor: null };
	});
}
