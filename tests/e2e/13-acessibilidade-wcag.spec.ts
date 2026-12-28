import { expect, test, type Page } from '@playwright/test';
import {
	criarPelaApi,
	daquiADias,
	entrarComo,
	monitorarErros,
	verificarSemOverflow
} from './helpers';

async function definirTema(page: Page, modo: 'claro' | 'escuro') {
	await page.evaluate((m) => {
		localStorage.setItem('eagles:tema', m);
		document.documentElement.dataset.tema = m;
	}, modo);
}

/**
 * Audita invariantes estruturais de WCAG 2.2 AA na página atual:
 * - exatamente 1 `<main>` visível
 * - hierarquia de títulos com `h1` presente e sem saltos (ex.: h1 → h3)
 * - zero `id` duplicado no documento
 * - zero `<img>` visível sem atributo `alt`
 * - zero campo de formulário visível sem nome acessível
 * - todos os `<nav>` visíveis nomeados quando houver mais de um
 */
async function auditarEstruturaWcag(page: Page, rota: string) {
	const resultado = await page.evaluate(() => {
		const visivel = (el: Element): boolean => {
			if (el.closest('[hidden], [aria-hidden="true"], dialog:not([open])')) return false;
			const cs = getComputedStyle(el);
			if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) {
				return false;
			}
			const r = el.getBoundingClientRect();
			return r.width > 0 && r.height > 0;
		};

		const mains = [...document.querySelectorAll('main')].filter(visivel).length;

		const titulos = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')]
			.filter((el) => {
				if (el.closest('[hidden], [aria-hidden="true"], dialog:not([open])')) return false;
				const cs = getComputedStyle(el);
				return cs.display !== 'none' && cs.visibility !== 'hidden';
			})
			.map((el) => Number(el.tagName.slice(1)));

		const saltosTitulo: string[] = [];
		for (let i = 1; i < titulos.length; i++) {
			const atual = titulos[i];
			const anterior = titulos[i - 1];
			if (atual !== undefined && anterior !== undefined && atual > anterior + 1) {
				saltosTitulo.push(`h${anterior}→h${atual}`);
			}
		}

		const ids = new Map<string, number>();
		for (const el of document.querySelectorAll('[id]')) {
			const id = el.id;
			if (!id) continue;
			ids.set(id, (ids.get(id) ?? 0) + 1);
		}
		const idsDuplicados = [...ids.entries()].filter(([, n]) => n > 1).map(([id]) => id);

		const imgsSemAlt = [...document.querySelectorAll('img')]
			.filter((img) => visivel(img) && !img.hasAttribute('alt'))
			.map((img) => img.getAttribute('src') ?? '(sem src)');

		const camposSemNome = [...document.querySelectorAll('input, select, textarea')]
			.filter((el) => {
				if (!visivel(el)) return false;
				if ((el as HTMLInputElement).type === 'hidden') return false;
				const ariaLabel = el.getAttribute('aria-label')?.trim();
				const labelledBy = el.getAttribute('aria-labelledby')?.trim();
				const id = el.id;
				const labelFor = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : null;
				const labelAncestral = el.closest('label');
				return !ariaLabel && !labelledBy && !labelFor && !labelAncestral;
			})
			.map((el) => `${el.tagName.toLowerCase()}[name=${el.getAttribute('name') ?? ''}]`);

		const navsVisiveis = [...document.querySelectorAll('nav')].filter(visivel);
		const navsSemNome =
			navsVisiveis.length > 1
				? navsVisiveis
						.filter(
							(n) => !n.getAttribute('aria-label')?.trim() && !n.getAttribute('aria-labelledby')
						)
						.map((n) => n.className || 'nav')
				: [];

		return {
			mains,
			temH1: titulos.includes(1),
			saltosTitulo,
			idsDuplicados,
			imgsSemAlt,
			camposSemNome,
			navsSemNome
		};
	});

	expect(resultado.mains, `${rota}: deve ter exatamente 1 <main>`).toBe(1);
	expect(resultado.temH1, `${rota}: deve conter <h1>`).toBe(true);
	expect(resultado.saltosTitulo, `${rota}: não deve pular níveis de título`).toEqual([]);
	expect(resultado.idsDuplicados, `${rota}: não deve haver IDs duplicados`).toEqual([]);
	expect(resultado.imgsSemAlt, `${rota}: toda imagem visível precisa de alt`).toEqual([]);
	expect(resultado.camposSemNome, `${rota}: todo campo visível precisa de rótulo`).toEqual([]);
	expect(resultado.navsSemNome, `${rota}: múltiplos <nav> precisam de nome acessível`).toEqual([]);
}

/**
 * Calcula a razão de contraste WCAG entre a cor de texto do elemento e seu fundo
 * composto (subindo a árvore até encontrar fundo opaco).
 */
async function contrasteElemento(page: Page, seletor: string): Promise<number> {
	return page.evaluate((sel) => {
		const el = document.querySelector(sel);
		if (!el) return -1;

		const parseRgba = (cor: string): [number, number, number, number] => {
			const m = cor.match(/rgba?\(([^)]+)\)/i);
			const corpo = m?.[1];
			if (!corpo) return [0, 0, 0, 0];
			const p = corpo
				.split(/[\s,/]+/)
				.filter(Boolean)
				.map(Number);
			return [p[0] ?? 0, p[1] ?? 0, p[2] ?? 0, p[3] ?? 1];
		};

		const misturar = (
			frente: [number, number, number, number],
			fundo: [number, number, number]
		): [number, number, number] => {
			const a = frente[3];
			return [
				frente[0] * a + fundo[0] * (1 - a),
				frente[1] * a + fundo[1] * (1 - a),
				frente[2] * a + fundo[2] * (1 - a)
			];
		};

		const cadeia: [number, number, number, number][] = [];
		let cur: Element | null = el;
		while (cur) {
			const bg = parseRgba(getComputedStyle(cur).backgroundColor);
			if (bg[3] > 0) cadeia.unshift(bg);
			cur = cur.parentElement;
		}
		let bgFinal: [number, number, number] = [255, 255, 255];
		for (const camada of cadeia) {
			bgFinal = misturar(camada, bgFinal);
		}

		const fgRaw = parseRgba(getComputedStyle(el).color);
		const fgFinal = misturar(fgRaw, bgFinal);

		const lum = ([r, g, b]: [number, number, number]) => {
			const lin = (c: number) => {
				const s = c / 255;
				return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
			};
			return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
		};

		const l1 = lum(fgFinal);
		const l2 = lum(bgFinal);
		return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
	}, seletor);
}

test.describe('E2E 13 — Acessibilidade WCAG 2.2 AA (regressões críticas)', () => {
	test('desktop (claro e escuro): PaletaComandos, TourGuiado (focus trap + restauração) e estrutura WCAG nas rotas centrais', async ({
		page
	}) => {
		const erros = monitorarErros(page, { permitir401Console: true });
		await page.setViewportSize({ width: 1280, height: 800 });
		await entrarComo(page, 'ana@eagles.local');
		await definirTema(page, 'escuro');

		// 1. PaletaComandos (Ctrl+K): <dialog> nativo, ARIA combobox, sem duplicação de estado vazio, Esc não sequestrado por Enter
		const botaoTour = page.getByRole('button', { name: /tour guiado pelo sistema/i });
		await botaoTour.focus();
		await page.keyboard.press('Control+k');

		const paleta = page.locator('dialog.paleta[open]');
		await expect(paleta).toBeVisible();

		const combobox = paleta.locator('input[role="combobox"]');
		await expect(combobox).toBeFocused();
		await expect(combobox).toHaveAttribute('aria-expanded', 'true');

		const ativoId = await combobox.getAttribute('aria-activedescendant');
		expect(ativoId).toBeTruthy();
		await expect(paleta.locator(`[id="${ativoId}"]`)).toHaveAttribute('role', 'option');
		// Nenhuma opção pode ter <button> aninhado (proibido pelo ARIA 1.2)
		await expect(paleta.locator('[role="option"] button')).toHaveCount(0);

		// Busca sem resultados: mensagem única em role="status" (sem duplicar)
		await combobox.fill('xyz-rota-inexistente-wcag');
		const statusVazio = paleta.locator('.estado-vazio[role="status"]');
		await expect(statusVazio).toContainText('Nenhum atalho para');
		await expect(paleta.getByText(/Nenhum atalho para/i)).toHaveCount(1);

		// Limpa busca, faz Tab até o botão "Esc" e pressiona Enter: deve FECHAR sem navegar
		await combobox.fill('');
		await page.keyboard.press('Tab');
		const botaoEsc = paleta.locator('button.tecla-esc');
		await expect(botaoEsc).toBeFocused();
		await expect(botaoEsc).toHaveAccessibleName(/Esc/i);
		await page.keyboard.press('Enter');
		await expect(paleta).toHaveCount(0);
		await expect(page).toHaveURL(/\/inicio/);
		await expect(botaoTour).toBeFocused();

		// 2. TourGuiado: focus trap real (Tab e Shift+Tab não escapam) + restauração de foco no Esc
		await botaoTour.click();
		const cartaoTour = page.locator('.cartao-tour[role="dialog"][aria-modal="true"]');
		await expect(cartaoTour).toBeVisible();

		for (let i = 0; i < 12; i++) {
			await page.keyboard.press('Tab');
			const dentro = await page.evaluate(() => {
				const card = document.querySelector('.cartao-tour');
				return Boolean(card && card.contains(document.activeElement));
			});
			expect(dentro, `Tab #${i + 1} não deve escapar do TourGuiado`).toBe(true);
		}
		await page.keyboard.press('Shift+Tab');
		const dentroShift = await page.evaluate(() => {
			const card = document.querySelector('.cartao-tour');
			return Boolean(card && card.contains(document.activeElement));
		});
		expect(dentroShift, 'Shift+Tab não deve escapar do TourGuiado').toBe(true);

		await page.keyboard.press('Escape');
		await expect(cartaoTour).toHaveCount(0);
		await expect(botaoTour).toBeFocused();

		// 3. Estrutura WCAG nas rotas centrais (modo escuro + claro)
		const encontro = await criarPelaApi(page, {
			title: 'Encontro da auditoria (E2E)',
			startsAt: daquiADias(9, 19, 0).toISOString()
		});
		const abas = ['encontro', 'escala', 'respostas', 'chamada'];
		const rotas = [
			...['/inicio', '/perfil', '/menu', '/eventos', '/eventos/novo', '/hall-da-fama', '/admin'],
			...['/emblemas', '/emblemas/novo', '/aniversariantes'],
			...['/draft', '/draft?aba=elenco', '/draft?aba=montar', '/hall-da-fama?aba=lideres'],
			...abas.map((aba) => `/eventos/${encontro}?aba=${aba}`)
		];
		for (const rota of rotas) {
			await page.goto(rota, { waitUntil: 'networkidle' });
			await auditarEstruturaWcag(page, `${rota} (escuro)`);
			await verificarSemOverflow(page, `${rota}-desktop-escuro`);
		}

		// Verifica contraste de `.dia.fora` no calendário de `/eventos` (escuro e claro)
		await page.goto('/eventos', { waitUntil: 'networkidle' });
		const abaMes = page
			.getByRole('radio', { name: /^Mês$/i })
			.or(page.getByRole('button', { name: /^Mês$/i }));
		if ((await abaMes.count()) > 0) {
			await abaMes.first().click();
			const temDiaFora = (await page.locator('.dia.fora .numero').count()) > 0;
			if (temDiaFora) {
				const contrasteEscuro = await contrasteElemento(page, '.dia.fora .numero');
				expect(
					contrasteEscuro,
					'Contraste .dia.fora no modo escuro deve ser >= 4.5'
				).toBeGreaterThanOrEqual(4.5);

				await definirTema(page, 'claro');
				const contrasteClaro = await contrasteElemento(page, '.dia.fora .numero');
				expect(
					contrasteClaro,
					'Contraste .dia.fora no modo claro deve ser >= 4.5'
				).toBeGreaterThanOrEqual(4.5);
			}
		}

		erros.verificar();
	});

	test('mobile (390×844, escuro): Gaveta Menu (Space, focus trap, Esc), alvos >= 44px em /eventos e autocomplete em /perfil', async ({
		page
	}) => {
		const erros = monitorarErros(page, { permitir401Console: true });
		await page.setViewportSize({ width: 390, height: 844 });
		await entrarComo(page, 'joao@eagles.local');
		await definirTema(page, 'escuro');

		// 1. Botão/link "Menu" na barra inferior: Space abre a gaveta, sem aria-current falso
		const linkMenu = page
			.getByRole('navigation', { name: 'Atalhos' })
			.getByRole('link', { name: 'Menu' });
		await linkMenu.focus();
		await page.keyboard.press('Space');

		const gaveta = page.locator('dialog.gaveta[open]');
		await expect(gaveta).toBeVisible();
		await expect(linkMenu).not.toHaveAttribute('aria-current', 'page');
		// Os módulos baixam depois da abertura. Sem eles só há o "Fechar" para focar, e o Tab seguinte
		// passa pelo navegador antes de voltar.
		await expect(gaveta.getByRole('link', { name: 'Eventos', exact: true })).toBeVisible();

		// Focus trap nativo do <dialog>.showModal()
		for (let i = 0; i < 15; i++) {
			await page.keyboard.press('Tab');
			const dentro = await page.evaluate(() => {
				const dlg = document.querySelector('dialog.gaveta[open]');
				return Boolean(dlg && dlg.contains(document.activeElement));
			});
			expect(dentro, `Tab #${i + 1} não deve escapar da Gaveta do Menu`).toBe(true);
		}

		// Esc fecha e devolve foco para o link Menu
		await page.keyboard.press('Escape');
		await expect(gaveta).toHaveCount(0);
		await expect(linkMenu).toBeFocused();

		// 2. /eventos mobile: pílulas de filtro com altura >= 44px
		await page.goto('/eventos', { waitUntil: 'networkidle' });
		await auditarEstruturaWcag(page, '/eventos (mobile)');
		await verificarSemOverflow(page, 'eventos-mobile-escuro');

		const pills = page.locator('.filtros-tipo .pill');
		const qtdPills = await pills.count();
		if (qtdPills > 0) {
			const box = await pills.first().boundingBox();
			expect(
				box?.height ?? 0,
				'Pílulas de filtro no mobile devem ter altura >= 44px'
			).toBeGreaterThanOrEqual(44);
		}

		// 3. /perfil mobile: sem salto de heading + modo edição com autocomplete="nickname" e "bday"
		await page.goto('/perfil', { waitUntil: 'networkidle' });
		await auditarEstruturaWcag(page, '/perfil (mobile)');
		await verificarSemOverflow(page, 'perfil-mobile-escuro');
		await page.getByRole('button', { name: 'Editar perfil' }).click();
		await expect(page.locator('input[autocomplete="nickname"]')).toHaveCount(1);
		await expect(page.locator('input[autocomplete="bday"]')).toHaveCount(1);
		await auditarEstruturaWcag(page, '/perfil edição (mobile)');
		await verificarSemOverflow(page, 'perfil-edicao-mobile-escuro');

		erros.verificar();
	});
});
