import { inspect } from 'node:util';
import { DrizzleQueryError } from 'drizzle-orm';

/** Uma recusa do Postgres, com o que o app precisa para decidir. */
export type ErroDoBanco = {
	/** SQLSTATE: `23505` é valor repetido, `23503` é vínculo, `P0001` é gatilho nosso. */
	codigo: string;
	mensagem: string;
	tabela?: string;
	regra?: string;
};

/** O postgres.js (produção) e o PGlite (testes) dão nomes diferentes aos mesmos campos. */
type ErroBruto = {
	code?: unknown;
	message?: unknown;
	cause?: unknown;
	table_name?: string;
	table?: string;
	constraint_name?: string;
	constraint?: string;
};

/** Cinco letras ou números, com um número pelo menos: `EPIPE`, do sistema, não é SQLSTATE. */
const SQLSTATE = /^(?=.*\d)[0-9A-Z]{5}$/;

/**
 * A recusa do Postgres por trás de um erro, ou `null` se ele não veio do banco.
 *
 * O drizzle lança um erro próprio, com o do driver em `cause`; o que falha no `COMMIT`
 * chega direto do driver. Quem decide pelo código ou pelo texto lê aqui, nunca no erro
 * recebido: a mensagem dele é a consulta, não o motivo.
 */
export function erroDoBanco(erro: unknown): ErroDoBanco | null {
	let atual = erro;
	// O limite só existe para uma cadeia de `cause` que aponte para si mesma.
	for (let nivel = 0; nivel < 5 && atual && typeof atual === 'object'; nivel++) {
		const e = atual as ErroBruto;
		if (typeof e.code === 'string' && SQLSTATE.test(e.code)) {
			return {
				codigo: e.code,
				mensagem: String(e.message ?? ''),
				tabela: e.table_name ?? e.table,
				regra: e.constraint_name ?? e.constraint
			};
		}
		atual = e.cause;
	}
	return null;
}

const MAXIMO_DA_CONSULTA = 600;

/** Motivo, consulta sem os valores e pilha. */
function semValores(erro: DrizzleQueryError): string {
	const banco = erroDoBanco(erro);
	const causa = erro.cause as ErroBruto | undefined;
	const motivo = banco
		? `${banco.mensagem} (${[banco.codigo, banco.tabela, banco.regra].filter(Boolean).join(', ')})`
		: [causa?.message, causa?.code].filter(Boolean).join(', ') || 'motivo desconhecido';

	const consulta =
		erro.query.length > MAXIMO_DA_CONSULTA
			? `${erro.query.slice(0, MAXIMO_DA_CONSULTA)}…`
			: erro.query;

	// A pilha começa repetindo a mensagem, que tem os valores: vale só o que vem depois dela.
	const pilha = erro.stack ?? '';
	const inicio = pilha.indexOf(erro.message);
	const chamadas = inicio < 0 ? '' : pilha.slice(inicio + erro.message.length);

	return `Erro do banco: ${motivo}\n    consulta: ${consulta}${chamadas}`;
}

/**
 * O drizzle põe os valores da consulta na mensagem do erro e em `params`, e o Postgres os
 * repete em `detail`: nome, telefone, hash de senha. Nada disso pode ficar no log do servidor.
 *
 * `inspect.custom` é o que o Node chama quando um `console.*` imprime o erro, sozinho ou dentro
 * de outro objeto. Por isso o filtro vale para todo registro, inclusive os que forem criados
 * depois. `db/index.ts` importa este arquivo, então ele está ligado sempre que há banco.
 */
Object.defineProperty(DrizzleQueryError.prototype, inspect.custom, {
	configurable: true,
	value(this: DrizzleQueryError) {
		return semValores(this);
	}
});
