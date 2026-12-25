import { describe, expect, it } from 'vitest';
import { rotuloAuditoria } from '../../src/lib/shared/auditoria';

describe('rotuloAuditoria', () => {
	it('traduz todas as ações do Hall da Fama, Financeiro, Avisos, Flags e IA', () => {
		const acoes = [
			'hall.trofeu_criado',
			'hall.trofeu_atualizado',
			'hall.trofeu_apagado',
			'hall.premiacao_criada',
			'hall.premiacao_publicada',
			'hall.premiacao_despublicada',
			'hall.premiacao_apagada',
			'hall.lider_criado',
			'hall.lider_atualizado',
			'hall.lider_tirado',
			'finance.transaction_created',
			'finance.transaction_reversed',
			'finance.account_created',
			'finance.account_updated',
			'finance.category_created',
			'finance.category_updated',
			'finance.category_deactivated',
			'finance.contribution_config_updated',
			'finance.contribution_rule_created',
			'finance.contributor_added',
			'finance.contributor_updated',
			'finance.opening_balance',
			'finance.transfer_created',
			'announcement.published',
			'announcement.deleted',
			'settings.feature_flag_updated',
			'ai.suggestion_accepted',
			'ai.suggestion_rejected'
		];

		for (const acao of acoes) {
			const res = rotuloAuditoria(acao);
			expect(res.rotulo, `ação ${acao} deve ter rótulo legível`).not.toBe(acao);
			expect(res.rotulo.length).toBeGreaterThan(5);
		}
	});

	it('mantém fallback legível para chave desconhecida', () => {
		expect(rotuloAuditoria('desconhecida.acao')).toEqual({
			rotulo: 'desconhecida.acao',
			tom: 'neutro'
		});
	});
});
