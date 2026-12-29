/**
 * Ao abrir o app, a moldura (menu, sino, saudação) aparece com a última cópia do aparelho e se
 * acerta quando a resposta chega.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Inicio } from '../../src/lib/api';

type Resposta = { dados: Inicio; copiaDe?: number };
let copia: Inicio | null;
let responder: (resposta: Resposta) => void;
let falhar: () => void;
const renovarSessao = vi.fn(async () => {});

vi.mock('../../src/lib/renovar-sessao', () => ({ renovarSessao: () => renovarSessao() }));
vi.mock('../../src/lib/api', () => ({
	api: {},
	limparCacheFotos: () => {},
	apiCache: {
		abrirInicio: (mostrarCopia: (copia: Required<Resposta>) => void) =>
			new Promise<Resposta>((ok, erro) => {
				responder = ok;
				falhar = () => erro(new Error('O servidor não conseguiu responder.'));
				if (copia) mostrarCopia({ dados: copia, copiaDe: 1 });
			})
	}
}));

const inicio = (campos: Partial<Inicio> = {}) =>
	({
		pessoaId: 'p-1',
		nome: 'Fulano de Tal',
		papeis: ['membro'],
		permissoes: ['event.view'],
		notificacoesNaoLidas: 3,
		proximoEvento: null,
		...campos
	}) as Inicio;

async function abrirApp() {
	vi.resetModules();
	const { sessao } = await import('../../src/lib/sessao.svelte');
	return { sessao, aberto: sessao.carregar() };
}

beforeEach(() => {
	copia = null;
	renovarSessao.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe('a moldura ao abrir', () => {
	it('mostra a última cópia na hora, e o que o servidor disser quando a resposta chega', async () => {
		copia = inicio();
		const { sessao, aberto } = await abrirApp();
		expect(sessao.dados?.nome).toBe('Fulano de Tal');
		expect(sessao.notificacoesNaoLidas).toBe(3);
		expect(sessao.carregando).toBe(true);

		responder({ dados: inicio({ notificacoesNaoLidas: 5, permissoes: ['event.manage'] }) });
		await aberto;
		expect(sessao.dados?.permissoes).toEqual(['event.manage']);
		expect(sessao.notificacoesNaoLidas).toBe(5);
		expect(sessao.carregando).toBe(false);
	});

	it('a senha provisória só vale dita pelo servidor: na cópia, a pessoa pode já ter criado a dela', async () => {
		copia = inicio({ trocarSenha: true });
		const { sessao, aberto } = await abrirApp();
		expect(sessao.dados?.trocarSenha).toBe(false);

		responder({ dados: inicio({ trocarSenha: true }) });
		await aberto;
		expect(sessao.dados?.trocarSenha).toBe(true);
	});

	it('se a resposta não vem, fica a cópia, também sem mandar trocar a senha', async () => {
		const { sessao, aberto } = await abrirApp();
		responder({ dados: inicio({ trocarSenha: true }), copiaDe: 1 });
		await aberto;
		expect(sessao.dados).toMatchObject({ nome: 'Fulano de Tal', trocarSenha: false });
		expect(sessao.carregando).toBe(false);
	});

	it('a cópia não pede nada ao servidor: a sessão se renova com a resposta', async () => {
		copia = inicio();
		const { aberto } = await abrirApp();
		expect(renovarSessao).not.toHaveBeenCalled();
		responder({ dados: inicio() });
		await aberto;
		expect(renovarSessao).toHaveBeenCalledTimes(1);
	});

	it('quem espera a sessão recebe o que o servidor disse, e não a cópia', async () => {
		copia = inicio({ permissoes: ['event.view'] });
		const { sessao } = await abrirApp();
		let pronta = false;
		const espera = sessao.carregar().then(() => (pronta = true));
		await Promise.resolve();
		expect(pronta).toBe(false);
		responder({ dados: inicio({ permissoes: ['event.view', 'person.view'] }) });
		await espera;
		expect(sessao.dados?.permissoes).toContain('person.view');
	});

	it('sem cópia e sem resposta, a moldura sabe que não vem mais nada', async () => {
		const { sessao, aberto } = await abrirApp();
		expect(sessao.carregando).toBe(true);
		falhar();
		await aberto;
		expect(sessao.dados).toBeNull();
		expect(sessao.carregando).toBe(false);
	});
});
