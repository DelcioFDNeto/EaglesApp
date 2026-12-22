/**
 * API de gestão do Eagles Awards: criar a premiação do ano (copiando as categorias da
 * anterior), salvar o conteúdo com controle de revisão, publicar, voltar para rascunho,
 * apagar e a lista de pessoas para indicar. Tudo só para quem gerencia o Hall.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import {
	auditLog,
	fileAsset,
	person,
	personProfile,
	personRole,
	team
} from '../../src/lib/server/db/schema';
import { anoAtual } from '../../src/lib/shared/hall/regras';
import * as edicoesRoute from '../../src/routes/api/hall/premiacoes/+server';
import * as edicaoRoute from '../../src/routes/api/hall/premiacoes/[ano]/+server';
import * as publicarRoute from '../../src/routes/api/hall/premiacoes/[ano]/publicar/+server';
import * as rascunhoRoute from '../../src/routes/api/hall/premiacoes/[ano]/rascunho/+server';
import * as pessoasRoute from '../../src/routes/api/hall/pessoas/+server';
import { montarCenarioHall, type CenarioHall } from './helpers/hall';

let c: CenarioHall;

beforeAll(async () => {
	c = await montarCenarioHall();
});

afterAll(async () => {
	await c.fechar();
});

const caminho = (ano: number, resto = '') => `/api/hall/premiacoes/${ano}${resto}`;
const conselheira = () => c.tokens.conselheira;

const listar = (token = conselheira()) =>
	c.chamar(edicoesRoute, 'GET', '/api/hall/premiacoes', token);
const criar = (ano: number, copiarAnterior = false, token = conselheira()) =>
	c.chamar(edicoesRoute, 'POST', '/api/hall/premiacoes', token, { ano, copiarAnterior });
const abrir = (ano: number, token = conselheira()) =>
	c.chamar(edicaoRoute, 'GET', caminho(ano), token, undefined, { ano: String(ano) });
const salvar = (ano: number, corpo: unknown, token = conselheira()) =>
	c.chamar(edicaoRoute, 'PUT', caminho(ano), token, corpo, { ano: String(ano) });
// Publicar, voltar para rascunho e apagar levam a revisão que a pessoa viu.
const apagar = (ano: number, revisao: number, token = conselheira()) =>
	c.chamar(edicaoRoute, 'DELETE', caminho(ano), token, { revisao }, { ano: String(ano) });
const publicar = (ano: number, revisao: number, token = conselheira()) =>
	c.chamar(
		publicarRoute,
		'POST',
		caminho(ano, '/publicar'),
		token,
		{ revisao },
		{
			ano: String(ano)
		}
	);
const paraRascunho = (ano: number, revisao: number, token = conselheira()) =>
	c.chamar(
		rascunhoRoute,
		'POST',
		caminho(ano, '/rascunho'),
		token,
		{ revisao },
		{
			ano: String(ano)
		}
	);
const pessoasParaIndicar = (token = conselheira()) =>
	c.chamar(pessoasRoute, 'GET', '/api/hall/pessoas', token);

const pessoa = (id: string) => ({ pessoaId: id });
const registro = (venceu: boolean, ...membros: unknown[]) => ({ nomeGrupo: null, venceu, membros });
const categoria = (nome: string, ...registros: unknown[]) => ({ nome, registros });

/** Um arquivo direto no banco, como se já tivesse sido enviado (o envio da foto se testa à parte). */
async function arquivo(scope: 'award_foto' | 'trofeu_foto', teamId = c.ctx.teamId) {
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

async function auditadas(acao: string, ano: number) {
	const linhas = await c.ctx.db
		.select({ after: auditLog.after, before: auditLog.before })
		.from(auditLog)
		.where(eq(auditLog.action, acao));
	return linhas.filter(
		(l) =>
			(l.after as { ano?: number } | null)?.ano === ano ||
			(l.before as { ano?: number } | null)?.ano === ano
	).length;
}

/** Uma premiação publicada, com uma categoria e o membro vencedor. */
async function publicada(ano: number) {
	expect((await criar(ano)).status).toBe(201);
	expect(
		(
			await salvar(ano, {
				revisao: 0,
				categorias: [categoria('Mais animado', registro(true, pessoa(c.pessoas.membro)))]
			})
		).status
	).toBe(200);
	expect((await publicar(ano, 1)).status).toBe(200);
}

describe('API de gestão do Eagles Awards', () => {
	it('o membro não chega a nenhum ponto de gestão', async () => {
		const ano = anoAtual() - 5;
		const t = c.tokens.membro;
		const respostas = [
			await listar(t),
			await criar(ano, false, t),
			await abrir(ano, t),
			await salvar(ano, { revisao: 0, categorias: [] }, t),
			await apagar(ano, 0, t),
			await publicar(ano, 0, t),
			await paraRascunho(ano, 0, t),
			await pessoasParaIndicar(t)
		];
		for (const r of respostas) {
			expect(r).toEqual({
				status: 403,
				corpo: { erro: 'Só líderes e conselheiros cuidam do Eagles Awards.' }
			});
		}
	});

	it('criar, repetir o ano e ano futuro', async () => {
		const ano = anoAtual();
		expect(await criar(ano)).toEqual({ status: 201, corpo: { ano } });
		expect(await auditadas('hall.premiacao_criada', ano)).toBe(1);
		expect(await criar(ano)).toEqual({
			status: 409,
			corpo: { erro: `Já existe a premiação de ${ano}.` }
		});

		const futuro = await criar(ano + 1);
		expect(futuro.status).toBe(400);
		expect(futuro.corpo.detalhes.ano).toContain('O ano não pode ser futuro.');

		expect(
			await c.chamar(edicaoRoute, 'GET', '/api/hall/premiacoes/20x6', conselheira(), undefined, {
				ano: '20x6'
			})
		).toEqual({ status: 400, corpo: { erro: 'Ano inválido.' } });
		expect(await abrir(ano - 30)).toEqual({
			status: 404,
			corpo: { erro: 'Premiação não encontrada.' }
		});
	});

	it('duas pessoas criando o mesmo ano ao mesmo tempo: a segunda recebe o aviso', async () => {
		const ano = anoAtual() - 14;
		// A outra gravação entra depois de o app conferir o ano e antes de ele gravar.
		await c.ctx.db.execute(sql`
			CREATE FUNCTION outra_premiacao() RETURNS trigger LANGUAGE plpgsql AS $$
			BEGIN
				IF pg_trigger_depth() = 1 THEN
					INSERT INTO award_edition (id, team_id, year)
					VALUES (gen_random_uuid(), NEW.team_id, NEW.year);
				END IF;
				RETURN NEW;
			END $$`);
		await c.ctx.db.execute(sql`
			CREATE TRIGGER outra_premiacao BEFORE INSERT ON award_edition
			FOR EACH ROW EXECUTE FUNCTION outra_premiacao()`);
		try {
			expect(await criar(ano)).toEqual({
				status: 409,
				corpo: { erro: `Já existe a premiação de ${ano}.` }
			});
		} finally {
			await c.ctx.db.execute(sql`DROP FUNCTION outra_premiacao() CASCADE`);
		}
	});

	it('copiar as categorias da premiação anterior', async () => {
		const antiga = anoAtual() - 2;
		expect((await criar(antiga)).status).toBe(201);
		expect(
			(
				await salvar(antiga, {
					revisao: 0,
					categorias: [
						categoria('Mais animado', registro(true, pessoa(c.pessoas.membro))),
						categoria('Melhor amigo')
					]
				})
			).status
		).toBe(200);

		expect(await criar(anoAtual() - 1, true)).toEqual({
			status: 201,
			corpo: { ano: anoAtual() - 1 }
		});
		const { status, corpo } = await abrir(anoAtual() - 1);
		expect(status).toBe(200);
		expect(corpo).toMatchObject({ situacao: 'rascunho', publicadaEm: null, revisao: 0 });
		expect(corpo.categorias).toEqual([
			{
				nome: 'Mais animado',
				tituloTematico: '',
				revelarDireto: false,
				aguia: 'padrao',
				efeitoSom: 'fanfarra',
				registros: []
			},
			{
				nome: 'Melhor amigo',
				tituloTematico: '',
				revelarDireto: false,
				aguia: 'padrao',
				efeitoSom: 'fanfarra',
				registros: []
			}
		]);

		const resumo = (await listar()).corpo.edicoes;
		expect(resumo.map((e: { ano: number }) => e.ano)).toEqual(
			[...resumo.map((e: { ano: number }) => e.ano)].sort((a, b) => b - a)
		);
		expect(resumo.find((e: { ano: number }) => e.ano === antiga)).toEqual({
			ano: antiga,
			situacao: 'rascunho',
			categorias: 2,
			semVencedor: 1
		});
	});

	it('salvar troca o conteúdo e a revisão; uma revisão velha dá 409', async () => {
		const ano = anoAtual() - 3;
		await criar(ano);
		const corpo = {
			revisao: 0,
			categorias: [categoria('Mais animado', registro(true, pessoa(c.pessoas.membro)))]
		};
		expect(await salvar(ano, corpo)).toEqual({ status: 200, corpo: { revisao: 1 } });
		expect(await salvar(ano, corpo)).toEqual({
			status: 409,
			corpo: {
				erro: 'Esta premiação mudou desde que você abriu. Recarregue para ver a versão atual.'
			}
		});

		expect(await salvar(ano, { revisao: 1, categorias: [categoria('Melhor amigo')] })).toEqual({
			status: 200,
			corpo: { revisao: 2 }
		});
		const aberta = (await abrir(ano)).corpo;
		expect(aberta.revisao).toBe(2);
		expect(aberta.categorias).toEqual([
			{
				nome: 'Melhor amigo',
				tituloTematico: '',
				revelarDireto: false,
				aguia: 'padrao',
				efeitoSom: 'fanfarra',
				registros: []
			}
		]);
	});

	it('a mesma pessoa duas vezes na categoria é recusada', async () => {
		const ano = anoAtual() - 4;
		await criar(ano);
		expect(
			await salvar(ano, {
				revisao: 0,
				categorias: [
					categoria(
						'Mais animado',
						registro(true, pessoa(c.pessoas.membro)),
						registro(false, pessoa(c.pessoas.lider), pessoa(c.pessoas.membro))
					)
				]
			})
		).toEqual({
			status: 400,
			corpo: {
				erro: 'Confira a premiação.',
				problemas: ['Mais animado: a mesma pessoa aparece duas vezes.']
			}
		});
	});

	it('pessoa de fora da equipe é recusada', async () => {
		const ano = anoAtual() - 8;
		await criar(ano);
		expect(
			await salvar(ano, {
				revisao: 0,
				categorias: [categoria('Mais animado', registro(true, pessoa(crypto.randomUUID())))]
			})
		).toEqual({ status: 400, corpo: { erro: 'Pessoa não encontrada.' } });

		// Quem saiu da equipe continua valendo, para regravar anos antigos.
		const [saiu] = await c.ctx.db
			.insert(person)
			.values({ teamId: c.ctx.teamId, fullName: 'Quem Saiu', deletedAt: new Date() })
			.returning({ id: person.id });
		expect(
			await salvar(ano, {
				revisao: 0,
				categorias: [categoria('Mais animado', registro(true, pessoa(saiu!.id)))]
			})
		).toEqual({ status: 200, corpo: { revisao: 1 } });
	});

	it('o que volta: o nome atual da pessoa, o nome digitado e o grupo', async () => {
		const ano = anoAtual() - 6;
		await criar(ano);
		await c.ctx.db
			.insert(personProfile)
			.values({ personId: c.pessoas.lider, photoUrl: 'https://fotos.eagles.test/ana.jpg' });
		expect(
			(
				await salvar(ano, {
					revisao: 0,
					categorias: [
						categoria(
							'Destaques',
							{ nomeGrupo: 'Sozinho', venceu: true, membros: [pessoa(c.pessoas.membro)] },
							registro(false, { nome: 'Pedro Antigo' }),
							{
								nomeGrupo: 'Dupla dinâmica',
								venceu: false,
								membros: [pessoa(c.pessoas.lider), pessoa(c.pessoas.conselheira)]
							}
						)
					]
				})
			).status
		).toBe(200);

		await c.ctx.db
			.update(person)
			.set({ fullName: 'João Vitor' })
			.where(eq(person.id, c.pessoas.membro));
		const { corpo } = await abrir(ano);
		expect(corpo.categorias[0].registros).toEqual([
			{
				nomeGrupo: null,
				venceu: true,
				membros: [{ pessoaId: c.pessoas.membro, nome: 'João Vitor', fotoId: null, fotoUrl: null }]
			},
			{
				nomeGrupo: null,
				venceu: false,
				membros: [{ pessoaId: null, nome: 'Pedro Antigo', fotoId: null, fotoUrl: null }]
			},
			{
				nomeGrupo: 'Dupla dinâmica',
				venceu: false,
				membros: [
					{
						pessoaId: c.pessoas.lider,
						nome: 'Líder Ana',
						fotoId: null,
						fotoUrl: 'https://fotos.eagles.test/ana.jpg'
					},
					{
						pessoaId: c.pessoas.conselheira,
						nome: 'Conselheira Marina',
						fotoId: null,
						fotoUrl: null
					}
				]
			}
		]);
	});

	it('publicar exige vencedor em todas as categorias', async () => {
		const ano = anoAtual() - 7;
		await criar(ano);
		const sem = categoria(
			'Melhor amigo',
			registro(false, pessoa(c.pessoas.lider)),
			registro(false, pessoa(c.pessoas.conselheira))
		);
		const animado = categoria('Mais animado', registro(true, pessoa(c.pessoas.membro)));
		await salvar(ano, { revisao: 0, categorias: [animado, sem] });
		expect(await publicar(ano, 1)).toEqual({
			status: 400,
			corpo: { erro: 'Faltam dados para publicar.', problemas: ['Melhor amigo: falta o vencedor.'] }
		});

		const com = categoria(
			'Melhor amigo',
			registro(true, pessoa(c.pessoas.lider)),
			registro(false, pessoa(c.pessoas.conselheira))
		);
		expect((await salvar(ano, { revisao: 1, categorias: [animado, com] })).status).toBe(200);
		const r = await publicar(ano, 2);
		expect(r.status).toBe(200);
		expect(r.corpo.situacao).toBe('publicada');
		expect(r.corpo.publicadaEm).toEqual(expect.any(String));
		expect(await auditadas('hall.premiacao_publicada', ano)).toBe(1);

		// Publicar de novo responde ok, sem mudar nada.
		const deNovo = await publicar(ano, 2);
		expect(deNovo.status).toBe(200);
		expect(deNovo.corpo.publicadaEm).toBe(r.corpo.publicadaEm);
		expect(await auditadas('hall.premiacao_publicada', ano)).toBe(1);
	});

	it('uma premiação publicada não fica sem vencedor', async () => {
		const ano = anoAtual() - 9;
		await publicada(ano);
		const r = await salvar(ano, {
			revisao: 1,
			categorias: [categoria('Mais animado', registro(false, pessoa(c.pessoas.membro)))]
		});
		expect(r).toEqual({
			status: 400,
			corpo: { erro: 'Confira a premiação.', problemas: ['Mais animado: falta o vencedor.'] }
		});
	});

	it('a publicada não se apaga: volta a rascunho, e aí apaga', async () => {
		const ano = anoAtual() - 10;
		await publicada(ano);
		expect(await apagar(ano, 1)).toEqual({
			status: 409,
			corpo: { erro: 'Volte a premiação para rascunho antes de apagar.' }
		});

		const r = await paraRascunho(ano, 1);
		expect(r.status).toBe(200);
		expect(r.corpo).toMatchObject({ ano, situacao: 'rascunho', publicadaEm: null });
		expect(await auditadas('hall.premiacao_despublicada', ano)).toBe(1);

		expect(await apagar(ano, 1)).toEqual({ status: 200, corpo: { ok: true } });
		expect(await auditadas('hall.premiacao_apagada', ano)).toBe(1);
		expect(await abrir(ano)).toEqual({ status: 404, corpo: { erro: 'Premiação não encontrada.' } });
	});

	it('publicar, voltar para rascunho e apagar com uma revisão velha dão 409 e não mudam nada', async () => {
		const ano = anoAtual() - 11;
		expect((await criar(ano)).status).toBe(201);
		const animado = (id: string) => categoria('Mais animado', registro(true, pessoa(id)));
		expect(
			(await salvar(ano, { revisao: 0, categorias: [animado(c.pessoas.membro)] })).status
		).toBe(200);
		// Outra pessoa gravou depois: quem abriu na revisão 1 não viu a troca do vencedor.
		expect((await salvar(ano, { revisao: 1, categorias: [animado(c.pessoas.lider)] })).status).toBe(
			200
		);
		const mudou = {
			status: 409,
			corpo: {
				erro: 'Esta premiação mudou desde que você abriu. Recarregue para ver a versão atual.'
			}
		};

		expect(await publicar(ano, 1)).toEqual(mudou);
		expect(await apagar(ano, 1)).toEqual(mudou);
		expect((await abrir(ano)).corpo).toMatchObject({ situacao: 'rascunho', revisao: 2 });
		expect(await auditadas('hall.premiacao_publicada', ano)).toBe(0);

		expect((await publicar(ano, 2)).status).toBe(200);
		expect(await paraRascunho(ano, 1)).toEqual(mudou);
		expect((await abrir(ano)).corpo.situacao).toBe('publicada');

		expect((await paraRascunho(ano, 2)).status).toBe(200);
		expect(await apagar(ano, 2)).toEqual({ status: 200, corpo: { ok: true } });
	});

	it('publicar, voltar para rascunho e apagar sem a revisão são recusados', async () => {
		const ano = anoAtual() - 12;
		expect((await criar(ano)).status).toBe(201);
		const params = { ano: String(ano) };
		const t = conselheira();
		const respostas = [
			await c.chamar(publicarRoute, 'POST', caminho(ano, '/publicar'), t, undefined, params),
			await c.chamar(rascunhoRoute, 'POST', caminho(ano, '/rascunho'), t, {}, params),
			await c.chamar(edicaoRoute, 'DELETE', caminho(ano), t, { revisao: 'x' }, params)
		];
		for (const r of respostas) expect(r.status).toBe(400);
		expect((await abrir(ano)).status).toBe(200);
	});

	it('lista de pessoas para indicar', async () => {
		const [removida] = await c.ctx.db
			.insert(person)
			.values({ teamId: c.ctx.teamId, fullName: 'Pessoa Removida', deletedAt: new Date() })
			.returning({ id: person.id });

		const r = await pessoasParaIndicar();
		expect(r.status).toBe(200);
		const ids = r.corpo.pessoas.map((p: { id: string }) => p.id);
		expect(ids).toContain(c.pessoas.membro);
		expect(ids).not.toContain(removida!.id);
		for (const p of r.corpo.pessoas) expect(Object.keys(p).sort()).toEqual(['id', 'nome']);

		const nomes = r.corpo.pessoas.map((p: { nome: string }) => p.nome);
		expect(nomes).toEqual([...nomes].sort((a, b) => a.localeCompare(b, 'pt-BR')));
	});

	it('a cerimônia recebe a foto de um menor como o cadastro, para quem pode vê-la', async () => {
		const ano = anoAtual() - 13;
		const nascido = (idade: number) => `${new Date().getFullYear() - idade}-01-01`;
		const [menor, adulto] = await c.ctx.db
			.insert(person)
			.values([
				{ teamId: c.ctx.teamId, fullName: 'Lucas Menor', birthDate: nascido(17) },
				{ teamId: c.ctx.teamId, fullName: 'Paulo Adulto', birthDate: nascido(30) }
			])
			.returning({ id: person.id });
		const fotoMenor = `/api/arquivos/${crypto.randomUUID()}`;
		const fotoAdulto = `/api/arquivos/${crypto.randomUUID()}`;
		await c.ctx.db.insert(personProfile).values([
			{ personId: menor!.id, photoUrl: fotoMenor },
			{ personId: adulto!.id, photoUrl: fotoAdulto }
		]);
		await criar(ano);
		const conteudo = {
			revisao: 0,
			categorias: [categoria('Revelação', registro(true, pessoa(menor!.id), pessoa(adulto!.id)))]
		};
		expect((await salvar(ano, conteudo)).status).toBe(200);

		const fotos = async (resto: string) =>
			(
				await c.chamar(edicaoRoute, 'GET', caminho(ano, resto), c.tokens.lider, undefined, {
					ano: String(ano)
				})
			).corpo.categorias[0].registros[0].membros.map((m: { fotoUrl: string | null }) => m.fotoUrl);
		// Quem projeta é o líder, que vê a foto do menor no cadastro. O app é só da equipe, e o
		// telão mostra as mesmas fotos (decisão da liderança).
		expect(await fotos('')).toEqual([fotoMenor, fotoAdulto]);
		// Um app antigo ainda pede com `?telao=1`: o parâmetro não tira mais a foto.
		expect(await fotos('?telao=1')).toEqual([fotoMenor, fotoAdulto]);
	});

	it('cada categoria guarda revelar direto, águia e efeito sonoro, e a cópia do ano anterior leva tudo', async () => {
		const ano = anoAtual() - 16;
		await criar(ano);
		const conteudo = {
			revisao: 0,
			categorias: [
				{
					...categoria(
						'Revelação',
						registro(true, pessoa(c.pessoas.membro)),
						registro(false, { nome: 'Pedro Antigo' })
					),
					revelarDireto: true,
					aguia: 'estrela',
					efeitoSom: 'hype'
				},
				// Sem os campos (como manda um app antigo): usa padrões.
				categoria('Melhor amigo', registro(true, pessoa(c.pessoas.membro)))
			]
		};
		expect((await salvar(ano, conteudo)).status).toBe(200);
		const escolhas = async (a: number) =>
			(await abrir(a)).corpo.categorias.map(
				(x: { nome: string; revelarDireto: boolean; aguia: string; efeitoSom: string }) => [
					x.nome,
					x.revelarDireto,
					x.aguia,
					x.efeitoSom
				]
			);
		expect(await escolhas(ano)).toEqual([
			['Revelação', true, 'estrela', 'hype'],
			['Melhor amigo', false, 'padrao', 'fanfarra']
		]);

		expect((await criar(ano + 1, true)).status).toBe(201);
		expect(await escolhas(ano + 1)).toEqual([
			['Revelação', true, 'estrela', 'hype'],
			['Melhor amigo', false, 'padrao', 'fanfarra']
		]);
	});

	it('Master não aparece em pessoas para indicar nem pode ser salvo como indicado, e criação grava entityId na auditoria', async () => {
		const [master] = await c.ctx.db
			.insert(person)
			.values({ teamId: c.ctx.teamId, fullName: 'Dev Master Hall' })
			.returning({ id: person.id });
		await c.ctx.db.insert(personRole).values({
			personId: master!.id,
			roleId: c.ctx.papeis.master!,
			scopeType: 'global'
		});

		const lista = await pessoasParaIndicar();
		expect(lista.status).toBe(200);
		expect(lista.corpo.pessoas.map((p: { id: string }) => p.id)).not.toContain(master!.id);

		const ano = anoAtual() - 17;
		expect((await criar(ano)).status).toBe(201);

		const logsCriacao = await c.ctx.db
			.select({ entityId: auditLog.entityId, after: auditLog.after })
			.from(auditLog)
			.where(eq(auditLog.action, 'hall.premiacao_criada'));
		const logAno = logsCriacao.find((l) => (l.after as { ano?: number } | null)?.ano === ano);
		expect(logAno?.entityId).toBeTruthy();

		const salvarMaster = await salvar(ano, {
			revisao: 0,
			categorias: [categoria('Destaque', registro(true, pessoa(master!.id)))]
		});
		expect(salvarMaster.status).toBe(400);
		expect(salvarMaster.corpo.erro).toBe('Pessoa não encontrada.');
	});

	it('nome digitado guarda a foto; a mesma foto serve a dois nomes', async () => {
		const ano = anoAtual() - 18;
		await criar(ano);
		const f1 = await arquivo('award_foto');
		expect(
			await salvar(ano, {
				revisao: 0,
				categorias: [
					categoria(
						'Mais animado',
						registro(true, { nome: 'Fulano Antigo', fotoId: f1 }),
						registro(false, { nome: 'Ciclano' }, pessoa(c.pessoas.conselheira))
					),
					categoria('Melhor amigo', registro(true, { nome: 'fulano antigo', fotoId: f1 }))
				]
			})
		).toEqual({ status: 200, corpo: { revisao: 1 } });

		const { corpo } = await abrir(ano);
		const membros = (i: number) =>
			corpo.categorias[i].registros.map((r: { membros: unknown[] }) => r.membros);
		expect(membros(0)).toEqual([
			[{ pessoaId: null, nome: 'Fulano Antigo', fotoId: f1, fotoUrl: `/api/arquivos/${f1}` }],
			[
				{ pessoaId: null, nome: 'Ciclano', fotoId: null, fotoUrl: null },
				{ pessoaId: c.pessoas.conselheira, nome: 'Conselheira Marina', fotoId: null, fotoUrl: null }
			]
		]);
		expect(membros(1)).toEqual([
			[{ pessoaId: null, nome: 'fulano antigo', fotoId: f1, fotoUrl: `/api/arquivos/${f1}` }]
		]);
	});

	it('foto que não existe ou de outro escopo é recusada e nada muda', async () => {
		const ano = anoAtual() - 19;
		await criar(ano);
		const [outra] = await c.ctx.db
			.insert(team)
			.values({ slug: 'outra-equipe-fotos', name: 'Outra equipe' })
			.returning({ id: team.id });
		const deTrofeu = await arquivo('trofeu_foto');
		const deOutraEquipe = await arquivo('award_foto', outra!.id);
		for (const fotoId of [deTrofeu, deOutraEquipe, crypto.randomUUID()]) {
			expect(
				await salvar(ano, {
					revisao: 0,
					categorias: [categoria('Mais animado', registro(true, { nome: 'Beltrana', fotoId }))]
				})
			).toEqual({
				status: 400,
				corpo: {
					erro: 'A foto de Beltrana na categoria Mais animado não foi encontrada. Abra o registro e envie a foto de novo.'
				}
			});
		}
		const aberta = (await abrir(ano)).corpo;
		expect(aberta.revisao).toBe(0);
		expect(aberta.categorias).toEqual([]);
	});

	it('foto apagada pela limpeza: o erro diz de quem é e em qual categoria', async () => {
		const ano = anoAtual() - 21;
		await criar(ano);
		const valida = await arquivo('award_foto');
		expect(
			await salvar(ano, {
				revisao: 0,
				categorias: [
					categoria('Mais animado', registro(true, { nome: 'Fulano', fotoId: valida })),
					categoria(
						'Melhor amigo',
						registro(
							true,
							{ nome: 'Beltrano' },
							{ nome: 'Ciclano Sumido', fotoId: crypto.randomUUID() }
						)
					)
				]
			})
		).toEqual({
			status: 400,
			corpo: {
				erro: 'A foto de Ciclano Sumido na categoria Melhor amigo não foi encontrada. Abra o registro e envie a foto de novo.'
			}
		});
	});

	it('foto junto de pessoa do app é recusada', async () => {
		const ano = anoAtual() - 20;
		await criar(ano);
		const f1 = await arquivo('award_foto');
		const r = await salvar(ano, {
			revisao: 0,
			categorias: [
				categoria('Mais animado', registro(true, { pessoaId: c.pessoas.membro, fotoId: f1 }))
			]
		});
		expect(r.status).toBe(400);
		expect((await abrir(ano)).corpo.revisao).toBe(0);
	});

	it('empate: aceita múltiplos vencedores na categoria e conta categorias sem duplicar no resumo', async () => {
		const ano = anoAtual() - 22;
		expect((await criar(ano)).status).toBe(201);
		expect(
			(
				await salvar(ano, {
					revisao: 0,
					categorias: [
						categoria(
							'Empate histórico',
							registro(true, pessoa(c.pessoas.membro)),
							registro(true, pessoa(c.pessoas.lider)),
							registro(false, pessoa(c.pessoas.conselheira))
						),
						categoria('Sem ganhador ainda', registro(false, { nome: 'Alguém' }))
					]
				})
			).status
		).toBe(200);

		const resumo = (await listar()).corpo.edicoes.find((e: { ano: number }) => e.ano === ano);
		expect(resumo).toEqual({
			ano,
			situacao: 'rascunho',
			categorias: 2,
			semVencedor: 1
		});

		expect(
			(
				await salvar(ano, {
					revisao: 1,
					categorias: [
						categoria(
							'Empate histórico',
							registro(true, pessoa(c.pessoas.membro)),
							registro(true, pessoa(c.pessoas.lider))
						)
					]
				})
			).status
		).toBe(200);
		const pub = await publicar(ano, 2);
		expect(pub.status).toBe(200);
		expect(
			pub.corpo.categorias[0].registros.filter((r: { venceu: boolean }) => r.venceu)
		).toHaveLength(2);
	});

	it('cada categoria guarda o título temático; sem o campo fica vazio; a cópia do ano anterior não leva', async () => {
		const ano = anoAtual() - 24;
		expect((await criar(ano)).status).toBe(201);
		const conteudo = {
			revisao: 0,
			categorias: [
				{
					...categoria('Liderança', registro(true, pessoa(c.pessoas.membro))),
					tituloTematico: '  A Grande Estreia '
				},
				// Sem o campo (como manda um app antigo): fica sem título temático.
				categoria('Melhor amigo', registro(true, pessoa(c.pessoas.membro)))
			]
		};
		expect((await salvar(ano, conteudo)).status).toBe(200);
		const titulos = async (a: number) =>
			(await abrir(a)).corpo.categorias.map((x: { tituloTematico: string }) => x.tituloTematico);
		expect(await titulos(ano)).toEqual(['A Grande Estreia', '']);
		expect((await criar(ano + 1, true)).status).toBe(201);
		expect(await titulos(ano + 1)).toEqual(['', '']);
	});
});
