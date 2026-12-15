/**
 * API de áudios personalizados do Eagles Awards: upload validado por magic bytes
 * (`award_audio`), CRUD protegido por `hall.manage`, troca segura de slots padrão,
 * vínculo em categorias da premiação, bloqueio de remoção direta do arquivo (409)
 * e reversão automática das categorias para `fanfarra` ao apagar o áudio.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { auditLog, fileAsset } from '../../src/lib/server/db/schema';
import { apagarArquivosOrfaos } from '../../src/lib/server/arquivos/fotos';
import { chaveAudioCustom } from '../../src/lib/shared/hall/aguias-awards';
import { anoAtual } from '../../src/lib/shared/hall/regras';
import * as arquivosRoute from '../../src/routes/api/arquivos/+server';
import * as arquivoRoute from '../../src/routes/api/arquivos/[id]/+server';
import * as audiosRoute from '../../src/routes/api/hall/audios/+server';
import * as audioRoute from '../../src/routes/api/hall/audios/[id]/+server';
import * as edicoesRoute from '../../src/routes/api/hall/premiacoes/+server';
import * as edicaoRoute from '../../src/routes/api/hall/premiacoes/[ano]/+server';
import { montarCenarioHall, type CenarioHall } from './helpers/hall';

let c: CenarioHall;

beforeAll(async () => {
	c = await montarCenarioHall();
});

afterAll(async () => {
	await c.fechar();
});

/** MP3 mínimo válido (cabeçalho ID3v2.3). */
const MP3_VALIDO = Buffer.from([
	0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xff, 0xfb, 0x90, 0x64
]);
/** WAV mínimo válido (RIFF + WAVE). */
const WAV_VALIDO = Buffer.from('RIFF\x24\x00\x00\x00WAVEfmt \x10\x00\x00\x00', 'binary');

async function enviarAudio(token: string, bytes = MP3_VALIDO, filename = 'aplausos.mp3') {
	const r = await c.chamar(arquivosRoute, 'POST', '/api/arquivos', token, {
		scope: 'award_audio',
		filename,
		dataBase64: bytes.toString('base64')
	});
	return { status: r.status, corpo: r.corpo, id: r.corpo.arquivo?.id as string | undefined };
}

describe('API de áudios personalizados do Eagles Awards', () => {
	it('membro e visitante não sobem, não listam nem gerenciam áudios (403)', async () => {
		for (const token of [c.tokens.membro, c.tokens.visitante]) {
			expect((await enviarAudio(token)).status).toBe(403);
			expect((await c.chamar(audiosRoute, 'GET', '/api/hall/audios', token)).status).toBe(403);
			expect(
				(
					await c.chamar(audiosRoute, 'POST', '/api/hall/audios', token, {
						arquivoId: '11111111-1111-4111-8111-111111111111',
						nome: 'Teste',
						tipo: 'aplausos',
						padraoDe: null
					})
				).status
			).toBe(403);
		}
	});

	it('recusa arquivo não-áudio no escopo award_audio e recusa áudio em trofeu_foto', async () => {
		const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
		const rPdf = await enviarAudio(c.tokens.conselheira, pdf, 'falso.mp3');
		expect(rPdf.status).toBe(400);
		expect(rPdf.corpo.erro).toBe(
			'Áudio do Eagles Awards aceita apenas MP3, WAV, OGG, M4A ou WebM.'
		);

		const rTrofeu = await c.chamar(arquivosRoute, 'POST', '/api/arquivos', c.tokens.conselheira, {
			scope: 'trofeu_foto',
			filename: 'som.mp3',
			dataBase64: MP3_VALIDO.toString('base64')
		});
		expect(rTrofeu.status).toBe(400);
		expect(rTrofeu.corpo.erro).toBe('O Hall da Fama aceita apenas imagens JPEG, PNG ou WebP.');
	});

	it('cria, lista, baixa, edita, transfere slot padrão e audita corretamente', async () => {
		const arqA = await enviarAudio(c.tokens.lider, MP3_VALIDO, 'tambores.mp3');
		expect(arqA.status).toBe(201);

		// Membro não baixa award_audio; líder e conselheira baixam.
		expect(
			(
				await c.chamar(
					arquivoRoute,
					'GET',
					`/api/arquivos/${arqA.id}`,
					c.tokens.membro,
					undefined,
					{
						id: arqA.id!
					}
				)
			).status
		).toBe(403);
		expect(
			(
				await c.chamar(
					arquivoRoute,
					'GET',
					`/api/arquivos/${arqA.id}`,
					c.tokens.conselheira,
					undefined,
					{ id: arqA.id! }
				)
			).status
		).toBe(200);

		const criadoA = await c.chamar(audiosRoute, 'POST', '/api/hall/audios', c.tokens.lider, {
			arquivoId: arqA.id,
			nome: 'Tambores de suspense',
			tipo: 'tambores',
			padraoDe: 'suspense'
		});
		expect(criadoA.status).toBe(201);
		expect(criadoA.corpo.audio).toMatchObject({
			arquivoId: arqA.id,
			nome: 'Tambores de suspense',
			tipo: 'tambores',
			padraoDe: 'suspense',
			mimeType: 'audio/mpeg'
		});
		const idA = criadoA.corpo.audio.id as string;

		// Não aceita reutilizar o mesmo file_asset em outro áudio (409).
		const dup = await c.chamar(audiosRoute, 'POST', '/api/hall/audios', c.tokens.lider, {
			arquivoId: arqA.id,
			nome: 'Duplicado',
			tipo: 'reacao',
			padraoDe: null
		});
		expect(dup.status).toBe(409);

		// Não aceita imagem de troféu como áudio (400).
		const img = await c.enviarImagem(c.tokens.lider, 'trofeu_foto');
		const imgComoAudio = await c.chamar(audiosRoute, 'POST', '/api/hall/audios', c.tokens.lider, {
			arquivoId: img.id,
			nome: 'Imagem',
			tipo: 'reacao',
			padraoDe: null
		});
		expect(imgComoAudio.status).toBe(400);

		// Segundo áudio assume o mesmo slot `suspense` — o primeiro perde o slot sem erro de unicidade.
		const arqB = await enviarAudio(c.tokens.conselheira, WAV_VALIDO, 'suspense-novo.wav');
		expect(arqB.status).toBe(201);
		const criadoB = await c.chamar(audiosRoute, 'POST', '/api/hall/audios', c.tokens.conselheira, {
			arquivoId: arqB.id,
			nome: 'Suspense épico',
			tipo: 'suspense',
			padraoDe: 'suspense'
		});
		expect(criadoB.status).toBe(201);
		expect(criadoB.corpo.audio.mimeType).toBe('audio/wav');
		const idB = criadoB.corpo.audio.id as string;

		const lista = await c.chamar(audiosRoute, 'GET', '/api/hall/audios', c.tokens.lider);
		expect(lista.status).toBe(200);
		const porId = new Map<string, { padraoDe: string | null; nome: string }>(
			lista.corpo.audios.map((a: { id: string; padraoDe: string | null; nome: string }) => [
				a.id,
				a
			])
		);
		expect(porId.get(idA)?.padraoDe).toBeNull();
		expect(porId.get(idB)?.padraoDe).toBe('suspense');

		// Editar transfere o slot de volta para A e renomeia.
		const editado = await c.chamar(
			audioRoute,
			'PATCH',
			`/api/hall/audios/${idA}`,
			c.tokens.conselheira,
			{ nome: 'Tambores oficiais', tipo: 'suspense', padraoDe: 'suspense' },
			{ id: idA }
		);
		expect(editado.status).toBe(200);
		expect(editado.corpo.audio).toMatchObject({
			id: idA,
			nome: 'Tambores oficiais',
			tipo: 'suspense',
			padraoDe: 'suspense'
		});

		const acoesAudit = await c.ctx.db
			.select({ action: auditLog.action })
			.from(auditLog)
			.where(eq(auditLog.entity, 'award_audio'));
		expect(acoesAudit.map((a) => a.action)).toContain('hall.audio_criado');
		expect(acoesAudit.map((a) => a.action)).toContain('hall.audio_editado');
	});

	it('vincula áudio em categoria, bloqueia DELETE direto no arquivo e reverte para fanfarra ao apagar', async () => {
		const arq = await enviarAudio(c.tokens.lider, MP3_VALIDO, 'vitoria.mp3');
		expect(arq.status).toBe(201);
		const criado = await c.chamar(audiosRoute, 'POST', '/api/hall/audios', c.tokens.lider, {
			arquivoId: arq.id,
			nome: 'Vitória personalizada',
			tipo: 'fanfarra',
			padraoDe: null
		});
		expect(criado.status).toBe(201);
		const audioId = criado.corpo.audio.id as string;

		const ano = anoAtual() - 1;
		expect(
			(
				await c.chamar(edicoesRoute, 'POST', '/api/hall/premiacoes', c.tokens.lider, {
					ano,
					copiarAnterior: false
				})
			).status
		).toBe(201);

		// Rejeita custom:<uuid> inexistente
		const invalido = await c.chamar(
			edicaoRoute,
			'PUT',
			`/api/hall/premiacoes/${ano}`,
			c.tokens.lider,
			{
				revisao: 0,
				categorias: [
					{
						nome: 'Mais animada',
						efeitoSom: chaveAudioCustom('99999999-9999-4999-8999-999999999999'),
						registros: [
							{ nomeGrupo: null, venceu: true, membros: [{ pessoaId: c.pessoas.membro }] }
						]
					}
				]
			},
			{ ano: String(ano) }
		);
		expect(invalido.status).toBe(400);

		// Aceita custom:<audioId> existente
		const salvo = await c.chamar(
			edicaoRoute,
			'PUT',
			`/api/hall/premiacoes/${ano}`,
			c.tokens.lider,
			{
				revisao: 0,
				categorias: [
					{
						nome: 'Mais animada',
						efeitoSom: chaveAudioCustom(audioId),
						registros: [
							{ nomeGrupo: null, venceu: true, membros: [{ pessoaId: c.pessoas.membro }] }
						]
					}
				]
			},
			{ ano: String(ano) }
		);
		expect(salvo.status).toBe(200);

		const lidaAntes = await c.chamar(
			edicaoRoute,
			'GET',
			`/api/hall/premiacoes/${ano}`,
			c.tokens.lider,
			undefined,
			{ ano: String(ano) }
		);
		expect(lidaAntes.corpo.categorias[0].efeitoSom).toBe(chaveAudioCustom(audioId));

		// Bloqueia remoção direta do arquivo vinculado (409)
		const delArq = await c.chamar(
			arquivoRoute,
			'DELETE',
			`/api/arquivos/${arq.id}`,
			c.tokens.lider,
			undefined,
			{ id: arq.id! }
		);
		expect(delArq.status).toBe(409);

		// Apagar o áudio remove o file_asset e reverte a categoria para 'fanfarra'
		const delAudio = await c.chamar(
			audioRoute,
			'DELETE',
			`/api/hall/audios/${audioId}`,
			c.tokens.lider,
			undefined,
			{ id: audioId }
		);
		expect(delAudio.status).toBe(200);

		const [restante] = await c.ctx.db
			.select({ id: fileAsset.id })
			.from(fileAsset)
			.where(eq(fileAsset.id, arq.id!));
		expect(restante).toBeUndefined();

		const lidaDepois = await c.chamar(
			edicaoRoute,
			'GET',
			`/api/hall/premiacoes/${ano}`,
			c.tokens.lider,
			undefined,
			{ ano: String(ano) }
		);
		expect(lidaDepois.corpo.categorias[0].efeitoSom).toBe('fanfarra');
	});

	it('limpeza de órfãos remove award_audio solto e preserva o que está vinculado', async () => {
		const orfao = await enviarAudio(c.tokens.lider, MP3_VALIDO, 'orfao.mp3');
		const usado = await enviarAudio(c.tokens.lider, MP3_VALIDO, 'usado.mp3');
		expect(orfao.status).toBe(201);
		expect(usado.status).toBe(201);

		const criado = await c.chamar(audiosRoute, 'POST', '/api/hall/audios', c.tokens.lider, {
			arquivoId: usado.id,
			nome: 'Vinculado',
			tipo: 'aplausos',
			padraoDe: null
		});
		expect(criado.status).toBe(201);

		const antigo = new Date(Date.now() - 48 * 60 * 60 * 1000);
		await c.ctx.db.update(fileAsset).set({ createdAt: antigo }).where(eq(fileAsset.id, orfao.id!));
		await c.ctx.db.update(fileAsset).set({ createdAt: antigo }).where(eq(fileAsset.id, usado.id!));

		const apagados = await apagarArquivosOrfaos(
			c.ctx.db,
			new Date(Date.now() - 24 * 60 * 60 * 1000)
		);
		expect(apagados).toBeGreaterThanOrEqual(1);

		const [arqOrfao] = await c.ctx.db
			.select({ id: fileAsset.id })
			.from(fileAsset)
			.where(eq(fileAsset.id, orfao.id!));
		const [arqUsado] = await c.ctx.db
			.select({ id: fileAsset.id })
			.from(fileAsset)
			.where(eq(fileAsset.id, usado.id!));
		expect(arqOrfao).toBeUndefined();
		expect(arqUsado?.id).toBe(usado.id);
	});

	it('aceita trilha sonora acima de 3 MB (até 12 MB) e transfere slot padrão trilha', async () => {
		const trilha4mb = Buffer.alloc(3 * 1024 * 1024 + 4096);
		MP3_VALIDO.copy(trilha4mb, 0);

		const arqA = await enviarAudio(c.tokens.lider, trilha4mb, 'trilha-gala.mp3');
		expect(arqA.status).toBe(201);

		const criadaA = await c.chamar(audiosRoute, 'POST', '/api/hall/audios', c.tokens.lider, {
			arquivoId: arqA.id,
			nome: 'Tema Gala Eagles',
			tipo: 'trilha',
			padraoDe: 'trilha'
		});
		expect(criadaA.status).toBe(201);
		expect(criadaA.corpo.audio).toMatchObject({
			nome: 'Tema Gala Eagles',
			tipo: 'trilha',
			padraoDe: 'trilha'
		});

		const arqB = await enviarAudio(c.tokens.conselheira, MP3_VALIDO, 'trilha-star-wars.mp3');
		expect(arqB.status).toBe(201);
		const criadaB = await c.chamar(audiosRoute, 'POST', '/api/hall/audios', c.tokens.conselheira, {
			arquivoId: arqB.id,
			nome: 'Tema Galáxia',
			tipo: 'trilha',
			padraoDe: 'trilha'
		});
		expect(criadaB.status).toBe(201);

		const lista = await c.chamar(audiosRoute, 'GET', '/api/hall/audios', c.tokens.lider);
		const porId = new Map<string, { padraoDe: string | null; tipo: string }>(
			lista.corpo.audios.map((a: { id: string; padraoDe: string | null; tipo: string }) => [
				a.id,
				a
			])
		);
		expect(porId.get(criadaA.corpo.audio.id)).toMatchObject({ tipo: 'trilha', padraoDe: null });
		expect(porId.get(criadaB.corpo.audio.id)).toMatchObject({
			tipo: 'trilha',
			padraoDe: 'trilha'
		});
	});
});
