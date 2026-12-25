import type { Database } from '../db';
import { auditLog } from '../db/schema';

/**
 * Registro de auditoria (RN-28).
 *
 * Append-only garantido pelo BANCO: a migração 0001 instala gatilhos que
 * recusam UPDATE e DELETE nesta tabela. Aqui só se insere. A exceção é o nome
 * de quem foi excluído definitivamente, que sai dos registros (migração 0028).
 *
 * O que NÃO entra: senha, hash, token, e-mail e telefone de menor. O log
 * responde "quem mudou o quê e quando", não guarda o conteúdo sensível.
 */

export type AuditAction =
	// Acesso
	| 'auth.login'
	| 'auth.login_falhou'
	| 'auth.logout'
	| 'auth.conta_bloqueada'
	| 'auth.senha_definida'
	| 'auth.senha_alterada'
	| 'auth.senha_alterada_falhou'
	| 'auth.senha_redefinida'
	| 'auth.senha_pedida'
	| 'auth.link_senha_enviado'
	| 'auth.sessoes_revogadas'
	// Suporte a contas (Administração → Contas)
	| 'auth.link_senha_emitido'
	| 'auth.pedido_senha_dispensado'
	| 'auth.senha_provisoria'
	| 'auth.conta_desbloqueada'
	| 'auth.acesso_desativado'
	| 'auth.acesso_reativado'
	| 'auth.acesso_removido'
	| 'auth.contato_alterado'
	// Convite
	| 'invite.emitido'
	| 'invite.aceito'
	| 'invite.revogado'
	// Pessoas
	| 'person.criada'
	| 'person.atualizada'
	| 'person.removida'
	| 'person.restaurada'
	| 'person.excluida_permanentemente'
	| 'person.anonimizada'
	| 'person.estagio_alterado'
	| 'person.atributos_atualizados'
	| 'person.campos_atualizados'
	// Cadastro pelo link
	| 'cadastro.link_criado'
	| 'cadastro.link_desativado'
	| 'cadastro.aprovado'
	| 'cadastro.descartado'
	| 'cadastro.pedido_removido'
	| 'cadastro.outside_criada'
	| 'cadastro.outside_atualizada'
	| 'cadastro.outside_arquivada'
	| 'cadastro.outside_removida'
	// Consentimento LGPD (ADR 0003)
	| 'consent.concedido'
	| 'consent.revogado'
	// Cadastro configurável e jornada (Onda 3)
	| 'custom_field.criado'
	| 'custom_field.atualizado'
	| 'journey_stage.criado'
	| 'journey_stage.atualizado'
	// Tarefas (Onda 4)
	| 'tarefa.criada'
	| 'tarefa.atualizada'
	// Financeiro — aprovação em etapas (Onda 4)
	| 'finance.etapa_decidida'
	| 'finance.transaction_approved'
	| 'finance.transaction_rejected'
	| 'finance.aprovacao_configurada'
	// Draft
	| 'draft.salvo'
	| 'draft.removido'
	// Liderança (mandatos de 2 anos)
	| 'lideranca.nomeado'
	| 'lideranca.renovado'
	| 'lideranca.encerrado'
	// Grupos
	| 'group.criado'
	| 'group.atualizado'
	| 'group.arquivado'
	| 'group.reativado'
	| 'group.membro_transferido'
	// Eventos
	| 'event.criado'
	| 'event.atualizado'
	| 'event.cancelado'
	| 'event.reativado'
	| 'event.anexo_adicionado'
	| 'event.anexo_removido'
	| 'event.convite_texto_alterado'
	| 'event.convite_arte_alterada'
	| 'event.convite_arte_removida'
	| 'event.midia_adicionada'
	| 'event.midia_removida'
	| 'event_type.criado'
	| 'event_type.atualizado'
	// Arquivos
	| 'file.enviado'
	| 'file.removido'
	// Hall da Fama
	| 'hall.trofeu_criado'
	| 'hall.trofeu_atualizado'
	| 'hall.trofeu_apagado'
	| 'hall.premiacao_criada'
	| 'hall.premiacao_apagada'
	| 'hall.premiacao_publicada'
	| 'hall.premiacao_despublicada'
	| 'hall.audio_criado'
	| 'hall.audio_editado'
	| 'hall.audio_apagado'
	| 'hall.visual_atualizado'
	| 'hall.visual_edicao_atualizado'
	| 'hall.visual_edicao_removido'
	| 'hall.visual_trofeus_atualizado'
	| 'hall.visual_trofeus_removido'
	| 'hall.lider_criado'
	| 'hall.lider_atualizado'
	| 'hall.lider_tirado'
	// Emblemas
	| 'emblema.criado'
	| 'emblema.atualizado'
	| 'emblema.apagado'
	| 'emblema.entregue'
	| 'emblema.retirado'
	// RBAC
	| 'rbac.papel_atribuido'
	| 'rbac.papel_removido'
	| 'rbac.permissoes_alteradas'
	// Sistema
	| 'settings.alterada'
	| 'feature_flag.alterada'
	// Integrações (exclusivo Master)
	| 'integracao.ia_alterada'
	| 'integracao.modelo_baixado'
	| 'integracao.whatsapp_alterada'
	| 'integracao.push_alterada'
	| 'whatsapp.enviado';

export type AuditEntry = {
	teamId?: string | null;
	actorPersonId?: string | null;
	action: AuditAction;
	entity: string;
	entityId?: string | null;
	before?: unknown;
	after?: unknown;
	ip?: string | null;
	userAgent?: string | null;
};

/** Campos que nunca podem ir para a auditoria, em qualquer nível do objeto. */
const CHAVE_SENSIVEL_RE =
	/senha|password|token|secret|apikey|api_key|chave|authorization|privatekey|private_key/i;

/** Substitui valores sensíveis por um marcador, recursivamente. */
export function redact(value: unknown, depth = 0): unknown {
	if (depth > 6 || value === null || typeof value !== 'object') return value;
	if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));

	const saida: Record<string, unknown> = {};
	for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
		saida[k] = CHAVE_SENSIVEL_RE.test(k) ? '[removido]' : redact(v, depth + 1);
	}
	return saida;
}

/**
 * Grava uma entrada de auditoria.
 *
 * Nunca lança: falhar ao auditar não pode derrubar a operação que o usuário
 * pediu. Mas o erro vai para o log da aplicação, alto e visível — auditoria
 * silenciosamente quebrada é pior que auditoria ausente.
 */
export async function audit(db: Database, entry: AuditEntry): Promise<void> {
	try {
		await db.insert(auditLog).values({
			teamId: entry.teamId ?? null,
			actorPersonId: entry.actorPersonId ?? null,
			action: entry.action,
			entity: entry.entity,
			entityId: entry.entityId ?? null,
			before: entry.before === undefined ? null : redact(entry.before),
			after: entry.after === undefined ? null : redact(entry.after),
			ip: entry.ip ?? null,
			userAgent: entry.userAgent?.slice(0, 500) ?? null
		});
	} catch (erro) {
		console.error('[AUDITORIA FALHOU]', entry.action, entry.entity, erro);
	}
}
