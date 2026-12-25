/**
 * Primeiros passos de quem chega, contra PGlite: o que `GET /api/inicio` diz nos primeiros 30 dias de
 * acesso. `null` em cada passo quer dizer que ele não se aplica à pessoa.
 */
import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { criarPessoaComPapel, req } from './helpers/financeiro';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import {
	consent,
	emblema,
	event,
	eventRegistration,
	eventType,
	invite,
	person,
	personProfile,
	userAccount
} from '../../src/lib/server/db/schema';
import { garantirEmblemasIniciais } from '../../src/lib/server/emblemas/iniciais';
import * as inicioRoute from '../../src/routes/api/inicio/+server';

let ctx: BancoDeTeste;
let tipoId: string;

const DIA = 86_400_000;
const ha = (dias: number) => new Date(Date.now() - dias * DIA);

type Pessoa = { id: string; token: string };

let numero = 0;
const criar = (papel: string, escopo: 'global' | 'self' = 'self') =>
	criarPessoaComPapel(ctx, 'Fulano de Tal', `chegada${++numero}@eagles.test`, papel, escopo);

const contaCriada = (quem: Pessoa, quando: Date) =>
	ctx.db.update(userAccount).set({ createdAt: quando }).where(eq(userAccount.personId, quem.id));

/** Convite aceito `dias` atrás. */
const aceitou = (quem: Pessoa, dias: number) =>
	ctx.db.insert(invite).values({
		teamId: ctx.teamId,
		personId: quem.id,
		tokenHash: createHash('sha256').update(randomUUID()).digest('hex'),
		createdAt: ha(dias + 1),
		expiresAt: ha(dias - 6),
		usedAt: ha(dias)
	});

async function criarEncontro(dados: Partial<typeof event.$inferInsert> = {}): Promise<string> {
	const [criado] = await ctx.db
		.insert(event)
		.values({
			teamId: ctx.teamId,
			eventTypeId: tipoId,
			title: 'Culto de teste',
			startsAt: ha(-5),
			...dados
		})
		.returning({ id: event.id });
	return criado!.id;
}

const nasceuHa = (anos: number) => {
	const d = new Date();
	return `${d.getUTCFullYear() - anos}-01-01`;
};

const consentiu = (quem: Pessoa, kind: 'dados_cadastrais' | 'foto') =>
	ctx.db.insert(consent).values({
		teamId: ctx.teamId,
		personId: quem.id,
		kind,
		action: 'concedido',
		grantedBy: 'responsavel',
		guardianName: 'Beltrana de Tal',
		collectedByPersonId: quem.id
	});

async function chegada(quem: Pessoa) {
	const res = await inicioRoute.GET({
		request: req('GET', '/api/inicio', quem.token),
		locals: {}
	} as never);
	expect(res.status).toBe(200);
	return (await res.json()).chegada;
}

beforeAll(async () => {
	process.env.DATABASE_URL = 'postgres://teste:teste@localhost:5432/teste';
	process.env.SESSION_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
	process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
	process.env.NODE_ENV = 'test';
	resetEnvCache();
	ctx = await criarBancoDeTeste();
	setTestDatabase(ctx.db);
	const [tipo] = await ctx.db
		.insert(eventType)
		.values({ teamId: ctx.teamId, name: 'Culto', slug: 'culto' })
		.returning({ id: eventType.id });
	tipoId = tipo!.id;
});

afterAll(async () => {
	setTestDatabase(null);
	await ctx.fechar();
});

beforeEach(async () => {
	await ctx.db.delete(event);
});

describe('quem acabou de criar o acesso', () => {
	it('conta desde o dia em que aceitou o convite, por 30 dias', async () => {
		const [nova, antiga] = [await criar('membro'), await criar('membro')];
		// O cadastro pode ser muito mais antigo que o acesso.
		await contaCriada(nova, ha(200));
		await aceitou(nova, 29);
		await contaCriada(antiga, ha(200));
		await aceitou(antiga, 31);

		expect(await chegada(nova)).not.toBeNull();
		expect(await chegada(antiga)).toBeNull();
	});

	it('quem volta com outro convite não está chegando', async () => {
		const quem = await criar('membro');
		await aceitou(quem, 300);
		await aceitou(quem, 1);
		expect(await chegada(quem)).toBeNull();
	});

	it('sem convite, como a primeira conta do sistema, vale o dia em que a conta nasceu', async () => {
		const quem = await criar('lider', 'global');
		expect(await chegada(quem)).not.toBeNull();
		await contaCriada(quem, ha(31));
		expect(await chegada(quem)).toBeNull();
	});
});

describe('responder a um encontro', () => {
	it('falta enquanto a pessoa não respondeu a nenhum, e está feito depois da primeira resposta', async () => {
		const quem = await criar('membro');
		const encontro = await criarEncontro();
		expect((await chegada(quem)).resposta).toBe(false);

		await ctx.db
			.insert(eventRegistration)
			.values({ eventId: encontro, personId: quem.id, option: 'nao_vou' });
		expect((await chegada(quem)).resposta).toBe(true);
	});

	it('não aparece sem encontro para responder', async () => {
		const quem = await criar('membro');
		expect((await chegada(quem)).resposta).toBeNull();
		await criarEncontro({ rsvpEnabled: false });
		expect((await chegada(quem)).resposta).toBeNull();
	});
});

describe('a foto', () => {
	it('falta até a pessoa ter uma no perfil', async () => {
		const quem = await criar('membro');
		expect((await chegada(quem)).foto).toBe(false);
		await ctx.db.insert(personProfile).values({
			personId: quem.id,
			photoUrl: '/api/arquivos/00000000-0000-4000-8000-000000000001'
		});
		expect((await chegada(quem)).foto).toBe(true);
	});

	it('visitante não envia foto', async () => {
		expect((await chegada(await criar('visitante'))).foto).toBeNull();
	});

	it('de 16 ou 17 anos, só com os dois consentimentos do responsável', async () => {
		const quem = await criar('membro');
		await ctx.db
			.update(person)
			.set({ birthDate: nasceuHa(17) })
			.where(eq(person.id, quem.id));
		expect((await chegada(quem)).foto).toBeNull();
		await consentiu(quem, 'dados_cadastrais');
		expect((await chegada(quem)).foto).toBeNull();
		await consentiu(quem, 'foto');
		expect((await chegada(quem)).foto).toBe(false);
	});
});

describe('o emblema de cada passo', () => {
	const mudar = (nome: string, para: Partial<typeof emblema.$inferInsert>) =>
		ctx.db.update(emblema).set(para).where(eq(emblema.nome, nome));
	const nomes = async (quem: Pessoa) =>
		Object.fromEntries(
			Object.entries((await chegada(quem)).emblemas as Record<string, { nome: string }>).map(
				([passo, e]) => [passo, e.nome]
			)
		);

	beforeEach(async () => {
		await ctx.db.delete(emblema);
		await garantirEmblemasIniciais(ctx.db, ctx.teamId);
	});

	it('diz qual cada um dá, e o de completar todos', async () => {
		const quem = await criar('membro');
		expect(await nomes(quem)).toEqual({
			foto: 'Cara conhecida',
			resposta: 'Palavra dada',
			instalar: 'Sempre à mão',
			alertas: 'Na escuta',
			completo: 'Boas-vindas ao ninho'
		});
		// Só o que o cartão mostra.
		expect(Object.keys((await chegada(quem)).emblemas.foto).sort()).toEqual(
			['cor', 'descricao', 'forma', 'id', 'nome', 'simbolo'].sort()
		);
	});

	it('segue o que a liderança mudou', async () => {
		const quem = await criar('membro');
		await mudar('Na escuta', { ativo: false });
		await mudar('Palavra dada', { meta: 5 });
		await mudar('Cara conhecida', { nome: 'Retrato falado' });
		await mudar('Trouxe um amigo', { regra: 'instalou' });
		expect(await nomes(quem)).toEqual({
			foto: 'Retrato falado',
			instalar: 'Sempre à mão',
			completo: 'Boas-vindas ao ninho'
		});
	});

	it('o visitante não coleciona', async () => {
		expect((await chegada(await criar('visitante'))).emblemas).toEqual({});
	});
});
