import { statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
	ASSETS_TEMA_STAR_WARS,
	CONFIG_VISUAL_PADRAO,
	PRESETS_VISUAIS,
	aplicarPresetVisual,
	configVisualHallSchema,
	estiloCssDoHall,
	hexParaRgb,
	misturarHex,
	nomeDoTemaVisual,
	normalizarConfigVisual,
	resolverPerfilGrafico,
	resolverVisualEdicao,
	variaveisCssDoHall
} from '../../src/lib/shared/hall/visual';
import { bloqueioDaEtapa, concluirSuspense } from '../../src/lib/hall/cerimonia/controle';
import { montarSequencia } from '../../src/lib/hall/cerimonia/sequencia';

describe('Estúdio Visual do Hall da Fama e Eagles Awards', () => {
	it('valida e normaliza entradas parciais ou antigas sem perder nenhum campo', () => {
		const norm = normalizarConfigVisual({
			preset: 'personalizado',
			cores: { destaque: '#ABCDEF' },
			tempos: { suspenseMs: 5200 }
		});
		expect(norm.cores.destaque).toBe('#abcdef');
		expect(norm.cores.fundoPrimario).toBe(CONFIG_VISUAL_PADRAO.cores.fundoPrimario);
		expect(norm.tempos.suspenseMs).toBe(5200);
		expect(norm.efeitos3d.modo).toBe('completo');
		expect(norm.efeitos3d.exibicaoTrofeus).toBe('vitrine');

		const individual = normalizarConfigVisual({
			efeitos3d: { exibicaoTrofeus: 'individual-3d' }
		});
		expect(individual.efeitos3d.exibicaoTrofeus).toBe('individual-3d');

		// Entrada inválida cai com segurança no padrão
		const invalida = normalizarConfigVisual({ cores: { destaque: 'nao-e-cor' } });
		expect(invalida).toEqual(CONFIG_VISUAL_PADRAO);
	});

	it('todos os presets prontos são válidos no esquema Zod e aplicáveis preservando tempos', () => {
		for (const p of PRESETS_VISUAIS) {
			const res = configVisualHallSchema.safeParse(p.config);
			expect(res.success, p.id).toBe(true);
		}
		const custom = normalizarConfigVisual({
			tempos: { suspenseMs: 6000, velocidadeGeral: 1.5 },
			efeitos3d: { qualidade: 'equilibrado', exibicaoTrofeus: 'individual-3d' }
		});
		const aurora = aplicarPresetVisual('aurora-celestial', custom, true);
		expect(aurora.preset).toBe('aurora-celestial');
		expect(aurora.cores.acento).toBe('#63d2ff');
		expect(aurora.tempos.suspenseMs).toBe(6000);
		expect(aurora.tempos.velocidadeGeral).toBe(1.5);
		expect(aurora.efeitos3d.qualidade).toBe('equilibrado');
		expect(aurora.efeitos3d.exibicaoTrofeus).toBe('individual-3d');
	});

	it('calcula cores e gera todas as variáveis CSS reativas do Hall e da Cerimônia', () => {
		expect(hexParaRgb('#f2c14e')).toEqual([242, 193, 78]);
		expect(misturarHex('#000000', '#ffffff', 0.5)).toBe('#808080');

		const vars = variaveisCssDoHall(CONFIG_VISUAL_PADRAO);
		expect(vars['--hall-ouro']).toBe('#f2c14e');
		expect(vars['--hall-ouro-rgb']).toBe('242, 193, 78');
		expect(vars['--hall-dur-cortina']).toBe('1800ms');
		expect(vars['--hall-dur-suspense']).toBe('3800ms');

		const css = estiloCssDoHall(CONFIG_VISUAL_PADRAO);
		expect(css).toContain('--hall-fundo-1: #120508');
		expect(css).toContain('--hall-ease:');
	});

	it('adapta o perfil gráfico à capacidade do dispositivo no modo automático', () => {
		expect(resolverPerfilGrafico('auto', { nucleos: 2, memoriaGb: 2, mobile: true }).tier).toBe(
			'leve'
		);
		expect(resolverPerfilGrafico('auto', { nucleos: 4, memoriaGb: 4, mobile: true }).tier).toBe(
			'equilibrado'
		);
		expect(resolverPerfilGrafico('auto', { nucleos: 8, memoriaGb: 16, mobile: false }).tier).toBe(
			'ultra'
		);
		expect(resolverPerfilGrafico('auto', { nucleos: 12, economiaDados: true }).tier).toBe('leve');
		expect(resolverPerfilGrafico('ultra', { nucleos: 2, mobile: true }).tier).toBe('ultra');
	});

	it('controle da cerimônia respeita tempos customizados e velocidade geral', () => {
		const tempos = {
			suspenseMs: 5000,
			vencedorMs: 2400,
			indicadosMs: 1000,
			intervaloIndicadoMs: 300,
			velocidadeGeral: 2.0
		};
		// Suspense de 5000ms em 2x → 2500ms
		expect(bloqueioDaEtapa({ tipo: 'suspense', indice: 0 }, 1000, false, { tempos })).toBe(3500);
		// 4 indicados: 1000 + (4-2)*300 = 1600ms em 2x → 800ms
		expect(
			bloqueioDaEtapa({ tipo: 'indicados', indice: 0 }, 1000, false, { itens: 4, tempos })
		).toBe(1800);

		const seq = montarSequencia({ temTrofeus: false, categorias: [{ registros: 2 }] });
		const idxSuspense = seq.findIndex((e) => e.tipo === 'suspense');
		const pos = concluirSuspense(
			seq,
			{ indice: idxSuspense, bloqueadoAte: 0 },
			1000,
			false,
			tempos
		);
		// Vencedor de 2400ms em 2x → 1200ms
		expect(pos.bloqueadoAte).toBe(2200);
	});

	it('template Star Wars ativa cenário galáctico, hiperespaço e todos os assets WebP existem no disco', async () => {
		const sw = aplicarPresetVisual('star-wars', CONFIG_VISUAL_PADRAO, false);
		expect(sw.preset).toBe('star-wars');
		expect(sw.efeitos3d.cenarioTema).toBe('star-wars');
		expect(sw.efeitos3d.usarAssetsTematicos).toBe(true);
		expect(sw.efeitos3d.sabresCruzados).toBe(true);
		expect(sw.particulas.estilo).toBe('hiperespaco');
		expect(sw.cores.destaque).toBe('#ffd447');
		expect(sw.cores.acento).toBe('#ff334b');
		expect(sw.efeitos3d.formatoFotoCard).toBe('inteira');
		expect(sw.introducao.ativa).toBe(true);
		expect(sw.introducao.mostrarCategorias).toBe(true);
		expect(sw.introducao.estilo).toBe('crawl-star-wars');

		// Preserva a história personalizada da equipe ao trocar de tema
		const comHistoria = normalizarConfigVisual({
			introducao: {
				ativa: true,
				tituloHistoria: 'A GRANDE NOITE',
				historia: 'Texto exclusivo escrito pela equipe.'
			}
		});
		const trocado = aplicarPresetVisual('star-wars', comHistoria, true);
		expect(trocado.introducao.historia).toBe('Texto exclusivo escrito pela equipe.');
		expect(trocado.introducao.tituloHistoria).toBe('A GRANDE NOITE');
		expect(trocado.introducao.estilo).toBe('crawl-star-wars');

		for (const [chave, caminho] of Object.entries(ASSETS_TEMA_STAR_WARS)) {
			const arq = join('static', caminho);
			expect(statSync(arq).size, chave).toBeGreaterThan(500);
			const meta = await sharp(arq).metadata();
			expect(meta.format, chave).toBe('webp');
		}
	});

	it('textos da noite: padrões, limites e configuração antiga sem o grupo', () => {
		expect(CONFIG_VISUAL_PADRAO.encerramento).toEqual({
			despedida: 'Fim da premiação',
			mensagem: '',
			rodape: '',
			creditos: true
		});
		expect(normalizarConfigVisual({ tempos: { suspenseMs: 5200 } }).encerramento).toEqual(
			CONFIG_VISUAL_PADRAO.encerramento
		);
		const parcial = normalizarConfigVisual({
			encerramento: { despedida: '  Até a próxima temporada ', creditos: false }
		});
		expect(parcial.encerramento).toEqual({
			despedida: 'Até a próxima temporada',
			mensagem: '',
			rodape: '',
			creditos: false
		});
		for (const [campo, tamanho] of [
			['despedida', 61],
			['mensagem', 201],
			['rodape', 81]
		] as const) {
			expect(
				configVisualHallSchema.safeParse({ encerramento: { [campo]: 'x'.repeat(tamanho) } })
					.success,
				campo
			).toBe(false);
		}
	});

	it('trocar de tema mantém os textos da noite, mesmo sem preservar os tempos', () => {
		const atual = normalizarConfigVisual({
			encerramento: {
				despedida: 'Até a próxima temporada',
				mensagem: 'Obrigado por esta noite',
				rodape: 'Edição de testes',
				creditos: false
			}
		});
		for (const preservar of [true, false]) {
			expect(
				aplicarPresetVisual('star-wars', atual, preservar).encerramento,
				String(preservar)
			).toEqual(atual.encerramento);
		}
	});

	it('tema por edição prevalece sobre o global e expõe nome legível', () => {
		const globalAurora = aplicarPresetVisual('aurora-celestial');
		const edicaoStarWars = aplicarPresetVisual('star-wars');

		expect(resolverVisualEdicao(edicaoStarWars, globalAurora)).toBe(edicaoStarWars);
		expect(resolverVisualEdicao(null, globalAurora)).toBe(globalAurora);
		expect(resolverVisualEdicao(undefined, globalAurora)).toBe(globalAurora);

		expect(nomeDoTemaVisual(edicaoStarWars)).toBe('Star Wars · Galáxia');
		expect(nomeDoTemaVisual(globalAurora)).toBe('Aurora Celestial');
		const swCustom = structuredClone(edicaoStarWars);
		swCustom.preset = 'personalizado';
		expect(nomeDoTemaVisual(swCustom)).toBe('Star Wars (personalizado)');
		const outroCustom = structuredClone(globalAurora);
		outroCustom.preset = 'personalizado';
		expect(nomeDoTemaVisual(outroCustom)).toBe('Personalizado');
	});
});
