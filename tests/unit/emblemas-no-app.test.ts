/**
 * O que o app faz quando a pessoa faz algo que dá emblema: conta à API o que só o aparelho sabe e
 * mostra os novos. Quem não coleciona continua com o aviso de antes.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MarcaDoAparelho } from '../../src/lib/shared/conquistas';
import type { EmblemaGanho } from '../../src/lib/shared/emblemas';

vi.mock('../../src/lib/emblemas/CartaoDoAviso.svelte', () => ({ default: () => {} }));

const AGORA = '2026-12-26T15:00:00.000Z';
const ANTES = '2026-10-05T22:10:00.000Z';
const MINUTO = 60_000;

const TOKEN = `cab.${Buffer.from(JSON.stringify({ personId: 'p-1' })).toString('base64url')}.ass`;
const marca = (chave: string) => `eagles:conquista:p-1:${chave}`;

const emblema = (nome: string): EmblemaGanho => ({
	id: `id-${nome}`,
	nome,
	descricao: `Como se ganha ${nome}.`,
	simbolo: 'aguia',
	forma: 'redondo',
	cor: 'vermelho',
	em: AGORA,
	motivo: null,
	daLideranca: false
});
const nomes = (n: unknown) => (n as { emblemas: EmblemaGanho[] }).emblemas.map((e) => e.nome);

const MEMBRO = { papeis: ['membro'], permissoes: ['event.view', 'person.view'] };
const VISITANTE = { papeis: ['visitante'], permissoes: ['event.view'] };
const MASTER = { papeis: ['master'], permissoes: ['event.view', 'person.view'] };

let guardado: Map<string, string>;
let pedidos: Array<{ rota: string; corpo: any }>;
/** O que o app disse à API que mostrou, e se o pedido sobrevive ao fechar da página. */
let mostrados: Array<{ vistos: string[]; aoFechar: boolean }>;
/** O que a conferência responde. Cada teste põe o seu. */
let conferencia: () => Response | Promise<Response>;
const com =
	(...novos: string[]) =>
	() =>
		Response.json({ novos: novos.map(emblema) });

let instalado: boolean;
let tela: { visibilityState: string; aoVoltar: () => void };

/** Abre o app do zero, com a sessão de alguém. */
async function abrirApp(quem: object = MEMBRO) {
	vi.resetModules();
	const { sessao } = await import('../../src/lib/sessao.svelte');
	vi.spyOn(sessao, 'dados', 'get').mockReturnValue({ pessoaId: 'p-1', ...quem } as never);
	return (await import('../../src/lib/emblemas/estado.svelte')).emblemas;
}

/** Espera o que está fora do JS inicial chegar e responder. */
const assentar = async () => {
	for (let i = 0; i < 5; i++) await vi.dynamicImportSettled();
};

beforeEach(() => {
	guardado = new Map([['eagles_token', TOKEN]]);
	pedidos = [];
	mostrados = [];
	conferencia = com();
	instalado = false;
	tela = { visibilityState: 'visible', aoVoltar: () => {} };
	vi.useFakeTimers({ now: new Date(AGORA), toFake: ['Date', 'setTimeout'] });
	vi.stubGlobal('localStorage', {
		getItem: (k: string) => guardado.get(k) ?? null,
		setItem: (k: string, v: string) => void guardado.set(k, v),
		removeItem: (k: string) => void guardado.delete(k)
	});
	vi.stubGlobal('window', { matchMedia: () => ({ matches: instalado }) });
	vi.stubGlobal('navigator', {});
	vi.stubGlobal('location', { pathname: '/inicio' });
	vi.stubGlobal('document', {
		get visibilityState() {
			return tela.visibilityState;
		},
		addEventListener: (_: string, ouvir: () => void) => void (tela.aoVoltar = ouvir)
	});
	vi.stubGlobal('fetch', async (rota: string, opts: RequestInit) => {
		const corpo = JSON.parse(String(opts.body));
		if (opts.method === 'PATCH') {
			mostrados.push({ vistos: corpo.vistos, aoFechar: opts.keepalive === true });
			return new Response(null, { status: 204 });
		}
		pedidos.push({ rota, corpo });
		return rota.endsWith('/conferir') ? conferencia() : new Response(null, { status: 204 });
	});
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('quem coleciona', () => {
	it('conta à API o que só este aparelho sabe, com o dia da primeira vez', async () => {
		guardado.set(marca('chegada'), ANTES);
		guardado.set(marca('presenca'), '1');
		guardado.set('eagles:tour-visto:p-1', '1');
		guardado.set('eagles:conquista:p-2:instalou', ANTES);
		const emblemas = await abrirApp();
		emblemas.fez('ficha-draft');
		await assentar();
		expect(pedidos).toEqual([
			{
				rota: '/api/emblemas/conferir',
				corpo: {
					marcas: [
						{ chave: 'chegada', em: ANTES },
						{ chave: 'presenca', em: null },
						{ chave: 'ficha-draft', em: AGORA },
						{ chave: 'tour', em: null }
					]
				}
			}
		]);
	});

	it('o que se faz uma vez só pergunta uma vez só; a resposta a um encontro, sempre', async () => {
		const emblemas = await abrirApp();
		for (const de of ['primeiros-passos', 'primeiros-passos', 'presenca', 'presenca'] as const) {
			emblemas.fez(de);
			await assentar();
		}
		expect(pedidos).toHaveLength(3);
	});

	it('mostra os novos juntos, e só quando há algum', async () => {
		const emblemas = await abrirApp();
		emblemas.fez();
		await assentar();
		expect(emblemas.novidade).toBeNull();
		expect(mostrados).toEqual([]);

		conferencia = com('Primeiro voo', 'Raízes');
		emblemas.fez();
		await assentar();
		expect(nomes(emblemas.novidade)).toEqual(['Primeiro voo', 'Raízes']);
		expect(emblemas.Cartao).toBeDefined();
	});

	it('diz à API o que mostrou, mesmo com o app fechando, e não repete o que ela repetir', async () => {
		const emblemas = await abrirApp();
		conferencia = com('Primeiro voo');
		emblemas.fez();
		await assentar();
		expect(mostrados).toEqual([{ vistos: ['id-Primeiro voo'], aoFechar: true }]);
		emblemas.fechar();

		// Ela ainda não soube: o aviso anterior pode não ter chegado.
		conferencia = com('Raízes', 'Primeiro voo');
		emblemas.fez();
		await assentar();
		expect(nomes(emblemas.novidade)).toEqual(['Raízes']);
		expect(mostrados.at(-1)!.vistos).toEqual(['id-Raízes', 'id-Primeiro voo']);
		emblemas.fechar();
		emblemas.fez();
		await assentar();
		expect(emblemas.novidade).toBeNull();
		expect(emblemas.ganhos).toBe(2);
	});

	it('um aviso por vez', async () => {
		const emblemas = await abrirApp();
		conferencia = com('Primeiro voo');
		emblemas.fez();
		await assentar();
		conferencia = com('Raízes');
		emblemas.fez();
		await assentar();
		expect(nomes(emblemas.novidade)).toEqual(['Primeiro voo']);
		emblemas.fechar();
		expect(nomes(emblemas.novidade)).toEqual(['Raízes']);
		emblemas.fechar();
		expect(emblemas.novidade).toBeNull();
	});

	it('o que a tela aberta já mostra ganhando cor não vira aviso', async () => {
		const emblemas = await abrirApp();
		const sair = emblemas.naTela(['id-Cara conhecida', 'id-Na escuta', 'id-Palavra dada']);
		conferencia = com('Cara conhecida', 'Raízes');
		emblemas.fez();
		await assentar();
		expect(nomes(emblemas.novidade)).toEqual(['Raízes']);
		emblemas.fechar();
		conferencia = com('Na escuta');
		emblemas.fez();
		await assentar();
		expect(emblemas.novidade).toBeNull();
		expect(emblemas.ganhos).toBe(2);
		expect(mostrados.map((m) => m.vistos)).toEqual([
			['id-Cara conhecida', 'id-Raízes'],
			['id-Na escuta']
		]);

		sair();
		conferencia = com('Palavra dada');
		emblemas.fez();
		await assentar();
		expect(nomes(emblemas.novidade)).toEqual(['Palavra dada']);
	});

	it.each([
		['sem internet', () => Promise.reject(new TypeError('Failed to fetch'))],
		['com a API com defeito', () => Response.json({ erro: 'x' }, { status: 500 })]
	])('%s, nada aparece agora: a API mostra da próxima vez', async (_caso, falha) => {
		conferencia = falha;
		const emblemas = await abrirApp();
		emblemas.fez('presenca');
		await assentar();
		expect(emblemas.novidade).toBeNull();
		expect(mostrados).toEqual([]);
		expect(guardado.get(marca('presenca'))).toBe(AGORA);
	});
});

describe('quem não coleciona', () => {
	it.each([
		['o visitante', VISITANTE, 0],
		['o Master', MASTER, 1]
	])('%s vê o aviso de antes, uma vez neste aparelho', async (_quem, sessao, guardadas) => {
		const emblemas = await abrirApp(sessao);
		emblemas.fez('presenca');
		await assentar();
		expect(emblemas.novidade).toEqual({ conquista: 'presenca' });
		// O visitante não tem perfil: a dele sobe se virar membro.
		expect(pedidos).toEqual(
			Array(guardadas).fill({
				rota: '/api/conquistas',
				corpo: { conquistas: [{ chave: 'presenca', em: AGORA }] }
			})
		);
		emblemas.fechar();

		for (const de of ['presenca', 'tour', undefined] as Array<MarcaDoAparelho | undefined>) {
			emblemas.fez(de);
			await assentar();
			expect(emblemas.novidade).toBeNull();
		}
	});

	it('com a API de antes dos emblemas, todo mundo vê o aviso de antes', async () => {
		conferencia = () => Response.json({ erro: 'Not Found' }, { status: 404 });
		const emblemas = await abrirApp();
		emblemas.fez('presenca');
		await assentar();
		expect(emblemas.novidade).toEqual({ conquista: 'presenca' });
		expect(pedidos.map((p) => p.rota)).toEqual(['/api/emblemas/conferir', '/api/conquistas']);
	});
});

describe('ao abrir o app', () => {
	const abriu = async (quem?: object) => {
		const emblemas = await abrirApp(quem);
		emblemas.abriu();
		await assentar();
		await vi.advanceTimersByTimeAsync(5_000);
		await assentar();
		return emblemas;
	};

	it('mostra o que a pessoa ganhou desde a última vez, depois da abertura animada', async () => {
		conferencia = com('Primeiro voo');
		const emblemas = await abrirApp();
		emblemas.abriu();
		await assentar();
		expect(pedidos).toEqual([]);
		await vi.advanceTimersByTimeAsync(5_000);
		await assentar();
		expect(nomes(emblemas.novidade)).toEqual(['Primeiro voo']);
	});

	it('pelo ícone, guarda o dia da primeira vez que abriu instalado', async () => {
		instalado = true;
		await abriu();
		vi.setSystemTime(new Date('2027-01-10T12:00:00Z'));
		await abriu();
		const [primeira, outra] = pedidos.map((p) => p.corpo.marcas);
		expect(primeira).toEqual([
			{ chave: 'instalou', em: expect.stringMatching(/^2026-12-26T15:00/) }
		]);
		expect(outra).toEqual(primeira);
	});

	it('na cerimônia do Eagles Awards não confere: o aviso sairia no telão', async () => {
		vi.stubGlobal('location', { pathname: '/hall-da-fama/cerimonia/2026' });
		await abriu();
		expect(pedidos).toEqual([]);
	});

	it('quem não coleciona não pergunta nada', async () => {
		await abriu(VISITANTE);
		await abriu(MASTER);
		expect(pedidos).toEqual([]);
	});

	it('quem deixa o app aberto confere ao voltar, no máximo a cada meia hora', async () => {
		await abriu();
		const voltar = async (minutos: number) => {
			await vi.advanceTimersByTimeAsync(minutos * MINUTO);
			tela.aoVoltar();
			await assentar();
			await vi.advanceTimersByTimeAsync(5_000);
			await assentar();
			return pedidos.length;
		};
		expect(await voltar(10)).toBe(1);
		expect(await voltar(25)).toBe(2);
		tela.visibilityState = 'hidden';
		expect(await voltar(60)).toBe(2);
	});
});
