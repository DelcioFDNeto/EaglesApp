import { describe, expect, it } from 'vitest';
import { pedir, pedirSePuder } from '../../src/lib/pedir';

const resposta = (status: number, corpo: unknown = {}) =>
	Promise.resolve(Response.json(corpo, { status }));
const semRede = () => Promise.reject(new TypeError('Failed to fetch'));

const SEM_REDE = 'Sem conexão. Tente de novo quando a internet voltar.';
const SEM_RESPOSTA = 'O servidor não conseguiu responder. Tente de novo em alguns instantes.';

describe('pedir', () => {
	it('devolve o corpo da resposta', async () => {
		await expect(pedir(resposta(200, { tarefas: [] }))).resolves.toEqual({ tarefas: [] });
	});

	it('sem internet, a frase é nossa, não a do navegador', async () => {
		await expect(pedir(semRede())).rejects.toThrow(SEM_REDE);
	});

	it('quando o servidor diz o motivo, é ele que aparece', async () => {
		await expect(pedir(resposta(400, { erro: 'Mês inválido.' }))).rejects.toThrow('Mês inválido.');
	});

	it('sem motivo, diz que o servidor não respondeu, ou a frase de quem pediu', async () => {
		await expect(pedir(resposta(500, { message: 'x' }))).rejects.toThrow(SEM_RESPOSTA);
		await expect(pedir(resposta(500), 'A foto não foi salva.')).rejects.toThrow(
			'A foto não foi salva.'
		);
	});
});

describe('pedirSePuder', () => {
	it('o que a pessoa não pode ver não é falha: volta sem nada', async () => {
		const recusa = resposta(403, { erro: 'Sem permissão para ver subgrupos.' });
		await expect(pedirSePuder(recusa)).resolves.toBeNull();
	});

	it('o resto é igual: corpo, queda de rede e erro do servidor', async () => {
		await expect(pedirSePuder(resposta(200, { grupos: [] }))).resolves.toEqual({ grupos: [] });
		await expect(pedirSePuder(semRede())).rejects.toThrow(SEM_REDE);
		await expect(pedirSePuder(resposta(500))).rejects.toThrow(SEM_RESPOSTA);
	});
});
