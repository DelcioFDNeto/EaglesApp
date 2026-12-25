import { expect, test, type Page } from '@playwright/test';
import {
	abrirCelular,
	autorizacao,
	definirNotificacoes,
	entrarComo,
	idsDe,
	monitorarErros,
	verificarSemOverflow
} from './helpers';

const JOAO = 'João Vitor Cavalcanti';

/** O dia de hoje no fuso da equipe, como o app conta. */
const [ANO, MES, DIA] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' })
	.format(new Date())
	.split('-')
	.map(Number) as [number, number, number];
const MESES = [
	'janeiro',
	'fevereiro',
	'março',
	'abril',
	'maio',
	'junho',
	'julho',
	'agosto',
	'setembro',
	'outubro',
	'novembro',
	'dezembro'
];

async function nascer(page: Page, nome: string, dataNascimento: string | null): Promise<void> {
	const [id] = await idsDe(page, [nome]);
	const salvo = await page.request.patch(`/api/pessoas/${id}`, {
		headers: await autorizacao(page),
		data: { dataNascimento }
	});
	expect(salvo.ok(), await salvo.text()).toBe(true);
}

test.describe('E2E 34 — Aniversariantes', () => {
	test('no dia, quem faz sopra as velas; a equipe dá os parabéns e a liderança avisa', async ({
		page,
		browser
	}) => {
		test.setTimeout(90_000);
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await definirNotificacoes(page, true);
		const dois = (n: number) => String(n).padStart(2, '0');
		await nascer(page, JOAO, `2001-${dois(MES)}-${dois(DIA)}`);

		const joao = await abrirCelular(browser);
		await entrarComo(joao.tela, 'joao@eagles.local');
		await joao.tela.goto('/aniversariantes', { waitUntil: 'networkidle' });
		const festa = joao.tela.getByRole('region', { name: 'Hoje é o seu dia, João!' });
		await expect(festa.getByText('Faça um pedido antes de soprar as velas.')).toBeVisible();
		// Ninguém dá os parabéns a si mesmo.
		await expect(festa.getByRole('link', { name: 'Dar os parabéns' })).toHaveCount(0);
		await festa.getByRole('button', { name: 'Soprar as velas' }).click();
		await expect(festa.locator('canvas')).toBeVisible();
		await expect(festa.getByRole('button', { name: 'Acender de novo' })).toBeVisible();
		await expect(festa.locator('canvas')).toHaveCount(0);
		await verificarSemOverflow(joao.tela, '/aniversariantes no celular');

		// Na segunda visita do dia, as velas já estão acesas, sem a abertura.
		await joao.tela.reload({ waitUntil: 'networkidle' });
		await expect(festa.getByRole('button', { name: 'Soprar as velas' })).toBeVisible();
		await expect(festa).not.toHaveClass(/animar/);
		await joao.fechar();

		await page.goto('/aniversariantes', { waitUntil: 'networkidle' });
		const doJoao = page.getByRole('region', { name: 'Hoje é o dia de João' });
		await expect(doJoao.getByRole('link', { name: 'Dar os parabéns' })).toHaveAttribute(
			'href',
			/^https:\/\/wa\.me\/\d*\?text=Feliz%20anivers%C3%A1rio%2C%20Jo%C3%A3o!/
		);
		await doJoao.getByRole('button', { name: 'Avisar a equipe' }).click();
		await expect(
			page.getByText(/Aviso de aniversário enviado para a equipe|já recebeu o aviso de hoje/)
		).toBeVisible();
		await doJoao.getByRole('link', { name: JOAO }).click();
		await expect(page).toHaveURL(/\/pessoas\//);

		await nascer(page, JOAO, null);
		await definirNotificacoes(page, false);
		erros.verificar();
	});

	test.describe('os meses', () => {
		test.use({ serviceWorkers: 'block' });

		test('anda pelos meses, acha a pessoa pelo dia e se recupera de um erro', async ({ page }) => {
			const seguinte = new Date(Date.UTC(ANO, MES, 1));
			const depois = new Date(Date.UTC(ANO, MES + 1, 1));
			const pessoa = (
				id: string,
				nome: string,
				dia: number,
				mes: number,
				grupo: string | null
			) => ({
				id,
				nome,
				apelido: null,
				idade: null,
				dia,
				mes,
				fotoUrl: null,
				grupo,
				podeAbrirPerfil: false,
				contato: null
			});
			const doMes: Record<number, unknown[]> = {
				[seguinte.getUTCMonth() + 1]: [
					pessoa('a', 'Fulana Prado', 9, seguinte.getUTCMonth() + 1, 'Águias'),
					pessoa('b', 'Ciclano Souza', 9, seguinte.getUTCMonth() + 1, null),
					pessoa('c', 'Beltrano Reis', 21, seguinte.getUTCMonth() + 1, 'Águias')
				]
			};
			let fora = true;
			await page.route('**/api/calendario/aniversariantes?*', (rota) => {
				const mes = Number(new URL(rota.request().url()).searchParams.get('mes'));
				if (mes === depois.getUTCMonth() + 1 && fora) {
					return rota.fulfill({ status: 503, json: { erro: 'O servidor está reiniciando.' } });
				}
				return rota.fulfill({ json: { aniversariantes: doMes[mes] ?? [] } });
			});

			await entrarComo(page, 'leticia@eagles.local');
			await page.goto('/aniversariantes', { waitUntil: 'networkidle' });
			await expect(
				page.getByRole('heading', { name: `Nenhum aniversário em ${MESES[MES - 1]}` })
			).toBeVisible();

			// O próximo está no mês que vem: tocar nele leva até lá.
			const nomeSeguinte = MESES[seguinte.getUTCMonth()]!;
			await page.getByRole('button', { name: /para o aniversário de Fulana e Ciclano/ }).click();
			await expect(page).toHaveURL(
				new RegExp(`mes=${seguinte.getUTCMonth() + 1}&ano=${seguinte.getUTCFullYear()}`)
			);
			const calendario = page.getByRole('group', {
				name: `Aniversários de ${nomeSeguinte}, dia a dia`
			});
			await expect(calendario.getByRole('button')).toHaveCount(2);
			await expect(page.locator('li:focus')).toContainText('Fulana Prado');

			await calendario.getByRole('button', { name: /^21 de .+: Beltrano Reis$/ }).click();
			await expect(page.locator('li:focus')).toContainText('Beltrano Reis');

			// O mês fica no endereço.
			await page.reload({ waitUntil: 'networkidle' });
			await expect(calendario).toBeVisible();

			await page.getByRole('button', { name: 'Próximo mês' }).click();
			await expect(page.getByText('O servidor está reiniciando.')).toBeVisible();
			fora = false;
			await page.getByRole('button', { name: 'Tentar de novo' }).click();
			await expect(
				page.getByRole('heading', {
					name: `Nenhum aniversário em ${MESES[depois.getUTCMonth()]}`
				})
			).toBeVisible();

			await page.getByRole('button', { name: 'Mês atual' }).click();
			await expect(page).toHaveURL(/\/aniversariantes$/);
			await verificarSemOverflow(page, '/aniversariantes');
		});

		test('com movimento reduzido, as velas já estão acesas e o confete não cai', async ({
			page
		}) => {
			const erros = monitorarErros(page);
			await page.emulateMedia({ reducedMotion: 'reduce' });
			await page.route('**/api/calendario/aniversariantes?*', (rota) => {
				const mes = Number(new URL(rota.request().url()).searchParams.get('mes'));
				const deHoje = ['Fulano de Tal', 'Beltrana Moura'].map((nome, i) => ({
					id: `p${i}`,
					nome,
					apelido: null,
					idade: null,
					dia: DIA,
					mes: MES,
					fotoUrl: null,
					grupo: null,
					podeAbrirPerfil: false,
					contato: null
				}));
				return rota.fulfill({ json: { aniversariantes: mes === MES ? deHoje : [] } });
			});
			await entrarComo(page, 'leticia@eagles.local');
			await page.goto('/aniversariantes', { waitUntil: 'networkidle' });
			const festa = page.getByRole('region', { name: 'Hoje é o dia de Fulano e Beltrana' });
			await expect(festa).toHaveClass(/acesas/);
			await festa.getByRole('button', { name: 'Soprar as velas' }).click();
			await expect(festa).toHaveClass(/apagadas/);
			// O confete, quando cai, começa meio segundo depois.
			await page.waitForTimeout(900);
			await expect(festa.locator('canvas')).toHaveCount(0);
			erros.verificar();
		});
	});
});
