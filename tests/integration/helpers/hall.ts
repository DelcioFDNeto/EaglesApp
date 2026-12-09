/**
 * Cenário comum dos testes do Hall da Fama: PGlite migrado e quatro pessoas —
 * líder e conselheira com escopo global, membro e visitante com escopo "self".
 */
import sharp from 'sharp';
import { criarBancoDeTeste, type BancoDeTeste } from './banco';
import { criarPessoaComPapel, req } from './financeiro';
import { setTestDatabase } from '../../../src/lib/server/db';
import { resetEnvCache } from '../../../src/lib/server/env';
import * as arquivosRoute from '../../../src/routes/api/arquivos/+server';

type Rota = Record<string, (evento: any) => Promise<Response>>;

export type CenarioHall = {
	ctx: BancoDeTeste;
	pessoas: { lider: string; conselheira: string; membro: string; visitante: string };
	tokens: { lider: string; conselheira: string; membro: string; visitante: string };
	chamar: (
		rota: Rota,
		metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
		caminho: string,
		token: string,
		corpo?: unknown,
		params?: Record<string, string>
	) => Promise<{ status: number; corpo: any }>;
	enviarImagem: (
		token: string,
		scope: 'trofeu_arte' | 'trofeu_foto',
		largura?: number,
		altura?: number
	) => Promise<{ status: number; id: string | null }>;
	fechar: () => Promise<void>;
};

export async function montarCenarioHall(): Promise<CenarioHall> {
	process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
	process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
	process.env.NODE_ENV = 'test';
	resetEnvCache();

	const ctx = await criarBancoDeTeste();
	setTestDatabase(ctx.db);

	const lider = await criarPessoaComPapel(ctx, 'Líder Ana', 'ana@eagles.test', 'lider');
	const conselheira = await criarPessoaComPapel(
		ctx,
		'Conselheira Marina',
		'marina@eagles.test',
		'conselheiro'
	);
	const membro = await criarPessoaComPapel(
		ctx,
		'Membro João',
		'joao@eagles.test',
		'membro',
		'self'
	);
	const visitante = await criarPessoaComPapel(
		ctx,
		'Visitante Bia',
		'bia@eagles.test',
		'visitante',
		'self'
	);

	const chamar: CenarioHall['chamar'] = async (
		rota,
		metodo,
		caminho,
		token,
		corpo,
		params = {}
	) => {
		const res = await rota[metodo]!({
			request: req(metodo, caminho, token, corpo),
			url: new URL(`https://app.eagles.test${caminho}`),
			params,
			locals: {}
		});
		// Num arquivo binário (o GET de uma imagem) não há corpo JSON para ler.
		const ehJson = res.headers.get('content-type')?.includes('application/json') ?? false;
		return { status: res.status, corpo: ehJson ? await res.json() : null };
	};

	const enviarImagem: CenarioHall['enviarImagem'] = async (
		token,
		scope,
		largura = 2400,
		altura = 1600
	) => {
		const png = await sharp({
			create: {
				width: largura,
				height: altura,
				channels: 3,
				background: { r: 242, g: 193, b: 78 }
			}
		})
			.png()
			.toBuffer();
		const r = await chamar(arquivosRoute, 'POST', '/api/arquivos', token, {
			scope,
			filename: 'imagem.png',
			dataBase64: png.toString('base64')
		});
		return { status: r.status, id: r.corpo?.arquivo?.id ?? null };
	};

	return {
		ctx,
		pessoas: {
			lider: lider.id,
			conselheira: conselheira.id,
			membro: membro.id,
			visitante: visitante.id
		},
		tokens: {
			lider: lider.token,
			conselheira: conselheira.token,
			membro: membro.token,
			visitante: visitante.token
		},
		chamar,
		enviarImagem,
		fechar: async () => {
			setTestDatabase(null);
			await ctx.fechar();
		}
	};
}
