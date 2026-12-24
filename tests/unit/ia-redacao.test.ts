import { describe, expect, it } from 'vitest';
import type { EntradaTextoEvento } from '$server/ia/motor';
import type { ConfigProvedor } from '$server/ia/provedor';
import { NomesEscondidos } from '$server/ia/pseudonimos';
import { gerarTextoEventoComLlm, redigirAvisoComLlm, resumirAtaComLlm } from '$server/ia/redacao';

/**
 * Aviso, ata e texto de evento escritos com a IA. O que sai do servidor não leva nome de ninguém
 * nem o endereço do encontro, e o que volta traz os nomes como a pessoa escreveu (ADR 0003).
 */

const config: ConfigProvedor = {
	IA_PROVEDOR: 'openai_compat',
	IA_MODELO: 'modelo',
	IA_ESFORCO: 'medium',
	IA_TIMEOUT_MS: 10_000,
	baseUrl: 'https://ia.exemplo.org/v1',
	apiKey: 'x',
	ativo: true
};

const EQUIPE = [
	{ id: '1', nome: 'Fulano de Tal', nascimento: '1990-01-01' },
	{ id: '2', nome: 'Beltrana Rocha', nascimento: '1995-01-01' },
	{ id: '3', nome: 'Tomé Prado', nascimento: `${new Date().getFullYear() - 16}-01-01` }
];

/** Um provedor que responde o combinado e guarda tudo o que recebeu. */
function provedor(resposta: unknown) {
	const enviados: string[] = [];
	const fetchImpl = (async (_url: string, init: RequestInit) => {
		enviados.push(String(init.body));
		const content = typeof resposta === 'string' ? resposta : JSON.stringify(resposta);
		return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
	}) as unknown as typeof fetch;
	return { enviados, opcoes: { config, nomes: new NomesEscondidos(EQUIPE), fetchImpl } };
}

const SEM_NOMES = /fulano|tal\b|beltrana|rocha|tom[ée]|prado/i;

describe('ata', () => {
	const ATA =
		'Beltrana Rocha vai pedir três orçamentos de ônibus. Tomé cuida do lanche com o Fulano.';

	it('sai sem nomes e volta com os nomes como foram escritos', async () => {
		const { enviados, opcoes } = provedor({
			resumo: '[P2] pede orçamentos e [P3] cuida do lanche.',
			decisoes: ['O lanche fica com [P3] e [P1].'],
			tarefas: [
				{ descricao: 'Pedir três orçamentos de ônibus', responsavelSugerido: '[P2]' },
				{ descricao: 'Cuidar do lanche', responsavelSugerido: 'P3' },
				{ descricao: 'Reservar a chácara', responsavelSugerido: null }
			]
		});
		const r = await resumirAtaComLlm(ATA, opcoes);
		expect(enviados[0]).toContain('[P2] vai pedir três orçamentos de ônibus. [P3] cuida do lanche');
		expect(enviados[0]).not.toMatch(SEM_NOMES);
		expect(r).toMatchObject({
			ok: true,
			resultado: {
				resumo: 'Beltrana Rocha pede orçamentos e Tomé cuida do lanche.',
				decisoes: ['O lanche fica com Tomé e Fulano.'],
				tarefas: [
					{ descricao: 'Pedir três orçamentos de ônibus', responsavelSugerido: 'Beltrana Rocha' },
					{ descricao: 'Cuidar do lanche', responsavelSugerido: 'Tomé' },
					{ descricao: 'Reservar a chácara', responsavelSugerido: null }
				]
			}
		});
	});

	it('código inventado pelo modelo: vale o resumo do próprio app', async () => {
		const { opcoes } = provedor({
			resumo: '[P7] pede orçamentos.',
			decisoes: [],
			tarefas: []
		});
		expect(await resumirAtaComLlm(ATA, opcoes)).toEqual({ ok: false });
	});
});

describe('aviso', () => {
	it('tema e detalhes saem sem nomes', async () => {
		const { enviados, opcoes } = provedor({
			tituloSugerido: 'Aniversário da [P2]',
			textoApp: 'Sábado, 19h, tem festa da [P2].',
			textoWhatsapp: '*Festa da [P2]*\nSábado, 19h'
		});
		const r = await redigirAvisoComLlm(
			{
				tema: 'Aniversário da Beltrana',
				detalhes: 'Sábado, 19h. Avisar o Tomé.',
				tom: 'acolhedor',
				publico: 'amigos do Fulano'
			},
			opcoes
		);
		expect(enviados[0]).not.toMatch(SEM_NOMES);
		expect(r).toMatchObject({
			ok: true,
			resultado: {
				tituloSugerido: 'Aniversário da Beltrana',
				textoApp: 'Sábado, 19h, tem festa da Beltrana.',
				textoWhatsapp: '*Festa da Beltrana*\nSábado, 19h'
			}
		});
	});
});

describe('instruções', () => {
	const avisar = async (detalhes: string) => {
		const { enviados, opcoes } = provedor({
			tituloSugerido: 'Limpeza',
			textoApp: 'Limpeza no sábado.',
			textoWhatsapp: 'Limpeza no sábado.'
		});
		await redigirAvisoComLlm({ tema: 'Limpeza', detalhes, tom: 'objetivo' }, opcoes);
		return JSON.parse(enviados[0]!).messages[0].content as string;
	};

	it('só fala de códigos quando há algum, e cita os que foram: o modelo pequeno copia exemplo', async () => {
		expect(await avisar('Sábado, 9h.')).not.toMatch(/\[[PC]\d|código/);
		const comNomes = await avisar('Sábado, 9h, com a Beltrana e o Fulano. A Beltrana abre.');
		expect(comNomes.match(/\[[PC]\d+\]/g)).toEqual(['[P2]', '[P1]']);
	});

	it('diz o que é PG, para o modelo não inventar', async () => {
		expect(await avisar('Sábado, 9h.')).toContain('PG é Pequeno Grupo');
	});
});

describe('texto de evento', () => {
	const RODAPE = [
		'📅 Data: Sexta-feira, 18/12',
		'⏰ Horário: 19h',
		'📍 Local: Rua das Acácias, 100 - Centro (Casa do Fulano)',
		'🗺️ Mapa: https://maps.app.goo.gl/exemplo123'
	].join('\n');
	const CONVITE: EntradaTextoEvento = {
		tipo: 'convite',
		titulo: 'PG na casa do Fulano',
		ehPg: true,
		inicio: '2026-12-18T22:00:00.000Z',
		local: 'Rua das Acácias, 100 - Centro (Casa do Fulano)',
		localUrl: 'https://maps.app.goo.gl/exemplo123',
		descricao: 'A Beltrana leva o violão.',
		textoBase: `Vem, águia!\n${RODAPE}`,
		anteriores: [`Bora, time!\n${RODAPE}`],
		tom: 'animado',
		agora: new Date('2026-12-16T12:00:00.000Z')
	};

	it('o endereço, o mapa e os nomes não saem; o app escreve data, hora e lugar', async () => {
		const { enviados, opcoes } = provedor({ texto: 'Nesta sexta tem PG na casa do [P1]! 🦅' });
		const r = await gerarTextoEventoComLlm(CONVITE, opcoes);
		expect(enviados[0]).not.toMatch(SEM_NOMES);
		expect(enviados[0]).not.toMatch(/Acácias|goo\.gl|Horário/);
		expect(enviados[0]).toContain('Nesta sexta-feira');
		expect(enviados[0]).toContain('Vem, águia!');
		expect(enviados[0]).toContain('Bora, time!');
		expect(r).toMatchObject({
			ok: true,
			texto: `Nesta sexta tem PG na casa do Fulano! 🦅\n${RODAPE}`
		});
	});

	it('se o modelo escrever as linhas de dados, elas não aparecem duas vezes', async () => {
		const { opcoes } = provedor({
			texto: 'Vem com a gente!\n📅 Data: Sábado, 19/12\n📍 Local: Salão\nVejo você lá.'
		});
		const r = await gerarTextoEventoComLlm(CONVITE, opcoes);
		expect(r).toMatchObject({ ok: true, texto: `Vem com a gente!\nVejo você lá.\n${RODAPE}` });
	});

	it('descrição também sai sem endereço e sem nomes, e volta sem as linhas de dados', async () => {
		const { enviados, opcoes } = provedor({ texto: 'Uma noite leve, com o violão da [P2].' });
		const r = await gerarTextoEventoComLlm({ ...CONVITE, tipo: 'descricao' }, opcoes);
		expect(enviados[0]).not.toMatch(SEM_NOMES);
		expect(enviados[0]).not.toMatch(/Acácias|goo\.gl/);
		expect(r).toMatchObject({ ok: true, texto: 'Uma noite leve, com o violão da Beltrana.' });
	});

	it('texto igual a um anterior não serve', async () => {
		const { opcoes } = provedor({ texto: '  Bora,   TIME!  ' });
		expect(await gerarTextoEventoComLlm(CONVITE, opcoes)).toEqual({ ok: false });
	});
});
