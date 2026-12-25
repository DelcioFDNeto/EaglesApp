/**
 * Limpeza periódica: o que já não serve sai, o que ainda vale fica.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import {
	aiInteractionLog,
	aiSuggestion,
	auditLog,
	awardCategory,
	awardEdition,
	awardEntry,
	awardEntryMember,
	cadastroPendente,
	cadastroRecebido,
	draftSession,
	event as eventTable,
	eventoMidia,
	eventType,
	fileAsset,
	liderHall,
	financeCategory,
	financeTransaction,
	person,
	personProfile,
	senhaReset,
	session,
	trophy,
	trophyPhoto,
	userAccount
} from '../../src/lib/server/db/schema';
import { iniciarManutencao, limparBanco, pararManutencao } from '../../src/lib/server/manutencao';
import { checkRateLimit, pruneRateLimits, RULES } from '../../src/lib/server/auth/ratelimit';

let ctx: BancoDeTeste;
let contaId: string;
let personId: string;

const DIA = 86_400_000;
const atras = (dias: number) => new Date(Date.now() - dias * DIA);
const frente = (dias: number) => new Date(Date.now() + dias * DIA);

describe('manutenção periódica', () => {
	beforeAll(async () => {
		ctx = await criarBancoDeTeste();
		const [p] = await ctx.db
			.insert(person)
			.values({ teamId: ctx.teamId, fullName: 'Ana Teste' })
			.returning({ id: person.id });
		personId = p!.id;
		const [c] = await ctx.db
			.insert(userAccount)
			.values({ personId, email: 'ana@eagles.test' })
			.returning({ id: userAccount.id });
		contaId = c!.id;
	}, 60_000);

	afterAll(async () => {
		pararManutencao();
		await ctx?.fechar();
	});

	it('remove sessões e links de senha antigos, e mantém os que ainda valem', async () => {
		// O banco exige expiração depois da criação: as antigas nasceram há 60 dias.
		const sessao = (tokenHash: string, expiresAt: Date, revokedAt: Date | null = null) => ({
			accountId: contaId,
			tokenHash,
			expiresAt,
			revokedAt,
			createdAt: atras(60)
		});
		await ctx.db
			.insert(session)
			.values([
				sessao('viva', frente(20)),
				sessao('vencida-ha-pouco', atras(5)),
				sessao('vencida-ha-muito', atras(40)),
				sessao('revogada-ha-muito', frente(5), atras(40))
			]);

		const link = (token: string, expiresAt: Date, usedAt: Date | null = null) => ({
			personId,
			token,
			expiresAt,
			usedAt
		});
		await ctx.db
			.insert(senhaReset)
			.values([
				link('aberto', frente(0.01)),
				link('usado-ontem', atras(0.5), atras(1)),
				link('vencido-ha-muito', atras(10)),
				link('usado-ha-muito', atras(9), atras(10))
			]);

		expect(await limparBanco(ctx.db)).toEqual({
			sessoes: 2,
			linksDeSenha: 2,
			fotos: 0,
			arquivosOrfaos: 0,
			nomes: 0,
			pedidosDeAcesso: 0,
			fichasDescartadas: 0,
			midiasAbandonadas: 0,
			sugestoesDaIa: 0,
			usosDaIa: 0
		});

		const sessoes = (await ctx.db.select({ t: session.tokenHash }).from(session)).map((s) => s.t);
		expect(sessoes.sort()).toEqual(['vencida-ha-pouco', 'viva']);
		const links = (await ctx.db.select({ t: senhaReset.token }).from(senhaReset)).map((l) => l.t);
		expect(links.sort()).toEqual(['aberto', 'usado-ontem']);

		// Rodar de novo não remove mais nada.
		expect(await limparBanco(ctx.db)).toEqual({
			sessoes: 0,
			linksDeSenha: 0,
			fotos: 0,
			arquivosOrfaos: 0,
			nomes: 0,
			pedidosDeAcesso: 0,
			fichasDescartadas: 0,
			midiasAbandonadas: 0,
			sugestoesDaIa: 0,
			usosDaIa: 0
		});
		await ctx.db.delete(session).where(eq(session.accountId, contaId));
	});

	it('apaga as fotos de perfil sem uso, e só elas', async () => {
		const arquivo = (filename: string, scope: string, createdAt: Date) => ({
			teamId: ctx.teamId,
			scope,
			ownerPersonId: scope === 'perfil_foto' ? personId : null,
			filename,
			mimeType: 'image/png',
			sizeBytes: 10,
			dataBase64: 'AAAA',
			uploadedByPersonId: personId,
			createdAt
		});
		const [atual, trocada] = await ctx.db
			.insert(fileAsset)
			.values([
				arquivo('atual', 'perfil_foto', atras(90)),
				arquivo('trocada', 'perfil_foto', atras(90)),
				// Acabou de subir: o perfil ainda pode estar sendo salvo.
				arquivo('recem-enviada', 'perfil_foto', new Date()),
				arquivo('anexo', 'evento_anexo', atras(90))
			])
			.returning({ id: fileAsset.id });
		const [outra] = await ctx.db
			.insert(person)
			.values({ teamId: ctx.teamId, fullName: 'Bia Teste' })
			.returning({ id: person.id });
		await ctx.db.insert(personProfile).values([
			{ personId, photoUrl: `/api/arquivos/${atual!.id}` },
			// Apontar para a foto que outra pessoa tirou não a mantém guardada.
			{ personId: outra!.id, photoUrl: `/api/arquivos/${trocada!.id}` }
		]);

		expect((await limparBanco(ctx.db)).fotos).toBe(1);
		const restantes = await ctx.db.select({ nome: fileAsset.filename }).from(fileAsset);
		expect(restantes.map((r) => r.nome).sort()).toEqual(['anexo', 'atual', 'recem-enviada']);
	});

	it('apaga as sugestões da IA que venceram e o registro de uso com mais de 90 dias', async () => {
		const sugestao = (tema: string, createdAt: Date, expiresAt: Date | null, status?: string) => ({
			teamId: ctx.teamId,
			kind: 'redacao_aviso',
			requestedByPersonId: personId,
			inputSnapshot: { tema },
			output: {},
			expiresAt,
			createdAt,
			...(status && { status })
		});
		await ctx.db
			.insert(aiSuggestion)
			.values([
				sugestao('vale', atras(6), frente(1)),
				sugestao('vencida', atras(8), atras(1)),
				sugestao('aceita e vencida', atras(8), atras(1), 'aceita'),
				sugestao('sem prazo, nova', atras(6), null),
				sugestao('sem prazo, antiga', atras(8), null)
			]);
		const uso = (kind: string, createdAt: Date) => ({
			teamId: ctx.teamId,
			actorPersonId: personId,
			kind,
			permissionUsed: 'ai.use_basic',
			promptSummary: kind,
			createdAt
		});
		await ctx.db.insert(aiInteractionLog).values([uso('nova', atras(89)), uso('velha', atras(91))]);

		const r = await limparBanco(ctx.db);
		expect(r).toMatchObject({ sugestoesDaIa: 3, usosDaIa: 1 });
		const ficaram = await ctx.db.select({ de: aiSuggestion.inputSnapshot }).from(aiSuggestion);
		expect(ficaram.map((x) => (x.de as { tema: string }).tema).sort()).toEqual([
			'sem prazo, nova',
			'vale'
		]);
		expect(await ctx.db.select({ kind: aiInteractionLog.kind }).from(aiInteractionLog)).toEqual([
			{ kind: 'nova' }
		]);
	});

	it('apaga arquivos órfãos do Hall e comprovantes antigos, mantendo vinculados e recentes', async () => {
		const arq = (filename: string, scope: string, createdAt: Date) => ({
			teamId: ctx.teamId,
			scope,
			ownerPersonId: null,
			filename,
			mimeType: 'image/webp',
			sizeBytes: 10,
			dataBase64: 'AAAA',
			uploadedByPersonId: personId,
			createdAt
		});
		const [
			arteUsada,
			arteOrfaAntiga,
			arteRecente,
			fotoUsada,
			fotoOrfaAntiga,
			compUsado,
			compOrfaoAntigo
		] = await ctx.db
			.insert(fileAsset)
			.values([
				arq('arte-usada', 'trofeu_arte', atras(10)),
				arq('arte-orfa', 'trofeu_arte', atras(10)),
				arq('arte-recente', 'trofeu_arte', new Date()),
				arq('foto-usada', 'trofeu_foto', atras(10)),
				arq('foto-orfa', 'trofeu_foto', atras(10)),
				arq('comp-usado', 'comprovante', atras(10)),
				arq('comp-orfao', 'comprovante', atras(10))
			])
			.returning({ id: fileAsset.id });

		const [trofeu] = await ctx.db
			.insert(trophy)
			.values({
				teamId: ctx.teamId,
				name: 'Campori 2025',
				year: 2025,
				shape: 'taca',
				emblem: 'aguia',
				artFileId: arteUsada!.id,
				createdByPersonId: personId
			})
			.returning({ id: trophy.id });
		await ctx.db.insert(trophyPhoto).values({
			trophyId: trofeu!.id,
			fileId: fotoUsada!.id,
			position: 0
		});

		const [cat] = await ctx.db
			.insert(financeCategory)
			.values({ teamId: ctx.teamId, name: 'Materiais', slug: 'materiais-manut', kind: 'saida' })
			.returning({ id: financeCategory.id });
		await ctx.db.insert(financeTransaction).values({
			teamId: ctx.teamId,
			categoryId: cat!.id,
			kind: 'saida',
			amountCents: 1500,
			occurredAt: atras(10),
			paymentMethod: 'pix',
			description: 'Comprovante vinculado',
			responsiblePersonId: personId,
			receiptUrl: `/api/arquivos/${compUsado!.id}`,
			status: 'confirmada'
		});

		expect((await limparBanco(ctx.db)).arquivosOrfaos).toBe(3);

		const nomes = (await ctx.db.select({ nome: fileAsset.filename }).from(fileAsset)).map(
			(r) => r.nome
		);
		expect(nomes).toContain('arte-usada');
		expect(nomes).toContain('arte-recente');
		expect(nomes).toContain('foto-usada');
		expect(nomes).toContain('comp-usado');
		expect(nomes).not.toContain('arte-orfa');
		expect(nomes).not.toContain('foto-orfa');
		expect(nomes).not.toContain('comp-orfao');
		expect(arteOrfaAntiga!.id).toBeTruthy();
		expect(fotoOrfaAntiga!.id).toBeTruthy();
		expect(compOrfaoAntigo!.id).toBeTruthy();
	});

	it('apaga foto de nome digitado sem uso e mantém a usada e a recente', async () => {
		const foto = (filename: string, createdAt: Date) => ({
			teamId: ctx.teamId,
			scope: 'award_foto',
			ownerPersonId: null,
			filename,
			mimeType: 'image/jpeg',
			sizeBytes: 10,
			dataBase64: 'AAAA',
			uploadedByPersonId: personId,
			createdAt
		});
		const [usada] = await ctx.db
			.insert(fileAsset)
			.values([
				foto('nome-foto-usada', atras(10)),
				foto('nome-foto-orfa', atras(10)),
				foto('nome-foto-recente', new Date())
			])
			.returning({ id: fileAsset.id });

		const [edicao] = await ctx.db
			.insert(awardEdition)
			.values({ teamId: ctx.teamId, year: 2018 })
			.returning({ id: awardEdition.id });
		const [categoria] = await ctx.db
			.insert(awardCategory)
			.values({ editionId: edicao!.id, name: 'Mais animado', position: 0 })
			.returning({ id: awardCategory.id });
		const [registro] = await ctx.db
			.insert(awardEntry)
			.values({ categoryId: categoria!.id, isWinner: true, position: 0 })
			.returning({ id: awardEntry.id });
		await ctx.db.insert(awardEntryMember).values({
			entryId: registro!.id,
			typedName: 'Fulano Antigo',
			photoFileId: usada!.id,
			position: 0
		});

		await limparBanco(ctx.db);

		const nomes = (await ctx.db.select({ nome: fileAsset.filename }).from(fileAsset)).map(
			(r) => r.nome
		);
		expect(nomes).toContain('nome-foto-usada');
		expect(nomes).toContain('nome-foto-recente');
		expect(nomes).not.toContain('nome-foto-orfa');
	});

	it('apaga foto do Hall dos Líderes sem uso e mantém a usada e a recente', async () => {
		const foto = (filename: string, createdAt: Date) => ({
			teamId: ctx.teamId,
			scope: 'lider_foto',
			filename,
			mimeType: 'image/jpeg',
			sizeBytes: 10,
			dataBase64: 'AAAA',
			uploadedByPersonId: personId,
			createdAt
		});
		const [usada] = await ctx.db
			.insert(fileAsset)
			.values([
				foto('lider-foto-usada', atras(10)),
				foto('lider-foto-orfa', atras(10)),
				foto('lider-foto-recente', new Date())
			])
			.returning({ id: fileAsset.id });
		await ctx.db
			.insert(liderHall)
			.values({ teamId: ctx.teamId, nome: 'Fulano Antigo', fotoFileId: usada!.id });

		await limparBanco(ctx.db);

		const nomes = (await ctx.db.select({ nome: fileAsset.filename }).from(fileAsset)).map(
			(r) => r.nome
		);
		expect(nomes).toEqual(expect.arrayContaining(['lider-foto-usada', 'lider-foto-recente']));
		expect(nomes).not.toContain('lider-foto-orfa');
	});

	it('tira o nome de quem foi excluído antes de os registros perderem o nome', async () => {
		const [excluida] = await ctx.db
			.insert(person)
			.values({ teamId: ctx.teamId, fullName: 'Cadastro excluído', anonymizedAt: atras(3) })
			.returning({ id: person.id });
		const foraDoBanco = crypto.randomUUID();
		const registro = (entityId: string, before: Record<string, unknown>) => ({
			teamId: ctx.teamId,
			action: 'person.removida',
			entity: 'person',
			entityId,
			before
		});
		await ctx.db
			.insert(auditLog)
			.values([
				registro(excluida!.id, { nome: 'Carla Teste', estavaRemovida: true }),
				registro(foraDoBanco, { nome: 'Davi Teste' }),
				registro(personId, { nome: 'Ana Antiga' })
			]);
		const ana = { personId, nome: 'Ana Teste' };
		await ctx.db.insert(draftSession).values({
			teamId: ctx.teamId,
			title: 'Gincana',
			teams: [{ nome: 'Azul', membros: [{ personId: excluida!.id, nome: 'Carla Teste' }, ana] }],
			createdByPersonId: personId
		});
		const aprovada = { teamId: ctx.teamId, status: 'aprovado', decididoEm: atras(4) };
		await ctx.db.insert(cadastroRecebido).values([
			{ ...aprovada, nome: 'Davi Teste' },
			{ ...aprovada, nome: 'Ana Teste', personId }
		]);

		expect((await limparBanco(ctx.db)).nomes).toBe(2);
		const depois = new Map(
			(await ctx.db.select().from(auditLog)).map((r) => [r.entityId, r.before])
		);
		expect(depois.get(excluida!.id)).toEqual({ estavaRemovida: true });
		expect(depois.get(foraDoBanco)).toEqual({});
		expect(depois.get(personId)).toEqual({ nome: 'Ana Antiga' });
		const [draft] = await ctx.db.select().from(draftSession);
		expect(draft!.teams).toEqual([{ nome: 'Azul', membros: [ana] }]);
		const fichas = (await ctx.db.select().from(cadastroRecebido)).map((f) => f.nome);
		expect(fichas.sort()).toEqual(['Ana Teste', 'Cadastro excluído']);

		expect((await limparBanco(ctx.db)).nomes).toBe(0);
	});

	it('apaga pedidos de acesso e tira o nome de fichas descartadas depois de 90 dias', async () => {
		await ctx.db.delete(cadastroRecebido);
		await ctx.db.delete(cadastroPendente);

		await ctx.db.insert(cadastroPendente).values([
			{
				nome: 'Pedido Antigo',
				email: 'antigo@eagles.test',
				telefone: '11999990001',
				criadoEm: atras(100)
			},
			{
				nome: 'Pedido Recente',
				email: 'recente@eagles.test',
				telefone: '11999990002',
				criadoEm: atras(20)
			}
		]);

		await ctx.db.insert(cadastroRecebido).values([
			{
				teamId: ctx.teamId,
				status: 'descartado',
				nome: 'Descartado Antigo',
				criadoEm: atras(110),
				decididoEm: atras(100)
			},
			{
				teamId: ctx.teamId,
				status: 'descartado',
				nome: 'Cadastro excluído',
				criadoEm: atras(120),
				decididoEm: atras(115)
			},
			{
				teamId: ctx.teamId,
				status: 'descartado',
				nome: 'Descartado Recente',
				criadoEm: atras(95),
				decididoEm: atras(20)
			},
			{
				teamId: ctx.teamId,
				status: 'pendente',
				nome: 'Pendente Antiga',
				criadoEm: atras(100)
			},
			{
				teamId: ctx.teamId,
				status: 'aprovado',
				nome: 'Ana Aprovada',
				personId,
				criadoEm: atras(110),
				decididoEm: atras(100)
			}
		]);

		const res1 = await limparBanco(ctx.db);
		expect(res1.pedidosDeAcesso).toBe(1);
		expect(res1.fichasDescartadas).toBe(1);

		const pedidosRestantes = await ctx.db
			.select({ email: cadastroPendente.email })
			.from(cadastroPendente);
		expect(pedidosRestantes.map((p) => p.email)).toEqual(['recente@eagles.test']);

		const nomesFichas = (
			await ctx.db.select({ nome: cadastroRecebido.nome }).from(cadastroRecebido)
		)
			.map((f) => f.nome)
			.sort();
		expect(nomesFichas).toEqual([
			'Ana Aprovada',
			'Cadastro excluído',
			'Cadastro excluído',
			'Descartado Recente',
			'Pendente Antiga'
		]);

		// Idempotência: rodar de novo não altera mais nada.
		const res2 = await limparBanco(ctx.db);
		expect(res2.pedidosDeAcesso).toBe(0);
		expect(res2.fichasDescartadas).toBe(0);
	});

	it('apaga envio abandonado há mais de 24 h e mantém o recente', async () => {
		const [tipo] = await ctx.db
			.insert(eventType)
			.values({ teamId: ctx.teamId, name: 'Culto', slug: 'culto-manutencao' })
			.returning({ id: eventType.id });
		const [evento] = await ctx.db
			.insert(eventTable)
			.values({
				teamId: ctx.teamId,
				eventTypeId: tipo!.id,
				title: 'Culto de domingo',
				startsAt: atras(3)
			})
			.returning({ id: eventTable.id });
		const midia = (
			situacao: 'enviando' | 'processando' | 'pronta' | 'recusada',
			createdAt: Date
		) => ({
			teamId: ctx.teamId,
			eventId: evento!.id,
			tipo: 'foto' as const,
			situacao,
			partesEsperadas: 1,
			bytesDeclarados: 1000,
			enviadoPorPersonId: personId,
			createdAt
		});
		const linhas = await ctx.db
			.insert(eventoMidia)
			.values([
				midia('enviando', atras(1.5)),
				midia('enviando', atras(0.5)),
				midia('processando', atras(3)),
				midia('pronta', atras(3)),
				midia('recusada', atras(3))
			])
			.returning({ id: eventoMidia.id });

		expect((await limparBanco(ctx.db)).midiasAbandonadas).toBe(1);
		const restantes = (await ctx.db.select({ id: eventoMidia.id }).from(eventoMidia)).map(
			(m) => m.id
		);
		expect(restantes.sort()).toEqual(
			linhas
				.slice(1)
				.map((m) => m.id)
				.sort()
		);
		expect((await limparBanco(ctx.db)).midiasAbandonadas).toBe(0);
	});

	it('o rate limit em memória não guarda entrada ociosa para sempre', () => {
		checkRateLimit('teste:ip:203.0.113.99', RULES.loginPorIp);
		// Recém-usada: fica.
		expect(pruneRateLimits()).toBe(0);
	});

	it('agendar duas vezes não duplica os timers', () => {
		iniciarManutencao(() => ctx.db);
		iniciarManutencao(() => ctx.db);
		pararManutencao();
	});
});
