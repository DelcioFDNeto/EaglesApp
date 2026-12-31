import { afterEach, describe, expect, it, vi } from 'vitest';
import { ilhaNotificacao, normalizarTipoIlha } from '../../src/lib/alertas/ilha.svelte';
import {
	atualizarSeloApp,
	calcularAlturaTeclado,
	detectarDynamicIsland,
	limparSeloApp
} from '../../src/lib/ios/ambiente.svelte';
import {
	COR_TEMA_CLARO,
	COR_TEMA_ESCURO,
	sincronizarTemaNavegador
} from '../../src/lib/tema.svelte';

function criarDocumentoTema() {
	const classes = new Set<string>();
	const style = { colorScheme: '' };
	const metas = [
		{ content: COR_TEMA_CLARO, media: '(prefers-color-scheme: light)' },
		{ content: COR_TEMA_ESCURO, media: '(prefers-color-scheme: dark)' }
	];
	const doc = {
		documentElement: {
			style,
			classList: {
				add: (c: string) => classes.add(c),
				remove: (c: string) => classes.delete(c),
				contains: (c: string) => classes.has(c)
			}
		},
		querySelectorAll: (seletor: string) => (seletor === 'meta[name="theme-color"]' ? metas : [])
	} as unknown as Document;
	return { doc, metas, classes, style };
}

describe('Integração iOS, Dynamic Island e tema do navegador', () => {
	afterEach(() => {
		ilhaNotificacao.limpar();
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it('identifica Dynamic Island apenas em iPhone PWA com safe-area-inset-top >= 54px', () => {
		expect(detectarDynamicIsland(true, true, 59)).toBe(true);
		expect(detectarDynamicIsland(true, true, 62)).toBe(true);
		expect(detectarDynamicIsland(true, true, 47)).toBe(false); // notch clássico
		expect(detectarDynamicIsland(true, false, 59)).toBe(false); // aba Safari
		expect(detectarDynamicIsland(false, true, 59)).toBe(false); // Android/desktop
	});

	it('calcula a altura do teclado virtual no iOS ignorando pequenas oscilações da barra', () => {
		expect(calcularAlturaTeclado(852, 810, 0)).toBe(0);
		expect(calcularAlturaTeclado(852, 512, 0)).toBe(340);
		expect(calcularAlturaTeclado(852, 512, 20)).toBe(320);
	});

	it('sincroniza theme-color e color-scheme com o tema manual e respeita a Arena ativa', () => {
		const { doc, metas, classes, style } = criarDocumentoTema();

		sincronizarTemaNavegador('escuro', doc);
		expect(style.colorScheme).toBe('dark');
		expect(metas.map((m) => m.content)).toEqual([COR_TEMA_ESCURO, COR_TEMA_ESCURO]);

		sincronizarTemaNavegador('claro', doc);
		expect(style.colorScheme).toBe('light');
		expect(metas.map((m) => m.content)).toEqual([COR_TEMA_CLARO, COR_TEMA_CLARO]);

		sincronizarTemaNavegador('sistema', doc);
		expect(style.colorScheme).toBe('');
		expect(metas.map((m) => m.content)).toEqual([COR_TEMA_CLARO, COR_TEMA_ESCURO]);

		// Com a Arena ativa, não sobrescreve a cor escura da Arena.
		classes.add('arena-ativa');
		metas.forEach((m) => (m.content = '#14080b'));
		sincronizarTemaNavegador('claro', doc);
		expect(metas.map((m) => m.content)).toEqual(['#14080b', '#14080b']);
	});

	it('exibe, deduplica e enfileira notificações na Dynamic Island', () => {
		vi.useFakeTimers();

		expect(normalizarTipoIlha('evento')).toBe('evento');
		expect(normalizarTipoIlha('desconhecido')).toBe('sistema');

		const id1 = ilhaNotificacao.mostrar({
			chave: 'notif-1',
			titulo: 'PG sexta às 19h30',
			texto: 'Confirme sua presença no encontro.',
			href: '/eventos/123',
			tipo: 'evento',
			duracao: 4000
		});
		expect(id1).toBeTruthy();
		expect(ilhaNotificacao.atual?.titulo).toBe('PG sexta às 19h30');
		expect(ilhaNotificacao.atual?.href).toBe('/eventos/123');

		// Mesma chave dentro da janela de deduplicação é ignorada.
		expect(
			ilhaNotificacao.mostrar({
				chave: 'notif-1',
				titulo: 'PG sexta às 19h30',
				tipo: 'evento'
			})
		).toBeNull();

		// Segunda notificação diferente vai para a fila e assume após dispensar a primeira.
		const id2 = ilhaNotificacao.mostrar({
			chave: 'notif-2',
			titulo: 'Nova escala publicada',
			href: '/escalas',
			tipo: 'escala'
		});
		expect(id2).toBeTruthy();
		ilhaNotificacao.dispensar();
		expect(ilhaNotificacao.atual?.saindo).toBe(true);
		vi.advanceTimersByTime(300);
		expect(ilhaNotificacao.atual?.titulo).toBe('Nova escala publicada');
	});

	it('atualiza e limpa o selo numérico do ícone do app quando suportado', () => {
		const setAppBadge = vi.fn().mockResolvedValue(undefined);
		const clearAppBadge = vi.fn().mockResolvedValue(undefined);
		vi.stubGlobal('navigator', { setAppBadge, clearAppBadge });

		atualizarSeloApp(3);
		expect(setAppBadge).toHaveBeenCalledWith(3);

		limparSeloApp();
		expect(clearAppBadge).toHaveBeenCalledTimes(1);
	});
});
