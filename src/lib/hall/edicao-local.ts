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

export type MembroLocal = { pessoaId: string; nome: string } | { nome: string };

export type RegistroLocal = {
	chave: string;
	nomeGrupo: string;
	venceu: boolean;
	membros: MembroLocal[];
};

export type CategoriaLocal = {
	chave: string;
	nome: string;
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
		revelarDireto: categoria.revelarDireto,
		aguia: buscarAguiaAward(categoria.aguia).chave as ChaveAguiaAward,
		efeitoSom: normalizarEfeitoSom(categoria.efeitoSom),
		registros: categoria.registros.map((registro) => ({
			chave: novaChave(),
			nomeGrupo: registro.nomeGrupo ?? '',
			venceu: registro.venceu,
			membros: registro.membros.map((m): MembroLocal =>
				m.pessoaId ? { pessoaId: m.pessoaId, nome: m.nome } : { nome: m.nome }
			)
		}))
	}));
}

export function paraEntrada(categorias: CategoriaLocal[], revisao: number): EdicaoEntrada {
	return {
		revisao,
		categorias: categorias.map((categoria) => ({
			nome: categoria.nome,
			revelarDireto: categoria.revelarDireto,
			aguia: categoria.aguia ?? AGUIA_AWARD_PADRAO,
			efeitoSom: categoria.efeitoSom ?? EFEITO_SOM_PADRAO,
			registros: categoria.registros.map((registro) => ({
				nomeGrupo: registro.nomeGrupo.trim() || null,
				venceu: registro.venceu,
				// Da pessoa do app vai só o id: o nome é o do cadastro dela.
				membros: registro.membros.map((m) =>
					'pessoaId' in m ? { pessoaId: m.pessoaId } : { nome: m.nome }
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

/** Um vencedor por categoria: marcar um desmarca os outros. */
export function marcarVencedor(categoria: CategoriaLocal, chave: string): CategoriaLocal {
	return {
		...categoria,
		registros: categoria.registros.map((r) => ({ ...r, venceu: r.chave === chave }))
	};
}

/** O texto para comparar na busca: sem acento, em minúsculas e sem espaço nas pontas. */
export function paraBusca(texto: string): string {
	return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR').trim();
}
