/** De onde vêm os nomes que não vão à IA (ADR 0003), e o que não pode ser confundido com nome. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { cenario } from './helpers/equipe';
import {
	cadastroPendente,
	cadastroRecebido,
	person,
	personProfile
} from '../../src/lib/server/db/schema';
import { resetEnvCache } from '../../src/lib/server/env';
import { nomesConhecidos } from '../../src/lib/server/ia/nomes-conhecidos';
import { Pseudonimos } from '../../src/lib/server/ia/pseudonimos';

let ctx: BancoDeTeste;
const { id, pessoa } = cenario(() => ctx);

/** O texto como iria à IA, com `*` no lugar de cada código. */
async function limpo(texto: string) {
	const p = new Pseudonimos();
	p.conhecer(await nomesConhecidos(ctx.db, ctx.teamId));
	return p.limparTexto(texto).replace(/\[[PC]\d+\]/g, '*');
}
const perfil = (quem: string, dados: Partial<typeof personProfile.$inferInsert>) =>
	ctx.db.update(personProfile).set(dados).where(eq(personProfile.personId, id[quem]!));

beforeAll(async () => {
	process.env.DATABASE_URL = 'postgres://teste:teste@localhost:5432/teste';
	process.env.SESSION_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
	process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
	process.env.NODE_ENV = 'test';
	resetEnvCache();
	ctx = await criarBancoDeTeste();
	await pessoa('fulano', 'Fulano de Tal', 'membro');
	await pessoa('tome', 'Tomé Prado', 'membro', {
		nascimento: `${new Date().getFullYear() - 16}-01-01`
	});
	await pessoa('saiu', 'Beltrano Lima', 'membro');
	await ctx.db.update(person).set({ deletedAt: new Date() }).where(eq(person.id, id.saiu!));
}, 60_000);

afterAll(() => ctx?.fechar());

describe('os nomes que o app conhece', () => {
	it('quem está na equipe e quem saiu dela', async () => {
		expect(await limpo('Fulano, Tomé e Beltrano vêm?')).toBe('*, * e * vêm?');
	});

	it('o responsável, sem levar "mãe" junto', async () => {
		await perfil('tome', { responsavelNome: 'Mãe: Roberta Sales (avó: Dalva)' });
		expect(await limpo('Falei com a mãe do Tomé, a Roberta, e com a avó')).toBe(
			'Falei com a mãe do *, a *, e com a avó'
		);
	});

	it('nome e sobrenome no meio de um texto; igreja, escola e lugar continuam', async () => {
		await perfil('fulano', {
			convidadoPor: 'foi a Ciclana Dias, da Escola Dominical',
			siblings: 'Moram em São Paulo: Beltrana de Souza e uma prima',
			familyTies: 'Casado na Igreja Batista Central, pela graça do Espírito Santo'
		});
		expect(await limpo('Ciclana Dias e Beltrana de Souza ajudam na Escola Dominical?')).toBe(
			'* e * ajudam na Escola Dominical?'
		);
		const semNomes = 'O que a Igreja Batista em São Paulo ensina sobre o Espírito Santo?';
		expect(await limpo(semNomes)).toBe(semNomes);
	});

	it('quem está na fila de cadastro, e o menor que está nela', async () => {
		await ctx.db
			.insert(cadastroPendente)
			.values({ nome: 'Dalva Nunes', email: 'dalva@exemplo.test' });
		await ctx.db.insert(cadastroRecebido).values({
			teamId: ctx.teamId,
			nome: 'Caio Mendes',
			nascimento: `${new Date().getFullYear() - 16}-02-01`,
			menor: true,
			respostas: { apelido: 'Caíto', responsavel: { nome: 'Rosane Mendes', telefone: '' } }
		});
		expect(await limpo('A Dalva, o Caio, o Caíto e a Rosane chegaram')).toBe(
			'A *, o *, o * e a * chegaram'
		);
		const p = new Pseudonimos();
		p.conhecer(await nomesConhecidos(ctx.db, ctx.teamId));
		expect(p.revelar(p.limparTexto('O Caio vem?'))).toMatch(/^O participante P\d+ vem\?$/);
	});

	it('ficha descartada só vale com nome e sobrenome, e a de quem foi excluído não vale', async () => {
		const decidida = { teamId: ctx.teamId, decididoEm: new Date() };
		await ctx.db.insert(cadastroRecebido).values([
			{ ...decidida, status: 'descartado', nome: 'Oração Teste' },
			{ ...decidida, status: 'descartado', nome: 'Igreja' },
			{ ...decidida, status: 'aprovado', nome: 'Cadastro excluído' }
		]);
		const comum = 'O cadastro da igreja, o teste e a oração ficam para sábado?';
		expect(await limpo(comum)).toBe(comum);
		expect(await limpo('O que dizer a Oração Teste?')).toBe('O que dizer a *?');
	});

	it('a mesma pessoa em dois lugares é um código só', async () => {
		await perfil('tome', { responsavelNome: 'Fulano de Tal' });
		const nomes = (await nomesConhecidos(ctx.db, ctx.teamId)).map((x) => x.nome);
		expect(nomes.filter((x) => x === 'Fulano de Tal')).toHaveLength(1);
	});
});
