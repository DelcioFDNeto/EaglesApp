/**
 * Rótulos legíveis das ações registradas na auditoria.
 *
 * A auditoria guarda chaves técnicas (`auth.login_falhou`); quem consulta é a
 * liderança, não o desenvolvedor. Ação sem rótulo aparece com a própria chave,
 * para nunca esconder um registro.
 */

export type TomAuditoria = 'neutro' | 'bom' | 'atencao' | 'perigo';

const ROTULOS: Record<string, { rotulo: string; tom: TomAuditoria }> = {
	'auth.login': { rotulo: 'Entrou no app', tom: 'bom' },
	'auth.login_falhou': { rotulo: 'Errou a senha', tom: 'atencao' },
	'auth.logout': { rotulo: 'Saiu do app', tom: 'neutro' },
	'auth.conta_bloqueada': { rotulo: 'Conta bloqueada por tentativas', tom: 'perigo' },
	'auth.senha_definida': { rotulo: 'Criou a senha pelo convite', tom: 'bom' },
	'auth.senha_alterada': { rotulo: 'Trocou a própria senha', tom: 'bom' },
	'auth.senha_alterada_falhou': { rotulo: 'Errou a senha atual ao tentar trocar', tom: 'atencao' },
	'auth.senha_redefinida': { rotulo: 'Redefiniu a senha pelo link', tom: 'bom' },
	'auth.sessoes_revogadas': { rotulo: 'Aparelhos desconectados', tom: 'neutro' },
	'auth.link_senha_emitido': { rotulo: 'Link de nova senha gerado', tom: 'neutro' },
	'auth.senha_provisoria': { rotulo: 'Senha provisória definida', tom: 'atencao' },
	'auth.conta_desbloqueada': { rotulo: 'Conta desbloqueada', tom: 'bom' },
	'auth.acesso_desativado': { rotulo: 'Acesso desativado', tom: 'perigo' },
	'auth.acesso_reativado': { rotulo: 'Acesso reativado', tom: 'bom' },
	'auth.acesso_removido': { rotulo: 'Acesso removido', tom: 'perigo' },
	'auth.contato_alterado': { rotulo: 'Contato de login alterado', tom: 'atencao' },
	'invite.emitido': { rotulo: 'Convite enviado', tom: 'neutro' },
	'invite.aceito': { rotulo: 'Convite aceito', tom: 'bom' },
	'invite.revogado': { rotulo: 'Convite cancelado', tom: 'neutro' },
	'person.criada': { rotulo: 'Pessoa cadastrada', tom: 'bom' },
	'person.atualizada': { rotulo: 'Cadastro editado', tom: 'neutro' },
	'person.removida': { rotulo: 'Pessoa removida', tom: 'perigo' },
	'person.restaurada': { rotulo: 'Pessoa restaurada', tom: 'bom' },
	'person.excluida_permanentemente': {
		rotulo: 'Pessoa excluída permanentemente',
		tom: 'perigo'
	},
	'person.anonimizada': {
		rotulo: 'Cadastro anonimizado definitivamente',
		tom: 'perigo'
	},
	'person.estagio_alterado': { rotulo: 'Estágio da jornada alterado', tom: 'neutro' },
	'person.atributos_atualizados': { rotulo: 'Atributos do Draft avaliados', tom: 'neutro' },
	'person.campos_atualizados': { rotulo: 'Campos do cadastro preenchidos', tom: 'neutro' },
	'cadastro.link_criado': { rotulo: 'Link de cadastro criado', tom: 'neutro' },
	'cadastro.link_desativado': { rotulo: 'Link de cadastro desativado', tom: 'neutro' },
	'cadastro.aprovado': { rotulo: 'Ficha de cadastro aprovada', tom: 'bom' },
	'cadastro.descartado': { rotulo: 'Ficha de cadastro descartada', tom: 'neutro' },
	'consent.concedido': { rotulo: 'Consentimento registrado', tom: 'bom' },
	'consent.revogado': { rotulo: 'Consentimento revogado', tom: 'atencao' },
	'custom_field.criado': { rotulo: 'Campo do cadastro criado', tom: 'neutro' },
	'custom_field.atualizado': { rotulo: 'Campo do cadastro alterado', tom: 'neutro' },
	'journey_stage.criado': { rotulo: 'Estágio da jornada criado', tom: 'neutro' },
	'journey_stage.atualizado': { rotulo: 'Estágio da jornada alterado', tom: 'neutro' },
	'tarefa.criada': { rotulo: 'Tarefa criada', tom: 'neutro' },
	'tarefa.atualizada': { rotulo: 'Tarefa atualizada', tom: 'neutro' },
	'finance.etapa_decidida': { rotulo: 'Etapa de aprovação decidida', tom: 'neutro' },
	'finance.transaction_approved': { rotulo: 'Despesa aprovada', tom: 'bom' },
	'finance.transaction_rejected': { rotulo: 'Despesa recusada', tom: 'atencao' },
	'finance.aprovacao_configurada': { rotulo: 'Regra de aprovação alterada', tom: 'neutro' },
	'draft.salvo': { rotulo: 'Draft salvo', tom: 'neutro' },
	'draft.removido': { rotulo: 'Draft removido', tom: 'neutro' },
	'lideranca.nomeado': { rotulo: 'Líder nomeado', tom: 'bom' },
	'lideranca.renovado': { rotulo: 'Mandato renovado', tom: 'bom' },
	'lideranca.encerrado': { rotulo: 'Mandato encerrado', tom: 'atencao' },
	'group.criado': { rotulo: 'Subgrupo criado', tom: 'bom' },
	'group.atualizado': { rotulo: 'Subgrupo editado', tom: 'neutro' },
	'group.arquivado': { rotulo: 'Subgrupo arquivado', tom: 'atencao' },
	'group.reativado': { rotulo: 'Subgrupo reativado', tom: 'bom' },
	'group.membro_transferido': { rotulo: 'Pessoa mudou de subgrupo', tom: 'neutro' },
	'event.criado': { rotulo: 'Evento criado', tom: 'bom' },
	'event.atualizado': { rotulo: 'Evento editado', tom: 'neutro' },
	'event.cancelado': { rotulo: 'Evento cancelado', tom: 'atencao' },
	'event.reativado': { rotulo: 'Evento reativado', tom: 'bom' },
	'event.anexo_adicionado': { rotulo: 'Anexo adicionado ao evento', tom: 'neutro' },
	'event.anexo_removido': { rotulo: 'Anexo removido do evento', tom: 'neutro' },
	'event_type.criado': { rotulo: 'Tipo de evento criado', tom: 'neutro' },
	'event_type.atualizado': { rotulo: 'Tipo de evento alterado', tom: 'neutro' },
	'file.enviado': { rotulo: 'Arquivo enviado', tom: 'neutro' },
	'file.removido': { rotulo: 'Arquivo removido', tom: 'neutro' },
	'rbac.papel_atribuido': { rotulo: 'Papel atribuído', tom: 'neutro' },
	'rbac.papel_removido': { rotulo: 'Papel removido', tom: 'atencao' },
	'rbac.permissoes_alteradas': { rotulo: 'Permissões de papel alteradas', tom: 'atencao' },
	'rbac.role_created': { rotulo: 'Papel personalizado criado', tom: 'bom' },
	'rbac.role_updated': { rotulo: 'Permissões de papel alteradas', tom: 'atencao' },
	'rbac.role_deleted': { rotulo: 'Papel personalizado excluído', tom: 'perigo' },
	'rbac.assignment_granted': { rotulo: 'Papel atribuído', tom: 'neutro' },
	'rbac.assignment_revoked': { rotulo: 'Atribuição de papel revogada', tom: 'atencao' },
	'settings.alterada': { rotulo: 'Configuração alterada', tom: 'neutro' },
	'feature_flag.alterada': { rotulo: 'Funcionalidade ligada ou desligada', tom: 'neutro' },
	'integracao.ia_alterada': { rotulo: 'Provedor de IA configurado', tom: 'atencao' },
	'integracao.whatsapp_alterada': { rotulo: 'Conexão WhatsApp configurada', tom: 'atencao' },
	'integracao.push_alterada': { rotulo: 'Chaves Web Push atualizadas', tom: 'atencao' },
	'whatsapp.enviado': { rotulo: 'Mensagem enviada via WhatsApp', tom: 'neutro' }
};

export function rotuloAuditoria(acao: string): { rotulo: string; tom: TomAuditoria } {
	return ROTULOS[acao] ?? { rotulo: acao, tom: 'neutro' };
}
