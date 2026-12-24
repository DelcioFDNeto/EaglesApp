import { describe, expect, it, vi } from 'vitest';
import { lerEventos } from '$lib/assistente/ler-eventos';
import { emEventos } from '$server/http/eventos';
import { Pseudonimos } from '$server/ia/pseudonimos';

/** A resposta que aparece enquanto o modelo escreve. */

describe('o nome só aparece quando o código chegou inteiro', () => {
	const ADULTO = '1990-01-01';
	const montar = () => {
		const p = new Pseudonimos();
		p.codigoDe('a', 'Fulano de Tal', ADULTO);
		p.codigoDe('b', 'Beltrana Rocha', ADULTO);
		p.codigoDe('c', 'Tomé Vilela', `${new Date().getFullYear() - 16}-01-01`);
		return p;
	};
	const ENVIADOS = new Set(['[P1]', '[P2]', '[P3]']);
	/** Tudo o que apareceu na tela, a cada pedaço. */
	const passo = (pedacos: readonly string[]) => {
		const mostrar = montar().aosPoucos(ENVIADOS);
		let tela = '';
		return pedacos.map((x) => (tela += mostrar(x)));
	};

	it('código partido entre pedaços espera', () => {
		expect(passo(['Fale com ', '[', 'P', '1', ']', ' hoje.'])).toEqual([
			'Fale com ',
			'Fale com ',
			'Fale com ',
			'Fale com ',
			'Fale com Fulano de Tal',
			'Fale com Fulano de Tal hoje.'
		]);
		expect(passo(['Chame [P2, ', 'P1] e [P3].']).at(-1)).toBe(
			'Chame Beltrana Rocha, Fulano de Tal e participante P3.'
		);
	});

	it('código sem colchetes também: "P1" pode ser "P12"', () => {
		expect(passo(['Com P', '1', ', sim.'])).toEqual(['Com ', 'Com ', 'Com Fulano de Tal, sim.']);
		expect(passo(['P', 'az e ', 'Bem'])).toEqual(['', 'Paz e ', 'Paz e Bem']);
	});

	it('colchete que não é código não segura o texto', () => {
		const longo = 'veja [este texto comprido que nunca fecha o colchete e segue adiante';
		expect(passo([longo]).at(-1)).toBe(longo);
	});

	it('letra a letra, dá no mesmo que de uma vez, e nenhum código aparece no caminho', () => {
		const texto =
			'  Ore com [P1] e P2 (ou [P3]).\n- Peça a [P1; P3] que ajude. Leia Provérbios 17:17.';
		const telas = passo([...texto]);
		expect(telas.at(-1)).toBe(montar().revelar(texto, ENVIADOS).trimStart());
		for (const t of telas) expect(t).not.toMatch(/\[P|(?<!participante )P\d/);
	});
});

describe('os eventos', () => {
	const ler = async (res: Response) => {
		const eventos: unknown[] = [];
		for await (const e of lerEventos(res.body!)) eventos.push(e);
		return eventos;
	};

	it('vão e voltam inteiros, com acento e quebra de linha, mesmo partidos no meio', async () => {
		const res = emEventos(async (enviar) => {
			enviar({ tipo: 'pedaco', texto: 'Olá,\n\nirmã ' });
			await Promise.resolve();
			enviar({ tipo: 'pedaco', texto: 'ção 🦅' });
		});
		expect(res.headers.get('content-type')).toBe('text/event-stream; charset=utf-8');
		expect(res.headers.get('cache-control')).toBe('no-cache, no-transform');
		const bytes = new Uint8Array(await res.arrayBuffer());
		const partido = new ReadableStream<Uint8Array>({
			start(c) {
				for (const b of bytes) c.enqueue(new Uint8Array([b]));
				c.close();
			}
		});
		expect(await ler(new Response(partido))).toEqual([
			{ tipo: 'pedaco', texto: 'Olá,\n\nirmã ' },
			{ tipo: 'pedaco', texto: 'ção 🦅' }
		]);
	});

	it('quem lê desiste: quem escreve fica sabendo', async () => {
		let parou = false;
		const res = emEventos(async (enviar, sinal) => {
			enviar({ tipo: 'pedaco', texto: 'a' });
			await new Promise<void>((ok) => sinal.addEventListener('abort', () => ok()));
			parou = true;
			enviar({ tipo: 'pedaco', texto: 'tarde demais' });
		});
		const leitor = res.body!.getReader();
		await leitor.read();
		await leitor.cancel();
		await vi.waitFor(() => expect(parou).toBe(true));
	});

	it('silêncio longo não derruba a conexão: sai um sinal de vida, que ninguém lê', async () => {
		vi.useFakeTimers();
		try {
			const res = emEventos(async (enviar) => {
				await new Promise((ok) => setTimeout(ok, 40_000));
				enviar({ tipo: 'pedaco', texto: 'pronto' });
			});
			const texto = res.text();
			await vi.advanceTimersByTimeAsync(41_000);
			const bruto = await texto;
			expect(bruto.match(/^:/gm)).toHaveLength(2);
			expect(await ler(new Response(bruto))).toEqual([{ tipo: 'pedaco', texto: 'pronto' }]);
		} finally {
			vi.useRealTimers();
		}
	});

	it('erro no meio: avisa e fecha, sem contar o motivo', async () => {
		const erros = vi.spyOn(console, 'error').mockImplementation(() => {});
		const res = emEventos(async () => {
			throw new Error('senha do banco');
		});
		expect(await ler(res)).toEqual([
			{ tipo: 'erro', erro: 'Algo deu errado do nosso lado. Tente de novo em instantes.' }
		]);
		expect(erros).toHaveBeenCalledOnce();
		erros.mockRestore();
	});
});
