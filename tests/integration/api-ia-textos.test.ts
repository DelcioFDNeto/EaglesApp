/**
 * Aviso, ata e convite escritos com a IA: o que a rota manda ao provedor não leva nome de ninguém
 * que o sistema conhece, nem contato, nem o endereço do encontro (ADR 0003), e o texto volta com os
 * nomes como foram escritos. O provedor é um `fetch` falso, que guarda o que receberia.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { criarPessoaComPapel, req } from './helpers/financeiro';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import {
	aiInteractionLog,
	escala,
	event,
	eventType,
	featureFlag,
	person,
	responsabilidade
} from '../../src/lib/server/db/schema';
import { salvarConfigIa } from '../../src/lib/server/ia/config';
import * as redigirRoute from '../../src/routes/api/ia/redigir/+server';
import * as iaTextoRoute from '../../src/routes/api/eventos/ia-texto/+server';

let ctx: BancoDeTeste;
let token: string;
const enviados: string[] = [];
let responder: (enviado: string) => unknown = () => ({});

beforeAll(async () => {
	process.env.DATABASE_URL = 'postgres://teste:teste@localhost:5432/teste';
	process.env.SESSION_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
	process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
	process.env.NODE_ENV = 'test';
	resetEnvCache();
	ctx = await criarBancoDeTeste();
	setTestDatabase(ctx.db);
	const { db, teamId } = ctx;
	const lider = await criarPessoaComPapel(ctx, 'Beltrana Rocha', 'lider@eagles.test', 'lider');
	token = lider.token;
	await db.insert(featureFlag).values({ teamId, key: 'ia_assistente', enabled: true });
	await db.insert(person).values([
		{ teamId, fullName: 'Tomé Prado', birthDate: `${new Date().getFullYear() - 16}-01-01` },
		{ teamId, fullName: 'Fulano de Tal', deletedAt: new Date() }
	]);
	const [tipo] = await db
		.insert(eventType)
		.values({ teamId, name: 'PG', slug: 'pg' })
		.returning({ id: eventType.id });
	const [encontro] = await db
		.insert(event)
		.values({ teamId, title: 'PG', eventTypeId: tipo!.id, startsAt: new Date() })
		.returning({ id: event.id });
	const [funcao] = await db
		.insert(responsabilidade)
		.values({ teamId, nome: 'Louvor' })
		.returning({ id: responsabilidade.id });
	await db.insert(escala).values({
		eventId: encontro!.id,
		responsabilidadeId: funcao!.id,
		nomeLivre: 'Ciclano Dutra'
	});
	const salvo = await salvarConfigIa(db, {
		teamId,
		actorPersonId: lider.id,
		entrada: {
			provedor: 'openai_compat',
			modelo: 'modelo',
			baseUrl: 'https://ia.exemplo.org/v1',
			esforco: 'medium',
			timeoutMs: 30_000
		}
	});
	expect(salvo.ok).toBe(true);
	vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
		const corpo = String(init.body);
		enviados.push(corpo);
		const content = JSON.stringify(responder(corpo));
		return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
	});
}, 60_000);

beforeEach(() => {
	enviados.length = 0;
});

afterAll(async () => {
	vi.unstubAllGlobals();
	setTestDatabase(null);
	await ctx?.fechar();
});

const chamar = async (
	rota: { POST: (evento: never) => Promise<Response> },
	caminho: string,
	corpo: unknown
) => {
	const res = await rota.POST({ request: req('POST', caminho, token, corpo), locals: {} } as never);
	return { status: res.status, dados: await res.json() };
};
/** Os códigos da mensagem, na ordem do texto: o provedor falso responde com eles. */
const codigos = (enviado: string): string[] =>
	JSON.parse(enviado)
		.messages.at(-1)
		.content.match(/\[[PC]\d+\]/g) ?? [];
const NOMES = /beltrana|rocha|tom[ée]|prado|fulano|ciclano|dutra/i;

describe('o que vai ao provedor', () => {
	it('ata: quem está, quem saiu, quem é menor e quem só foi escrito na escala', async () => {
		responder = (enviado) => {
			const [a, b, c, d] = codigos(enviado);
			return {
				resumo: `${a} cuida do ônibus e ${b} do lanche.`,
				decisoes: [`${c} volta em janeiro.`],
				tarefas: [{ descricao: 'Falar do louvor', responsavelSugerido: d }]
			};
		};
		const { status, dados } = await chamar(redigirRoute, '/api/ia/redigir', {
			modo: 'ata',
			textoAta:
				'Beltrana cuida do ônibus, Tomé do lanche. O Fulano de Tal volta em janeiro. Ciclano Dutra no louvor.'
		});
		expect(status).toBe(201);
		expect(enviados).toHaveLength(1);
		expect(enviados[0]).not.toMatch(NOMES);
		expect(dados.provedor).toBe('openai_compat');
		expect(dados.resultado).toEqual({
			resumo: 'Beltrana cuida do ônibus e Tomé do lanche.',
			decisoes: ['Fulano de Tal volta em janeiro.'],
			tarefas: [{ descricao: 'Falar do louvor', responsavelSugerido: 'Ciclano Dutra' }]
		});
	});

	it('aviso: o telefone e o link voltam iguais', async () => {
		responder = (enviado) => {
			const [quem, fone, link] = codigos(enviado);
			return {
				tituloSugerido: 'Retiro',
				textoApp: `Confirme com ${quem}: ${fone}. Ficha: ${link}`,
				textoWhatsapp: `*Retiro*\n${link}`
			};
		};
		const { dados } = await chamar(redigirRoute, '/api/ia/redigir', {
			modo: 'aviso',
			tema: 'Retiro',
			detalhes:
				'Confirmar com a Beltrana no (91) 98888-1234. Ficha em https://exemplo.org/ficha?id=9',
			tom: 'acolhedor'
		});
		expect(enviados[0]).not.toMatch(NOMES);
		expect(enviados[0]).not.toMatch(/98888|exemplo\.org\/ficha/);
		expect(dados.resultado.textoApp).toBe(
			'Confirme com Beltrana: (91) 98888-1234. Ficha: https://exemplo.org/ficha?id=9'
		);
		expect(dados.resultado.textoWhatsapp).toBe('*Retiro*\nhttps://exemplo.org/ficha?id=9');
	});

	it('convite: nem nome, nem endereço; o app escreve a data e o lugar', async () => {
		responder = (enviado) => ({ texto: `Bora para a casa do ${codigos(enviado)[0]}! 🦅` });
		const { dados } = await chamar(iaTextoRoute, '/api/eventos/ia-texto', {
			tipo: 'convite',
			titulo: 'PG na casa do Tomé',
			inicio: '2026-12-18T22:00:00.000Z',
			local: 'Rua das Acácias, 100 (casa do Tomé)',
			localUrl: 'https://maps.app.goo.gl/exemplo123',
			tom: 'animado'
		});
		expect(enviados[0]).not.toMatch(NOMES);
		expect(enviados[0]).not.toMatch(/Acácias|goo\.gl/);
		expect(dados.texto).toBe(
			[
				'Bora para a casa do Tomé! 🦅',
				'📅 Data: Sexta-feira, 18/12',
				'⏰ Horário: 19h',
				'📍 Local: Rua das Acácias, 100 (casa do Tomé)',
				'🗺️ Mapa: https://maps.app.goo.gl/exemplo123'
			].join('\n')
		);
	});

	it('resposta com código inventado: vale o texto do próprio app, com aviso', async () => {
		responder = () => ({ resumo: '[P77] cuida de tudo.', decisoes: [], tarefas: [] });
		const { dados } = await chamar(redigirRoute, '/api/ia/redigir', {
			modo: 'ata',
			textoAta: 'Decidimos: retiro em março. Beltrana vai reservar o sítio.'
		});
		expect(dados.provedor).toBe('deterministico');
		expect(dados.aviso).toMatch(/^A IA não respondeu agora\. O próprio app /);
		expect(JSON.stringify(dados.resultado)).not.toContain('P77');
	});
});

describe('o que fica no registro de uso', () => {
	const resumos = async () =>
		(await ctx.db.select({ r: aiInteractionLog.promptSummary }).from(aiInteractionLog)).map(
			({ r }) => r
		);

	it('só o tipo do pedido, nunca o que a pessoa escreveu', async () => {
		await ctx.db.delete(aiInteractionLog);
		responder = () => ({});
		const tema = 'Conversa com Beltrana';
		await chamar(redigirRoute, '/api/ia/redigir', { modo: 'aviso', tema, detalhes: tema });
		await chamar(redigirRoute, '/api/ia/redigir', { modo: 'ata', textoAta: tema });
		for (const tipo of ['convite', 'descricao']) {
			await chamar(iaTextoRoute, '/api/eventos/ia-texto', { tipo, titulo: tema });
		}
		expect((await resumos()).sort()).toEqual([
			'Convite de evento',
			'Descrição de evento',
			'Redação de aviso',
			`Resumo de ata (${tema.length} chars)`
		]);
	});

	it('a migração 0053 tira o texto das linhas antigas e não mexe nas outras', async () => {
		await ctx.db.delete(aiInteractionLog);
		const [quem] = await ctx.db.select({ id: person.id }).from(person).limit(1);
		const linha = (kind: string, promptSummary: string) => ({
			teamId: ctx.teamId,
			actorPersonId: quem!.id,
			kind,
			permissionUsed: 'ai.use_basic',
			promptSummary
		});
		await ctx.db
			.insert(aiInteractionLog)
			.values([
				linha('redacao_aviso', 'Redação de aviso: conversa com Beltrana'),
				linha('convite_evento', 'Convite de evento (acolhedor): casa do Tomé'),
				linha('descricao_evento', 'Descrição de evento (direto): casa do Tomé'),
				linha('pergunta', 'Pergunta sobre: agenda')
			]);
		const sql = readFileSync(
			join(process.cwd(), 'src/lib/server/db/migrations/0053_registro_da_ia_sem_texto.sql'),
			'utf8'
		);
		await ctx.cliente.exec(sql);
		expect((await resumos()).sort()).toEqual([
			'Convite de evento',
			'Descrição de evento',
			'Pergunta sobre: agenda',
			'Redação de aviso'
		]);
	});
});
