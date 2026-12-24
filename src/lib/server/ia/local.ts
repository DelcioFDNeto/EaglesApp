import { statfs } from 'node:fs/promises';
import { cpus, freemem, totalmem } from 'node:os';
import { and, eq } from 'drizzle-orm';
import type { Database } from '$server/db';
import { featureFlag } from '$server/db/schema';
import type { ProvedorIa } from '$shared/integracoes';
import {
	MODELOS_LOCAIS,
	gb,
	nomeCompleto,
	type Baixa,
	type Servidor,
	type SituacaoLocal
} from '$shared/modelo-local';
import { carregarConfigIa } from './config';
import { INSTRUCOES, MARCAS_DO_PEDIDO, montarPergunta } from './conversa';
import {
	baseOllama,
	cabecalhosOllama,
	chamarOllama,
	linhasDe,
	modelosBaixados,
	rodaForaDoServidor
} from './ollama';
import type { ConfigProvedor } from './provedor';

/**
 * O modelo local para quem configura: o que a máquina tem, os modelos baixados, baixar um e medir a
 * resposta. O Ollama não tem porta para fora: só o app fala com ele, e só o Master chega aqui.
 */

export type { Servidor } from '$shared/modelo-local';

/** Para saber a situação: a tela não espera um servidor desligado. */
const LIMITE_SITUACAO_MS = 5_000;
/** O Ollama conta o progresso várias vezes por segundo. */
const LIMITE_SEM_NOTICIA_MS = 120_000;
/** O banco e as fotos moram no mesmo disco. */
const FOLGA_NO_DISCO = 5_000_000_000;

const NOME_DE_MODELO = /^[a-z0-9][\w.-]*(?:\/[\w.-]+)*(?::[\w.-]+)?$/i;

// ---------------------------------------------------------------------------
// A situação
// ---------------------------------------------------------------------------

export async function lerServidor(): Promise<Servidor> {
	const disco = await statfs('/').catch(() => null);
	return {
		processadores: cpus().length,
		memoria: totalmem(),
		memoriaLivre: freemem(),
		discoLivre: disco ? disco.bavail * disco.bsize : null
	};
}

/** Nome sem ponto é serviço do mesmo Docker. */
function naMesmaMaquina(base: string): boolean {
	const { hostname } = new URL(base);
	return !hostname.includes('.') || hostname.startsWith('127.');
}

export async function situacaoLocal(
	config: ConfigProvedor,
	ler: () => Promise<Servidor> = lerServidor
): Promise<SituacaoLocal> {
	const base = baseOllama(config.baseUrl);
	const parado = {
		versao: null,
		modelos: [],
		servidor: naMesmaMaquina(base) ? await ler() : null,
		baixa: baixaDe(base)
	};
	const fora = rodaForaDoServidor(base, config.IA_MODELO);
	if (fora) return { ok: false, erro: fora, ...parado };
	try {
		const [versao, baixados] = await Promise.all([
			fetch(`${base}/api/version`, {
				headers: cabecalhosOllama(config),
				signal: AbortSignal.timeout(LIMITE_SITUACAO_MS)
			}).then((r) => r.json() as Promise<{ version?: string }>),
			modelosBaixados(config, { limiteMs: LIMITE_SITUACAO_MS })
		]);
		if (!baixados.ok) return { ok: false, erro: baixados.erro, ...parado };
		return {
			ok: true,
			...parado,
			versao: versao.version ?? null,
			modelos: baixados.modelos
		};
	} catch (erro) {
		return {
			ok: false,
			erro:
				erro instanceof SyntaxError
					? `O que respondeu em ${base} não é o Ollama.`
					: `Nada respondeu em ${base}.`,
			...parado
		};
	}
}

/**
 * Para o vigia (DEPLOY.md): o modelo do nosso servidor está pronto para responder? `null` quando
 * ninguém depende dele, com o assistente desligado ou outro jeito de responder.
 */
export async function modeloDePe(banco: Database): Promise<boolean | null> {
	const [usa] = await banco
		.select({ teamId: featureFlag.teamId })
		.from(featureFlag)
		.where(and(eq(featureFlag.key, 'ia_assistente'), eq(featureFlag.enabled, true)))
		.limit(1);
	const config = usa && (await carregarConfigIa(banco, usa.teamId));
	if (!config?.ativo || config.IA_PROVEDOR !== 'ollama') return null;
	const r = await modelosBaixados(config, { limiteMs: LIMITE_SITUACAO_MS }).catch(() => null);
	return Boolean(r?.ok && r.modelos.some((m) => m.nome === nomeCompleto(config.IA_MODELO)));
}

// ---------------------------------------------------------------------------
// Baixar
// ---------------------------------------------------------------------------

/**
 * Um download por vez, no processo da API: continua com a tela fechada. Se a API reiniciar, ele para,
 * e baixar de novo segue de onde estava, porque o Ollama guarda o pedaço que já veio.
 */
let atual: { base: string; baixa: Baixa; parar: AbortController } | null = null;

const terminou = (b: Baixa) => b.etapa === 'pronto' || b.etapa === 'erro';
const baixaDe = (base: string) => (atual?.base === base ? { ...atual.baixa } : null);

export function pararBaixa(): void {
	atual?.parar.abort();
	atual = null;
}

export function baixarModelo(
	config: ConfigProvedor,
	ler: () => Promise<Servidor> = lerServidor
): { ok: true } | { ok: false; erro: string; ocupado?: true } {
	const base = baseOllama(config.baseUrl);
	const modelo = config.IA_MODELO.trim();
	if (!NOME_DE_MODELO.test(modelo)) {
		return { ok: false, erro: `Confira o nome do modelo. Exemplo: ${MODELOS_LOCAIS[0].nome}.` };
	}
	const fora = rodaForaDoServidor(base, modelo);
	if (fora) return { ok: false, erro: fora };
	if (atual && !terminou(atual.baixa)) {
		if (atual.base === base && atual.baixa.modelo === modelo) return { ok: true };
		return {
			ok: false,
			ocupado: true,
			erro: `O servidor ainda está baixando ${atual.baixa.modelo}. Espere terminar ou pare antes.`
		};
	}

	const baixa: Baixa = {
		modelo,
		etapa: 'comecando',
		baixado: 0,
		total: 0,
		segundosRestantes: null
	};
	const parar = new AbortController();
	atual = { base, baixa, parar };
	void puxar(base, config, baixa, parar, ler).catch((erro) => {
		if (atual?.baixa !== baixa) return;
		console.error(`[IA:ollama] download (modelo=${modelo})`, erro);
		falhar(baixa, 'A conexão com o Ollama caiu. O que já baixou fica guardado: tente de novo.');
	});
	return { ok: true };
}

function falhar(baixa: Baixa, erro: string): void {
	Object.assign(baixa, { etapa: 'erro', erro, segundosRestantes: null } satisfies Partial<Baixa>);
}

type Andamento = { status?: string; digest?: string; total?: number; completed?: number };

async function puxar(
	base: string,
	config: ConfigProvedor,
	baixa: Baixa,
	parar: AbortController,
	ler: () => Promise<Servidor>
): Promise<void> {
	let relogio: ReturnType<typeof setTimeout> | undefined;
	const recomecarContagem = () => {
		clearTimeout(relogio);
		relogio = setTimeout(() => parar.abort(), LIMITE_SEM_NOTICIA_MS);
	};
	recomecarContagem();
	try {
		const res = await fetch(`${base}/api/pull`, {
			method: 'POST',
			headers: cabecalhosOllama(config),
			body: JSON.stringify({ model: baixa.modelo, stream: true }),
			signal: parar.signal
		});
		if (!res.body) throw new Error(`HTTP ${res.status}`);

		const camadas = new Map<string, { total: number; baixado: number }>();
		let comeco: { baixado: number; em: number } | null = null;
		for await (const linha of linhasDe<Andamento & { error?: string }>(res.body)) {
			recomecarContagem();
			if (linha.error) return falhar(baixa, traduzirFalha(linha.error, baixa.modelo));
			if (linha.status === 'success') {
				Object.assign(baixa, { etapa: 'pronto', segundosRestantes: null } satisfies Partial<Baixa>);
				return;
			}
			if (!linha.digest || !linha.total) {
				if (baixa.total > 0) baixa.etapa = 'conferindo';
				continue;
			}

			const nova = !camadas.has(linha.digest);
			camadas.set(linha.digest, { total: linha.total, baixado: linha.completed ?? 0 });
			const soma = [...camadas.values()];
			baixa.etapa = 'baixando';
			baixa.total = soma.reduce((t, c) => t + c.total, 0);
			baixa.baixado = soma.reduce((t, c) => t + c.baixado, 0);
			comeco ??= { baixado: baixa.baixado, em: Date.now() };
			baixa.segundosRestantes = restante(baixa, comeco);

			if (nova && naMesmaMaquina(base)) {
				const { discoLivre } = await ler();
				const falta = baixa.total - baixa.baixado;
				if (discoLivre !== null && falta + FOLGA_NO_DISCO > discoLivre) {
					falhar(
						baixa,
						`Faltam ${gb(falta)} para baixar e o disco tem ${gb(discoLivre)} livres. O app precisa de ${gb(FOLGA_NO_DISCO)} de folga para o banco e as fotos. Libere espaço e tente de novo.`
					);
					return parar.abort();
				}
			}
		}
		if (!terminou(baixa)) throw new Error('acabou sem terminar');
	} finally {
		clearTimeout(relogio);
	}
}

/** Pelo ritmo desde o começo, com ao menos 3 segundos de amostra. */
function restante(baixa: Baixa, comeco: { baixado: number; em: number }): number | null {
	const segundos = (Date.now() - comeco.em) / 1000;
	const veio = baixa.baixado - comeco.baixado;
	if (segundos < 3 || veio <= 0) return null;
	return Math.round((baixa.total - baixa.baixado) / (veio / segundos));
}

function traduzirFalha(erro: string, modelo: string): string {
	if (/file does not exist|not found/i.test(erro)) {
		return `O Ollama não tem um modelo chamado “${modelo}”. Confira o nome.`;
	}
	if (/no space left/i.test(erro)) {
		return 'Acabou o espaço no disco do servidor. Libere espaço e tente de novo.';
	}
	if (/no such host|dial tcp|i\/o timeout|connection refused|registry\.ollama\.ai/i.test(erro)) {
		return 'O servidor não conseguiu chegar ao site do Ollama. Confira se ele tem saída para a internet e tente de novo.';
	}
	return `O download falhou: ${erro.replace(/\s+/g, ' ').slice(0, 200)}`;
}

// ---------------------------------------------------------------------------
// Medir
// ---------------------------------------------------------------------------

export type TesteIa = {
	ok: boolean;
	latenciaMs: number;
	provedor: ProvedorIa;
	modelo: string;
	resposta?: string;
	erro?: string;
	/** Só do modelo local: até a primeira palavra, quanto disso foi carregar, e a memória que ocupa. */
	primeiraMs?: number;
	cargaMs?: number;
	memoria?: number | null;
};

/** Uma pergunta como as da equipe, com as mesmas instruções: o tempo medido é o que a pessoa espera. */
export async function medirModeloLocal(config: ConfigProvedor): Promise<TesteIa> {
	const comum = { provedor: config.IA_PROVEDOR, modelo: config.IA_MODELO };
	const inicio = Date.now();
	let primeiraMs = 0;
	const r = await chamarOllama({
		config,
		system: INSTRUCOES,
		user: montarPergunta({
			agora: new Date(),
			anteriores: [],
			mensagem: 'Como receber bem quem vem ao encontro pela primeira vez?',
			dados: null,
			telas: null,
			limpar: (texto) => texto
		}),
		maxTokens: 400,
		pararEm: MARCAS_DO_PEDIDO,
		aoReceber: () => (primeiraMs ||= Date.now() - inicio)
	});
	const latenciaMs = Date.now() - inicio;
	if (!r.ok) {
		return { ok: false, latenciaMs, ...comum, erro: r.detalhe ?? 'O modelo não respondeu.' };
	}
	return {
		ok: true,
		latenciaMs,
		...comum,
		resposta: r.texto,
		primeiraMs,
		cargaMs: r.cargaMs ?? 0,
		memoria: await memoriaDoModelo(config)
	};
}

async function memoriaDoModelo(config: ConfigProvedor): Promise<number | null> {
	try {
		const res = await fetch(`${baseOllama(config.baseUrl)}/api/ps`, {
			headers: cabecalhosOllama(config),
			signal: AbortSignal.timeout(LIMITE_SITUACAO_MS)
		});
		const { models = [] } = (await res.json()) as {
			models?: Array<{ name?: string; size?: number }>;
		};
		return models.find((m) => m.name === nomeCompleto(config.IA_MODELO))?.size ?? null;
	} catch {
		return null;
	}
}
