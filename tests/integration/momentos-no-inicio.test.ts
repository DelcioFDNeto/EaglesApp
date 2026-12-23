/**
 * Fotos novas no Início, contra PGlite: o que `GET /api/inicio` diz das fotos e dos vídeos que
 * chegaram há pouco. O serviço de mídias está configurado, mas ninguém fala com ele aqui.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { criarPessoaComPapel, req } from './helpers/financeiro';
import { configurarAmbienteMidias, limparAmbienteMidias } from './helpers/midias';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import {
	event,
	eventAudience,
	eventoMidia,
	eventType,
	group,
	groupMember
} from '../../src/lib/server/db/schema';
import { VALIDADE_LINK_MS, verificarLink } from '../../src/lib/server/midias/link';
import type { MomentosNovos } from '../../src/lib/shared/midias';
import * as inicioRoute from '../../src/routes/api/inicio/+server';
import * as listaRoute from '../../src/routes/api/eventos/[id]/midias/+server';

type Pessoa = { id: string; token: string };
type Midia = Partial<typeof eventoMidia.$inferInsert>;

let ctx: BancoDeTeste;
let tipoId: string;
let lider: Pessoa;
let membro: Pessoa;

const MINUTO = 60_000;
const DIA = 86_400_000;
const ha = (dias: number) => new Date(Date.now() - dias * DIA);

async function criarEncontro(dados: Partial<typeof event.$inferInsert> = {}): Promise<string> {
	const [criado] = await ctx.db
		.insert(event)
		.values({
			teamId: ctx.teamId,
			eventTypeId: tipoId,
			title: 'PG de teste',
			startsAt: ha(2),
			...dados
		})
		.returning({ id: event.id });
	return criado!.id;
}

/** Uma mídia do encontro, pronta há `dias`. */
async function guardar(eventId: string, dias: number, dados: Midia = {}): Promise<string> {
	const [criada] = await ctx.db
		.insert(eventoMidia)
		.values({
			teamId: ctx.teamId,
			eventId,
			tipo: 'foto',
			situacao: 'pronta',
			partesEsperadas: 1,
			bytesDeclarados: 1000,
			createdAt: ha(dias + 0.01),
			updatedAt: ha(dias),
			...dados
		})
		.returning({ id: eventoMidia.id });
	return criada!.id;
}

async function momentosNovos(quem: Pessoa): Promise<MomentosNovos[]> {
	const res = await inicioRoute.GET({
		request: req('GET', '/api/inicio', quem.token),
		locals: {}
	} as never);
	expect(res.status).toBe(200);
	return (await res.json()).momentosNovos;
}

/** O que o link assinado autoriza agora. */
const autoriza = (url: string) =>
	verificarLink(
		new URL(url, 'https://app.eagles.test').searchParams.get('t')!,
		process.env.MIDIAS_LINK_SEGREDO!
	);

beforeAll(async () => {
	process.env.DATABASE_URL = 'postgres://teste:teste@localhost:5432/teste';
	process.env.SESSION_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
	process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
	process.env.NODE_ENV = 'test';
	resetEnvCache();
	ctx = await criarBancoDeTeste();
	setTestDatabase(ctx.db);
	const [tipo] = await ctx.db
		.insert(eventType)
		.values({ teamId: ctx.teamId, name: 'PG', slug: 'pg' })
		.returning({ id: eventType.id });
	tipoId = tipo!.id;
	lider = await criarPessoaComPapel(ctx, 'Fulano de Tal', 'fulano@eagles.test', 'lider');
	membro = await criarPessoaComPapel(ctx, 'Beltrana', 'beltrana@eagles.test', 'membro', 'self');
});

afterAll(async () => {
	limparAmbienteMidias();
	setTestDatabase(null);
	await ctx.fechar();
});

beforeEach(async () => {
	await ctx.db.delete(event);
	// Ninguém atende neste endereço: o Início não pode esperar pelo serviço.
	configurarAmbienteMidias('http://127.0.0.1:9', 'chave-de-um-servico-que-nao-esta-no-ar');
});

describe('fotos novas no Início', () => {
	it('traz as 4 últimas, da mais nova à mais antiga, e o total do encontro', async () => {
		const encontro = await criarEncontro({ title: 'PG na casa de Fulano' });
		const ids: string[] = [];
		for (const dias of [5, 4, 3, 2]) ids.unshift(await guardar(encontro, dias));
		ids.unshift(await guardar(encontro, 1, { tipo: 'video', duracaoSegundos: 9 }));

		const [novos, ...outros] = await momentosNovos(membro);
		expect(outros).toEqual([]);
		expect(novos).toMatchObject({
			eventoId: encontro,
			titulo: 'PG na casa de Fulano',
			fotos: 4,
			videos: 1
		});
		expect(Date.now() - new Date(novos!.ultimaEm).getTime()).toBeLessThan(DIA + MINUTO);
		expect(novos!.itens.map((i) => i.id)).toEqual(ids.slice(0, 4));

		// A miniatura da foto e a capa do vídeo, com link só desta pessoa.
		expect(novos!.itens.map((i) => autoriza(i.url))).toEqual(
			ids.slice(0, 4).map((midiaId, n) => ({
				midiaId,
				variante: n === 0 ? 'capa' : 'miniatura',
				personId: membro.id
			}))
		);
	});

	it('a que ainda está chegando ou foi recusada não é novidade', async () => {
		const encontro = await criarEncontro();
		for (const situacao of ['enviando', 'processando', 'recusada'] as const) {
			await guardar(encontro, 1, { situacao });
		}
		expect(await momentosNovos(membro)).toEqual([]);

		await guardar(encontro, 1);
		expect(await momentosNovos(membro)).toMatchObject([{ fotos: 1, videos: 0 }]);
	});

	it('vale por 14 dias desde a última, que traz de volta o encontro inteiro', async () => {
		const encontro = await criarEncontro({ startsAt: ha(40) });
		await guardar(encontro, 15);
		expect(await momentosNovos(membro)).toEqual([]);

		await guardar(encontro, 13);
		expect(await momentosNovos(membro)).toMatchObject([{ eventoId: encontro, fotos: 2 }]);
	});

	it('só para quem vê o encontro', async () => {
		const [grupo] = await ctx.db
			.insert(group)
			.values({ teamId: ctx.teamId, name: 'PG Norte', slug: 'pg-norte' })
			.returning({ id: group.id });
		const encontro = await criarEncontro({ groupId: grupo!.id, audienceScope: 'groups' });
		await ctx.db.insert(eventAudience).values({ eventId: encontro, groupId: grupo!.id });
		await guardar(encontro, 1);
		expect(await momentosNovos(membro)).toEqual([]);
		expect(await momentosNovos(lider)).toHaveLength(1);

		await ctx.db.insert(groupMember).values({ groupId: grupo!.id, personId: membro.id });
		expect(await momentosNovos(membro)).toHaveLength(1);
	});

	it('até 3 encontros, começando pelo que recebeu a última, e nenhum cancelado', async () => {
		const [a, b, c, d] = [
			await criarEncontro({ title: 'A' }),
			await criarEncontro({ title: 'B' }),
			await criarEncontro({ title: 'C' }),
			await criarEncontro({ title: 'D' })
		];
		await guardar(a, 3);
		await guardar(b, 1);
		await guardar(c, 4);
		await guardar(d, 2);
		const cancelado = { title: 'Cancelado', status: 'cancelled', cancelledAt: ha(1) } as const;
		await guardar(await criarEncontro(cancelado), 0);
		expect((await momentosNovos(membro)).map((m) => m.titulo)).toEqual(['B', 'D', 'A']);
	});

	it('o link não muda a cada abertura, para o celular não baixar tudo de novo', async () => {
		await guardar(await criarEncontro(), 1);
		// No começo de um quarto de hora do relógio.
		const base = Math.ceil(Date.now() / (15 * MINUTO)) * 15 * MINUTO;
		const aos = async (minutos: number) => {
			vi.setSystemTime(base + minutos * MINUTO);
			return (await momentosNovos(membro))[0]!.itens[0]!.url;
		};
		vi.useFakeTimers({ toFake: ['Date'] });
		try {
			const url = await aos(0);
			expect(await aos(14)).toBe(url);
			expect(autoriza(url)).not.toBeNull();
			expect(await aos(15)).not.toBe(url);

			// E nunca vale mais que os outros.
			const tarde = await aos(14);
			vi.setSystemTime(base + 14 * MINUTO + VALIDADE_LINK_MS);
			expect(autoriza(tarde)).toBeNull();
		} finally {
			vi.useRealTimers();
		}
	});

	it('sem o serviço configurado, o Início abre sem as fotos', async () => {
		await guardar(await criarEncontro(), 1);
		limparAmbienteMidias();
		expect(await momentosNovos(membro)).toEqual([]);
	});
});

describe('a página do encontro', () => {
	it('diz até qual foto a pessoa viu, com a mesma data do Início', async () => {
		const encontro = await criarEncontro();
		const lista = async () => {
			const res = await listaRoute.GET({
				request: req('GET', `/api/eventos/${encontro}/midias`, membro.token),
				params: { id: encontro },
				locals: {}
			} as never);
			expect(res.status).toBe(200);
			return res.json();
		};
		expect((await lista()).ultimaEm).toBeNull();

		await guardar(encontro, 2);
		await guardar(encontro, 1);
		const [novos] = await momentosNovos(membro);
		expect((await lista()).ultimaEm).toBe(novos!.ultimaEm);
	});
});
