/**
 * Como toda tela carrega: esqueleto na primeira vez, o motivo e "Tentar de novo" quando falha, e no
 * lugar, em silêncio, quando os dados podem ter mudado sem ela.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

let aoAbrir: Array<() => void | (() => void)>;
vi.mock('svelte', async (original) => ({
	...(await original<typeof import('svelte')>()),
	onMount: (fn: () => void | (() => void)) => void aoAbrir.push(fn)
}));
let telas: Set<(gravou: boolean) => void>;
vi.mock('../../src/lib/mudancas', () => ({
	aoMudar: (recarregar: (gravou: boolean) => void) => {
		telas.add(recarregar);
		return () => telas.delete(recarregar);
	}
}));
let gravacoes: number;
vi.mock('../../src/lib/api', () => ({ gravacoes: () => gravacoes }));

import { carregamento } from '../../src/lib/carregamento.svelte';

type Pedido = { entregar: (dados: string) => void; falhar: (erro: unknown) => void };
let pedidos: Pedido[];
let naTela: string[];

/** Abre uma tela. Cada pedido dela só termina quando o teste manda. */
function abrirTela(opcoes: { podeAtualizar?: () => boolean; formulario?: boolean } = {}) {
	const tela = carregamento({
		buscar: () =>
			new Promise<string>((entregar, falhar) => void pedidos.push({ entregar, falhar })),
		mostrar: (dados) => void naTela.push(dados),
		...opcoes
	});
	const fechar = aoAbrir.map((fn) => fn());
	void tela.carregar();
	return { tela, fechar: () => fechar.forEach((f) => f?.()) };
}
const voltarAoApp = () => telas.forEach((recarregar) => recarregar(false));
const oAsaGravou = () => telas.forEach((recarregar) => recarregar(true));
const assentar = () => new Promise((pronto) => setTimeout(pronto));

async function abrirCarregada(opcoes?: Parameters<typeof abrirTela>[0]) {
	const aberta = abrirTela(opcoes);
	pedidos[0]!.entregar('de antes');
	await assentar();
	return aberta;
}

beforeEach(() => {
	aoAbrir = [];
	telas = new Set();
	pedidos = [];
	naTela = [];
	gravacoes = 0;
});

describe('a primeira vez', () => {
	it('espera, e mostra quando a resposta chega', async () => {
		const { tela } = abrirTela();
		expect(tela).toMatchObject({ carregando: true, carregou: false, erro: undefined });
		pedidos[0]!.entregar('a lista');
		await assentar();
		expect(naTela).toEqual(['a lista']);
		expect(tela).toMatchObject({ carregando: false, carregou: true, erro: undefined });
	});

	it('se falha, diz o motivo, que fica até a nova tentativa responder', async () => {
		const { tela } = abrirTela();
		pedidos[0]!.falhar(new Error('Sem conexão. Tente de novo quando a internet voltar.'));
		await assentar();
		expect(tela.carregou).toBe(false);
		expect(tela.erro).toBe('Sem conexão. Tente de novo quando a internet voltar.');

		void tela.carregar();
		expect(tela.erro).toMatch(/Sem conexão/);
		pedidos[1]!.entregar('a lista');
		await assentar();
		expect(tela).toMatchObject({ carregou: true, erro: undefined });
	});

	it.each([
		['da rede', new TypeError('Failed to fetch')],
		['do prazo', new DOMException('signal is aborted without reason', 'AbortError')],
		['que não é erro', 'boom']
	])('a mensagem em inglês %s não chega à pessoa', async (_caso, erro) => {
		const { tela } = abrirTela();
		pedidos[0]!.falhar(erro);
		await assentar();
		expect(tela.erro).toMatch(/^O servidor não conseguiu responder/);
	});
});

describe('carregar de novo a pedido da pessoa', () => {
	it('se falha com a tela já montada, o que estava nela continua, com o motivo', async () => {
		const { tela } = await abrirCarregada();
		void tela.carregar();
		pedidos[1]!.falhar(new Error('O servidor não respondeu.'));
		await assentar();
		expect(tela).toMatchObject({ carregou: true, erro: 'O servidor não respondeu.' });
		expect(naTela).toEqual(['de antes']);
	});

	it('com outro filtro, a lista antiga sai: espera a nova', async () => {
		const { tela } = await abrirCarregada();
		void tela.recomecar();
		expect(tela).toMatchObject({ carregando: true, carregou: false, erro: undefined });
	});

	it('só a resposta do último pedido entra', async () => {
		const { tela } = await abrirCarregada();
		void tela.carregar();
		void tela.carregar();
		pedidos[2]!.entregar('o último');
		await assentar();
		pedidos[1]!.entregar('o anterior');
		await assentar();
		expect(naTela).toEqual(['de antes', 'o último']);
	});
});

describe('ao voltar para o app', () => {
	it('troca no lugar, sem esqueleto', async () => {
		const { tela } = await abrirCarregada();
		voltarAoApp();
		expect(tela.carregando).toBe(false);
		pedidos[1]!.entregar('de agora');
		await assentar();
		expect(naTela).toEqual(['de antes', 'de agora']);
	});

	it('se não der, fica como estava, sem erro que a pessoa não pediu', async () => {
		const { tela } = await abrirCarregada();
		voltarAoApp();
		pedidos[1]!.falhar(new Error('Sem conexão.'));
		await assentar();
		expect(tela).toMatchObject({ carregou: true, erro: undefined });
		expect(naTela).toEqual(['de antes']);
	});

	it('a tela que não tinha carregado se carrega sozinha', async () => {
		const { tela } = abrirTela();
		pedidos[0]!.falhar(new Error('Sem conexão.'));
		await assentar();
		voltarAoApp();
		pedidos[1]!.entregar('a lista');
		await assentar();
		expect(tela).toMatchObject({ carregou: true, erro: undefined });
	});

	it('não passa na frente do que a pessoa pediu', async () => {
		const { tela } = await abrirCarregada();
		void tela.carregar();
		voltarAoApp();
		expect(pedidos).toHaveLength(2);
		pedidos[1]!.falhar(new Error('Sem conexão.'));
		await assentar();
		expect(tela.erro).toBe('Sem conexão.');
	});

	it('o que a pessoa pede depois vale mais que a atualização', async () => {
		const { tela } = await abrirCarregada();
		voltarAoApp();
		void tela.carregar();
		pedidos[2]!.entregar('o que a pessoa pediu');
		pedidos[1]!.entregar('a atualização');
		await assentar();
		expect(naTela).toEqual(['de antes', 'o que a pessoa pediu']);
	});

	it('a resposta que saiu do servidor antes de a pessoa gravar algo não entra: pede de novo', async () => {
		await abrirCarregada();
		voltarAoApp();
		gravacoes += 1;
		pedidos[1]!.entregar('de antes de gravar');
		await assentar();
		expect(naTela).toEqual(['de antes']);
		pedidos[2]!.entregar('com o que foi gravado');
		await assentar();
		expect(naTela).toEqual(['de antes', 'com o que foi gravado']);
	});

	it('com a pessoa gravando sem parar, desiste: a tela já mostra o que ela fez', async () => {
		await abrirCarregada();
		voltarAoApp();
		for (let i = 1; i <= 3; i++) {
			gravacoes += 1;
			pedidos[i]!.entregar('velha');
			await assentar();
		}
		expect(pedidos).toHaveLength(4);
		expect(naTela).toEqual(['de antes']);
	});

	it('o que a pessoa já está editando não troca; o que não tinha vindo, vem', async () => {
		const { tela } = abrirTela({ formulario: true });
		pedidos[0]!.falhar(new Error('Sem conexão.'));
		await assentar();
		voltarAoApp();
		pedidos[1]!.entregar('para editar');
		await assentar();
		expect(tela.carregou).toBe(true);

		voltarAoApp();
		expect(pedidos).toHaveLength(2);
	});

	it('com um formulário aberto por cima dos dados, não mexe', async () => {
		let editando = true;
		await abrirCarregada({ podeAtualizar: () => !editando });
		voltarAoApp();
		expect(pedidos).toHaveLength(1);

		// O formulário abriu enquanto a resposta vinha.
		editando = false;
		voltarAoApp();
		editando = true;
		pedidos[1]!.entregar('de agora');
		await assentar();
		expect(naTela).toEqual(['de antes']);
	});

	it('quando o Asa grava algo e a tela não consegue se atualizar, ela diz', async () => {
		const { tela } = await abrirCarregada();
		oAsaGravou();
		expect(tela.carregando).toBe(false);
		pedidos[1]!.falhar(new Error('Sem conexão.'));
		await assentar();
		expect(tela).toMatchObject({ carregou: true, erro: 'Sem conexão.' });
		expect(naTela).toEqual(['de antes']);
	});

	it('o que a pessoa está editando não troca nem quando o Asa grava algo', async () => {
		await abrirCarregada({ formulario: true });
		oAsaGravou();
		expect(pedidos).toHaveLength(1);
	});

	it('a tela que fechou não recebe mais nada', async () => {
		const { fechar } = await abrirCarregada();
		voltarAoApp();
		fechar();
		pedidos[1]!.entregar('tarde demais');
		await assentar();
		expect(naTela).toEqual(['de antes']);
		expect(telas.size).toBe(0);
	});
});
