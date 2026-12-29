/**
 * As chamadas do Hall da Fama para as telas. Cada uma devolve o que a tela usa ou lança
 * `ErroHall`, com a mensagem da API (ou uma genérica) e, quando a API manda, a lista de
 * problemas a corrigir.
 */
import { api } from '$lib/api';
import { SEM_CONEXAO, SEM_RESPOSTA } from '$lib/pedir';
import type {
	AudioAwardCriarEntrada,
	AudioAwardEditarEntrada,
	EdicaoEntrada,
	LiderEntrada,
	TrofeuEntrada
} from '$shared/hall/esquemas';
import type {
	AudioAwardApi,
	EdicaoApi,
	EventoParaTrofeuApi,
	MuralApi,
	PessoaParaIndicarApi,
	ResumoEdicaoApi,
	TrofeuApi
} from '$shared/hall/tipos';
import type { ConfigVisualHall } from '$shared/hall/visual';
import type { FotoLocal } from './edicao-local';

export class ErroHall extends Error {
	/** O status HTTP da resposta; 0 quando a chamada nem chegou ao servidor. */
	status: number;
	problemas: string[];
	/** Os erros por campo, quando a API recusa os dados (`detalhes` da resposta 400). */
	detalhes: Record<string, string[]>;

	constructor(
		mensagem: string,
		status: number,
		problemas: string[] = [],
		detalhes: Record<string, string[]> = {}
	) {
		super(mensagem);
		this.name = 'ErroHall';
		this.status = status;
		this.problemas = problemas;
		this.detalhes = detalhes;
	}
}

function textos(valor: unknown): string[] {
	return Array.isArray(valor) ? valor.filter((p): p is string => typeof p === 'string') : [];
}

async function ler<T>(chamada: () => Promise<Response>): Promise<T> {
	let res: Response;
	try {
		res = await chamada();
	} catch {
		// Sem rede: a mensagem do navegador ("Failed to fetch") não diz nada a ninguém.
		throw new ErroHall(SEM_CONEXAO, 0);
	}
	const dados = (await res.json().catch(() => ({}))) as {
		erro?: unknown;
		problemas?: unknown;
		detalhes?: unknown;
	};
	if (!res.ok) {
		const detalhes: Record<string, string[]> = {};
		if (dados.detalhes && typeof dados.detalhes === 'object') {
			for (const [campo, msgs] of Object.entries(dados.detalhes)) {
				const lista = textos(msgs);
				if (lista.length > 0) detalhes[campo] = lista;
			}
		}
		throw new ErroHall(
			typeof dados.erro === 'string' ? dados.erro : SEM_RESPOSTA,
			res.status,
			textos(dados.problemas),
			detalhes
		);
	}
	return dados as T;
}

/** Para a tela que abre: o que a pessoa não pode ver volta `null`, e não é uma falha. */
export const sePuder = <T>(pedido: Promise<T>): Promise<T | null> =>
	pedido.catch((e) => {
		if (e instanceof ErroHall && e.status === 403) return null;
		throw e;
	});

// ---- Troféus -------------------------------------------------------------------

export function listarTrofeus(): Promise<{
	trofeus: TrofeuApi[];
	visuaisPorAno: Record<string, ConfigVisualHall>;
	podeGerenciar: boolean;
}> {
	return ler(() => api.get('/api/hall/trofeus'));
}

export function salvarTrofeu(entrada: TrofeuEntrada, id?: string): Promise<{ id: string }> {
	return ler(() =>
		id
			? api.put(`/api/hall/trofeus/${encodeURIComponent(id)}`, entrada)
			: api.post('/api/hall/trofeus', entrada)
	);
}

export async function apagarTrofeu(id: string): Promise<void> {
	await ler(() => api.delete(`/api/hall/trofeus/${encodeURIComponent(id)}`));
}

export async function enviarImagem(
	arquivo: File,
	scope: 'trofeu_arte' | 'trofeu_foto'
): Promise<{ id: string; url: string }> {
	const dados = new FormData();
	dados.append('file', arquivo);
	dados.append('scope', scope);
	const r = await ler<{ arquivo: { id: string; url: string } }>(() =>
		api.upload('/api/arquivos', dados)
	);
	return { id: r.arquivo.id, url: r.arquivo.url };
}

/**
 * A foto de quem não tem cadastro no Eagles Awards ou, com `uso` `lider`, a de um retrato do Hall
 * dos Líderes: o servidor a limpa no serviço de mídias (até 800 px, sem metadados) e ela fica
 * guardada até a premiação ou o retrato ser salvo com ela.
 */
export async function enviarFotoDoNome(
	arquivo: File,
	uso: 'award' | 'lider' = 'award'
): Promise<FotoLocal> {
	const dados = new FormData();
	dados.append('file', arquivo);
	dados.append('uso', uso);
	const r = await ler<{ arquivo: { id: string; url: string } }>(() =>
		api.upload('/api/hall/fotos', dados)
	);
	return { arquivoId: r.arquivo.id, url: r.arquivo.url };
}

export async function enviarArquivoAudio(arquivo: File): Promise<{ id: string; url: string }> {
	const dados = new FormData();
	dados.append('file', arquivo);
	dados.append('scope', 'award_audio');
	const r = await ler<{ arquivo: { id: string; url: string } }>(() =>
		api.upload('/api/arquivos', dados)
	);
	return { id: r.arquivo.id, url: r.arquivo.url };
}

export async function listarAudios(): Promise<AudioAwardApi[]> {
	return (await ler<{ audios: AudioAwardApi[] }>(() => api.get('/api/hall/audios'))).audios;
}

export async function criarAudio(entrada: AudioAwardCriarEntrada): Promise<AudioAwardApi> {
	return (await ler<{ audio: AudioAwardApi }>(() => api.post('/api/hall/audios', entrada))).audio;
}

export async function editarAudio(
	id: string,
	entrada: AudioAwardEditarEntrada
): Promise<AudioAwardApi> {
	return (
		await ler<{ audio: AudioAwardApi }>(() =>
			api.patch(`/api/hall/audios/${encodeURIComponent(id)}`, entrada)
		)
	).audio;
}

export async function apagarAudio(id: string): Promise<void> {
	await ler(() => api.delete(`/api/hall/audios/${encodeURIComponent(id)}`));
}

export async function apagarArquivo(id: string): Promise<void> {
	await ler(() => api.delete(`/api/arquivos/${encodeURIComponent(id)}`));
}

export async function eventosDoAno(ano: number): Promise<EventoParaTrofeuApi[]> {
	return (
		await ler<{ eventos: EventoParaTrofeuApi[] }>(() => api.get(`/api/hall/eventos?ano=${ano}`))
	).eventos;
}

// ---- Eagles Awards: gestão --------------------------------------------------------

export async function pessoasParaIndicar(): Promise<PessoaParaIndicarApi[]> {
	return (await ler<{ pessoas: PessoaParaIndicarApi[] }>(() => api.get('/api/hall/pessoas')))
		.pessoas;
}

export async function listarEdicoes(): Promise<ResumoEdicaoApi[]> {
	return (await ler<{ edicoes: ResumoEdicaoApi[] }>(() => api.get('/api/hall/premiacoes'))).edicoes;
}

export async function criarEdicao(ano: number, copiarAnterior: boolean): Promise<void> {
	await ler(() => api.post('/api/hall/premiacoes', { ano, copiarAnterior }));
}

/** A premiação do ano, para o cadastro e para a cerimônia. */
export function buscarEdicao(ano: number): Promise<EdicaoApi> {
	return ler(() => api.get(`/api/hall/premiacoes/${ano}`));
}

export function salvarEdicao(ano: number, entrada: EdicaoEntrada): Promise<{ revisao: number }> {
	return ler(() => api.put(`/api/hall/premiacoes/${ano}`, entrada));
}

// Publicar, voltar para rascunho e apagar levam a revisão que a pessoa viu: se outra pessoa
// gravou depois, o servidor responde 409 em vez de agir sobre um conteúdo que ela não viu.

export function publicarEdicao(ano: number, revisao: number): Promise<EdicaoApi> {
	return ler(() => api.post(`/api/hall/premiacoes/${ano}/publicar`, { revisao }));
}

export function voltarParaRascunho(ano: number, revisao: number): Promise<EdicaoApi> {
	return ler(() => api.post(`/api/hall/premiacoes/${ano}/rascunho`, { revisao }));
}

export async function apagarEdicao(ano: number, revisao: number): Promise<void> {
	await ler(() => api.delete(`/api/hall/premiacoes/${ano}`, { body: JSON.stringify({ revisao }) }));
}

// ---- Eagles Awards: resultados ----------------------------------------------------

export async function anosPublicados(): Promise<number[]> {
	return (await ler<{ anos: number[] }>(() => api.get('/api/hall/resultados'))).anos;
}

export function buscarResultado(ano: number): Promise<EdicaoApi> {
	return ler(() => api.get(`/api/hall/resultados/${ano}`));
}

// ---- Hall dos Líderes ------------------------------------------------------------

export function buscarMural(): Promise<MuralApi> {
	return ler(() => api.get('/api/hall/lideres'));
}

/** Põe um retrato no mural ou, com `id`, muda o que já existe. */
export function salvarLider(entrada: LiderEntrada, id?: string | null): Promise<{ id: string }> {
	return ler(() =>
		id
			? api.put(`/api/hall/lideres/${encodeURIComponent(id)}`, entrada)
			: api.post('/api/hall/lideres', entrada)
	);
}

export async function tirarLider(id: string): Promise<void> {
	await ler(() => api.delete(`/api/hall/lideres/${encodeURIComponent(id)}`));
}

// ---- Estúdio Visual (Hall da Fama & Eagles Awards) ---------------------------------

export function buscarVisualHall(): Promise<{
	visual: ConfigVisualHall;
	podeGerenciar: boolean;
}> {
	return ler(() => api.get('/api/hall/visual'));
}

export async function salvarVisualHall(
	visual: ConfigVisualHall,
	ano?: number,
	escopo: 'awards' | 'trofeus' = 'awards'
): Promise<ConfigVisualHall> {
	const caminho =
		ano !== undefined
			? escopo === 'trofeus'
				? `/api/hall/visual?escopo=trofeus&ano=${ano}`
				: `/api/hall/visual?ano=${ano}`
			: '/api/hall/visual';
	return (await ler<{ visual: ConfigVisualHall }>(() => api.put(caminho, visual))).visual;
}

export async function limparVisualEdicao(
	ano: number,
	escopo: 'awards' | 'trofeus' = 'awards'
): Promise<ConfigVisualHall> {
	const caminho =
		escopo === 'trofeus'
			? `/api/hall/visual?escopo=trofeus&ano=${ano}`
			: `/api/hall/visual?ano=${ano}`;
	return (await ler<{ visual: ConfigVisualHall }>(() => api.delete(caminho))).visual;
}
