/**
 * Hall dos Líderes: o mural soma os mandatos da tela Liderança ao que a liderança acrescentou
 * (líderes de antes do app, foto, frase e história). Regras HL-01 a HL-10.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { and, desc, eq, inArray } from 'drizzle-orm';
import {
	auditLog,
	fileAsset,
	liderHall,
	liderHallPeriodo,
	mandatoLider,
	person,
	personProfile,
	team
} from '../../src/lib/server/db/schema';
import { excluirPessoaPermanentemente } from '../../src/lib/server/pessoas/remocao';
import { anoAtual } from '../../src/lib/shared/hall/regras';
import { textoDoPeriodo } from '../../src/lib/shared/hall/lideres';
import type { LiderApi, MuralApi } from '../../src/lib/shared/hall/tipos';
import * as lideresRoute from '../../src/routes/api/hall/lideres/+server';
import * as liderRoute from '../../src/routes/api/hall/lideres/[id]/+server';
import * as arquivoRoute from '../../src/routes/api/arquivos/[id]/+server';
import { criarPessoaComPapel, req } from './helpers/financeiro';
import { montarCenarioHall, type CenarioHall } from './helpers/hall';

let c: CenarioHall;

beforeAll(async () => {
	c = await montarCenarioHall();
});

afterAll(async () => {
	await c.fechar();
});

// Cada teste começa com o mural vazio.
beforeEach(async () => {
	await c.ctx.db.delete(liderHall);
	await c.ctx.db.delete(mandatoLider);
});

const ler = async (token: string) => {
	const { status, corpo } = await c.chamar(lideresRoute, 'GET', '/api/hall/lideres', token);
	expect(status).toBe(200);
	return corpo as MuralApi;
};
const criar = (corpo: unknown, token = c.tokens.conselheira) =>
	c.chamar(lideresRoute, 'POST', '/api/hall/lideres', token, corpo);
const editar = (id: string, corpo: unknown, token = c.tokens.conselheira) =>
	c.chamar(liderRoute, 'PUT', `/api/hall/lideres/${id}`, token, corpo, { id });
const tirar = (id: string, token = c.tokens.conselheira) =>
	c.chamar(liderRoute, 'DELETE', `/api/hall/lideres/${id}`, token, undefined, { id });

const anos = (inicio: number, fim: number) => ({
	inicio: { ano: inicio, mes: null },
	fim: { ano: fim, mes: null }
});
const retrato = (extra: Record<string, unknown> = {}) => ({
	pessoaId: null,
	nome: 'Fulano de Tal',
	fotoId: null,
	frase: null,
	legado: null,
	oculto: false,
	periodos: [anos(2015, 2017)],
	...extra
});

async function novaPessoa(nome: string, extra: Partial<typeof person.$inferInsert> = {}) {
	const [p] = await c.ctx.db
		.insert(person)
		.values({ teamId: c.ctx.teamId, fullName: nome, ...extra })
		.returning({ id: person.id });
	return p!.id;
}

const mandato = (
	personId: string,
	inicio: string,
	encerrado: { em: string; motivo: string } | null = null
) =>
	c.ctx.db.insert(mandatoLider).values({
		teamId: c.ctx.teamId,
		personId,
		inicio,
		fim: `${Number(inicio.slice(0, 4)) + 2}${inicio.slice(4)}`,
		encerradoEm: encerrado ? new Date(`${encerrado.em}T15:00:00Z`) : null,
		motivoEncerramento: encerrado?.motivo ?? null
	});

/** Uma foto direto no banco, como se já tivesse sido enviada (o envio se testa à parte). */
async function foto(scope = 'lider_foto', teamId = c.ctx.teamId) {
	const [a] = await c.ctx.db
		.insert(fileAsset)
		.values({
			teamId,
			scope,
			filename: 'foto.jpg',
			mimeType: 'image/jpeg',
			sizeBytes: 4,
			dataBase64: 'AAAA',
			uploadedByPersonId: c.pessoas.conselheira
		})
		.returning({ id: fileAsset.id });
	return a!.id;
}

const existentes = async (ids: string[]) =>
	(
		await c.ctx.db.select({ id: fileAsset.id }).from(fileAsset).where(inArray(fileAsset.id, ids))
	).map((l) => l.id);

const resumo = (lideres: LiderApi[]) =>
	lideres.map((l) => [l.nome, ...l.periodos.map((p) => textoDoPeriodo(p))]);

describe('o mural', () => {
	it('quem lidera ou liderou pelo app já está lá, sem ninguém cadastrar', async () => {
		const antiga = await novaPessoa('Beltrana Antiga');
		await mandato(c.pessoas.lider, '2023-01-10', { em: '2024-11-05', motivo: 'renovado' });
		await mandato(c.pessoas.lider, '2025-01-10');
		await mandato(antiga, '2021-03-01', { em: '2022-12-15', motivo: 'substituido' });

		const mural = await ler(c.tokens.membro);
		expect(resumo(mural.lideres)).toEqual([
			['Líder Ana', 'jan. de 2023 a hoje'],
			['Beltrana Antiga', 'mar. de 2021 a dez. de 2022']
		]);
		expect(mural.podeGerenciar).toBe(false);
	});

	it('o membro vê e não mexe; o visitante não vê; quem não entrou não passa', async () => {
		expect((await criar(retrato(), c.tokens.membro)).status).toBe(403);
		const { corpo } = await criar(retrato());
		expect((await editar(corpo.id, retrato(), c.tokens.membro)).status).toBe(403);
		expect((await tirar(corpo.id, c.tokens.membro)).status).toBe(403);
		expect(await c.chamar(lideresRoute, 'GET', '/', c.tokens.visitante)).toEqual({
			status: 403,
			corpo: { erro: 'Você não tem acesso ao Hall da Fama.' }
		});
		expect((await c.chamar(lideresRoute, 'GET', '/', 'token-inventado')).status).toBe(401);

		// O que é do formulário só vai para quem cuida do Hall.
		const doMembro = await ler(c.tokens.membro);
		expect(doMembro.lideres.map((l) => l.edicao)).toEqual([null]);
		expect(doMembro.ocultos).toEqual([]);
		expect((await ler(c.tokens.lider)).podeGerenciar).toBe(true);
	});

	it('mostra quem veio antes do app, com foto, frase e história', async () => {
		await mandato(c.pessoas.lider, '2025-01-10');
		const f = await foto();
		const { status, corpo } = await criar(
			retrato({
				nome: '  Fulano de Tal ',
				fotoId: f,
				frase: 'Servir é voar junto.',
				legado: 'Começou os acampamentos da equipe.',
				periodos: [
					{ inicio: { ano: 2012, mes: 3 }, fim: { ano: 2013, mes: 12 } },
					{ inicio: { ano: 2016, mes: null }, fim: { ano: 2018, mes: null } },
					{ inicio: { ano: 2014, mes: 1 }, fim: { ano: 2014, mes: 6 } }
				]
			})
		);
		expect(status).toBe(201);

		const mural = await ler(c.tokens.membro);
		expect(resumo(mural.lideres)).toEqual([
			['Líder Ana', 'jan. de 2025 a hoje'],
			['Fulano de Tal', '2016 a 2018', 'mar. de 2012 a jun. de 2014']
		]);
		expect(mural.lideres[1]).toMatchObject({
			fotoUrl: `/api/arquivos/${f}`,
			frase: 'Servir é voar junto.',
			legado: 'Começou os acampamentos da equipe.'
		});
		// Quem cuida recebe os períodos como foram lançados, em ordem, para editar.
		const daLider = (await ler(c.tokens.lider)).lideres[1]!;
		expect(daLider.edicao).toEqual({
			id: corpo.id,
			pessoaId: null,
			fotoId: f,
			temMandato: false,
			periodos: [
				{ inicio: { ano: 2012, mes: 3 }, fim: { ano: 2013, mes: 12 } },
				{ inicio: { ano: 2014, mes: 1 }, fim: { ano: 2014, mes: 6 } },
				{ inicio: { ano: 2016, mes: null }, fim: { ano: 2018, mes: null } }
			]
		});
	});

	it('o período de antes do app emenda no mandato, e a pessoa aparece uma vez', async () => {
		await mandato(c.pessoas.lider, '2025-01-10');
		const salvo = await criar(
			retrato({ pessoaId: c.pessoas.lider, nome: null, periodos: [anos(2021, 2024)] })
		);
		expect(salvo.status).toBe(201);
		expect(resumo((await ler(c.tokens.membro)).lideres)).toEqual([['Líder Ana', '2021 a hoje']]);
	});

	it('em quem lidera pelo app dá para pôr só a foto e a frase', async () => {
		await mandato(c.pessoas.lider, '2025-01-10');
		const f = await foto();
		const corpo = retrato({ pessoaId: c.pessoas.lider, nome: null, fotoId: f, periodos: [] });
		expect((await criar({ ...corpo, frase: 'Juntos.' })).status).toBe(201);
		const [ana] = (await ler(c.tokens.lider)).lideres;
		expect(ana).toMatchObject({ frase: 'Juntos.', fotoUrl: `/api/arquivos/${f}` });
		expect(ana!.edicao).toMatchObject({ temMandato: true, periodos: [] });
	});

	it('sem foto enviada vale a do perfil, com a regra das fotos de menor', async () => {
		const menor = await novaPessoa('Beltrano Novo', { birthDate: `${anoAtual() - 16}-01-01` });
		await c.ctx.db.insert(personProfile).values([
			{ personId: menor, photoUrl: '/api/arquivos/do-menor' },
			{ personId: c.pessoas.lider, photoUrl: '/api/arquivos/da-lider' }
		]);
		await mandato(c.pessoas.lider, '2025-01-10');
		await criar(retrato({ pessoaId: menor, nome: null, periodos: [anos(2025, 2025)] }));

		const fotos = (m: MuralApi) => m.lideres.map((l) => l.fotoUrl);
		expect(fotos(await ler(c.tokens.lider))).toEqual([
			'/api/arquivos/da-lider',
			'/api/arquivos/do-menor'
		]);
		expect(fotos(await ler(c.tokens.membro))).toEqual(['/api/arquivos/da-lider', null]);
	});

	it('o Master nunca aparece, nem com mandato, nem à mão', async () => {
		const master = await criarPessoaComPapel(c.ctx, 'Suporte', 'suporte@eagles.test', 'master');
		await mandato(master.id, '2024-01-10');
		expect((await ler(c.tokens.lider)).lideres).toEqual([]);
		expect(await criar(retrato({ pessoaId: master.id, nome: null }))).toEqual({
			status: 400,
			corpo: { erro: 'Pessoa não encontrada.' }
		});
	});
});

describe('cadastrar e mudar um retrato', () => {
	it('exige alguém e um período, e diz o que está errado', async () => {
		const erro = async (extra: Record<string, unknown>) => {
			const { status, corpo } = await criar(retrato(extra));
			expect(status).toBe(400);
			return corpo.erro as string;
		};
		expect(await erro({ periodos: [] })).toBe('Diga quando essa pessoa liderou.');
		expect(await erro({ pessoaId: c.pessoas.membro, nome: null, periodos: [] })).toBe(
			'Diga quando essa pessoa liderou.'
		);
		expect(await erro({ periodos: [anos(2019, 2017)] })).toBe('O fim vem antes do começo.');
		expect(await erro({ periodos: [anos(2019, anoAtual() + 1)] })).toBe(
			'O fim não pode ser no futuro.'
		);
		expect(await erro({ nome: '   ' })).toBe('Diga quem liderou.');
		expect(await erro({ pessoaId: c.pessoas.membro })).toBe(
			'Escolha alguém da equipe ou digite um nome, não os dois.'
		);
		expect(await erro({ frase: 'x'.repeat(161) })).toBe('A frase pode ter até 160 caracteres.');
		expect(await erro({ legado: 'x'.repeat(801) })).toBe('A história pode ter até 800 caracteres.');
		expect(await erro({ pessoaId: crypto.randomUUID(), nome: null })).toBe(
			'Pessoa não encontrada.'
		);
		expect((await ler(c.tokens.lider)).lideres).toEqual([]);
	});

	it('ninguém tem dois retratos, nem com o nome escrito de outro jeito', async () => {
		await mandato(c.pessoas.lider, '2025-01-10');
		expect((await criar(retrato({ nome: 'Fulano de Tál' }))).status).toBe(201);
		const repetido = {
			status: 409,
			corpo: { erro: 'fulano  de tal já está no mural. Abra o retrato para mudar.' }
		};
		expect(await criar(retrato({ nome: 'fulano  de tal' }))).toEqual(repetido);
		// O nome de quem já está lá pelo cadastro.
		expect((await criar(retrato({ nome: 'lider ana' }))).status).toBe(409);

		const membro = retrato({ pessoaId: c.pessoas.membro, nome: null });
		expect((await criar(membro)).status).toBe(201);
		expect((await criar(membro)).status).toBe(409);
	});

	it('edita, troca a foto e apaga a antiga; o retrato continua o mesmo', async () => {
		const [f1, f2] = [await foto(), await foto()];
		const { corpo } = await criar(retrato({ fotoId: f1 }));
		// Regravar com o mesmo nome e a mesma foto não é repetição.
		expect((await editar(corpo.id, retrato({ fotoId: f1, frase: 'Oi' }))).status).toBe(200);
		expect(await existentes([f1, f2])).toHaveLength(2);

		const mudado = retrato({
			nome: 'Fulano de Tal Filho',
			fotoId: f2,
			periodos: [anos(2010, 2011)]
		});
		expect(await editar(corpo.id, mudado)).toEqual({ status: 200, corpo: { id: corpo.id } });
		const { lideres } = await ler(c.tokens.membro);
		expect(resumo(lideres)).toEqual([['Fulano de Tal Filho', '2010 a 2011']]);
		expect(lideres[0]!.fotoUrl).toBe(`/api/arquivos/${f2}`);
		expect(await existentes([f1, f2])).toEqual([f2]);
	});

	it('quem entrou depois no cadastro assume o retrato que tinha só o nome', async () => {
		const { corpo } = await criar(retrato({ nome: 'Membro João' }));
		const ligado = retrato({ pessoaId: c.pessoas.membro, nome: null });
		expect((await editar(corpo.id, ligado)).status).toBe(200);
		const [l] = (await ler(c.tokens.lider)).lideres;
		expect(l).toMatchObject({ nome: 'Membro João', edicao: { pessoaId: c.pessoas.membro } });
	});

	it('só aceita foto do mural, desta equipe e que não está em outro retrato', async () => {
		const [outra] = await c.ctx.db
			.insert(team)
			.values({ name: 'Outra', slug: `outra-${crypto.randomUUID()}` })
			.returning({ id: team.id });
		const daAna = await foto();
		await criar(retrato({ nome: 'Ana Antiga', fotoId: daAna }));
		for (const fotoId of [
			await foto('award_foto'),
			await foto('lider_foto', outra!.id),
			crypto.randomUUID()
		]) {
			expect(await criar(retrato({ fotoId }))).toEqual({
				status: 400,
				corpo: { erro: 'A foto não foi encontrada. Envie de novo.' }
			});
		}
		expect(await criar(retrato({ fotoId: daAna }))).toEqual({
			status: 400,
			corpo: { erro: 'Esta foto já está em outro retrato.' }
		});
	});

	it('tirar do mural apaga o retrato, os períodos e a foto', async () => {
		const f = await foto();
		const { corpo } = await criar(retrato({ fotoId: f }));
		expect(await tirar(corpo.id)).toEqual({ status: 200, corpo: { ok: true } });
		expect((await ler(c.tokens.membro)).lideres).toEqual([]);
		expect(await existentes([f])).toEqual([]);
		expect(await c.ctx.db.select().from(liderHallPeriodo)).toEqual([]);
		for (const id of [corpo.id, 'nao-e-uuid']) {
			const nada = { status: 404, corpo: { erro: 'Retrato não encontrado.' } };
			expect(await tirar(id)).toEqual(nada);
			expect(await editar(id, retrato())).toEqual(nada);
		}
	});

	it('uma nomeação por engano sai do mural e volta quando a liderança quiser', async () => {
		await mandato(c.pessoas.membro, '2026-02-01', { em: '2026-02-01', motivo: 'encerrado' });
		const escondido = retrato({
			pessoaId: c.pessoas.membro,
			nome: null,
			periodos: [],
			oculto: true
		});
		const { corpo } = await criar(escondido);
		const doMembro = await ler(c.tokens.membro);
		expect([doMembro.lideres, doMembro.ocultos]).toEqual([[], []]);
		const daLider = await ler(c.tokens.lider);
		expect(daLider.lideres).toEqual([]);
		expect(resumo(daLider.ocultos)).toEqual([['Membro João', 'fev. de 2026']]);

		await editar(corpo.id, { ...escondido, oculto: false });
		expect((await ler(c.tokens.membro)).lideres).toHaveLength(1);
		// O histórico da Liderança não mudou.
		expect(await c.ctx.db.select().from(mandatoLider)).toHaveLength(1);
	});

	it('a auditoria registra quem mexeu, sem o nome de quem está no retrato', async () => {
		const { corpo } = await criar(retrato({ nome: 'Fulano Reservado' }));
		await editar(corpo.id, retrato({ nome: 'Fulano Reservado', frase: 'Oi' }));
		await tirar(corpo.id);
		const linhas = await c.ctx.db
			.select()
			.from(auditLog)
			.where(and(eq(auditLog.entity, 'lider_hall'), eq(auditLog.entityId, corpo.id)))
			.orderBy(desc(auditLog.at));
		expect(linhas.map((l) => l.action).sort()).toEqual([
			'hall.lider_atualizado',
			'hall.lider_criado',
			'hall.lider_tirado'
		]);
		expect(linhas.every((l) => l.actorPersonId === c.pessoas.conselheira)).toBe(true);
		expect(JSON.stringify(linhas)).not.toContain('Reservado');
	});
});

describe('a foto do retrato', () => {
	const abrir = (id: string, token: string) =>
		arquivoRoute.GET({
			request: req('GET', `/api/arquivos/${id}`, token),
			params: { id },
			locals: {}
		} as never);
	const apagar = (id: string, token: string) =>
		arquivoRoute.DELETE({
			request: req('DELETE', `/api/arquivos/${id}`, token),
			params: { id },
			locals: {}
		} as never);

	it('abre para quem vê o Hall, e só sai pelo mural', async () => {
		const f = await foto();
		expect((await abrir(f, c.tokens.membro)).status).toBe(200);
		expect((await abrir(f, c.tokens.visitante)).status).toBe(403);
		const recusa = await apagar(f, c.tokens.conselheira);
		expect(recusa.status).toBe(403);
		expect(await recusa.json()).toEqual({
			erro: 'A foto do retrato se troca ou remove no Hall dos Líderes.'
		});
	});
});

describe('quem sai do cadastro', () => {
	it('fica no mural com a remoção reversível e sai de vez com a exclusão definitiva', async () => {
		const f = await foto();
		const pessoa = await novaPessoa('Ciclano Souza');
		await criar(retrato({ pessoaId: pessoa, nome: null, fotoId: f, frase: 'Até logo.' }));

		await c.ctx.db.update(person).set({ deletedAt: new Date() }).where(eq(person.id, pessoa));
		expect(resumo((await ler(c.tokens.membro)).lideres)).toEqual([
			['Ciclano Souza', '2015 a 2017']
		]);

		const excluida = await excluirPessoaPermanentemente(c.ctx.db, {
			personId: pessoa,
			teamId: c.ctx.teamId
		});
		expect(excluida).toEqual({ ok: true });
		expect((await ler(c.tokens.lider)).lideres).toEqual([]);
		expect(await c.ctx.db.select().from(liderHall)).toEqual([]);
		expect(await existentes([f])).toEqual([]);
	});

	it('quem foi anonimizado some, mesmo tendo mandato no histórico', async () => {
		const pessoa = await novaPessoa('Cadastro excluído', { anonymizedAt: new Date() });
		await mandato(pessoa, '2020-01-10', { em: '2021-06-10', motivo: 'substituido' });
		expect((await ler(c.tokens.lider)).lideres).toEqual([]);
	});
});
