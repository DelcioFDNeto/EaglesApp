import { z } from 'zod';
import { metadadoProvedorIa } from '$shared/integracoes';
import type { ChamadaLlm, ConfigProvedor, RespostaLlm } from './provedor';

/**
 * Modelo de linguagem local (Ollama, na própria VPS).
 *
 * Fala com a API própria do Ollama (`/api/chat`), e não com a imitação da OpenAI (`/v1`), porque só
 * ela aceita o tamanho do contexto. Sem placa de vídeo o padrão são 4.096 tokens, e o `/v1` corta a
 * conversa maior sem avisar.
 *
 * - Uma pergunta por vez: sem placa de vídeo, duas juntas levam o dobro do tempo cada uma.
 * - O tempo limite conta até o próximo pedaço da resposta, não até o fim dela.
 * - Nada sai do servidor: modelo ou endereço da nuvem do Ollama é recusado.
 */

/** Cabem as instruções, a conversa inteira que o app manda e a resposta. */
const CONTEXTO = 8192;
const MAX_ESPERANDO = 4;
const ESPERA_MAXIMA_MS = 60_000;
const INTERVALO_AQUECER_MS = 60_000;
/** O modelo sai inteiro do disco: num disco lento, passa do limite de uma pergunta. */
const LIMITE_DA_CARGA_MS = 10 * 60_000;

/** `images` leva também o som, em base64: o Ollama reconhece o arquivo pelo começo dele. */
type Mensagem = { role: 'system' | 'user'; content: string; images?: string[] };

/** Uma linha da resposta do Ollama. */
type Linha = {
	model?: string;
	message?: { content?: string };
	done?: boolean;
	done_reason?: string;
	prompt_eval_count?: number;
	eval_count?: number;
	/** Em nanossegundos. */
	load_duration?: number;
	error?: string;
};

/** O endereço do servidor, com ou sem o caminho que a pessoa colou junto. */
export function baseOllama(baseUrl?: string | null): string {
	const base = baseUrl?.trim() || metadadoProvedorIa('ollama').baseUrlPadrao || '';
	return base.replace(/\/+$/, '').replace(/^(\w+:\/\/[^/]+.*?)\/(?:v1|api)(?:\/.*)?$/i, '$1');
}

/** Por que este modelo ou endereço tiraria a conversa do servidor. `null` quando não tira. */
export function rodaForaDoServidor(baseUrl: string | null | undefined, modelo: string) {
	if (/^https?:\/\/(?:[\w-]+\.)*ollama\.com(?::\d+)?$/i.test(baseOllama(baseUrl))) {
		return 'Este endereço é da nuvem do Ollama, fora do seu servidor. Use o endereço do seu Ollama.';
	}
	if (/[:-]cloud$/i.test(modelo.trim())) {
		return `O modelo “${modelo}” roda na nuvem do Ollama, fora do seu servidor. Escolha um modelo baixado.`;
	}
	return null;
}

export function cabecalhosOllama(config: Pick<ConfigProvedor, 'apiKey'>): Record<string, string> {
	const chave = config.apiKey?.trim();
	return {
		'Content-Type': 'application/json',
		...(chave ? { Authorization: `Bearer ${chave}` } : {})
	};
}

/** O `{"error": "..."}` do Ollama, numa linha só. */
function lerErro(bruto: string): string {
	let erro = bruto.trim();
	try {
		const lido = JSON.parse(erro) as { error?: unknown };
		if (typeof lido.error === 'string') erro = lido.error;
	} catch {
		// Não veio JSON: fica o texto.
	}
	return erro.replace(/\s+/g, ' ').slice(0, 220);
}

export type ModeloBaixado = { nome: string; tamanho: number; ouve?: true };

/** Os baixados que conversam: nada da nuvem do Ollama, nem modelo que só indexa texto. */
export async function modelosBaixados(
	config: ConfigProvedor,
	{ fetchImpl = fetch, limiteMs = config.IA_TIMEOUT_MS } = {}
): Promise<{ ok: true; modelos: ModeloBaixado[] } | { ok: false; erro: string }> {
	const res = await fetchImpl(`${baseOllama(config.baseUrl)}/api/tags`, {
		headers: cabecalhosOllama(config),
		signal: AbortSignal.timeout(limiteMs)
	});
	if (!res.ok) {
		const erro = lerErro(await res.text().catch(() => ''));
		return { ok: false, erro: `Ollama retornou HTTP ${res.status}${erro ? `: ${erro}` : '.'}` };
	}
	const dados = (await res.json().catch(() => null)) as {
		models?: Array<{ name?: string; size?: number; remote_host?: string; capabilities?: string[] }>;
	} | null;
	const modelos = (dados?.models ?? [])
		.filter((m) => !m.remote_host && (m.capabilities?.includes('completion') ?? true))
		.map((m) => ({
			nome: m.name?.trim() ?? '',
			tamanho: m.size ?? 0,
			...(m.capabilities?.includes('audio') && { ouve: true as const })
		}))
		.filter((m) => m.nome && !rodaForaDoServidor(null, m.nome))
		.sort((a, b) => a.nome.localeCompare(b.nome));
	return { ok: true, modelos };
}

const indisponivel = (detalhe: string): RespostaLlm => ({
	ok: false,
	motivo: 'indisponivel',
	detalhe
});

const OCUPADO: RespostaLlm = {
	ok: false,
	motivo: 'ocupado',
	detalhe: 'O modelo está atendendo outras pessoas. Tente de novo em um minuto.'
};
const CARREGANDO: RespostaLlm = {
	ok: false,
	motivo: 'carregando',
	detalhe: 'O modelo ainda está carregando. Tente de novo em um minuto.'
};
const PASSOU_DO_LIMITE: RespostaLlm = {
	ok: false,
	motivo: 'carregando',
	detalhe:
		'O modelo passou do tempo limite sem responder. Se o servidor acabou de ligar, ele ainda está carregando: tente de novo em um minuto.'
};

// ---------------------------------------------------------------------------
// A vez de cada um
// ---------------------------------------------------------------------------

type Espera = { chamar: () => void; avisar: (naFrente: number) => void };
type Fila = {
	ocupada: boolean;
	aquecendo: boolean;
	aquecidaEm: number;
	esperando: Espera[];
};

const filas = new Map<string, Fila>();

function filaDe(base: string): Fila {
	let fila = filas.get(base);
	if (!fila) {
		fila = { ocupada: false, aquecendo: false, aquecidaEm: 0, esperando: [] };
		filas.set(base, fila);
	}
	return fila;
}

/** Conta a cada um quantos ainda há na frente. O próprio app deixando o modelo pronto não é gente. */
function avisarFila(fila: Fila): void {
	const atendendo = fila.aquecendo ? 0 : 1;
	fila.esperando.forEach((e, i) => e.avisar(i + atendendo));
}

/** Espera a vez, por ordem de chegada. Devolve quem libera a vez, ou por que ela não veio. */
function pegarVez(
	fila: Fila,
	sinal?: AbortSignal,
	aoEsperar?: (naFrente: number) => void
): Promise<(() => void) | 'ocupado' | 'cancelada'> {
	const soltar = () => {
		const proximo = fila.esperando.shift();
		if (!proximo) {
			fila.ocupada = false;
			return;
		}
		proximo.chamar();
		avisarFila(fila);
	};
	if (sinal?.aborted) return Promise.resolve('cancelada');
	if (!fila.ocupada) {
		fila.ocupada = true;
		return Promise.resolve(soltar);
	}
	if (fila.esperando.length >= MAX_ESPERANDO) return Promise.resolve('ocupado');

	return new Promise((resolver) => {
		let dito = 0;
		const eu: Espera = {
			chamar: () => {
				limpar();
				eu.avisar(0);
				resolver(soltar);
			},
			avisar: (naFrente) => {
				if (naFrente !== dito) aoEsperar?.((dito = naFrente));
			}
		};
		const sair = (porque: 'ocupado' | 'cancelada') => {
			fila.esperando = fila.esperando.filter((e) => e !== eu);
			limpar();
			resolver(porque);
			avisarFila(fila);
		};
		const desistir = () => sair('cancelada');
		const relogio = setTimeout(() => sair('ocupado'), ESPERA_MAXIMA_MS);
		const limpar = () => {
			clearTimeout(relogio);
			sinal?.removeEventListener('abort', desistir);
		};
		sinal?.addEventListener('abort', desistir, { once: true });
		fila.esperando.push(eu);
		avisarFila(fila);
	});
}

// ---------------------------------------------------------------------------
// A conversa
// ---------------------------------------------------------------------------

const SO_VALIDACAO = new Set([
	'$schema',
	'minLength',
	'maxLength',
	'minItems',
	'maxItems',
	'pattern',
	'format',
	'default',
	'additionalProperties'
]);

/** O formato que o modelo segue. Os limites de tamanho ficam para a conferência da resposta. */
function formatoDe(esquema: z.ZodType): unknown {
	const enxugar = (no: unknown): unknown => {
		if (Array.isArray(no)) return no.map(enxugar);
		if (!no || typeof no !== 'object') return no;
		return Object.fromEntries(
			Object.entries(no)
				.filter(([chave]) => !SO_VALIDACAO.has(chave))
				.map(([chave, valor]) => [chave, enxugar(valor)])
		);
	};
	return enxugar(z.toJSONSchema(esquema, { io: 'input' }));
}

/** Uma linha de JSON por pedaço, mesmo que a rede parta a linha ou a letra ao meio. */
export async function* linhasDe<T>(corpo: ReadableStream<Uint8Array>): AsyncGenerator<T> {
	const texto = new TextDecoder();
	const leitor = corpo.getReader();
	let resto = '';
	try {
		for (;;) {
			const { done, value } = await leitor.read();
			resto += done ? texto.decode() : texto.decode(value, { stream: true });
			const linhas = resto.split('\n');
			resto = done ? '' : (linhas.pop() ?? '');
			for (const l of linhas) if (l.trim()) yield JSON.parse(l) as T;
			if (done) return;
		}
	} finally {
		await leitor.cancel().catch(() => {});
	}
}

function traduzirErro(status: number, bruto: string, modelo: string): RespostaLlm {
	const erro = lerErro(bruto);
	console.error(`[IA:ollama] HTTP ${status} (modelo=${modelo}): ${erro}`);

	if (status === 503) return OCUPADO;
	if (/exceeds the available context|context length/i.test(erro)) {
		return indisponivel('O texto é maior do que o modelo local consegue ler de uma vez.');
	}
	if (/system memory|out of memory|insufficient memory/i.test(erro)) {
		return indisponivel(`O servidor não tem memória livre para o modelo “${modelo}” (${erro}).`);
	}
	// O container chegou ao limite de memória, e o sistema derrubou o modelo.
	if (/signal: killed/i.test(erro)) {
		return indisponivel(
			`O modelo “${modelo}” não coube na memória reservada para ele. Escolha um mais leve ou aumente o limite (IA_MEMORIA, no DEPLOY.md).`
		);
	}
	if (status === 404) {
		return indisponivel(`O modelo “${modelo}” ainda não foi baixado neste servidor.`);
	}
	if (status === 401 || status === 403) {
		return indisponivel(`O servidor do modelo recusou o pedido${erro ? `: ${erro}` : ''}.`);
	}
	return indisponivel(`O servidor do modelo falhou (HTTP ${status})${erro ? `: ${erro}` : ''}.`);
}

async function conversar(
	base: string,
	mensagens: Mensagem[],
	p: Omit<ChamadaLlm, 'system' | 'user'>
): Promise<RespostaLlm> {
	const { config, sinal: saida } = p;
	const modelo = config.IA_MODELO;
	const limite = new AbortController();
	let relogio: ReturnType<typeof setTimeout> | undefined;
	const recomecarContagem = () => {
		clearTimeout(relogio);
		relogio = setTimeout(() => limite.abort(), config.IA_TIMEOUT_MS);
	};

	let texto = '';
	let ultima: Linha | null = null;
	recomecarContagem();
	try {
		const res = await (p.fetchImpl ?? fetch)(`${base}/api/chat`, {
			method: 'POST',
			headers: cabecalhosOllama(config),
			body: JSON.stringify({
				model: modelo,
				messages: mensagens,
				stream: true,
				think: false,
				truncate: false,
				...(p.respostaJson ? { format: p.esquema ? formatoDe(p.esquema) : 'json' } : {}),
				options: {
					num_ctx: CONTEXTO,
					num_predict: p.maxTokens ?? 1024,
					temperature: p.temperatura ?? 0.3,
					...(p.pararEm ? { stop: p.pararEm } : {})
				}
			}),
			signal: saida ? AbortSignal.any([saida, limite.signal]) : limite.signal
		});
		if (!res.ok || !res.body) {
			return traduzirErro(res.status, await res.text().catch(() => ''), modelo);
		}
		for await (const linha of linhasDe<Linha>(res.body)) {
			recomecarContagem();
			if (linha.error) return traduzirErro(500, linha.error, modelo);
			const pedaco = linha.message?.content ?? '';
			if (pedaco) {
				texto += pedaco;
				p.aoReceber?.(pedaco);
			}
			if (linha.done) {
				ultima = linha;
				break;
			}
		}
	} catch (erro) {
		if (saida?.aborted) return { ok: false, motivo: 'cancelada' };
		const passou = limite.signal.aborted;
		console.error(
			`[IA:ollama] ${passou ? 'tempo limite' : 'falha'} (modelo=${modelo})`,
			passou || !(erro instanceof Error) ? '' : erro.message
		);
		// Já chegou texto: fica com ele, em vez de jogar fora o que a pessoa está lendo.
		if (!texto.trim() || p.respostaJson) {
			return passou
				? PASSOU_DO_LIMITE
				: indisponivel(
						'O servidor do modelo não respondeu. Confira se ele está ligado e o endereço.'
					);
		}
	} finally {
		clearTimeout(relogio);
	}

	texto = texto.trim();
	if (!texto) return { ok: false, motivo: 'vazia', detalhe: 'O modelo retornou resposta vazia.' };
	return {
		ok: true,
		texto,
		modelo: ultima?.model || modelo,
		tokens: (ultima?.prompt_eval_count ?? 0) + (ultima?.eval_count ?? 0),
		cortada: ultima?.done_reason !== 'stop',
		cargaMs: Math.round((ultima?.load_duration ?? 0) / 1e6)
	};
}

async function pedirNaVez(
	mensagens: Mensagem[],
	p: Omit<ChamadaLlm, 'system' | 'user'>
): Promise<RespostaLlm> {
	const base = baseOllama(p.config.baseUrl);
	const fora = rodaForaDoServidor(base, p.config.IA_MODELO);
	if (fora) return indisponivel(fora);

	const fila = filaDe(base);
	const vez = await pegarVez(fila, p.sinal, p.aoEsperar);
	if (vez === 'cancelada') return { ok: false, motivo: 'cancelada' };
	if (vez === 'ocupado') return fila.aquecendo ? CARREGANDO : OCUPADO;
	let r: RespostaLlm;
	try {
		r = await conversar(base, mensagens, p);
	} finally {
		vez();
	}
	// O Ollama joga fora a carga de quem desistiu. Outra começa, para a próxima pergunta achar pronto.
	if (r === PASSOU_DO_LIMITE) {
		void aquecerOllama(p.config, mensagens.find((m) => m.role === 'system')?.content);
	}
	return r;
}

export const chamarOllama = (p: ChamadaLlm): Promise<RespostaLlm> =>
	pedirNaVez(
		[
			{ role: 'system', content: p.system },
			{ role: 'user', content: p.user }
		],
		p
	);

/**
 * O que foi dito num WAV. Vai pela porta da conversa e com o mesmo contexto: a de transcrição do
 * Ollama usa outro, e o modelo recarregaria a cada troca entre ouvir e responder.
 */
export const ouvirOllama = (
	audio: Uint8Array,
	{ instrucao, ...p }: Omit<ChamadaLlm, 'system' | 'user'> & { instrucao: string }
): Promise<RespostaLlm> =>
	pedirNaVez(
		[{ role: 'user', content: instrucao, images: [Buffer.from(audio).toString('base64')] }],
		p
	);

/**
 * Carrega o modelo e lê as instruções, se houver, enquanto a pessoa ainda escreve ou fala: a
 * primeira resposta sai segundos antes. No máximo uma vez por minuto, e nunca na frente de quem já
 * perguntou.
 */
export async function aquecerOllama(config: ConfigProvedor, system?: string): Promise<boolean> {
	if (!config.ativo || config.IA_PROVEDOR !== 'ollama') return false;
	const base = baseOllama(config.baseUrl);
	if (rodaForaDoServidor(base, config.IA_MODELO)) return false;
	const fila = filaDe(base);
	if (fila.ocupada || Date.now() - fila.aquecidaEm < INTERVALO_AQUECER_MS) return false;

	fila.aquecidaEm = Date.now();
	const vez = await pegarVez(fila);
	if (typeof vez === 'string') return false;
	fila.aquecendo = true;
	try {
		const r = await conversar(base, system ? [{ role: 'system', content: system }] : [], {
			config: { ...config, IA_TIMEOUT_MS: LIMITE_DA_CARGA_MS },
			maxTokens: 1
		});
		return r.ok || r.motivo === 'vazia';
	} finally {
		fila.aquecendo = false;
		vez();
	}
}
