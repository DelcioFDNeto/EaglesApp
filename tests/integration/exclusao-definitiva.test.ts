/**
 * Exclusão definitiva (LGPD): o nome e o contato da pessoa não ficam em tabela nenhuma.
 *
 * A pessoa passa pelos lugares em que o app copia esses dados. Depois da exclusão, o banco
 * inteiro é vasculhado. Um lugar novo que guarde cópia entra em `pessoaComHistorico`.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { tokenPara } from './helpers/token';
import { setTestDatabase } from '../../src/lib/server/db';
import {
	cadastroRecebido,
	featureFlag,
	group,
	person,
	personRole,
	userAccount
} from '../../src/lib/server/db/schema';
import { resetEnvCache } from '../../src/lib/server/env';
import { resetRateLimits } from '../../src/lib/server/auth/ratelimit';
import { gerarLembretesAniversario } from '../../src/lib/server/notificacoes/motor';

import * as solicitarRoute from '../../src/routes/api/auth/solicitar-cadastro/+server';
import * as aprovarRoute from '../../src/routes/api/cadastro/recebidos/[id]/aprovar/+server';
import * as draftRoute from '../../src/routes/api/draft/sessoes/+server';
import * as lideresRoute from '../../src/routes/api/hall/lideres/+server';
import * as analisarRoute from '../../src/routes/api/ia/analisar/+server';
import * as pessoaRoute from '../../src/routes/api/pessoas/[id]/+server';
import * as anonimizarRoute from '../../src/routes/api/pessoas/[id]/anonimizar/+server';
import * as excluirRoute from '../../src/routes/api/pessoas/[id]/excluir-permanente/+server';
import * as removerRoute from '../../src/routes/api/pessoas/[id]/remover/+server';

let ctx: BancoDeTeste;
let colegaId: string;
let tokenMaster: string;

async function criarPessoa(nome: string, papel: 'master' | 'membro'): Promise<string> {
	const [p] = await ctx.db
		.insert(person)
		.values({ teamId: ctx.teamId, fullName: nome })
		.returning({ id: person.id });
	await ctx.db.insert(userAccount).values({ personId: p!.id, email: `${papel}@eagles.test` });
	await ctx.db.insert(personRole).values({
		personId: p!.id,
		roleId: ctx.papeis[papel]!,
		scopeType: papel === 'master' ? 'global' : 'self'
	});
	return p!.id;
}

/** Chama a rota como Master e confere que deu certo. */
async function chamar(rota: (evento: any) => Promise<Response>, corpo: unknown, id = '') {
	const res = await rota({
		request: new Request('https://app.eagles.test/api', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenMaster}` },
			body: JSON.stringify(corpo)
		}),
		params: { id },
		locals: {},
		getClientAddress: () => '203.0.113.9'
	});
	const dados = await res.json();
	expect(res.ok, dados.erro).toBe(true);
	return dados;
}

/** Cadastra a pessoa e a faz passar pelos lugares em que o app copia o nome dela. */
async function pessoaComHistorico(nome: string, telefone: string): Promise<string> {
	resetRateLimits();
	const email = `${nome.toLowerCase()}@eagles.test`;
	const emailNovo = `novo.${email}`;
	await chamar(solicitarRoute.POST, { nome, email, telefone, maior: true });
	await chamar(solicitarRoute.POST, { nome, email: emailNovo, telefone, maior: true });
	// Com um e-mail que o cadastro não conhece, o pedido só se liga à pessoa pelo telefone.
	await chamar(solicitarRoute.POST, { nome, email: `trabalho.${email}`, telefone, maior: true });

	const [ficha] = await ctx.db
		.insert(cadastroRecebido)
		.values({
			teamId: ctx.teamId,
			nome: `${nome} Souza`,
			nascimento: '1990-05-15',
			email,
			telefone,
			respostas: { dias: [], turnos: [], talentos: [] }
		})
		.returning({ id: cadastroRecebido.id });
	const { personId } = await chamar(aprovarRoute.POST, { estagio: 'membro' }, ficha!.id);

	// Muda o e-mail do perfil; o da conta continua o primeiro.
	await chamar(pessoaRoute.PATCH, { nome: `${nome} Souza Lima`, email: emailNovo }, personId);
	await chamar(draftRoute.POST, {
		titulo: 'Gincana',
		times: [
			{ nome: 'Azul', membros: [{ personId, nome }] },
			{ nome: 'Verde', membros: [{ personId: colegaId, nome: 'Colega' }] }
		]
	});
	await chamar(lideresRoute.POST, {
		pessoaId: personId,
		legado: `${nome} começou os acampamentos da equipe.`,
		periodos: [{ inicio: { ano: 2015 }, fim: { ano: 2017 } }]
	});
	await chamar(analisarRoute.POST, { tipo: 'sinais_atencao' });
	await chamar(analisarRoute.POST, { tipo: 'divisao_grupos' });
	await gerarLembretesAniversario(ctx.db, new Date('2026-05-15T11:30:00Z'));
	await chamar(removerRoute.POST, {}, personId);
	return personId;
}

/** Tabelas em que o texto aparece, em qualquer coluna. */
async function tabelasCom(texto: string): Promise<string[]> {
	const { rows } = await ctx.cliente.query<{ nome: string }>(
		`select table_name as nome from information_schema.tables
		 where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`
	);
	const achadas: string[] = [];
	for (const { nome } of rows) {
		const linhas = await ctx.cliente.query(
			`select 1 from "${nome}" t where t::text ilike $1 limit 1`,
			[`%${texto}%`]
		);
		if (linhas.rows.length > 0) achadas.push(nome);
	}
	return achadas;
}

describe('exclusão definitiva', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();

		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);
		await ctx.db.insert(group).values({ teamId: ctx.teamId, name: 'PG Águia', slug: 'pg-aguia' });
		await ctx.db.insert(featureFlag).values(
			['notificacoes_ativas', 'ia_assistente'].map((key) => ({
				teamId: ctx.teamId,
				key,
				enabled: true
			}))
		);
		colegaId = await criarPessoa('Colega Silva', 'membro');
		tokenMaster = await tokenPara(ctx.db, await criarPessoa('Dev Master', 'master'));
	}, 60_000);

	afterAll(async () => {
		setTestDatabase(null);
		await ctx?.fechar();
	});

	it.each([
		['excluir permanentemente', 'Zulmira', '91981110001', excluirRoute.POST],
		['anonimizar', 'Gertrudes', '91981110002', anonimizarRoute.POST]
	])('%s: nome e contato não ficam em tabela nenhuma', async (_, nome, telefone, excluir) => {
		const id = await pessoaComHistorico(nome, telefone);
		expect(await tabelasCom(nome)).toEqual(
			expect.arrayContaining([
				'ai_suggestion',
				'audit_log',
				'cadastro_pendente',
				'cadastro_recebido',
				'draft_session',
				'fila_envio',
				'lider_hall',
				'notification'
			])
		);

		const doColega = await tabelasCom('Colega');

		await chamar(excluir, { motivo: 'Pedido da pessoa' }, id);
		expect(await tabelasCom(nome)).toEqual([]);
		expect(await tabelasCom(telefone)).toEqual([]);
		expect(await tabelasCom('Colega')).toEqual(doColega);
	});
});
