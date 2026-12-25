/**
 * Peso inicial (RNF-03, limite em deploy/peso-inicial.mjs): o tour guiado fica
 * fora do JS inicial. A moldura de toda página importa o estado do tour, então
 * o estado só importa tipos do motor e da tela; o roteiro, o motor e a tela
 * chegam por import() quando alguém abre o tour.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLE_SEEDS } from '../../src/lib/server/policy/roles';

const RAIZ = join(process.cwd(), 'src');
const PASTA_TOUR = join(RAIZ, 'lib', 'tour');
const ESTADO = '../../src/lib/tour/estado.svelte';
const ROTEIRO = '../../src/lib/tour/roteiro';
const MOTOR = '../../src/lib/tour/motor.svelte';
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
	it('o estado do tour só traz a chave do que já foi visto; o resto vem por import()', () => {
		const codigo = readFileSync(join(PASTA_TOUR, 'estado.svelte.ts'), 'utf8');
		expect(importsDeValor(codigo, /^\.\//)).toEqual(['./visto']);
	});

	it('de fora do tour, só o estado e a chave entram de forma estática', () => {
		const culpados = arquivos(RAIZ)
			.filter((f) => !f.startsWith(PASTA_TOUR + sep))
			.filter(
				(f) =>
					importsDeValor(readFileSync(f, 'utf8'), /\/tour\/(?!estado\.svelte$|visto$)/).length > 0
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
		const { motor } = await import(MOTOR);
		expect(motor.passos.length).toBeGreaterThan(0);
	});

	it('o curto continua curto ao virar o aparelho, e não conta como o completo', async () => {
		const guardar = vi.fn();
		vi.stubGlobal('localStorage', { getItem: () => null, setItem: guardar });
		const { tour } = await import(ESTADO);

		await tour.iniciar({ curto: true });
		const { motor } = await import(MOTOR);
		expect(motor.passos).toHaveLength(5);
		motor.atualizarPlataforma(390);
		expect(motor.passos).toHaveLength(5);

		await tour.encerrar({ concluido: true });
		expect(guardar).not.toHaveBeenCalled();
		expect(sucesso).toHaveBeenCalledWith(
			'Tour concluído! O completo, com todos os módulos, fica no topo do Início.'
		);
	});

	it('concluir leva ao Início mesmo com a última parada ainda abrindo', async () => {
		const { tour } = await import(ESTADO);
		await tour.iniciar();
		const { motor } = await import(MOTOR);
		motor.irPara('fim');

		// O endereço ainda é /inicio: a última tela não terminou de abrir.
		motor.avancar();

		expect(tour.ativo).toBe(false);
		expect(goto).toHaveBeenCalledWith('/inicio');
	});

	it('o completo, concluído, fica marcado para esta pessoa e dá o emblema', async () => {
		const guardar = vi.fn();
		vi.stubGlobal('localStorage', { getItem: () => null, setItem: guardar });
		const { tour } = await import(ESTADO);
		await tour.iniciar();
		await tour.encerrar({ concluido: true });
		expect(guardar).toHaveBeenCalledWith('eagles:tour-visto:p1', '1');
		expect(sucesso).toHaveBeenCalledWith('Tour concluído! Você pode refazê-lo quando quiser.');
	});

	it('fechar no meio não conta como concluído', async () => {
		const guardar = vi.fn();
		vi.stubGlobal('localStorage', { getItem: () => null, setItem: guardar });
		const { tour } = await import(ESTADO);
		await tour.iniciar();
		await tour.encerrar();
		expect(tour.ativo).toBe(false);
		expect(guardar).not.toHaveBeenCalledWith('eagles:tour-visto:p1', '1');
		expect(sucesso).not.toHaveBeenCalled();
		expect(goto).not.toHaveBeenCalled();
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
