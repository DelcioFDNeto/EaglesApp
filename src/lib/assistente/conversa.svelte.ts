/**
 * A conversa com o assistente: só na memória do app. Sobrevive à troca de
 * tela, some ao recarregar a página e ao sair da conta (`aoSair`).
 * Nada vai para o armazenamento do aparelho nem fica no servidor.
 *
 * A resposta aparece enquanto é escrita (`chegando`); no fim, vira mensagem.
 */
import { aoSair } from '$lib/ao-sair';
import { api } from '$lib/api';
import type { RespostaConversa } from '$shared/conversa-ia';
import {
	enderecoDoEnvio,
	historicoParaEnvio,
	novoId,
	podeEnviar,
	type MensagemTela
} from './historico';
import { lerEventos } from './ler-eventos';
import { painel } from './painel.svelte';

let id = $state('');
let mensagens = $state<MensagemTela[]>([]);
let enviando = $state(false);
let chegando = $state('');
let naFrente = $state(0);
let restantes = $state<number | null>(null);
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

function escrever(texto: string, aviso: string | null, atalhos?: RespostaConversa['atalhos']) {
	mensagens.push({ id: novoId(), papel: 'assistente', tipo: 'resposta', texto, aviso, atalhos });
}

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
		id ||= novoId();
		const pergunta = texto.trim();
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
				escrever(r.resposta, r.aviso, r.atalhos);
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

	nova(): void {
		if (enviando) gastarUma();
		encerrarPedido();
		id = '';
		mensagens = [];
	},

	limpar(): void {
		this.nova();
		restantes = null;
	}
};

aoSair(() => conversa.limpar());
