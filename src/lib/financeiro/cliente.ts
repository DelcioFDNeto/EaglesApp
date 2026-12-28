/**
 * As chamadas do financeiro para as telas. Cada uma devolve o que a tela usa ou lança
 * `Error` com a mensagem da API (ou uma genérica), para a tela mostrar como está.
 */
import { apiFetch } from '$lib/api';
import { pedir } from '$lib/pedir';
import type {
	CategoriaFinanceira,
	ConfigContribuicao,
	ContaFinanceira,
	ContribuicoesDoMes,
	LinhaMovimentacao,
	Mes,
	PainelFinanceiro,
	PermissoesFinanceiro,
	ResultadoEvento,
	ResumoFinanceiro,
	TipoConta
} from '$shared/financeiro/tipos';
import type { RotaFolha } from './formulario';

const FALHA = 'Não foi possível concluir. Tente de novo.';

async function chamar<T>(caminho: string, method = 'GET', corpo?: unknown): Promise<T> {
	if (method === 'GET') return pedir<T>(apiFetch(caminho));
	let res: Response;
	try {
		res = await apiFetch(caminho, {
			method,
			...(corpo !== undefined && { body: JSON.stringify(corpo) })
		});
	} catch {
		// Sem rede: a mensagem do navegador ("Failed to fetch") não diz nada a ninguém.
		throw new Error(FALHA);
	}
	const dados = (await res.json().catch(() => ({}))) as { erro?: unknown };
	if (!res.ok) throw new Error(typeof dados.erro === 'string' ? dados.erro : FALHA);
	return dados as T;
}

// ---- Leitura -------------------------------------------------------------------

export async function buscarPermissoes(): Promise<PermissoesFinanceiro> {
	const r = await chamar<{ permissoes: PermissoesFinanceiro }>('/api/financeiro/permissoes');
	return r.permissoes;
}

export function buscarPainel(): Promise<PainelFinanceiro> {
	return chamar<PainelFinanceiro>('/api/financeiro/painel');
}

export function buscarContribuicoes(mes?: Mes): Promise<ContribuicoesDoMes> {
	const q = mes ? `?mes=${encodeURIComponent(mes)}` : '';
	return chamar<ContribuicoesDoMes>(`/api/financeiro/contribuicoes${q}`);
}

export async function buscarEventosFinanceiro(): Promise<ResultadoEvento[]> {
	return (await chamar<{ eventos: ResultadoEvento[] }>('/api/financeiro/eventos')).eventos;
}

export function buscarEventoFinanceiro(
	id: string
): Promise<{ evento: ResultadoEvento; podeLancar: boolean }> {
	return chamar(`/api/financeiro/eventos/${encodeURIComponent(id)}`);
}

export type RespostaMovimentacoes = {
	escopoVisibilidade: 'all' | 'group' | 'own';
	permissoesFinanceiro: PermissoesFinanceiro;
	/** Totais de tudo o que passa pelos filtros (não só da página). */
	resumo: ResumoFinanceiro;
	responsaveis: { id: string; nome: string }[];
	/** Até 200 linhas, das mais recentes. */
	movimentacoes: LinhaMovimentacao[];
};

export function buscarMovimentacoes(params: URLSearchParams): Promise<RespostaMovimentacoes> {
	const q = params.toString();
	return chamar<RespostaMovimentacoes>(`/api/financeiro/movimentacoes${q ? `?${q}` : ''}`);
}

export async function buscarCategorias(): Promise<CategoriaFinanceira[]> {
	return (await chamar<{ categorias: CategoriaFinanceira[] }>('/api/financeiro/categorias'))
		.categorias;
}

/** Cria uma categoria (a tela de Ajustes; as de sistema não passam por aqui). */
export async function criarCategoria(dados: {
	name: string;
	slug: string;
	kind: 'entrada' | 'saida';
	isDonation: boolean;
}): Promise<void> {
	await chamar('/api/financeiro/categorias', 'POST', dados);
}

// ---- Contas --------------------------------------------------------------------

/** As contas ativas; `todas` inclui as desativadas (só para quem gerencia). */
export async function buscarContas(todas = false): Promise<ContaFinanceira[]> {
	const q = todas ? '?todas=1' : '';
	return (await chamar<{ contas: ContaFinanceira[] }>(`/api/financeiro/contas${q}`)).contas;
}

export async function criarConta(dados: { name: string; kind: TipoConta }): Promise<void> {
	await chamar('/api/financeiro/contas', 'POST', dados);
}

export async function atualizarConta(
	id: string,
	dados: { name?: string; active?: boolean }
): Promise<void> {
	await chamar(`/api/financeiro/contas/${encodeURIComponent(id)}`, 'PUT', dados);
}

// ---- Lançamentos ---------------------------------------------------------------

/** Lança o pedido montado pela folha; devolve a mensagem da API. */
export async function lancar(
	rota: RotaFolha,
	corpo: Record<string, unknown>
): Promise<{ mensagem: string }> {
	const r = await chamar<{ mensagem?: string }>(rota, 'POST', corpo);
	return { mensagem: r.mensagem ?? 'Movimentação registrada no livro-caixa.' };
}

export async function lancarSaldoInicial(dados: {
	accountId: string;
	amountCents: number;
	occurredAt?: string;
}): Promise<void> {
	await chamar('/api/financeiro/saldo-inicial', 'POST', dados);
}

export async function estornar(id: string, motivo: string): Promise<{ mensagem: string }> {
	const r = await chamar<{ mensagem?: string }>(
		`/api/financeiro/movimentacoes/${encodeURIComponent(id)}/estornar`,
		'POST',
		{ motivo }
	);
	return { mensagem: r.mensagem ?? 'Estorno registrado.' };
}

// ---- Contribuição mensal -------------------------------------------------------

/** Liga ou muda a contribuição mensal; `incluidos` é quantos entraram na lista agora. */
export async function salvarConfigContribuicao(
	config: ConfigContribuicao
): Promise<{ incluidos: number }> {
	const r = await chamar<{ incluidos?: number }>(
		'/api/financeiro/contribuicoes/config',
		'PUT',
		config
	);
	return { incluidos: r.incluidos ?? 0 };
}

/** A configuração da contribuição mensal; `null` enquanto ninguém a ligou. */
export async function buscarConfigContribuicao(): Promise<ConfigContribuicao | null> {
	return (
		await chamar<{ config: ConfigContribuicao | null }>('/api/financeiro/contribuicoes/config')
	).config;
}

/** Uma regra de valor mínimo ativa, como GET /api/financeiro/regras devolve. */
export type RegraContribuicao = {
	id: string;
	categoryId: string;
	categoryName: string;
	roleKey: string | null;
	minAmountCents: number;
	period: 'mensal' | 'avulso';
	active: boolean;
};
export type PapelResumo = { key: string; name: string };

/** As regras ativas e os papéis da equipe pelo nome (sem o Master). */
export function buscarRegras(): Promise<{ regras: RegraContribuicao[]; papeis: PapelResumo[] }> {
	return chamar('/api/financeiro/regras');
}

/** Define o mínimo de um papel (`null` = para todos); troca o mínimo anterior do mesmo papel. */
export async function salvarRegra(dados: {
	categoryId: string;
	roleKey: string | null;
	minAmountCents: number;
	period: 'mensal';
}): Promise<void> {
	await chamar('/api/financeiro/regras', 'POST', dados);
}

export async function incluirContribuinte(dados: {
	personId: string;
	inicio?: Mes;
}): Promise<void> {
	await chamar('/api/financeiro/contribuintes', 'POST', dados);
}

export async function atualizarContribuinte(
	id: string,
	dados: { inicio?: Mes; fim?: Mes | null }
): Promise<void> {
	await chamar(`/api/financeiro/contribuintes/${encodeURIComponent(id)}`, 'PATCH', dados);
}

// ---- Listas de apoio da folha --------------------------------------------------

export type PessoaResumo = { id: string; nome: string };
export type EventoResumo = { id: string; title: string; startsAt: string; status: string };
export type GrupoResumo = { id: string; name: string };

/** As pessoas que quem lança pode ver (uma vez cada, mesmo em mais de um subgrupo). */
export async function buscarPessoas(): Promise<PessoaResumo[]> {
	const r = await chamar<{ pessoas: PessoaResumo[] }>('/api/pessoas');
	const vistas = new Map<string, PessoaResumo>();
	for (const p of r.pessoas) if (!vistas.has(p.id)) vistas.set(p.id, { id: p.id, nome: p.nome });
	return [...vistas.values()];
}

export async function buscarEventos(): Promise<EventoResumo[]> {
	const r = await chamar<{ eventos: EventoResumo[] }>('/api/eventos');
	return r.eventos.map((e) => ({
		id: e.id,
		title: e.title,
		startsAt: e.startsAt,
		status: e.status
	}));
}

export async function buscarGrupos(): Promise<GrupoResumo[]> {
	const r = await chamar<{ grupos: GrupoResumo[] }>('/api/grupos');
	return r.grupos.map((g) => ({ id: g.id, name: g.name }));
}

/** Envia a foto do comprovante; devolve a URL autenticada (`/api/arquivos/<id>`). */
export async function enviarComprovante(arquivo: File): Promise<string> {
	const form = new FormData();
	form.append('file', arquivo);
	form.append('scope', 'comprovante');
	let res: Response;
	try {
		res = await apiFetch('/api/arquivos', { method: 'POST', body: form });
	} catch {
		throw new Error('Não foi possível enviar o comprovante.');
	}
	const d = (await res.json().catch(() => ({}))) as { erro?: string; arquivo?: { url?: string } };
	if (!res.ok || !d.arquivo?.url)
		throw new Error(d.erro ?? 'Não foi possível enviar o comprovante.');
	return d.arquivo.url;
}

/** O CSV da prestação de contas com os mesmos filtros da lista. */
export async function baixarCsv(params: URLSearchParams): Promise<Blob> {
	let res: Response;
	try {
		res = await apiFetch(`/api/financeiro/exportar?${params.toString()}`, { method: 'GET' });
	} catch {
		throw new Error('Não foi possível exportar o CSV.');
	}
	if (!res.ok) {
		const d = (await res.json().catch(() => ({}))) as { erro?: string };
		throw new Error(d.erro ?? 'Não foi possível exportar o CSV.');
	}
	return res.blob();
}
