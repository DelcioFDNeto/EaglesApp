/**
 * A conversa com o assistente: só na memória do app. Sobrevive à troca de
 * tela, some ao recarregar a página e ao sair da conta (`aoSair`).
 * Nada vai para o armazenamento do aparelho nem fica no servidor.
 *
 * A resposta aparece enquanto é escrita (`chegando`); no fim, vira mensagem.
 */
import { aoSair } from '$lib/ao-sair';
import { api } from '$lib/api';
import { emblemas } from '$lib/emblemas/estado.svelte';
import { avisarMudanca } from '$lib/mudancas';
import { toasts } from '$lib/toasts.svelte';
import { BOTAO_DA_ACAO } from '$shared/acoes-ia';
import type { RespostaConversa } from '$shared/conversa-ia';
import type { MinhaFuncao } from '$shared/escala';
import { faltaNaAcao, pedidosDaAcao, respostaEscrita, resultadoDaAcao, type Gravado } from './acao';
import {
	enderecoDoEnvio,
	historicoParaEnvio,
	novoId,
	podeEnviar,
	type MensagemAcao,
	type MensagemTela
} from './historico';
import { lerEventos } from './ler-eventos';
import { painel } from './estado-painel.svelte';

let id = $state('');
let mensagens = $state<MensagemTela[]>([]);
let enviando = $state(false);
let chegando = $state('');
let naFrente = $state(0);
let restantes = $state<number | null>(null);
/** O que a pessoa fez pelos cartões: o emblema que isso der sai quando o painel fechar. */
let fez: { marca?: 'presenca' } | null = null;
/** Troca quando alguém sai da conta: o que ficou no meio não é do próximo. */
let conta = {};
/** O pedido em andamento. Parar, começar outra conversa ou sair da conta troca este valor. */
let pedido: AbortController | null = null;

function encerrarPedido(): void {
	pedido?.abort();
	pedido = null;
	enviando = false;
	chegando = '';
	naFrente = 0;
}

/** Quem para no meio gasta a mensagem: o modelo já trabalhou nela. */
function gastarUma(): void {
	if (restantes !== null) restantes = Math.max(0, restantes - 1);
}

function escrever(
	texto: string,
	aviso: string | null,
	{ atalhos, acao }: Pick<RespostaConversa, 'atalhos' | 'acao'> = {}
) {
	const m = { id: novoId(), papel: 'assistente', texto, aviso, atalhos } as const;
	mensagens.push(
		acao ? { ...m, tipo: 'acao', acao, situacao: 'aberta' } : { ...m, tipo: 'resposta' }
	);
}

/** O cartão que ainda espera o toque. */
const aberto = (m: MensagemTela | undefined): m is MensagemAcao =>
	m?.papel === 'assistente' && m.tipo === 'acao' && m.situacao === 'aberta';

/** "Sim", "não" ou "já foi?" ao cartão logo acima: o app responde sozinho, sem gastar mensagem. */
function responderAoCartao(dito: string): boolean {
	const cartao = mensagens.findLast(
		(m) => m.papel === 'assistente' && !(m.tipo === 'resposta' && m.soAqui)
	);
	if (cartao?.papel !== 'assistente' || cartao.tipo !== 'acao') return false;
	const resposta = respostaEscrita(dito);
	if (!resposta || (resposta !== 'ja' && !aberto(cartao))) return false;
	const pessoa = { id: novoId(), papel: 'pessoa', texto: dito, soAqui: true } as const;
	if (resposta === 'nao') {
		// A resposta ao "não" vem depois dele: o cartão desce para o fim, já dispensado.
		mensagens.splice(mensagens.indexOf(cartao), 1);
		mensagens.push(pessoa, dispensado(cartao));
		return true;
	}
	const resto = { papel: 'assistente', tipo: 'resposta', aviso: null, soAqui: true } as const;
	const texto = resposta === 'ja' ? COMO_FICOU[cartao.situacao](cartao) : oQueFalta(cartao);
	mensagens.push(pessoa, { id: novoId(), texto, ...resto });
	return true;
}

/** O que falta para gravar. */
function oQueFalta({ acao }: MensagemAcao): string {
	const falta = faltaNaAcao(acao);
	const botao = `${BOTAO_DA_ACAO[acao.tipo]}, no cartão acima.`;
	return falta ? `${falta.texto} Depois, toque em ${botao}` : `Falta só tocar em ${botao}`;
}

/** "Já foi?" */
const COMO_FICOU: Record<MensagemAcao['situacao'], (m: MensagemAcao) => string> = {
	aberta: (m) => `Ainda não. ${oQueFalta(m)}`,
	gravando: () => 'Estou gravando agora.',
	feita: (m) => `Sim. ${m.texto}`,
	dispensada: () => 'Não. Nada foi gravado.'
};

const dispensado = (m: MensagemAcao): MensagemAcao => ({
	...m,
	situacao: 'dispensada',
	texto: 'Tudo bem, nada foi gravado.',
	aviso: null
});

/** Tira a última pergunta antes de `ate`. O cartão de um atalho pode ter entrado depois dela. */
function tirarPergunta(ate: number): string | null {
	const i = mensagens.slice(0, ate).findLastIndex((m) => m.papel === 'pessoa');
	return i < 0 ? null : mensagens.splice(i, 1)[0]!.texto;
}

/** A resposta inteira, ou por que ela não veio. A API anterior manda tudo de uma vez. */
async function receber(res: Response, este: AbortController): Promise<Resultado> {
	if (!res.body || !res.headers.get('content-type')?.includes('text/event-stream')) {
		const d = await res.json().catch(() => ({}));
		if (res.ok) return d as RespostaConversa;
		const erro = d.erro ?? 'Não foi possível responder agora. Tente de novo.';
		return { erro, tentarDeNovo: res.status >= 500 };
	}
	for await (const e of lerEventos(res.body)) {
		if (pedido !== este) break;
		if (e.tipo === 'fim') return e.resposta;
		if (e.tipo === 'erro') return { erro: e.erro, tentarDeNovo: true };
		naFrente = e.tipo === 'espera' ? e.naFrente : 0;
		if (e.tipo === 'pedaco') chegando += e.texto;
	}
	throw new Error('acabou antes do fim');
}

type Resultado = RespostaConversa | { erro: string; tentarDeNovo: boolean };

export const conversa = {
	get mensagens(): MensagemTela[] {
		return mensagens;
	},
	get enviando(): boolean {
		return enviando;
	},
	/** O que já chegou da resposta que está sendo escrita. */
	get chegando(): string {
		return chegando;
	},
	/** Quantas pessoas o modelo atende antes desta. */
	get naFrente(): number {
		return naFrente;
	},
	/** Mensagens que ainda cabem no limite do dia (depois da primeira resposta). */
	get restantes(): number | null {
		return restantes;
	},

	/** `encontro`: o da página aberta, para "quem vai?" ser dele. */
	async enviar(texto: string, encontro?: string): Promise<void> {
		if (!podeEnviar(texto, enviando)) return;
		const pergunta = texto.trim();
		if (responderAoCartao(pergunta)) return;
		id ||= novoId();
		const endereco = enderecoDoEnvio(mensagens, encontro);
		const corpo = { conversa: id, mensagens: historicoParaEnvio(mensagens, pergunta) };
		mensagens.push({ id: novoId(), papel: 'pessoa', texto: pergunta, encontro });
		const este = (pedido = new AbortController());
		enviando = true;
		try {
			const res = await api.post(endereco, corpo, {
				headers: { Accept: 'text/event-stream, application/json' },
				signal: este.signal
			});
			const r = await receber(res, este);
			if (pedido !== este) return;
			if ('erro' in r) {
				const { erro, tentarDeNovo } = r;
				mensagens.push({
					id: novoId(),
					papel: 'erro',
					texto: erro,
					...(tentarDeNovo ? { pergunta, encontro } : {})
				});
			} else {
				restantes = r.restantes;
				escrever(r.resposta, r.aviso, r);
			}
		} catch {
			if (pedido !== este) return;
			if (chegando.trim()) escrever(chegando.trim(), 'A conexão caiu antes do fim.');
			else {
				const texto = 'Sem conexão. Tente de novo.';
				mensagens.push({ id: novoId(), papel: 'erro', texto, pergunta, encontro });
			}
		}
		encerrarPedido();
		painel.avisarResposta();
	},

	/** Para a resposta. Se nada foi escrito ainda, devolve a pergunta, para o campo. */
	parar(): string | null {
		if (!enviando) return null;
		const escrito = chegando.trim();
		encerrarPedido();
		gastarUma();
		if (!escrito) return tirarPergunta(mensagens.length);
		escrever(escrito, 'Você parou a resposta.');
		return null;
	},

	/** Manda de novo a pergunta que falhou, no lugar dela. */
	async repetir(idDoErro: string): Promise<void> {
		const i = mensagens.findIndex((m) => m.id === idDoErro);
		const erro = mensagens[i];
		if (enviando || erro?.papel !== 'erro' || !erro.pergunta) return;
		mensagens.splice(i, 1);
		tirarPergunta(i);
		await this.enviar(erro.pergunta, erro.encontro);
	},

	adicionar(m: MensagemTela): void {
		mensagens.push(m);
	},

	/** O toque no botão do cartão: grava pelas rotas das telas, uma vez só. */
	async gravar(idDoCartao: string): Promise<void> {
		const m = mensagens.find((x) => x.id === idDoCartao);
		if (!aberto(m) || faltaNaAcao(m.acao)) return;
		const desta = conta;
		m.situacao = 'gravando';
		m.erro = undefined;
		let gravado: Gravado | undefined;
		try {
			for (const { metodo, caminho, corpo } of pedidosDaAcao(m.acao)) {
				const res = await api[metodo](caminho, corpo);
				const dados = await res.json().catch(() => ({}));
				if (!res.ok) {
					m.erro = dados.erro ?? 'Não foi possível gravar. Tente de novo.';
					break;
				}
				gravado = dados;
			}
		} catch {
			m.erro = 'Sem conexão. Tente de novo.';
		}
		if (conta !== desta) return;
		if (gravado) avisarMudanca();
		if (m.erro || !gravado) m.situacao = 'aberta';
		else {
			const { confirmou, ...resultado } = resultadoDaAcao(m.acao, gravado);
			Object.assign(m, resultado, { situacao: 'feita', aviso: null });
			fez = { marca: confirmou || fez?.marca ? 'presenca' : undefined };
			if (!painel.aberto) this.comemorar();
		}
		// Fechou o painel ou começou outra conversa: o cartão não está mais à vista.
		if (!painel.aVista || !mensagens.includes(m)) {
			if (m.erro) toasts.erro(m.erro);
			else toasts.sucesso(m.texto);
		}
	},

	dispensar(idDoCartao: string): void {
		const i = mensagens.findIndex((m) => m.id === idDoCartao);
		const m = mensagens[i];
		if (aberto(m)) mensagens[i] = dispensado(m);
	},

	/** "Posso" ou "Não posso", na função que o cartão gravado ainda pergunta. */
	respondeuFuncao(idDoCartao: string, funcao: MinhaFuncao): void {
		const m = mensagens.find((x) => x.id === idDoCartao);
		if (m?.papel !== 'assistente' || m.tipo !== 'acao') return;
		m.funcoes = m.funcoes?.map((f) => (f.escalaId === funcao.escalaId ? funcao : f));
		avisarMudanca();
	},

	/** Com o painel aberto, o aviso sairia atrás dele. */
	comemorar(): void {
		if (fez) emblemas.fez(fez.marca);
		fez = null;
	},

	nova(): void {
		if (enviando) gastarUma();
		encerrarPedido();
		id = '';
		mensagens = [];
	},

	limpar(): void {
		this.nova();
		restantes = null;
		fez = null;
		conta = {};
	}
};

aoSair(() => conversa.limpar());
