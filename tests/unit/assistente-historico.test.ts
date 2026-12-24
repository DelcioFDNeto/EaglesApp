/**
 * Chat do Assistente — o que a tela manda a cada mensagem e quando pode mandar.
 */
import { describe, expect, it } from 'vitest';
import { historicoParaEnvio, podeEnviar, textoDaAta } from '../../src/lib/assistente/historico';

describe('histórico do chat', () => {
	it('histórico: sem erros, cortado e com a nova no fim', () => {
		const m = [
			{ id: '1', papel: 'pessoa', texto: 'Oi!' },
			{ id: '2', papel: 'erro', texto: 'Sem conexão.' },
			{ id: '3', papel: 'assistente', tipo: 'resposta', texto: 'y'.repeat(25_000), aviso: null }
		] as const;
		expect(historicoParaEnvio(m, 'E agora?')).toEqual([
			{ papel: 'pessoa', texto: 'Oi!' },
			{ papel: 'assistente', texto: `${'y'.repeat(3000)}…` },
			{ papel: 'pessoa', texto: 'E agora?' }
		]);
		const muitas = Array.from({ length: 20 }, (_, i) => ({
			id: `${i}`,
			papel: 'pessoa' as const,
			texto: `m${i}`
		}));
		const env = historicoParaEnvio(muitas, 'nova');
		expect(env).toHaveLength(12);
		expect(env[0]).toEqual({ papel: 'pessoa', texto: 'm9' });
	});

	it('o que ficou só no aparelho não vai: nem o "sim" ao cartão, nem o que ele respondeu', () => {
		const m = [
			{ id: '1', papel: 'pessoa', texto: 'Confirma que eu vou' },
			{ id: '2', papel: 'pessoa', texto: 'sim', soAqui: true },
			{
				id: '3',
				papel: 'assistente',
				tipo: 'resposta',
				texto: 'Falta só tocar no botão.',
				aviso: null,
				soAqui: true
			}
		] as const;
		expect(historicoParaEnvio(m, 'Quem vai?').map((x) => x.texto)).toEqual([
			'Confirma que eu vou',
			'Quem vai?'
		]);
	});

	it('enviar: só texto válido e nunca durante a espera', () => {
		expect(podeEnviar('  o ', false)).toBe(false);
		expect(podeEnviar('Oi', false)).toBe(true);
		expect(podeEnviar('x'.repeat(501), false)).toBe(false);
		expect(podeEnviar('Oi!', true)).toBe(false);
	});

	it('ata no histórico: o resumo, depois decisões e tarefas em linhas com hífen', () => {
		expect(
			textoDaAta({
				resumo: 'Reunião de planejamento.',
				decisoes: ['Encontro no dia 15'],
				tarefas: [
					{ descricao: 'Reservar o salão', responsavelSugerido: 'Ana' },
					{ descricao: 'Montar a escala', responsavelSugerido: null }
				]
			})
		).toBe(
			'Reunião de planejamento.\n\nDecisões:\n- Encontro no dia 15\n\nTarefas:\n- Reservar o salão (sugestão: Ana)\n- Montar a escala'
		);
		expect(textoDaAta({ resumo: 'Só o resumo.', decisoes: [], tarefas: [] })).toBe('Só o resumo.');
	});
});
