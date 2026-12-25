/**
 * O Asa age no app: o pedido vira um cartão preenchido com o que o banco sabe, dentro do que a
 * pessoa pode fazer, e nada é gravado. O relógio é quarta, 23/12/2026, meio-dia em Brasília.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { cenario, em } from './helpers/equipe';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import { proporAcao, type PropostaLida } from '../../src/lib/server/ia/acoes';
import { responderDireto } from '../../src/lib/server/ia/direto';
import { encontroDaPagina } from '../../src/lib/server/ia/direto/encontros';
import { nomesConhecidos } from '../../src/lib/server/ia/nomes-conhecidos';
import { Pseudonimos } from '../../src/lib/server/ia/pseudonimos';
import { loadActor } from '../../src/lib/server/policy/actor';
import type { AcaoProposta } from '../../src/lib/shared/acoes-ia';
import {
	escala,
	event,
	eventAudience,
	eventRegistration,
	eventType,
	group,
	responsabilidade,
	tarefa
} from '../../src/lib/server/db/schema';

const AGORA = new Date('2026-12-23T15:00:00Z');
const PG = 'PG da Semana (sábado, 26/12, às 19h30)';
const CULTO = 'Culto de Natal (amanhã, quinta-feira, 24/12, às 19h)';

let ctx: BancoDeTeste;
const { id, ev, criarEvento, pessoa } = cenario(() => ctx);
const g: Record<string, string> = {};
const tipo: Record<string, string> = {};
const f: Record<string, string> = {};
const t: Record<string, string> = {};
const minha: Record<string, string> = {};

/** Guarda o id de cada linha criada, na ordem, pela chave curta dela. */
const guardar = (onde: Record<string, string>, chaves: string[], linhas: Array<{ id: string }>) =>
	chaves.forEach((chave, i) => (onde[chave] = linhas[i]!.id));

type Aberto = { evento: string; perguntas?: number } | null;

async function preparar(quem: string, aberto: Aberto) {
	const actor = (await loadActor(ctx.db, id[quem]!))!;
	const equipe = await nomesConhecidos(ctx.db, ctx.teamId);
	const p = new Pseudonimos();
	p.conhecer(equipe);
	const encontro = aberto && (await encontroDaPagina(ctx.db, actor, ev[aberto.evento]!));
	const pagina = encontro && { encontro, perguntas: aberto.perguntas ?? 1 };
	return { actor, opcoes: { agora: new Date(), p, equipe, pagina } };
}

async function pedir(quem: string, textos: string[], aberto: Aberto = null) {
	const { actor, opcoes } = await preparar(quem, aberto);
	return proporAcao(ctx.db, actor, textos, opcoes);
}
/** O que o banco responde a uma mensagem que não é pedido. */
async function perguntar(quem: string, textos: string[], aberto: Aberto = null) {
	const { actor, opcoes } = await preparar(quem, aberto);
	return (await responderDireto(ctx.db, actor, textos, opcoes))?.texto ?? null;
}

type Cartao<T> = PropostaLida & { acao: Extract<AcaoProposta, { tipo: T }> };
/** O cartão do pedido; falha se veio outro, ou só um texto. */
async function cartao<T extends AcaoProposta['tipo']>(
	qual: T,
	quem: string,
	textos: string | string[],
	aberto: Aberto = null
): Promise<Cartao<T>> {
	const r = await pedir(quem, [textos].flat(), aberto);
	expect(r?.acao?.tipo, `${textos} → ${r?.texto}`).toBe(qual);
	return r as unknown as Cartao<T>;
}
/** O texto de quem não recebe cartão. */
async function soTexto(quem: string, texto: string, aberto: Aberto = null): Promise<PropostaLida> {
	const r = await pedir(quem, [texto], aberto);
	expect(r, texto).not.toBeNull();
	expect(r!.acao, texto).toBeUndefined();
	return r!;
}

beforeAll(async () => {
	process.env.DATABASE_URL = 'postgres://teste:teste@localhost:5432/teste';
	process.env.SESSION_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
	process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
	process.env.NODE_ENV = 'test';
	resetEnvCache();
	vi.useFakeTimers({ now: AGORA, toFake: ['Date'], shouldAdvanceTime: true });
	ctx = await criarBancoDeTeste();
	setTestDatabase(ctx.db);
	const { db, teamId } = ctx;

	const grupos = await db
		.insert(group)
		.values([
			{ teamId, name: 'PG Norte', slug: 'pg-norte' },
			{ teamId, name: 'PG Sul', slug: 'pg-sul' },
			{ teamId, name: 'PG Antigo', slug: 'pg-antigo', archivedAt: AGORA }
		])
		.returning({ id: group.id });
	guardar(g, ['norte', 'sul'], grupos);

	await pessoa('lider', 'Beltrana Lima', 'lider', { escopo: 'global', nascimento: '1990-03-02' });
	await pessoa('conselheiro', 'Beltrano Reis', 'conselheiro', {
		escopo: { grupo: g.norte! },
		nascimento: '1988-07-09',
		grupo: g.norte
	});
	await pessoa('fulano', 'Fulano de Tal', 'membro', { nascimento: '1999-12-27', grupo: g.norte });
	await pessoa('outro', 'Fulano Pereira', 'membro', { nascimento: '1997-01-20' });
	await pessoa('ciclano', 'Ciclano Souza', 'membro', { nascimento: '2000-01-10' });
	await pessoa('menor', 'Pedrinho Alves', 'membro', { nascimento: '2010-12-30' });
	await pessoa('visita', 'Visitante de Teste', 'visitante', { estagio: 'visitante' });
	await pessoa('master', 'Conta de Suporte', 'master', { escopo: 'global' });

	const tipos = await db
		.insert(eventType)
		.values([
			{ teamId, name: 'PG (Pequeno Grupo)', slug: 'pg' },
			{ teamId, name: 'Culto', slug: 'culto' },
			{ teamId, name: 'Retiro', slug: 'retiro' },
			{ teamId, name: 'Evento especial', slug: 'especial' },
			{ teamId, name: 'Vigília antiga', slug: 'vigilia', active: false }
		])
		.returning({ id: eventType.id });
	guardar(tipo, ['pg', 'culto', 'retiro', 'especial'], tipos);

	await criarEvento('culto', {
		title: 'Culto de Natal',
		eventTypeId: tipo.culto!,
		startsAt: em('2026-12-24', '19:00')
	});
	await criarEvento('pg', {
		title: 'PG da Semana',
		eventTypeId: tipo.pg!,
		startsAt: em('2026-12-26')
	});
	await criarEvento('cancelado', {
		title: 'Culto cancelado',
		eventTypeId: tipo.culto!,
		startsAt: em('2026-12-27'),
		status: 'cancelled',
		cancelledAt: AGORA,
		cancelledByPersonId: id.lider
	});
	await criarEvento('limpeza', {
		title: 'Limpeza da sede',
		eventTypeId: tipo.especial!,
		startsAt: em('2026-12-28', '09:00'),
		rsvpEnabled: false
	});
	await criarEvento('norte', {
		title: 'Noite de jogos',
		eventTypeId: tipo.especial!,
		startsAt: em('2026-12-29'),
		groupId: g.norte,
		audienceScope: 'groups'
	});
	await db.insert(eventAudience).values({ eventId: ev.norte!, groupId: g.norte });
	await criarEvento('pg2', {
		title: 'PG da Semana',
		eventTypeId: tipo.pg!,
		startsAt: em('2027-01-02')
	});
	await criarEvento('retiro', {
		title: 'Retiro de Carnaval',
		eventTypeId: tipo.retiro!,
		startsAt: em('2027-02-06', '09:00'),
		rsvpOptions: [
			{ key: 'vou_de_onibus', label: 'Vou de ônibus' },
			{ key: 'vou_de_carro', label: 'Vou de carro' },
			{ key: 'nao_vou', label: 'Não vou' }
		]
	});
	await criarEvento('passado', {
		title: 'PG de dezembro',
		eventTypeId: tipo.pg!,
		startsAt: em('2026-12-18')
	});

	const funcoes = await db
		.insert(responsabilidade)
		.values([
			{ teamId, nome: 'Louvor', ordem: 1 },
			{ teamId, nome: 'Recepção', ordem: 2 },
			{ teamId, nome: 'Mensagem', ordem: 3 },
			{ teamId, nome: 'Dinâmica', ordem: 4, tipoEventoId: tipo.pg },
			{ teamId, nome: 'Cantina', ordem: 5, ativo: false }
		])
		.returning({ id: responsabilidade.id });
	guardar(f, ['louvor', 'recepcao', 'mensagem', 'dinamica'], funcoes);

	const itens = await db
		.insert(escala)
		.values([
			{ eventId: ev.culto!, responsabilidadeId: f.louvor!, personId: id.fulano, ordem: 1 },
			{ eventId: ev.pg!, responsabilidadeId: f.dinamica!, personId: id.fulano, ordem: 2 },
			{ eventId: ev.pg!, responsabilidadeId: f.recepcao!, personId: id.fulano, ordem: 1 },
			{
				eventId: ev.pg!,
				responsabilidadeId: f.louvor!,
				personId: id.outro,
				status: 'proposta',
				ordem: 3
			},
			{
				eventId: ev.pg2!,
				responsabilidadeId: f.louvor!,
				personId: id.ciclano,
				resposta: 'posso',
				ordem: 1
			}
		])
		.returning({ id: escala.id });
	guardar(minha, ['louvor', 'dinamica', 'recepcao'], itens);

	await db.insert(eventRegistration).values([
		{ eventId: ev.pg!, personId: id.fulano!, option: 'confirmado' },
		{ eventId: ev.culto!, personId: id.outro!, option: 'talvez' }
	]);

	const novas: Array<Omit<typeof tarefa.$inferInsert, 'teamId' | 'criadoPorPersonId'>> = [
		{ titulo: 'Comprar gelo', prazo: '2026-12-26', responsavelPersonId: id.fulano },
		{ titulo: 'Testar o som', responsavelPersonId: id.fulano },
		{ titulo: 'Reservar o salão', responsavelPersonId: id.lider },
		{ titulo: 'Pão para o lanche', responsavelPersonId: id.ciclano },
		{ titulo: 'Ligar para o bufê', responsavelPersonId: id.menor },
		{ titulo: 'Marcar a van', status: 'concluida', responsavelPersonId: id.fulano }
	];
	const tarefas = await db
		.insert(tarefa)
		.values(novas.map((x) => ({ teamId, criadoPorPersonId: id.lider!, ...x })))
		.returning({ id: tarefa.id });
	guardar(t, ['gelo', 'som', 'salao', 'pao', 'bufe'], tarefas);
});

afterAll(async () => {
	setTestDatabase(null);
	vi.useRealTimers();
	await ctx.fechar();
});

describe('responder se vai', () => {
	it('sem dizer qual, é o próximo que espera a resposta da pessoa', async () => {
		const { acao, texto } = await cartao('presenca', 'ciclano', 'confirma que eu vou');
		expect(acao).toMatchObject({ encontroId: ev.culto, convidados: 1 });
		// Fora o que não pede resposta e o que é só do PG Norte.
		expect(acao.encontros.map((e) => e.id)).toEqual([ev.culto, ev.pg, ev.pg2, ev.retiro]);
		expect(acao.encontros[0]).toMatchObject({
			titulo: 'Culto de Natal',
			inicio: '2026-12-24T22:00:00.000Z',
			opcao: 'confirmado',
			obs: '',
			funcoes: []
		});
		expect(texto).toBe('Preenchi a sua resposta. Confira e toque em Enviar resposta.');
	});

	it('o encontro citado, com o que a pessoa faz nele', async () => {
		const { acao } = await cartao('presenca', 'fulano', 'não vou no PG de sábado');
		expect(acao.encontroId).toBe(ev.pg);
		expect(acao.encontros).toHaveLength(1);
		expect(acao.encontros[0]).toMatchObject({
			opcao: 'nao_vou',
			funcoes: ['Recepção', 'Dinâmica']
		});
	});

	it('atraso, convidados e o motivo vão para o cartão', async () => {
		const atraso = await cartao('presenca', 'ciclano', 'vou chegar uns 20 minutos atrasado no PG');
		expect(atraso.acao.encontros[0]!.opcao).toBe('atrasado');
		expect(atraso.acao.encontros[0]!.obs).toBe('uns 20 minutos');
		const amigos = await cartao('presenca', 'ciclano', 'vou no culto e vou levar 2 amigos');
		expect(amigos.acao).toMatchObject({ encontroId: ev.culto, convidados: 2 });
		expect(amigos.acao.encontros[0]!.opcao).toBe('convidado');
		const chega = await cartao('presenca', 'ciclano', 'só consigo chegar às 20:15 no PG');
		expect(chega.acao).toMatchObject({ encontroId: ev.pg });
		expect(chega.acao.encontros[0]).toMatchObject({ opcao: 'confirmado', obs: 'Chego às 20:15' });
		const motivo = await cartao('presenca', 'ciclano', 'não vou no culto, vou viajar');
		expect(motivo.acao.encontros[0]!.obs).toBe('vou viajar');
	});

	it('a observação antiga aparece enquanto ainda serve', async () => {
		const deAntes = (notes: string | null) =>
			ctx.db
				.update(eventRegistration)
				.set({ notes })
				.where(
					and(eq(eventRegistration.eventId, ev.pg!), eq(eventRegistration.personId, id.fulano!))
				);
		const obs = async (texto: string) => {
			const { acao } = await cartao('presenca', 'fulano', texto);
			return acao.encontros.find((e) => e.id === acao.encontroId)!.obs;
		};
		await deAntes('sem glúten');
		expect(await obs('vou chegar atrasado no PG')).toBe('sem glúten');
		expect(await obs('vou chegar uns 20 minutos atrasado no PG')).toBe(
			'sem glúten. uns 20 minutos'
		);
		expect(await obs('quero mudar minha resposta')).toBe('sem glúten');
		// Quem agora não vai não leva a de quem ia.
		expect(await obs('não vou no PG')).toBe('');
		expect(await obs('não vou no PG, estou doente')).toBe('estou doente');
		await deAntes(null);
	});

	it('sem dizer quantos leva, pede para conferir', async () => {
		const { acao, texto } = await cartao('presenca', 'ciclano', 'vou levar uns amigos no PG');
		expect(acao.convidados).toBe(1);
		expect(texto).toContain('Confira quantos convidados');
	});

	it('já respondeu isso: diz, sem cartão', async () => {
		const r = await soTexto('fulano', 'vou no PG');
		expect(r.texto).toBe(`Você já respondeu que vai: ${PG}.`);
		expect(r.atalhos).toEqual([{ rotulo: 'Abrir encontro', href: `/eventos/${ev.pg}` }]);
		// "Vou" sem dizer qual passa para o próximo que falta.
		const { acao } = await cartao('presenca', 'fulano', 'confirma minha presença');
		expect(acao.encontroId).toBe(ev.culto);
	});

	it('quem desiste ou muda fala do que já respondeu', async () => {
		const { acao } = await cartao('presenca', 'fulano', 'cancela minha presença');
		expect(acao.encontroId).toBe(ev.pg);
		expect(acao.encontros.find((e) => e.id === ev.pg)!.opcao).toBe('nao_vou');
		const muda = await cartao('presenca', 'fulano', 'quero mudar minha resposta');
		expect(muda.acao.encontroId).toBe(ev.pg);
		expect(muda.acao.encontros[0]!.opcao).toBeNull();
	});

	it('dois encontros na mesma frase: um de cada vez', async () => {
		const { acao, aviso } = await cartao('presenca', 'ciclano', 'vou no culto e no PG');
		expect(acao.encontroId).toBe(ev.culto);
		expect(aviso).toMatch(/Faço uma coisa de cada vez/);
	});

	it('encontro com outras opções: a pessoa escolhe entre as que servem', async () => {
		const { acao, texto } = await cartao('presenca', 'ciclano', 'vou no retiro');
		expect(acao.encontros[0]!.opcao).toBeNull();
		expect(texto).toBe('Escolha a sua resposta e toque em Enviar resposta.');
		const nao = await cartao('presenca', 'ciclano', 'não vou no retiro');
		expect(nao.acao.encontros[0]!.opcao).toBe('nao_vou');
		// Sem a opção "Chegarei atrasado", o atraso vai na observação.
		const atraso = await cartao('presenca', 'ciclano', 'vou chegar atrasado no retiro');
		expect(atraso.acao.encontros[0]!.obs).toBe('Vou chegar atrasado');
	});

	it('quem já confirmou ainda avisa do atraso, mesmo sem essa opção no encontro', async () => {
		const [antes] = await ctx.db.select().from(event).where(eq(event.id, ev.pg!));
		const deEv = (rsvpOptions: unknown) =>
			ctx.db.update(event).set({ rsvpOptions }).where(eq(event.id, ev.pg!));
		await deEv([
			{ key: 'confirmado', label: 'Confirmado' },
			{ key: 'nao_vou', label: 'Não vou' }
		]);
		const { acao } = await cartao('presenca', 'fulano', 'vou chegar atrasado no PG');
		await deEv(antes!.rsvpOptions);
		expect(acao.encontroId).toBe(ev.pg);
		expect(acao.encontros[0]).toMatchObject({ opcao: 'confirmado', obs: 'Vou chegar atrasado' });
	});

	it('na página de um encontro, é dele', async () => {
		const { acao } = await cartao('presenca', 'ciclano', 'vou', { evento: 'pg2' });
		expect(acao.encontros.map((e) => e.id)).toEqual([ev.pg2]);
		const fechado = await soTexto('ciclano', 'vou', { evento: 'passado' });
		expect(fechado.texto).toBe('PG de dezembro (sexta-feira, 18/12, às 19h30) já aconteceu.');
		const caiu = await soTexto('ciclano', 'confirma que eu vou', { evento: 'cancelado' });
		expect(caiu.texto).toContain('foi cancelado');
	});

	it('continua o assunto da conversa', async () => {
		const { acao } = await cartao('presenca', 'ciclano', ['Quem vai no PG?', 'eu vou']);
		expect(acao.encontroId).toBe(ev.pg);
		expect(await pedir('ciclano', ['O que é graça?', 'eu vou'])).toBeNull();
	});

	it('o que já começou ainda conta: é a hora de avisar do atraso', async () => {
		await criarEvento('agora', {
			title: 'Café da liderança',
			eventTypeId: tipo.especial!,
			startsAt: new Date(AGORA.getTime() - 30 * 60_000)
		});
		const { acao } = await cartao('presenca', 'ciclano', 'avisa que eu vou chegar atrasado');
		await ctx.db.delete(event).where(eq(event.id, ev.agora!));
		expect(acao.encontroId).toBe(ev.agora);
	});

	it('não há encontro assim: diz isso e aponta o próximo', async () => {
		const vigilia = await soTexto('ciclano', 'confirma que eu vou na vigília');
		expect(vigilia.texto).toContain('Não encontrei vigília marcada.');
		expect(vigilia.texto).toContain('Culto de Natal');
		const festa = await soTexto('ciclano', 'confirma minha presença no churrasco');
		expect(festa.texto).toBe('Não encontrei esse encontro na agenda.');
		expect(festa.atalhos).toEqual([{ rotulo: 'Ver eventos', href: '/eventos' }]);
	});

	it('o encontro que não pede resposta dela', async () => {
		const limpeza = await soTexto('ciclano', 'vou na limpeza da sede');
		expect(limpeza.texto).toContain('não pede confirmação de presença');
	});

	it('"vou" que não é de encontro nenhum fica para a conversa', async () => {
		for (const texto of ['vou orar por isso', 'avisa que eu vou viajar', 'não vou desistir']) {
			expect(await pedir('ciclano', [texto]), texto).toBeNull();
		}
	});

	it('visitante também confirma', async () => {
		const { acao } = await cartao('presenca', 'visita', 'vou no culto');
		expect(acao.encontroId).toBe(ev.culto);
	});
});

describe('responder à escala', () => {
	it('não posso, com o motivo', async () => {
		const { acao, texto } = await cartao(
			'servir',
			'fulano',
			'não posso servir no culto, vou viajar'
		);
		expect(acao).toMatchObject({
			encontroId: ev.culto,
			posso: false,
			motivo: 'vou viajar',
			funcoes: [minha.louvor]
		});
		expect(acao.encontros).toMatchObject([
			{ id: ev.culto, funcoes: [{ id: minha.louvor, nome: 'Louvor' }] }
		]);
		expect(texto).toBe('Preenchi a sua resposta à escala. Confira e toque em Enviar resposta.');
	});

	it('duas funções no encontro: a citada, ou as duas', async () => {
		const uma = await cartao('servir', 'fulano', 'posso fazer a dinâmica');
		expect(uma.acao).toMatchObject({
			encontroId: ev.pg,
			posso: true,
			funcoes: [minha.dinamica]
		});
		expect(uma.acao.encontros[0]!.funcoes).toHaveLength(2);
		const duas = await cartao('servir', 'fulano', 'não posso no sábado');
		expect(duas.acao).toMatchObject({
			encontroId: ev.pg,
			posso: false,
			funcoes: [minha.recepcao, minha.dinamica]
		});
	});

	it('pedir alguém no lugar é dizer que não pode', async () => {
		for (const texto of [
			'alguém pode me substituir na recepção?',
			'preciso de alguém no meu lugar na recepção de sábado'
		]) {
			const { acao } = await cartao('servir', 'fulano', texto);
			expect(acao, texto).toMatchObject({
				encontroId: ev.pg,
				posso: false,
				funcoes: [minha.recepcao]
			});
		}
		expect(await pedir('fulano', ['me troca esse versículo'])).toBeNull();
	});

	it('o motivo que já havia aparece, para não se perder ao responder de novo', async () => {
		const responder = (set: Partial<typeof escala.$inferInsert>) =>
			ctx.db.update(escala).set(set).where(eq(escala.id, minha.recepcao!));
		await responder({ resposta: 'nao_posso', motivoResposta: 'Vou estar de plantão' });
		const { acao } = await cartao('servir', 'fulano', 'não posso servir no sábado');
		const outro = await cartao('servir', 'fulano', 'não posso servir no sábado, vou viajar');
		const agora = await cartao('servir', 'fulano', 'posso servir no sábado');
		await responder({ resposta: null, motivoResposta: null });
		expect(acao.motivo).toBe('Vou estar de plantão');
		expect(outro.acao.motivo).toBe('vou viajar');
		expect(agora.acao.motivo).toBe('');
	});

	it('quem não está na escala: "não posso" é da presença', async () => {
		const { acao } = await cartao('presenca', 'ciclano', 'não posso no sábado');
		expect(acao).toMatchObject({ encontroId: ev.pg });
		const r = await soTexto('ciclano', 'não posso servir no culto');
		expect(r.texto).toBe('Você não está na escala dos próximos encontros.');
		// Com o nome de uma função, só pode ser da escala.
		const lider = await soTexto('lider', 'não vou poder fazer a dinâmica');
		expect(lider.texto).toBe(r.texto);
		expect(await pedir('visita', ['não posso cantar'])).toBeNull();
	});

	it('proposta ainda não se responde, e a mesma resposta não se repete', async () => {
		const proposta = await soTexto('outro', 'não posso servir no sábado');
		expect(proposta.texto).toContain('ainda é uma proposta');
		const mesma = await soTexto('ciclano', 'posso servir no dia 2');
		expect(mesma.texto).toBe(
			'Você já disse que pode: Louvor em PG da Semana (sábado, 02/01/2027, às 19h30).'
		);
	});
});

describe('concluir tarefa', () => {
	it('pela tarefa citada ou pelo que a pessoa conta que fez', async () => {
		const som = await cartao('concluir', 'fulano', 'terminei a tarefa do som');
		expect(som.acao).toEqual({
			tipo: 'concluir',
			tarefas: [{ id: t.som, titulo: 'Testar o som', prazo: null, quem: null }],
			tarefaId: t.som
		});
		expect(som.texto).toBe('É esta a tarefa? Toque em Concluir tarefa.');
		for (const texto of ['já comprei o gelo', 'comprei o gelo no mercado', 'gelo comprado']) {
			const { acao } = await cartao('concluir', 'fulano', texto);
			expect(acao.tarefaId, texto).toBe(t.gelo);
		}
	});

	it('mais de uma serve: a pessoa escolhe', async () => {
		const { acao, texto } = await cartao('concluir', 'fulano', 'terminei a tarefa');
		expect(acao.tarefas.map((x) => x.id)).toEqual([t.gelo, t.som]);
		expect(acao.tarefaId).toBeNull();
		expect(texto).toBe('Qual destas foi feita? Escolha e toque em Concluir tarefa.');
	});

	it('quem gerencia conclui a dos outros, e a de menor sai sem o nome', async () => {
		const pao = await cartao('concluir', 'lider', 'já comprei o pão');
		expect(pao.acao.tarefas).toEqual([
			{ id: t.pao, titulo: 'Pão para o lanche', prazo: null, quem: 'Ciclano Souza' }
		]);
		const bufe = await cartao('concluir', 'lider', 'já liguei para o bufê');
		expect(bufe.acao.tarefas[0]!.quem).toMatch(/^participante P\d+$/);
		expect(JSON.stringify(bufe)).not.toContain('Pedrinho');
	});

	it('a que ela não pode concluir não aparece', async () => {
		const r = await cartao('concluir', 'ciclano', 'concluí a tarefa do gelo');
		expect(r.acao).toMatchObject({ tarefaId: null, tarefas: [{ id: t.pao }] });
		expect(r.texto).toBe('Não achei essa tarefa entre as abertas. É alguma destas?');
		const nenhuma = await soTexto('conselheiro', 'terminei minha tarefa');
		expect(nenhuma.texto).toBe('Você não tem tarefa aberta para concluir.');
	});

	it('o que não é tarefa de ninguém fica para a conversa', async () => {
		for (const texto of ['comprei um carro', 'li um livro ótimo', 'liguei para a minha mãe']) {
			expect(await pedir('fulano', [texto]), texto).toBeNull();
		}
	});
});

describe('criar tarefa', () => {
	it('título, prazo e quem pode ver', async () => {
		const { acao, texto } = await cartao(
			'tarefa',
			'lider',
			'cria uma tarefa para sábado: comprar pão'
		);
		expect(acao).toEqual({
			tipo: 'tarefa',
			titulo: 'Comprar pão',
			prazo: '2026-12-26',
			responsavelId: null,
			homonimos: [],
			encontros: [],
			eventoId: null,
			grupos: [
				{ id: g.norte, nome: 'PG Norte' },
				{ id: g.sul, nome: 'PG Sul' }
			],
			semGrupo: true,
			grupoId: null
		});
		expect(texto).toBe('Preenchi a tarefa. Confira e toque em Criar tarefa.');
	});

	it('para alguém, de um encontro: o prazo é o dia dele', async () => {
		const { acao } = await cartao(
			'tarefa',
			'lider',
			'cria uma tarefa para o Ciclano: comprar pão para o PG'
		);
		expect(acao).toMatchObject({
			titulo: 'Comprar pão para o PG',
			responsavelId: id.ciclano,
			eventoId: ev.pg,
			prazo: '2026-12-26'
		});
		expect(acao.encontros.map((e) => e.id)).toEqual([ev.pg, ev.pg2]);
	});

	it('mais de uma pessoa com o nome: quem pediu escolhe', async () => {
		const { acao, texto } = await cartao(
			'tarefa',
			'lider',
			'cria uma tarefa para o Fulano: levar as cadeiras'
		);
		expect(acao.responsavelId).toBeNull();
		expect(acao.homonimos.toSorted()).toEqual([id.fulano, id.outro].toSorted());
		expect(texto).toContain('Há mais de uma pessoa com esse nome');
	});

	it('lembrete é tarefa da própria pessoa', async () => {
		const { acao } = await cartao('tarefa', 'lider', 'me lembra de ligar para o bufê amanhã');
		expect(acao).toMatchObject({
			titulo: 'Ligar para o bufê',
			responsavelId: id.lider,
			prazo: '2026-12-24'
		});
		const membro = await soTexto('fulano', 'me lembra de comprar copos amanhã');
		expect(membro.texto).toBe('Ainda não guardo lembretes, e criar tarefa é com a liderança.');
		// A conta de suporte não aparece para a equipe e não recebe tarefa.
		const master = await cartao('tarefa', 'master', 'me lembra de ligar para o bufê amanhã');
		expect(master.acao.responsavelId).toBeNull();
	});

	it('sem o que fazer, pede', async () => {
		const { acao, texto } = await cartao('tarefa', 'lider', 'cria uma tarefa');
		expect(acao.titulo).toBe('');
		expect(texto).toBe('Escreva o que precisa ser feito e toque em Criar tarefa.');
	});

	it('quem cuida de um subgrupo cria só nele, para quem é dele', async () => {
		const { acao, texto } = await cartao(
			'tarefa',
			'conselheiro',
			'cria uma tarefa para o Ciclano: levar as cadeiras'
		);
		expect(acao).toMatchObject({
			grupos: [{ id: g.norte, nome: 'PG Norte' }],
			semGrupo: false,
			grupoId: g.norte,
			responsavelId: null,
			homonimos: []
		});
		expect(texto).toContain('Não encontrei essa pessoa');
		const fulano = await cartao(
			'tarefa',
			'conselheiro',
			'cria uma tarefa pro Fulano: montar o som'
		);
		expect(fulano.acao.responsavelId).toBe(id.fulano);
	});

	it('na página de um encontro, a tarefa é dele e do subgrupo dele', async () => {
		const { acao } = await cartao('tarefa', 'lider', 'cria uma tarefa: arrumar as mesas', {
			evento: 'norte'
		});
		expect(acao).toMatchObject({ eventoId: ev.norte, grupoId: g.norte, prazo: '2026-12-29' });
		// Do que já passou, fica a ligação, e não o prazo.
		const passado = await cartao('tarefa', 'lider', 'cria uma tarefa: lavar as toalhas', {
			evento: 'passado'
		});
		expect(passado.acao).toMatchObject({ eventoId: ev.passado, prazo: null });
	});

	it('quem não pode criar sabe por quê', async () => {
		const r = await soTexto('fulano', 'cria uma tarefa: comprar pão');
		expect(r.texto).toBe('Criar tarefa é com a liderança.');
	});
});

describe('colocar na escala', () => {
	it('pessoa, função e encontro', async () => {
		const { acao, texto } = await cartao('escalar', 'lider', 'coloca o Ciclano na dinâmica do PG');
		expect(acao).toMatchObject({
			encontroId: ev.pg,
			funcaoId: f.dinamica,
			pessoaId: id.ciclano,
			nome: ''
		});
		expect(acao.encontros.map((e) => e.id)).toEqual([ev.pg, ev.pg2]);
		// As do tipo do encontro primeiro; a desativada fica de fora.
		expect(acao.encontros[0]!.funcoes.map((x) => x.nome)).toEqual([
			'Dinâmica',
			'Louvor',
			'Recepção',
			'Mensagem'
		]);
		expect(texto).toBe('Preenchi a escala. Confira e toque em Colocar na escala.');
	});

	it('a função diz o encontro: dinâmica é de PG', async () => {
		const { acao, texto } = await cartao('escalar', 'lider', 'escala alguém na dinâmica');
		expect(acao).toMatchObject({ encontroId: ev.pg, funcaoId: f.dinamica, pessoaId: null });
		expect(texto).toBe('Preenchi a escala. Escolha a pessoa e toque em Colocar na escala.');
	});

	it('quem não está no app entra com o nome', async () => {
		const { acao } = await cartao(
			'escalar',
			'lider',
			'coloca o Pastor Convidado na mensagem do culto'
		);
		expect(acao).toMatchObject({
			encontroId: ev.culto,
			funcaoId: f.mensagem,
			pessoaId: null,
			nome: 'Pastor Convidado'
		});
	});

	it('nome com outra grafia é a pessoa do cadastro', async () => {
		for (const nome of ['Ciclano Sousa', 'Cyclano', 'Cicllano Souza']) {
			const { acao } = await cartao('escalar', 'lider', `coloca o ${nome} na dinâmica do PG`);
			expect(acao, nome).toMatchObject({ pessoaId: id.ciclano, funcaoId: f.dinamica, nome: '' });
		}
	});

	it('nem o de menor aparece para quem não o vê nas telas', async () => {
		const { acao } = await cartao('escalar', 'conselheiro', 'coloca o Pedrynho na recepção');
		expect(acao).toMatchObject({ pessoaId: null, homonimos: [], nome: 'Pedrynho' });
		const doLider = await cartao('escalar', 'lider', 'coloca o Pedrynho na recepção do PG');
		expect(doLider.acao.pessoaId).toBe(id.menor);
	});

	it('a própria pessoa, e a função que falta', async () => {
		const { acao, texto } = await cartao('escalar', 'lider', 'me coloca na escala do culto');
		expect(acao).toMatchObject({ encontroId: ev.culto, pessoaId: id.lider, funcaoId: null });
		expect(texto).toContain('Escolha a função');
		const louvor = await cartao('escalar', 'lider', 'me coloca no louvor do culto');
		expect(louvor.acao).toMatchObject({ encontroId: ev.culto, funcaoId: f.louvor });
	});

	it('menor entra pelo id: o nome não vai na resposta', async () => {
		const r = await cartao('escalar', 'lider', 'coloca o Pedrinho na recepção do PG');
		expect(r.acao.pessoaId).toBe(id.menor);
		expect(JSON.stringify(r)).not.toContain('Pedrinho');
	});

	it('menor que a pessoa não vê nas telas entra como quem não está no app', async () => {
		const { acao } = await cartao('escalar', 'conselheiro', 'coloca o Pedrinho na recepção');
		expect(acao).toMatchObject({ pessoaId: null, homonimos: [], nome: 'Pedrinho' });
	});

	it('só na escala de que a pessoa cuida', async () => {
		const membro = await soTexto('fulano', 'me escala no louvor');
		expect(membro.texto).toBe('Montar a escala é com a liderança.');
		const outro = await soTexto('conselheiro', 'coloca o Fulano na recepção do culto');
		expect(outro.texto).toBe(`Você não cuida da escala de ${CULTO}.`);
		const dele = await cartao('escalar', 'conselheiro', 'coloca o Fulano na recepção');
		expect(dele.acao.encontros.map((e) => e.id)).toEqual([ev.norte]);
	});

	it('o que não é escala fica para a conversa', async () => {
		for (const texto of ['coloca o pão no forno', 'coloca música no culto de sábado que vem']) {
			const r = await pedir('lider', [texto]);
			expect(r?.acao?.tipo ?? null, texto).toBeNull();
		}
	});
});

describe('marcar encontro', () => {
	it('tipo, dia, hora e lugar', async () => {
		const { acao, texto, aviso } = await cartao(
			'encontro',
			'lider',
			'marca um PG sexta às 19h30 na casa do Fulano'
		);
		expect(acao).toEqual({
			tipo: 'encontro',
			titulo: 'PG',
			tipos: [
				{ id: tipo.pg, nome: 'PG (Pequeno Grupo)' },
				{ id: tipo.culto, nome: 'Culto' },
				{ id: tipo.especial, nome: 'Evento especial' },
				{ id: tipo.retiro, nome: 'Retiro' }
			],
			tipoId: tipo.pg,
			dia: '2026-12-25',
			hora: '19:30',
			fim: null,
			local: 'Casa do Fulano',
			grupos: [
				{ id: g.norte, nome: 'PG Norte' },
				{ id: g.sul, nome: 'PG Sul' }
			],
			semGrupo: true,
			grupoId: null
		});
		expect(texto).toBe('Preenchi o encontro. Confira e toque em Marcar encontro.');
		expect(aviso).toBeUndefined();
	});

	it('hora sem dizer se é da noite, e o encontro que já existe no dia', async () => {
		const { acao, texto, aviso } = await cartao('encontro', 'lider', 'marca um PG sábado às 7');
		expect(acao).toMatchObject({ dia: '2026-12-26', hora: null });
		expect(texto).toBe(
			'Preenchi o encontro. Às 7h da manhã ou da noite? Preencha a hora e toque em Marcar encontro.'
		);
		expect(aviso).toBe('Já está marcado nesse dia: PG da Semana, às 19h30.');
	});

	it('termina no dia seguinte só o que começa à noite', async () => {
		const fim = async (texto: string) => (await cartao('encontro', 'lider', texto)).acao.fim;
		expect(await fim('marca uma vigília sexta das 22h às 5h')).toBe('05:00');
		expect(await fim('marca um culto sexta das 19h às 21h')).toBe('21:00');
		expect(await fim('marca um culto sexta das 15h às 14h')).toBeNull();
		expect(await fim('marca um culto sexta das 21h às 20h')).toBeNull();
	});

	it('o que falta fica vazio', async () => {
		const { acao, texto } = await cartao('encontro', 'lider', 'marca um culto');
		expect(acao).toMatchObject({ titulo: 'Culto', tipoId: tipo.culto, dia: null, hora: null });
		expect(texto).toBe('Preenchi o encontro. Preencha o dia e a hora e toque em Marcar encontro.');
		const sem = await cartao('encontro', 'lider', 'marca uma vigília amanhã às 22h');
		expect(sem.acao).toMatchObject({ titulo: 'Vigília', tipoId: null });
		expect(sem.texto).toContain('Escolha o tipo');
	});

	it('com o nome de um subgrupo, é dele', async () => {
		const { acao } = await cartao('encontro', 'lider', 'marca um PG Norte amanhã às 20h');
		expect(acao).toMatchObject({ titulo: 'PG Norte', grupoId: g.norte });
		const dele = await cartao('encontro', 'conselheiro', 'marca um PG amanhã às 20h');
		expect(dele.acao).toMatchObject({
			semGrupo: false,
			grupoId: g.norte,
			grupos: [{ id: g.norte, nome: 'PG Norte' }]
		});
	});

	it('quem não pode marcar sabe por quê', async () => {
		const r = await soTexto('fulano', 'marca um PG sexta às 19h30');
		expect(r.texto).toBe('Marcar encontro é com a liderança.');
	});
});

describe('o que ele ainda não faz', () => {
	it('diz onde se faz, com o botão da tela', async () => {
		const casos: Array<[string, string, RegExp, string]> = [
			['lider', 'cancela o PG de sábado', /botões Editar e Cancelar evento/, `/eventos/${ev.pg}`],
			['lider', 'muda o prazo da tarefa do gelo', /tela Tarefas/, '/tarefas'],
			// A tela abre na escala do próximo encontro de que a pessoa cuida.
			[
				'lider',
				'tira o Fulano da escala',
				/trocar, remover ou confirmar/,
				`/responsabilidades?eventoId=${ev.culto}`
			],
			['lider', 'manda um aviso para a equipe', /botão Novo aviso/, '/comunicacao'],
			['lider', 'lança uma despesa de 50 reais', /Financeiro/, '/financeiro'],
			['lider', 'cadastra uma pessoa nova', /botão Cadastrar pessoa/, '/pessoas'],
			// A do último PG: no próximo ainda não há quem chamar.
			['lider', 'faz a chamada do PG', /aba Chamada/, `/eventos/${ev.passado}?aba=chamada`],
			['lider', 'faz a chamada do culto', /aba Chamada/, `/eventos/${ev.culto}?aba=chamada`],
			['fulano', 'muda minha foto', /Editar perfil/, '/perfil'],
			['lider', 'cria um grupo novo chamado Águias', /botão Criar subgrupo/, '/grupos'],
			[
				'lider',
				'aprova o pedido de acesso do Fulano',
				/tela Cadastros pelo link/,
				'/pessoas/cadastros'
			],
			['lider', 'dá um troféu para o Fulano', /botão Cadastrar troféu/, '/hall-da-fama'],
			['lider', 'dá um emblema para o Fulano', /botão Entregar/, '/emblemas'],
			// As do último: no próximo ninguém fotografou ainda.
			['fulano', 'posta as fotos do PG', /em Momentos/, `/eventos/${ev.passado}#momentos`],
			[
				'fulano',
				'coloca os vídeos do PG nos momentos',
				/em Momentos/,
				`/eventos/${ev.passado}#momentos`
			],
			['fulano', 'ativa as notificações', /Alertas neste aparelho/, '/notificacoes#alertas'],
			['fulano', 'convida a Beltrana para o PG', /botão Enviar convite/, `/eventos/${ev.pg}`]
		];
		for (const [quem, texto, diz, href] of casos) {
			const r = await soTexto(quem, texto);
			expect(r.texto, texto).toMatch(diz);
			expect(
				r.atalhos?.map((a) => a.href),
				texto
			).toContain(href);
		}
	});

	it('quem não pode não recebe o caminho', async () => {
		for (const [texto, diz] of [
			['cancela o PG de sábado', /quem organiza/],
			['tira o Ciclano da escala', /quem cuida/],
			['manda um aviso para a equipe', /liderança/],
			['cadastra uma pessoa nova', /liderança/],
			['cria um grupo novo', /liderança/],
			['aprova o pedido de acesso do Ciclano', /liderança/],
			['dá um troféu para o Ciclano', /liderança/],
			['dá um emblema para o Ciclano', /liderança/]
		] as const) {
			const r = await soTexto('fulano', texto);
			expect(r.texto, texto).toMatch(diz);
			expect(r.atalhos ?? [], texto).toEqual([]);
		}
	});

	it('quem não cuida da escala sabe que pode dizer que não pode', async () => {
		const r = await soTexto('fulano', 'quero trocar na escala de sábado');
		expect(r.texto).toBe(
			'Mudar a escala é com quem cuida dela. Se você não pode servir, escreva “não posso servir” e o dia, que eu preencho a sua resposta.'
		);
		await cartao('servir', 'fulano', 'não posso servir no sábado');
	});

	it('lista de oração não é escala', async () => {
		expect(await pedir('fulano', ['me coloca na lista de oração'])).toBeNull();
		expect(await pedir('lider', ['me coloca na lista de oração'])).toBeNull();
	});

	it('a aparência muda num toque, sem tela própria', async () => {
		const r = await soTexto('fulano', 'coloca o app no modo escuro');
		expect(r).toMatchObject({
			texto:
				'Ainda não mudo a aparência. Toque na lua ou no sol: no alto da tela, no celular; no menu, no computador.',
			atalhos: []
		});
	});

	it('ninguém confirma por outra pessoa', async () => {
		const r = await soTexto('lider', 'confirma a presença do Ciclano');
		expect(r.texto).toMatch(/Cada pessoa confirma a própria presença/);
		// Quem faz a chamada pode estar falando dela.
		expect(r.texto).toMatch(/aba Chamada/);
		const membro = await soTexto('fulano', 'confirma o Ciclano no PG');
		expect(membro.texto).toBe('Cada pessoa confirma a própria presença, na página do encontro.');
	});
});

describe('depois de um pedido', () => {
	it.each([
		['fulano', 'Confirma que eu vou no PG', 'quem mais vai?'],
		['fulano', 'não posso fazer a dinâmica do PG, vou viajar', 'quem vai?'],
		['lider', 'Coloca o Ciclano na recepção do PG', 'quem vai?'],
		['lider', 'Cria uma tarefa para o Ciclano no PG: levar o som', 'quem vai?'],
		['lider', 'Marca um PG para sábado às 19h na casa do Fulano', 'quem vai?'],
		['lider', 'Cancela o PG de sábado', 'quem vai?'],
		['lider', 'Confirma que eu vou no PG', 'e o Ciclano?']
	])('a pergunta é do mesmo encontro (%s: "%s")', async (quem, antes, texto) => {
		expect(await perguntar(quem, [antes, texto])).toMatch(
			/^PG da Semana \(sábado, 26\/12, às 19h30\)\n(?:Vai|Vão|Ciclano)/
		);
	});

	it('outro pedido também', async () => {
		const { acao } = await cartao('escalar', 'lider', [
			'Coloca o Ciclano na recepção do PG',
			'coloca o Fulano Pereira no louvor'
		]);
		expect(acao).toMatchObject({ encontroId: ev.pg, funcaoId: f.louvor, pessoaId: id.outro });
		// O próximo que espera a resposta dela é o culto.
		for (const antes of [
			'Coloca o Ciclano na recepção do PG',
			'Coloca o Ciclano para tocar no PG',
			'Quem faz a recepção no PG?'
		]) {
			const nao = await cartao('presenca', 'lider', [antes, 'não vou']);
			expect(nao.acao.encontroId, antes).toBe(ev.pg);
		}
	});

	it('na página de um encontro, continua nele', async () => {
		const textos = (texto: string) => ['Coloca o Ciclano na escala', texto];
		const aberto = { evento: 'pg2', perguntas: 2 };
		const { acao } = await cartao('presenca', 'lider', textos('não vou poder ir'), aberto);
		expect(acao.encontros.map((e) => e.id)).toEqual([ev.pg2]);
		expect(await perguntar('lider', textos('quem vai?'), aberto)).toContain('02/01/2027');
	});

	it('o que não é de encontro nenhum não muda de assunto', async () => {
		for (const [quem, pedido] of [
			['lider', 'Cria uma tarefa para sexta: comprar copos'],
			['fulano', 'terminei a tarefa do gelo'],
			['fulano', 'muda minha senha']
		] as const) {
			const textos = ['Quando é o próximo PG?', pedido, 'quem vai?'];
			expect(await perguntar(quem, textos), pedido).toMatch(/^PG da Semana \(sábado, 26\/12/);
		}
	});

	it('encontro que não está na agenda continua sem resposta', async () => {
		expect(await perguntar('fulano', ['me inscreve no churrasco', 'quem vai?'])).toBeNull();
	});
});

describe('na mesma mensagem', () => {
	it('o que vem depois do pedido fica para depois, e ele avisa', async () => {
		const r = await cartao('presenca', 'ciclano', 'Confirma que eu vou no culto. Quem prega?');
		expect(r.acao.encontroId).toBe(ev.culto);
		expect(r.aviso).toMatch(/Faço uma coisa de cada vez/);
	});

	it('conversa comum não vira pedido, nem resposta pronta', async () => {
		const conversa = [
			// Conselho, vida e fé.
			'vou tentar',
			'acho que vou',
			'tô em dúvida',
			'quero participar',
			'me coloca pra cima',
			'me põe no colo',
			'me coloca no caminho certo',
			'me lembra que Deus me ama',
			'me ajuda a marcar um encontro com Deus',
			'não vou servir a dois senhores',
			'não posso servir a Deus assim',
			'por Cristo na cruz fomos salvos',
			'por eu ser menor posso ir ao retiro?',
			'coloca Deus no centro da vida',
			'não vou à igreja faz tempo',
			'não posso contar isso',
			'terminei meu namoro',
			'já li a Bíblia inteira',
			// Ajustes num texto que ele escreveu.
			'coloca o título em negrito',
			'adiciona um versículo no final',
			'inclui o culto na explicação',
			'troca a palavra amor por carinho',
			'tira o último parágrafo',
			'faz um convite para o retiro',
			// Pergunta com cara de pedido, e grupo de WhatsApp.
			'me confirma o horário do culto',
			'me confirma se vai ter PG',
			'me coloca no grupo',
			'me tira do grupo'
		];
		for (const quem of ['lider', 'fulano']) {
			for (const texto of conversa) {
				expect((await pedir(quem, [texto]))?.texto ?? null, `${quem}: ${texto}`).toBeNull();
			}
		}
		// Os mesmos começos, quando é pedido.
		await cartao('escalar', 'lider', 'me escala');
		await cartao('escalar', 'lider', 'me coloca no louvor');
		await cartao('encontro', 'lider', 'adiciona um culto domingo às 18h');
		await cartao('presenca', 'fulano', ['quem vai no PG de sábado?', 'acho que vou']);
		await cartao('presenca', 'ciclano', 'me confirma no PG');
		expect(await perguntar('fulano', ['me confirma o horário do culto'])).toContain('19h');
	});

	it('pergunta não é pedido, e nada foi gravado', async () => {
		for (const texto of ['Eu vou no PG?', 'Como eu crio um evento?', 'Quem está na escala?']) {
			expect(await pedir('lider', [texto]), texto).toBeNull();
		}
		expect(await ctx.db.select().from(eventRegistration)).toHaveLength(2);
		expect(await ctx.db.select().from(tarefa)).toHaveLength(6);
		expect(await ctx.db.select().from(escala)).toHaveLength(5);
		expect(await ctx.db.select().from(event)).toHaveLength(8);
	});
});
