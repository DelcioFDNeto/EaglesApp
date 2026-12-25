/** Emblemas pela API, contra PGlite: quem cria, quem entrega, quem vê e o que fica na carta. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { montarCenarioHall, type CenarioHall } from './helpers/hall';
import { criarPessoaComPapel } from './helpers/financeiro';
import { em } from './helpers/equipe';
import {
	auditLog,
	conquista,
	consent,
	emblema,
	emblemaPessoa,
	event,
	eventType,
	featureFlag,
	filaEnvio,
	group,
	groupMember,
	notification,
	person,
	personProfile,
	presence,
	team
} from '../../src/lib/server/db/schema';
import { conferirTodasAsEquipes } from '../../src/lib/server/emblemas/conferir';
import { garantirEmblemasIniciais } from '../../src/lib/server/emblemas/iniciais';
import { anonimizarPessoaDefinitivamente } from '../../src/lib/server/pessoas/remocao';
import type {
	EmblemaDaEquipe,
	EmblemaGanho,
	EmblemasDaPessoa,
	MeusEmblemas,
	QuemTemOEmblema
} from '../../src/lib/shared/emblemas';
import * as conquistasRoute from '../../src/routes/api/conquistas/+server';
import * as conferirRoute from '../../src/routes/api/emblemas/conferir/+server';
import * as emblemasRoute from '../../src/routes/api/emblemas/+server';
import * as emblemaRoute from '../../src/routes/api/emblemas/[id]/+server';
import * as entregarRoute from '../../src/routes/api/emblemas/[id]/pessoas/+server';
import * as retirarRoute from '../../src/routes/api/emblemas/[id]/pessoas/[pessoaId]/+server';
import * as daPessoaRoute from '../../src/routes/api/pessoas/[id]/emblemas/+server';
import * as meuPerfilRoute from '../../src/routes/api/pessoas/me/+server';
import * as meusRoute from '../../src/routes/api/pessoas/me/emblemas/+server';

type Pessoa = { id: string; token: string };

let c: CenarioHall;
let lider: Pessoa;
let conselheira: Pessoa;
let fulano: Pessoa;
let visitante: Pessoa;
/** Cuida só do subgrupo de Ciclano. */
let doSubgrupo: Pessoa;
let ciclano: Pessoa;
let master: Pessoa;
let pg: string;
/** Encontros de outubro, na ordem. */
let encontros: string[];

const conferir = (quem: Pessoa, corpo: unknown = {}) =>
	c.chamar(conferirRoute, 'POST', '/api/emblemas/conferir', quem.token, corpo);
const mostrou = (quem: Pessoa, vistos: unknown) =>
	c.chamar(conferirRoute, 'PATCH', '/api/emblemas/conferir', quem.token, { vistos });
const nomes = (lista: ReadonlyArray<{ nome: string }>) => lista.map((e) => e.nome);

async function meus(quem: Pessoa): Promise<MeusEmblemas> {
	const r = await c.chamar(meusRoute, 'GET', '/api/pessoas/me/emblemas', quem.token);
	expect(r.status).toBe(200);
	return r.corpo;
}
const escolher = (quem: Pessoa, naCarta: unknown) =>
	c.chamar(meusRoute, 'PUT', '/api/pessoas/me/emblemas', quem.token, { naCarta });

const daFicha = (quem: Pessoa, id: string) =>
	c.chamar(daPessoaRoute, 'GET', `/api/pessoas/${id}/emblemas`, quem.token, undefined, { id });

const PATCH = {
	nome: 'Fez o café',
	descricao: 'Fazer o café de um encontro.',
	simbolo: 'cozinha',
	forma: 'redondo',
	cor: 'laranja',
	regra: null as string | null,
	meta: null as number | null
};
const criar = (quem: Pessoa, mudancas: Record<string, unknown> = {}) =>
	c.chamar(emblemasRoute, 'POST', '/api/emblemas', quem.token, { ...PATCH, ...mudancas });
const mudar = (quem: Pessoa, id: string, mudancas: Record<string, unknown> = {}) =>
	c.chamar(
		emblemaRoute,
		'PUT',
		`/api/emblemas/${id}`,
		quem.token,
		{ ...PATCH, ...mudancas },
		{ id }
	);
const apagar = (quem: Pessoa, id: string) =>
	c.chamar(emblemaRoute, 'DELETE', `/api/emblemas/${id}`, quem.token, undefined, { id });
const abrir = (quem: Pessoa, id: string) =>
	c.chamar(emblemaRoute, 'GET', `/api/emblemas/${id}`, quem.token, undefined, { id });
const entregar = (quem: Pessoa, id: string, pessoas: string[], motivo?: string) =>
	c.chamar(
		entregarRoute,
		'POST',
		`/api/emblemas/${id}/pessoas`,
		quem.token,
		{ pessoas, motivo },
		{ id }
	);
const retirar = (quem: Pessoa, id: string, pessoaId: string) =>
	c.chamar(
		retirarRoute,
		'DELETE',
		`/api/emblemas/${id}/pessoas/${pessoaId}`,
		quem.token,
		undefined,
		{ id, pessoaId }
	);

async function lista(quem: Pessoa) {
	const r = await c.chamar(emblemasRoute, 'GET', '/api/emblemas', quem.token);
	expect(r.status).toBe(200);
	return r.corpo as { emblemas: EmblemaDaEquipe[]; podeEditar: boolean };
}
/** O id de um dos iniciais. */
async function o(nome: string) {
	const [linha] = await c.ctx.db
		.select({ id: emblema.id })
		.from(emblema)
		.where(and(eq(emblema.teamId, c.ctx.teamId), eq(emblema.nome, nome)));
	return linha!.id;
}
const veio = (quem: Pessoa, encontro: number) =>
	c.ctx.db.insert(presence).values({ personId: quem.id, eventId: encontros[encontro]! });

beforeAll(async () => {
	c = await montarCenarioHall();
	const { db, teamId } = c.ctx;
	const de = (chave: keyof CenarioHall['pessoas']) => ({
		id: c.pessoas[chave],
		token: c.tokens[chave]
	});
	lider = de('lider');
	conselheira = de('conselheira');
	fulano = de('membro');
	visitante = de('visitante');
	const [grupo] = await db
		.insert(group)
		.values({ teamId, name: 'PG Norte', slug: 'pg-norte' })
		.returning({ id: group.id });
	pg = grupo!.id;
	doSubgrupo = await criarPessoaComPapel(c.ctx, 'Beltrana', 'beltrana@x.test', 'conselheiro', {
		grupo: pg
	});
	ciclano = await criarPessoaComPapel(c.ctx, 'Ciclano Souza', 'ciclano@x.test', 'membro', 'self');
	master = await criarPessoaComPapel(c.ctx, 'Master', 'master@x.test', 'master');
	await db
		.insert(groupMember)
		.values({ groupId: pg, personId: ciclano.id, joinedAt: em('2026-01-01') });
	for (const p of [lider, conselheira, fulano, visitante, doSubgrupo, ciclano])
		await db.insert(personProfile).values({ personId: p.id });
	await db
		.insert(featureFlag)
		.values({ teamId, key: 'notificacoes_ativas', description: 'x', enabled: true });
	const [tipo] = await db
		.insert(eventType)
		.values({ teamId, slug: 'pg', name: 'PG' })
		.returning({ id: eventType.id });
	const criados = await db
		.insert(event)
		.values(
			['2026-10-03', '2026-10-10', '2026-10-17'].map((dia) => ({
				teamId,
				title: 'PG',
				eventTypeId: tipo!.id,
				startsAt: em(dia)
			}))
		)
		.returning({ id: event.id });
	encontros = criados.map((e) => e.id);
});

afterAll(() => c.fechar());

beforeEach(async () => {
	const { db, teamId } = c.ctx;
	for (const tabela of [emblema, conquista, presence, notification, filaEnvio])
		await db.delete(tabela);
	await db.update(personProfile).set({ emblemasNaCarta: null, photoUrl: null });
	await garantirEmblemasIniciais(db, teamId);
});

describe('quem usa o app', () => {
	it('conta o que fez neste aparelho, e ganha', async () => {
		const marcas = [
			{ chave: 'tour', em: '2026-11-02T12:00:00.000Z' },
			{ chave: 'instalou', em: null }
		];
		const r = await conferir(fulano, { marcas });
		expect(r.status).toBe(200);
		const novos: EmblemaGanho[] = r.corpo.novos;
		expect(novos).toHaveLength(2);
		expect(novos).toContainEqual({
			id: await o('Sobrevoo'),
			nome: 'Sobrevoo',
			descricao: 'Fazer o tour e conhecer o app.',
			simbolo: 'bussola',
			forma: 'losango',
			cor: 'azul',
			em: '2026-11-02T12:00:00.000Z',
			motivo: null,
			daLideranca: false
		});
		expect((await conferir(ciclano)).corpo.novos).toEqual([]);
	});

	it('o novo volta até o app dizer que mostrou: a resposta pode se perder no caminho', async () => {
		const marcas = [
			{ chave: 'tour', em: null },
			{ chave: 'instalou', em: null }
		];
		await conferir(ciclano, { marcas });
		const { novos } = (await conferir(fulano, { marcas })).corpo;
		expect(novos).toHaveLength(2);
		expect((await conferir(fulano)).corpo.novos).toEqual(novos);

		const [este, outro] = novos.map((n: EmblemaGanho) => n.id);
		expect((await mostrou(fulano, [este])).status).toBe(204);
		expect((await conferir(fulano)).corpo.novos).toEqual([novos[1]]);
		await mostrou(fulano, [este, outro]);
		expect((await conferir(fulano)).corpo.novos).toEqual([]);
		// O que apareceu para um não vale para o outro.
		expect((await conferir(ciclano)).corpo.novos).toHaveLength(2);
		expect((await meus(fulano)).ganhos).toHaveLength(2);
	});

	it('o que fez antes de existirem emblemas também conta', async () => {
		await c.chamar(conquistasRoute, 'POST', '/api/conquistas', fulano.token, {
			conquistas: [{ chave: 'chegada', em: '2026-08-02T12:00:00.000Z' }]
		});
		await veio(fulano, 1);
		const { novos } = (await conferir(fulano)).corpo;
		expect(novos.map((n: EmblemaGanho) => [n.nome, n.em])).toEqual([
			['Primeiro voo', em('2026-10-10').toISOString()],
			['Boas-vindas ao ninho', '2026-08-02T12:00:00.000Z']
		]);
	});

	it('o relógio adiantado não guarda um dia que não chegou', async () => {
		const amanha = new Date(Date.now() + 86_400_000).toISOString();
		const { novos } = (await conferir(fulano, { marcas: [{ chave: 'tour', em: amanha }] })).corpo;
		expect(Date.parse(novos[0].em)).toBeLessThanOrEqual(Date.now());
	});

	it('preparar o app só conta para quem organiza a equipe', async () => {
		const marcas = [{ chave: 'primeiros-passos', em: null }];
		expect(nomes((await conferir(lider, { marcas })).corpo.novos)).toEqual(['Ninho pronto']);
		expect((await conferir(fulano, { marcas })).corpo.novos).toEqual([]);
	});

	it('recusa quem não tem perfil no app e corpo estranho; o Master não coleciona', async () => {
		const marcas = [{ chave: 'tour', em: null }];
		expect((await conferir(visitante, { marcas })).status).toBe(403);
		expect((await conferir({ id: '', token: 'invalido' }, { marcas })).status).toBe(401);
		expect((await conferir(fulano, { marcas: [{ chave: 'pontos', em: null }] })).status).toBe(400);
		expect((await mostrou(visitante, [await o('Sobrevoo')])).status).toBe(403);
		expect((await mostrou({ id: '', token: 'invalido' }, [])).status).toBe(401);
		expect((await mostrou(fulano, ['x'])).status).toBe(400);
		expect((await conferir(master, { marcas })).corpo).toEqual({ novos: [] });
		expect(await c.ctx.db.select().from(emblemaPessoa)).toEqual([]);
		expect(await meus(master)).toEqual({ ganhos: [], porGanhar: [], naCarta: [] });
	});

	it('vê os que tem, do mais recente ao mais antigo, e o que fazer para ganhar os outros', async () => {
		await veio(fulano, 0);
		await conferir(fulano, {
			marcas: [
				{ chave: 'tour', em: '2026-11-02T12:00:00.000Z' },
				{ chave: 'instalou', em: null }
			]
		});
		const { ganhos, porGanhar, naCarta } = await meus(fulano);
		expect(nomes(ganhos)).toEqual(['Sobrevoo', 'Primeiro voo', 'Sempre à mão']);
		expect(naCarta).toEqual(ganhos.map((g) => g.id));
		expect(nomes(porGanhar)).toEqual([
			'Cara conhecida',
			'Palavra dada',
			'Na escuta',
			'Boas-vindas ao ninho',
			'De casa',
			'Olhar atento',
			'Mãos à obra',
			'Coração de servo',
			'Vestiu a camisa',
			'Raízes',
			'Trouxe um amigo',
			'Mão estendida'
		]);
		// A regra diz ao app onde se faz aquilo; sem regra, quem entrega é a liderança.
		expect(porGanhar.slice(0, 2).map((e) => e.regra)).toEqual(['foto', 'respostas']);
		expect(porGanhar.filter((e) => e.regra === null).map((e) => e.nome)).toEqual([
			'Trouxe um amigo',
			'Mão estendida'
		]);
	});

	it('não oferece o que a pessoa não tem como ganhar', async () => {
		expect(nomes((await meus(lider)).porGanhar)).toContain('Ninho pronto');
		await c.ctx.db
			.update(emblema)
			.set({ ativo: false })
			.where(eq(emblema.id, await o('De casa')));
		expect(nomes((await meus(fulano)).porGanhar)).not.toContain('De casa');

		const menor = await criarPessoaComPapel(c.ctx, 'Menor', 'menor@x.test', 'membro', 'self');
		await c.ctx.db.insert(personProfile).values({ personId: menor.id });
		await c.ctx.db
			.update(person)
			.set({ birthDate: `${new Date().getUTCFullYear() - 17}-01-01` })
			.where(eq(person.id, menor.id));
		expect(nomes((await meus(menor)).porGanhar)).not.toContain('Cara conhecida');
		for (const kind of ['dados_cadastrais', 'foto'])
			await c.ctx.db.insert(consent).values({
				teamId: c.ctx.teamId,
				personId: menor.id,
				kind,
				action: 'concedido',
				grantedBy: 'responsavel',
				guardianName: 'Beltrana de Tal',
				collectedByPersonId: lider.id
			});
		expect(nomes((await meus(menor)).porGanhar)).toContain('Cara conhecida');
	});

	it('escolhe até três para a carta, na ordem que quiser, ou nenhum', async () => {
		for (const n of [0, 1, 2]) await veio(fulano, n);
		await conferir(fulano, {
			marcas: ['tour', 'instalou', 'chegada'].map((chave, i) => ({
				chave,
				em: em(`2026-11-0${i + 1}`).toISOString()
			}))
		});
		const { ganhos, naCarta } = await meus(fulano);
		expect(ganhos).toHaveLength(4);
		expect(naCarta).toEqual(ganhos.slice(0, 3).map((g) => g.id));

		const invertida = [ganhos[3]!.id, ganhos[0]!.id];
		expect((await escolher(fulano, invertida)).status).toBe(200);
		expect((await meus(fulano)).naCarta).toEqual(invertida);
		const perfil = await c.chamar(meuPerfilRoute, 'GET', '/api/pessoas/me', fulano.token);
		expect(perfil.corpo.emblemasNaCarta).toEqual(
			[ganhos[3]!, ganhos[0]!].map(({ id, nome, descricao, simbolo, forma, cor }) => ({
				id,
				nome,
				descricao,
				simbolo,
				forma,
				cor
			}))
		);

		await escolher(fulano, []);
		expect((await meus(fulano)).naCarta).toEqual([]);
	});

	it('na carta só entra emblema que é da pessoa', async () => {
		await veio(fulano, 0);
		await conferir(fulano);
		const [ganho] = (await meus(fulano)).ganhos;
		const outro = await o('De casa');
		expect((await escolher(fulano, [ganho!.id, outro])).status).toBe(400);
		expect((await escolher(fulano, [ganho!.id, outro, outro, ganho!.id])).status).toBe(400);
		expect((await escolher(fulano, 'todos')).status).toBe(400);
		expect((await escolher(visitante, [])).status).toBe(403);
		// Um emblema apagado sai da carta sozinho, sem deixar buraco.
		await escolher(fulano, [ganho!.id]);
		await apagar(lider, ganho!.id);
		expect((await meus(fulano)).naCarta).toEqual([]);
	});
});

describe('a liderança cuida dos emblemas', () => {
	it('cria, e quem já fez o que ele pede ganha na hora', async () => {
		await veio(fulano, 0);
		await veio(fulano, 1);
		await veio(ciclano, 0);
		const r = await criar(conselheira, {
			nome: 'Dois encontros',
			descricao: 'Vir a 2 encontros.',
			regra: 'presencas',
			meta: 2
		});
		expect(r.status).toBe(201);
		expect(r.corpo.pessoas).toBe(1);
		const { emblemas, podeEditar } = await lista(lider);
		expect(podeEditar).toBe(true);
		// Os da liderança vêm depois dos de fábrica.
		expect(emblemas.at(-1)).toEqual({
			...PATCH,
			id: r.corpo.id,
			nome: 'Dois encontros',
			descricao: 'Vir a 2 encontros.',
			regra: 'presencas',
			meta: 2,
			ativo: true,
			pessoas: 1
		});
		expect(nomes((await conferir(fulano)).corpo.novos)).toContain('Dois encontros');
	});

	it('só quem cuida da equipe toda cria, muda e apaga', async () => {
		const id = await o('De casa');
		for (const quem of [doSubgrupo, fulano, visitante]) {
			expect((await criar(quem)).status).toBe(403);
			expect((await mudar(quem, id)).status).toBe(403);
			expect((await apagar(quem, id)).status).toBe(403);
		}
		for (const quem of [fulano, visitante]) {
			expect((await c.chamar(emblemasRoute, 'GET', '/api/emblemas', quem.token)).status).toBe(403);
			expect((await abrir(quem, id)).status).toBe(403);
		}
		expect((await lista(doSubgrupo)).podeEditar).toBe(false);
	});

	it('dois com o mesmo nome confundiriam: recusa', async () => {
		expect((await criar(lider, { nome: 'De casa' })).status).toBe(409);
		const { id } = (await criar(lider)).corpo;
		const r = await mudar(lider, id, { nome: 'De casa' });
		expect(r.status).toBe(409);
		expect(r.corpo.erro).toBe('Já existe um emblema com esse nome.');
		expect((await criar(lider, { nome: '' })).status).toBe(400);
	});

	it('muda a regra: quem já tinha continua, e quem passou a cumprir ganha', async () => {
		await veio(fulano, 0);
		await conferir(fulano);
		const id = await o('Primeiro voo');
		const r = await mudar(lider, id, { nome: 'Fez o tour', regra: 'tour' });
		expect(r).toEqual({ status: 200, corpo: { id, pessoas: 0 } });
		await conferir(ciclano, { marcas: [{ chave: 'tour', em: null }] });
		const { corpo } = await abrir(lider, id);
		expect(nomes(corpo.pessoas)).toEqual(['Ciclano Souza', 'Membro João']);
		expect(corpo.emblema).toMatchObject({ nome: 'Fez o tour', regra: 'tour', meta: null });
	});

	it('para de entregar, e volta quando quiser', async () => {
		const id = await o('Primeiro voo');
		const dele = { nome: 'Primeiro voo', regra: 'presencas', meta: 1 };
		await mudar(lider, id, { ...dele, ativo: false });
		await veio(fulano, 0);
		expect((await conferir(fulano)).corpo.novos).toEqual([]);
		expect((await entregar(lider, id, [fulano.id])).status).toBe(409);
		expect((await mudar(lider, id, dele)).corpo.pessoas).toBe(1);
	});

	it('apaga, e ninguém mais tem', async () => {
		await veio(fulano, 0);
		await conferir(fulano);
		expect((await apagar(lider, await o('Primeiro voo'))).status).toBe(204);
		expect((await meus(fulano)).ganhos).toEqual([]);
	});

	it('o de outra equipe não existe', async () => {
		const [outra] = await c.ctx.db
			.insert(team)
			.values({ slug: 'outra', name: 'Outra' })
			.returning({ id: team.id });
		await garantirEmblemasIniciais(c.ctx.db, outra!.id);
		const [deFora] = await c.ctx.db
			.select({ id: emblema.id })
			.from(emblema)
			.where(eq(emblema.teamId, outra!.id));
		for (const id of [deFora!.id, 'nao-e-um-id']) {
			expect((await abrir(lider, id)).status).toBe(404);
			expect((await mudar(lider, id)).status).toBe(404);
			expect((await apagar(lider, id)).status).toBe(404);
			expect((await entregar(lider, id, [fulano.id])).status).toBe(404);
			expect((await retirar(lider, id, fulano.id)).status).toBe(404);
		}
		expect((await lista(lider)).emblemas).toHaveLength(16);
	});
});

describe('entregar à mão', () => {
	it('a várias pessoas, com o motivo que só elas e a liderança leem', async () => {
		const id = await o('Trouxe um amigo');
		const r = await entregar(lider, id, [fulano.id, ciclano.id], 'Trouxe o primo.');
		expect(r).toEqual({ status: 201, corpo: { entregues: 2 } });
		const { novos } = (await conferir(fulano)).corpo;
		expect(novos).toHaveLength(1);
		expect(novos[0]).toMatchObject({ nome: 'Trouxe um amigo', motivo: 'Trouxe o primo.' });
		expect(novos[0].daLideranca).toBe(true);
		expect(Date.now() - Date.parse(novos[0].em)).toBeLessThan(60_000);

		const { pessoas } = (await abrir(conselheira, id)).corpo as { pessoas: QuemTemOEmblema[] };
		expect(nomes(pessoas)).toEqual(['Ciclano Souza', 'Membro João']);
		expect(pessoas[0]).toMatchObject({ motivo: 'Trouxe o primo.', entreguePor: 'Líder Ana' });
	});

	it('o Master entrega sem aparecer, e quem saiu da equipe sai da lista', async () => {
		const id = await o('Trouxe um amigo');
		const saiu = await criarPessoaComPapel(c.ctx, 'Foi Embora', 'foi@x.test', 'membro', 'self');
		await entregar(master, id, [fulano.id, saiu.id]);
		await c.ctx.db.update(person).set({ deletedAt: new Date() }).where(eq(person.id, saiu.id));
		const { pessoas, emblema: aberto } = (await abrir(lider, id)).corpo;
		expect(pessoas).toHaveLength(1);
		expect(pessoas[0]).toMatchObject({ nome: 'Membro João', entreguePor: null });
		expect(aberto.pessoas).toBe(1);
	});

	it('a pessoa recebe um aviso só com o nome do emblema, uma vez', async () => {
		const id = await o('Trouxe um amigo');
		await entregar(lider, id, [fulano.id], 'Trouxe o primo.');
		expect((await entregar(conselheira, id, [fulano.id], 'De novo.')).corpo.entregues).toBe(0);
		const avisos = await c.ctx.db.select().from(notification);
		expect(avisos).toHaveLength(1);
		expect(avisos[0]).toMatchObject({
			personId: fulano.id,
			title: 'Você ganhou um emblema',
			body: 'Trouxe um amigo',
			href: '/perfil#emblemas'
		});
		expect((await c.ctx.db.select().from(filaEnvio)).map((f) => f.canal)).toEqual(['push']);
		expect((await meus(fulano)).ganhos[0]!.motivo).toBe('Trouxe o primo.');
	});

	it('a auditoria diz quem entregou, sem o motivo', async () => {
		await entregar(lider, await o('Trouxe um amigo'), [fulano.id], 'Assunto delicado.');
		const linhas = await c.ctx.db
			.select()
			.from(auditLog)
			.where(eq(auditLog.action, 'emblema.entregue'));
		const ultima = linhas.at(-1)!;
		expect(ultima.actorPersonId).toBe(lider.id);
		expect(ultima.after).toEqual({ emblema: 'Trouxe um amigo', pessoas: [fulano.id] });
		expect(JSON.stringify(linhas)).not.toContain('delicado');
	});

	it('quem cuida de um subgrupo entrega só às pessoas dele, e só vê as dele', async () => {
		const id = await o('Mão estendida');
		expect((await entregar(doSubgrupo, id, [ciclano.id])).corpo.entregues).toBe(1);
		// Uma fora do alcance recusa o pedido todo: meia entrega confundiria quem entregou.
		expect((await entregar(doSubgrupo, id, [ciclano.id, fulano.id])).status).toBe(403);
		expect((await meus(fulano)).ganhos).toEqual([]);
		await entregar(lider, id, [fulano.id]);
		expect(nomes((await abrir(doSubgrupo, id)).corpo.pessoas)).toEqual(['Ciclano Souza']);
		expect((await lista(doSubgrupo)).emblemas.find((e) => e.id === id)!.pessoas).toBe(1);
		expect((await retirar(doSubgrupo, id, fulano.id)).status).toBe(403);
		expect((await entregar(fulano, id, [fulano.id])).status).toBe(403);
	});

	it('só para quem está na equipe', async () => {
		const id = await o('Mão estendida');
		const saiu = await criarPessoaComPapel(c.ctx, 'Saiu', 'saiu@x.test', 'membro', 'self');
		await c.ctx.db.update(person).set({ deletedAt: new Date() }).where(eq(person.id, saiu.id));
		for (const quem of [saiu.id, master.id, '0194a1f0-0000-7000-8000-000000000001'])
			expect((await entregar(lider, id, [fulano.id, quem])).status).toBe(404);
		expect((await entregar(lider, id, [])).status).toBe(400);
		expect((await meus(fulano)).ganhos).toEqual([]);
	});

	it('o que o app também dá pode ser entregue antes, e continua um só', async () => {
		const id = await o('Primeiro voo');
		await entregar(lider, id, [fulano.id], 'Vinha antes do app.');
		await veio(fulano, 0);
		await conferir(fulano);
		const { ganhos } = await meus(fulano);
		expect(ganhos).toHaveLength(1);
		expect(ganhos[0]).toMatchObject({ daLideranca: true, motivo: 'Vinha antes do app.' });
	});

	it('tira o que entregou por engano, com o aviso; o que o app deu fica', async () => {
		const id = await o('Trouxe um amigo');
		await entregar(lider, id, [fulano.id]);
		expect((await retirar(conselheira, id, fulano.id)).status).toBe(204);
		expect((await meus(fulano)).ganhos).toEqual([]);
		expect(await c.ctx.db.select().from(notification)).toEqual([]);
		expect(await c.ctx.db.select().from(filaEnvio)).toEqual([]);
		expect((await retirar(conselheira, id, fulano.id)).status).toBe(404);
		// Entregue outra vez, avisa outra vez.
		await entregar(lider, id, [fulano.id]);
		expect(await c.ctx.db.select().from(notification)).toHaveLength(1);

		await veio(fulano, 0);
		await conferir(fulano);
		expect((await retirar(lider, await o('Primeiro voo'), fulano.id)).status).toBe(409);
	});
});

describe('na ficha', () => {
	it('quem cuida da pessoa vê os que ela tem e o que pode entregar', async () => {
		await veio(ciclano, 0);
		await conferir(ciclano);
		const deCiclano = async (quem: Pessoa) => {
			const r = await daFicha(quem, ciclano.id);
			expect(r.status).toBe(200);
			return r.corpo as EmblemasDaPessoa;
		};
		for (const quem of [lider, doSubgrupo]) {
			const { ganhos, paraEntregar, podeEntregar } = await deCiclano(quem);
			expect(nomes(ganhos)).toEqual(['Primeiro voo']);
			expect(podeEntregar).toBe(true);
			expect(paraEntregar).toHaveLength(15);
			expect(nomes(paraEntregar)).not.toContain('Primeiro voo');
		}
		// A própria pessoa vê os seus, sem ter o que entregar.
		expect(await deCiclano(ciclano)).toMatchObject({ podeEntregar: false, paraEntregar: [] });
	});

	it('os outros não veem', async () => {
		expect((await daFicha(fulano, ciclano.id)).status).toBe(403);
		expect((await daFicha(doSubgrupo, fulano.id)).status).toBe(403);
		expect((await daFicha(visitante, visitante.id)).status).toBe(403);
		expect((await daFicha(lider, master.id)).status).toBe(404);
		expect((await daFicha(lider, 'x')).status).toBe(404);
	});
});

describe('sem ninguém abrir o app', () => {
	it('a rotina entrega a quem já fez, e a pessoa vê quando entrar', async () => {
		await veio(fulano, 0);
		await veio(ciclano, 1);
		expect(await conferirTodasAsEquipes(c.ctx.db)).toBe(2);
		expect((await lista(lider)).emblemas.find((e) => e.nome === 'Primeiro voo')!.pessoas).toBe(2);
		expect(nomes((await conferir(fulano)).corpo.novos)).toEqual(['Primeiro voo']);
	});

	it('a exclusão definitiva apaga os emblemas da pessoa, e o que ela entregou continua', async () => {
		const saiu = await criarPessoaComPapel(c.ctx, 'Vai Sair', 'vai@x.test', 'lider');
		const id = await o('Trouxe um amigo');
		await entregar(saiu, id, [fulano.id]);
		await entregar(lider, id, [saiu.id]);
		await anonimizarPessoaDefinitivamente(c.ctx.db, {
			personId: saiu.id,
			teamId: c.ctx.teamId,
			atorId: lider.id,
			motivo: null
		});
		const { pessoas } = (await abrir(lider, id)).corpo as { pessoas: QuemTemOEmblema[] };
		expect(nomes(pessoas)).toEqual(['Membro João']);
		expect(pessoas[0]!.entreguePor).toBeNull();
		const guardados = await c.ctx.db.select({ de: emblemaPessoa.personId }).from(emblemaPessoa);
		expect(guardados).toEqual([{ de: fulano.id }]);
	});
});
