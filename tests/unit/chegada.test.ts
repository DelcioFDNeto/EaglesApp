/**
 * Primeiros passos de quem chega: só o que dá para fazer neste aparelho, e "Agora não" guarda o
 * cartão de vez nele.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OFERTA_DISPENSADA, ofertaAdiada } from '../../src/lib/alertas/oferta';
import type { AlertasDaPessoa, Aparelho } from '../../src/lib/alertas/regras';

const lerAparelho = vi.fn<() => Promise<Aparelho>>();
const buscarAlertasDaPessoa = vi.fn<() => Promise<AlertasDaPessoa | null>>();
vi.mock('../../src/lib/alertas/aparelho', () => ({ lerAparelho, buscarAlertasDaPessoa }));

const { depoisDaRecusa, emblemasGanhosAqui, passosDaChegada, valeEmblema } =
	await import('../../src/lib/chegada/regras');
const { dispensarChegada, prepararChegada } = await import('../../src/lib/chegada/preparo');

const AQUI = 'https://push.exemplo.test/este-aparelho';

const aparelho = (dados: Partial<Aparelho> = {}): Aparelho => ({
	suporta: true,
	iphone: false,
	instalado: false,
	permissao: 'default',
	endpoint: null,
	chave: null,
	...dados
});
const pessoa = (dados: Partial<AlertasDaPessoa> = {}): AlertasDaPessoa => ({
	chave: 'chave-de-envio',
	notificacoesLigadas: true,
	desligadosNasPreferencias: false,
	endpoints: [],
	...dados
});
const iphone = aparelho({ suporta: false, iphone: true });
const nada = { resposta: false, foto: false };

/** `resposta foto✓`: os passos que aparecem, com o visto nos feitos. */
const emTexto = (...dados: Parameters<typeof passosDaChegada>) =>
	passosDaChegada(...dados)
		.map((p) => `${p.chave}${p.feito ? '✓' : ''}`)
		.join(' ');

describe('os passos de quem chega', () => {
	it('tudo por fazer, num aparelho que instala com um toque', () => {
		expect(emTexto(nada, aparelho(), pessoa(), true)).toBe('resposta foto instalar alertas');
	});

	it('os feitos continuam na lista, com o visto', () => {
		const daqui = aparelho({ instalado: true, permissao: 'granted', endpoint: AQUI });
		expect(
			emTexto({ resposta: true, foto: true }, daqui, pessoa({ endpoints: [AQUI] }), false)
		).toBe('resposta✓ foto✓ instalar✓ alertas✓');
	});

	it('o que não se aplica à pessoa não aparece', () => {
		expect(emTexto({ resposta: null, foto: null }, aparelho(), pessoa(), true)).toBe(
			'instalar alertas'
		);
	});

	it.each([
		['notificações desligadas no sistema', aparelho(), pessoa({ notificacoesLigadas: false })],
		['sistema sem chave de envio', aparelho(), pessoa({ chave: null })],
		['alertas desligados em Preferências', aparelho(), pessoa({ desligadosNasPreferencias: true })],
		['bloqueados no navegador', aparelho({ permissao: 'denied' }), pessoa()],
		['navegador sem alertas', aparelho({ suporta: false }), pessoa()],
		['o servidor não respondeu', aparelho(), null]
	] as const)('alertas que não chegariam não viram passo: %s', (_caso, daqui, minha) => {
		expect(emTexto(nada, daqui, minha, true)).toBe('resposta foto instalar');
	});

	it('navegador que não instala não mostra o passo', () => {
		expect(emTexto(nada, aparelho(), pessoa(), false)).toBe('resposta foto alertas');
	});

	it('iPhone: primeiro o ícone, porque os alertas dependem dele', () => {
		expect(emTexto(nada, iphone, pessoa(), false)).toBe('resposta foto instalar');
		expect(emTexto(nada, aparelho({ iphone: true, instalado: true }), pessoa(), false)).toBe(
			'resposta foto instalar✓ alertas'
		);
	});

	it('iPhone aberto pelo link, de quem já recebe pelo ícone', () => {
		const jaTem = pessoa({ endpoints: ['https://web.push.apple.com/abc'] });
		expect(emTexto(nada, iphone, jaTem, false)).toBe('resposta foto instalar✓');
	});
});

describe('os emblemas dos passos', () => {
	const passos = passosDaChegada(nada, aparelho(), pessoa(), false);
	const emblema = {
		id: 'e',
		nome: 'E',
		descricao: 'E',
		simbolo: 'pena',
		forma: 'circulo',
		cor: 'azul'
	};

	it.each([
		['todos valem', { resposta: emblema, foto: emblema, alertas: emblema }, 'Cada passo vale um'],
		['a liderança parou um deles', { foto: emblema }, 'Alguns passos valem um'],
		['o que sobrou é de um passo que este aparelho não tem', { instalar: emblema }, null],
		['nenhum', { completo: emblema }, null],
		['a API de antes dos emblemas', undefined, null]
	] as const)('%s', (_caso, emblemas, comeco) => {
		expect(valeEmblema(passos, emblemas)).toBe(comeco && `${comeco} emblema no seu perfil.`);
	});

	it('o cartão só mostra ganho o do passo feito: o de um passo por fazer ainda pede o aviso', () => {
		const valem = { resposta: { ...emblema, id: 'r' }, foto: { ...emblema, id: 'f' } } as const;
		const com = (chegada: { resposta: boolean; foto: boolean }) =>
			emblemasGanhosAqui(passosDaChegada(chegada, aparelho(), pessoa(), true), valem);
		expect(com({ resposta: false, foto: false })).toEqual([]);
		expect(com({ resposta: false, foto: true })).toEqual(['f']);
		expect(com({ resposta: true, foto: true })).toEqual(['r', 'f']);
		expect(emblemasGanhosAqui(passos)).toEqual([]);
	});
});

describe('preparar o cartão', () => {
	const guardado = new Map<string, string>();

	beforeEach(() => {
		guardado.clear();
		vi.stubGlobal('localStorage', {
			getItem: (k: string) => guardado.get(k) ?? null,
			setItem: (k: string, v: string) => void guardado.set(k, v)
		});
		lerAparelho.mockResolvedValue(aparelho());
		buscarAlertasDaPessoa.mockResolvedValue(pessoa());
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it('traz o que o aparelho e o servidor dizem', async () => {
		expect(await prepararChegada(nada, 'p1')).toEqual({ aparelho: aparelho(), pessoa: pessoa() });
	});

	it('sem nada por fazer, não há cartão', async () => {
		const pronto = { resposta: true, foto: true };
		buscarAlertasDaPessoa.mockResolvedValue(pessoa({ notificacoesLigadas: false }));
		expect(await prepararChegada(pronto, 'p1')).toBeNull();
	});

	it('depois de encerrado, o cartão não volta para esta pessoa', async () => {
		dispensarChegada('p1', []);
		expect(await prepararChegada(nada, 'p1')).toBeNull();
		expect(await prepararChegada(nada, 'p2')).not.toBeNull();
	});

	it.each([
		['completou tudo', [], false],
		['só faltava a foto', ['foto'], false],
		['não quis instalar', ['foto', 'instalar'], true],
		['não quis os alertas', ['alertas'], true]
	] as const)(
		'a oferta depois do "Vou" só se cala para quem a recusou: %s',
		(_c, semEles, cala) => {
			dispensarChegada('p1', [...semEles]);
			expect(ofertaAdiada(guardado.get(OFERTA_DISPENSADA) ?? null, Date.now())).toBe(cala);
		}
	);

	it('servidor que não responde não segura o Início', async () => {
		vi.useFakeTimers();
		buscarAlertasDaPessoa.mockReturnValue(new Promise(() => {}));
		const preparando = prepararChegada(nada, 'p1');
		await vi.advanceTimersByTimeAsync(3_000);
		expect(await preparando).toEqual({ aparelho: aparelho(), pessoa: null });
	});
});

describe('depois do "Agora não"', () => {
	it('diz onde fica cada coisa que faltou', () => {
		expect(depoisDaRecusa(['resposta', 'foto', 'instalar', 'alertas'])).toBe(
			'Tudo bem. Quando quiser, coloque a foto no seu perfil, instale o app pelo Menu e ative os alertas em Notificações.'
		);
		expect(depoisDaRecusa(['alertas'])).toBe(
			'Tudo bem. Quando quiser, ative os alertas em Notificações.'
		);
		expect(depoisDaRecusa(['resposta'])).toBe('Tudo bem.');
	});
});
