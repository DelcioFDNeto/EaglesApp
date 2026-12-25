/**
 * Hall da Fama no banco: permissões da migração 0034 e as regras que o banco garante sozinho
 * (um vencedor por categoria, membro do registro, uma premiação por ano, escopo dos arquivos,
 * retrato e período do Hall dos Líderes).
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import {
	awardCategory,
	awardEdition,
	awardEntry,
	awardEntryMember,
	fileAsset,
	liderHall,
	liderHallPeriodo,
	person
} from '../../src/lib/server/db/schema';
import { ROLE_SEEDS } from '../../src/lib/server/policy/roles';
import { excluirPessoaPermanentemente } from '../../src/lib/server/pessoas/remocao';

let ctx: BancoDeTeste;

beforeAll(async () => {
	ctx = await criarBancoDeTeste();
});

afterAll(async () => {
	await ctx.fechar();
});

async function codigoDoErro(acao: PromiseLike<unknown>): Promise<string | undefined> {
	try {
		await acao;
	} catch (erro) {
		const e = erro as { code?: string; cause?: { code?: string } };
		return e.code ?? e.cause?.code;
	}
	return undefined;
}

async function novaPessoa(nome: string): Promise<string> {
	const [p] = await ctx.db
		.insert(person)
		.values({ teamId: ctx.teamId, fullName: nome })
		.returning({ id: person.id });
	return p!.id;
}

async function novaCategoria(ano: number): Promise<string> {
	const [edicao] = await ctx.db
		.insert(awardEdition)
		.values({ teamId: ctx.teamId, year: ano })
		.returning({ id: awardEdition.id });
	const [categoria] = await ctx.db
		.insert(awardCategory)
		.values({ editionId: edicao!.id, name: 'Mais animado', position: 0 })
		.returning({ id: awardCategory.id });
	return categoria!.id;
}

async function novoRegistro(categoriaId: string, venceu: boolean, posicao: number) {
	const [registro] = await ctx.db
		.insert(awardEntry)
		.values({ categoryId: categoriaId, isWinner: venceu, position: posicao })
		.returning({ id: awardEntry.id });
	return registro!.id;
}

async function concedidas(chavePapel: string): Promise<string[]> {
	const res = await ctx.cliente.query<{ permission_key: string }>(
		`select rp.permission_key from role_permission rp join role r on r.id = rp.role_id
		 where r.key = $1 and rp.permission_key like 'hall.%' order by rp.permission_key`,
		[chavePapel]
	);
	return res.rows.map((r) => r.permission_key);
}

describe('Hall da Fama no banco', () => {
	it('a migração concede hall.view a líder, conselheiro e membro e hall.manage a líder e conselheiro', async () => {
		await ctx.cliente.exec(`delete from role_permission where permission_key like 'hall.%'`);
		const arquivo = readFileSync(
			join(process.cwd(), 'src/lib/server/db/migrations/0034_hall_da_fama.sql'),
			'utf8'
		);
		const concessoes = arquivo
			.split('--> statement-breakpoint')
			.filter((instrucao) => instrucao.includes('INSERT INTO "role_permission"'));
		expect(concessoes).toHaveLength(2);
		for (const instrucao of concessoes) await ctx.db.execute(sql.raw(instrucao));

		expect(await concedidas('lider')).toEqual(['hall.manage', 'hall.view']);
		expect(await concedidas('conselheiro')).toEqual(['hall.manage', 'hall.view']);
		expect(await concedidas('membro')).toEqual(['hall.view']);
		expect(await concedidas('visitante')).toEqual([]);
	});

	it('as sementes de roles.ts dão o mesmo resultado', () => {
		const doPapel = (chave: string) =>
			ROLE_SEEDS.find((r) => r.key === chave)!.permissions.filter((p) => p.startsWith('hall.'));
		expect([...doPapel('lider')].sort()).toEqual(['hall.manage', 'hall.view']);
		expect([...doPapel('conselheiro')].sort()).toEqual(['hall.manage', 'hall.view']);
		expect(doPapel('membro')).toEqual(['hall.view']);
		expect(doPapel('visitante')).toEqual([]);
	});

	it('permite múltiplos vencedores (empate) na mesma categoria após migração 0042', async () => {
		const categoria = await novaCategoria(2020);
		await novoRegistro(categoria, true, 0);
		await novoRegistro(categoria, false, 1);
		expect(
			await codigoDoErro(
				ctx.db.insert(awardEntry).values({ categoryId: categoria, isWinner: true, position: 2 })
			)
		).toBeUndefined();
	});

	it('membro do registro é pessoa ou nome digitado, nunca os dois nem nenhum', async () => {
		const registro = await novoRegistro(await novaCategoria(2021), false, 0);
		const pessoa = await novaPessoa('Pessoa Indicada');
		expect(
			await codigoDoErro(
				ctx.db
					.insert(awardEntryMember)
					.values({ entryId: registro, personId: pessoa, typedName: 'Outra', position: 0 })
			)
		).toBe('23514');
		expect(
			await codigoDoErro(ctx.db.insert(awardEntryMember).values({ entryId: registro, position: 0 }))
		).toBe('23514');
	});

	it('foto só em nome digitado; apagar o arquivo tira a foto do membro', async () => {
		const registro = await novoRegistro(await novaCategoria(2019), false, 0);
		const pessoa = await novaPessoa('Ciclano Indicado');
		const [foto] = await ctx.db
			.insert(fileAsset)
			.values({
				teamId: ctx.teamId,
				scope: 'award_foto',
				filename: 'foto.jpg',
				mimeType: 'image/jpeg',
				sizeBytes: 4,
				dataBase64: 'AAAA',
				uploadedByPersonId: pessoa
			})
			.returning({ id: fileAsset.id });

		const [comFoto] = await ctx.db
			.insert(awardEntryMember)
			.values({ entryId: registro, typedName: 'Fulano Antigo', photoFileId: foto!.id, position: 0 })
			.returning({ id: awardEntryMember.id });
		expect(
			await codigoDoErro(
				ctx.db
					.insert(awardEntryMember)
					.values({ entryId: registro, personId: pessoa, photoFileId: foto!.id, position: 1 })
			)
		).toBe('23514');

		await ctx.db.delete(fileAsset).where(eq(fileAsset.id, foto!.id));
		const [depois] = await ctx.db
			.select({ foto: awardEntryMember.photoFileId })
			.from(awardEntryMember)
			.where(eq(awardEntryMember.id, comFoto!.id));
		expect(depois).toEqual({ foto: null });
	});

	it('uma premiação por ano na equipe', async () => {
		await novaCategoria(2022);
		expect(
			await codigoDoErro(ctx.db.insert(awardEdition).values({ teamId: ctx.teamId, year: 2022 }))
		).toBe('23505');
	});

	it('arquivos de troféu passam no CHECK de escopo', async () => {
		const autor = await novaPessoa('Quem Enviou');
		const arquivo = (scope: string) => ({
			teamId: ctx.teamId,
			scope,
			filename: 'arte.webp',
			mimeType: 'image/webp',
			sizeBytes: 4,
			dataBase64: 'AAAA',
			uploadedByPersonId: autor
		});
		const gravados = await ctx.db
			.insert(fileAsset)
			.values([arquivo('trofeu_arte'), arquivo('trofeu_foto')])
			.returning({ id: fileAsset.id });
		expect(gravados).toHaveLength(2);
	});

	it('quem tem prêmio não sai do banco na exclusão definitiva', async () => {
		const pessoa = await novaPessoa('Vencedora Antiga');
		const registro = await novoRegistro(await novaCategoria(2023), true, 0);
		await ctx.db
			.insert(awardEntryMember)
			.values({ entryId: registro, personId: pessoa, position: 0 });

		const resultado = await excluirPessoaPermanentemente(ctx.db, {
			personId: pessoa,
			teamId: ctx.teamId
		});
		expect(resultado.ok).toBe(false);
		if (!resultado.ok) expect(resultado.impedimentos).toContain('indicações no Eagles Awards');
	});
});

describe('Hall dos Líderes no banco', () => {
	const retrato = (valores: Partial<typeof liderHall.$inferInsert>) =>
		ctx.db
			.insert(liderHall)
			.values({ teamId: ctx.teamId, ...valores })
			.returning({ id: liderHall.id });

	it('o retrato é de alguém do cadastro ou de um nome digitado, nunca os dois nem nenhum', async () => {
		const pessoa = await novaPessoa('Fulana Prado');
		expect(await codigoDoErro(retrato({ personId: pessoa, nome: 'Fulana' }))).toBe('23514');
		expect(await codigoDoErro(retrato({}))).toBe('23514');
		expect(await codigoDoErro(retrato({ personId: pessoa }))).toBeUndefined();
	});

	it('cada pessoa do cadastro tem um retrato só; nomes digitados podem ser vários', async () => {
		const pessoa = await novaPessoa('Ciclano Souza');
		await retrato({ personId: pessoa });
		expect(await codigoDoErro(retrato({ personId: pessoa }))).toBe('23505');
		await retrato({ nome: 'Fulano de Tal' });
		expect(await codigoDoErro(retrato({ nome: 'Beltrano' }))).toBeUndefined();
	});

	it('o período tem anos e meses que existem, e não termina antes de começar', async () => {
		const [dono] = await retrato({ nome: 'Beltrana' });
		const periodo = (inicioAno: number, inicioMes: number | null, fimAno: number, fimMes = 12) =>
			codigoDoErro(
				ctx.db
					.insert(liderHallPeriodo)
					.values({ liderId: dono!.id, inicioAno, inicioMes, fimAno, fimMes })
			);
		expect(await periodo(2015, null, 2017)).toBeUndefined();
		expect(await periodo(2018, 5, 2018, 5)).toBeUndefined();
		expect(await periodo(1989, null, 2017)).toBe('23514');
		expect(await periodo(2015, 13, 2017)).toBe('23514');
		expect(await periodo(2018, null, 2017)).toBe('23514');
		expect(await periodo(2018, 5, 2018, 4)).toBe('23514');

		await ctx.db.delete(liderHall).where(eq(liderHall.id, dono!.id));
		const sobrou = await ctx.db
			.select({ id: liderHallPeriodo.id })
			.from(liderHallPeriodo)
			.where(eq(liderHallPeriodo.liderId, dono!.id));
		expect(sobrou).toEqual([]);
	});

	it('a foto do retrato passa no CHECK de escopo, e apagá-la não apaga o retrato', async () => {
		const autor = await novaPessoa('Quem Enviou o Retrato');
		const [foto] = await ctx.db
			.insert(fileAsset)
			.values({
				teamId: ctx.teamId,
				scope: 'lider_foto',
				filename: 'foto.jpg',
				mimeType: 'image/jpeg',
				sizeBytes: 4,
				dataBase64: 'AAAA',
				uploadedByPersonId: autor
			})
			.returning({ id: fileAsset.id });
		const [dono] = await retrato({ nome: 'Fulano com Foto', fotoFileId: foto!.id });
		await ctx.db.delete(fileAsset).where(eq(fileAsset.id, foto!.id));
		const [depois] = await ctx.db
			.select({ foto: liderHall.fotoFileId })
			.from(liderHall)
			.where(eq(liderHall.id, dono!.id));
		expect(depois).toEqual({ foto: null });
	});
});
