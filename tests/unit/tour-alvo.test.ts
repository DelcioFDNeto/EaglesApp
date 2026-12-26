/** Achar o botão pelo que está escrito nele, e saber de que tela é um endereço. */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ROLE_SEEDS } from '../../src/lib/server/policy/roles';
import { casa } from '../../src/lib/tour/alvo';
import { montarModulos } from '../../src/lib/tour/roteiro';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$lib/sessao.svelte', () => ({ sessao: { dados: null } }));
vi.mock('$lib/transicoes', () => ({ pularProximaTransicao: vi.fn() }));

describe('o nome do botão no roteiro e o texto na tela', () => {
	it('o nome inteiro vale mais do que um começo igual', () => {
		expect(casa('Feriados', 'Feriados')).toBe(2);
		expect(casa('Feriados de 2026', 'Feriados')).toBe(1);
		expect(casa('Avisos (3)', 'Avisos')).toBe(1);
	});

	it('um pedaço de palavra não é o botão, nem com acento', () => {
		expect(casa('Mesa de montagem', 'Mês')).toBe(0);
		expect(casa('Voltar', 'Vou')).toBe(0);
		expect(casa('Sairá', 'Sair')).toBe(0);
		expect(casa('Vou2', 'Vou')).toBe(0);
	});

	it('o nome no meio do texto não conta', () => {
		expect(casa('Ver Agenda', 'Agenda')).toBe(0);
	});
});

describe('de que tela do roteiro é este endereço', async () => {
	const { combina } = await import('../../src/lib/tour/palco');
	const ID = '3f2b8c1e-9a4d-4e57-8b6f-0c1d2e3f4a5b';

	it('a rota escrita é só ela mesma', () => {
		expect(combina('/eventos', '/eventos')).toBe(true);
		expect(combina('/eventos', '/eventos/calendario')).toBe(false);
	});

	it('a página de um encontro, de um subgrupo ou de uma pessoa vale para qualquer um deles', () => {
		expect(combina({ de: 'encontro' }, `/eventos/${ID}`)).toBe(true);
		expect(combina({ de: 'subgrupo' }, `/grupos/${ID}`)).toBe(true);
		expect(combina({ de: 'pessoa' }, `/pessoas/${ID}`)).toBe(true);
	});

	it('uma página irmã, ou de dentro dela, não é ela', () => {
		expect(combina({ de: 'encontro' }, '/eventos/calendario')).toBe(false);
		expect(combina({ de: 'encontro' }, `/eventos/${ID}/editar`)).toBe(false);
		expect(combina({ de: 'encontro' }, `/pessoas/${ID}`)).toBe(false);
	});

	it('a premiação é achada pelo ano, e não se confunde com os áudios', () => {
		expect(combina({ de: 'premiacao' }, '/hall-da-fama/premiacoes/2026')).toBe(true);
		expect(combina({ de: 'premiacao' }, '/hall-da-fama/premiacoes/audios')).toBe(false);
		expect(combina({ de: 'premiacao' }, '/hall-da-fama/premiacoes')).toBe(false);
	});

	it('o emblema é a página dele, e não o cadastro de um novo', () => {
		expect(combina({ de: 'emblema' }, `/emblemas/${ID}`)).toBe(true);
		expect(combina({ de: 'emblema' }, '/emblemas/novo')).toBe(false);
	});

	/** O que o tour não abre, e por quê. Uma tela nova entra no roteiro ou aqui. */
	const DE_FORA: Record<string, string> = {
		'/': 'só leva ao Início',
		'/menu': 'é a gaveta, explicada por cima do Início',
		'/entrar': 'antes de entrar no app',
		'/esqueci-senha': 'antes de entrar no app',
		'/resetar-senha': 'antes de entrar no app',
		'/solicitar-cadastro': 'antes de entrar no app',
		'/cadastro/[token]': 'antes de entrar no app',
		'/convite/[token]': 'antes de entrar no app',
		'/hall-da-fama/cerimonia/[ano]': 'é uma cena, com a ajuda dela',
		'/emblemas/novo': 'o formulário que "Novo emblema" abre',
		'/emblemas/[id]/editar': 'o mesmo formulário, para mudar',
		'/eventos/[id]/editar': 'o mesmo formulário de "Novo evento"',
		'/hall-da-fama/trofeus/novo': 'o formulário que "Cadastrar troféu" abre',
		'/hall-da-fama/trofeus/[id]': 'o mesmo formulário, para mudar',
		'/pessoas/cadastros/[id]': 'a ficha que "Fichas para revisar" abre',
		'/financeiro/eventos/[id]': 'as contas que "Um evento da lista" abre'
	};

	it('toda tela do app está no tour, ou fica de fora por um motivo', () => {
		const telas = (pasta: string, rota = ''): string[] =>
			readdirSync(pasta, { withFileTypes: true }).flatMap((item) => {
				if (item.isDirectory()) return telas(join(pasta, item.name), `${rota}/${item.name}`);
				return item.name === '+page.svelte' ? [rota || '/'] : [];
			});
		const lider = ROLE_SEEDS.find((r) => r.key === 'lider')!.permissions;
		const doTour = montarModulos(lider, 'desktop').flatMap((m) => m.telas.map((t) => t.rota));
		const exemplo = (rota: string) =>
			rota.replace('[id]', ID).replace('[ano]', '2026').replace('[token]', 'convite');

		const doApp = telas(join(process.cwd(), 'src', 'routes'));
		expect(doApp.length).toBeGreaterThan(40);
		const semTour = doApp.filter((rota) => !doTour.some((r) => combina(r, exemplo(rota))));
		expect(semTour.sort()).toEqual(Object.keys(DE_FORA).sort());
	});
});
