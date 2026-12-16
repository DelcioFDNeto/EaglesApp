/**
 * A premiação como a tela de cadastro a edita: cada categoria e cada registro com uma chave
 * própria (para listas com chave e para achar o registro ao marcar o vencedor) e os nomes das
 * pessoas à mão, para mostrar sem buscar de novo. `paraEntrada` devolve o que a API grava.
 */
import {
	AGUIA_AWARD_PADRAO,
	EFEITO_SOM_PADRAO,
	buscarAguiaAward,
	normalizarEfeitoSom,
	type ChaveAguiaAward,
	type EfeitoSomCategoria
} from '$shared/hall/aguias-awards';
import type { EdicaoEntrada } from '$shared/hall/esquemas';
import type { EdicaoApi } from '$shared/hall/tipos';

/** A foto enviada à mão para quem não tem cadastro: o arquivo e o endereço para mostrar. */
export type FotoLocal = { arquivoId: string; url: string };

export type MembroLocal =
	{ pessoaId: string; nome: string } | { nome: string; foto?: FotoLocal | null };

export type RegistroLocal = {
	chave: string;
	nomeGrupo: string;
	venceu: boolean;
	membros: MembroLocal[];
};

export type CategoriaLocal = {
	chave: string;
	nome: string;
	/** Título opcional acima do nome, como de filme ou episódio ('' sem título). */
	tituloTematico: string;
	/** Na cerimônia: direto ao vencedor, sem mostrar os indicados. */
	revelarDireto: boolean;
	/** Ícone da águia que identifica a categoria no telão e nos cards. */
	aguia: ChaveAguiaAward;
	/** Efeito sonoro tocado na revelação do vencedor desta categoria. */
	efeitoSom: EfeitoSomCategoria;
	registros: RegistroLocal[];
};

let ultimaChave = 0;

/** Uma chave que nenhuma outra categoria ou registro desta tela tem. */
export function novaChave(): string {
	ultimaChave += 1;
	return `k${ultimaChave}`;
}

export function paraLocal(edicao: EdicaoApi): CategoriaLocal[] {
	return edicao.categorias.map((categoria) => ({
		chave: novaChave(),
		nome: categoria.nome,
		tituloTematico: categoria.tituloTematico,
		revelarDireto: categoria.revelarDireto,
		aguia: buscarAguiaAward(categoria.aguia).chave as ChaveAguiaAward,
		efeitoSom: normalizarEfeitoSom(categoria.efeitoSom),
		registros: categoria.registros.map((registro) => ({
			chave: novaChave(),
			nomeGrupo: registro.nomeGrupo ?? '',
			venceu: registro.venceu,
			membros: registro.membros.map((m): MembroLocal =>
				m.pessoaId
					? { pessoaId: m.pessoaId, nome: m.nome }
					: {
							nome: m.nome,
							foto: m.fotoId && m.fotoUrl ? { arquivoId: m.fotoId, url: m.fotoUrl } : null
						}
			)
		}))
	}));
}

export function paraEntrada(categorias: CategoriaLocal[], revisao: number): EdicaoEntrada {
	return {
		revisao,
		categorias: categorias.map((categoria) => ({
			nome: categoria.nome,
			tituloTematico: categoria.tituloTematico ?? '',
			revelarDireto: categoria.revelarDireto,
			aguia: categoria.aguia ?? AGUIA_AWARD_PADRAO,
			efeitoSom: categoria.efeitoSom ?? EFEITO_SOM_PADRAO,
			registros: categoria.registros.map((registro) => ({
				nomeGrupo: registro.nomeGrupo.trim() || null,
				venceu: registro.venceu,
				// Da pessoa do app vai só o id: o nome e a foto são os do cadastro dela.
				membros: registro.membros.map((m) =>
					'pessoaId' in m
						? { pessoaId: m.pessoaId }
						: m.foto
							? { nome: m.nome, fotoId: m.foto.arquivoId }
							: { nome: m.nome }
				)
			}))
		}))
	};
}

/** A lista com a categoria da posição `de` levada para a posição `para`. */
export function moverCategoria(
	lista: CategoriaLocal[],
	de: number,
	para: number
): CategoriaLocal[] {
	const copia = [...lista];
	if (de < 0 || de >= lista.length || para < 0 || para >= lista.length) return copia;
	const [movida] = copia.splice(de, 1);
	copia.splice(para, 0, movida!);
	return copia;
}

/** Alterna se o registro é vencedor (permite um ou mais vencedores por categoria). */
export function marcarVencedor(categoria: CategoriaLocal, chave: string): CategoriaLocal {
	return {
		...categoria,
		registros: categoria.registros.map((r) =>
			r.chave === chave ? { ...r, venceu: !r.venceu } : r
		)
	};
}

/** O texto para comparar na busca: sem acento, em minúsculas e sem espaço nas pontas. */
export function paraBusca(texto: string): string {
	return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR').trim();
}

/** O que reconhece o mesmo nome digitado: sem espaços sobrando e sem diferença de maiúsculas. */
export function chaveDoNome(nome: string): string {
	return nome.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
}

/**
 * A foto de cada nome digitado da premiação, pela chave do nome, para trazer a mesma foto
 * quando o nome aparece em outra categoria. Vale a primeira na ordem categoria → registro →
 * membro; pessoas do app ficam de fora (a foto delas é a do cadastro).
 */
export function fotosPorNome(categorias: CategoriaLocal[]): Map<string, FotoLocal> {
	const fotos = new Map<string, FotoLocal>();
	for (const categoria of categorias) {
		for (const registro of categoria.registros) {
			for (const m of registro.membros) {
				if ('pessoaId' in m || !m.foto) continue;
				const chave = chaveDoNome(m.nome);
				if (chave && !fotos.has(chave)) fotos.set(chave, m.foto);
			}
		}
	}
	return fotos;
}

/**
 * A foto do nome enquanto ele é digitado. `enviada`: escolhida à mão, fica mesmo que o nome
 * mude; `reuso`: veio de outro registro com o mesmo nome; `removida`: tirada à mão, não
 * volta enquanto o nome continuar o mesmo (`chave`).
 */
export type EstadoFotoDoNome = {
	foto: FotoLocal | null;
	origem: 'enviada' | 'reuso' | 'removida' | null;
	chave: string;
};

export function fotoAoDigitar(
	estado: EstadoFotoDoNome,
	nome: string,
	fotos: ReadonlyMap<string, FotoLocal>
): EstadoFotoDoNome {
	const chave = chaveDoNome(nome);
	if (estado.origem === 'enviada') return { ...estado, chave };
	if (estado.origem === 'removida' && estado.chave === chave) return { ...estado, chave };
	const foto = fotos.get(chave) ?? null;
	return { foto, origem: foto ? 'reuso' : null, chave };
}
