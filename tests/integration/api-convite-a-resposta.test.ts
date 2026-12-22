/**
 * Do convite à resposta, contra PGlite: responder pelo Início, quem falta responder e o aviso de
 * mudança do encontro.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { criarPessoaComPapel, req } from './helpers/financeiro';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import {
	consent,
	escala,
	event,
	eventAudience,
	eventRegistration,
	eventType,
	group,
	groupMember,
	person,
	personProfile,
	personRole,
	responsabilidade,
	role,
	rolePermission,
	userAccount
} from '../../src/lib/server/db/schema';

import * as inicioRoute from '../../src/routes/api/inicio/+server';
import * as detalheRoute from '../../src/routes/api/eventos/[id]/+server';
import * as inscricoesRoute from '../../src/routes/api/eventos/[id]/inscricoes/+server';

let ctx: BancoDeTeste;
type Pessoa = { id: string; token: string };
let lider: Pessoa;
let fulano: Pessoa;
let ciclano: Pessoa;
let tipoId: string;

const HORA = 3_600_000;
const DIA = 24 * HORA;
const daqui = (ms: number) => new Date(Date.now() + ms);

async function criarEvento(dados: Partial<typeof event.$inferInsert> = {}): Promise<string> {
	const [criado] = await ctx.db
		.insert(event)
		.values({
			teamId: ctx.teamId,
			eventTypeId: tipoId,
			title: 'Culto de teste',
			startsAt: daqui(5 * DIA),
			...dados
		})
		.returning({ id: event.id });
	return criado!.id;
}

async function soPara(eventId: string, pessoas: Pessoa[]): Promise<void> {
	await ctx.db.update(event).set({ audienceScope: 'people' }).where(eq(event.id, eventId));
	await ctx.db.insert(eventAudience).values(pessoas.map((p) => ({ eventId, personId: p.id })));
}

const responder = (eventId: string, quem: Pessoa, corpo: unknown) =>
	inscricoesRoute.POST({
		request: req('POST', `/api/eventos/${eventId}/inscricoes`, quem.token, corpo),
		params: { id: eventId },
		locals: {}
	} as never);

beforeAll(async () => {
	process.env.DATABASE_URL = 'postgres://teste:teste@localhost:5432/teste';
	process.env.SESSION_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
	process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
	process.env.NODE_ENV = 'test';
	resetEnvCache();
	ctx = await criarBancoDeTeste();
	setTestDatabase(ctx.db);

	lider = await criarPessoaComPapel(ctx, 'Beltrana Lima', 'lider@eagles.test', 'lider');
	fulano = await criarPessoaComPapel(ctx, 'Fulano de Tal', 'fulano@eagles.test', 'membro', 'self');
	ciclano = await criarPessoaComPapel(
		ctx,
		'Ciclano Souza',
		'ciclano@eagles.test',
		'membro',
		'self'
	);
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

describe('responder pelo Início', () => {
	const proximo = async (quem: Pessoa) => {
		const res = await inicioRoute.GET({
			request: req('GET', '/api/inicio', quem.token),
			locals: {}
		} as never);
		expect(res.status).toBe(200);
		return (await res.json()).proximoEvento;
	};

	it('o próximo encontro traz as opções e a resposta de quem pergunta', async () => {
		const id = await criarEvento();
		await responder(id, ciclano, { option: 'talvez' });

		const antes = await proximo(fulano);
		expect(antes.id).toBe(id);
		expect(antes.resposta.opcoes).toContainEqual({ key: 'confirmado', label: 'Confirmado' });
		expect(antes.resposta.minha).toBeNull();

		await responder(id, fulano, { option: 'confirmado' });
		expect((await proximo(fulano)).resposta.minha).toEqual({ option: 'confirmado', guests: 0 });
	});

	it('encontro sem confirmação não pede resposta', async () => {
		await criarEvento({ rsvpEnabled: false });
		expect((await proximo(fulano)).resposta).toBeNull();
	});

	it('quem só está na escala vê o encontro, mas não responde', async () => {
		const id = await criarEvento();
		await soPara(id, [ciclano]);
		const [funcao] = await ctx.db
			.insert(responsabilidade)
			.values({ teamId: ctx.teamId, nome: 'Recepção' })
			.returning({ id: responsabilidade.id });
		await ctx.db
			.insert(escala)
			.values({ eventId: id, responsabilidadeId: funcao!.id, personId: fulano.id });

		const visto = await proximo(fulano);
		expect(visto.id).toBe(id);
		expect(visto.resposta).toBeNull();
		expect((await proximo(ciclano)).resposta).not.toBeNull();
	});
});

describe('observações da resposta', () => {
	const guardada = async (eventId: string) => {
		const [linha] = await ctx.db
			.select({ option: eventRegistration.option, notes: eventRegistration.notes })
			.from(eventRegistration)
			.where(eq(eventRegistration.eventId, eventId));
		return linha;
	};

	it('responder sem falar da observação mantém a que havia', async () => {
		const id = await criarEvento();
		await responder(id, fulano, { option: 'talvez', notes: 'Alergia a camarão' });
		await responder(id, fulano, { option: 'confirmado' });
		expect(await guardada(id)).toEqual({ option: 'confirmado', notes: 'Alergia a camarão' });
	});

	it.each([[''], [null]])('mandar %j apaga a observação', async (vazia) => {
		const id = await criarEvento();
		await responder(id, fulano, { option: 'confirmado', notes: 'Chego depois' });
		expect((await responder(id, fulano, { option: 'confirmado', notes: vazia })).status).toBe(200);
		expect(await guardada(id)).toEqual({ option: 'confirmado', notes: null });
	});
});

describe('quem falta responder', () => {
	type SemResposta = {
		id: string;
		nome: string;
		apelido: string | null;
		temAcesso: boolean;
		whatsapp: string | null;
	};
	const semResposta = async (eventId: string, quem: Pessoa): Promise<SemResposta[] | null> => {
		const res = await detalheRoute.GET({
			request: req('GET', `/api/eventos/${eventId}`, quem.token),
			params: { id: eventId },
			locals: {}
		} as never);
		expect(res.status).toBe(200);
		return (await res.json()).semResposta;
	};
	const nomes = (lista: SemResposta[] | null) => lista?.map((p) => p.nome);

	/** Pessoa sem conta: é assim que fica quem a liderança cadastrou e ainda não aceitou o convite. */
	async function criarPessoa(
		nome: string,
		dados: { nascimento?: string; whatsapp?: string; apelido?: string } = {}
	): Promise<string> {
		const [p] = await ctx.db
			.insert(person)
			.values({ teamId: ctx.teamId, fullName: nome, birthDate: dados.nascimento ?? null })
			.returning({ id: person.id });
		await ctx.db.insert(personProfile).values({
			personId: p!.id,
			whatsapp: dados.whatsapp ?? null,
			apelido: dados.apelido ?? null
		});
		return p!.id;
	}

	/** Tira do banco as pessoas que cada teste criou. */
	const criadas: string[] = [];
	const criar = async (...args: Parameters<typeof criarPessoa>) => {
		const id = await criarPessoa(...args);
		criadas.push(id);
		return id;
	};
	beforeEach(async () => {
		for (const id of criadas.splice(0)) {
			await ctx.db.update(person).set({ deletedAt: new Date() }).where(eq(person.id, id));
		}
	});

	it('é o público do encontro menos quem já respondeu, e só quem organiza vê', async () => {
		const id = await criarEvento();
		await responder(id, fulano, { option: 'nao_vou' });

		expect(nomes(await semResposta(id, lider))).toEqual(['Beltrana Lima', 'Ciclano Souza']);
		expect(await semResposta(id, fulano)).toBeNull();
	});

	it('todo mundo respondeu: a lista vem vazia', async () => {
		const id = await criarEvento();
		for (const quem of [lider, fulano, ciclano]) await responder(id, quem, { option: 'talvez' });
		expect(await semResposta(id, lider)).toEqual([]);
	});

	it('sem visitante, removido ou conta desativada, como no lembrete automático', async () => {
		const visitante = await criar('Visitante de Teste');
		await ctx.db.insert(personRole).values({
			personId: visitante,
			roleId: ctx.papeis.visitante!,
			scopeType: 'self',
			scopeId: null
		});
		const removido = await criar('Removido de Teste');
		await ctx.db.update(person).set({ deletedAt: new Date() }).where(eq(person.id, removido));
		const desativado = await criar('Desativado de Teste');
		await ctx.db
			.insert(userAccount)
			.values({ personId: desativado, email: 'desativado@eagles.test', disabledAt: new Date() });

		const id = await criarEvento();
		expect(nomes(await semResposta(id, lider))).toEqual([
			'Beltrana Lima',
			'Ciclano Souza',
			'Fulano de Tal'
		]);
	});

	it('segue as pessoas e os subgrupos escolhidos', async () => {
		const id = await criarEvento();
		await soPara(id, [ciclano]);
		expect(nomes(await semResposta(id, lider))).toEqual(['Ciclano Souza']);

		const [g] = await ctx.db
			.insert(group)
			.values({ teamId: ctx.teamId, name: 'Subgrupo de teste', slug: 'subgrupo-de-teste' })
			.returning({ id: group.id });
		await ctx.db.insert(groupMember).values({ groupId: g!.id, personId: fulano.id });
		const doGrupo = await criarEvento({ audienceScope: 'groups' });
		await ctx.db.insert(eventAudience).values({ eventId: doGrupo, groupId: g!.id });
		expect(nomes(await semResposta(doGrupo, lider))).toEqual(['Fulano de Tal']);
		await ctx.db.delete(groupMember).where(eq(groupMember.groupId, g!.id));
	});

	it('mostra quem ainda não tem acesso ao app e o telefone para chamar', async () => {
		await criar('Beltrano de Tal', { whatsapp: '91988887777', apelido: 'Bel' });
		// Convite mandado e não aceito: a conta existe, mas sem senha.
		const semSenha = await criar('Convidado de Teste');
		await ctx.db
			.insert(userAccount)
			.values({ personId: semSenha, email: 'convidado@eagles.test', phone: '91977776666' });

		const lista = (await semResposta(await criarEvento(), lider))!;
		const de = (nome: string) => {
			const { id: _id, ...resto } = lista.find((p) => p.nome === nome)!;
			return resto;
		};
		expect(de('Beltrano de Tal')).toEqual({
			nome: 'Beltrano de Tal',
			apelido: 'Bel',
			temAcesso: false,
			whatsapp: '91988887777'
		});
		expect(de('Convidado de Teste')).toMatchObject({ temAcesso: false, whatsapp: '91977776666' });
		expect(de('Fulano de Tal')).toMatchObject({ temAcesso: true, whatsapp: null });
	});

	it('o telefone de quem tem 16 ou 17 anos só vai com o consentimento do responsável', async () => {
		const ano = new Date().getFullYear();
		const menor = await criar('Menor de Teste', {
			nascimento: `${ano - 16}-01-01`,
			whatsapp: '91966665555'
		});
		const id = await criarEvento();
		const telefone = async () =>
			(await semResposta(id, lider))!.find((p) => p.id === menor)!.whatsapp;
		expect(await telefone()).toBeNull();

		await ctx.db.insert(consent).values({
			teamId: ctx.teamId,
			personId: menor,
			kind: 'dados_cadastrais',
			action: 'concedido',
			grantedBy: 'responsavel',
			guardianName: 'Responsável de Teste',
			collectedByPersonId: lider.id
		});
		expect(await telefone()).toBe('91966665555');
	});

	it('quem organiza sem poder ver contatos recebe a lista sem telefones', async () => {
		await criar('Beltrano de Tal', { whatsapp: '91988887777' });
		const [papel] = await ctx.db
			.insert(role)
			.values({ teamId: ctx.teamId, key: 'so_eventos', name: 'Só eventos' })
			.returning({ id: role.id });
		await ctx.db.insert(rolePermission).values([
			{ roleId: papel!.id, permissionKey: 'event.view' },
			{ roleId: papel!.id, permissionKey: 'event.manage' }
		]);
		ctx.papeis.so_eventos = papel!.id;
		const organiza = await criarPessoaComPapel(
			ctx,
			'Organiza Eventos',
			'organiza@eagles.test',
			'so_eventos'
		);
		criadas.push(organiza.id);

		const lista = (await semResposta(await criarEvento(), organiza))!;
		expect(lista.find((p) => p.nome === 'Beltrano de Tal')).toMatchObject({ whatsapp: null });
	});

	it('não aparece sem confirmação, com o encontro cancelado ou encerrado', async () => {
		const casos: Array<Partial<typeof event.$inferInsert>> = [
			{ rsvpEnabled: false },
			{ status: 'cancelled', cancelledAt: new Date() },
			{ startsAt: daqui(-2 * DIA) }
		];
		for (const dados of casos) {
			expect(await semResposta(await criarEvento(dados), lider)).toBeNull();
		}
	});
});
