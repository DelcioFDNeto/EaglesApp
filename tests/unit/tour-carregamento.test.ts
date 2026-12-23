/**
 * Peso inicial (RNF-03, limite em deploy/peso-inicial.mjs): o tour guiado fica
 * fora do JS inicial. A moldura de toda página importa o estado do tour, então
 * o estado só importa tipos do roteiro e da tela; os dois chegam por import()
 * quando alguém abre o tour.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLE_SEEDS } from '../../src/lib/server/policy/roles';

const RAIZ = join(process.cwd(), 'src');
const PASTA_TOUR = join(RAIZ, 'lib', 'tour');
const ESTADO = '../../src/lib/tour/estado.svelte';
const ROTEIRO = '../../src/lib/tour/roteiro';
const TELA_TOUR = '../../src/lib/tour/TourGuiado.svelte';

/** Módulos que o código importa e que ficam no JS (todo import que não é `import type`). */
function importsDeValor(codigo: string, alvo: RegExp): string[] {
	const comFrom = [...codigo.matchAll(/\bimport\s+(?!type\b)[^;'"]*?\bfrom\s*['"]([^'"]+)['"]/g)];
	const soEfeito = [...codigo.matchAll(/\bimport\s*['"]([^'"]+)['"]/g)];
	return [...comFrom, ...soEfeito].map((m) => m[1]!).filter((m) => alvo.test(m));
}

function arquivos(pasta: string): string[] {
	return readdirSync(pasta).flatMap((nome) => {
		const caminho = join(pasta, nome);
		if (statSync(caminho).isDirectory()) return arquivos(caminho);
		return /\.(svelte|ts|js)$/.test(nome) ? [caminho] : [];
	});
}

describe('tour guiado fora do JS inicial', () => {
	it('o estado do tour só importa tipos do roteiro e da tela', () => {
		const codigo = readFileSync(join(PASTA_TOUR, 'estado.svelte.ts'), 'utf8');
		expect(importsDeValor(codigo, /\/(roteiro|TourGuiado\.svelte)$/)).toEqual([]);
	});

	it('nenhum arquivo fora do tour importa o roteiro ou a tela de forma estática', () => {
		const culpados = arquivos(RAIZ)
			.filter((f) => !f.startsWith(PASTA_TOUR + sep))
			.filter(
				(f) =>
					importsDeValor(readFileSync(f, 'utf8'), /tour\/(roteiro|TourGuiado\.svelte)$/).length > 0
			)
			.map((f) => relative(process.cwd(), f));
		expect(culpados).toEqual([]);
	});
});

describe('abrir o tour', () => {
	const TELA = () => {};
	const erro = vi.fn();
	const sucesso = vi.fn();
	const goto = vi.fn();

	beforeEach(() => {
		vi.resetModules();
		erro.mockReset();
		sucesso.mockReset();
		goto.mockReset();
		vi.stubGlobal('window', { innerWidth: 1280, location: { pathname: '/inicio' } });
		vi.doMock('$app/navigation', () => ({ goto }));
		vi.doMock('$lib/sessao.svelte', () => ({
			sessao: {
				dados: {
					pessoaId: 'p1',
					permissoes: ROLE_SEEDS.find((r) => r.key === 'membro')!.permissions
				}
			}
		}));
		vi.doMock('$lib/toasts.svelte', () => ({ toasts: { sucesso, erro } }));
		vi.doMock(TELA_TOUR, () => ({ default: TELA }));
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.doUnmock(ROTEIRO);
	});

	it('baixa o roteiro e a tela e só então ativa o tour', async () => {
		const { tour } = await import(ESTADO);
		expect(tour.tela).toBeNull();

		const abrindo = tour.iniciar();
		expect(tour.ativo).toBe(false);
		await abrindo;

		expect(tour.tela).toBe(TELA);
		expect(tour.ativo).toBe(true);
		expect(tour.total).toBeGreaterThan(0);
	});

	it('o curto continua curto ao virar o aparelho, e não conta como o completo', async () => {
		const guardar = vi.fn();
		vi.stubGlobal('localStorage', { getItem: () => null, setItem: guardar });
		const { tour } = await import(ESTADO);

		await tour.iniciar({ curto: true });
		expect(tour.total).toBe(5);
		tour.atualizarPlataforma(390);
		expect(tour.total).toBe(5);

		await tour.encerrar({ concluido: true });
		expect(guardar).not.toHaveBeenCalled();
		expect(sucesso).toHaveBeenCalledWith(
			'Tour concluído! O completo, com todos os módulos, fica no topo do Início.'
		);
	});

	it('concluir leva ao Início mesmo com o Perfil, a última parada, ainda abrindo', async () => {
		const { tour } = await import(ESTADO);
		await tour.iniciar();
		tour.irPara(tour.total - 1);

		// O endereço ainda é /inicio: o Perfil não terminou de abrir.
		tour.avancar();

		expect(tour.ativo).toBe(false);
		expect(goto).toHaveBeenCalledWith('/inicio');
	});

	it('se o download falhar, avisa e o tour não abre', async () => {
		vi.doMock(ROTEIRO, () => {
			throw new Error('sem rede');
		});
		const { tour } = await import(ESTADO);

		await tour.iniciar();

		expect(tour.ativo).toBe(false);
		expect(erro).toHaveBeenCalledWith(
			'Não foi possível abrir o tour. Verifique a conexão e tente de novo.'
		);
	});
});
