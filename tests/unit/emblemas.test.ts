/** Emblemas: o texto de cada regra, o que a liderança pode salvar e o desenho dos patches. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	CORES,
	FORMAS,
	REGRAS,
	SIMBOLOS,
	comoSeGanha,
	metaDaRegra,
	type Regra
} from '../../src/lib/shared/emblemas';
import { emblemaEntrada, entregaEntrada } from '../../src/lib/shared/emblemas-esquemas';
import { COR, CONTORNO, LINHA, TRACO, desenhoDe } from '../../src/lib/emblemas/desenhos';

const chaves = <T extends object>(o: T) => Object.keys(o) as Array<keyof T & string>;

describe('como se ganha', () => {
	it.each(chaves(REGRAS))('%s tem um texto que cabe no emblema', (regra) => {
		for (const meta of [1, 2, 500]) {
			const texto = comoSeGanha(regra, meta);
			expect(texto).toMatch(/^[A-ZÀ-Ú].+\.$/);
			expect(texto.length).toBeLessThanOrEqual(160);
		}
	});

	it('nas que contam, o número muda a frase', () => {
		expect(comoSeGanha('presencas', 1)).toBe('Vir a um encontro.');
		expect(comoSeGanha('presencas', 10)).toBe('Vir a 10 encontros.');
		expect(comoSeGanha('servicos', 1)).toBe('Servir em um encontro.');
		expect(comoSeGanha('anos', 1)).toBe('Completar um ano nos Eagles.');
		expect(comoSeGanha('anos', 3)).toBe('Completar 3 anos nos Eagles.');
		expect(comoSeGanha('foto', 9)).toBe(comoSeGanha('foto', 1));
	});

	it('só as que contam têm "a partir de"', () => {
		const contam = chaves(REGRAS).filter((r) => REGRAS[r].conta);
		expect(contam.sort()).toEqual(
			['anos', 'momentos', 'presencas', 'respostas', 'servicos', 'tarefas'].sort()
		);
		expect(metaDaRegra('presencas', 4)).toBe(4);
		expect(metaDaRegra('presencas', null)).toBe(1);
		expect(metaDaRegra('foto', 4)).toBeNull();
		expect(metaDaRegra(null, 4)).toBeNull();
	});
});

describe('o que a liderança salva', () => {
	const patch = {
		nome: 'Trouxe um amigo',
		descricao: 'Trazer alguém para conhecer a equipe.',
		simbolo: 'amigos',
		forma: 'selo',
		cor: 'vermelho',
		regra: null,
		meta: null
	} as const;
	const lido = (mudancas: Record<string, unknown> = {}) =>
		emblemaEntrada.safeParse({ ...patch, ...mudancas });

	it('aceita, sem os espaços das pontas', () => {
		const r = lido({ nome: '  Trouxe   um amigo ' });
		expect(r.success && r.data).toEqual({ ...patch, ativo: true });
	});

	it.each([
		['nome curto', { nome: 'A' }],
		['nome longo', { nome: 'a'.repeat(41) }],
		['sem dizer como se ganha', { descricao: '   ' }],
		['texto longo', { descricao: 'a'.repeat(161) }],
		['símbolo que não existe', { simbolo: 'dragao' }],
		['forma que não existe', { forma: 'triangulo' }],
		['cor que não existe', { cor: '#ff0000' }],
		['regra que não existe', { regra: 'pontos' }],
		['contar a partir de zero', { regra: 'presencas', meta: 0 }],
		['número quebrado', { regra: 'presencas', meta: 1.5 }],
		['número que ninguém alcança', { regra: 'presencas', meta: 501 }]
	])('recusa %s', (_caso, mudancas) => {
		expect(lido(mudancas).success).toBe(false);
	});

	it('o número só fica nas regras que contam', () => {
		const semNumero = lido({ regra: 'presencas', meta: null });
		expect(semNumero.success && semNumero.data.meta).toBe(1);
		const semContar = lido({ regra: 'foto', meta: 7 });
		expect(semContar.success && semContar.data.meta).toBeNull();
	});

	it('a entrega é para alguém, com um motivo curto', () => {
		const id = '0194a1f0-0000-7000-8000-000000000001';
		const ok = entregaEntrada.safeParse({ pessoas: [id, id], motivo: '  Trouxe o primo. ' });
		expect(ok.success && ok.data).toEqual({ pessoas: [id], motivo: 'Trouxe o primo.' });
		const semMotivo = entregaEntrada.safeParse({ pessoas: [id], motivo: ' ' });
		expect(semMotivo.success && semMotivo.data.motivo).toBeNull();
		for (const ruim of [
			{ pessoas: [] },
			{ pessoas: ['x'] },
			{ pessoas: [id], motivo: 'a'.repeat(141) }
		])
			expect(entregaEntrada.safeParse(ruim).success).toBe(false);
	});
});

describe('o desenho do patch', () => {
	/** Só comandos e números de caminho SVG: um erro de digitação some com o desenho sem aviso. */
	const CAMINHO = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/;

	it('cada escolha tem o seu desenho', () => {
		for (const s of chaves(SIMBOLOS)) expect(TRACO[s], s).toMatch(CAMINHO);
		for (const f of chaves(FORMAS)) expect(CONTORNO[f], f).toMatch(CAMINHO);
		for (const c of chaves(CORES)) expect(COR[c], c).toBeDefined();
		const repetidos = chaves(SIMBOLOS).filter(
			(s, i, todos) => todos.findIndex((o) => TRACO[o] === TRACO[s]) !== i
		);
		expect(repetidos).toEqual([]);
	});

	it('o que esta versão do app não conhece ainda tem desenho', () => {
		const futuro = desenhoDe({ simbolo: 'dragao', forma: 'nuvem', cor: 'neon' });
		expect(futuro.traco).toMatch(CAMINHO);
		expect(futuro.contorno).toMatch(CAMINHO);
		expect(futuro.cor.fundo).toMatch(/^#[0-9a-f]{6}$/);
	});

	const canal = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
	const luz = (hex: string) => {
		const [r, g, b] = [1, 3, 5].map((i) => canal(parseInt(hex.slice(i, i + 2), 16) / 255));
		return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
	};
	const contraste = (a: string, b: string) => {
		const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m);
		return (x! + 0.05) / (y! + 0.05);
	};
	const tokens = readFileSync('src/lib/styles/tokens.css', 'utf8');
	/** As superfícies dos dois temas em que um patch pode estar. */
	const fundos = [
		...new Set(
			[...tokens.matchAll(/--cor-(?:fundo|superficie[\w-]*): (#[0-9a-f]{6})/g)].map((m) => m[1]!)
		)
	];

	it.each(chaves(CORES))('%s se lê nos dois temas', (cor) => {
		const { fundo, borda } = COR[cor];
		expect(contraste(LINHA, fundo)).toBeGreaterThanOrEqual(4.5);
		expect(fundos.length).toBeGreaterThanOrEqual(8);
		// O patch se destaca pelo pano ou pela borda.
		for (const f of fundos)
			expect(Math.max(contraste(fundo, f), contraste(borda, f)), f).toBeGreaterThanOrEqual(3);
	});
});

/** Só para o TypeScript cobrar uma regra nova aqui também. */
const _todas: Record<Regra, true> = {
	foto: true,
	respostas: true,
	instalou: true,
	alertas: true,
	chegada: true,
	tour: true,
	'ficha-draft': true,
	'app-pronto': true,
	presencas: true,
	servicos: true,
	momentos: true,
	tarefas: true,
	anos: true
};
void _todas;
