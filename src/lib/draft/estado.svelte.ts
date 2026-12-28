/**
 * O que as três abas do Draft dividem: o elenco, os Drafts guardados e o que cada pessoa pode.
 */
import { api } from '$lib/api';
import { pedir } from '$lib/pedir';
import { sessao } from '$lib/sessao.svelte';
import type { AtributosPessoa, FocoDraft, TimeDraftCalculado } from '$shared/atributos';
import type { DraftSalvo, PessoaDraft } from './tipos';
import { draftsVistos, marcarDraftVisto } from './vistos';

/** O que uma ação devolve: deu certo, ou o recado para mostrar. */
export type Resposta<T = undefined> = { ok: true; valor: T } | { ok: false; erro: string };

/** Só o elenco e os Drafts são certos: uma API anterior a esta tela não manda o resto. */
type Veio = {
	perfis: PessoaDraft[];
	sessoes: DraftSalvo[];
	subgrupos?: Array<{ id: string; nome: string }>;
	podeAvaliar?: boolean;
	podeSalvarDraft?: boolean;
	podeAbrirFicha?: boolean;
	euId?: string | null;
};

export class EstadoDoDraft {
	pessoas = $state.raw<PessoaDraft[]>([]);
	subgrupos = $state.raw<Array<{ id: string; nome: string }>>([]);
	salvos = $state.raw<DraftSalvo[]>([]);
	podeAvaliar = $state(false);
	podeSalvar = $state(false);
	podeAbrirFicha = $state(false);
	/** Quem a API diz que está olhando; `undefined` com uma API anterior a esta tela. */
	#euDaApi = $state<string | null | undefined>(undefined);
	/** Muda quando um Draft é marcado como visto, para reler a memória do aparelho. */
	#marcados = $state(0);

	porId = $derived(new Map(this.pessoas.map((p) => [p.id, p])));
	/** Quem está olhando, se estiver no elenco (o Master não está). */
	euId = $derived.by(() => {
		// A API anterior não diz: a sessão sabe, mas pode chegar depois do elenco.
		const eu = this.#euDaApi === undefined ? sessao.dados?.pessoaId : this.#euDaApi;
		return eu && this.porId.has(eu) ? eu : null;
	});
	eu = $derived(this.euId ? this.porId.get(this.euId) : undefined);
	/** Membros ativos sem as quatro notas, que quem olha pode avaliar. */
	porAvaliar = $derived(
		this.pessoas.filter((p) => p.ehMembro && p.podeEditar && !p.atributos.completo)
	);

	/** Quem usa o app, mesmo fora do elenco: a memória do aparelho é por pessoa. */
	#quem = $derived(sessao.dados?.pessoaId ?? this.euId ?? 'alguem');
	#vistos = $derived.by(() => {
		void this.#marcados;
		return draftsVistos(localStorage, this.#quem);
	});

	/** Os dois juntos: sem os Drafts guardados, a tela diria que ninguém montou nada. */
	buscar = async (): Promise<Veio> => {
		const [elenco, guardados] = await Promise.all([
			pedir<Omit<Veio, 'sessoes'>>(api.get('/api/draft/perfis')),
			pedir<Pick<Veio, 'sessoes'>>(api.get('/api/draft/sessoes'))
		]);
		return { ...elenco, sessoes: guardados.sessoes };
	};

	mostrar = (veio: Veio): void => {
		this.pessoas = veio.perfis;
		this.salvos = veio.sessoes;
		this.subgrupos = veio.subgrupos ?? [];
		this.podeAvaliar = veio.podeAvaliar === true;
		this.podeSalvar = veio.podeSalvarDraft === true;
		this.podeAbrirFicha = veio.podeAbrirFicha === true;
		this.#euDaApi = veio.euId;
	};

	jaViu = (id: string): boolean => this.#vistos.has(id);

	marcarVisto(id: string) {
		marcarDraftVisto(localStorage, this.#quem, id);
		this.#marcados += 1;
	}

	atualizarAtributos(id: string, atributos: AtributosPessoa) {
		this.pessoas = this.pessoas.map((p) => (p.id === id ? { ...p, atributos } : p));
	}

	async salvar(dados: {
		titulo: string;
		observacao: string;
		foco: FocoDraft;
		times: TimeDraftCalculado[];
	}): Promise<Resposta<DraftSalvo>> {
		try {
			const res = await api.post('/api/draft/sessoes', {
				titulo: dados.titulo.trim(),
				observacao: dados.observacao.trim() || null,
				foco: dados.foco,
				times: dados.times.map((t) => ({
					nome: t.nome,
					membros: t.membros.map((m) => ({ personId: m.personId, nome: m.nome }))
				}))
			});
			const corpo = await res.json().catch(() => ({}));
			if (!res.ok || !corpo.sessao) {
				return { ok: false, erro: corpo.erro ?? 'Não foi possível salvar o Draft.' };
			}
			// Quem salvou é quem está olhando: o nome não vem na resposta.
			const salvo: DraftSalvo = { criadoPor: this.eu?.nome ?? null, ...corpo.sessao };
			this.salvos = [salvo, ...this.salvos];
			return { ok: true, valor: salvo };
		} catch {
			return { ok: false, erro: 'Sem conexão. O Draft não foi salvo.' };
		}
	}

	async remover(id: string): Promise<Resposta> {
		try {
			const res = await api.delete(`/api/draft/sessoes/${id}`);
			const corpo = await res.json().catch(() => ({}));
			// 404: outra pessoa removeu antes. O que se queria já aconteceu.
			if (!res.ok && res.status !== 404) {
				return { ok: false, erro: corpo.erro ?? 'Não foi possível remover o Draft.' };
			}
			this.salvos = this.salvos.filter((s) => s.id !== id);
			return { ok: true, valor: undefined };
		} catch {
			return { ok: false, erro: 'Sem conexão. Nada foi removido.' };
		}
	}
}
