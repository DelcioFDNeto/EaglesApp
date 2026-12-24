/** A conversa do assistente do lado do app: o que aparece enquanto a resposta chega e quando ela falha. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { limparAoSair } from '../../src/lib/ao-sair';
import { conversa } from '../../src/lib/assistente/estado-conversa.svelte';
import { painel } from '../../src/lib/assistente/estado-painel.svelte';
import { conquista } from '../../src/lib/conquistas/estado.svelte';
import { aoMudar } from '../../src/lib/mudancas';
import { toasts } from '../../src/lib/toasts.svelte';
import type { AcaoProposta } from '../../src/lib/shared/acoes-ia';
import type { EventoDaConversa, RespostaConversa } from '../../src/lib/shared/conversa-ia';
import type { MinhaFuncao } from '../../src/lib/shared/escala';

const RESPOSTA: RespostaConversa = {
	ok: true,
	resposta: 'Leia João 3:16.',
	topicos: [],
	semPermissao: [],
	provedor: 'ollama',
	modelo: 'gemma4:e2b',
	aviso: null,
	restantes: 12,
	atalhos: [{ rotulo: 'Ler João 3:16', href: 'https://www.bible.com/pt/bible/129/JHN.3.16.NVI' }]
};

/** Uma resposta que chega aos poucos, comandada pelo teste. */
function servidor() {
	let controle!: ReadableStreamDefaultController<Uint8Array>;
	let pedido!: RequestInit;
	const fetchFalso = vi.fn(async (_url: string, opts: RequestInit) => {
		pedido = opts;
		const corpo = new ReadableStream<Uint8Array>({ start: (c) => void (controle = c) });
		opts.signal?.addEventListener('abort', () => {
			controle.error(new DOMException('Aborted', 'AbortError'));
		});
		return new Response(corpo, { headers: { 'content-type': 'text/event-stream; charset=utf-8' } });
	});
	vi.stubGlobal('fetch', fetchFalso);
	return {
		fetchFalso,
		get cabecalhos() {
			return pedido.headers as Record<string, string>;
		},
		get enviado() {
			return JSON.parse(String(pedido.body)) as { mensagens: unknown[] };
		},
		get cancelado() {
			return pedido.signal!.aborted;
		},
		async mandar(evento: EventoDaConversa) {
			await vi.waitFor(() => expect(controle).toBeDefined());
			controle.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(evento)}\n\n`));
			await new Promise((ok) => setTimeout(ok));
		},
		cair: () => controle.error(new TypeError('network error')),
		fechar: () => controle.close()
	};
}

const json = (corpo: unknown, status = 200) =>
	vi.stubGlobal(
		'fetch',
		vi.fn(async () => Response.json(corpo, { status }))
	);
const naTela = (pathname: string) => vi.stubGlobal('location', { pathname });
const ultima = () => conversa.mensagens.at(-1);
const textos = () => conversa.mensagens.map((m) => m.texto);

beforeEach(() => {
	naTela('/eventos');
	limparAoSair();
});
afterEach(() => void vi.unstubAllGlobals());

describe('a resposta chega aos poucos', () => {
	it('o texto cresce e, no fim, vira a mensagem inteira', async () => {
		const s = servidor();
		const fim = conversa.enviar('  Um versículo?  ');
		await s.mandar({ tipo: 'espera', naFrente: 2 });
		expect(s.cabecalhos.Accept).toContain('text/event-stream');
		expect([conversa.enviando, conversa.naFrente, conversa.chegando]).toEqual([true, 2, '']);
		await s.mandar({ tipo: 'pedaco', texto: 'Leia ' });
		await s.mandar({ tipo: 'pedaco', texto: 'João' });
		expect([conversa.naFrente, conversa.chegando]).toEqual([0, 'Leia João']);
		expect(textos()).toEqual(['Um versículo?']);

		await s.mandar({ tipo: 'fim', resposta: RESPOSTA });
		await fim;
		expect(ultima()).toMatchObject({
			papel: 'assistente',
			tipo: 'resposta',
			texto: 'Leia João 3:16.',
			atalhos: RESPOSTA.atalhos
		});
		expect([conversa.enviando, conversa.chegando, conversa.restantes]).toEqual([false, '', 12]);
	});

	it('a API que ainda não manda aos poucos responde de uma vez', async () => {
		json(RESPOSTA);
		await conversa.enviar('Um versículo?');
		expect(textos()).toEqual(['Um versículo?', 'Leia João 3:16.']);
		expect(conversa.restantes).toBe(12);
	});
});

describe('parar', () => {
	it('fica o que já foi escrito, e a mensagem conta', async () => {
		json({ ...RESPOSTA, restantes: 8 });
		await conversa.enviar('Primeira');
		const s = servidor();
		const fim = conversa.enviar('Conta uma história');
		await s.mandar({ tipo: 'pedaco', texto: 'Era uma vez ' });
		expect(conversa.parar()).toBeNull();
		await fim;
		expect(s.cancelado).toBe(true);
		expect(ultima()).toMatchObject({ texto: 'Era uma vez', aviso: 'Você parou a resposta.' });
		expect([conversa.enviando, conversa.chegando, conversa.restantes]).toEqual([false, '', 7]);
	});

	it('antes da primeira palavra, a pergunta volta para o campo', async () => {
		const s = servidor();
		const fim = conversa.enviar('Conta uma história');
		await s.mandar({ tipo: 'espera', naFrente: 1 });
		expect(conversa.parar()).toBe('Conta uma história');
		await fim;
		expect(conversa.mensagens).toEqual([]);
		expect([conversa.enviando, conversa.naFrente]).toEqual([false, 0]);
	});

	it('"Nova conversa" no meio para o modelo, e nada da antiga aparece', async () => {
		const s = servidor();
		const fim = conversa.enviar('Conta uma história');
		await s.mandar({ tipo: 'pedaco', texto: 'Era uma vez ' });
		conversa.nova();
		await fim;
		expect(s.cancelado).toBe(true);
		expect(conversa.mensagens).toEqual([]);
		expect([conversa.enviando, conversa.chegando]).toEqual([false, '']);
	});
});

describe('quando falha', () => {
	it('a conexão cai no meio: fica o que chegou, com o aviso', async () => {
		const s = servidor();
		const fim = conversa.enviar('Conta uma história');
		await s.mandar({ tipo: 'pedaco', texto: 'Era uma vez ' });
		s.cair();
		await fim;
		expect(ultima()).toMatchObject({
			papel: 'assistente',
			texto: 'Era uma vez',
			aviso: 'A conexão caiu antes do fim.'
		});
	});

	it('sem resposta nenhuma: "Tentar de novo" manda a mesma pergunta, uma vez só na conversa', async () => {
		const s = servidor();
		const fim = conversa.enviar('Conta uma história');
		await s.mandar({ tipo: 'erro', erro: 'O Asa está respondendo a outras pessoas.' });
		await fim;
		const erro = ultima()!;
		expect(erro).toMatchObject({
			papel: 'erro',
			texto: 'O Asa está respondendo a outras pessoas.'
		});

		json(RESPOSTA);
		await conversa.repetir(erro.id);
		expect(textos()).toEqual(['Conta uma história', 'Leia João 3:16.']);
	});

	it('sem conexão também dá para tentar de novo; limite do dia, não', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => Promise.reject(new TypeError('Failed to fetch')))
		);
		await conversa.enviar('Bom dia!');
		expect(ultima()).toMatchObject({
			papel: 'erro',
			texto: 'Sem conexão. Tente de novo.',
			pergunta: 'Bom dia!'
		});
		json({ erro: 'Você já usou as 30 mensagens de hoje. Volte amanhã.' }, 429);
		await conversa.enviar('Bom dia!');
		expect(ultima()).toMatchObject({
			papel: 'erro',
			texto: expect.stringContaining('30 mensagens')
		});
		expect(ultima()).not.toHaveProperty('pergunta');
	});

	it('resposta que acaba sem o fim não deixa a tela esperando', async () => {
		const s = servidor();
		const fim = conversa.enviar('Bom dia!');
		await s.mandar({ tipo: 'espera', naFrente: 1 });
		s.fechar();
		await fim;
		expect(ultima()).toMatchObject({ papel: 'erro', texto: 'Sem conexão. Tente de novo.' });
		expect(conversa.enviando).toBe(false);
	});
});

describe('um atalho usado enquanto a resposta não vem', () => {
	const usarAtalho = () =>
		conversa.adicionar({
			id: 'cartao',
			papel: 'assistente',
			tipo: 'sugestoes',
			texto: 'Sugestões pendentes'
		});

	it('"Parar" devolve a pergunta, e o cartão do atalho fica', async () => {
		const s = servidor();
		const fim = conversa.enviar('Conta uma história');
		await s.mandar({ tipo: 'espera', naFrente: 1 });
		usarAtalho();
		expect(conversa.parar()).toBe('Conta uma história');
		await fim;
		expect(textos()).toEqual(['Sugestões pendentes']);
	});

	it('"Tentar de novo" manda a pergunta uma vez só, e o cartão fica', async () => {
		const s = servidor();
		const fim = conversa.enviar('Conta uma história');
		await s.mandar({ tipo: 'espera', naFrente: 1 });
		usarAtalho();
		await s.mandar({ tipo: 'erro', erro: 'O Asa está respondendo a outras pessoas.' });
		await fim;

		json(RESPOSTA);
		await conversa.repetir(ultima()!.id);
		expect(textos()).toEqual(['Sugestões pendentes', 'Conta uma história', 'Leia João 3:16.']);
	});
});

describe('o aviso de que a resposta chegou', () => {
	it('aparece com o painel fechado, e abrir apaga', async () => {
		const s = servidor();
		const fim = conversa.enviar('Conta uma história');
		await s.mandar({ tipo: 'pedaco', texto: 'Era uma vez' });
		expect(painel.chegouResposta).toBe(false);
		await s.mandar({ tipo: 'fim', resposta: RESPOSTA });
		await fim;
		expect(painel.chegouResposta).toBe(true);
		painel.aberto = true;
		expect(painel.chegouResposta).toBe(false);
	});

	it('não aparece com a conversa à vista: no painel ou na tela cheia', async () => {
		json(RESPOSTA);
		painel.aberto = true;
		await conversa.enviar('Um versículo?');
		painel.aberto = false;
		naTela('/assistente');
		await conversa.enviar('Outro?');
		expect(painel.chegouResposta).toBe(false);
	});

	it('quem perguntou na tela do Assistente e saiu dela também é avisado', async () => {
		naTela('/assistente');
		const s = servidor();
		const fim = conversa.enviar('Conta uma história');
		await s.mandar({ tipo: 'espera', naFrente: 1 });
		naTela('/eventos');
		await s.mandar({ tipo: 'fim', resposta: RESPOSTA });
		await fim;
		expect(painel.chegouResposta).toBe(true);
	});

	it('sair da conta com a pergunta no ar não avisa quem entrar depois', async () => {
		const s = servidor();
		const fim = conversa.enviar('Conta uma história');
		await s.mandar({ tipo: 'espera', naFrente: 1 });
		limparAoSair();
		await fim;
		expect(painel.chegouResposta).toBe(false);
	});
});

describe('na página de um encontro', () => {
	/** Os endereços chamados, sem o da API. */
	function enderecos() {
		const fetchFalso = vi.fn(async (_url: string) => Response.json(RESPOSTA));
		vi.stubGlobal('fetch', fetchFalso);
		return () => fetchFalso.mock.calls.map(([url]) => url.replace(/^.*\/api\/ia\/conversa/, ''));
	}

	it('o envio diz qual está aberto e quantas perguntas seguidas foram feitas nele', async () => {
		const chamados = enderecos();
		await conversa.enviar('Quais os próximos eventos?');
		await conversa.enviar('Quem vai?', 'a');
		await conversa.enviar('E quem não vai?', 'a');
		await conversa.enviar('Quem vai?', 'b');
		await conversa.enviar('Obrigado');
		await conversa.enviar('Quem vai?', 'b');
		expect(chamados()).toEqual([
			'?acoes=1',
			'?acoes=1&encontro=a&nela=1',
			'?acoes=1&encontro=a&nela=2',
			'?acoes=1&encontro=b&nela=1',
			'?acoes=1',
			'?acoes=1&encontro=b&nela=1'
		]);
	});

	it('tentar de novo é no mesmo encontro, sem contar a que falhou', async () => {
		json({ erro: 'Fora do ar.' }, 503);
		await conversa.enviar('Quem vai?', 'a');
		const chamados = enderecos();
		await conversa.repetir(ultima()!.id);
		expect(chamados()).toEqual(['?acoes=1&encontro=a&nela=1']);
		expect(textos()).toEqual(['Quem vai?', 'Leia João 3:16.']);
	});
});

describe('o cartão do que o Asa preencheu', () => {
	const TAREFA: AcaoProposta = { tipo: 'concluir', tarefas: [], tarefaId: 't1' };
	const presenca = (): AcaoProposta => ({
		tipo: 'presenca',
		encontros: [
			{
				id: 'pg',
				titulo: 'PG da Semana',
				inicio: '2026-12-26T22:30:00.000Z',
				opcoes: [
					{ key: 'confirmado', label: 'Confirmado' },
					{ key: 'nao_vou', label: 'Não vou' }
				],
				opcao: 'confirmado',
				obs: '',
				funcoes: []
			}
		],
		encontroId: 'pg',
		convidados: 1
	});

	/** O servidor de mentira: a conversa responde com o cartão, e as outras rotas, com `rota`. */
	function servidorCom(acao: AcaoProposta, rota: () => Promise<Response> | Response) {
		const gravacoes: Array<{ metodo: string; caminho: string; corpo: unknown }> = [];
		const enviados: Array<Array<{ papel: string; texto: string }>> = [];
		vi.stubGlobal(
			'fetch',
			vi.fn(async (url: string, opts: RequestInit) => {
				const caminho = url.replace(/^https?:\/\/[^/]+/, '');
				if (caminho === '/api/inicio') return Response.json({}, { status: 503 });
				const corpo = JSON.parse(String(opts.body));
				if (caminho.startsWith('/api/ia/conversa')) {
					enviados.push(corpo.mensagens);
					return Response.json({ ...RESPOSTA, resposta: 'Preenchi. Confira.', acao });
				}
				gravacoes.push({ metodo: opts.method!, caminho, corpo });
				return rota();
			})
		);
		return { gravacoes, enviados };
	}
	const certo = () => Response.json({ ok: true, minhasFuncoes: [] });
	const cartao = () => {
		const m = conversa.mensagens.findLast((x) => x.papel === 'assistente' && x.tipo === 'acao');
		if (m?.papel !== 'assistente' || m.tipo !== 'acao') throw new Error('sem cartão');
		return m;
	};

	beforeEach(() => {
		painel.aberto = true;
		toasts.itens = [];
	});

	it('a resposta traz o cartão, e nada é gravado antes do toque', async () => {
		const { gravacoes } = servidorCom(presenca(), certo);
		await conversa.enviar('Confirma que eu vou');
		expect(cartao()).toMatchObject({ situacao: 'aberta', texto: 'Preenchi. Confira.' });
		expect(cartao().acao).toEqual(presenca());
		expect(gravacoes).toEqual([]);
	});

	it('o toque grava pela rota da tela, com o que a pessoa mudou, e diz como ficou', async () => {
		const { gravacoes } = servidorCom(presenca(), certo);
		const mudou = vi.fn();
		const parar = aoMudar(mudou);
		await conversa.enviar('Confirma que eu vou');
		const { acao, id } = cartao();
		if (acao.tipo === 'presenca') acao.encontros[0]!.opcao = 'nao_vou';
		await conversa.gravar(id);
		parar();
		expect(gravacoes).toEqual([
			{
				metodo: 'POST',
				caminho: '/api/eventos/pg/inscricoes',
				corpo: { option: 'nao_vou', guests: 0, notes: '' }
			}
		]);
		expect(cartao()).toMatchObject({
			situacao: 'feita',
			texto: 'Resposta enviada. PG da Semana: você não vai.',
			atalhos: [{ rotulo: 'Ver encontro', href: '/eventos/pg' }]
		});
		// A tela de baixo se atualiza; com a conversa à vista, não precisa de aviso.
		expect(mudou).toHaveBeenCalledTimes(1);
		expect(toasts.itens).toEqual([]);
	});

	it('a função que faltava responder é respondida no próprio cartão', async () => {
		const funcao: MinhaFuncao = {
			escalaId: 's1',
			funcao: 'Recepção',
			status: 'pendente',
			resposta: null,
			motivo: null,
			situacao: 'sem_resposta',
			podeResponder: true
		};
		servidorCom(presenca(), () => Response.json({ ok: true, minhasFuncoes: [funcao] }));
		const mudou = vi.fn();
		const parar = aoMudar(mudou);
		await conversa.enviar('Confirma que eu vou');
		await conversa.gravar(cartao().id);
		expect(cartao().funcoes).toEqual([funcao]);
		conversa.respondeuFuncao(cartao().id, { ...funcao, situacao: 'pode' });
		parar();
		expect(cartao().funcoes).toEqual([{ ...funcao, situacao: 'pode' }]);
		expect(mudou).toHaveBeenCalledTimes(2);
	});

	it('dois toques gravam uma vez só', async () => {
		let soltar!: (r: Response) => void;
		const { gravacoes } = servidorCom(presenca(), () => new Promise((ok) => (soltar = ok)));
		await conversa.enviar('Confirma que eu vou');
		const { id } = cartao();
		const primeiro = conversa.gravar(id);
		await conversa.gravar(id);
		expect(cartao().situacao).toBe('gravando');
		await vi.waitFor(() => expect(gravacoes).toHaveLength(1));
		await conversa.enviar('já foi?');
		expect(ultima()!.texto).toBe('Estou gravando agora.');
		soltar(certo());
		await primeiro;
		await conversa.gravar(id);
		expect(gravacoes).toHaveLength(1);
	});

	it('se o servidor recusa ou a rede cai, o cartão continua, com o motivo', async () => {
		const respostas = [
			() => Response.json({ erro: 'Este encontro já aconteceu.' }, { status: 400 }),
			() => Promise.reject(new TypeError('Failed to fetch')),
			certo
		];
		servidorCom(presenca(), () => respostas.shift()!());
		const mudou = vi.fn();
		const parar = aoMudar(mudou);
		await conversa.enviar('Confirma que eu vou');
		const { id } = cartao();
		await conversa.gravar(id);
		expect(cartao()).toMatchObject({ situacao: 'aberta', erro: 'Este encontro já aconteceu.' });
		await conversa.gravar(id);
		expect(cartao()).toMatchObject({ situacao: 'aberta', erro: 'Sem conexão. Tente de novo.' });
		expect(mudou).not.toHaveBeenCalled();
		await conversa.gravar(id);
		parar();
		expect(cartao()).toMatchObject({ situacao: 'feita', erro: undefined });
	});

	it('quem fechou a conversa no meio é avisado de como terminou', async () => {
		const respostas = [() => Response.json({ erro: 'Não deu.' }, { status: 400 }), certo];
		servidorCom(presenca(), () => respostas.shift()!());
		await conversa.enviar('Confirma que eu vou');
		painel.aberto = false;
		await conversa.gravar(cartao().id);
		expect(toasts.itens.at(-1)).toMatchObject({ tom: 'erro', texto: 'Não deu.' });
		await conversa.gravar(cartao().id);
		expect(toasts.itens.at(-1)).toMatchObject({
			tom: 'sucesso',
			texto: 'Resposta enviada. PG da Semana: você vai.'
		});
	});

	it('quem começou outra conversa no meio também é avisado; quem saiu da conta, não', async () => {
		let soltar!: (r: Response) => void;
		const { gravacoes } = servidorCom(presenca(), () => new Promise((ok) => (soltar = ok)));
		for (const [sair, avisos] of [
			[() => conversa.nova(), 1],
			[limparAoSair, 1]
		] as const) {
			await conversa.enviar('Confirma que eu vou');
			const fim = conversa.gravar(cartao().id);
			await vi.waitFor(() => expect(gravacoes.length).toBeGreaterThan(0));
			gravacoes.length = 0;
			sair();
			soltar(certo());
			await fim;
			expect(toasts.itens).toHaveLength(avisos);
		}
	});

	it('a conquista espera o painel fechar, para não sair atrás dele', async () => {
		const celebrar = vi.spyOn(conquista, 'celebrar').mockImplementation(() => {});
		servidorCom(presenca(), certo);
		await conversa.enviar('Confirma que eu vou');
		await conversa.gravar(cartao().id);
		expect(celebrar).not.toHaveBeenCalled();
		painel.aberto = false;
		conversa.comemorar();
		conversa.comemorar();
		expect(celebrar.mock.calls).toEqual([['presenca']]);
		celebrar.mockRestore();
	});

	it('"Agora não" dispensa, e o Asa sabe que nada foi gravado', async () => {
		const { gravacoes, enviados } = servidorCom(presenca(), certo);
		await conversa.enviar('Confirma que eu vou');
		conversa.dispensar(cartao().id);
		expect(cartao()).toMatchObject({
			situacao: 'dispensada',
			texto: 'Tudo bem, nada foi gravado.'
		});
		await conversa.gravar(cartao().id);
		expect(gravacoes).toEqual([]);
		await conversa.enviar('Quem vai?');
		expect(enviados.at(-1)!.map((m) => m.texto)).toEqual([
			'Confirma que eu vou',
			'Tudo bem, nada foi gravado.',
			'Quem vai?'
		]);
	});

	it('"sim" escrito aponta o botão, sem gravar nem gastar mensagem', async () => {
		const { gravacoes, enviados } = servidorCom(presenca(), certo);
		await conversa.enviar('Confirma que eu vou');
		await conversa.enviar('sim');
		await conversa.enviar('Pode');
		expect(ultima()!.texto).toBe('Falta só tocar em Enviar resposta, no cartão acima.');
		expect([gravacoes.length, enviados.length]).toEqual([0, 1]);
		expect(cartao().situacao).toBe('aberta');
		// O que foi dito só aqui não vai para o Asa.
		await conversa.enviar('Quem vai?', 'pg');
		expect(enviados.at(-1)!.map((m) => m.texto)).toEqual([
			'Confirma que eu vou',
			'Preenchi. Confira.',
			'Quem vai?'
		]);
	});

	it('"sim" com algo por preencher diz o que falta', async () => {
		const acao = presenca();
		if (acao.tipo === 'presenca') acao.encontros[0]!.opcao = null;
		servidorCom(acao, certo);
		await conversa.enviar('Quero mudar minha resposta');
		await conversa.enviar('ok');
		expect(ultima()!.texto).toBe(
			'Escolha a sua resposta. Depois, toque em Enviar resposta, no cartão acima.'
		);
	});

	it('"já foi?" recebe a verdade do cartão, sem gastar mensagem', async () => {
		const { enviados } = servidorCom(presenca(), certo);
		await conversa.enviar('Confirma que eu vou');
		await conversa.enviar('já foi?');
		expect(ultima()!.texto).toBe('Ainda não. Falta só tocar em Enviar resposta, no cartão acima.');
		await conversa.gravar(cartao().id);
		await conversa.enviar('deu certo?');
		expect(ultima()!.texto).toBe('Sim. Resposta enviada. PG da Semana: você vai.');
		expect(enviados).toHaveLength(1);

		await conversa.enviar('Confirma que eu vou');
		conversa.dispensar(cartao().id);
		await conversa.enviar('gravou?');
		expect(ultima()!.texto).toBe('Não. Nada foi gravado.');
		// Já resolvido, o cartão só responde a isso: "sim" e "não" são para o Asa.
		await conversa.enviar('sim');
		expect(enviados).toHaveLength(3);
	});

	it('"não" escrito dispensa, e a resposta vem depois do "não"', async () => {
		const { enviados } = servidorCom(presenca(), certo);
		await conversa.enviar('Confirma que eu vou');
		await conversa.enviar('Não');
		expect(textos()).toEqual(['Confirma que eu vou', 'Não', 'Tudo bem, nada foi gravado.']);
		expect(cartao().situacao).toBe('dispensada');
		expect(enviados).toHaveLength(1);
	});

	it('sem cartão esperando logo acima, "sim" é para o Asa', async () => {
		const { enviados } = servidorCom(TAREFA, certo);
		await conversa.enviar('sim');
		expect(enviados).toHaveLength(1);
		json(RESPOSTA);
		await conversa.enviar('Um versículo?');
		const chamado = vi.mocked(fetch);
		await conversa.enviar('sim');
		expect(chamado).toHaveBeenCalledTimes(2);
	});
});

it('quem sai da conta não deixa a conversa para o próximo', async () => {
	json(RESPOSTA);
	await conversa.enviar('Um versículo?');
	limparAoSair();
	expect([conversa.mensagens.length, conversa.restantes]).toEqual([0, null]);
});
