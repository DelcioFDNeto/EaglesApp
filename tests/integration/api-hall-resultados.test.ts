/**
 * Resultados do Eagles Awards e o selo do cartão: só a premiação publicada sai do servidor,
 * para quem vê o Hall; a foto de quem foi indicado segue a regra da foto de perfil; e o selo
 * é o prêmio mais recente da pessoa, inclusive em grupo.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fileAsset, person, personProfile } from '../../src/lib/server/db/schema';
import { anoAtual } from '../../src/lib/shared/hall/regras';
import * as edicoesRoute from '../../src/routes/api/hall/premiacoes/+server';
import * as edicaoRoute from '../../src/routes/api/hall/premiacoes/[ano]/+server';
import * as publicarRoute from '../../src/routes/api/hall/premiacoes/[ano]/publicar/+server';
import * as rascunhoRoute from '../../src/routes/api/hall/premiacoes/[ano]/rascunho/+server';
import * as resultadosRoute from '../../src/routes/api/hall/resultados/+server';
import * as resultadoRoute from '../../src/routes/api/hall/resultados/[ano]/+server';
import * as meRoute from '../../src/routes/api/pessoas/me/+server';
import * as arquivoRoute from '../../src/routes/api/arquivos/[id]/+server';
import { montarCenarioHall, type CenarioHall } from './helpers/hall';

let c: CenarioHall;

beforeAll(async () => {
	c = await montarCenarioHall();
});

afterAll(async () => {
	await c.fechar();
});

const pessoa = (id: string) => ({ pessoaId: id });
const registro = (venceu: boolean, ...membros: unknown[]) => ({ nomeGrupo: null, venceu, membros });
const categoria = (nome: string, ...registros: unknown[]) => ({ nome, registros });

async function premiacao(ano: number, categorias: unknown[], publicada: boolean) {
	const t = c.tokens.conselheira;
	const params = { ano: String(ano) };
	expect(
		(
			await c.chamar(edicoesRoute, 'POST', '/api/hall/premiacoes', t, {
				ano,
				copiarAnterior: false
			})
		).status
	).toBe(201);
	expect(
		(
			await c.chamar(
				edicaoRoute,
				'PUT',
				`/api/hall/premiacoes/${ano}`,
				t,
				{ revisao: 0, categorias },
				params
			)
		).status
	).toBe(200);
	if (publicada) {
		expect(
			(
				await c.chamar(
					publicarRoute,
					'POST',
					`/api/hall/premiacoes/${ano}/publicar`,
					t,
					{ revisao: 1 },
					params
				)
			).status
		).toBe(200);
	}
}

const anos = (token: string) => c.chamar(resultadosRoute, 'GET', '/api/hall/resultados', token);
const resultado = (ano: number, token: string) =>
	c.chamar(resultadoRoute, 'GET', `/api/hall/resultados/${ano}`, token, undefined, {
		ano: String(ano)
	});
const premio = async (token: string) =>
	(await c.chamar(meRoute, 'GET', '/api/pessoas/me', token)).corpo.premio;

describe('resultados do Eagles Awards', () => {
	it('o rascunho não sai do servidor, nem para a líder', async () => {
		const ano = anoAtual() - 6;
		await premiacao(
			ano,
			[categoria('Mais animado', registro(true, pessoa(c.pessoas.membro)))],
			false
		);

		for (const token of [c.tokens.membro, c.tokens.lider]) {
			expect(await anos(token)).toEqual({ status: 200, corpo: { anos: [] } });
			expect(await resultado(ano, token)).toEqual({
				status: 404,
				corpo: { erro: 'Premiação não encontrada.' }
			});
		}
		expect(await premio(c.tokens.membro)).toBeNull();
	});

	it('publicada: os anos, os cards e os indicados', async () => {
		const ano = anoAtual() - 7;
		await premiacao(
			ano,
			[
				categoria(
					'Mais animado',
					registro(true, pessoa(c.pessoas.lider)),
					registro(false, pessoa(c.pessoas.membro))
				),
				categoria('Melhor amigo', {
					nomeGrupo: 'Dupla dinâmica',
					venceu: true,
					membros: [pessoa(c.pessoas.membro), { nome: 'Pedro Antigo' }]
				})
			],
			true
		);

		expect(await anos(c.tokens.membro)).toEqual({ status: 200, corpo: { anos: [ano] } });
		const r = await resultado(ano, c.tokens.membro);
		expect(r.status).toBe(200);
		expect(r.corpo).toMatchObject({ ano, situacao: 'publicada' });
		expect(r.corpo.categorias).toEqual([
			{
				nome: 'Mais animado',
				tituloTematico: '',
				revelarDireto: false,
				aguia: 'padrao',
				efeitoSom: 'fanfarra',
				registros: [
					{
						nomeGrupo: null,
						venceu: true,
						membros: [{ pessoaId: c.pessoas.lider, nome: 'Líder Ana', fotoId: null, fotoUrl: null }]
					},
					{
						nomeGrupo: null,
						venceu: false,
						membros: [
							{ pessoaId: c.pessoas.membro, nome: 'Membro João', fotoId: null, fotoUrl: null }
						]
					}
				]
			},
			{
				nome: 'Melhor amigo',
				tituloTematico: '',
				revelarDireto: false,
				aguia: 'padrao',
				efeitoSom: 'fanfarra',
				registros: [
					{
						nomeGrupo: 'Dupla dinâmica',
						venceu: true,
						membros: [
							{ pessoaId: c.pessoas.membro, nome: 'Membro João', fotoId: null, fotoUrl: null },
							{ pessoaId: null, nome: 'Pedro Antigo', fotoId: null, fotoUrl: null }
						]
					}
				]
			}
		]);
	});

	it('o visitante não vê os resultados', async () => {
		const negado = { status: 403, corpo: { erro: 'Você não tem acesso ao Hall da Fama.' } };
		expect(await anos(c.tokens.visitante)).toEqual(negado);
		expect(await resultado(anoAtual() - 7, c.tokens.visitante)).toEqual(negado);
	});

	it('a foto do menor só sai para quem pode vê-la', async () => {
		const ano = anoAtual() - 8;
		const [menor] = await c.ctx.db
			.insert(person)
			.values({
				teamId: c.ctx.teamId,
				fullName: 'Lucas Menor',
				birthDate: `${new Date().getFullYear() - 17}-01-01`
			})
			.returning({ id: person.id });
		const foto = `/api/arquivos/${crypto.randomUUID()}`;
		await c.ctx.db.insert(personProfile).values({ personId: menor!.id, photoUrl: foto });
		await premiacao(ano, [categoria('Revelação', registro(true, pessoa(menor!.id)))], true);

		const vencedor = async (token: string) =>
			(await resultado(ano, token)).corpo.categorias[0].registros[0].membros[0];
		expect(await vencedor(c.tokens.membro)).toEqual({
			pessoaId: menor!.id,
			nome: 'Lucas Menor',
			fotoId: null,
			fotoUrl: null
		});
		expect((await vencedor(c.tokens.lider)).fotoUrl).toBe(foto);
	});

	it('o selo é o prêmio mais recente e vai para cada pessoa do grupo', async () => {
		const a = anoAtual();
		await premiacao(
			a - 1,
			[categoria('Mais animado', registro(true, pessoa(c.pessoas.membro)))],
			true
		);
		await premiacao(
			a,
			[
				categoria(
					'Mais animado',
					registro(true, pessoa(c.pessoas.membro), pessoa(c.pessoas.conselheira))
				),
				categoria('Melhor amigo', registro(true, pessoa(c.pessoas.membro)))
			],
			true
		);

		expect(await premio(c.tokens.membro)).toEqual({ categoria: 'Mais animado', ano: a });
		expect(await premio(c.tokens.conselheira)).toEqual({ categoria: 'Mais animado', ano: a });

		expect(
			(
				await c.chamar(
					rascunhoRoute,
					'POST',
					`/api/hall/premiacoes/${a}/rascunho`,
					c.tokens.conselheira,
					{ revisao: 1 },
					{ ano: String(a) }
				)
			).status
		).toBe(200);
		expect(await premio(c.tokens.membro)).toEqual({ categoria: 'Mais animado', ano: a - 1 });
		expect(await premio(c.tokens.conselheira)).toBeNull();
	});

	it('o membro vê a foto do nome digitado na premiação publicada e abre o arquivo; o visitante não', async () => {
		const ano = anoAtual() - 9;
		const [foto] = await c.ctx.db
			.insert(fileAsset)
			.values({
				teamId: c.ctx.teamId,
				scope: 'award_foto',
				filename: 'foto.jpg',
				mimeType: 'image/jpeg',
				sizeBytes: 4,
				dataBase64: 'AAAA',
				uploadedByPersonId: c.pessoas.conselheira
			})
			.returning({ id: fileAsset.id });
		const f1 = foto!.id;
		await premiacao(
			ano,
			[categoria('Revelação', registro(true, { nome: 'Beltrano', fotoId: f1 }))],
			true
		);

		const { corpo } = await resultado(ano, c.tokens.membro);
		expect(corpo.categorias[0].registros[0].membros).toEqual([
			{ pessoaId: null, nome: 'Beltrano', fotoId: f1, fotoUrl: `/api/arquivos/${f1}` }
		]);
		const abrirFoto = (token: string) =>
			c.chamar(arquivoRoute, 'GET', `/api/arquivos/${f1}`, token, undefined, { id: f1 });
		expect((await abrirFoto(c.tokens.membro)).status).toBe(200);
		expect((await abrirFoto(c.tokens.visitante)).status).toBe(403);
	});
});
