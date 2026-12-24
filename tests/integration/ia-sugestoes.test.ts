/**
 * Quem vê cada sugestão da IA (RN-26): o aviso e a ata são de quem pediu; as análises, de quem
 * acompanha a equipe inteira ou de quem pediu; o resumo financeiro, de quem vê o financeiro.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { cenario } from './helpers/equipe';
import { tokenPara } from './helpers/token';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import { aiSuggestion, featureFlag, group } from '../../src/lib/server/db/schema';
import * as statusRoute from '../../src/routes/api/ia/status/+server';
import * as decidirRoute from '../../src/routes/api/ia/sugestoes/[id]/decidir/+server';
import * as inicioRoute from '../../src/routes/api/inicio/+server';

const DIA = 86_400_000;
let ctx: BancoDeTeste;
const { id, pessoa } = cenario(() => ctx);
/** O id de cada sugestão, por uma chave curta. */
const s: Record<string, string> = {};

const pedido = async (quem: string, caminho: string, corpo?: unknown) =>
	({
		request: new Request(`https://app.eagles.test${caminho}`, {
			method: corpo ? 'POST' : 'GET',
			headers: {
				Authorization: `Bearer ${await tokenPara(ctx.db, id[quem]!)}`,
				'Content-Type': 'application/json'
			},
			...(corpo ? { body: JSON.stringify(corpo) } : {})
		}),
		locals: {}
	}) as any;

async function vistasPor(quem: string): Promise<string[]> {
	const r = await statusRoute.GET(await pedido(quem, '/api/ia/status'));
	const ids = new Set(((await r.json()).sugestoes as Array<{ id: string }>).map((x) => x.id));
	return Object.keys(s).filter((chave) => ids.has(s[chave]!));
}
async function decidir(quem: string, chave: string) {
	const evento = await pedido(quem, `/api/ia/sugestoes/${s[chave]}/decidir`, {
		decisao: 'rejeitar'
	});
	return (await decidirRoute.POST({ ...evento, params: { id: s[chave] } })).status;
}
async function pendentesNoInicio(quem: string) {
	const r = await inicioRoute.GET(await pedido(quem, '/api/inicio'));
	return (await r.json()).dashboard.pendencias.sugestoesIaPendentes;
}

async function sugerir(chave: string, quem: string, kind: string, venceEmDias = 7) {
	const [nova] = await ctx.db
		.insert(aiSuggestion)
		.values({
			teamId: ctx.teamId,
			kind,
			requestedByPersonId: id[quem]!,
			inputSnapshot: {},
			output: {},
			expiresAt: new Date(Date.now() + venceEmDias * DIA)
		})
		.returning({ id: aiSuggestion.id });
	s[chave] = nova!.id;
}

beforeAll(async () => {
	process.env.DATABASE_URL = 'postgres://teste:teste@localhost:5432/teste';
	process.env.SESSION_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
	process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
	process.env.NODE_ENV = 'test';
	resetEnvCache();
	ctx = await criarBancoDeTeste();
	setTestDatabase(ctx.db);
	const { db, teamId } = ctx;
	await db
		.insert(featureFlag)
		.values({ teamId, key: 'ia_assistente', enabled: true })
		.onConflictDoUpdate({
			target: [featureFlag.teamId, featureFlag.key],
			set: { enabled: true }
		});
	const [azul, verde] = await db
		.insert(group)
		.values([
			{ teamId, name: 'PG Azul', slug: 'pg-azul' },
			{ teamId, name: 'PG Verde', slug: 'pg-verde' }
		])
		.returning({ id: group.id });
	await pessoa('lider', 'Fulano de Tal', 'lider', { escopo: 'global' });
	await pessoa('conselheira', 'Beltrana Rocha', 'conselheiro', { escopo: 'global' });
	await pessoa('doAzul', 'Ciclano Souza', 'conselheiro', { escopo: { grupo: azul!.id } });
	await pessoa('doVerde', 'Beltrano Lima', 'conselheiro', { escopo: { grupo: verde!.id } });
	await pessoa('membro', 'Ciclana Dias', 'membro');

	await sugerir('ataDaLideranca', 'lider', 'resumo_ata');
	await sugerir('avisoDoAzul', 'doAzul', 'redacao_aviso');
	await sugerir('avisoDoMembro', 'membro', 'redacao_aviso');
	await sugerir('sinaisDaEquipe', 'lider', 'sinais_atencao');
	await sugerir('sinaisDoAzul', 'doAzul', 'sinais_atencao');
	await sugerir('financeiro', 'lider', 'resumo_financeiro');
	await sugerir('vencida', 'lider', 'sinais_atencao', -1);
}, 60_000);

afterAll(async () => {
	setTestDatabase(null);
	await ctx?.fechar();
});

describe('sugestões da IA', () => {
	it('cada pessoa vê só o que é dela ou do cuidado dela', async () => {
		expect(await vistasPor('lider')).toEqual([
			'ataDaLideranca',
			'sinaisDaEquipe',
			'sinaisDoAzul',
			'financeiro'
		]);
		expect(await vistasPor('conselheira')).toEqual(['sinaisDaEquipe', 'sinaisDoAzul']);
		expect(await vistasPor('doAzul')).toEqual(['avisoDoAzul', 'sinaisDoAzul']);
		expect(await vistasPor('doVerde')).toEqual([]);
		expect(await vistasPor('membro')).toEqual(['avisoDoMembro']);
	});

	it('muita sugestão dos outros não esconde a minha', async () => {
		await ctx.db.insert(aiSuggestion).values(
			Array.from({ length: 35 }, () => ({
				teamId: ctx.teamId,
				kind: 'redacao_aviso',
				requestedByPersonId: id.lider!,
				inputSnapshot: {},
				output: {}
			}))
		);
		expect(await vistasPor('membro')).toEqual(['avisoDoMembro']);
	});

	it('o Início conta só as que a pessoa pode ver e ainda valem', async () => {
		await ctx.db
			.update(aiSuggestion)
			.set({ status: 'rejeitada' })
			.where(eq(aiSuggestion.kind, 'redacao_aviso'));
		expect(await pendentesNoInicio('lider')).toBe(4);
		expect(await pendentesNoInicio('conselheira')).toBe(2);
	});

	it('nem decide a que não pode ver, e a resposta não diz que ela existe', async () => {
		expect(await decidir('conselheira', 'ataDaLideranca')).toBe(404);
		expect(await decidir('conselheira', 'financeiro')).toBe(404);
		expect(await decidir('doVerde', 'sinaisDoAzul')).toBe(404);
		expect(await decidir('doAzul', 'sinaisDaEquipe')).toBe(404);
		expect(await decidir('membro', 'ataDaLideranca')).toBe(404);
		expect(await decidir('doAzul', 'sinaisDoAzul')).toBe(200);
		expect(await decidir('lider', 'financeiro')).toBe(200);
	});
});
