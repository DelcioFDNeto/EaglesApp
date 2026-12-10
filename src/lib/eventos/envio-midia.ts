/**
 * Envio das fotos e vídeos dos momentos do evento.
 *
 * O arquivo sobe em partes de 5 MB (abaixo do limite por requisição da API), cada parte com até
 * três tentativas; recusa do servidor (4xx, cota cheia) não é tentada de novo. A foto é reduzida
 * no aparelho antes de subir. O vídeo sobe como está, mas o aparelho confere a duração antes, para
 * não gastar a internet de quem envia com um vídeo que o servidor vai recusar.
 */

import { apiFetch } from '$lib/api';
import { reduzirParaEnvio } from '$lib/imagem';
import { formatarLimite, type TipoMidia } from '$shared/midias';

/** Falha do envio com a mensagem para a pessoa; `repetir` diz se vale tentar de novo. */
export class ErroDeEnvio extends Error {
	constructor(
		mensagem: string,
		readonly repetir: boolean
	) {
		super(mensagem);
		this.name = 'ErroDeEnvio';
	}
}

const SEM_CONEXAO = 'Sem conexão. O arquivo não foi enviado; tente de novo.';
const FALHA_SEM_MOTIVO = 'Não foi possível enviar o arquivo. Tente de novo.';
const ARQUIVO_INVALIDO = 'Este arquivo não é uma foto ou vídeo válido.';
const EXTENSAO_DE_VIDEO = /\.(mp4|m4v|mov|3gp|3g2|webm|mkv)$/i;
/** Quanto o aparelho espera para ler a duração do vídeo antes de deixar o servidor decidir. */
const PRAZO_DURACAO_MS = 5000;

const esperar = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

async function comTentativas<T>(
	fazer: () => Promise<T>,
	tentativas: number,
	pausaMs: number
): Promise<T> {
	for (let tentativa = 1; ; tentativa++) {
		try {
			return await fazer();
		} catch (e) {
			const repetir = !(e instanceof ErroDeEnvio) || e.repetir;
			if (!repetir || tentativa >= tentativas) throw e;
			await esperar(pausaMs * tentativa);
		}
	}
}

/**
 * Manda `total` em partes de `tamanhoParte`, em ordem. Cada parte tem até `tentativas`
 * tentativas, com uma pausa que cresce a cada uma; se uma parte não passa, as seguintes não são
 * enviadas. `aoProgredir` recebe a fração já enviada, de 0 a 1.
 */
export async function enviarEmPartes(o: {
	total: Blob;
	tamanhoParte: number;
	enviarParte: (n: number, parte: Blob) => Promise<void>;
	aoProgredir?: (fracao: number) => void;
	tentativas?: number;
	/** Pausa antes de tentar de novo, multiplicada pelo número da tentativa. */
	pausaMs?: number;
}): Promise<void> {
	const { total, tamanhoParte, enviarParte, aoProgredir, tentativas = 3, pausaMs = 800 } = o;
	const partes = Math.max(1, Math.ceil(total.size / tamanhoParte));
	aoProgredir?.(0);
	for (let n = 0; n < partes; n++) {
		const parte = total.slice(n * tamanhoParte, (n + 1) * tamanhoParte);
		await comTentativas(() => enviarParte(n, parte), tentativas, pausaMs);
		aoProgredir?.((n + 1) / partes);
	}
}

/**
 * A recusa que o aparelho dá antes de subir um vídeo mais longo que o limite, com a mesma
 * regra do servidor. Sem a duração (o navegador não leu o arquivo), deixa subir: o servidor
 * confere de novo.
 */
export function recusaDeDuracao(duracao: number | null, maxSegundos: number): string | null {
	if (duracao === null || !(duracao > maxSegundos)) return null;
	return `O vídeo passa de ${formatarLimite(maxSegundos)}.`;
}

/**
 * Vídeo pelo tipo do arquivo ou, quando o aparelho não diz o tipo, pela extensão; o resto vai
 * como foto. Quem confere de verdade é o servidor, pelos bytes.
 */
export function tipoDoArquivo(arquivo: { type: string; name: string }): TipoMidia {
	if (arquivo.type.startsWith('video/')) return 'video';
	if (!arquivo.type.startsWith('image/') && EXTENSAO_DE_VIDEO.test(arquivo.name)) return 'video';
	return 'foto';
}

/** A duração do vídeo em segundos, lida pelo navegador; `null` se ele não conseguir. */
export function duracaoDoVideo(arquivo: File): Promise<number | null> {
	return new Promise((resolve) => {
		const url = URL.createObjectURL(arquivo);
		const video = document.createElement('video');
		let feito = false;
		const terminar = (duracao: number | null) => {
			if (feito) return;
			feito = true;
			clearTimeout(prazo);
			video.onloadedmetadata = null;
			video.onerror = null;
			video.removeAttribute('src');
			video.load();
			URL.revokeObjectURL(url);
			resolve(duracao);
		};
		const prazo = setTimeout(() => terminar(null), PRAZO_DURACAO_MS);
		video.preload = 'metadata';
		video.muted = true;
		video.playsInline = true;
		video.onloadedmetadata = () =>
			terminar(Number.isFinite(video.duration) ? video.duration : null);
		video.onerror = () => terminar(null);
		video.src = url;
	});
}

/** Chama a API e transforma falha em `ErroDeEnvio`: rede e erro do servidor valem nova tentativa. */
async function chamar(caminho: string, opcoes: RequestInit): Promise<Response> {
	let res: Response;
	try {
		res = await apiFetch(caminho, opcoes);
	} catch {
		throw new ErroDeEnvio(SEM_CONEXAO, true);
	}
	if (res.ok) return res;
	const dados = (await res.json().catch(() => ({}))) as { erro?: unknown };
	// 507 é a cota cheia: tentar de novo não abre espaço.
	const repetir = (res.status >= 500 && res.status !== 507) || res.status === 429;
	throw new ErroDeEnvio(typeof dados.erro === 'string' ? dados.erro : FALHA_SEM_MOTIVO, repetir);
}

/**
 * Envia uma foto ou vídeo para os momentos do evento: cria o envio, sobe as partes e conclui.
 * Se algo falha depois de criado, o envio pela metade é apagado (e, se nem isso der, a limpeza
 * de 24 h cuida). Devolve o id da mídia, que segue para a preparação no servidor.
 */
export async function enviarMidia(
	eventoId: string,
	arquivo: File,
	limites: { videoMaxSegundos: number },
	aoProgredir?: (fracao: number) => void
): Promise<{ id: string }> {
	if (arquivo.size === 0) throw new ErroDeEnvio(ARQUIVO_INVALIDO, false);
	const tipo = tipoDoArquivo(arquivo);
	let corpo: Blob = arquivo;
	if (tipo === 'foto') {
		corpo = await reduzirParaEnvio(arquivo);
	} else {
		const recusa = recusaDeDuracao(await duracaoDoVideo(arquivo), limites.videoMaxSegundos);
		if (recusa) throw new ErroDeEnvio(recusa, false);
	}

	const base = `/api/eventos/${encodeURIComponent(eventoId)}/midias`;
	// Criar não é repetido: uma resposta perdida deixaria dois envios abertos.
	const criado = (await (
		await chamar(base, { method: 'POST', body: JSON.stringify({ tipo, bytes: corpo.size }) })
	).json()) as { id: string; partes: number; tamanhoParte: number };
	const raiz = `${base}/${encodeURIComponent(criado.id)}`;

	try {
		await enviarEmPartes({
			total: corpo,
			tamanhoParte: criado.tamanhoParte,
			enviarParte: async (n, parte) => {
				await chamar(`${raiz}/partes/${n}`, {
					method: 'PUT',
					body: parte,
					headers: { 'Content-Type': 'application/octet-stream' }
				});
			},
			aoProgredir
		});
		// Concluir de novo não faz mal: a API só devolve a situação atual.
		await comTentativas(() => chamar(`${raiz}/concluir`, { method: 'POST' }), 3, 800);
	} catch (e) {
		void apiFetch(raiz, { method: 'DELETE' }).catch(() => {});
		throw e;
	}
	return { id: criado.id };
}
