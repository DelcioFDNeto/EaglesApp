/** O contrato da API do Hall da Fama com as telas. */

import type {
	ChaveAguiaAward,
	EfeitoSomCategoria,
	SlotAudioAward,
	TipoAudioAward
} from './aguias-awards';
import type { Emblema, Forma, FormatoArte, Metal } from './colecao';
import type { PeriodoLider } from './lideres';
import type { ConfigVisualHall, PresetVisualId } from './visual';

export type TrofeuApi = {
	id: string;
	nome: string;
	ano: number;
	/** `id` só quando quem pede pode abrir o evento na agenda; senão o título é só texto. */
	evento: { titulo: string; id: string | null } | null;
	forma: Forma;
	emblema: Emblema;
	metal: Metal;
	arte: { arquivoId: string; url: string; formato: FormatoArte } | null;
	texto: string | null;
	fotos: { arquivoId: string; url: string }[];
};

/**
 * `fotoId` só vem em nome digitado com foto enviada à mão; a pessoa do app traz a foto do
 * perfil em `fotoUrl` (quando quem pede pode vê-la) e `fotoId` nulo.
 */
export type MembroApi = {
	pessoaId: string | null;
	nome: string;
	fotoUrl: string | null;
	fotoId: string | null;
};
export type RegistroApi = { nomeGrupo: string | null; venceu: boolean; membros: MembroApi[] };
/**
 * `tituloTematico`: título opcional mostrado acima do nome, como de filme ou episódio ('' sem título).
 * `revelarDireto`: na cerimônia, vai direto ao vencedor sem mostrar os indicados.
 */
export type CategoriaApi = {
	nome: string;
	tituloTematico: string;
	revelarDireto: boolean;
	aguia: ChaveAguiaAward;
	efeitoSom: EfeitoSomCategoria;
	registros: RegistroApi[];
};

export type EdicaoApi = {
	ano: number;
	situacao: 'rascunho' | 'publicada';
	publicadaEm: string | null;
	revisao: number;
	/** Tema visual exclusivo desta edição (null herda o padrão global do Hall). */
	visual: ConfigVisualHall | null;
	categorias: CategoriaApi[];
};

export type TemaResumoEdicaoApi = {
	preset: PresetVisualId;
	nome: string;
	amostras: [string, string, string];
};

export type ResumoEdicaoApi = {
	ano: number;
	situacao: 'rascunho' | 'publicada';
	categorias: number;
	semVencedor: number;
	/** Presente quando a edição tem tema visual próprio salvo (independente do Hall global). */
	tema?: TemaResumoEdicaoApi;
};

export type SeloApi = { categoria: string; ano: number };
export type EventoParaTrofeuApi = { id: string; titulo: string; inicio: string };
export type PessoaParaIndicarApi = { id: string; nome: string };

/** Um retrato do Hall dos Líderes. */
export type LiderApi = {
	/** A mesma de uma leitura para a outra. */
	chave: string;
	nome: string;
	/** A enviada à mão ou a do perfil, quando quem pede pode vê-la. */
	fotoUrl: string | null;
	frase: string | null;
	/** O que marcou aquela liderança. */
	legado: string | null;
	/** Já juntos, do mais recente ao mais antigo. `fim` nulo: lidera hoje. */
	periodos: PeriodoLider[];
	/** O que o formulário precisa. Só vai para quem cuida do Hall. */
	edicao: EdicaoLiderApi | null;
};

export type EdicaoLiderApi = {
	/** O registro do mural; nulo em quem só tem mandato. */
	id: string | null;
	pessoaId: string | null;
	fotoId: string | null;
	/** Tem mandato na tela Liderança: não sai do mural, só se esconde. */
	temMandato: boolean;
	/** Os lançados à mão, do mais antigo ao mais novo. */
	periodos: PeriodoLider[];
};

export type MuralApi = {
	/** Quem lidera hoje primeiro; depois, do mais recente ao mais antigo. */
	lideres: LiderApi[];
	/** Escondidos do mural. Só para quem cuida do Hall. */
	ocultos: LiderApi[];
	podeGerenciar: boolean;
};

export type AudioAwardApi = {
	id: string;
	arquivoId: string;
	nome: string;
	tipo: TipoAudioAward;
	padraoDe: SlotAudioAward | null;
	url: string;
	mimeType: string;
	tamanhoBytes: number;
};
