/**
 * Do convite à resposta, contra PGlite: responder pelo Início, quem falta responder e o aviso de
 * mudança do encontro.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asc, eq, like } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { criarPessoaComPapel, req } from './helpers/financeiro';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import { gerarLembretesAutomaticos } from '../../src/lib/server/notificacoes/motor';
import type { MudancaDoEncontro } from '../../src/lib/shared/recados-do-encontro';
import {
	consent,
	escala,
	event,
	eventAudience,
	eventRegistration,
	eventSeries,
	eventType,
	featureFlag,
	filaEnvio,
	group,
	groupMember,
	notification,
	notificationPreference,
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

async function porNaEscala(eventId: string, quem: Pessoa): Promise<void> {
	const [funcao] = await ctx.db
		.insert(responsabilidade)
		.values({ teamId: ctx.teamId, nome: `Recepção ${eventId.slice(-6)}` })
		.returning({ id: responsabilidade.id });
	await ctx.db
		.insert(escala)
		.values({ eventId, responsabilidadeId: funcao!.id, personId: quem.id });
}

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
		await porNaEscala(id, fulano);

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

describe('aviso de mudança', () => {
	let beltrano: Pessoa;
	const flagDeAvisos = eq(featureFlag.key, 'notificacoes_ativas');
	const LUGAR_NOVO = { location: 'Rua Nova, 20' };

	beforeAll(async () => {
		beltrano = await criarPessoaComPapel(
			ctx,
			'Beltrano Dias',
			'beltrano@eagles.test',
			'membro',
			'self'
		);
	});
	beforeEach(async () => {
		await ctx.db.delete(notification);
		await ctx.db.delete(filaEnvio);
		await ctx.db.delete(notificationPreference);
		await ctx.db.delete(featureFlag).where(flagDeAvisos);
		await ctx.db
			.insert(featureFlag)
			.values({ teamId: ctx.teamId, key: 'notificacoes_ativas', enabled: true });
	});
	afterAll(async () => {
		await ctx.db.delete(featureFlag).where(flagDeAvisos);
	});

	const mudar = async (eventId: string, corpo: unknown): Promise<MudancaDoEncontro | null> => {
		const res = await detalheRoute.PATCH({
			request: req('PATCH', `/api/eventos/${eventId}`, lider.token, corpo),
			params: { id: eventId },
			locals: {}
		} as never);
		expect(res.status).toBe(200);
		return (await res.json()).mudanca;
	};

	const avisos = () =>
		ctx.db
			.select({
				nome: person.fullName,
				kind: notification.kind,
				title: notification.title,
				body: notification.body,
				href: notification.href
			})
			.from(notification)
			.innerJoin(person, eq(person.id, notification.personId))
			.where(like(notification.dedupeKey, 'mudanca:%'))
			.orderBy(asc(person.fullName));
	/** Quem foi avisado e por qual tipo: é ele que decide a preferência que vale. */
	const avisados = async () => (await avisos()).map((a) => [a.nome, a.kind]);

	it('vai para o público, quem respondeu e quem está na escala, menos quem mudou', async () => {
		const id = await criarEvento();
		await soPara(id, [lider, ciclano]);
		await porNaEscala(id, fulano);
		await ctx.db
			.insert(eventRegistration)
			.values({ eventId: id, personId: beltrano.id, option: 'confirmado' });

		expect(await mudar(id, LUGAR_NOVO)).toMatchObject({
			eventoId: id,
			tipo: 'alterado',
			titulo: 'Culto de teste',
			antes: { local: null, mapa: null },
			depois: { local: 'Rua Nova, 20', mapa: null },
			seguintes: 0,
			recebeRespostas: true,
			avisados: 3
		});
		expect(await avisados()).toEqual([
			['Beltrano Dias', 'evento'],
			['Ciclano Souza', 'evento'],
			['Fulano de Tal', 'escala']
		]);
		expect((await avisos())[0]).toMatchObject({
			title: 'Já tem local: Culto de teste',
			href: `/eventos/${id}`
		});
	});

	it.each([
		['o título', { title: 'Outro nome' }],
		['a descrição', { description: 'Tragam a Bíblia' }],
		['o término', { endsAt: new Date(Date.now() + 5 * DIA + 3 * HORA).toISOString() }]
	])('mudar só %s não avisa ninguém', async (_oQue, corpo) => {
		expect(await mudar(await criarEvento(), corpo)).toBeNull();
		expect(await avisados()).toEqual([]);
	});

	it('só avisa de encontro que ainda vai acontecer', async () => {
		const passado = await criarEvento({ startsAt: daqui(-2 * DIA) });
		expect(await mudar(passado, LUGAR_NOVO)).toBeNull();
		expect(await mudar(passado, { status: 'cancelled' })).toBeNull();

		const cancelado = await criarEvento({ status: 'cancelled', cancelledAt: new Date() });
		expect(await mudar(cancelado, LUGAR_NOVO)).toBeNull();

		// Data corrigida para trás: o encontro já foi.
		const corrigido = await criarEvento();
		expect(await mudar(corrigido, { startsAt: daqui(-DIA).toISOString() })).toBeNull();
		expect(await avisados()).toEqual([]);
	});

	it('cancelar não incomoda quem já não ia, a não ser que esteja na escala', async () => {
		const id = await criarEvento();
		await soPara(id, [ciclano, fulano, beltrano]);
		await responder(id, ciclano, { option: 'nao_vou' });
		await responder(id, fulano, { option: 'nao_vou' });
		await porNaEscala(id, fulano);

		expect(
			await mudar(id, { status: 'cancelled', motivoCancelamento: 'chuva forte' })
		).toMatchObject({
			tipo: 'cancelado',
			motivo: 'chuva forte',
			recebeRespostas: false,
			avisados: 2
		});
		expect(await avisados()).toEqual([
			['Beltrano Dias', 'evento'],
			['Fulano de Tal', 'escala']
		]);
		expect((await avisos())[0]!.body).toContain('Motivo: chuva forte.');
	});

	it('reativar e mudar a data avisam também quem não ia: agora talvez possa', async () => {
		const id = await criarEvento({ status: 'cancelled', cancelledAt: new Date() });
		await soPara(id, [ciclano]);
		await ctx.db
			.insert(eventRegistration)
			.values({ eventId: id, personId: ciclano.id, option: 'nao_vou' });

		expect(await mudar(id, { status: 'scheduled' })).toMatchObject({
			tipo: 'reativado',
			avisados: 1
		});
		expect(await mudar(id, { startsAt: daqui(6 * DIA).toISOString() })).toMatchObject({
			tipo: 'alterado',
			avisados: 1
		});
	});

	it('respeita o que cada um desligou em Notificações', async () => {
		const id = await criarEvento();
		await soPara(id, [ciclano, fulano, beltrano]);
		await porNaEscala(id, fulano);
		await ctx.db.insert(notificationPreference).values([
			{ personId: ciclano.id, eventRemindersEnabled: false },
			{ personId: fulano.id, eventRemindersEnabled: false }
		]);
		// Fulano está na escala: para ele valem os lembretes de escala, que continuam ligados.
		expect((await mudar(id, LUGAR_NOVO))!.avisados).toBe(2);
		expect(await avisados()).toEqual([
			['Beltrano Dias', 'evento'],
			['Fulano de Tal', 'escala']
		]);
	});

	it('quem ainda não tem acesso ao app não conta como avisado', async () => {
		const [semConta] = await ctx.db
			.insert(person)
			.values({ teamId: ctx.teamId, fullName: 'Sem Conta de Tal' })
			.returning({ id: person.id });
		const id = await criarEvento();
		await soPara(id, [ciclano, { id: semConta!.id, token: '' }]);
		expect(await mudar(id, LUGAR_NOVO)).toMatchObject({ avisados: 1, semAcesso: 1 });
		await ctx.db.update(person).set({ deletedAt: new Date() }).where(eq(person.id, semConta!.id));
	});

	it('com as notificações desligadas ninguém é avisado, mas o recado sai pronto', async () => {
		await ctx.db.delete(featureFlag).where(flagDeAvisos);
		const id = await criarEvento();
		expect(await mudar(id, LUGAR_NOVO)).toMatchObject({ tipo: 'alterado', avisados: null });
		expect(await avisados()).toEqual([]);
	});

	describe('série', () => {
		async function criarSerie(dias: number[]): Promise<string[]> {
			const [serie] = await ctx.db
				.insert(eventSeries)
				.values({ teamId: ctx.teamId, frequency: 'semanal', createdByPersonId: lider.id })
				.returning({ id: eventSeries.id });
			const ids: string[] = [];
			for (const [seriesIndex, d] of dias.entries()) {
				const id = await criarEvento({
					startsAt: daqui(d * DIA),
					seriesId: serie!.id,
					seriesIndex
				});
				await soPara(id, [ciclano]);
				ids.push(id);
			}
			return ids;
		}

		it('um aviso só, do primeiro que ainda vai acontecer, e diz quantos mudaram', async () => {
			const [passado, proximo, cancelado, ultimo] = await criarSerie([-2, 5, 12, 19]);
			await ctx.db
				.update(event)
				.set({ status: 'cancelled', cancelledAt: new Date() })
				.where(eq(event.id, cancelado!));
			// Só na escala do último, e mesmo assim precisa saber.
			await porNaEscala(ultimo!, fulano);

			expect(await mudar(passado!, { ...LUGAR_NOVO, escopo: 'futuras' })).toMatchObject({
				eventoId: proximo,
				seguintes: 1,
				avisados: 2
			});
			expect(await avisados()).toEqual([
				['Ciclano Souza', 'evento'],
				['Fulano de Tal', 'escala']
			]);
			expect((await avisos())[0]!.body).toContain('O encontro seguinte também mudou.');
		});

		it('cancelar a série avisa quem não ia só ao primeiro', async () => {
			const [primeiro] = await criarSerie([5, 12]);
			await responder(primeiro!, ciclano, { option: 'nao_vou' });
			expect(await mudar(primeiro!, { status: 'cancelled', escopo: 'futuras' })).toMatchObject({
				tipo: 'cancelado',
				seguintes: 1,
				avisados: 1
			});
		});
	});

	describe('entrega no celular', () => {
		const naFila = () =>
			ctx.db
				.select({
					respeitarSilencio: filaEnvio.respeitarSilencio,
					conteudo: filaEnvio.conteudo
				})
				.from(filaEnvio)
				.where(eq(filaEnvio.canal, 'push'));

		it.each([
			['é daqui a 5 dias: espera a pessoa acordar', 5 * DIA, 6 * DIA, true],
			['é daqui a 2 horas: sai na hora', 2 * HORA, 3 * HORA, false],
			['era daqui a 2 horas e foi adiado: sai na hora', 2 * HORA, 6 * DIA, false]
		])('%s', async (_caso, era, ficou, espera) => {
			const id = await criarEvento({ startsAt: daqui(era) });
			await soPara(id, [ciclano]);
			await mudar(id, { startsAt: daqui(ficou).toISOString() });
			expect((await naFila()).map((f) => f.respeitarSilencio)).toEqual([espera]);
		});

		it('mudou de novo antes de o aviso sair: só o último chega', async () => {
			const [id, outro] = [await criarEvento(), await criarEvento({ title: 'Outro' })];
			await soPara(id, [ciclano]);
			await soPara(outro, [ciclano]);
			await mudar(outro, LUGAR_NOVO);
			await mudar(id, LUGAR_NOVO);
			await mudar(id, { location: 'Rua Nova, 22' });

			const textos = (await naFila()).map((f) => JSON.stringify(f.conteudo));
			expect(textos).toHaveLength(2);
			expect(textos.filter((t) => t.includes('Outro'))).toHaveLength(1);
			expect(textos.filter((t) => t.includes('Rua Nova, 22'))).toHaveLength(1);
			// No app ficam os dois: quem já leu o primeiro entende o segundo.
			expect(await avisados()).toHaveLength(3);
		});
	});

	describe('lembretes automáticos na nova data', () => {
		const lembrar = (agora: Date) =>
			gerarLembretesAutomaticos(ctx.db, agora, { ignorarSilencio: true });

		async function encontroJaLembrado(): Promise<string> {
			const id = await criarEvento({ startsAt: daqui(20 * HORA) });
			await soPara(id, [ciclano]);
			await porNaEscala(id, ciclano);
			expect(await lembrar(new Date())).toMatchObject({ eventos: 1, rsvp: 1, escalas: 1 });
			return id;
		}

		it('adiado para outra semana: voltam a valer, uma vez', async () => {
			const id = await encontroJaLembrado();
			await mudar(id, { startsAt: daqui(6 * DIA).toISOString() });
			const vespera = daqui(5 * DIA + 4 * HORA);
			expect(await lembrar(vespera)).toMatchObject({ eventos: 1, rsvp: 1, escalas: 1 });
			expect(await lembrar(vespera)).toMatchObject({ total: 0 });
		});

		it('adiado por pouco: o aviso já disse a nova hora', async () => {
			const id = await encontroJaLembrado();
			await mudar(id, { startsAt: daqui(40 * HORA).toISOString() });
			expect(await lembrar(daqui(20 * HORA))).toMatchObject({ total: 0 });
		});
	});

	it('a tela sabe se o app avisa, para dizer antes de salvar', async () => {
		const id = await criarEvento();
		const avisa = async () => {
			const res = await detalheRoute.GET({
				request: req('GET', `/api/eventos/${id}`, lider.token),
				params: { id },
				locals: {}
			} as never);
			return (await res.json()).avisaMudancas;
		};
		expect(await avisa()).toBe(true);
		await ctx.db.delete(featureFlag).where(flagDeAvisos);
		expect(await avisa()).toBe(false);
	});
});
