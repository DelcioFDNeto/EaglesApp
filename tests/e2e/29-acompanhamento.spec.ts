import { expect, test, type Page } from '@playwright/test';
import type { ParaProcurar } from '../../src/lib/shared/acompanhamento';
import {
	autorizacao,
	cancelarPelaApi,
	criarPelaApi,
	daquiADias,
	entrarComo,
	garantirFlagLigada,
	monitorarErros,
	verificarSemOverflow
} from './helpers';

const lista = (page: Page) => page.getByRole('region', { name: 'Vale procurar' });

/** Cadastra um visitante e registra que ele veio a três encontros. */
async function visitanteQueVoltou(page: Page, nome: string) {
	const headers = await autorizacao(page);
	const criada = await page.request.post('/api/pessoas', {
		headers,
		data: { nome, estagio: 'visitante' }
	});
	expect(criada.ok(), await criada.text()).toBe(true);
	const { id: personId } = (await criada.json()).pessoa;
	const encontros: string[] = [];
	for (const dias of [-21, -14, -7]) {
		const id = await criarPelaApi(page, {
			title: 'Encontro de quem voltou (E2E)',
			startsAt: daquiADias(dias, 19, 0).toISOString()
		});
		const veio = await page.request.post(`/api/eventos/${id}/presenca`, {
			headers,
			data: { personId }
		});
		expect(veio.ok(), await veio.text()).toBe(true);
		encontros.push(id);
	}
	return { personId, encontros };
}

/** A resposta de verdade, com a lista trocada; `undefined` é a API de antes desta lista. */
async function simularLista(page: Page, procurar: ParaProcurar[] | undefined) {
	await page.unrouteAll({ behavior: 'wait' });
	await page.route(
		(url) => url.pathname === '/api/frequencia',
		async (rota) => {
			const resposta = await rota.fetch();
			await rota.fulfill({ response: resposta, json: { ...(await resposta.json()), procurar } });
		}
	);
}

test.describe('E2E 29 — Vale procurar', () => {
	// As respostas simuladas não passariam pelo service worker.
	test.use({ serviceWorkers: 'block', viewport: { width: 320, height: 700 } });

	test('o visitante que voltou aparece em Frequência, e o Asa responde o mesmo', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await garantirFlagLigada(page, /Assistente de IA/i);
		const nome = 'Beltrana de Visita (E2E)';
		const { personId, encontros } = await visitanteQueVoltou(page, nome);

		await page.goto('/frequencia', { waitUntil: 'networkidle' });
		const linha = lista(page).getByRole('listitem').filter({ hasText: nome });
		await expect(linha).toContainText(
			`Visitante, veio 3 vezes, a última em ${daquiADias(-7, 19, 0).getDate()} de `
		);
		// O período é do relatório: a lista é sempre dos últimos 60 dias.
		const relatorio = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/frequencia');
		await page.getByRole('radio', { name: '30 dias' }).click();
		await relatorio;
		await expect(linha).toContainText('veio 3 vezes');
		await verificarSemOverflow(page, 'vale-procurar-320');

		await page.getByRole('button', { name: 'Asa, assistente', exact: true }).click();
		const painel = page.getByRole('dialog', { name: 'Asa', exact: true });
		const campo = painel.getByRole('textbox', { name: 'Mensagem' });
		await campo.fill('Quem está sumido?');
		await campo.press('Enter');
		await expect(painel.getByText(`${nome}: visitante frequente (3+ vezes)`)).toBeVisible();
		await painel.getByRole('button', { name: 'Fechar' }).click();

		await linha.getByRole('link', { name: nome }).click();
		await expect(page).toHaveURL(new RegExp(`/pessoas/${personId}$`));
		await expect(page.getByRole('heading', { level: 1, name: nome })).toBeVisible();

		// Encontro cancelado não conta.
		for (const id of encontros) await cancelarPelaApi(page, id);
		await page.goto('/frequencia', { waitUntil: 'networkidle' });
		await expect(page.getByRole('radiogroup', { name: 'Período' })).toBeVisible();
		await expect(page.getByRole('main').getByText(nome)).toHaveCount(0);
		erros.verificar();
	});

	test('lista longa mostra cinco nomes, e o resto a um toque', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		const sumidos = Array.from({ length: 7 }, (_, i) => ({
			id: `018f0000-0000-7000-8000-00000000010${i}`,
			nome: `${'ABCDEFG'[i]} de Souza Albuquerque Cavalcanti Nascimento Figueiredo`,
			sinal: 'afastamento' as const,
			vezes: 0,
			ultima: i === 0 ? '2024-03-03T15:00:00.000Z' : null
		}));
		await simularLista(page, [
			{
				id: '018f0000-0000-7000-8000-000000000109',
				nome: 'Zuleica Visitante',
				sinal: 'visitante_pronto',
				vezes: 4,
				ultima: '2024-03-03T15:00:00.000Z'
			},
			...sumidos
		]);
		await page.goto('/frequencia', { waitUntil: 'networkidle' });
		const nomes = lista(page).getByRole('listitem');
		await expect(nomes).toHaveCount(5);
		await expect(nomes.nth(0)).toContainText(
			'Visitante, veio 4 vezes, a última em 3 de março de 2024'
		);
		await expect(nomes.nth(1)).toContainText('Última presença em 3 de março de 2024');
		await expect(nomes.nth(2)).toContainText('Nenhuma presença registrada');
		await verificarSemOverflow(page, 'vale-procurar-longa-320');

		await lista(page).getByRole('button', { name: 'Ver mais 3', exact: true }).click();
		await expect(nomes).toHaveCount(8);
		await lista(page).getByRole('button', { name: 'Ver menos', exact: true }).click();
		await expect(nomes).toHaveCount(5);

		// Ninguém para procurar, ou o servidor de antes: a tela é a de sempre.
		for (const semLista of [[], undefined]) {
			await simularLista(page, semLista);
			await page.reload({ waitUntil: 'networkidle' });
			await expect(page.getByRole('radiogroup', { name: 'Período' })).toBeVisible();
			await expect(lista(page)).toHaveCount(0);
		}
		erros.verificar();
	});
});
