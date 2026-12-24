/**
 * Cadastro pelo link (30/11/2026): link da equipe → ficha → fila de revisão →
 * aprovação (pessoa nova ou juntar com quem já existe) ou descarte.
 * Contra PostgreSQL real (PGlite), com o ViaCEP simulado.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import sharp from 'sharp';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { fotoDoCelular, lerFoto } from './helpers/foto-do-celular';
import { setTestDatabase } from '../../src/lib/server/db';
import {
	cadastroPendente,
	cadastroRecebido,
	consent,
	featureFlag,
	fileAsset,
	notification,
	person as personTable,
	personAttribute,
	personProfile,
	personRole as personRoleTable,
	role as roleTable,
	userAccount as userAccountTable
} from '../../src/lib/server/db/schema';
import { hashPassword } from '../../src/lib/server/auth/password';
import { resetRateLimits } from '../../src/lib/server/auth/ratelimit';
import { limparCacheCep } from '../../src/lib/server/cadastro/cep';
import { tokenPara } from './helpers/token';
import { resetEnvCache } from '../../src/lib/server/env';

import * as linkRoute from '../../src/routes/api/cadastro/link/+server';
import * as publicoRoute from '../../src/routes/api/cadastro/publico/[token]/+server';
import * as cepRoute from '../../src/routes/api/cadastro/publico/[token]/cep/[cep]/+server';
import * as recebidosRoute from '../../src/routes/api/cadastro/recebidos/+server';
import * as recebidoRoute from '../../src/routes/api/cadastro/recebidos/[id]/+server';
import * as aprovarRoute from '../../src/routes/api/cadastro/recebidos/[id]/aprovar/+server';
import * as descartarRoute from '../../src/routes/api/cadastro/recebidos/[id]/descartar/+server';
import * as regioesRoute from '../../src/routes/api/cadastro/regioes/+server';
import * as outsideRoute from '../../src/routes/api/cadastro/outside/+server';
import * as outsideItemRoute from '../../src/routes/api/cadastro/outside/[id]/+server';
import * as pessoasRoute from '../../src/routes/api/pessoas/+server';
import * as pessoaRoute from '../../src/routes/api/pessoas/[id]/+server';
import * as perfilRoute from '../../src/routes/api/pessoas/me/+server';
import { removerDadosCobertos } from '../../src/lib/server/pessoas/consentimento';

// Um hash por arquivo (Argon2id é caro), reaproveitado por todas as pessoas.
const hashDeTeste = hashPassword('senha12345');

let ctx: BancoDeTeste;
const id: Record<string, string> = {};
const tk: Record<string, string> = {};
let token: string;
/** Foto de verdade (JPEG 40×40), como a tela manda: data URL. */
let FOTO = '';
const FOTO_ANTIGA = '/api/arquivos/00000000-0000-4000-8000-000000000001';

function chamar(
	opts: { token?: string; body?: unknown; params?: Record<string, string>; method?: string } = {}
) {
	return {
		request: new Request('https://app.eagles.test/api', {
			method: opts.method ?? (opts.body === undefined ? 'GET' : 'POST'),
			headers: {
				'Content-Type': 'application/json',
				...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {})
			},
			body: opts.body === undefined ? undefined : JSON.stringify(opts.body)
		}),
		params: opts.params ?? {},
		url: new URL('https://app.eagles.test/api'),
		locals: {},
		getClientAddress: () => '10.0.0.1'
	} as any;
}

async function criar(nome: string, papel: string, escopo: 'global' | 'self' = 'self') {
	const [p] = await ctx.db
		.insert(personTable)
		.values({ teamId: ctx.teamId, fullName: nome })
		.returning({ id: personTable.id });
	await ctx.db.insert(userAccountTable).values({
		personId: p!.id,
		email: `${nome.toLowerCase().replace(/\s+/g, '.')}@eagles.test`,
		passwordHash: await hashDeTeste
	});
	await ctx.db
		.insert(personRoleTable)
		.values({ personId: p!.id, roleId: ctx.papeis[papel]!, scopeType: escopo, scopeId: null });
	await ctx.db.insert(personProfile).values({ personId: p!.id, status: 'membro' });
	return p!.id;
}

const ano = new Date().getFullYear();
const ficha = (extra: Record<string, unknown> = {}) => ({
	nome: 'Carla Souza',
	// Em 1º de janeiro, a idade é a mesma em qualquer dia em que o teste rode.
	nascimento: `${ano - 25}-01-01`,
	email: 'carla@exemplo.com',
	telefone: '(91) 98888-0001',
	cep: '66050-000',
	comoConheceu: 'amigo',
	talentos: ['musica'],
	dias: ['qui'],
	draft: {
		alturaCm: 165,
		tamanhoCamiseta: 'M',
		autoavaliacao: { fisico: 6, biblico: 9, mental: 7, coordenacaoMotora: 5 }
	},
	foto: FOTO,
	aceite: true,
	...extra
});

const enviar = (corpo: unknown, t = token) =>
	publicoRoute.POST(chamar({ body: corpo, params: { token: t } }));

async function pendentes() {
	const r = await (await recebidosRoute.GET(chamar({ token: tk.lider }))).json();
	return r.pendentes as Array<{ id: string; nome: string }>;
}

describe('cadastro pelo link', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();
		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);

		const jpeg = await sharp({
			create: { width: 40, height: 40, channels: 3, background: { r: 200, g: 40, b: 60 } }
		})
			.jpeg()
			.toBuffer();
		FOTO = `data:image/jpeg;base64,${jpeg.toString('base64')}`;
		id.lider = await criar('Lider Ana', 'lider', 'global');
		id.conselheiro = await criar('Conselheiro Pedro', 'conselheiro', 'global');
		id.membro = await criar('Membro Joao', 'membro');
		for (const k of ['lider', 'conselheiro', 'membro']) tk[k] = await tokenPara(ctx.db, id[k]!);

		// ViaCEP simulado: 66050000 existe; 99999999 não.
		vi.stubGlobal(
			'fetch',
			vi.fn(async (url: string) => {
				if (url.includes('99999999')) return new Response(JSON.stringify({ erro: true }));
				return new Response(JSON.stringify({ bairro: 'Umarizal', localidade: 'Belém', uf: 'PA' }));
			})
		);
	}, 60_000);

	beforeEach(() => {
		resetRateLimits();
		limparCacheCep();
	});

	afterAll(async () => {
		vi.unstubAllGlobals();
		setTestDatabase(null);
		await ctx?.fechar();
	});

	describe('o link', () => {
		it('membro não vê nem cria; conselheiro e líder criam; trocar invalida o anterior', async () => {
			expect((await linkRoute.GET(chamar({ token: tk.membro }))).status).toBe(403);
			expect((await linkRoute.POST(chamar({ token: tk.membro, body: {} }))).status).toBe(403);

			const primeiro = await (
				await linkRoute.POST(chamar({ token: tk.conselheiro, body: {} }))
			).json();
			const segundo = await (
				await linkRoute.POST(chamar({ token: tk.lider, body: { validadeDias: 30 } }))
			).json();
			token = segundo.link.token;
			expect(segundo.link.expiraEm).not.toBeNull();

			expect(
				(await publicoRoute.GET(chamar({ params: { token: primeiro.link.token } }))).status
			).toBe(404);
			const valido = await (await publicoRoute.GET(chamar({ params: { token } }))).json();
			expect(valido).toMatchObject({ valido: true, equipe: 'Eagles' });

			const atual = await (await linkRoute.GET(chamar({ token: tk.lider }))).json();
			expect(atual.link.token).toBe(token);
		});

		it('CEP: completa bairro e cidade, mas só com link válido', async () => {
			const ok = await (await cepRoute.GET(chamar({ params: { token, cep: '66050-000' } }))).json();
			expect(ok).toMatchObject({ encontrado: true, bairro: 'Umarizal', cidade: 'Belém', uf: 'PA' });
			expect((await cepRoute.GET(chamar({ params: { token, cep: '99999999' } }))).status).toBe(404);
			expect(
				(await cepRoute.GET(chamar({ params: { token: 'x'.repeat(22), cep: '66050000' } }))).status
			).toBe(404);
		});
	});

	describe('enviar a ficha', () => {
		it('maior de idade entra na fila com bairro e cidade do CEP', async () => {
			const res = await enviar(ficha());
			expect(res.status).toBe(201);
			expect(await res.json()).toMatchObject({ ok: true, menor: false });

			const [r] = await ctx.db
				.select()
				.from(cadastroRecebido)
				.where(eq(cadastroRecebido.nome, 'Carla Souza'));
			expect(r).toMatchObject({ status: 'pendente', telefone: '91988880001', menor: false });
			expect(r!.aceiteEm).not.toBeNull();
			expect(r!.respostas).toMatchObject({ bairro: 'Umarizal', cidade: 'Belém', uf: 'PA' });
		});

		it('ficha de maior guarda a foto comprimida', async () => {
			const [r] = await ctx.db
				.select()
				.from(cadastroRecebido)
				.where(eq(cadastroRecebido.nome, 'Carla Souza'));
			expect(r!.fotoMime).toBe('image/webp');
			expect(r!.fotoBase64).toBeTruthy();
		});

		it('foto WebP pequena também perde os dados do celular', async () => {
			const webp = (await fotoDoCelular('webp', 'deitada')).toString('base64');
			const res = await enviar(
				ficha({ nome: 'Beltrana Webp', foto: `data:image/webp;base64,${webp}` })
			);
			expect(res.status).toBe(201);
			const [r] = await ctx.db
				.select()
				.from(cadastroRecebido)
				.where(eq(cadastroRecebido.nome, 'Beltrana Webp'));
			expect(await lerFoto(Buffer.from(r!.fotoBase64!, 'base64'))).toEqual({
				formato: 'webp',
				largura: 64,
				altura: 48,
				dadosEscondidos: false
			});
			await ctx.db.delete(cadastroRecebido).where(eq(cadastroRecebido.id, r!.id));
		});

		it('foto que não abre é recusada, com aviso', async () => {
			const cortada = (await fotoDoCelular()).subarray(0, 500).toString('base64');
			const res = await enviar(
				ficha({ nome: 'Foto Cortada', foto: `data:image/jpeg;base64,${cortada}` })
			);
			expect(res.status).toBe(400);
			expect(await res.json()).toEqual({
				erro: 'Não foi possível abrir esta foto. Tire outra ou escolha um arquivo diferente.',
				campo: 'foto'
			});
			expect((await pendentes()).some((p) => p.nome === 'Foto Cortada')).toBe(false);
		});

		it('ficha de maior sem foto é recusada', async () => {
			const res = await enviar(ficha({ nome: 'Sem Foto', foto: undefined }));
			expect(res.status).toBe(400);
			expect(await res.json()).toEqual({
				erro: 'Envie uma foto sua para continuar.',
				campo: 'foto'
			});
		});

		it('arquivo que não é imagem é recusado, e foto HEIC também', async () => {
			const pdf = `data:application/pdf;base64,${Buffer.from('%PDF-1.4 teste').toString('base64')}`;
			const heic = `data:image/heic;base64,${Buffer.concat([
				Buffer.from([0, 0, 0, 0x18]),
				Buffer.from('ftypheic'),
				Buffer.alloc(24)
			]).toString('base64')}`;
			for (const foto of [pdf, heic, 'não é uma foto']) {
				const res = await enviar(ficha({ nome: 'Foto Errada', foto }));
				expect(res.status).toBe(400);
				expect(await res.json()).toEqual({
					erro: 'Envie a foto em JPG, PNG ou WebP.',
					campo: 'foto'
				});
			}
			expect((await pendentes()).some((p) => p.nome === 'Foto Errada')).toBe(false);
		});

		it('16 e 17 anos: só nome, nascimento e responsável chegam ao banco', async () => {
			const res = await enviar(
				ficha({
					nome: 'Lucas Teen',
					nascimento: `${ano - 17}-01-01`,
					responsavel: { nome: 'Marta Teen', telefone: '(91) 97777-0000' }
				})
			);
			expect(res.status).toBe(201);
			const [r] = await ctx.db
				.select()
				.from(cadastroRecebido)
				.where(eq(cadastroRecebido.nome, 'Lucas Teen'));
			expect(r).toMatchObject({ menor: true, email: null, telefone: null, aceiteEm: null });
			// A ficha de menor não guarda foto, mesmo que ela venha (RN-31).
			expect(r).toMatchObject({ fotoBase64: null, fotoMime: null });
			expect(r!.respostas).toMatchObject({ cep: null, draft: null, talentos: [] });
			expect(JSON.stringify(r)).not.toContain('carla@exemplo.com');
		});

		it('recusa menos de 16 anos, CEP inexistente, link inválido; robô não grava', async () => {
			expect((await enviar(ficha({ nascimento: `${ano - 14}-01-01` }))).status).toBe(400);
			const cep = await enviar(ficha({ nome: 'Cep Errado', cep: '99999-999' }));
			expect(cep.status).toBe(400);
			expect((await cep.json()).campo).toBe('cep');
			expect((await enviar(ficha(), 'y'.repeat(22))).status).toBe(404);

			const antes = (await pendentes()).length;
			expect((await enviar(ficha({ nome: 'Robo', site: 'http://spam' }))).status).toBe(201);
			expect((await pendentes()).length).toBe(antes);
		});
	});

	describe('revisar', () => {
		it('a fila mostra idade e região; o detalhe aponta possível duplicado', async () => {
			// Já existe alguém com o mesmo nome (sem acento): o membro antigo.
			await criar('Carla Souza', 'membro');
			const fila = await pendentes();
			const carla = fila.find((p) => p.nome === 'Carla Souza')!;
			expect(carla).toMatchObject({ idade: 25, regiao: 'Umarizal, Belém' });

			const d = await (
				await recebidoRoute.GET(chamar({ token: tk.conselheiro, params: { id: carla.id } }))
			).json();
			expect(d.duplicados[0]).toMatchObject({ nome: 'Carla Souza', motivo: 'nome' });
			// Conselheiro não oferece "membro" (só líderes).
			expect(d.estagios.map((e: any) => e.key)).not.toContain('membro');
		});

		it('a lista da fila não traz a foto; o detalhe traz', async () => {
			const lista = await (await recebidosRoute.GET(chamar({ token: tk.lider }))).json();
			expect(JSON.stringify(lista)).not.toContain('base64');
			const carla = (lista.pendentes as Array<{ id: string; nome: string }>).find(
				(p) => p.nome === 'Carla Souza'
			)!;
			const d = await (
				await recebidoRoute.GET(chamar({ token: tk.lider, params: { id: carla.id } }))
			).json();
			expect(d.ficha.foto).toMatch(/^data:image\/webp;base64,/);
		});

		it('conselheiro não aprova como membro; líder aprova como pessoa nova', async () => {
			await enviar(ficha({ nome: 'Davi Rocha', email: 'davi@ex.com', telefone: '91966660000' }));
			const davi = (await pendentes()).find((p) => p.nome === 'Davi Rocha')!;

			expect(
				(
					await aprovarRoute.POST(
						chamar({ token: tk.conselheiro, body: { estagio: 'membro' }, params: { id: davi.id } })
					)
				).status
			).toBe(403);

			const res = await aprovarRoute.POST(
				chamar({ token: tk.lider, body: { estagio: 'membro' }, params: { id: davi.id } })
			);
			expect(res.status).toBe(201);
			const { personId, podeConvidar } = await res.json();
			expect(podeConvidar).toBe(true);

			const [perfil] = await ctx.db
				.select()
				.from(personProfile)
				.where(eq(personProfile.personId, personId));
			expect(perfil).toMatchObject({
				status: 'membro',
				phone: '91966660000',
				cep: '66050000',
				bairro: 'Umarizal',
				talentos: ['musica'],
				comoConheceu: 'amigo'
			});

			const [attr] = await ctx.db
				.select()
				.from(personAttribute)
				.where(eq(personAttribute.personId, personId));
			// Autoavaliação guardada à parte; a nota oficial continua vazia.
			expect(attr).toMatchObject({ selfBiblical: 9, biblical: null, heightCm: 165 });

			// A foto da ficha vira a foto de perfil, enviada por quem aprovou.
			expect(perfil!.photoUrl).toMatch(/^\/api\/arquivos\/[0-9a-f-]{36}$/);
			const [foto] = await ctx.db
				.select()
				.from(fileAsset)
				.where(eq(fileAsset.id, perfil!.photoUrl!.split('/').pop()!));
			expect(foto).toMatchObject({
				scope: 'perfil_foto',
				ownerPersonId: personId,
				uploadedByPersonId: id.lider,
				mimeType: 'image/webp'
			});

			// O aceite do link vira os dois consentimentos do titular.
			const aceites = await ctx.db.select().from(consent).where(eq(consent.personId, personId));
			expect(aceites.map((a) => a.kind).sort()).toEqual(['dados_cadastrais', 'foto']);
			expect(aceites.every((a) => a.grantedBy === 'titular')).toBe(true);

			const papeis = await ctx.db
				.select({ key: roleTable.key })
				.from(personRoleTable)
				.innerJoin(roleTable, eq(roleTable.id, personRoleTable.roleId))
				.where(eq(personRoleTable.personId, personId));
			expect(papeis.map((p) => p.key)).toEqual(['membro']);

			// Decidida, a ficha sai da fila sem os dados pessoais.
			const [r] = await ctx.db
				.select()
				.from(cadastroRecebido)
				.where(eq(cadastroRecebido.id, davi.id));
			expect(r).toMatchObject({
				status: 'aprovado',
				personId,
				telefone: null,
				respostas: null,
				fotoBase64: null,
				fotoMime: null
			});

			expect(
				(await aprovarRoute.POST(chamar({ token: tk.lider, body: {}, params: { id: davi.id } })))
					.status
			).toBe(409);
		});

		it('juntar com quem já existe completa só o que está em branco', async () => {
			const carla = (await pendentes()).find((p) => p.nome === 'Carla Souza')!;
			const [antiga] = await ctx.db
				.select({ id: personTable.id })
				.from(personTable)
				.where(and(eq(personTable.fullName, 'Carla Souza'), eq(personTable.teamId, ctx.teamId)));
			await ctx.db
				.update(personProfile)
				.set({ notes: 'Anotação da liderança', cep: '01310100', photoUrl: FOTO_ANTIGA })
				.where(eq(personProfile.personId, antiga!.id));

			const res = await aprovarRoute.POST(
				chamar({
					token: tk.lider,
					body: { pessoaExistenteId: antiga!.id },
					params: { id: carla.id }
				})
			);
			expect(res.status).toBe(200);

			const [perfil] = await ctx.db
				.select()
				.from(personProfile)
				.where(eq(personProfile.personId, antiga!.id));
			expect(perfil).toMatchObject({
				notes: 'Anotação da liderança',
				cep: '01310100', // já tinha: não troca
				phone: '91988880001', // estava em branco: preenche
				talentos: ['musica'],
				photoUrl: FOTO_ANTIGA // já tinha foto: fica a antiga
			});
			const arquivos = await ctx.db
				.select({ id: fileAsset.id })
				.from(fileAsset)
				.where(and(eq(fileAsset.ownerPersonId, antiga!.id), eq(fileAsset.scope, 'perfil_foto')));
			expect(arquivos).toHaveLength(0);
			const [fechada] = await ctx.db
				.select()
				.from(cadastroRecebido)
				.where(eq(cadastroRecebido.id, carla.id));
			expect(fechada).toMatchObject({ fotoBase64: null, fotoMime: null });
		});

		it('contato que já é login de outra pessoa pede para juntar', async () => {
			await enviar(
				ficha({ nome: 'Outra Pessoa', email: 'lider.ana@eagles.test', telefone: '91955550000' })
			);
			const outra = (await pendentes()).find((p) => p.nome === 'Outra Pessoa')!;
			const res = await aprovarRoute.POST(
				chamar({ token: tk.lider, body: {}, params: { id: outra.id } })
			);
			expect(res.status).toBe(409);
			expect((await res.json()).erro).toContain('Juntar');
		});

		it('descartar apaga os dados da ficha; membro não revisa', async () => {
			const lucas = (await pendentes()).find((p) => p.nome === 'Lucas Teen')!;
			expect(
				(
					await descartarRoute.POST(
						chamar({ token: tk.membro, body: {}, params: { id: lucas.id } })
					)
				).status
			).toBe(403);
			const res = await descartarRoute.POST(
				chamar({ token: tk.conselheiro, body: { motivo: 'Teste' }, params: { id: lucas.id } })
			);
			expect(res.status).toBe(200);
			const [r] = await ctx.db
				.select()
				.from(cadastroRecebido)
				.where(eq(cadastroRecebido.id, lucas.id));
			expect(r).toMatchObject({
				status: 'descartado',
				nascimento: null,
				respostas: null,
				motivoDescarte: 'Teste'
			});
			expect((await recebidosRoute.GET(chamar({ token: tk.membro }))).status).toBe(403);
		});

		it('descartar tira a foto da ficha', async () => {
			const outra = (await pendentes()).find((p) => p.nome === 'Outra Pessoa')!;
			const res = await descartarRoute.POST(
				chamar({ token: tk.lider, body: {}, params: { id: outra.id } })
			);
			expect(res.status).toBe(200);
			const [r] = await ctx.db
				.select()
				.from(cadastroRecebido)
				.where(eq(cadastroRecebido.id, outra.id));
			expect(r).toMatchObject({ status: 'descartado', fotoBase64: null, fotoMime: null });
		});

		it('ficha antiga, sem foto, ainda é aprovada e gera só dados cadastrais', async () => {
			await enviar(
				ficha({ nome: 'Ficha Antiga', email: 'antiga@ex.com', telefone: '91944440000' })
			);
			const velha = (await pendentes()).find((p) => p.nome === 'Ficha Antiga')!;
			await ctx.db
				.update(cadastroRecebido)
				.set({ fotoBase64: null, fotoMime: null })
				.where(eq(cadastroRecebido.id, velha.id));

			const res = await aprovarRoute.POST(
				chamar({ token: tk.lider, body: { estagio: 'membro' }, params: { id: velha.id } })
			);
			expect(res.status).toBe(201);
			const { personId } = await res.json();
			const aceites = await ctx.db.select().from(consent).where(eq(consent.personId, personId));
			expect(aceites.map((a) => a.kind)).toEqual(['dados_cadastrais']);
			const [perfil] = await ctx.db
				.select()
				.from(personProfile)
				.where(eq(personProfile.personId, personId));
			expect(perfil!.photoUrl).toBeNull();
		});

		it('o banco não aceita ficha decidida sem data, nem status fora da lista', async () => {
			const [r] = await ctx.db
				.insert(cadastroRecebido)
				.values({ teamId: ctx.teamId, nome: 'X' })
				.returning({ id: cadastroRecebido.id });
			await expect(
				ctx.db
					.update(cadastroRecebido)
					.set({ status: 'aprovado' })
					.where(eq(cadastroRecebido.id, r!.id))
			).rejects.toThrow();
			await expect(
				ctx.db
					.update(cadastroRecebido)
					.set({ status: 'talvez' })
					.where(eq(cadastroRecebido.id, r!.id))
			).rejects.toThrow();
		});
	});

	describe('regiões', () => {
		it('conta pessoas por bairro, sem nomes; membro não vê', async () => {
			const r = await (await regioesRoute.GET(chamar({ token: tk.lider }))).json();
			expect(r.regioes[0]).toMatchObject({ bairro: 'Umarizal', cidade: 'Belém', uf: 'PA' });
			expect(r.regioes[0].pessoas).toBeGreaterThanOrEqual(1);
			expect(JSON.stringify(r)).not.toContain('Davi');
			expect((await regioesRoute.GET(chamar({ token: tk.membro }))).status).toBe(403);
		});
	});

	describe('edições do Outside e tempo de equipe', () => {
		it('liderança gerencia edições, cadastro público grava e aprovação/perfil/ficha mantêm sincronizado', async () => {
			// Membro pode consultar, mas não criar/editar/remover.
			expect((await outsideRoute.GET(chamar({ token: tk.membro }))).status).toBe(200);
			expect(
				(
					await outsideRoute.POST(
						chamar({ token: tk.membro, body: { ano: 2025, nome: 'Proibido' } })
					)
				).status
			).toBe(403);

			// Líder cria duas edições.
			const c1 = await outsideRoute.POST(
				chamar({ token: tk.lider, body: { ano: 2026, nome: 'Star Wars' } })
			);
			expect(c1.status).toBe(201);
			const ed2026 = (await c1.json()).edicao as { id: string; ano: number; nome: string };

			const c2 = await outsideRoute.POST(
				chamar({ token: tk.lider, body: { ano: 2021, nome: 'Raízes' } })
			);
			expect(c2.status).toBe(201);
			const ed2021 = (await c2.json()).edicao as { id: string; ano: number; nome: string };

			// Link público devolve as edições ativas.
			const pub = await (await publicoRoute.GET(chamar({ params: { token } }))).json();
			expect(pub.edicoesOutside.map((e: any) => e.id)).toContain(ed2026.id);
			expect(pub.edicoesOutside.map((e: any) => e.id)).toContain(ed2021.id);

			// Cadastro público com edição do Outside e aprovação.
			const envio = await enviar(
				ficha({
					nome: 'Rafael Veterano',
					email: 'rafael.vet@ex.com',
					telefone: '91933330001',
					entradaOutsideId: ed2021.id
				})
			);
			expect(envio.status).toBe(201);

			const rafaelPend = (await pendentes()).find((p) => p.nome === 'Rafael Veterano')!;
			const detalhePend = await (
				await recebidoRoute.GET(chamar({ token: tk.lider, params: { id: rafaelPend.id } }))
			).json();
			expect(detalhePend.ficha.respostas).toMatchObject({
				entradaAno: 2021,
				entradaOutsideId: ed2021.id,
				entradaOutsideNome: 'Raízes',
				aindaSemOutside: false
			});

			const apr = await aprovarRoute.POST(
				chamar({ token: tk.lider, body: { estagio: 'membro' }, params: { id: rafaelPend.id } })
			);
			expect(apr.status).toBe(201);
			const { personId: rafaelId } = await apr.json();

			// Ficha da pessoa e lista de pessoas mostram a entrada.
			const fichaPessoa = await (
				await pessoaRoute.GET(chamar({ token: tk.lider, params: { id: rafaelId } }))
			).json();
			expect(fichaPessoa.pessoa.entradaEquipe).toEqual({
				ano: 2021,
				outsideId: ed2021.id,
				outsideNome: 'Raízes',
				aindaSemOutside: false
			});

			const listaPessoas = await (await pessoasRoute.GET(chamar({ token: tk.lider }))).json();
			const rafaelLista = listaPessoas.pessoas.find((p: any) => p.id === rafaelId);
			expect(rafaelLista).toMatchObject({
				entradaAno: 2021,
				entradaOutsideId: ed2021.id,
				entradaOutsideNome: 'Raízes',
				aindaSemOutside: false
			});

			// Editar o ano da edição sincroniza o perfil vinculado.
			const patchEd = await outsideItemRoute.PATCH(
				chamar({
					token: tk.lider,
					method: 'PATCH',
					params: { id: ed2021.id },
					body: { ano: 2020, nome: 'Raízes da Equipe' }
				})
			);
			expect(patchEd.status).toBe(200);
			const [perfilSync] = await ctx.db
				.select()
				.from(personProfile)
				.where(eq(personProfile.personId, rafaelId));
			expect(perfilSync!.entradaAno).toBe(2020);

			// Remover edição em uso arquiva em vez de apagar; edição sem vínculo é removida.
			const delUsada = await outsideItemRoute.DELETE(
				chamar({ token: tk.lider, method: 'DELETE', params: { id: ed2021.id } })
			);
			expect(delUsada.status).toBe(200);
			expect(await delUsada.json()).toMatchObject({ ok: true, arquivada: true });

			// Edição arquivada não aparece mais no link público e não pode ser escolhida por ficha nova.
			const pubAposArq = await (await publicoRoute.GET(chamar({ params: { token } }))).json();
			expect(pubAposArq.edicoesOutside.map((e: any) => e.id)).not.toContain(ed2021.id);
			expect(
				(
					await enviar(
						ficha({
							nome: 'Tentou Arquivada',
							email: 'arq@ex.com',
							telefone: '91933330002',
							entradaOutsideId: ed2021.id
						})
					)
				).status
			).toBe(400);

			// Editar outro campo na ficha da pessoa preserva a entrada; mudar entrada atualiza.
			const patchOutro = await pessoaRoute.PATCH(
				chamar({
					token: tk.lider,
					method: 'PATCH',
					params: { id: rafaelId },
					body: { observacoes: 'Veterano fiel' }
				})
			);
			expect(patchOutro.status).toBe(200);
			const [aposObs] = await ctx.db
				.select()
				.from(personProfile)
				.where(eq(personProfile.personId, rafaelId));
			expect(aposObs).toMatchObject({ entradaAno: 2020, entradaOutsideId: ed2021.id });

			const patchEntrada = await pessoaRoute.PATCH(
				chamar({
					token: tk.lider,
					method: 'PATCH',
					params: { id: rafaelId },
					body: { entradaAno: 2018, entradaOutsideId: null, aindaSemOutside: false }
				})
			);
			expect(patchEntrada.status).toBe(200);

			// Autoatendimento em /api/pessoas/me: membro seleciona edição do Outside e depois "ainda sem Outside".
			const putMe = await perfilRoute.PUT(
				chamar({
					token: tk.membro,
					method: 'PUT',
					body: { entradaOutsideId: ed2026.id }
				})
			);
			expect(putMe.status).toBe(200);
			const getMe = await (await perfilRoute.GET(chamar({ token: tk.membro }))).json();
			expect(getMe.perfil).toMatchObject({
				entradaAno: 2026,
				entradaOutsideId: ed2026.id,
				entradaOutsideNome: 'Star Wars',
				aindaSemOutside: false
			});

			const putMeSem = await perfilRoute.PUT(
				chamar({
					token: tk.membro,
					method: 'PUT',
					body: { entradaAno: 2025, entradaOutsideId: null, aindaSemOutside: true }
				})
			);
			expect(putMeSem.status).toBe(200);
			const getMeSem = await (await perfilRoute.GET(chamar({ token: tk.membro }))).json();
			expect(getMeSem.perfil).toMatchObject({
				entradaAno: 2025,
				entradaOutsideId: null,
				entradaOutsideNome: null,
				aindaSemOutside: true
			});

			// Revogação LGPD limpa entrada na equipe.
			await removerDadosCobertos(ctx.db, {
				personId: rafaelId,
				kind: 'dados_cadastrais',
				menor: false
			});
			const [aposRevogar] = await ctx.db
				.select()
				.from(personProfile)
				.where(eq(personProfile.personId, rafaelId));
			expect(aposRevogar).toMatchObject({
				entradaAno: null,
				entradaOutsideId: null,
				aindaSemOutside: null
			});

			// Edição sem vínculo (ed2026 agora livre) é excluída definitivamente.
			const delLivre = await outsideItemRoute.DELETE(
				chamar({ token: tk.lider, method: 'DELETE', params: { id: ed2026.id } })
			);
			expect(delLivre.status).toBe(200);
			expect(await delLivre.json()).toMatchObject({ ok: true, arquivada: false });
		});
	});

	describe('a ficha e quem pediu acesso', () => {
		const pedidos = async () =>
			(await ctx.db.select().from(cadastroPendente).orderBy(cadastroPendente.nome)).map(
				(p) => p.nome
			);

		beforeEach(async () => {
			await ctx.db.delete(cadastroPendente);
			await ctx.db.insert(cadastroPendente).values([
				{ nome: 'Pelo e-mail', email: 'fulano@exemplo.com', telefone: '91955550001' },
				// Pedidos antigos guardam o telefone como a pessoa digitou.
				{ nome: 'Pelo telefone', email: 'outro@exemplo.com', telefone: '+55 (91) 95555-0002' },
				{ nome: 'Responsável', email: 'marta@exemplo.com', telefone: '91955550003' },
				{ nome: 'Sem telefone', email: 'ciclano@exemplo.com' }
			]);
		});

		it('a ficha que chega tira o pedido da pessoa, e só o dela', async () => {
			const res = await enviar(
				ficha({ nome: 'Fulano de Tal', email: 'Fulano@Exemplo.com', telefone: '91 95555-0002' })
			);
			expect(res.status).toBe(201);
			expect(await pedidos()).toEqual(['Responsável', 'Sem telefone']);
		});

		it('a ficha de 16 ou 17 anos tira o pedido que o responsável fez', async () => {
			const res = await enviar(
				ficha({
					nome: 'Lucas Teen',
					nascimento: `${ano - 17}-01-01`,
					responsavel: { nome: 'Marta Teen', telefone: '(91) 95555-0003' }
				})
			);
			expect(res.status).toBe(201);
			expect(await pedidos()).toEqual(['Pelo e-mail', 'Pelo telefone', 'Sem telefone']);
		});

		it('ficha recusada não tira pedido nenhum', async () => {
			const res = await enviar(ficha({ email: 'fulano@exemplo.com', cep: '99999-999' }));
			expect(res.status).toBe(400);
			expect(await pedidos()).toHaveLength(4);
		});

		it('quem revisa recebe um aviso de ficha por dia, sem o nome (C-16)', async () => {
			await ctx.db
				.insert(featureFlag)
				.values({ teamId: ctx.teamId, key: 'notificacoes_ativas', enabled: true });
			await enviar(ficha({ nome: 'Fulano de Tal' }));
			await enviar(ficha({ nome: 'Ciclano Souza' }));

			const avisos = await ctx.db.select().from(notification);
			expect(avisos.map((a) => a.personId).sort()).toEqual([id.lider, id.conselheiro].sort());
			for (const a of avisos) {
				expect(a).toMatchObject({
					title: 'Fichas novas pelo link de cadastro',
					body: 'Há fichas esperando revisão em Pessoas.',
					href: '/pessoas/cadastros'
				});
			}
		});
	});

	describe('muita gente na mesma rede (C-13)', () => {
		const abrir = (t: string) => publicoRoute.GET(chamar({ params: { token: t } }));
		/** 17 anos: a ficha mínima, sem foto nem CEP, para enviar muitas de uma vez. */
		const fichaMinima = (i: number) => ({
			nome: `Beltrano Teste ${i}`,
			nascimento: `${ano - 17}-01-01`,
			responsavel: { nome: 'Beltrana Teste', telefone: '(91) 95555-0009' }
		});

		it('abrir o link certo não conta como tentativa', async () => {
			for (let i = 0; i < 45; i++) expect((await abrir(token)).status).toBe(200);
		});

		it('link errado conta: a 31ª abertura em 10 minutos espera', async () => {
			for (let i = 0; i < 30; i++) expect((await abrir(`errado-${i}`)).status).toBe(404);
			expect((await abrir('errado-31')).status).toBe(429);
		});

		it('60 pessoas enviam pelo mesmo Wi-Fi na mesma hora; a 61ª espera', async () => {
			await ctx.db.delete(cadastroRecebido);
			for (let i = 1; i <= 60; i++) expect((await enviar(fichaMinima(i))).status).toBe(201);
			const res = await enviar(fichaMinima(61));
			expect(res.status).toBe(429);
			expect((await res.json()).erro).toContain('Tente de novo em uma hora');
			await ctx.db.delete(cadastroRecebido);
		});
	});

	it('desativar o link fecha o cadastro', async () => {
		await linkRoute.DELETE(chamar({ token: tk.lider, method: 'DELETE' }));
		expect((await enviar(ficha({ nome: 'Tarde Demais' }))).status).toBe(404);
	});
});
