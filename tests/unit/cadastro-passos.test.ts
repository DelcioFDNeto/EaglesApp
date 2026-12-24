import { describe, expect, it } from 'vitest';
import { FICHA_VAZIA, type Ficha } from '../../src/lib/cadastro/estado';
import {
	INICIO,
	abrirEtapa,
	caminhoGuardado,
	caminhosAte,
	entradasAte,
	etapaDe,
	recuarAteValer,
	recuarPara,
	trocarEtapa
} from '../../src/lib/cadastro/passos';

const HOJE = new Date(2026, 11, 23);
const ficha = (extra: Partial<Ficha> = {}): Ficha => ({
	...FICHA_VAZIA,
	nascimento: '2002-05-10',
	...extra
});

describe('o caminho da ficha no histórico do navegador', () => {
	it('cada etapa aberta é mais uma entrada; ao enviar, dá para desfazer todas', () => {
		const voce = abrirEtapa(INICIO, 'voce');
		const contato = abrirEtapa(voce, 'contato');
		expect(etapaDe(INICIO)).toBe('inicio');
		expect(etapaDe(contato)).toBe('contato');
		expect(entradasAte(INICIO)).toBe(0);
		expect(entradasAte(contato)).toBe(2);
	});

	it('"Voltar" desce até a entrada da etapa anterior, mesmo com outras no meio', () => {
		const contato = abrirEtapa(abrirEtapa(INICIO, 'voce'), 'contato');
		expect(recuarPara(contato, 'voce')).toBe(-1);
		// De maior para menor na conferência: as etapas do meio deixam de valer.
		const revisar = caminhosAte('revisar', ficha(), INICIO, HOJE).at(-1)!;
		expect(recuarPara(revisar, 'contato')).toBe(-8);
		expect(recuarPara(contato, 'regiao')).toBeNull();
	});

	it('entrada de uma etapa que não vale mais: desce até a primeira que vale', () => {
		const talentos = caminhosAte('talentos', ficha(), INICIO, HOJE).at(-1)!;
		const menor = ficha({ nascimento: '2009-02-14' });
		// inicio, voce, contato, regiao, chegada, agenda, talentos → contato
		expect(recuarAteValer(talentos, menor, HOJE)).toBe(-4);
		const mudar = abrirEtapa(caminhosAte('revisar', menor, INICIO, HOJE).at(-1)!, 'foto', true);
		expect(recuarAteValer(mudar, menor, HOJE)).toBe(-1);
	});

	it('trocar a etapa mantém a mesma entrada', () => {
		const mudar = abrirEtapa(abrirEtapa(INICIO, 'revisar'), 'voce', true);
		const troca = trocarEtapa(mudar, 'contato');
		expect(etapaDe(troca)).toBe('contato');
		expect(entradasAte(troca)).toBe(entradasAte(mudar));
		expect(troca.volta).toBe(true);
	});

	it('continuar de onde parou monta uma entrada por etapa', () => {
		const caminhos = caminhosAte('regiao', ficha(), INICIO, HOJE);
		expect(caminhos.map(etapaDe)).toEqual(['voce', 'contato', 'regiao']);
		expect(caminhos.map(entradasAte)).toEqual([1, 2, 3]);
		expect(caminhosAte('inicio', ficha(), INICIO, HOJE)).toEqual([]);
	});

	it('uma etapa que a pessoa não tem mais (menor de 18) leva à conferência', () => {
		const menor = ficha({ nascimento: '2009-02-14' });
		expect(caminhosAte('talentos', menor, INICIO, HOJE).map(etapaDe)).toEqual([
			'voce',
			'contato',
			'revisar'
		]);
	});

	it('depois de recarregar, acha o caminho no que o SvelteKit guardou na entrada', () => {
		const caminho = abrirEtapa(abrirEtapa(INICIO, 'voce'), 'contato');
		const estado = { 'sveltekit:history': 17, 'sveltekit:states': { ficha: caminho } };
		expect(caminhoGuardado(estado)).toEqual(caminho);
		expect(caminhoGuardado(null)).toBeNull();
		expect(caminhoGuardado({ 'sveltekit:history': 17 })).toBeNull();
		expect(caminhoGuardado({ x: { ficha: { etapas: ['etapa_antiga'] } } })).toBeNull();
		expect(caminhoGuardado({ x: { ficha: 'texto' } })).toBeNull();
	});
});
