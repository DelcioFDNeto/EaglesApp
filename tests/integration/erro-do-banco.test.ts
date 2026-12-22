/**
 * Erro do banco: como o app o lê e o que dele chega ao log.
 *
 * O drizzle embrulha o erro do Postgres e põe na mensagem a consulta com os valores.
 * O app decide pelo erro original, e o log do servidor não guarda nome, contato nem senha.
 */
import { format } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { setTestDatabase } from '../../src/lib/server/db';
import { erroDoBanco } from '../../src/lib/server/db/erro';
import { person, userAccount } from '../../src/lib/server/db/schema';

const EMAIL = 'fulano.de.tal@exemplo.com';
// Quebra de linha e "at": imita a pilha, que o log mostra.
const HASH = 'hash-que-ninguem-pode-ver\n    at segredo (senha.ts:1:1)';

let ctx: BancoDeTeste;
let personId = '';
let erro: unknown = null;

describe('erro do banco', () => {
	beforeAll(async () => {
		process.env.NODE_ENV = 'test';
		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);

		const criarConta = async (nome: string) => {
			const [p] = await ctx.db
				.insert(person)
				.values({ teamId: ctx.teamId, fullName: nome })
				.returning({ id: person.id });
			personId = p!.id;
			await ctx.db.insert(userAccount).values({ personId, email: EMAIL, passwordHash: HASH });
		};
		await criarConta('Fulano de Tal');
		try {
			await criarConta('Ciclano Souza');
		} catch (e) {
			erro = e;
		}
	}, 60_000);

	afterAll(async () => {
		setTestDatabase(null);
		await ctx?.fechar();
	});

	it('lê o código, a tabela e a regra, direto do driver ou por dentro do erro do drizzle', () => {
		const lido = erroDoBanco(erro);
		expect(lido).toMatchObject({ codigo: '23505', tabela: 'user_account' });
		expect(lido?.regra).toContain('email');
		expect(lido?.mensagem).toContain('duplicate key');
		expect(erroDoBanco((erro as Error).cause)).toEqual(lido);
	});

	it('não confunde outros erros com uma recusa do banco', () => {
		const emCirculo = new Error('em círculo');
		emCirculo.cause = emCirculo;
		const doSistema = Object.assign(new Error('write EPIPE'), { code: 'EPIPE' });
		for (const outro of [new Error('comum'), doSistema, emCirculo, 'texto', null, undefined]) {
			expect(erroDoBanco(outro)).toBeNull();
		}
	});

	it('no log ficam o motivo, a consulta e a pilha, nunca os valores', () => {
		const sozinho = format('[ERRO]', erro);
		const dentroDeOutro = format('[ERRO]', { requestId: 'abc', path: '/api/x', error: erro });
		for (const linhas of [sozinho, dentroDeOutro]) {
			for (const valor of [EMAIL, 'ninguem-pode-ver', 'segredo', personId]) {
				expect(linhas).not.toContain(valor);
			}
			expect(linhas).toContain('23505');
			expect(linhas).toContain('user_account');
			expect(linhas).toContain('insert into "user_account"');
			expect(linhas).toMatch(/\n\s+at .*erro-do-banco\.test\.ts/);
		}
	});
});
