/**
 * O que o Asa preenche quando alguém pede para ele fazer algo ("confirma que eu vou"). O servidor só
 * propõe: quem grava é a pessoa, no cartão, pelas mesmas rotas e permissões das telas.
 *
 * Quem o pedido cita vem só como id. O nome aparece na lista de pessoas do próprio app, que mostra
 * quem ela pode ver.
 */
import type { OpcaoRsvp } from './rsvp';

export type ItemDeLista = { id: string; nome: string };
/** `inicio`: o instante, em ISO. */
export type EncontroProposto = { id: string; titulo: string; inicio: string };

/** "Confirma que eu vou", "não vou no PG", "vou levar 2 amigos". */
export type PropostaDePresenca = {
	tipo: 'presenca';
	encontros: Array<
		EncontroProposto & {
			opcoes: OpcaoRsvp[];
			/** A que diz o que foi pedido; nula quando a pessoa precisa escolher. */
			opcao: string | null;
			/** Com a que ela já tinha, enquanto ainda serve: a do cartão é a que fica. */
			obs: string;
			/** O que ela faz na escala dele: quem não vai deixa a função sem ninguém. */
			funcoes: string[];
		}
	>;
	encontroId: string;
	/** Quantos ela leva, se a resposta for essa. */
	convidados: number;
};

/** "Não posso servir no sábado", "posso fazer a dinâmica". */
export type PropostaDeServir = {
	tipo: 'servir';
	encontros: Array<EncontroProposto & { funcoes: ItemDeLista[] }>;
	encontroId: string;
	/** As funções de que a resposta fala: ids da escala. */
	funcoes: string[];
	posso: boolean;
	/** Com o que ela já tinha dado: o do cartão é o que fica. */
	motivo: string;
};

/** "Terminei a tarefa do som", "já comprei o gelo". */
export type PropostaDeConcluir = {
	tipo: 'concluir';
	/** `prazo`: AAAA-MM-DD. `quem`: de quem é, quando não é da própria pessoa. */
	tarefas: Array<{ id: string; titulo: string; prazo: string | null; quem: string | null }>;
	tarefaId: string | null;
};

/** A equipe toda (`semGrupo`) ou um dos subgrupos em que a pessoa pode criar. */
type ParaQuem = { grupos: ItemDeLista[]; semGrupo: boolean; grupoId: string | null };

/** "Cria uma tarefa para sábado: comprar pão". */
export type PropostaDeTarefa = ParaQuem & {
	tipo: 'tarefa';
	titulo: string;
	/** AAAA-MM-DD. */
	prazo: string | null;
	responsavelId: string | null;
	/** Todos os que têm o nome dito, quando é mais de um: a pessoa escolhe. */
	homonimos: string[];
	/** Os que o pedido cita; vazio quando não cita nenhum. */
	encontros: EncontroProposto[];
	eventoId: string | null;
};

/** "Coloca o Fulano na dinâmica do PG". */
export type PropostaDeEscala = {
	tipo: 'escalar';
	encontros: Array<EncontroProposto & { funcoes: ItemDeLista[] }>;
	encontroId: string;
	funcaoId: string | null;
	pessoaId: string | null;
	homonimos: string[];
	/** Quem não está no app entra só com o nome. */
	nome: string;
};

/** "Marca um PG sexta às 19h30". */
export type PropostaDeEncontro = ParaQuem & {
	tipo: 'encontro';
	titulo: string;
	tipos: ItemDeLista[];
	tipoId: string | null;
	/** AAAA-MM-DD. */
	dia: string | null;
	/** HH:MM. */
	hora: string | null;
	fim: string | null;
	local: string;
};

export type AcaoProposta =
	| PropostaDePresenca
	| PropostaDeServir
	| PropostaDeConcluir
	| PropostaDeTarefa
	| PropostaDeEscala
	| PropostaDeEncontro;

/** O botão que grava. O texto da resposta o chama pelo mesmo nome. */
export const BOTAO_DA_ACAO: Record<AcaoProposta['tipo'], string> = {
	presenca: 'Enviar resposta',
	servir: 'Enviar resposta',
	concluir: 'Concluir tarefa',
	tarefa: 'Criar tarefa',
	escalar: 'Colocar na escala',
	encontro: 'Marcar encontro'
};
