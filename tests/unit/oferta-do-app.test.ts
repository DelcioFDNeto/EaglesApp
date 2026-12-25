/**
 * Oferta na hora certa: depois do "Vou" ou do "Posso", o app oferece uma coisa só, a que falta neste
 * aparelho, e "Agora não" vale por 30 dias. O convite de instalar é ouvido desde a abertura do app.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lembretesChegam, ofertaAdiada, proximaOferta } from '../../src/lib/alertas/oferta';
import type { AlertasDaPessoa, Aparelho } from '../../src/lib/alertas/regras';

const fez = vi.fn();
vi.mock('../../src/lib/emblemas/estado.svelte', () => ({ emblemas: { fez } }));

const AQUI = 'https://push.exemplo.test/este-aparelho';
const DIA = 86_400_000;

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
const recebendo = [aparelho({ endpoint: AQUI }), pessoa({ endpoints: [AQUI] })] as const;
const iphone = aparelho({ suporta: false, iphone: true });

describe('o que oferecer', () => {
	it.each([
		['sem alertas aqui: os alertas primeiro', aparelho(), pessoa(), true, 'alertas'],
		['já recebe aqui: instalar', ...recebendo, true, 'instalar'],
		['já recebe e não há o que instalar', ...recebendo, false, null],
		['iPhone fora da tela de início: os passos', iphone, pessoa(), false, 'passos_no_iphone'],
		[
			'iPhone pelo ícone, sem alertas',
			aparelho({ iphone: true, instalado: true }),
			pessoa(),
			false,
			'alertas'
		],
		[
			'iPhone aberto pelo link, de quem já recebe pelo ícone',
			iphone,
			pessoa({ endpoints: ['https://web.push.apple.com/abc'] }),
			false,
			null
		]
	] as const)('%s', (_caso, daqui, minha, podeInstalar, oferta) => {
		expect(proximaOferta(daqui, minha, podeInstalar)).toBe(oferta);
	});

	it.each([
		['notificações desligadas no sistema', aparelho(), pessoa({ notificacoesLigadas: false })],
		['sistema sem chave de envio', aparelho(), pessoa({ chave: null })],
		[
			'a pessoa desligou os alertas em Preferências',
			aparelho(),
			pessoa({ desligadosNasPreferencias: true })
		],
		['bloqueado no navegador', aparelho({ permissao: 'denied' }), pessoa()],
		['navegador sem alertas', aparelho({ suporta: false }), pessoa()],
		['o servidor não respondeu', aparelho(), null]
	] as const)('não oferece alertas que não chegariam: %s', (_caso, daqui, minha) => {
		expect(proximaOferta(daqui, minha, true)).toBe('instalar');
		expect(proximaOferta(daqui, minha, false)).toBeNull();
	});

	it('só promete lembretes quando eles saem de verdade', () => {
		expect(lembretesChegam(pessoa())).toBe(true);
		expect(lembretesChegam(null)).toBe(false);
		expect(lembretesChegam(pessoa({ notificacoesLigadas: false }))).toBe(false);
		expect(lembretesChegam(pessoa({ chave: null }))).toBe(false);
		expect(lembretesChegam(pessoa({ desligadosNasPreferencias: true }))).toBe(false);
	});
});

describe('"Agora não"', () => {
	const AGORA = Date.UTC(2026, 11, 22, 12);

	it.each([
		['nunca dispensou', null, false],
		['dispensou agora', String(AGORA), true],
		['ontem', String(AGORA - DIA), true],
		['faltam segundos para 30 dias', String(AGORA - 30 * DIA + 1000), true],
		['fez 30 dias', String(AGORA - 30 * DIA), false],
		['com o relógio do aparelho adiantado', String(AGORA + 400 * DIA), false],
		['guardado estragado', 'ontem', false]
	])('%s', (_caso, guardado, adiada) => {
		expect(ofertaAdiada(guardado, AGORA)).toBe(adiada);
	});
});

describe('instalar o app', () => {
	const ANDROID = 'Mozilla/5.0 (Linux; Android 14)';
	const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)';
	let janela: EventTarget;

	/** Abre o app do zero num navegador: o módulo guarda o convite enquanto o app está aberto. */
	async function abrir({ agente = ANDROID, instalado = false } = {}) {
		vi.stubGlobal('navigator', { userAgent: agente, maxTouchPoints: 5 });
		janela = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: instalado }) });
		vi.stubGlobal('window', janela);
		const { instalacao } = await import('../../src/lib/alertas/instalacao.svelte');
		instalacao.ouvir();
		return instalacao;
	}

	/** O navegador avisa que dá para instalar. */
	function convidar(outcome: 'accepted' | 'dismissed' = 'accepted') {
		const prompt = vi.fn(async () => {});
		const convite = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
			prompt,
			userChoice: Promise.resolve({ outcome })
		});
		janela.dispatchEvent(convite);
		return { prompt, convite };
	}

	beforeEach(() => {
		vi.resetModules();
		fez.mockClear();
	});
	afterEach(() => vi.unstubAllGlobals());

	it('guarda o convite do navegador para a hora certa', async () => {
		const instalacao = await abrir();
		expect(instalacao.comUmToque).toBe(false);
		const { convite, prompt } = convidar();
		expect(convite.defaultPrevented).toBe(true);
		expect(instalacao.comUmToque).toBe(true);
		expect(prompt).not.toHaveBeenCalled();
	});

	it('o convite serve uma vez só', async () => {
		const instalacao = await abrir();
		const { prompt } = convidar();
		expect(await instalacao.instalar()).toBe(true);
		expect(instalacao.comUmToque).toBe(false);
		expect(await instalacao.instalar()).toBe(false);
		expect(prompt).toHaveBeenCalledOnce();
	});

	it('aceitar já vale o emblema, sem esperar o navegador terminar de instalar', async () => {
		const instalacao = await abrir();
		convidar();
		await instalacao.instalar();
		expect(fez.mock.calls).toEqual([['instalou']]);
	});

	it('quem recusa pode instalar depois, quando o navegador convida de novo', async () => {
		const instalacao = await abrir();
		convidar('dismissed');
		expect(await instalacao.instalar()).toBe(false);
		expect(fez).not.toHaveBeenCalled();
		convidar();
		expect(instalacao.comUmToque).toBe(true);
	});

	it('instalado por outro caminho, o convite some e o emblema é conferido', async () => {
		const instalacao = await abrir();
		convidar();
		expect(fez).not.toHaveBeenCalled();
		janela.dispatchEvent(new Event('appinstalled'));
		expect(instalacao.comUmToque).toBe(false);
		expect(fez.mock.calls).toEqual([['instalou']]);
	});

	it.each([
		['iPhone no Safari', { agente: IPHONE }, true],
		['iPhone, pelo ícone', { agente: IPHONE, instalado: true }, false],
		['Android', {}, false]
	])('%s: por passos?', async (_caso, navegador, porPassos) => {
		expect((await abrir(navegador)).porPassos).toBe(porPassos);
	});
});
