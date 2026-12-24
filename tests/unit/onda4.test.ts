/**
 * Onda 4 — regras puras: datas da recorrência, plano de etapas de aprovação,
 * classificação de perguntas, pseudônimos e o cliente do provedor externo
 * (com cliente falso: nenhuma chamada de rede).
 */

import { describe, expect, it } from 'vitest';
import {
	dataLocal,
	inicioDaOcorrencia,
	posicoesAte
} from '../../src/lib/server/eventos/recorrencia';
import {
	CONFIG_PADRAO,
	etapaAtual,
	etapasCobertas,
	lerPlano,
	planoDeEtapas,
	podeDecidirEtapa
} from '../../src/lib/server/financeiro/aprovacao';
import { Pseudonimos } from '../../src/lib/server/ia/pseudonimos';
import { detectarSinaisDeAtencao } from '../../src/lib/server/ia/motor';
import { sinalDe } from '../../src/lib/server/presenca/acompanhamento';
import {
	configProvedor,
	gerarRespostaLlm,
	type ClienteLlm
} from '../../src/lib/server/ia/provedor';
import type { Actor } from '../../src/lib/server/policy/policy';
import type { Permission } from '../../src/lib/server/policy/permissions';

const DIA = 86_400_000;

describe('datas da recorrência', () => {
	it('semanal e quinzenal mantêm o horário', () => {
		const p = new Date('2026-12-02T22:30:00.000Z');
		expect(+inicioDaOcorrencia(p, 'semanal', 3) - +p).toBe(21 * DIA);
		expect(+inicioDaOcorrencia(p, 'quinzenal', 2) - +p).toBe(28 * DIA);
	});

	it('mensal no dia 31 cai no último dia do mês curto, no horário de Brasília', () => {
		// 31/01 às 21h de Brasília = 01/02 00:00 UTC: o dia certo é o de Brasília.
		const p = new Date('2027-02-01T00:00:00.000Z');
		expect(dataLocal(p)).toBe('2027-01-31');
		expect(dataLocal(inicioDaOcorrencia(p, 'mensal', 1))).toBe('2027-02-28');
		expect(dataLocal(inicioDaOcorrencia(p, 'mensal', 2))).toBe('2027-03-31');
		expect(dataLocal(inicioDaOcorrencia(p, 'mensal', 3))).toBe('2027-04-30');
		expect(inicioDaOcorrencia(p, 'mensal', 1).toISOString()).toBe('2027-03-01T00:00:00.000Z');
	});

	it('respeita data final, janela de 90 dias e teto por rodada', () => {
		const agora = new Date('2027-01-01T12:00:00.000Z');
		const primeira = new Date('2027-01-06T22:00:00.000Z');
		expect(
			posicoesAte({ primeira, frequencia: 'semanal', desde: 0, untilDate: '2027-01-20', agora })
		).toEqual([0, 1, 2]);
		const semFim = posicoesAte({
			primeira,
			frequencia: 'semanal',
			desde: 0,
			untilDate: null,
			agora
		});
		expect(semFim.length).toBe(13);
		expect(
			posicoesAte({ primeira, frequencia: 'semanal', desde: 13, untilDate: null, agora })
		).toEqual([]);
	});
});

function ator(perms: Array<[Permission, 'global' | 'group', string?]>): Actor {
	return {
		personId: 'eu',
		teamId: 't',
		assignments: perms.map(([p, scopeType, scopeId]) => ({
			roleKey: 'x',
			scopeType,
			scopeId: scopeId ?? null,
			permissions: new Set([p])
		}))
	};
}

describe('plano de etapas de aprovação', () => {
	const config = {
		conselheiro: { ativa: true, acimaDeCentavos: 1_000 },
		lider: { acimaDeCentavos: 10_000 }
	};
	const ninguem = { revisa: false, aprova: false };

	it('cada etapa vale a partir do seu limite', () => {
		expect(planoDeEtapas(config, 500, ninguem)).toEqual([]);
		expect(planoDeEtapas(config, 5_000, ninguem)).toEqual(['conselheiro']);
		expect(planoDeEtapas(config, 10_000, ninguem)).toEqual(['conselheiro', 'lider']);
	});
	it('quem lança cobre a própria etapa; pedido de membro sempre passa por alguém', () => {
		expect(planoDeEtapas(config, 50_000, { revisa: true, aprova: false })).toEqual(['lider']);
		expect(planoDeEtapas(config, 50_000, { revisa: true, aprova: true })).toEqual([]);
		expect(planoDeEtapas(config, 500, ninguem, true)).toEqual(['conselheiro']);
		expect(planoDeEtapas(CONFIG_PADRAO, 1, ninguem)).toEqual(['lider']);
	});
	it('despesa pendente de antes da Onda 4 passa só pela liderança', () => {
		expect(lerPlano(null)).toEqual(['lider']);
		expect(lerPlano(['conselheiro', 'lixo'])).toEqual(['conselheiro']);
	});
	it('quem decide o quê', () => {
		const conselheiro = ator([['finance.review', 'group', 'g1']]);
		const lider = ator([['finance.approve', 'global']]);
		expect(podeDecidirEtapa(conselheiro, 'conselheiro', 'g1')).toBe(true);
		expect(podeDecidirEtapa(conselheiro, 'conselheiro', 'g2')).toBe(false);
		expect(podeDecidirEtapa(conselheiro, 'lider', 'g1')).toBe(false);
		expect(etapasCobertas(lider, ['conselheiro', 'lider'], 'conselheiro', 'g1')).toEqual([
			'conselheiro',
			'lider'
		]);
		expect(etapasCobertas(conselheiro, ['conselheiro', 'lider'], 'conselheiro', 'g1')).toEqual([
			'conselheiro'
		]);
		expect(etapaAtual(['conselheiro', 'lider'], [{ level: 'conselheiro' } as never])).toBe('lider');
	});
});

describe('perguntas ao assistente', () => {
	it('pseudônimos: marcador estável, menor nunca revelado, nome some do texto livre', () => {
		const p = new Pseudonimos();
		const joao = p.marcar('1', 'Bruno Lima', '1990-01-01');
		expect(p.marcar('1', 'Bruno Lima', '1990-01-01')).toBe(joao);
		const menor = p.marcar('2', 'Pedrinho Alves', `${new Date().getFullYear() - 16}-01-01`);
		expect(p.limparTexto('Ligar para bruno e falar com o Lima')).toBe(
			`Ligar para ${joao} e falar com o ${joao}`
		);
		expect(p.limparTexto('Ligar para BRUNO')).toBe(`Ligar para ${joao}`);
		expect(p.limparTexto('Pedrinho vem?')).toBe(`${menor} vem?`); // ADR 0003: nunca nome
		expect(p.revelar(`${menor} vem?`)).toBe('participante P2 vem?');
		// "Bruno" foi o que a pessoa escreveu: "Bruno Lima" podia ser outro.
		expect(p.revelar(`${joao} e ${menor}`)).toBe('Bruno e participante P2');
		expect(p.revelar('[P99]')).toBe('[P99]');
	});

	it('código escrito por alguém não vira nome; revelar com lista só troca o que saiu', () => {
		const p = new Pseudonimos();
		const joao = p.marcar('1', 'Bruno Lima', '1990-01-01');
		const menor = p.marcar('2', 'Pedrinho Alves', `${new Date().getFullYear() - 16}-01-01`);
		expect(p.limparTexto('Fale com [P2] e [p1]')).toBe('Fale com (P2) e (P1)');
		expect(p.revelar(`${joao} e ${menor}`, new Set([joao]))).toBe('Bruno Lima e [P2]');
	});
});

describe('provedor externo (Claude)', () => {
	it('desligado por padrão; ligado só com IA_PROVEDOR=anthropic', () => {
		expect(configProvedor({}).ativo).toBe(false);
		const c = configProvedor({ IA_PROVEDOR: 'anthropic' });
		expect(c).toMatchObject({ ativo: true, IA_MODELO: 'claude-opus-5-5', IA_ESFORCO: 'medium' });
	});

	it('variável vazia conta como ausente: é assim que o compose manda as que ninguém preencheu', () => {
		const vazias = {
			IA_MODELO: '',
			IA_BASE_URL: '',
			IA_API_KEY: '',
			IA_ESFORCO: '',
			IA_TIMEOUT_MS: '',
			OLLAMA_BASE_URL: ''
		};
		expect(configProvedor({ ...vazias, IA_PROVEDOR: 'ollama' })).toEqual(
			configProvedor({ IA_PROVEDOR: 'ollama' })
		);
		expect(configProvedor({ ...vazias, IA_PROVEDOR: '' })).toEqual(configProvedor({}));
	});

	it('um valor errado volta ao padrão dele, sem desligar o resto', () => {
		expect(
			configProvedor({ IA_PROVEDOR: 'ollama', IA_ESFORCO: 'alto', IA_TIMEOUT_MS: '10' })
		).toEqual(configProvedor({ IA_PROVEDOR: 'ollama' }));
		expect(configProvedor({ IA_PROVEDOR: 'olama', IA_MODELO: 'gemma4:e2b' }).ativo).toBe(false);
	});

	function clienteFalso(resposta: unknown, capturar: unknown[] = []): ClienteLlm {
		return {
			beta: {
				messages: {
					create: (async (params: unknown) => {
						capturar.push(params);
						if (resposta instanceof Error) throw resposta;
						return resposta;
					}) as never
				}
			}
		};
	}
	const config = configProvedor({ IA_PROVEDOR: 'anthropic' });

	it('monta o pedido com modelo, fallback e contexto, e lê só o texto', async () => {
		const enviados: any[] = [];
		const r = await gerarRespostaLlm({
			system: 'Instruções',
			user: '<contexto>\n{"topicos":{"tarefas":[]}}\n</contexto>\n\nMensagem: Quais tarefas?',
			config,
			cliente: clienteFalso(
				{
					model: 'claude-opus-5-5',
					stop_reason: 'end_turn',
					content: [
						{ type: 'thinking', thinking: '' },
						{ type: 'text', text: 'Nenhuma tarefa.' }
					],
					usage: { input_tokens: 100, output_tokens: 20 }
				},
				enviados
			)
		});
		expect(r).toEqual({
			ok: true,
			texto: 'Nenhuma tarefa.',
			modelo: 'claude-opus-5-5',
			tokens: 120
		});
		expect(enviados[0]).toMatchObject({
			model: 'claude-opus-5-5',
			fallbacks: 'default',
			betas: ['server-side-fallback-2026-07-01'],
			output_config: { effort: 'medium' }
		});
		expect(enviados[0].messages[0].content).toContain('<contexto>');
	});

	it('recusa e erro viram falha controlada (sem lançar)', async () => {
		expect(
			await gerarRespostaLlm({
				system: 's',
				user: 'x',
				config,
				cliente: clienteFalso({ stop_reason: 'refusal', content: [], usage: {} })
			})
		).toMatchObject({ ok: false, motivo: 'recusa' });
		expect(
			await gerarRespostaLlm({
				system: 's',
				user: 'x',
				config,
				cliente: clienteFalso(new Error('rede'))
			})
		).toMatchObject({ ok: false, motivo: 'indisponivel' });
	});
});

describe('sinais de atenção com estágios configuráveis (Onda 3)', () => {
	it('estágio criado pela liderança conta como afastamento; quem acompanha, não', () => {
		const pessoa = (id: string, status: string, presencas: number) => ({
			id,
			nome: `Pessoa ${id}`,
			nascimento: '1990-01-01',
			vezes: presencas,
			sinal: sinalDe(status, presencas)
		});
		const { sinais } = detectarSinaisDeAtencao([
			pessoa('a', 'participou_do_outside', 0),
			pessoa('b', 'conselheiro', 0),
			pessoa('c', 'visitante', 0),
			pessoa('d', 'visitante', 3),
			pessoa('e', 'membro', 0)
		]);
		expect(sinais.map((s) => [s.personId, s.tipo])).toEqual([
			['a', 'afastamento'],
			['d', 'visitante_pronto'],
			['e', 'afastamento']
		]);
	});
});
