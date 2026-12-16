/**
 * API do Estúdio Visual do Hall da Fama e Eagles Awards (`GET/PUT /api/hall/visual`).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONFIG_VISUAL_PADRAO, aplicarPresetVisual } from '../../src/lib/shared/hall/visual';
import * as visualRoute from '../../src/routes/api/hall/visual/+server';
import { montarCenarioHall, type CenarioHall } from './helpers/hall';

let c: CenarioHall;

beforeAll(async () => {
	c = await montarCenarioHall();
});

afterAll(async () => {
	await c.fechar();
});

const ler = (token: string) => c.chamar(visualRoute, 'GET', '/api/hall/visual', token);
const salvar = (token: string, corpo: unknown) =>
	c.chamar(visualRoute, 'PUT', '/api/hall/visual', token, corpo);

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
});
