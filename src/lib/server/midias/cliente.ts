import type { TipoMidia, VarianteMidia } from '$shared/midias';
import { configMidias, type ConfigMidias } from './config';

/** Resposta quando faltam MIDIAS_URL, MIDIAS_CHAVE ou MIDIAS_LINK_SEGREDO. */
export const MENSAGEM_NAO_CONFIGURADO = 'Fotos e vídeos ainda não estão configurados no servidor.';

/** Resposta quando o serviço não atende (fora do ar, erro interno, resposta inesperada). */
export function mensagemForaDoAr(oQue: 'a arte' | 'a imagem' | 'o arquivo' | 'a foto'): string {
	return `Não foi possível preparar ${oQue} agora. Tente de novo em alguns minutos.`;
}

export class MidiasNaoConfiguradas extends Error {
	constructor() {
		super(MENSAGEM_NAO_CONFIGURADO);
		this.name = 'MidiasNaoConfiguradas';
	}
}

export class MidiasForaDoAr extends Error {
	constructor(detalhe: string, causa?: unknown) {
		super(`Serviço de mídias não atendeu: ${detalhe}`, { cause: causa });
		this.name = 'MidiasForaDoAr';
	}
}

/** O serviço abriu o arquivo e recusou; `message` é a frase dele para a pessoa. */
export class ArquivoRecusado extends Error {
	constructor(
		readonly codigo: string,
		mensagem: string
	) {
		super(mensagem);
		this.name = 'ArquivoRecusado';
	}
}

export type SituacaoNoServico = {
	situacao: 'processando' | 'pronta' | 'recusada' | 'desconhecida';
	motivo?: string;
	largura?: number;
	altura?: number;
	duracaoSegundos?: number;
	bytes?: number;
};

/** Tempo máximo de uma chamada (menos `buscar`, que entrega o arquivo aos poucos). */
const PRAZO_MS = 60_000;

/** Troca a extensão do nome pela do formato limpo (`mapa.webp` → `mapa.jpg`). */
export function trocarExtensao(
	nome: string,
	mime: 'image/jpeg' | 'image/png' | 'image/webp'
): string {
	const extensao = mime === 'image/jpeg' ? 'jpg' : mime.slice('image/'.length);
	const ponto = nome.lastIndexOf('.');
	const base = ponto > 0 ? nome.slice(0, ponto) : nome;
	return `${base || 'imagem'}.${extensao}`;
}

/**
 * Cliente HTTP do serviço de mídias (rede interna, cabeçalho `x-midias-chave`).
 * Sem configuração → `MidiasNaoConfiguradas`; rede, 5xx ou resposta inesperada →
 * `MidiasForaDoAr`; 422 → `ArquivoRecusado`.
 */
export function clienteMidias(cfg: ConfigMidias | null = configMidias()) {
	async function chamar(
		caminho: string,
		init: { method: string; body?: Uint8Array | string; headers?: Record<string, string> },
		comPrazo = true
	): Promise<Response> {
		if (!cfg) throw new MidiasNaoConfiguradas();
		let res: Response;
		try {
			res = await fetch(`${cfg.url}${caminho}`, {
				method: init.method,
				body: init.body as BodyInit | undefined,
				headers: { ...init.headers, 'x-midias-chave': cfg.chave },
				signal: comPrazo ? AbortSignal.timeout(PRAZO_MS) : undefined
			});
		} catch (e) {
			throw new MidiasForaDoAr(`${init.method} ${caminho} falhou`, e);
		}
		if (res.status === 422) {
			const corpo = (await res.json().catch(() => null)) as {
				codigo?: unknown;
				mensagem?: unknown;
			} | null;
			throw new ArquivoRecusado(
				typeof corpo?.codigo === 'string' ? corpo.codigo : 'falhou',
				typeof corpo?.mensagem === 'string'
					? corpo.mensagem
					: 'Não foi possível preparar este arquivo.'
			);
		}
		return res;
	}

	async function inesperada(res: Response, caminho: string): Promise<never> {
		await res.body?.cancel().catch(() => {});
		throw new MidiasForaDoAr(`${caminho} respondeu ${res.status}`);
	}

	return {
		/** Imagem sem metadados: PNG continua PNG; o resto vira JPEG. */
		async limparImagem(
			bytes: Uint8Array,
			destino: 'arte' | 'anexo' | 'retrato'
		): Promise<{ bytes: Uint8Array; mime: 'image/jpeg' | 'image/png' }> {
			const caminho = `/limpar-imagem?destino=${destino}`;
			const res = await chamar(caminho, {
				method: 'POST',
				body: bytes,
				headers: { 'Content-Type': 'application/octet-stream' }
			});
			const mime = res.headers.get('content-type');
			if (res.status !== 200 || (mime !== 'image/jpeg' && mime !== 'image/png')) {
				return inesperada(res, caminho);
			}
			return { bytes: new Uint8Array(await res.arrayBuffer()), mime };
		},

		async enviarParte(id: string, n: number, corpo: Uint8Array): Promise<void> {
			const caminho = `/envios/${id}/partes/${n}`;
			const res = await chamar(caminho, {
				method: 'PUT',
				body: corpo,
				headers: { 'Content-Type': 'application/octet-stream' }
			});
			// 409: o envio já foi concluído lá; repetir uma parte não muda nada.
			if (res.status !== 204 && res.status !== 409) return inesperada(res, caminho);
			await res.body?.cancel().catch(() => {});
		},

		async concluir(id: string, tipo: TipoMidia, partes: number): Promise<'ok' | 'falta_parte'> {
			const caminho = `/envios/${id}/concluir`;
			const res = await chamar(caminho, {
				method: 'POST',
				body: JSON.stringify({ tipo, partes }),
				headers: { 'Content-Type': 'application/json' }
			});
			if (res.status === 202) {
				await res.body?.cancel().catch(() => {});
				return 'ok';
			}
			if (res.status === 400) {
				const corpo = (await res.json().catch(() => null)) as { erro?: unknown } | null;
				if (corpo?.erro === 'falta_parte') return 'falta_parte';
				throw new MidiasForaDoAr(`${caminho} respondeu 400 ${String(corpo?.erro)}`);
			}
			return inesperada(res, caminho);
		},

		async situacao(id: string): Promise<SituacaoNoServico> {
			const caminho = `/midias/${id}`;
			const res = await chamar(caminho, { method: 'GET' });
			if (res.status !== 200) return inesperada(res, caminho);
			return (await res.json()) as SituacaoNoServico;
		},

		/** A resposta do serviço como veio (200, 206, 404 ou 416), para repassar ao app. */
		async buscar(id: string, variante: VarianteMidia, range: string | null): Promise<Response> {
			const caminho = `/midias/${id}/${variante}`;
			const res = await chamar(
				caminho,
				{ method: 'GET', headers: range ? { Range: range } : {} },
				false
			);
			if (res.status >= 500 || res.status === 401) return inesperada(res, caminho);
			return res;
		},

		async remover(id: string): Promise<void> {
			const caminho = `/midias/${id}`;
			const res = await chamar(caminho, { method: 'DELETE' });
			if (res.status !== 204) return inesperada(res, caminho);
		}
	};
}

export type ClienteMidias = ReturnType<typeof clienteMidias>;
