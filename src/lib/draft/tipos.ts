import type { AtributosPessoa, FocoDraft } from '$shared/atributos';

/** Uma pessoa do elenco, como vem de `GET /api/draft/perfis`. */
export type PessoaDraft = {
	id: string;
	nome: string;
	/** A API anterior a esta tela não manda apelido nem foto. */
	apelido?: string | null;
	fotoUrl?: string | null;
	estagio: string;
	estagioRotulo?: string;
	ehMembro: boolean;
	grupo: { id: string; nome: string } | null;
	ehLider: boolean;
	podeEditar: boolean;
	atributos: AtributosPessoa;
};

/** Um Draft guardado: só quem ficou onde. */
export type DraftSalvo = {
	id: string;
	titulo: string;
	observacao: string | null;
	foco: FocoDraft;
	times: Array<{ nome: string; membros: Array<{ personId: string; nome: string }> }>;
	criadoPor: string | null;
	criadoEm: string;
};
