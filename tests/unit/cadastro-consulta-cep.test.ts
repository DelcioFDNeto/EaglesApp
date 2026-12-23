import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConsultaCep, type EstadoCep, type Regiao } from '../../src/lib/cadastro/consulta-cep';

const NAZARE = { encontrado: true, bairro: 'Nazaré', cidade: 'Belém', uf: 'PA' };
const resposta = (status: number, corpo: unknown) =>
	({ ok: status < 400, status, json: async () => corpo }) as Response;

/** Uma consulta com a resposta na mão de quem testa. */
function montar() {
	const pedidos: Array<{ cep: string; responder: (r: Response) => void; falhar: () => void }> = [];
	const mudancas: Array<[EstadoCep, Regiao | null]> = [];
	const consulta = new ConsultaCep(
		(cep) =>
			new Promise((responder, rejeitar) =>
				pedidos.push({ cep, responder, falhar: () => rejeitar(new Error('sem rede')) })
			),
		(estado, regiao) => mudancas.push([estado, regiao])
	);
	return { consulta, pedidos, mudancas };
}
const assentar = async () => {
	for (let i = 0; i < 5; i++) await Promise.resolve();
};

describe('consulta do CEP', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it('achado: devolve o lugar', async () => {
		const { consulta, pedidos, mudancas } = montar();
		consulta.conferir('66035140');
		expect(consulta.estado).toBe('buscando');
		pedidos[0]!.responder(resposta(200, NAZARE));
		await assentar();
		expect(mudancas).toEqual([
			['buscando', null],
			['achado', { bairro: 'Nazaré', cidade: 'Belém', uf: 'PA' }]
		]);
	});

	it('só diz que o CEP não existe quando a consulta disse isso', async () => {
		const casos: Array<[number, unknown, EstadoCep]> = [
			[404, { encontrado: false }, 'nao_existe'],
			// Link trocado no meio, consulta demais, serviço fora: a pessoa segue.
			[404, { erro: 'Link de cadastro inválido.' }, 'indisponivel'],
			[429, { erro: 'Muitas consultas.' }, 'indisponivel'],
			[200, { encontrado: false, indisponivel: true }, 'indisponivel']
		];
		for (const [status, corpo, estado] of casos) {
			const { consulta, pedidos } = montar();
			consulta.conferir('00000000');
			pedidos[0]!.responder(resposta(status, corpo));
			await assentar();
			expect(consulta.estado, JSON.stringify(corpo)).toBe(estado);
		}
	});

	it('sem rede: indisponível, sem estourar', async () => {
		const { consulta, pedidos } = montar();
		consulta.conferir('66035140');
		pedidos[0]!.falhar();
		await assentar();
		expect(consulta.estado).toBe('indisponivel');
	});

	it('mudou o CEP no meio: a resposta velha não vale', async () => {
		const { consulta, pedidos } = montar();
		consulta.conferir('66035140');
		consulta.conferir(null);
		consulta.conferir('66050000');
		pedidos[0]!.responder(resposta(404, { encontrado: false }));
		await assentar();
		expect(consulta.estado).toBe('buscando');
		pedidos[1]!.responder(resposta(200, NAZARE));
		await assentar();
		expect(consulta.estado).toBe('achado');
	});

	it('o mesmo CEP não é consultado de novo; depois de falhar, é', async () => {
		const { consulta, pedidos } = montar();
		consulta.conferir('66035140');
		consulta.conferir('66035140');
		expect(pedidos).toHaveLength(1);
		pedidos[0]!.falhar();
		await assentar();
		consulta.conferir('66035140');
		expect(pedidos).toHaveLength(2);
	});

	it('o lugar que já veio no rascunho não gasta consulta', () => {
		const { consulta, pedidos } = montar();
		consulta.jaSei('66035140');
		consulta.conferir('66035140');
		expect(pedidos).toHaveLength(0);
		expect(consulta.estado).toBe('achado');
	});

	it('"Continuar" espera a resposta, mas não mais que o prazo', async () => {
		const { consulta, pedidos } = montar();
		consulta.conferir('66035140');
		let resultado: EstadoCep | null = null;
		void consulta.esperar(4000).then((e) => (resultado = e));
		await vi.advanceTimersByTimeAsync(3900);
		expect(resultado).toBeNull();
		await vi.advanceTimersByTimeAsync(200);
		expect(resultado).toBe('buscando');

		void consulta.esperar(4000).then((e) => (resultado = e));
		pedidos[0]!.responder(resposta(404, { encontrado: false }));
		await vi.advanceTimersByTimeAsync(1);
		expect(resultado).toBe('nao_existe');
	});
});
