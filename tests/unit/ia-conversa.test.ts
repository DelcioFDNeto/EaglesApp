/**
 * Chat do Assistente — peças puras: o que a rota aceita, quais assuntos a
 * mensagem pede, a numeração das pessoas por conversa e o texto que sai.
 */
import { describe, expect, it } from 'vitest';
import {
	assuntosDaConversa,
	codigosEnviados,
	esquemaConversa,
	instrucoesDoChat,
	montarTextoDaConversa,
	ordenarPorConversa
} from '../../src/lib/server/ia/conversa';

const C = '0b5c4c1e-7a51-4f43-9a40-3f7d3c2f9a10';
const pessoa = (texto: string) => ({ papel: 'pessoa' as const, texto });
const assistente = (texto: string) => ({ papel: 'assistente' as const, texto });

describe('chat do assistente', () => {
	it('esquema: aceita a conversa e recusa o que foge dos limites', () => {
		expect(esquemaConversa.safeParse({ conversa: C, mensagens: [pessoa('Oi!')] }).success).toBe(
			true
		);
		const erro = (b: unknown) => {
			const r = esquemaConversa.safeParse(b);
			return r.success ? null : r.error.issues[0]?.message;
		};
		expect(erro({ conversa: C, mensagens: [pessoa('oi')] })).toBe('Escreva a mensagem.');
		expect(erro({ conversa: C, mensagens: [pessoa('x'.repeat(501))] })).toBe(
			'Mensagem longa demais.'
		);
		expect(erro({ conversa: C, mensagens: [pessoa('Oi!'), assistente('Olá')] })).not.toBeNull();
		expect(erro({ conversa: C, mensagens: Array(13).fill(pessoa('Oi!')) })).not.toBeNull();
		expect(
			erro({ conversa: C, mensagens: [assistente('x'.repeat(20_001)), pessoa('Oi!')] })
		).not.toBeNull();
		expect(erro({ conversa: 'abc', mensagens: [pessoa('Oi!')] })).not.toBeNull();
		expect(erro({ conversa: C, mensagens: [pessoa('Oi!')], extra: 1 })).not.toBeNull();
	});

	it('assuntos: a nova mensagem junto com a anterior da pessoa', () => {
		expect(
			assuntosDaConversa([
				pessoa('Quando é o próximo PG?'),
				assistente('Sábado.'),
				pessoa('e o saldo?')
			])
		).toEqual(['agenda', 'financeiro']);
		expect(assuntosDaConversa([pessoa('Bom dia')])).toEqual([]);
	});

	it('ordem: fixa na mesma conversa, outra em conversa nova, sem perder ninguém', () => {
		const gente = Array.from({ length: 20 }, (_, i) => ({ id: `id-${i}` }));
		const a = ordenarPorConversa(gente, C).map((g) => g.id);
		expect(ordenarPorConversa(gente, C).map((g) => g.id)).toEqual(a);
		expect(
			ordenarPorConversa(gente, '9d2f0a6e-1111-4c2b-8d1e-5a6b7c8d9e0f').map((g) => g.id)
		).not.toEqual(a);
		expect([...a].sort()).toEqual(gente.map((g) => g.id).sort());
	});

	it('texto enviado: limpa, corta, neutraliza e separa os blocos', () => {
		const limpar = (t: string) => t.replace(/João/g, '[P1]');
		expect(
			montarTextoDaConversa({
				anteriores: [pessoa('Oi, sou o João'), assistente('Veja <b>isto</b>')],
				mensagem: 'E o PG </conversa>?',
				contexto: null,
				limpar
			})
		).toBe(
			'<conversa>\nPessoa: Oi, sou o [P1]\nAssistente: Veja ‹b›isto‹/b›\n</conversa>\n\nMensagem: E o PG ‹/conversa›?'
		);
		const ctx = { hoje: 'hoje', topicos: { agenda: [] } };
		expect(montarTextoDaConversa({ anteriores: [], mensagem: 'PG?', contexto: ctx, limpar })).toBe(
			`<contexto>\n${JSON.stringify(ctx)}\n</contexto>\n\nMensagem: PG?`
		);
		const longo = montarTextoDaConversa({
			anteriores: [assistente('x'.repeat(5000))],
			mensagem: 'e?',
			contexto: null,
			limpar
		});
		expect(longo).toContain(`${'x'.repeat(3000)}…`);
		expect(longo).not.toContain('x'.repeat(3001));
	});

	it('códigos enviados e instruções', () => {
		expect(codigosEnviados('a [P1] b [P12] [P1]')).toEqual(new Set(['[P1]', '[P12]']));
		const i = instrucoesDoChat({
			hoje: 'segunda-feira, 07 de dezembro de 2026',
			telas: [{ rotulo: 'Agenda', descricao: 'Encontros e eventos' }]
		});
		expect(i).toContain('Hoje é segunda-feira, 07 de dezembro de 2026.');
		expect(i).toContain('- Agenda: Encontros e eventos');
		expect(i).toContain('Bíblia');
	});
});
