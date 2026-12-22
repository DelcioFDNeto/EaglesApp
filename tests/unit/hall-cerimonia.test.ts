import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	AGUIAS_AWARDS,
	MAX_BYTES_AUDIO_AWARD,
	chaveAudioCustom,
	ehEfeitoSomCustom,
	idDoAudioCustom,
	miniaturaDaAguia,
	normalizarEfeitoSom,
	pulsoDoTipoAudio
} from '../../src/lib/shared/hall/aguias-awards';
import { MAX_BYTES, validarArquivo } from '../../src/lib/server/arquivos/validacao';
import {
	DUCK_ESPERA_MS,
	FATOR_DUCKING_TRILHA,
	VOLUME_TRILHA_PADRAO,
	criarSomCerimonia
} from '../../src/lib/hall/cerimonia/som';
import {
	aplicarComando,
	bloqueioDaEtapa,
	comandoDaTecla,
	concluirSuspense,
	reacaoDaTecla,
	TOQUE_CALMO_MS
} from '../../src/lib/hall/cerimonia/controle';
import {
	ajustarPalco,
	arranjoDosIndicados,
	arranjoDosVencedores,
	colunasDaGrade
} from '../../src/lib/hall/cerimonia/palco';
import {
	anuncioDaCategoria,
	anuncioDoEncerramento,
	anuncioDoTrofeu,
	despedidaDaNoite,
	mostraRodape
} from '../../src/lib/hall/cerimonia/textos';
import {
	creditosDaEdicao,
	duracaoDaRolagemMs,
	fogosDoEncerramento,
	taxaDaRolagem
} from '../../src/lib/hall/cerimonia/encerramento';
import type { CategoriaApi, RegistroApi } from '../../src/lib/shared/hall/tipos';
import { prepararImagens } from '../../src/lib/hall/cerimonia/preparar';
import {
	avancarExplosoes,
	avancarPoeira,
	criarExplosao,
	criarPoeiraInicial
} from '../../src/lib/hall/cerimonia/particulas';
import { calcularTilt3D } from '../../src/lib/hall/efeitos';
import { medidasDoRetrato } from '../../src/lib/hall/retrato';
import { LIMITE_MEMBROS } from '../../src/lib/shared/hall/regras';
import {
	MODELOS_EXCLUSIVOS,
	ehFormaExclusiva,
	modeloExclusivoDaForma
} from '../../src/lib/shared/hall/colecao';
import { trofeuEntrada } from '../../src/lib/shared/hall/esquemas';
import {
	indiceAnterior,
	montarSequencia,
	rotuloDoAvanco
} from '../../src/lib/hall/cerimonia/sequencia';

const cats = (...n: number[]) => n.map((registros) => ({ registros }));

describe('sequência', () => {
	it('abre, mostra os troféus do ano e percorre cada categoria', () => {
		expect(montarSequencia({ temTrofeus: true, categorias: cats(3, 1) })).toEqual([
			{ tipo: 'abertura' },
			{ tipo: 'trofeus' },
			{ tipo: 'categoria', indice: 0 },
			{ tipo: 'indicados', indice: 0 },
			{ tipo: 'suspense', indice: 0 },
			{ tipo: 'vencedor', indice: 0 },
			{ tipo: 'categoria', indice: 1 },
			{ tipo: 'suspense', indice: 1 },
			{ tipo: 'vencedor', indice: 1 },
			{ tipo: 'encerramento' }
		]);
	});
	it('ano sem troféu pula o palco dos troféus', () => {
		const seq = montarSequencia({ temTrofeus: false, categorias: cats(2) });
		expect(seq.some((e) => e.tipo === 'trofeus')).toBe(false);
	});
	it('categoria sem registros (ensaio) também pula os indicados', () => {
		expect(montarSequencia({ temTrofeus: false, categorias: cats(0) }).map((e) => e.tipo)).toEqual([
			'abertura',
			'categoria',
			'suspense',
			'vencedor',
			'encerramento'
		]);
	});
	it('começar por uma categoria pula a abertura e os troféus', () => {
		expect(montarSequencia({ temTrofeus: true, categorias: cats(3, 2), aPartirDe: 1 })).toEqual([
			{ tipo: 'categoria', indice: 1 },
			{ tipo: 'indicados', indice: 1 },
			{ tipo: 'suspense', indice: 1 },
			{ tipo: 'vencedor', indice: 1 },
			{ tipo: 'encerramento' }
		]);
	});
	it('voltar não repete o suspense', () => {
		const seq = montarSequencia({ temTrofeus: false, categorias: cats(3) });
		const vencedor = seq.findIndex((e) => e.tipo === 'vencedor');
		expect(seq[indiceAnterior(seq, vencedor)]).toEqual({ tipo: 'indicados', indice: 0 });
		expect(indiceAnterior(seq, 0)).toBe(0);
	});
	it('categoria "Direto" pula os indicados, mesmo com vários registros', () => {
		const seq = montarSequencia({
			temTrofeus: false,
			categorias: [{ registros: 3, direto: true }, { registros: 2 }]
		});
		expect(seq).toEqual([
			{ tipo: 'abertura' },
			{ tipo: 'categoria', indice: 0 },
			{ tipo: 'suspense', indice: 0 },
			{ tipo: 'vencedor', indice: 0 },
			{ tipo: 'categoria', indice: 1 },
			{ tipo: 'indicados', indice: 1 },
			{ tipo: 'suspense', indice: 1 },
			{ tipo: 'vencedor', indice: 1 },
			{ tipo: 'encerramento' }
		]);
		expect(rotuloDoAvanco(seq, 1)).toBe('Revelar vencedor');
	});
	it('o botão de avançar diz o que vem a seguir', () => {
		const seq = montarSequencia({ temTrofeus: true, categorias: cats(3, 1) });
		expect(seq.map((_, i) => rotuloDoAvanco(seq, i))).toEqual([
			'Abrir a cortina',
			'Primeira categoria',
			'Mostrar indicados',
			'Revelar vencedor',
			'Revelando…',
			'Próxima categoria',
			'Revelar vencedor',
			'Revelando…',
			'Encerrar',
			null
		]);
	});
	it('inclui introdução narrativa, troféus e anúncio geral de categorias nesta ordem quando ativados', () => {
		const seq = montarSequencia({
			temTrofeus: true,
			temIntroducao: true,
			mostrarCategorias: true,
			categorias: cats(2, 1)
		});
		expect(seq.map((e) => e.tipo)).toEqual([
			'abertura',
			'introducao',
			'trofeus',
			'categorias',
			'categoria',
			'indicados',
			'suspense',
			'vencedor',
			'categoria',
			'suspense',
			'vencedor',
			'encerramento'
		]);
		expect(rotuloDoAvanco(seq, 0)).toBe('Abrir a cortina');
		expect(rotuloDoAvanco(seq, 1)).toBe('Troféus do ano');
		expect(rotuloDoAvanco(seq, 2)).toBe('Ver categorias');
		expect(rotuloDoAvanco(seq, 3)).toBe('Primeira categoria');
		// Sem troféus, a introdução leva direto para as categorias da noite
		const semTrofeus = montarSequencia({
			temTrofeus: false,
			temIntroducao: true,
			mostrarCategorias: true,
			categorias: cats(2)
		});
		expect(semTrofeus.slice(0, 4).map((e) => e.tipo)).toEqual([
			'abertura',
			'introducao',
			'categorias',
			'categoria'
		]);
		expect(rotuloDoAvanco(semTrofeus, 1)).toBe('Ver categorias');
		// Começando por uma categoria pula abertura, introdução, troféus e anúncio de categorias
		const parcial = montarSequencia({
			temTrofeus: true,
			temIntroducao: true,
			mostrarCategorias: true,
			categorias: cats(2, 1),
			aPartirDe: 1
		});
		expect(parcial.map((e) => e.tipo)).toEqual([
			'categoria',
			'suspense',
			'vencedor',
			'encerramento'
		]);
	});

	it('com os créditos ligados, eles vêm depois do encerramento, que passa a dizer "Ver créditos"', () => {
		const seq = montarSequencia({ temTrofeus: false, temCreditos: true, categorias: cats(2) });
		expect(seq.slice(-2)).toEqual([{ tipo: 'encerramento' }, { tipo: 'creditos' }]);
		expect(rotuloDoAvanco(seq, seq.length - 2)).toBe('Ver créditos');
		expect(rotuloDoAvanco(seq, seq.length - 1)).toBeNull();
		const parcial = montarSequencia({
			temTrofeus: false,
			temCreditos: true,
			categorias: cats(2, 2),
			aPartirDe: 1
		});
		expect(parcial.at(-1)).toEqual({ tipo: 'creditos' });
	});

	it('sem categorias ou com os créditos desligados, o encerramento é a última etapa', () => {
		for (const args of [
			{ temCreditos: true, categorias: [] },
			{ temCreditos: false, categorias: cats(2) }
		]) {
			const seq = montarSequencia({ temTrofeus: false, ...args });
			expect(seq.at(-1)).toEqual({ tipo: 'encerramento' });
			expect(rotuloDoAvanco(seq, seq.length - 1)).toBeNull();
		}
	});

	it('troféus um por um em 3D cria uma etapa para cada troféu antes das categorias da noite', () => {
		const seq = montarSequencia({
			temTrofeus: true,
			qtdTrofeus: 3,
			trofeusUmPorUm: true,
			temIntroducao: true,
			mostrarCategorias: true,
			categorias: cats(2)
		});
		expect(seq.slice(0, 7)).toEqual([
			{ tipo: 'abertura' },
			{ tipo: 'introducao' },
			{ tipo: 'trofeu', indiceTrofeu: 0 },
			{ tipo: 'trofeu', indiceTrofeu: 1 },
			{ tipo: 'trofeu', indiceTrofeu: 2 },
			{ tipo: 'categorias' },
			{ tipo: 'categoria', indice: 0 }
		]);
		expect(rotuloDoAvanco(seq, 1)).toBe('Troféus do ano');
		expect(rotuloDoAvanco(seq, 2)).toBe('Próximo troféu');
		expect(rotuloDoAvanco(seq, 3)).toBe('Próximo troféu');
		expect(rotuloDoAvanco(seq, 4)).toBe('Ver categorias');
		expect(rotuloDoAvanco(seq, 5)).toBe('Primeira categoria');

		const semCats = montarSequencia({
			temTrofeus: true,
			qtdTrofeus: 2,
			trofeusUmPorUm: true,
			categorias: []
		});
		expect(semCats).toEqual([
			{ tipo: 'abertura' },
			{ tipo: 'trofeu', indiceTrofeu: 0 },
			{ tipo: 'trofeu', indiceTrofeu: 1 },
			{ tipo: 'encerramento' }
		]);
		expect(rotuloDoAvanco(semCats, 1)).toBe('Próximo troféu');
		expect(rotuloDoAvanco(semCats, 2)).toBe('Encerrar');

		// Começar por uma categoria continua pulando os troféus individuais.
		const parcial = montarSequencia({
			temTrofeus: true,
			qtdTrofeus: 3,
			trofeusUmPorUm: true,
			categorias: cats(2, 1),
			aPartirDe: 1
		});
		expect(parcial.some((e) => e.tipo === 'trofeu')).toBe(false);
	});
});

describe('controle', () => {
	it('tecla segurada não avança várias etapas', () => {
		expect(comandoDaTecla({ key: 'ArrowRight', repeat: true })).toBeNull();
		expect(comandoDaTecla({ key: 'ArrowRight', repeat: false })).toBe('avancar');
		expect(comandoDaTecla({ key: 'PageDown', repeat: false })).toBe('avancar');
		expect(comandoDaTecla({ key: ' ', repeat: false })).toBe('avancar');
		expect(comandoDaTecla({ key: 'PageUp', repeat: false })).toBe('voltar');
		expect(comandoDaTecla({ key: 'F', repeat: false })).toBe('tela_cheia');
		expect(comandoDaTecla({ key: 'Escape', repeat: false })).toBe('sair');
		expect(comandoDaTecla({ key: 'a', repeat: false })).toBeNull();
	});
	it('teclas 1 a 8 acionam a mesa de reações, ignorando repetição', () => {
		expect(reacaoDaTecla({ key: '1', repeat: false })).toBe('aplausos');
		expect(reacaoDaTecla({ key: '3', repeat: false })).toBe('risadas');
		expect(reacaoDaTecla({ key: '7', repeat: false })).toBe('hype');
		expect(reacaoDaTecla({ key: '1', repeat: true })).toBeNull();
		expect(reacaoDaTecla({ key: '9', repeat: false })).toBeNull();
		expect(reacaoDaTecla({ key: 'a', repeat: false })).toBeNull();
	});
	it('apertar durante o suspense não pula a revelação', () => {
		const seq = montarSequencia({ temTrofeus: false, categorias: cats(2, 2) });
		let e = { indice: 2, bloqueadoAte: 0 }; // indicados da categoria 0
		e = aplicarComando(seq, e, 'avancar', 1000, false);
		expect(seq[e.indice]).toEqual({ tipo: 'suspense', indice: 0 });
		expect(e.bloqueadoAte).toBe(4800);
		e = aplicarComando(seq, e, 'avancar', 1300, false);
		e = aplicarComando(seq, e, 'avancar', 5000, false);
		expect(seq[e.indice]).toEqual({ tipo: 'suspense', indice: 0 });
		e = concluirSuspense(seq, e, 4800, false);
		expect(e).toEqual({ indice: 4, bloqueadoAte: 6400 }); // vencedor da categoria 0
	});
	it('dois toques rápidos no vencedor trocam de categoria uma vez só', () => {
		const seq = montarSequencia({ temTrofeus: false, categorias: cats(2, 2) });
		let e = { indice: 4, bloqueadoAte: 0 }; // vencedor da categoria 0
		e = aplicarComando(seq, e, 'avancar', 1000, false);
		e = aplicarComando(seq, e, 'avancar', 1200, false);
		expect(seq[e.indice]).toEqual({ tipo: 'categoria', indice: 1 });
	});
	it('o suspense agendado não muda nada depois que o apresentador voltou', () => {
		const seq = montarSequencia({ temTrofeus: false, categorias: cats(2) });
		const e = { indice: 2, bloqueadoAte: 0 }; // indicados
		expect(concluirSuspense(seq, e, 9000, false)).toEqual(e);
	});
	it('com movimento reduzido, o suspense dura 0,8 s e o vencedor fica 1,6 s antes do próximo toque', () => {
		const seq = montarSequencia({ temTrofeus: false, categorias: cats(2, 2) });
		let e = aplicarComando(seq, { indice: 2, bloqueadoAte: 0 }, 'avancar', 1000, true);
		expect(e.bloqueadoAte).toBe(1800);
		e = concluirSuspense(seq, e, 1800, true);
		expect(e).toEqual({ indice: 4, bloqueadoAte: 3400 });
		// O toque que chega logo depois da revelação não a pula.
		e = aplicarComando(seq, e, 'avancar', 1900, true);
		expect(seq[e.indice]).toEqual({ tipo: 'vencedor', indice: 0 });
		e = aplicarComando(seq, e, 'avancar', 3400, true);
		expect(seq[e.indice]).toEqual({ tipo: 'categoria', indice: 1 });
	});
	it('com movimento reduzido, dois toques rápidos avançam uma etapa só', () => {
		const seq = montarSequencia({ temTrofeus: true, categorias: cats(2, 2) });
		let e = { indice: 0, bloqueadoAte: 0 }; // abertura
		e = aplicarComando(seq, e, 'avancar', 1000, true);
		e = aplicarComando(seq, e, 'avancar', 1300, true);
		expect(seq[e.indice]).toEqual({ tipo: 'trofeus' });
		e = aplicarComando(seq, e, 'avancar', 1600, true);
		e = aplicarComando(seq, e, 'avancar', 1900, true);
		expect(seq[e.indice]).toEqual({ tipo: 'categoria', indice: 0 });
		e = aplicarComando(seq, e, 'avancar', 2200, true);
		expect(seq[e.indice]).toEqual({ tipo: 'indicados', indice: 0 });
	});
	it('o toque vale pela hora em que foi dado, mesmo que a página trave e só o trate depois', () => {
		const seq = montarSequencia({ temTrofeus: false, categorias: cats(2, 2) });
		const e = aplicarComando(seq, { indice: 0, bloqueadoAte: 0 }, 'avancar', 1000, false);
		expect(e).toEqual({ indice: 1, bloqueadoAte: 2800 }); // categoria 0
		// Dado durante o bloqueio e tratado bem depois dele: não avança.
		expect(aplicarComando(seq, e, 'avancar', 6000, false, undefined, 1150)).toBe(e);
		// Dado depois do bloqueio: avança, e a etapa nova conta de quando ele foi tratado.
		expect(aplicarComando(seq, e, 'avancar', 6000, false, undefined, 2800)).toEqual({
			indice: 2,
			bloqueadoAte: 7400
		});
	});
	it('a primeira etapa espera como as outras, com e sem movimento', () => {
		expect(bloqueioDaEtapa({ tipo: 'abertura' }, 1000, false)).toBe(2200);
		expect(bloqueioDaEtapa({ tipo: 'abertura' }, 1000, true)).toBe(1600);
	});
	it('o bloqueio acompanha o número de indicados, troféus e a troca de cortina', () => {
		expect(bloqueioDaEtapa({ tipo: 'indicados', indice: 0 }, 1000, false, { itens: 2 })).toBe(2400);
		expect(bloqueioDaEtapa({ tipo: 'indicados', indice: 0 }, 1000, false, { itens: 6 })).toBe(4200);
		expect(bloqueioDaEtapa({ tipo: 'trofeus' }, 1000, false, { itens: 5 })).toBe(3700);
		expect(
			bloqueioDaEtapa({ tipo: 'categoria', indice: 1 }, 1000, false, { trocaCortina: true })
		).toBe(4200);
		expect(
			bloqueioDaEtapa({ tipo: 'categoria', indice: 1 }, 1000, false, { trocaCortina: false })
		).toBe(2800);
		// Em modo calmo o bloqueio continua curto mesmo com muitos indicados ou troca de categoria.
		expect(bloqueioDaEtapa({ tipo: 'indicados', indice: 0 }, 1000, true, { itens: 6 })).toBe(1600);
		expect(
			bloqueioDaEtapa({ tipo: 'categoria', indice: 1 }, 1000, true, { trocaCortina: true })
		).toBe(1600);
	});

	it('os créditos seguram o próximo toque por 2 s, e pelo toque calmo com movimento reduzido', () => {
		expect(bloqueioDaEtapa({ tipo: 'creditos' }, 1000, false)).toBe(3000);
		expect(bloqueioDaEtapa({ tipo: 'creditos' }, 1000, true)).toBe(1000 + TOQUE_CALMO_MS);
	});

	it('troféu individual segura 1,8 s por padrão e respeita modo calmo e tempos customizados', () => {
		expect(bloqueioDaEtapa({ tipo: 'trofeu', indiceTrofeu: 0 }, 1000, false)).toBe(2800);
		expect(bloqueioDaEtapa({ tipo: 'trofeu', indiceTrofeu: 0 }, 1000, true)).toBe(
			1000 + TOQUE_CALMO_MS
		);
		expect(
			bloqueioDaEtapa({ tipo: 'trofeu', indiceTrofeu: 1 }, 1000, false, {
				tempos: { trofeusMs: 2000, velocidadeGeral: 2 }
			})
		).toBe(1820);
	});
});

describe('textos da cerimônia', () => {
	it('a categoria se anuncia com o título temático antes do nome; título só de espaços não conta', () => {
		expect(anuncioDaCategoria({ nome: 'Liderança', tituloTematico: 'A Grande Estreia' }, 0)).toBe(
			'Categoria: A Grande Estreia — Liderança'
		);
		expect(anuncioDaCategoria({ nome: 'Liderança', tituloTematico: '   ' }, 0)).toBe(
			'Categoria: Liderança'
		);
		expect(anuncioDaCategoria({ nome: '  ', tituloTematico: '' }, 2)).toBe(
			'Categoria: Categoria 3'
		);
	});

	it('a despedida em branco volta ao padrão, e o anúncio do encerramento junta a mensagem', () => {
		expect(despedidaDaNoite({ despedida: '   ' })).toBe('Fim da premiação');
		expect(
			anuncioDoEncerramento({
				despedida: 'Até a próxima temporada',
				mensagem: 'Obrigado por esta noite'
			})
		).toBe('Até a próxima temporada — Obrigado por esta noite');
		expect(anuncioDoEncerramento({ despedida: '', mensagem: '  ' })).toBe('Fim da premiação');
	});

	it('o rodapé aparece só nas telas com a cortina aberta entre a abertura e o encerramento', () => {
		expect(
			(
				[
					'categorias',
					'trofeus',
					'trofeu',
					'categoria',
					'indicados',
					'suspense',
					'vencedor'
				] as const
			).every(mostraRodape)
		).toBe(true);
		expect(
			(['abertura', 'introducao', 'encerramento', 'creditos'] as const).some(mostraRodape)
		).toBe(false);
	});

	it('anuncia troféu individual com contador e evento quando houver', () => {
		expect(anuncioDoTrofeu({ nome: 'Outside 2026', evento: { titulo: 'O Resgate' } }, 0, 3)).toBe(
			'Troféu 1 de 3: Outside 2026 — O Resgate'
		);
		expect(anuncioDoTrofeu({ nome: 'Bible Games 2026', evento: null }, 0, 1)).toBe(
			'Troféu do ano: Bible Games 2026'
		);
	});
});

describe('créditos e fogos', () => {
	it('cada categoria entra com o título temático, o nome e quem venceu; sem vencedor, um travessão', () => {
		const membro = (nome: string) => ({ pessoaId: null, nome, fotoUrl: null, fotoId: null });
		const reg = (venceu: boolean, nomeGrupo: string | null, ...nomes: string[]): RegistroApi => ({
			nomeGrupo,
			venceu,
			membros: nomes.map(membro)
		});
		const cat = (
			nome: string,
			tituloTematico: string,
			...registros: RegistroApi[]
		): CategoriaApi => ({
			nome,
			tituloTematico,
			revelarDireto: false,
			aguia: 'padrao',
			efeitoSom: 'fanfarra',
			registros
		});
		const categorias = [
			cat(
				'Liderança',
				' A Grande Estreia ',
				reg(true, null, 'Fulano de Tal'),
				reg(false, null, 'Ciclano Souza')
			),
			cat(
				'Melhor dupla',
				'',
				reg(true, 'Dupla dinâmica', 'Beltrano', 'Beltrana'),
				reg(true, null, 'Ciclano Souza')
			),
			cat('', '', reg(false, null, 'Fulano de Tal'))
		];
		expect(creditosDaEdicao(categorias)).toEqual([
			{ tituloTematico: 'A Grande Estreia', nome: 'Liderança', vencedores: ['Fulano de Tal'] },
			{ tituloTematico: '', nome: 'Melhor dupla', vencedores: ['Dupla dinâmica', 'Ciclano Souza'] },
			{ tituloTematico: '', nome: 'Categoria 3', vencedores: ['—'] }
		]);
	});

	it('os créditos sobem a 48 px/s vezes a velocidade geral, de 0,5 a 2', () => {
		expect(
			[
				[480, 1],
				[480, 2],
				[480, 4],
				[480, 0.25],
				[0, 1],
				[-50, 1]
			].map(([d, v]) => duracaoDaRolagemMs(d!, v!))
		).toEqual([10000, 5000, 5000, 20000, 0, 0]);
	});

	it('mudar a velocidade no meio dos créditos acelera ou freia o rolo, nos mesmos limites de 0,5 a 2', () => {
		expect(
			[
				[1, 1],
				[1, 2],
				[2, 1],
				[1, 0.5],
				[1, 4],
				[0.25, 1],
				[4, 0.25]
			].map(([inicial, atual]) => taxaDaRolagem(inicial!, atual!))
		).toEqual([1, 2, 0.5, 0.5, 2, 2, 0.25]);
	});

	it('quatro fogos dourados espalhados na metade de cima, a cada 0,7 s', () => {
		const fogos = fogosDoEncerramento();
		expect(fogos.map((f) => f.atrasoMs)).toEqual([0, 700, 1400, 2100]);
		for (const f of fogos) {
			expect(f.y).toBeLessThan(360);
			expect(f.x).toBeGreaterThanOrEqual(160);
			expect(f.x).toBeLessThanOrEqual(1120);
		}
		expect(new Set(fogos.map((f) => f.x)).size).toBe(4);
	});
});

describe('palco', () => {
	it('a grade do painel e dos créditos parados vai de 1 a 5 colunas', () => {
		expect([0, 1, 4, 5, 6, 7, 12, 13, 30].map(colunasDaGrade)).toEqual([1, 1, 4, 3, 3, 4, 4, 5, 5]);
	});

	it('o palco cabe em qualquer tela, com faixas nas outras proporções', () => {
		expect(ajustarPalco(1280, 720)).toEqual({ escala: 1, x: 0, y: 0 });
		expect(ajustarPalco(1920, 1080)).toEqual({ escala: 1.5, x: 0, y: 0 });
		expect(ajustarPalco(1024, 768)).toEqual({ escala: 0.8, x: 0, y: 96 });
		expect(ajustarPalco(1440, 900)).toEqual({ escala: 1.125, x: 0, y: 45 });
		expect(ajustarPalco(2560, 1080)).toEqual({ escala: 1.5, x: 320, y: 0 });
	});
	it('de 1 a 6 indicados cabem no palco, em uma ou duas fileiras', () => {
		expect(arranjoDosIndicados(1)).toEqual([
			{ x: 640, y: 361, largura: 200, altura: 250, linha: 0 }
		]);
		expect(arranjoDosIndicados(3).map((p) => p.x)).toEqual([392, 640, 888]);
		expect(arranjoDosIndicados(4).map((p) => p.linha)).toEqual([0, 0, 1, 1]);
		expect(arranjoDosIndicados(5).map((p) => p.linha)).toEqual([0, 0, 0, 1, 1]);
		for (let n = 1; n <= 6; n++) {
			for (const p of arranjoDosIndicados(n)) {
				expect(p.x - p.largura / 2).toBeGreaterThanOrEqual(0);
				expect(p.x + p.largura / 2).toBeLessThanOrEqual(1280);
				expect(p.y - p.altura / 2).toBeGreaterThanOrEqual(0);
				expect(p.y + p.altura / 2).toBeLessThanOrEqual(720);
			}
		}
	});
	it('os cards começam abaixo do nome da categoria, que fica abaixo da franja do bandô', () => {
		// A franja desce até y 145; o nome e a chamada ("Os indicados são") vão de 146 a 236.
		for (let n = 1; n <= 6; n++) {
			for (const p of arranjoDosIndicados(n)) {
				expect(p.y - p.altura / 2).toBeGreaterThanOrEqual(236);
			}
		}
	});
	it('arranjoDosVencedores distribui de 1 a 10 vencedores individuais sem sobreposição no palco', () => {
		expect(arranjoDosVencedores(0)).toEqual([]);
		expect(arranjoDosVencedores(1)).toEqual([
			{ x: 640, y: 361, largura: 200, altura: 250, linha: 0 }
		]);
		for (let n = 1; n <= 10; n++) {
			const lugares = arranjoDosVencedores(n);
			expect(lugares).toHaveLength(n);
			for (const p of lugares) {
				expect(p.x - p.largura / 2).toBeGreaterThanOrEqual(40);
				expect(p.x + p.largura / 2).toBeLessThanOrEqual(1240);
				expect(p.y - p.altura / 2).toBeGreaterThanOrEqual(216);
				expect(p.y + p.altura / 2).toBeLessThanOrEqual(580);
			}
			// Garante que nenhum par de cards se sobrepõe.
			for (let a = 0; a < lugares.length; a++) {
				for (let b = a + 1; b < lugares.length; b++) {
					const A = lugares[a]!;
					const B = lugares[b]!;
					const sepX = Math.abs(A.x - B.x) >= (A.largura + B.largura) / 2;
					const sepY = Math.abs(A.y - B.y) >= (A.altura + B.altura) / 2;
					expect(sepX || sepY, `n=${n} par (${a},${b})`).toBe(true);
				}
			}
		}
	});
});

describe('retrato', () => {
	it('sozinho, o rosto ocupa o tamanho inteiro', () => {
		expect(medidasDoRetrato(1, 112)).toEqual({ lado: 112, passo: 112 });
	});
	it('num grupo, a fila cabe em 1,5 vez o tamanho e nenhum rosto cobre o meio do outro', () => {
		// 1,5 vez: no card grande da cerimônia (112), a fila cabe nos 172 px de dentro dele.
		for (const tamanho of [66, 112]) {
			for (let n = 2; n <= LIMITE_MEMBROS; n++) {
				const { lado, passo } = medidasDoRetrato(n, tamanho);
				expect(lado).toBeLessThanOrEqual(tamanho * 0.7);
				expect(lado + passo * (n - 1)).toBeLessThanOrEqual(tamanho * 1.5 + 1e-9);
				// A inicial fica no meio de cada rosto: o seguinte começa depois dela.
				expect(passo).toBeGreaterThanOrEqual(lado * 0.7 - 1e-9);
			}
		}
	});
});

describe('preparo', () => {
	it('uma imagem que falha não trava o preparo', async () => {
		const progresso: number[] = [];
		const r = await prepararImagens(
			['/a', '/b', '/c', '/a'],
			async (u) => {
				if (u === '/b') throw new Error('rede');
				if (u === '/c') return null;
				return 'blob:a';
			},
			(feitas) => progresso.push(feitas)
		);
		expect(r.falhas).toBe(2);
		expect(r.mapa.get('/a')).toBe('blob:a');
		expect(progresso.at(-1)).toBe(3);
	});
	it('sem imagens, o preparo termina na hora', async () => {
		const r = await prepararImagens(
			[],
			async () => null,
			() => {}
		);
		expect(r).toEqual({ mapa: new Map(), falhas: 0 });
	});
});

describe('catálogo de águias do Eagles Awards', () => {
	it('todas as águias têm chaves únicas e arquivos WebP transparentes existentes no disco', async () => {
		const chaves = AGUIAS_AWARDS.map((a) => a.chave);
		expect(new Set(chaves).size).toBe(chaves.length);
		for (const item of AGUIAS_AWARDS) {
			if (item.src) {
				const arq = join('static', item.src);
				const meta = await sharp(arq).metadata();
				expect(meta.format, item.chave).toBe('webp');
				expect(meta.hasAlpha, item.chave).toBe(true);
			}
			const mini = miniaturaDaAguia(item);
			if (mini && mini.startsWith('/arte/awards/p/')) {
				const arq = join('static', mini);
				expect(statSync(arq).size, item.chave).toBeLessThanOrEqual(30 * 1024);
				const meta = await sharp(arq).metadata();
				expect(meta.format, item.chave).toBe('webp');
				expect(meta.hasAlpha, item.chave).toBe(true);
			}
		}
	});
});

describe('modelos exclusivos de troféus (2D + 3D Sculta)', () => {
	it('cada modelo exclusivo tem arquivo .glb válido no disco e passa na validação da API', () => {
		expect(ehFormaExclusiva('enigma')).toBe(true);
		expect(ehFormaExclusiva('bible_games')).toBe(true);
		expect(ehFormaExclusiva('taca')).toBe(false);
		expect(modeloExclusivoDaForma('enigma')?.glbUrl).toBe('/arte/trofeus/enigma.glb');
		expect(modeloExclusivoDaForma('bible_games')?.glbUrl).toBe('/arte/trofeus/bible-games.glb');
		expect(modeloExclusivoDaForma('medalha')).toBeNull();

		for (const modelo of MODELOS_EXCLUSIVOS) {
			const arq = join('static', modelo.glbUrl);
			const bytes = readFileSync(arq);
			expect(bytes.length, modelo.chave).toBeGreaterThan(1024);
			// Assinatura binária oficial glTF 2.0 ("glTF")
			expect(bytes.subarray(0, 4).toString('ascii'), modelo.chave).toBe('glTF');

			const validado = trofeuEntrada.safeParse({
				nome: `${modelo.rotulo} 2026`,
				ano: 2026,
				eventoId: null,
				eventoNome: modelo.rotulo,
				forma: modelo.chave,
				emblema: modelo.emblemaPadrao,
				metal: modelo.metalPadrao,
				arte: null,
				texto: 'Conquista exclusiva da equipe.',
				fotos: []
			});
			expect(validado.success, modelo.chave).toBe(true);
		}
	});
});

describe('áudios personalizados do Eagles Awards', () => {
	const uuid = '11111111-2222-4333-8444-555555555555';

	it('reconhece e normaliza chaves de áudio personalizado', () => {
		const chave = chaveAudioCustom(uuid);
		expect(chave).toBe(`custom:${uuid}`);
		expect(ehEfeitoSomCustom(chave)).toBe(true);
		expect(idDoAudioCustom(chave)).toBe(uuid);
		expect(normalizarEfeitoSom(chave)).toBe(chave);

		expect(ehEfeitoSomCustom('fanfarra')).toBe(false);
		expect(ehEfeitoSomCustom('custom:invalido')).toBe(false);
		expect(idDoAudioCustom('custom:invalido')).toBeNull();
		expect(normalizarEfeitoSom('custom:invalido')).toBe('fanfarra');
		expect(normalizarEfeitoSom('aplausos')).toBe('aplausos');
		expect(pulsoDoTipoAudio('aplausos')).toBe('ouro');
		expect(pulsoDoTipoAudio('comedia')).toBe('comedia');
		expect(pulsoDoTipoAudio('drama')).toBe('drama');
		expect(pulsoDoTipoAudio('suspense')).toBeUndefined();
	});

	it('valida magic bytes de MP3, WAV, OGG, M4A e WebM para award_audio', () => {
		const mp3Id3 = Buffer.from([
			0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00
		]);
		const mp3Sync = Buffer.from([
			0xff, 0xfb, 0x90, 0x64, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00
		]);
		const wav = Buffer.from('RIFF\x24\x00\x00\x00WAVEfmt \x10\x00\x00\x00', 'binary');
		const ogg = Buffer.from('OggS\x00\x02\x00\x00\x00\x00\x00\x00\x00\x00', 'binary');
		const m4a = Buffer.from([
			0x00, 0x00, 0x00, 0x14, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20, 0x00, 0x00, 0x00, 0x00
		]);
		const webm = Buffer.from([
			0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0xf7, 0x81
		]);

		expect(
			validarArquivo({
				bytes: mp3Id3,
				filename: 'aplausos.mp3',
				scope: 'award_audio',
				mimeType: 'audio/mpeg'
			})
		).toMatchObject({ ok: true, mimeType: 'audio/mpeg' });
		expect(
			validarArquivo({
				bytes: mp3Sync,
				filename: 'tambores.mp3',
				scope: 'award_audio',
				mimeType: 'audio/mp3'
			})
		).toMatchObject({ ok: true, mimeType: 'audio/mpeg' });
		expect(
			validarArquivo({
				bytes: wav,
				filename: 'suspense.wav',
				scope: 'award_audio',
				mimeType: 'audio/x-wav'
			})
		).toMatchObject({ ok: true, mimeType: 'audio/wav' });
		expect(
			validarArquivo({
				bytes: ogg,
				filename: 'fanfarra.ogg',
				scope: 'award_audio',
				mimeType: 'audio/ogg'
			})
		).toMatchObject({ ok: true, mimeType: 'audio/ogg' });
		expect(
			validarArquivo({
				bytes: m4a,
				filename: 'risada.m4a',
				scope: 'award_audio',
				mimeType: 'audio/x-m4a'
			})
		).toMatchObject({ ok: true, mimeType: 'audio/mp4' });
		expect(
			validarArquivo({
				bytes: webm,
				filename: 'efeito.webm',
				scope: 'award_audio',
				mimeType: 'audio/webm'
			})
		).toMatchObject({ ok: true, mimeType: 'audio/webm' });

		// JPEG ou PDF não passam como áudio
		const jpeg = Buffer.from([
			0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01
		]);
		const resJpeg = validarArquivo({ bytes: jpeg, filename: 'foto.jpg', scope: 'award_audio' });
		expect(resJpeg).toEqual({
			ok: false,
			erro: 'Áudio do Eagles Awards aceita apenas MP3, WAV, OGG, M4A ou WebM.'
		});

		// MP3 não passa como foto de troféu
		const resTrofeu = validarArquivo({ bytes: mp3Id3, filename: 'som.mp3', scope: 'trofeu_foto' });
		expect(resTrofeu).toEqual({
			ok: false,
			erro: 'O Hall da Fama aceita apenas imagens JPEG, PNG ou WebP.'
		});

		// award_audio aceita trilhas de até 12 MB; outros escopos continuam em 3 MB
		const trilha4mb = new Uint8Array(MAX_BYTES + 1024);
		trilha4mb.set(mp3Id3, 0);
		expect(
			validarArquivo({
				bytes: trilha4mb,
				filename: 'trilha.mp3',
				scope: 'award_audio',
				mimeType: 'audio/mpeg'
			})
		).toMatchObject({ ok: true, mimeType: 'audio/mpeg' });

		const trilhaGigante = new Uint8Array(MAX_BYTES_AUDIO_AWARD + 1);
		trilhaGigante.set(mp3Id3, 0);
		expect(
			validarArquivo({
				bytes: trilhaGigante,
				filename: 'gigante.mp3',
				scope: 'award_audio',
				mimeType: 'audio/mpeg'
			})
		).toEqual({ ok: false, erro: 'O arquivo excede o limite máximo de 12 MB.' });

		const foto4mb = new Uint8Array(MAX_BYTES + 1024);
		foto4mb.set(jpeg, 0);
		expect(
			validarArquivo({
				bytes: foto4mb,
				filename: 'grande.jpg',
				scope: 'trofeu_foto',
				mimeType: 'image/jpeg'
			})
		).toEqual({ ok: false, erro: 'O arquivo excede o limite máximo de 3 MB.' });
		expect(pulsoDoTipoAudio('trilha')).toBeUndefined();
	});
});

describe('trilha sonora da cerimônia e ducking automático', () => {
	type RampEvento = { tipo: 'set' | 'linear' | 'exp' | 'cancel'; valor?: number; tempo: number };

	function criarParamFalso(inicial = 1) {
		const eventos: RampEvento[] = [];
		const param = {
			value: inicial,
			eventos,
			setValueAtTime(valor: number, tempo: number) {
				param.value = valor;
				eventos.push({ tipo: 'set', valor, tempo });
				return param;
			},
			linearRampToValueAtTime(valor: number, tempo: number) {
				param.value = valor;
				eventos.push({ tipo: 'linear', valor, tempo });
				return param;
			},
			exponentialRampToValueAtTime(valor: number, tempo: number) {
				param.value = valor;
				eventos.push({ tipo: 'exp', valor, tempo });
				return param;
			},
			cancelScheduledValues(tempo: number) {
				eventos.push({ tipo: 'cancel', tempo });
				return param;
			},
			cancelAndHoldAtTime(tempo: number) {
				eventos.push({ tipo: 'cancel', tempo });
				return param;
			}
		};
		return param;
	}

	function instalarAudioFalso() {
		const ganhos: { gain: ReturnType<typeof criarParamFalso> }[] = [];
		const fontes: {
			buffer: { duration: number } | null;
			loop: boolean;
			onended: (() => void) | null;
			inicios: { quando: number; offset?: number }[];
			parou: boolean;
			connect: () => void;
			start: (quando?: number, offset?: number) => void;
			stop: () => void;
		}[] = [];

		class FakeAudioContext {
			currentTime = 0;
			state = 'running';
			sampleRate = 44100;
			destination = {};
			resume = vi.fn().mockResolvedValue(undefined);
			close = vi.fn().mockResolvedValue(undefined);

			createDynamicsCompressor() {
				return {
					threshold: criarParamFalso(-14),
					knee: criarParamFalso(18),
					ratio: criarParamFalso(6),
					attack: criarParamFalso(0.005),
					release: criarParamFalso(0.18),
					connect: vi.fn()
				};
			}
			createAnalyser() {
				return {
					fftSize: 64,
					frequencyBinCount: 32,
					smoothingTimeConstant: 0.78,
					connect: vi.fn(),
					getByteFrequencyData: vi.fn()
				};
			}
			createGain() {
				const no = { gain: criarParamFalso(1), connect: vi.fn() };
				ganhos.push(no);
				return no;
			}
			createOscillator() {
				return {
					type: 'sine',
					frequency: criarParamFalso(440),
					connect: vi.fn(),
					start: vi.fn(),
					stop: vi.fn()
				};
			}
			createBiquadFilter() {
				return {
					type: 'bandpass',
					frequency: criarParamFalso(1000),
					Q: criarParamFalso(1),
					connect: vi.fn()
				};
			}
			createBuffer(_ch: number, len: number, sr: number) {
				const dados = new Float32Array(len);
				return { duration: len / sr, sampleRate: sr, getChannelData: () => dados };
			}
			createBufferSource() {
				const fonte = {
					buffer: null as { duration: number } | null,
					loop: false,
					onended: null as (() => void) | null,
					inicios: [] as { quando: number; offset?: number }[],
					parou: false,
					connect: vi.fn(),
					start(quando = 0, offset?: number) {
						fonte.inicios.push({ quando, offset });
					},
					stop() {
						fonte.parou = true;
					}
				};
				fontes.push(fonte);
				return fonte;
			}
			async decodeAudioData(buf: ArrayBuffer) {
				// Duração proporcional ao tamanho (mínimo 60 s para trilha / 3 s para efeito).
				const dur = buf.byteLength >= 32 ? 120 : 3;
				return { duration: dur, sampleRate: 44100 };
			}
		}

		let ultimoCtx: FakeAudioContext | null = null;
		vi.stubGlobal('window', {
			AudioContext: class extends FakeAudioContext {
				constructor() {
					super();
					ultimoCtx = this;
				}
			}
		});

		return {
			ganhos,
			fontes,
			ctx: () => ultimoCtx!
		};
	}

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it('abaixa o volume da trilha ao tocar efeito sintetizado e restaura ao terminar', async () => {
		vi.useFakeTimers();
		const audio = instalarAudioFalso();
		const som = criarSomCerimonia();
		som.registrarPersonalizado('trilha-1', new ArrayBuffer(64));

		const ok = await som.iniciarTrilha('trilha-1');
		expect(ok).toBe(true);
		expect(som.estadoTrilha()).toEqual({
			id: 'trilha-1',
			estado: 'tocando',
			volume: VOLUME_TRILHA_PADRAO,
			atenuada: false
		});
		// ganho[0] = trilhaVolumeGain, ganho[1] = trilhaDuckGain
		const ganhoVolume = audio.ganhos[0]!;
		const ganhoDuck = audio.ganhos[1]!;
		expect(ganhoVolume.gain.value).toBeCloseTo(VOLUME_TRILHA_PADRAO, 4);
		expect(ganhoDuck.gain.value).toBe(1);
		expect(audio.fontes[0]?.loop).toBe(true);

		// Efeito sonoro (fanfarra) reduz imediatamente o canal de ducking sem alterar o volume base
		som.vencedor('fanfarra');
		expect(som.estadoTrilha().atenuada).toBe(true);
		expect(ganhoDuck.gain.value).toBeCloseTo(FATOR_DUCKING_TRILHA, 4);
		expect(ganhoVolume.gain.value).toBeCloseTo(VOLUME_TRILHA_PADRAO, 4);

		// Ajustar o volume da trilha enquanto ducked não cancela a atenuação
		som.definirVolumeTrilha(0.7);
		expect(ganhoVolume.gain.value).toBeCloseTo(0.7, 4);
		expect(ganhoDuck.gain.value).toBeCloseTo(FATOR_DUCKING_TRILHA, 4);

		// Ainda tocando o efeito (1 s): permanece reduzido
		vi.advanceTimersByTime(1000);
		expect(som.estadoTrilha().atenuada).toBe(true);

		// Fim da fanfarra (1700 ms) + espera de retorno (DUCK_ESPERA_MS): volta a 1
		vi.advanceTimersByTime(700 + DUCK_ESPERA_MS + 20);
		expect(som.estadoTrilha().atenuada).toBe(false);
		expect(ganhoDuck.gain.value).toBe(1);
		expect(som.estadoTrilha().estado).toBe('tocando');

		// Categoria silenciosa ('nenhum') não atenua a trilha
		som.vencedor('nenhum');
		expect(som.estadoTrilha().atenuada).toBe(false);
		expect(ganhoDuck.gain.value).toBe(1);

		som.destruir();
	});

	it('abaixa o volume da trilha ao tocar efeito personalizado e preserva a trilha em parar()', async () => {
		vi.useFakeTimers();
		const audio = instalarAudioFalso();
		const som = criarSomCerimonia();
		som.registrarPersonalizado('trilha-1', new ArrayBuffer(64));
		som.registrarPersonalizado('efeito-1', new ArrayBuffer(8));

		await som.iniciarTrilha('trilha-1');
		const ganhoDuck = audio.ganhos[1]!;
		expect(ganhoDuck.gain.value).toBe(1);

		// Tocar áudio personalizado de reação reduz a trilha sem interrompê-la
		const tocou = await som.tocarPersonalizado('efeito-1');
		expect(tocou).toBe(true);
		expect(som.estadoTrilha().estado).toBe('tocando');
		expect(som.estadoTrilha().atenuada).toBe(true);
		expect(ganhoDuck.gain.value).toBeCloseTo(FATOR_DUCKING_TRILHA, 4);

		// Parar efeito (tecla 0) mantém a trilha tocando e restaura o volume após a espera
		som.parar(120);
		expect(som.estadoTrilha().estado).toBe('tocando');
		vi.advanceTimersByTime(DUCK_ESPERA_MS + 20);
		expect(som.estadoTrilha().atenuada).toBe(false);
		expect(ganhoDuck.gain.value).toBe(1);

		// Tocar novamente e concluir naturalmente via onended também restaura
		await som.tocarPersonalizado('efeito-1');
		expect(som.estadoTrilha().atenuada).toBe(true);
		const fonteEfeito = audio.fontes.at(-1)!;
		fonteEfeito.onended?.();
		vi.advanceTimersByTime(DUCK_ESPERA_MS + 20);
		expect(som.estadoTrilha().atenuada).toBe(false);
		expect(ganhoDuck.gain.value).toBe(1);

		// Pausar e retomar continua do ponto exato em que parou
		audio.ctx().currentTime = 15;
		som.pausarTrilha(100);
		expect(som.estadoTrilha().estado).toBe('pausada');
		await som.retomarTrilha(200);
		expect(som.estadoTrilha().estado).toBe('tocando');
		expect(audio.fontes.at(-1)?.inicios[0]?.offset).toBeGreaterThan(14);

		// pararTudo encerra também a trilha
		som.pararTudo(0);
		expect(som.estadoTrilha().estado).toBe('parada');
		som.destruir();
	});

	it('mantém a trilha atenuada sem oscilar na transição direta de suspense para vencedor', async () => {
		vi.useFakeTimers();
		const audio = instalarAudioFalso();
		const som = criarSomCerimonia();
		som.registrarPersonalizado('trilha-1', new ArrayBuffer(64));

		await som.iniciarTrilha('trilha-1');
		const ganhoDuck = audio.ganhos[1]!;

		som.suspense(1500);
		expect(som.estadoTrilha().atenuada).toBe(true);
		expect(ganhoDuck.gain.value).toBeCloseTo(FATOR_DUCKING_TRILHA, 4);

		// Suspense termina e vencedor entra imediatamente: não sobe para 1 entre os dois
		vi.advanceTimersByTime(1400);
		const eventosAntes = ganhoDuck.gain.eventos.length;
		som.vencedor('epico');
		expect(som.estadoTrilha().atenuada).toBe(true);
		const subiuParaUm = ganhoDuck.gain.eventos
			.slice(eventosAntes)
			.some((e) => e.tipo === 'linear' && e.valor === 1);
		expect(subiuParaUm).toBe(false);

		// Só depois que o vencedor termina é que volta ao volume normal
		vi.advanceTimersByTime(2200 + DUCK_ESPERA_MS + 20);
		expect(som.estadoTrilha().atenuada).toBe(false);
		expect(ganhoDuck.gain.value).toBe(1);
		som.destruir();
	});

	it('cartasIndicados dispara um som de carta por indicado no ritmo e cancela em parar()', async () => {
		vi.useFakeTimers();
		const audio = instalarAudioFalso();
		const som = criarSomCerimonia();
		som.registrarPersonalizado('trilha-1', new ArrayBuffer(64));
		await som.iniciarTrilha('trilha-1');

		const fontesAntes = audio.fontes.length;
		// 3 cards: entram em 300 ms, 700 ms e 1100 ms (cada carta usa 2 fontes de ruído: swoosh + estalo)
		som.cartasIndicados(3, 300, 400);
		expect(som.estadoTrilha().atenuada).toBe(true);
		expect(audio.fontes.length).toBe(fontesAntes);

		vi.advanceTimersByTime(310);
		expect(audio.fontes.length).toBe(fontesAntes + 2);

		vi.advanceTimersByTime(400);
		expect(audio.fontes.length).toBe(fontesAntes + 4);

		// Cancelar antes da 3ª carta impede o disparo restante e restaura o ducking da trilha
		som.parar(80);
		vi.advanceTimersByTime(600 + DUCK_ESPERA_MS);
		expect(audio.fontes.length).toBe(fontesAntes + 4);
		expect(som.estadoTrilha().atenuada).toBe(false);

		// Disparo completo sem interrupção toca todas as cartas e devolve o volume da trilha ao fim
		const base2 = audio.fontes.length;
		som.cartasIndicados(2, 200, 300);
		vi.advanceTimersByTime(210 + 300);
		expect(audio.fontes.length).toBe(base2 + 4);
		vi.advanceTimersByTime(400 + DUCK_ESPERA_MS);
		expect(som.estadoTrilha().atenuada).toBe(false);

		som.destruir();
	});
});

describe('efeitos visuais do Hall da Fama e palco em Canvas', () => {
	it('calcula inclinação 3D e posição do reflexo limitados ao intervalo válido', () => {
		expect(calcularTilt3D(0, 0, 8, 12)).toEqual({ rx: 0, ry: 0, gx: 50, gy: 50 });
		expect(calcularTilt3D(1, -1, 8, 12)).toEqual({ rx: 8, ry: 12, gx: 100, gy: 0 });
		expect(calcularTilt3D(-2.5, 3, 8, 10)).toEqual({ rx: -8, ry: -10, gx: 0, gy: 100 });
	});

	it('simula poeira dourada contínua e explosões físicas com gravidade no palco', () => {
		const poeira = criarPoeiraInicial(16);
		expect(poeira).toHaveLength(16);
		const yAntes = poeira[0]!.y;
		avancarPoeira(poeira, 0.5, 1.0);
		expect(poeira[0]!.y).not.toBe(yAntes);

		const explosaoVencedor = criarExplosao('vencedor', 640, 356);
		expect(explosaoVencedor.length).toBeGreaterThan(50);

		const explosaoCategoria = criarExplosao('categoria', 640, 245);
		expect(explosaoCategoria.length).toBeGreaterThan(15);

		// Após avançar tempo suficiente além de vidaMax, todas expiram e liberam memória.
		let ativas = explosaoCategoria;
		for (let i = 0; i < 40; i++) {
			ativas = avancarExplosoes(ativas, 0.1);
		}
		expect(ativas).toHaveLength(0);
	});
});
