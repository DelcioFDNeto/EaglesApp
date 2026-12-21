/**
 * API do Estúdio Visual do Hall da Fama e Eagles Awards (`GET/PUT /api/hall/visual`).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anoAtual } from '../../src/lib/shared/hall/regras';
import { CONFIG_VISUAL_PADRAO, aplicarPresetVisual } from '../../src/lib/shared/hall/visual';
import * as edicoesRoute from '../../src/routes/api/hall/premiacoes/+server';
import * as edicaoRoute from '../../src/routes/api/hall/premiacoes/[ano]/+server';
import * as publicarRoute from '../../src/routes/api/hall/premiacoes/[ano]/publicar/+server';
import * as resultadoRoute from '../../src/routes/api/hall/resultados/[ano]/+server';
import * as trofeusRoute from '../../src/routes/api/hall/trofeus/+server';
import * as visualRoute from '../../src/routes/api/hall/visual/+server';
import { montarCenarioHall, type CenarioHall } from './helpers/hall';

let c: CenarioHall;

beforeAll(async () => {
	c = await montarCenarioHall();
});

afterAll(async () => {
	await c.fechar();
});

const ler = (token: string, ano?: number) =>
	c.chamar(visualRoute, 'GET', ano ? `/api/hall/visual?ano=${ano}` : '/api/hall/visual', token);
const salvar = (token: string, corpo: unknown, ano?: number) =>
	c.chamar(
		visualRoute,
		'PUT',
		ano ? `/api/hall/visual?ano=${ano}` : '/api/hall/visual',
		token,
		corpo
	);
const removerTemaAno = (token: string, ano: number) =>
	c.chamar(visualRoute, 'DELETE', `/api/hall/visual?ano=${ano}`, token);

describe('API do Estúdio Visual (/api/hall/visual)', () => {
	it('devolve o padrão inicial para quem tem hall.view e recusa visitante', async () => {
		const resMembro = await ler(c.tokens.membro);
		expect(resMembro.status).toBe(200);
		expect(resMembro.corpo.podeGerenciar).toBe(false);
		expect(resMembro.corpo.visual).toEqual(CONFIG_VISUAL_PADRAO);

		const resVisitante = await ler(c.tokens.visitante);
		expect(resVisitante.status).toBe(403);
	});

	it('membro não pode salvar para a equipe; liderança salva e persiste no banco', async () => {
		const aurora = aplicarPresetVisual('aurora-celestial');
		aurora.tempos.suspenseMs = 4600;
		aurora.luzes.holofotes = 1.9;

		const negado = await salvar(c.tokens.membro, aurora);
		expect(negado.status).toBe(403);

		const salvo = await salvar(c.tokens.conselheira, aurora);
		expect(salvo.status).toBe(200);
		expect(salvo.corpo.visual.preset).toBe('aurora-celestial');
		expect(salvo.corpo.visual.tempos.suspenseMs).toBe(4600);
		expect(salvo.corpo.visual.luzes.holofotes).toBe(1.9);

		// Membro passa a ler o novo visual salvo pela equipe
		const depois = await ler(c.tokens.membro);
		expect(depois.status).toBe(200);
		expect(depois.corpo.visual.preset).toBe('aurora-celestial');
		expect(depois.corpo.visual.tempos.suspenseMs).toBe(4600);
	});

	it('rejeita payload inválido com 400', async () => {
		const invalido = await salvar(c.tokens.conselheira, {
			cores: { destaque: 'vermelho' },
			tempos: { suspenseMs: 999999 }
		});
		expect(invalido.status).toBe(400);
	});

	it('os textos da noite salvos pela liderança voltam na leitura; texto longo demais dá 400', async () => {
		const cfg = structuredClone(CONFIG_VISUAL_PADRAO);
		cfg.encerramento = {
			despedida: 'Até a próxima temporada',
			mensagem: 'Obrigado por esta noite',
			rodape: 'Edição de testes',
			creditos: false
		};
		expect((await salvar(c.tokens.conselheira, cfg)).status).toBe(200);
		expect((await ler(c.tokens.membro)).corpo.visual.encerramento).toEqual(cfg.encerramento);
		const longo = await salvar(c.tokens.conselheira, {
			...cfg,
			encerramento: { despedida: 'x'.repeat(61) }
		});
		expect(longo.status).toBe(400);
	});

	it('tema visual por edição fica isolado do Estúdio 3D global e de outros anos', async () => {
		const anoStarWars = anoAtual();
		const anoOutro = anoAtual() - 1;
		const anoRascunho = anoAtual() - 2;

		const criarPublicada = async (ano: number) => {
			expect(
				(
					await c.chamar(edicoesRoute, 'POST', '/api/hall/premiacoes', c.tokens.conselheira, {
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
						c.tokens.conselheira,
						{
							revisao: 0,
							categorias: [
								{
									nome: 'Destaque',
									registros: [{ nomeGrupo: null, venceu: true, membros: [{ nome: 'Alice' }] }]
								}
							]
						},
						{ ano: String(ano) }
					)
				).status
			).toBe(200);
			expect(
				(
					await c.chamar(
						publicarRoute,
						'POST',
						`/api/hall/premiacoes/${ano}/publicar`,
						c.tokens.conselheira,
						{ revisao: 1 },
						{ ano: String(ano) }
					)
				).status
			).toBe(200);
		};

		await criarPublicada(anoStarWars);
		await criarPublicada(anoOutro);
		expect(
			(
				await c.chamar(edicoesRoute, 'POST', '/api/hall/premiacoes', c.tokens.conselheira, {
					ano: anoRascunho,
					copiarAnterior: false
				})
			).status
		).toBe(201);

		// Define o tema global como Aurora Celestial e fixa Star Wars somente em anoStarWars.
		const aurora = aplicarPresetVisual('aurora-celestial');
		const starWars = aplicarPresetVisual('star-wars');
		expect((await salvar(c.tokens.conselheira, aurora)).status).toBe(200);
		expect((await salvar(c.tokens.membro, starWars, anoStarWars)).status).toBe(403);
		const salvoEdicao = await salvar(c.tokens.conselheira, starWars, anoStarWars);
		expect(salvoEdicao.status).toBe(200);
		expect(salvoEdicao.corpo).toMatchObject({ ano: anoStarWars, fixo: true });
		expect(salvoEdicao.corpo.visual.preset).toBe('star-wars');

		// O tema global continua intacto em Aurora Celestial.
		expect((await ler(c.tokens.membro)).corpo.visual.preset).toBe('aurora-celestial');

		// Trocar o tema global para Esmeralda Real NÃO altera anoStarWars, mas atualiza anoOutro (sem tema fixo).
		const esmeralda = aplicarPresetVisual('esmeralda-real');
		expect((await salvar(c.tokens.conselheira, esmeralda)).status).toBe(200);

		const resSw = await ler(c.tokens.membro, anoStarWars);
		expect(resSw.status).toBe(200);
		expect(resSw.corpo.fixo).toBe(true);
		expect(resSw.corpo.visual.preset).toBe('star-wars');
		expect(resSw.corpo.visualGlobal.preset).toBe('esmeralda-real');

		const resOutro = await ler(c.tokens.membro, anoOutro);
		expect(resOutro.status).toBe(200);
		expect(resOutro.corpo.fixo).toBe(false);
		expect(resOutro.corpo.visualEdicao).toBeNull();
		expect(resOutro.corpo.visual.preset).toBe('esmeralda-real');

		// Resultados e gestão carregam o visual da edição diretamente no payload da edição.
		const resultadoSw = await c.chamar(
			resultadoRoute,
			'GET',
			`/api/hall/resultados/${anoStarWars}`,
			c.tokens.membro,
			undefined,
			{ ano: String(anoStarWars) }
		);
		expect(resultadoSw.status).toBe(200);
		expect(resultadoSw.corpo.visual?.preset).toBe('star-wars');

		const resultadoOutro = await c.chamar(
			resultadoRoute,
			'GET',
			`/api/hall/resultados/${anoOutro}`,
			c.tokens.membro,
			undefined,
			{ ano: String(anoOutro) }
		);
		expect(resultadoOutro.status).toBe(200);
		expect(resultadoOutro.corpo.visual).toBeNull();

		// A listagem de premiações informa o selo de tema apenas nas edições com tema próprio.
		const lista = await c.chamar(
			edicoesRoute,
			'GET',
			'/api/hall/premiacoes',
			c.tokens.conselheira
		);
		expect(lista.status).toBe(200);
		const itemSw = lista.corpo.edicoes.find((e: { ano: number }) => e.ano === anoStarWars);
		const itemOutro = lista.corpo.edicoes.find((e: { ano: number }) => e.ano === anoOutro);
		expect(itemSw?.tema?.preset).toBe('star-wars');
		expect(itemSw?.tema?.nome).toBe('Star Wars · Galáxia');
		expect(itemOutro?.tema).toBeUndefined();

		// Rascunho não vaza para membro pelo endpoint de visual por ano, mas liderança acessa.
		expect((await ler(c.tokens.membro, anoRascunho)).status).toBe(404);
		expect((await ler(c.tokens.conselheira, anoRascunho)).status).toBe(200);

		// Ano inexistente e ano inválido respondem 404 e 400.
		expect((await ler(c.tokens.conselheira, anoAtual() - 25)).status).toBe(404);
		expect((await c.chamar(visualRoute, 'GET', '/api/hall/visual?ano=abc', c.tokens.membro)).status).toBe(
			400
		);

		// Remover o tema exclusivo faz anoStarWars voltar a herdar o padrão global (Esmeralda Real).
		expect((await removerTemaAno(c.tokens.membro, anoStarWars)).status).toBe(403);
		const removido = await removerTemaAno(c.tokens.conselheira, anoStarWars);
		expect(removido.status).toBe(200);
		expect(removido.corpo.fixo).toBe(false);
		expect(removido.corpo.visual.preset).toBe('esmeralda-real');
		expect((await ler(c.tokens.membro, anoStarWars)).corpo.fixo).toBe(false);
	});

	it('troféus por ano: cada ano pode fixar tema próprio ou aderir ao global sem afetar outros anos', async () => {
		const anoFixo = anoAtual();
		const anoGlobal = anoAtual() - 1;

		const lerTrofeusAno = (token: string, ano?: number) =>
			c.chamar(
				visualRoute,
				'GET',
				ano ? `/api/hall/visual?escopo=trofeus&ano=${ano}` : '/api/hall/visual?escopo=trofeus',
				token
			);
		const salvarTrofeusAno = (token: string, ano: number, corpo: unknown) =>
			c.chamar(visualRoute, 'PUT', `/api/hall/visual?escopo=trofeus&ano=${ano}`, token, corpo);
		const limparTrofeusAno = (token: string, ano: number) =>
			c.chamar(visualRoute, 'DELETE', `/api/hall/visual?escopo=trofeus&ano=${ano}`, token);

		// Define global como Fogo Fênix e fixa Star Wars somente nos troféus de anoFixo.
		const fenix = aplicarPresetVisual('fogo-fenix');
		const sw = aplicarPresetVisual('star-wars');
		expect((await salvar(c.tokens.conselheira, fenix)).status).toBe(200);
		expect((await salvarTrofeusAno(c.tokens.membro, anoFixo, sw)).status).toBe(403);

		const salvo = await salvarTrofeusAno(c.tokens.conselheira, anoFixo, sw);
		expect(salvo.status).toBe(200);
		expect(salvo.corpo).toMatchObject({ escopo: 'trofeus', ano: anoFixo, fixo: true });
		expect(salvo.corpo.visual.preset).toBe('star-wars');

		// O global continua Fogo Fênix; anoGlobal adere ao global e anoFixo mantém Star Wars.
		expect((await ler(c.tokens.membro)).corpo.visual.preset).toBe('fogo-fenix');
		const resFixo = await lerTrofeusAno(c.tokens.membro, anoFixo);
		expect(resFixo.status).toBe(200);
		expect(resFixo.corpo.fixo).toBe(true);
		expect(resFixo.corpo.visual.preset).toBe('star-wars');

		const resGlobal = await lerTrofeusAno(c.tokens.membro, anoGlobal);
		expect(resGlobal.status).toBe(200);
		expect(resGlobal.corpo.fixo).toBe(false);
		expect(resGlobal.corpo.visualAno).toBeNull();
		expect(resGlobal.corpo.visual.preset).toBe('fogo-fenix');

		// GET /api/hall/trofeus entrega o mapa visuaisPorAno junto da estante.
		const estante = await c.chamar(trofeusRoute, 'GET', '/api/hall/trofeus', c.tokens.membro);
		expect(estante.status).toBe(200);
		expect(estante.corpo.visuaisPorAno[String(anoFixo)]?.preset).toBe('star-wars');
		expect(estante.corpo.visuaisPorAno[String(anoGlobal)]).toBeUndefined();

		// Alterar o global para Aurora Celestial não mexe em anoFixo, mas atualiza anoGlobal.
		const aurora = aplicarPresetVisual('aurora-celestial');
		expect((await salvar(c.tokens.conselheira, aurora)).status).toBe(200);
		expect((await lerTrofeusAno(c.tokens.membro, anoFixo)).corpo.visual.preset).toBe('star-wars');
		expect((await lerTrofeusAno(c.tokens.membro, anoGlobal)).corpo.visual.preset).toBe(
			'aurora-celestial'
		);

		// Aderir ao global remove o tema próprio de anoFixo.
		expect((await limparTrofeusAno(c.tokens.membro, anoFixo)).status).toBe(403);
		const limpo = await limparTrofeusAno(c.tokens.conselheira, anoFixo);
		expect(limpo.status).toBe(200);
		expect(limpo.corpo.fixo).toBe(false);
		expect(limpo.corpo.visual.preset).toBe('aurora-celestial');

		const mapaDepois = await lerTrofeusAno(c.tokens.membro);
		expect(mapaDepois.status).toBe(200);
		expect(mapaDepois.corpo.visuaisPorAno[String(anoFixo)]).toBeUndefined();
	});
});
