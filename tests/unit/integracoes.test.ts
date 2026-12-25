import { describe, expect, it, vi } from 'vitest';
import {
	criptografarSegredo,
	descriptografarSegredo,
	mascararSegredo,
	validarUrlIntegracao
} from '../../src/lib/server/segredos';
import {
	gerarRespostaLlm,
	listarModelosIa,
	normalizarBaseGemini,
	normalizarBaseOpenAiCompativel,
	testarConexaoIa,
	type ConfigProvedor
} from '../../src/lib/server/ia/provedor';
import { NomesEscondidos } from '../../src/lib/server/ia/pseudonimos';
import { redigirAvisoComLlm, resumirAtaComLlm } from '../../src/lib/server/ia/redacao';
import {
	listarGruposWhatsapp,
	mascararDestinoWhatsapp,
	normalizarDestinoWhatsapp,
	obterQrCodeWhatsapp,
	verificarConexaoWhatsapp
} from '../../src/lib/server/whatsapp/servico';
import {
	salvarConfigWhatsappSchema,
	testarConfigWhatsappSchema,
	type ConfigWhatsapp
} from '../../src/lib/server/whatsapp/config';

describe('segredos (AES-256-GCM e validação de URL)', () => {
	it('cifra e decifra segredos com IV aleatório por chamada e rejeita adulteração', () => {
		const original = 'sk-teste-super-secreto-9876';
		const c1 = criptografarSegredo(original);
		const c2 = criptografarSegredo(original);

		expect(c1.startsWith('enc:v1:')).toBe(true);
		expect(c1).not.toBe(c2);
		expect(c1).not.toContain(original);
		expect(descriptografarSegredo(c1)).toBe(original);
		expect(descriptografarSegredo(c2)).toBe(original);

		// Adultera o ciphertext: autenticação GCM deve falhar.
		const adulterado = `${c1.slice(0, -4)}AAAA`;
		expect(descriptografarSegredo(adulterado)).toBeNull();
		expect(descriptografarSegredo('texto-sem-prefixo')).toBeNull();
	});

	it('mascara chaves mantendo apenas os últimos 4 caracteres', () => {
		expect(mascararSegredo('AIzaSyABC123456789')).toBe('••••6789');
		expect(mascararSegredo('curto')).toBe('••••••');
		expect(mascararSegredo('')).toBeNull();
	});

	it('bloqueia SSRF de metadados/esquemas perigosos e permite serviços internos legítimos', () => {
		expect(validarUrlIntegracao('https://api.openai.com/v1').ok).toBe(true);
		expect(validarUrlIntegracao('http://ollama:11434').ok).toBe(true);
		expect(validarUrlIntegracao('http://evolution:8080/').ok).toBe(true);

		expect(validarUrlIntegracao('http://169.254.169.254/latest/meta-data').ok).toBe(false);
		expect(validarUrlIntegracao('http://metadata.google.internal').ok).toBe(false);
		expect(validarUrlIntegracao('http://0.0.0.0:3000').ok).toBe(false);
		expect(validarUrlIntegracao('file:///etc/passwd').ok).toBe(false);
		expect(validarUrlIntegracao('https://user:pass@api.exemplo.com').ok).toBe(false);
		expect(validarUrlIntegracao('http://api.exemplo.com', { exigirHttps: true }).ok).toBe(false);
	});
});

describe('IA multi-provedor (Gemini, OpenAI, Anthropic, Groq, OpenRouter, Ollama)', () => {
	it('chama Google Gemini enviando a chave no header x-goog-api-key (nunca na URL)', async () => {
		const fetchMock = vi.fn(
			async () =>
				new Response(
					JSON.stringify({
						candidates: [{ content: { parts: [{ text: 'Olá do Gemini!' }] } }],
						usageMetadata: { totalTokenCount: 25 }
					}),
					{ status: 200, headers: { 'Content-Type': 'application/json' } }
				)
		);

		const cfg: ConfigProvedor = {
			IA_PROVEDOR: 'gemini',
			IA_MODELO: 'gemini-2.5-flash',
			IA_ESFORCO: 'medium',
			IA_TIMEOUT_MS: 10_000,
			apiKey: 'AIzaSyTESTKEY9999',
			ativo: true
		};

		const res = await gerarRespostaLlm({
			system: 'Sistema',
			user: 'Oi',
			config: cfg,
			fetchImpl: fetchMock as unknown as typeof fetch
		});

		expect(res.ok).toBe(true);
		if (res.ok) {
			expect(res.texto).toBe('Olá do Gemini!');
			expect(res.tokens).toBe(25);
		}

		const [urlChamada, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
		expect(urlChamada).toContain('/v1beta/models/gemini-2.5-flash:generateContent');
		expect(urlChamada).not.toContain('AIzaSyTESTKEY9999');
		expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('AIzaSyTESTKEY9999');
	});

	it('chama o Ollama pela rota própria dele, sem exigir API key', async () => {
		const fetchMock = vi.fn(
			async () =>
				new Response(
					JSON.stringify({
						model: 'llama3.2',
						message: { role: 'assistant', content: 'Resposta local do Ollama' },
						done: true,
						done_reason: 'stop'
					}),
					{ status: 200, headers: { 'Content-Type': 'application/x-ndjson' } }
				)
		);

		const cfg: ConfigProvedor = {
			IA_PROVEDOR: 'ollama',
			IA_MODELO: 'llama3.2',
			IA_ESFORCO: 'medium',
			IA_TIMEOUT_MS: 10_000,
			baseUrl: 'http://ollama:11434',
			apiKey: null,
			ativo: true
		};

		const res = await testarConexaoIa(cfg, fetchMock as unknown as typeof fetch);
		expect(res.ok).toBe(true);
		expect(res.resposta).toContain('Resposta local do Ollama');

		const [urlChamada, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
		expect(urlChamada).toBe('http://ollama:11434/api/chat');
		expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
	});

	it('chama o OpenRouter sem dizer quem somos, só em quem não guarda, e lê o aviso e a ata', async () => {
		const fetchAviso = vi.fn(
			async () =>
				new Response(
					JSON.stringify({
						model: 'google/gemini-2.5-flash',
						choices: [
							{
								message: {
									content:
										'```json\n{"tituloSugerido":"Retiro Eagles","textoApp":"Nosso retiro será sábado.","textoWhatsapp":"*Retiro Eagles*\\nNosso retiro será sábado."}\n```'
								}
							}
						],
						usage: { total_tokens: 40 }
					}),
					{ status: 200 }
				)
		);

		const cfg: ConfigProvedor = {
			IA_PROVEDOR: 'openrouter',
			IA_MODELO: 'google/gemini-2.5-flash',
			IA_ESFORCO: 'medium',
			IA_TIMEOUT_MS: 10_000,
			baseUrl: 'https://openrouter.ai/api/v1',
			apiKey: 'sk-or-v1-test',
			ativo: true
		};

		const aviso = await redigirAvisoComLlm(
			{ tema: 'Retiro', detalhes: 'Sábado 8h no sítio', tom: 'acolhedor' },
			{
				config: cfg,
				nomes: new NomesEscondidos([]),
				fetchImpl: fetchAviso as unknown as typeof fetch
			}
		);
		expect(aviso.ok).toBe(true);
		if (aviso.ok) {
			expect(aviso.resultado.tituloSugerido).toBe('Retiro Eagles');
			expect(aviso.resultado.textoWhatsapp).toContain('*Retiro Eagles*');
		}
		const [, init] = fetchAviso.mock.calls[0] as unknown as [string, RequestInit];
		expect(Object.keys(init.headers as object).sort()).toEqual(['Authorization', 'Content-Type']);
		expect(JSON.parse(String(init.body)).provider).toEqual({ data_collection: 'deny' });

		const fetchAta = vi.fn(
			async () =>
				new Response(
					JSON.stringify({
						choices: [
							{
								message: {
									content: JSON.stringify({
										resumo: 'Reunião definiu a data do retiro.',
										decisoes: ['Retiro confirmado para sábado'],
										tarefas: [{ descricao: 'Reservar transporte', responsavelSugerido: 'Lucas' }]
									})
								}
							}
						]
					}),
					{ status: 200 }
				)
		);

		const ata = await resumirAtaComLlm('Decidimos fazer o retiro sábado. Lucas reserva ônibus.', {
			config: cfg,
			nomes: new NomesEscondidos([]),
			fetchImpl: fetchAta as unknown as typeof fetch
		});
		expect(ata.ok).toBe(true);
		if (ata.ok) {
			expect(ata.resultado.decisoes).toEqual(['Retiro confirmado para sábado']);
			expect(ata.resultado.tarefas[0]?.responsavelSugerido).toBe('Lucas');
		}
	});

	it('pede à OpenAI para não guardar, e só manda o pedido a quem o entende', async () => {
		const corpoEnviadoA = async (IA_PROVEDOR: ConfigProvedor['IA_PROVEDOR'], baseUrl: string) => {
			const fetchImpl = vi.fn(
				async () =>
					new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), {
						status: 200
					})
			);
			const config: ConfigProvedor = {
				IA_PROVEDOR,
				IA_MODELO: 'modelo',
				IA_ESFORCO: 'medium',
				IA_TIMEOUT_MS: 10_000,
				baseUrl,
				apiKey: 'chave',
				ativo: true
			};
			await gerarRespostaLlm({
				system: 's',
				user: 'u',
				config,
				fetchImpl: fetchImpl as unknown as typeof fetch
			});
			const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
			return JSON.parse(String(init.body));
		};
		expect(await corpoEnviadoA('openai', 'https://api.openai.com/v1')).toMatchObject({
			store: false
		});
		for (const [provedor, url] of [
			['groq', 'https://api.groq.com/openai/v1'],
			['openai_compat', 'https://ia.exemplo.org/v1']
		] as const) {
			const corpo = await corpoEnviadoA(provedor, url);
			expect(corpo).not.toHaveProperty('store');
			expect(corpo).not.toHaveProperty('provider');
		}
	});

	it('chama Anthropic e Groq e devolve ok=false sem lançar em HTTP 500', async () => {
		const fetchOkAnthropic = vi.fn(
			async () =>
				new Response(
					JSON.stringify({
						model: 'claude-sonnet-4-5',
						content: [{ type: 'text', text: 'OK Claude' }],
						usage: { input_tokens: 5, output_tokens: 3 }
					}),
					{ status: 200 }
				)
		);

		const resAnthropic = await gerarRespostaLlm({
			system: 'sys',
			user: 'hi',
			config: {
				IA_PROVEDOR: 'anthropic',
				IA_MODELO: 'claude-sonnet-4-5',
				IA_ESFORCO: 'medium',
				IA_TIMEOUT_MS: 10_000,
				apiKey: 'sk-ant-test',
				ativo: true
			},
			fetchImpl: fetchOkAnthropic as unknown as typeof fetch
		});
		expect(resAnthropic.ok).toBe(true);

		const fetchErroGroq = vi.fn(
			async () =>
				new Response(
					JSON.stringify({
						error: { message: 'The model llama-antigo does not exist' }
					}),
					{ status: 404 }
				)
		);
		const resGroq = await gerarRespostaLlm({
			system: 'sys',
			user: 'hi',
			config: {
				IA_PROVEDOR: 'groq',
				IA_MODELO: 'llama-antigo',
				IA_ESFORCO: 'medium',
				IA_TIMEOUT_MS: 10_000,
				apiKey: 'gsk_test',
				ativo: true
			},
			fetchImpl: fetchErroGroq as unknown as typeof fetch
		});
		expect(resGroq.ok).toBe(false);
		if (!resGroq.ok) {
			expect(resGroq.detalhe).toContain('The model llama-antigo does not exist');
		}
	});

	it('normaliza URLs base parciais/duplicadas para Gemini, Groq, OpenAI e OpenRouter', () => {
		expect(normalizarBaseGemini('https://generativelanguage.googleapis.com/v1beta/')).toBe(
			'https://generativelanguage.googleapis.com'
		);
		expect(normalizarBaseGemini('https://generativelanguage.googleapis.com/v1beta/openai')).toBe(
			'https://generativelanguage.googleapis.com'
		);
		expect(normalizarBaseOpenAiCompativel('groq', 'https://api.groq.com')).toBe(
			'https://api.groq.com/openai/v1'
		);
		expect(normalizarBaseOpenAiCompativel('groq', 'https://api.groq.com/openai/')).toBe(
			'https://api.groq.com/openai/v1'
		);
		expect(normalizarBaseOpenAiCompativel('openai', 'https://api.openai.com')).toBe(
			'https://api.openai.com/v1'
		);
		expect(normalizarBaseOpenAiCompativel('openrouter', 'https://openrouter.ai')).toBe(
			'https://openrouter.ai/api/v1'
		);
	});

	it('lista modelos ativos ao vivo no Gemini, Groq e Ollama filtrando áudio/embedding', async () => {
		const geminiLista = await listarModelosIa(
			{
				IA_PROVEDOR: 'gemini',
				IA_MODELO: 'gemini-flash-latest',
				IA_ESFORCO: 'medium',
				IA_TIMEOUT_MS: 10_000,
				apiKey: 'AIzaSyTest',
				ativo: true
			},
			(async () =>
				new Response(
					JSON.stringify({
						models: [
							{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
							{ name: 'models/text-embedding-004', supportedGenerationMethods: ['embedContent'] },
							{
								name: 'models/gemini-flash-latest',
								supportedGenerationMethods: ['generateContent']
							}
						]
					}),
					{ status: 200 }
				)) as unknown as typeof fetch
		);
		expect(geminiLista.ok).toBe(true);
		expect(geminiLista.modelos).toEqual(['gemini-flash-latest', 'gemini-3.8-flash']);

		const groqLista = await listarModelosIa(
			{
				IA_PROVEDOR: 'groq',
				IA_MODELO: 'llama-3.3-70b-versatile',
				IA_ESFORCO: 'medium',
				IA_TIMEOUT_MS: 10_000,
				apiKey: 'gsk_test',
				ativo: true
			},
			(async () =>
				new Response(
					JSON.stringify({
						data: [
							{ id: 'llama-3.3-70b-versatile', active: true },
							{ id: 'whisper-large-v3', active: true },
							{ id: 'openai/gpt-oss-20b', active: true }
						]
					}),
					{ status: 200 }
				)) as unknown as typeof fetch
		);
		expect(groqLista.ok).toBe(true);
		expect(groqLista.modelos).toEqual(['llama-3.3-70b-versatile', 'openai/gpt-oss-20b']);
	});
});

describe('WhatsApp direto (normalização, mascaramento e diagnóstico)', () => {
	it('testar com parte da configuração não preenche o resto; salvar preenche', () => {
		const parte = { provedor: 'evolution', enviarAvisos: false };
		expect(testarConfigWhatsappSchema.parse(parte)).toEqual(parte);
		expect(salvarConfigWhatsappSchema.parse(parte)).toEqual({
			...parte,
			enviarLembretes: true,
			enviarConvitesESenha: true,
			enviarModelos: true
		});
	});

	it('normaliza números brasileiros e preserva JIDs de grupo', () => {
		expect(normalizarDestinoWhatsapp('(91) 98492-8535')).toEqual({
			ok: true,
			valor: '5591984928535',
			ehGrupo: false
		});
		expect(normalizarDestinoWhatsapp('+55 11 99999-0001')).toEqual({
			ok: true,
			valor: '5511999990001',
			ehGrupo: false
		});
		expect(normalizarDestinoWhatsapp('120363012345678901@g.us')).toEqual({
			ok: true,
			valor: '120363012345678901@g.us',
			ehGrupo: true
		});
		expect(normalizarDestinoWhatsapp('12345').ok).toBe(false);
		expect(mascararDestinoWhatsapp('5591984928535')).toBe('••• 8535');
	});

	it('verifica status, gera QR Code e lista grupos na Evolution API', async () => {
		const cfg: ConfigWhatsapp = {
			provedor: 'evolution',
			baseUrl: 'http://evolution:8080',
			instancia: 'eagles',
			phoneNumberId: null,
			apiKey: 'evo-key-123',
			grupoGeralJid: null,
			gruposPorSubgrupo: {},
			enviarLembretes: true,
			enviarAvisos: true,
			enviarConvitesESenha: true,
			enviarModelos: true,
			ativo: true
		};

		const status = await verificarConexaoWhatsapp(
			cfg,
			(async () =>
				new Response(JSON.stringify({ instance: { state: 'open' } }), {
					status: 200
				})) as unknown as typeof fetch
		);
		expect(status.ok).toBe(true);
		expect(status.conectado).toBe(true);

		const qr = await obterQrCodeWhatsapp(
			cfg,
			(async () =>
				new Response(JSON.stringify({ base64: 'AAAABBBB', pairingCode: '1234-5678' }), {
					status: 200
				})) as unknown as typeof fetch
		);
		expect(qr.ok).toBe(true);
		expect(qr.qrBase64).toBe('data:image/png;base64,AAAABBBB');
		expect(qr.pairingCode).toBe('1234-5678');

		const grupos = await listarGruposWhatsapp(
			cfg,
			(async () =>
				new Response(
					JSON.stringify([
						{ id: '12036301@g.us', subject: 'Eagles Geral', size: 42 },
						{ id: '12036302@g.us', subject: 'PG Alfa', size: 12 }
					]),
					{ status: 200 }
				)) as unknown as typeof fetch
		);
		expect(grupos.ok).toBe(true);
		expect(grupos.grupos.map((g) => g.nome)).toEqual(['Eagles Geral', 'PG Alfa']);
	});
});
