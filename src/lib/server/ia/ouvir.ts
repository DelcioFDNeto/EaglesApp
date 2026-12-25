/**
 * O Asa ouve. Quem transcreve é sempre um modelo do nosso servidor, mesmo quando um serviço de fora
 * responde à conversa: na voz, nomes e contatos vão abertos, e não há código que os esconda antes de
 * alguém ouvir (ADR 0003).
 */
import { nomeCompleto } from '$shared/modelo-local';
import { aquecerOllama, baseOllama, modelosBaixados, ouvirOllama } from './ollama';
import { configProvedor, type ChamadaLlm, type ConfigProvedor, type RespostaLlm } from './provedor';

/** Cada conversa aberta pergunta: a resposta vale por um minuto e não espera servidor desligado. */
const VALE_POR_MS = 60_000;
const LIMITE_DA_PROCURA_MS = 1_500;

const achados = new Map<string, { em: number; quem: Promise<ConfigProvedor | null> }>();

/** O modelo do nosso servidor que ouve, ou `null`. */
export function quemOuve(config: ConfigProvedor): Promise<ConfigProvedor | null> {
	const responde = config.ativo && config.IA_PROVEDOR === 'ollama';
	const local = responde ? config : servidorDaCasa();
	const chave = `${baseOllama(local.baseUrl)} ${responde ? config.IA_MODELO : ''}`;
	const achado = achados.get(chave);
	if (achado && Date.now() - achado.em < VALE_POR_MS) return achado.quem;
	const quem = procurar(local, responde ? config.IA_MODELO : null);
	achados.set(chave, { em: Date.now(), quem });
	return quem;
}

/** Sem o endereço nem a chave do serviço de fora, que podem estar nas variáveis genéricas. */
const servidorDaCasa = () =>
	configProvedor({
		IA_PROVEDOR: 'ollama',
		OLLAMA_BASE_URL: process.env.OLLAMA_BASE_URL,
		OLLAMA_API_KEY: process.env.OLLAMA_API_KEY
	});

/**
 * O que responde à conversa, se for daqui: trocar de modelo a cada fala faria os dois recarregarem.
 * Senão, o mais leve: nos nossos testes ele ouviu tão bem quanto o maior, na metade do tempo.
 */
async function procurar(
	local: ConfigProvedor,
	modelo: string | null
): Promise<ConfigProvedor | null> {
	const r = await modelosBaixados(local, { limiteMs: LIMITE_DA_PROCURA_MS }).catch(() => null);
	const ouvem = r?.ok ? r.modelos.filter((m) => m.ouve) : [];
	const escolhido = modelo
		? ouvem.find((m) => m.nome === nomeCompleto(modelo))
		: ouvem.sort((a, b) => a.tamanho - b.tamanho)[0];
	return escolhido ? { ...local, IA_MODELO: escolhido.nome } : null;
}

export const prepararParaOuvir = (quem: ConfigProvedor) => aquecerOllama(quem);

/** O pedido que o Gemma documenta para transcrever: https://ai.google.dev/gemma/docs/capabilities/audio */
const INSTRUCAO = `Transcribe the following speech segment in Portuguese into Portuguese text.

Follow these specific instructions for formatting the answer:
* Only output the transcription, with no newlines.
* When transcribing numbers, write the digits, i.e. write 1.7 and not one point seven, and write 3 instead of three.`;

/** Sem fala no áudio, um modelo leve às vezes repete o pedido. */
const REPETIU_O_PEDIDO =
	/follow these specific instructions|only output the transcription|when transcribing numbers|transcribe the following speech/i;

/** O que foi dito. Texto vazio vira `vazia`: não havia fala que o modelo entendesse. */
export async function transcrever(
	quem: ConfigProvedor,
	wav: Uint8Array,
	segundos: number,
	p: Pick<ChamadaLlm, 'sinal' | 'aoEsperar'> = {}
): Promise<RespostaLlm> {
	const r = await ouvirOllama(wav, {
		...p,
		config: quem,
		instrucao: INSTRUCAO,
		temperatura: 0,
		// Fala rápida fica bem abaixo de 32 pedaços de palavra por segundo.
		maxTokens: 64 + 32 * Math.ceil(segundos)
	});
	if (!r.ok) return r;
	const texto = r.texto.replace(/\s+/g, ' ').trim();
	if (!texto || REPETIU_O_PEDIDO.test(texto)) return { ok: false, motivo: 'vazia' };
	return { ...r, texto };
}
