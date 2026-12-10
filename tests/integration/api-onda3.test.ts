/**
 * Onda 3 — cadastro configurável, consentimento LGPD e fluxos de comunidade.
 *
 *   - Estágios da jornada configuráveis (§10), sem quebrar visitante/recorrente/membro.
 *   - Campos personalizados e obrigatoriedade (§11/§21), atrás da flag
 *     `campos_personalizados` e auditados.
 *   - Consentimento parental (ADR 0003, RN-30 a RN-35): append-only, revogação
 *     remove os dados na hora sem violar integridade.
 *   - Anúncios por papel RBAC (§18) sem vazar para quem não tem o papel.
 *   - "Minha frequência": a API de frequência atende o próprio membro (RBAC self).
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq, sql } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { setTestDatabase } from '../../src/lib/server/db';
import {
	announcement,
	auditLog,
	consent,
	customFieldValue,
	featureFlag,
	fileAsset,
	group as groupTable,
	groupMember,
	invite,
	journeyStage,
	notification,
	person as personTable,
	personAttribute,
	personProfile,
	personRole as personRoleTable,
	role as roleTable,
	userAccount as userAccountTable
} from '../../src/lib/server/db/schema';
import { hashPassword } from '../../src/lib/server/auth/password';
import { tokenPara } from './helpers/token';
import { resetEnvCache } from '../../src/lib/server/env';

import * as estagiosRoute from '../../src/routes/api/jornada/estagios/+server';
import * as estagioIdRoute from '../../src/routes/api/jornada/estagios/[id]/+server';
import * as moverRoute from '../../src/routes/api/pessoas/[id]/estagio/+server';
import * as pessoaRoute from '../../src/routes/api/pessoas/[id]/+server';
import * as pessoasRoute from '../../src/routes/api/pessoas/+server';
import * as meRoute from '../../src/routes/api/pessoas/me/+server';
import * as configRoute from '../../src/routes/api/cadastro/configuracao/+server';
import * as camposRoute from '../../src/routes/api/cadastro/campos/+server';
import * as campoIdRoute from '../../src/routes/api/cadastro/campos/[id]/+server';
import * as valoresRoute from '../../src/routes/api/pessoas/[id]/campos/+server';
import * as consentRoute from '../../src/routes/api/pessoas/[id]/consentimentos/+server';
import * as arquivosRoute from '../../src/routes/api/arquivos/+server';
import * as arquivoIdRoute from '../../src/routes/api/arquivos/[id]/+server';
import * as anunciosRoute from '../../src/routes/api/comunicacao/anuncios/+server';
import * as inicioRoute from '../../src/routes/api/inicio/+server';
import * as frequenciaPessoaRoute from '../../src/routes/api/frequencia/pessoa/[id]/+server';
import * as draftPerfisRoute from '../../src/routes/api/draft/perfis/+server';

const hashDeTeste = hashPassword('senha12345');

const PNG = new Uint8Array([
	0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
	0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
	0x89
]);

let ctx: BancoDeTeste;
let pgA: string;
const id: Record<string, string> = {};
const tk: Record<string, string> = {};

function chamar(
	token: string | null,
	body?: unknown,
	params: Record<string, string> = {},
	method = body === undefined ? 'GET' : 'POST'
) {
	return {
		request: new Request('https://app.eagles.test/api/x', {
			method,
			headers: {
				'Content-Type': 'application/json',
				...(token ? { Authorization: `Bearer ${token}` } : {})
			},
			body: body === undefined ? undefined : JSON.stringify(body)
		}),
		params,
		url: new URL('https://app.eagles.test/api/x'),
		locals: {},
		getClientAddress: () => '127.0.0.1'
	} as any;
}

/** Data de nascimento de alguém com `anos` completos hoje. */
function nascidoHa(anos: number, diasAMais = 0) {
	const d = new Date();
	d.setFullYear(d.getFullYear() - anos);
	d.setDate(d.getDate() - diasAMais);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function criar(
	nome: string,
	papel: string,
	opts: {
		escopo?: 'global' | 'group' | 'self';
		grupo?: string;
		estagio?: string;
		conta?: boolean;
		nascimento?: string;
	} = {}
) {
	const escopo = opts.escopo ?? 'self';
	const [p] = await ctx.db
		.insert(personTable)
		.values({ teamId: ctx.teamId, fullName: nome, birthDate: opts.nascimento ?? null })
		.returning({ id: personTable.id });
	if (opts.conta !== false) {
		await ctx.db.insert(userAccountTable).values({
			personId: p!.id,
			email: `${nome.toLowerCase().replace(/\s+/g, '.')}@eagles.test`,
			passwordHash: await hashDeTeste
		});
	}
	await ctx.db.insert(personRoleTable).values({
		personId: p!.id,
		roleId: ctx.papeis[papel]!,
		scopeType: escopo,
		scopeId: escopo === 'group' ? opts.grupo! : null
	});
	if (opts.grupo) {
		await ctx.db.insert(groupMember).values({ groupId: opts.grupo, personId: p!.id });
	}
	await ctx.db
		.insert(personProfile)
		.values({ personId: p!.id, status: opts.estagio ?? 'visitante', groupId: opts.grupo ?? null });
	return p!.id;
}

async function ligarFlag(key: string, enabled = true) {
	await ctx.db
		.insert(featureFlag)
		.values({ teamId: ctx.teamId, key, enabled })
		.onConflictDoUpdate({
			target: [featureFlag.teamId, featureFlag.key],
			set: { enabled }
		});
}

describe('Onda 3 — cadastro configurável, consentimento LGPD e comunidade', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();

		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);

		const [g] = await ctx.db
			.insert(groupTable)
			.values({ teamId: ctx.teamId, name: 'PG A', slug: 'pg-a' })
			.returning({ id: groupTable.id });
		pgA = g!.id;

		id.lider = await criar('Lider Ana', 'lider', { escopo: 'global', estagio: 'membro' });
		id.conselheiro = await criar('Conselheiro Pedro', 'conselheiro', {
			escopo: 'group',
			grupo: pgA,
			estagio: 'membro'
		});
		id.conselheiroGlobal = await criar('Conselheira Rute', 'conselheiro', {
			escopo: 'global',
			estagio: 'membro'
		});
		id.membro = await criar('Membro Joao', 'membro', {
			grupo: pgA,
			estagio: 'membro',
			nascimento: nascidoHa(30)
		});
		id.visitante = await criar('Visitante Carla', 'visitante', { grupo: pgA, conta: false });
		id.menor = await criar('Menor Lucas da Silva', 'visitante', {
			grupo: pgA,
			conta: false,
			nascimento: nascidoHa(17)
		});

		for (const k of ['lider', 'conselheiro', 'conselheiroGlobal', 'membro']) {
			tk[k] = await tokenPara(ctx.db, id[k]!);
		}
	}, 60_000);

	afterAll(async () => {
		setTestDatabase(null);
		await ctx?.fechar();
	});

	// -------------------------------------------------------------------------
	describe('estágios da jornada configuráveis (§10)', () => {
		let outsideId: string;

		it('os três estágios de sistema existem, em ordem, para qualquer equipe', async () => {
			const res = await estagiosRoute.GET(chamar(tk.membro!));
			expect(res.status).toBe(200);
			const d = await res.json();
			expect(d.podeGerenciar).toBe(false);
			expect(d.estagios.map((e: any) => e.key)).toEqual(['visitante', 'recorrente', 'membro']);
			expect(d.estagios.every((e: any) => e.isSystem)).toBe(true);
			expect(d.estagios.find((e: any) => e.key === 'membro').baseRole).toBe('membro');
		});

		it('só quem tem settings.manage cria estágios', async () => {
			const negado = await estagiosRoute.POST(
				chamar(tk.conselheiroGlobal!, { label: 'Participou do Outside' })
			);
			expect(negado.status).toBe(403);

			const res = await estagiosRoute.POST(
				chamar(tk.lider!, { label: 'Participou do Outside', color: '#1D4ED8', position: 25 })
			);
			expect(res.status).toBe(201);
			const d = await res.json();
			expect(d.estagio.key).toBe('participou_do_outside');
			expect(d.estagio.baseRole).toBe('visitante');
			expect(d.estagio.leaderOnly).toBe(false);
			outsideId = d.estagio.id;

			const [log] = await ctx.db
				.select()
				.from(auditLog)
				.where(eq(auditLog.action, 'journey_stage.criado'));
			expect(log).toBeTruthy();
		});

		it('conselheiro move para o estágio novo (comum) e o histórico mostra o rótulo', async () => {
			const res = await moverRoute.POST(
				chamar(tk.conselheiro!, { estagio: 'participou_do_outside' }, { id: id.visitante! })
			);
			expect(res.status).toBe(200);
			expect((await res.json()).mensagem).toContain('Participou do Outside');

			const ficha = await (
				await pessoaRoute.GET(chamar(tk.conselheiro!, undefined, { id: id.visitante! }))
			).json();
			expect(ficha.pessoa.estagio).toBe('participou_do_outside');
			expect(ficha.pessoa.estagioRotulo).toBe('Participou do Outside');
			expect(ficha.pessoa.estagioCor).toBe('#1D4ED8');
			expect(ficha.historico[0].paraRotulo).toBe('Participou do Outside');
			// O papel base continua de visitante: o estágio novo não dá acesso de membro.
			const papeis = await ctx.db
				.select({ key: roleTable.key })
				.from(personRoleTable)
				.innerJoin(roleTable, eq(roleTable.id, personRoleTable.roleId))
				.where(eq(personRoleTable.personId, id.visitante!));
			expect(papeis.map((p) => p.key)).toEqual(['visitante']);
			// A entrada em membro continua só dos líderes, vindo do estágio novo.
			expect(ficha.permissoes.estagiosPermitidos).toContain('recorrente');
			expect(ficha.permissoes.estagiosPermitidos).not.toContain('membro');
		});

		it('estágio que dá acesso de membro é sempre "só líderes"', async () => {
			const res = await estagiosRoute.POST(
				chamar(tk.lider!, { label: 'Membro em formação', baseRole: 'membro' })
			);
			expect(res.status).toBe(201);
			const d = await res.json();
			expect(d.estagio.leaderOnly).toBe(true);

			const negado = await moverRoute.POST(
				chamar(tk.conselheiro!, { estagio: d.estagio.key }, { id: id.visitante! })
			);
			expect(negado.status).toBe(403);
		});

		it('quem está num estágio novo de membro conta como membro no Draft, com o rótulo certo', async () => {
			const pessoa = await criar('Formando Rui', 'visitante', { grupo: pgA, conta: false });
			const mover = await moverRoute.POST(
				chamar(tk.lider!, { estagio: 'membro_em_formacao' }, { id: pessoa })
			);
			expect(mover.status).toBe(200);

			const d = await (await draftPerfisRoute.GET(chamar(tk.lider!))).json();
			const perfil = d.perfis.find((p: any) => p.id === pessoa);
			expect(perfil).toMatchObject({
				estagio: 'membro_em_formacao',
				estagioRotulo: 'Membro em formação',
				ehMembro: true
			});
			const visitante = d.perfis.find((p: any) => p.id === id.visitante);
			expect(visitante.ehMembro).toBe(false);
		});

		it('estágio de sistema não muda papel base nem é arquivado; só rótulo, cor e ordem', async () => {
			const lista = await (await estagiosRoute.GET(chamar(tk.lider!))).json();
			const membro = lista.estagios.find((e: any) => e.key === 'membro');

			const arquivar = await estagioIdRoute.PATCH(
				chamar(tk.lider!, { arquivado: true }, { id: membro.id }, 'PATCH')
			);
			expect(arquivar.status).toBe(400);

			const renomear = await estagioIdRoute.PATCH(
				chamar(
					tk.lider!,
					{ label: 'Membro Eagles ✦', color: '#991B1B' },
					{ id: membro.id },
					'PATCH'
				)
			);
			expect(renomear.status).toBe(200);
			expect((await renomear.json()).estagio.label).toBe('Membro Eagles ✦');
		});

		it('não arquiva estágio com gente dentro; vazio arquiva e deixa de receber pessoas', async () => {
			const cheio = await estagioIdRoute.PATCH(
				chamar(tk.lider!, { arquivado: true }, { id: outsideId }, 'PATCH')
			);
			expect(cheio.status).toBe(409);

			await moverRoute.POST(
				chamar(tk.conselheiro!, { estagio: 'recorrente' }, { id: id.visitante! })
			);
			const vazio = await estagioIdRoute.PATCH(
				chamar(tk.lider!, { arquivado: true }, { id: outsideId }, 'PATCH')
			);
			expect(vazio.status).toBe(200);

			const destinoArquivado = await moverRoute.POST(
				chamar(tk.conselheiro!, { estagio: 'participou_do_outside' }, { id: id.visitante! })
			);
			expect(destinoArquivado.status).toBe(400);

			const lista = await (await pessoasRoute.GET(chamar(tk.lider!))).json();
			expect(lista.estagiosParaCadastro).not.toContain('participou_do_outside');
			expect(lista.estagios.some((e: any) => e.key === 'participou_do_outside')).toBe(true);
		});

		it('o banco recusa estágio inexistente (gatilho no lugar da CHECK antiga)', async () => {
			await expect(
				ctx.db
					.update(personProfile)
					.set({ status: 'estagio_que_nao_existe' })
					.where(eq(personProfile.personId, id.visitante!))
			).rejects.toThrow();
			// Os valores legados continuam aceitos.
			await ctx.db
				.update(personProfile)
				.set({ status: 'conselheiro' })
				.where(eq(personProfile.personId, id.conselheiro!));
			await ctx.db
				.update(personProfile)
				.set({ status: 'membro' })
				.where(eq(personProfile.personId, id.conselheiro!));
		});
	});

	// -------------------------------------------------------------------------
	describe('campos personalizados e obrigatoriedade (§11/§21)', () => {
		let campoIgreja: string;
		let campoCamisa: string;

		it('com a flag desligada (padrão), tudo fica bloqueado', async () => {
			const conf = await (await configRoute.GET(chamar(tk.membro!))).json();
			expect(conf.ativo).toBe(false);
			expect(conf.campos).toEqual([]);

			const criar = await camposRoute.POST(
				chamar(tk.lider!, { rotulo: 'Igreja de origem', tipo: 'texto' })
			);
			expect(criar.status).toBe(409);

			const valores = await (
				await valoresRoute.GET(chamar(tk.membro!, undefined, { id: id.membro! }))
			).json();
			expect(valores.ativo).toBe(false);

			const gravar = await valoresRoute.PUT(
				chamar(tk.membro!, { valores: {} }, { id: id.membro! }, 'PUT')
			);
			expect(gravar.status).toBe(409);
		});

		it('flag ligada: líder cria campos; conselheiro não', async () => {
			await ligarFlag('campos_personalizados');

			expect(
				(
					await camposRoute.POST(
						chamar(tk.conselheiroGlobal!, { rotulo: 'Igreja de origem', tipo: 'texto' })
					)
				).status
			).toBe(403);

			const r1 = await camposRoute.POST(
				chamar(tk.lider!, { rotulo: 'Igreja de origem', tipo: 'texto', obrigatorio: true })
			);
			expect(r1.status).toBe(201);
			campoIgreja = (await r1.json()).campo.id;

			const semOpcoes = await camposRoute.POST(
				chamar(tk.lider!, { rotulo: 'Camisa do retiro', tipo: 'selecao' })
			);
			expect(semOpcoes.status).toBe(400);

			const r2 = await camposRoute.POST(
				chamar(tk.lider!, {
					rotulo: 'Camisa do retiro',
					tipo: 'selecao',
					opcoes: ['P', 'M', 'G', 'G']
				})
			);
			expect(r2.status).toBe(201);
			const c2 = (await r2.json()).campo;
			expect(c2.opcoes).toEqual(['P', 'M', 'G']);
			campoCamisa = c2.id;

			const logs = await ctx.db
				.select()
				.from(auditLog)
				.where(eq(auditLog.action, 'custom_field.criado'));
			expect(logs).toHaveLength(2);
		});

		it('autoatendimento: obrigatório vazio barra; valor fora das opções é recusado', async () => {
			const faltando = await valoresRoute.PUT(
				chamar(tk.membro!, { valores: { [campoCamisa]: 'M' } }, { id: id.membro! }, 'PUT')
			);
			expect(faltando.status).toBe(400);
			expect((await faltando.json()).erro).toContain('Igreja de origem');

			const opcaoInvalida = await valoresRoute.PUT(
				chamar(
					tk.membro!,
					{ valores: { [campoIgreja]: 'Batista Central', [campoCamisa]: 'XGG' } },
					{ id: id.membro! },
					'PUT'
				)
			);
			expect(opcaoInvalida.status).toBe(400);

			const ok = await valoresRoute.PUT(
				chamar(
					tk.membro!,
					{ valores: { [campoIgreja]: '  Batista Central ', [campoCamisa]: 'M' } },
					{ id: id.membro! },
					'PUT'
				)
			);
			expect(ok.status).toBe(200);

			const d = await (
				await valoresRoute.GET(chamar(tk.membro!, undefined, { id: id.membro! }))
			).json();
			expect(d.campos.find((c: any) => c.id === campoIgreja).valor).toBe('Batista Central');
			expect(d.pendencias).toEqual([]);

			// Auditoria registra QUAIS campos, nunca o conteúdo.
			const [log] = await ctx.db
				.select()
				.from(auditLog)
				.where(eq(auditLog.action, 'person.campos_atualizados'));
			expect(JSON.stringify(log!.after)).not.toContain('Batista');
			expect((log!.after as any).campos.sort()).toEqual(['camisa_do_retiro', 'igreja_de_origem']);
		});

		it('quem não vê dados sensíveis não lê os campos de outra pessoa', async () => {
			const res = await valoresRoute.GET(chamar(tk.membro!, undefined, { id: id.visitante! }));
			expect(res.status).toBe(403);
		});

		it('conselheiro vê pendências de quem cuida sem ser barrado (cadastro progressivo)', async () => {
			const pend = await (
				await valoresRoute.GET(chamar(tk.conselheiro!, undefined, { id: id.visitante! }))
			).json();
			expect(pend.pendencias.map((p: any) => p.rotulo)).toContain('Igreja de origem');

			const gravar = await valoresRoute.PUT(
				chamar(tk.conselheiro!, { valores: { [campoCamisa]: 'G' } }, { id: id.visitante! }, 'PUT')
			);
			expect(gravar.status).toBe(200);
		});

		it('campos padrão obrigatórios valem no /perfil', async () => {
			expect(
				(
					await configRoute.PUT(
						chamar(tk.conselheiroGlobal!, { obrigatoriosPadrao: ['telefone'] }, {}, 'PUT')
					)
				).status
			).toBe(403);

			const salvar = await configRoute.PUT(
				chamar(tk.lider!, { obrigatoriosPadrao: ['telefone', 'nao_existe'] }, {}, 'PUT')
			);
			expect(salvar.status).toBe(400);

			expect(
				(await configRoute.PUT(chamar(tk.lider!, { obrigatoriosPadrao: ['telefone'] }, {}, 'PUT')))
					.status
			).toBe(200);

			const semTelefone = await meRoute.PUT(
				chamar(tk.membro!, { nome: 'Membro Joao', telefone: '' }, {}, 'PUT')
			);
			expect(semTelefone.status).toBe(400);
			expect((await semTelefone.json()).detalhes.telefone).toBeTruthy();

			const comTelefone = await meRoute.PUT(
				chamar(tk.membro!, { nome: 'Membro Joao', telefone: '(91) 99999-0001' }, {}, 'PUT')
			);
			expect(comTelefone.status).toBe(200);

			const conf = await (await configRoute.GET(chamar(tk.membro!))).json();
			expect(conf.obrigatoriosPadrao).toEqual(['telefone']);
			// Desfaz para não interferir nos demais cenários.
			await configRoute.PUT(chamar(tk.lider!, { obrigatoriosPadrao: [] }, {}, 'PUT'));
		});

		it('arquivar esconde o campo sem apagar valores', async () => {
			const res = await campoIdRoute.PATCH(
				chamar(tk.lider!, { arquivado: true }, { id: campoCamisa }, 'PATCH')
			);
			expect(res.status).toBe(200);
			const conf = await (await configRoute.GET(chamar(tk.membro!))).json();
			expect(conf.campos.map((c: any) => c.id)).not.toContain(campoCamisa);
			const valores = await ctx.db
				.select()
				.from(customFieldValue)
				.where(eq(customFieldValue.fieldId, campoCamisa));
			expect(valores.length).toBeGreaterThan(0);
		});
	});

	// -------------------------------------------------------------------------
	describe('consentimento parental LGPD (ADR 0003)', () => {
		it('menor sem consentimento fica no cadastro mínimo', async () => {
			const res = await pessoaRoute.PATCH(
				chamar(tk.conselheiro!, { telefone: '(91) 98888-0002' }, { id: id.menor! }, 'PATCH')
			);
			expect(res.status).toBe(400);
			expect((await res.json()).erro).toContain('consentimento');
		});

		it('membro comum não vê nem registra consentimento de outra pessoa', async () => {
			expect(
				(await consentRoute.GET(chamar(tk.membro!, undefined, { id: id.menor! }))).status
			).toBe(403);
			expect(
				(
					await consentRoute.POST(
						chamar(tk.membro!, { tipo: 'dados_cadastrais', acao: 'conceder' }, { id: id.menor! })
					)
				).status
			).toBe(404);
		});

		it('de menor, o consentimento exige o responsável identificado', async () => {
			const semResponsavel = await consentRoute.POST(
				chamar(tk.conselheiro!, { tipo: 'dados_cadastrais', acao: 'conceder' }, { id: id.menor! })
			);
			expect(semResponsavel.status).toBe(400);
		});

		it('com evidência anexada e responsável, libera o cadastro completo', async () => {
			const up = await arquivosRoute.POST(
				chamar(tk.conselheiro!, {
					scope: 'consentimento',
					filename: 'termo.png',
					dataBase64: Buffer.from(PNG).toString('base64')
				})
			);
			expect(up.status).toBe(201);
			const termoId = (await up.json()).arquivo.id;

			const res = await consentRoute.POST(
				chamar(
					tk.conselheiro!,
					{
						tipo: 'dados_cadastrais',
						acao: 'conceder',
						responsavelNome: 'Maria da Silva',
						responsavelParentesco: 'Mãe',
						evidenciaArquivoId: termoId
					},
					{ id: id.menor! }
				)
			);
			expect(res.status).toBe(201);

			const editar = await pessoaRoute.PATCH(
				chamar(
					tk.conselheiro!,
					{ telefone: '(91) 98888-0002', observacoes: 'Gosta de música' },
					{ id: id.menor! },
					'PATCH'
				)
			);
			expect(editar.status).toBe(200);

			// Atributos e campos personalizados também liberam.
			await ctx.db.insert(personAttribute).values({ personId: id.menor!, heightCm: 170 });
			const [campo] = await (
				await configRoute.GET(chamar(tk.lider!))
			)
				.json()
				.then((c) => c.campos.filter((x: any) => !x.arquivado));
			const valores = await valoresRoute.PUT(
				chamar(tk.conselheiro!, { valores: { [campo.id]: 'Assembleia' } }, { id: id.menor! }, 'PUT')
			);
			expect(valores.status).toBe(200);

			// O termo é visível para quem vê dados sensíveis da pessoa; não para um membro.
			expect((await arquivoIdRoute.GET(chamar(tk.lider!, undefined, { id: termoId }))).status).toBe(
				200
			);
			expect(
				(await arquivoIdRoute.GET(chamar(tk.membro!, undefined, { id: termoId }))).status
			).toBe(403);
			// E não pode ser apagado: comprova o consentimento.
			expect(
				(await arquivoIdRoute.DELETE(chamar(tk.conselheiro!, undefined, { id: termoId }, 'DELETE')))
					.status
			).toBe(409);

			const estado = await (
				await consentRoute.GET(chamar(tk.conselheiro!, undefined, { id: id.menor! }))
			).json();
			const dc = estado.estados.find((e: any) => e.tipo === 'dados_cadastrais');
			expect(dc.vigente).toBe(true);
			expect(dc.ultimo.responsavelNome).toBe('Maria da Silva');
			expect(dc.ultimo.evidenciaUrl).toBe(`/api/arquivos/${termoId}`);
		});

		it('foto de menor exige também o consentimento de foto (RN-31)', async () => {
			const semFoto = await pessoaRoute.GET(chamar(tk.conselheiro!, undefined, { id: id.menor! }));
			expect((await semFoto.json()).pessoa.consentimentos).toEqual(['dados_cadastrais']);
		});

		it('revogar REMOVE os dados cobertos na mesma transação (RN-34)', async () => {
			const [convite] = await ctx.db
				.insert(invite)
				.values({
					teamId: ctx.teamId,
					personId: id.menor!,
					tokenHash: 'hash-convite-menor',
					expiresAt: new Date(Date.now() + 86_400_000)
				})
				.returning({ id: invite.id });

			const res = await consentRoute.POST(
				chamar(tk.conselheiro!, { tipo: 'dados_cadastrais', acao: 'revogar' }, { id: id.menor! })
			);
			expect(res.status).toBe(200);
			const d = await res.json();
			expect(d.removidos.perfil.sort()).toEqual(['observacoes', 'telefone']);
			expect(d.removidos.atributos).toBe(true);
			expect(d.removidos.camposPersonalizados).toBe(1);
			expect(d.removidos.convitesRevogados).toBe(1);

			const [perfil] = await ctx.db
				.select()
				.from(personProfile)
				.where(eq(personProfile.personId, id.menor!));
			expect(perfil!.phone).toBeNull();
			expect(perfil!.notes).toBeNull();
			expect(
				await ctx.db.select().from(personAttribute).where(eq(personAttribute.personId, id.menor!))
			).toEqual([]);
			expect(
				await ctx.db.select().from(customFieldValue).where(eq(customFieldValue.personId, id.menor!))
			).toEqual([]);
			const [c] = await ctx.db.select().from(invite).where(eq(invite.id, convite!.id));
			expect(c!.revokedAt).not.toBeNull();

			// Nome e presença ficam: a pessoa continua existindo.
			const [p] = await ctx.db.select().from(personTable).where(eq(personTable.id, id.menor!));
			expect(p!.fullName).toBe('Menor Lucas da Silva');

			// O histórico guarda os dois atos; a auditoria não guarda conteúdo.
			const atos = await ctx.db.select().from(consent).where(eq(consent.personId, id.menor!));
			expect(atos.map((a) => a.action).sort()).toEqual(['concedido', 'revogado']);
			const [log] = await ctx.db
				.select()
				.from(auditLog)
				.where(eq(auditLog.action, 'consent.revogado'));
			expect(JSON.stringify(log!.after)).not.toContain('98888');
		});

		it('o histórico de consentimento é append-only no banco', async () => {
			const [linha] = await ctx.db.select().from(consent).limit(1);
			await expect(
				ctx.db.update(consent).set({ notes: 'adulterado' }).where(eq(consent.id, linha!.id))
			).rejects.toThrow();
			await expect(ctx.db.delete(consent).where(eq(consent.id, linha!.id))).rejects.toThrow();
		});

		it('RN-35: ao fazer 18 anos, o consentimento parental deixa de valer e pede recoleta', async () => {
			const adultoNovo = await criar('Recem Adulto', 'visitante', {
				grupo: pgA,
				conta: false,
				nascimento: nascidoHa(18, 2)
			});
			await ctx.db.insert(consent).values({
				teamId: ctx.teamId,
				personId: adultoNovo,
				kind: 'foto',
				action: 'concedido',
				grantedBy: 'responsavel',
				guardianName: 'Pai',
				collectedByPersonId: id.conselheiro!,
				occurredAt: new Date(Date.now() - 30 * 86_400_000)
			});
			const d = await (
				await consentRoute.GET(chamar(tk.conselheiro!, undefined, { id: adultoNovo }))
			).json();
			expect(d.recoletarComTitular).toBe(true);
			const foto = d.estados.find((e: any) => e.tipo === 'foto');
			expect(foto.vigente).toBe(false);
			expect(foto.recoletar).toBe(true);
			expect(d.permissoes.exigeResponsavel).toBe(false);
		});

		it('só dados cadastrais e foto: os tipos que saíram são recusados e o histórico antigo fica guardado', async () => {
			const menorNovo = await criar('Menor Antigo', 'visitante', {
				grupo: pgA,
				conta: false,
				nascimento: nascidoHa(16, 6)
			});
			for (const tipo of ['uso_ia', 'compartilhamento_externo']) {
				const r = await consentRoute.POST(
					chamar(
						tk.conselheiro!,
						{ tipo, acao: 'conceder', responsavelNome: 'Mãe' },
						{ id: menorNovo }
					)
				);
				expect(r.status).toBe(400);
				expect((await r.json()).campo).toBe('tipo');
			}

			const [antiga] = await ctx.db
				.insert(consent)
				.values({
					teamId: ctx.teamId,
					personId: menorNovo,
					kind: 'uso_ia',
					action: 'concedido',
					grantedBy: 'responsavel',
					guardianName: 'Mãe',
					collectedByPersonId: id.conselheiro!,
					occurredAt: new Date(Date.now() - 86_400_000)
				})
				.returning({ id: consent.id });

			const d = await (
				await consentRoute.GET(chamar(tk.conselheiro!, undefined, { id: menorNovo }))
			).json();
			expect(d.estados.map((e: any) => e.tipo)).toEqual(['dados_cadastrais', 'foto']);
			expect(d.historico.some((h: any) => h.tipo === 'uso_ia')).toBe(false);
			const guardada = await ctx.db
				.select({ id: consent.id })
				.from(consent)
				.where(eq(consent.id, antiga!.id));
			expect(guardada).toHaveLength(1);
		});

		it('adulto: enviar a própria foto registra o consentimento; revogar apaga a foto', async () => {
			const up = await arquivosRoute.POST(
				chamar(tk.membro!, {
					scope: 'perfil_foto',
					filename: 'eu.png',
					dataBase64: Buffer.from(PNG).toString('base64')
				})
			);
			expect(up.status).toBe(201);
			const arquivo = (await up.json()).arquivo;
			expect(
				(
					await meRoute.PUT(
						chamar(
							tk.membro!,
							{ nome: 'Membro Joao', telefone: '(91) 99999-0001', fotoUrl: arquivo.url },
							{},
							'PUT'
						)
					)
				).status
			).toBe(200);

			const estado = await (
				await consentRoute.GET(chamar(tk.membro!, undefined, { id: id.membro! }))
			).json();
			const foto = estado.estados.find((e: any) => e.tipo === 'foto');
			expect(foto.vigente).toBe(true);
			expect(foto.ultimo.concedidoPor).toBe('titular');

			const revogar = await consentRoute.POST(
				chamar(tk.membro!, { tipo: 'foto', acao: 'revogar' }, { id: id.membro! })
			);
			expect(revogar.status).toBe(200);
			expect((await revogar.json()).removidos.fotos).toBe(1);

			const [perfil] = await ctx.db
				.select({ photoUrl: personProfile.photoUrl, phone: personProfile.phone })
				.from(personProfile)
				.where(eq(personProfile.personId, id.membro!));
			expect(perfil!.photoUrl).toBeNull();
			// Revogar a foto não mexe no restante do cadastro, nem na conta do adulto.
			expect(perfil!.phone).not.toBeNull();
			expect(await ctx.db.select().from(fileAsset).where(eq(fileAsset.id, arquivo.id))).toEqual([]);
			const [conta] = await ctx.db
				.select()
				.from(userAccountTable)
				.where(eq(userAccountTable.personId, id.membro!));
			expect(conta).toBeTruthy();
		});

		it('revogar dados cadastrais de menor com conta derruba o acesso', async () => {
			const menorComConta = await criar('Menor Com Conta', 'visitante', {
				grupo: pgA,
				nascimento: nascidoHa(16)
			});
			await consentRoute.POST(
				chamar(
					tk.conselheiro!,
					{ tipo: 'dados_cadastrais', acao: 'conceder', responsavelNome: 'Tia Rosa' },
					{ id: menorComConta }
				)
			);
			const res = await consentRoute.POST(
				chamar(
					tk.conselheiro!,
					{ tipo: 'dados_cadastrais', acao: 'revogar' },
					{ id: menorComConta }
				)
			);
			expect((await res.json()).removidos.contaDeAcesso).toBe(true);
			expect(
				await ctx.db
					.select()
					.from(userAccountTable)
					.where(eq(userAccountTable.personId, menorComConta))
			).toEqual([]);
		});
	});

	// -------------------------------------------------------------------------
	describe('anúncios direcionados por papel (§18)', () => {
		it('valida o papel alvo e recusa o Master', async () => {
			const semPapel = await anunciosRoute.POST(
				chamar(tk.lider!, { title: 'X', body: 'Y', audienceScope: 'role' })
			);
			expect(semPapel.status).toBe(400);

			const master = await anunciosRoute.POST(
				chamar(tk.lider!, { title: 'X', body: 'Y', audienceScope: 'role', targetRoleKey: 'master' })
			);
			expect(master.status).toBe(404);

			const inexistente = await anunciosRoute.POST(
				chamar(tk.lider!, { title: 'X', body: 'Y', audienceScope: 'role', targetRoleKey: 'pastor' })
			);
			expect(inexistente.status).toBe(404);
		});

		it('aviso só para líderes não vaza para conselheiros (nem os que criam avisos globais)', async () => {
			await ligarFlag('notificacoes_ativas');
			const res = await anunciosRoute.POST(
				chamar(tk.lider!, {
					title: 'Reunião da liderança',
					body: 'Pauta reservada',
					audienceScope: 'role',
					targetRoleKey: 'lider',
					publicarAgora: true
				})
			);
			expect(res.status).toBe(201);
			const anuncioId = (await res.json()).anuncio.id;

			const feed = async (token: string) =>
				(await (await anunciosRoute.GET(chamar(token))).json()).anuncios.map((a: any) => a.id);

			expect(await feed(tk.lider!)).toContain(anuncioId);
			expect(await feed(tk.conselheiroGlobal!)).not.toContain(anuncioId);
			expect(await feed(tk.conselheiro!)).not.toContain(anuncioId);
			expect(await feed(tk.membro!)).not.toContain(anuncioId);

			// Nenhuma notificação para quem não tem o papel.
			const notificados = await ctx.db
				.select({ personId: notification.personId })
				.from(notification)
				.where(eq(notification.dedupeKey, `anuncio:${anuncioId}`));
			expect(notificados.map((n) => n.personId)).not.toContain(id.conselheiroGlobal);
			expect(notificados.map((n) => n.personId)).not.toContain(id.membro);
		});

		it('aviso para conselheiros chega a eles, e não aos membros', async () => {
			const res = await anunciosRoute.POST(
				chamar(tk.lider!, {
					title: 'Escala dos conselheiros',
					body: 'Confiram',
					audienceScope: 'role',
					targetRoleKey: 'conselheiro',
					publicarAgora: true
				})
			);
			const anuncioId = (await res.json()).anuncio.id;

			const feedCons = (await (await anunciosRoute.GET(chamar(tk.conselheiro!))).json()).anuncios;
			expect(feedCons.map((a: any) => a.id)).toContain(anuncioId);
			const feedMembro = (await (await anunciosRoute.GET(chamar(tk.membro!))).json()).anuncios;
			expect(feedMembro.map((a: any) => a.id)).not.toContain(anuncioId);

			// (o conselheiro de grupo do fixture não tem papel base `self`; a global sim)
			const inicioCons = await (await inicioRoute.GET(chamar(tk.conselheiroGlobal!))).json();
			expect(inicioCons.ultimoAviso?.id).toBe(anuncioId);
			const inicioMembro = await (await inicioRoute.GET(chamar(tk.membro!))).json();
			expect(inicioMembro.ultimoAviso?.id).not.toBe(anuncioId);

			const [linha] = await ctx.db
				.select({ alvo: announcement.targetRoleKey })
				.from(announcement)
				.where(eq(announcement.id, anuncioId));
			expect(linha!.alvo).toBe('conselheiro');
		});

		it('conselheiro com escopo de grupo não cria aviso por papel', async () => {
			const res = await anunciosRoute.POST(
				chamar(tk.conselheiro!, {
					title: 'X',
					body: 'Y',
					audienceScope: 'role',
					targetRoleKey: 'membro'
				})
			);
			expect(res.status).toBe(403);
		});

		it('o banco exige papel alvo coerente com o escopo', async () => {
			await expect(
				ctx.db.execute(
					sql`update announcement set target_role_key = null where audience_scope = 'role'`
				)
			).rejects.toThrow();
		});
	});

	// -------------------------------------------------------------------------
	describe('"Minha frequência" no /perfil', () => {
		it('o membro consulta a própria frequência (RBAC self), e não a de outra pessoa', async () => {
			const minha = await frequenciaPessoaRoute.GET(
				chamar(tk.membro!, undefined, { id: id.membro! })
			);
			expect(minha.status).toBe(200);
			const deOutro = await frequenciaPessoaRoute.GET(
				chamar(tk.membro!, undefined, { id: id.visitante! })
			);
			expect(deOutro.status).toBe(403);
		});
	});

	it('equipe sem estágios semeados recebe os de sistema na primeira leitura', async () => {
		await ctx.db
			.delete(journeyStage)
			.where(and(eq(journeyStage.teamId, ctx.teamId), eq(journeyStage.key, 'recorrente')));
		const d = await (await estagiosRoute.GET(chamar(tk.membro!))).json();
		expect(d.estagios.map((e: any) => e.key)).toContain('recorrente');
	});
});
