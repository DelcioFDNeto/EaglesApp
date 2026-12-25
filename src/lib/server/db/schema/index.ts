/**
 * Schema do Eagles App — Módulo 01 (Fundação).
 *
 * Só entram aqui as tabelas que o M01 usa de fato. Grupos, eventos, presença,
 * responsabilidades e financeiro chegam nos seus próprios módulos: tabela vazia
 * que ninguém usa é dívida, não adiantamento.
 *
 * Convenções (seção 12 da arquitetura):
 *   - snake_case no banco, camelCase no TypeScript
 *   - chaves primárias UUID v7 (ordenáveis, sem revelar volume)
 *   - `teamId` em toda tabela raiz — multi-equipe preparado, sem interface (ADR 0001)
 *   - timestamps sempre com fuso
 *   - exclusão lógica onde há histórico a preservar
 */

import { relations, sql } from 'drizzle-orm';
import {
	bigint,
	boolean,
	date,
	index,
	integer,
	jsonb,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid
} from 'drizzle-orm/pg-core';
import type { Sinal } from '../../../shared/acompanhamento';
import type { MarcaDoAparelho } from '../../../shared/conquistas';
import type { Regra } from '../../../shared/emblemas';
import type { RespostaDaEscala } from '../../../shared/escala';
import { uuidv7 } from '../id';

const pk = () =>
	uuid('id')
		.primaryKey()
		.$defaultFn(() => uuidv7());

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();

// ---------------------------------------------------------------------------
// Equipe — raiz multi-equipe. Uma linha ("Eagles"), sem interface. ADR 0001.
// ---------------------------------------------------------------------------

export const team = pgTable('team', {
	id: pk(),
	slug: text('slug').notNull().unique(),
	name: text('name').notNull(),
	createdAt: createdAt(),
	updatedAt: updatedAt()
});

// ---------------------------------------------------------------------------
// Pessoas — existem sem conta de acesso (RN-01)
// ---------------------------------------------------------------------------

export const person = pgTable(
	'person',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id),

		/** Único campo obrigatório em nível de sistema (RN-05). */
		fullName: text('full_name').notNull(),

		/**
		 * Determina o regime de tratamento de dados (ADR 0003).
		 * Opcional no primeiro contato; enquanto vazio, vale o regime restrito.
		 *
		 * NÃO existe coluna `is_minor` armazenada: idade depende da data de hoje,
		 * e o Postgres exige expressão imutável em coluna gerada. A derivação
		 * vive na view `person_view` (ver migração 0000).
		 */
		birthDate: date('birth_date'),

		notes: text('notes'),

		createdAt: createdAt(),
		updatedAt: updatedAt(),
		deletedAt: timestamp('deleted_at', { withTimezone: true }),
		/** Quando preenchido, o cadastro foi anonimizado definitivamente (LGPD): não volta mais nem aparece em Pessoas removidas. */
		anonymizedAt: timestamp('anonymized_at', { withTimezone: true })
	},
	(t) => [index('person_team_idx').on(t.teamId), index('person_name_idx').on(t.teamId, t.fullName)]
);

// ---------------------------------------------------------------------------
// Acesso — conta, sessão e convite (ADR 0004)
// ---------------------------------------------------------------------------

export const userAccount = pgTable(
	'user_account',
	{
		id: pk(),
		/** A conta aponta para a pessoa, nunca o contrário (RN-01). */
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),

		email: text('email'),
		phone: text('phone'),

		/** Argon2id. Nulo enquanto o convite não foi aceito. */
		passwordHash: text('password_hash'),

		totpSecret: text('totp_secret'),
		emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),

		failedAttempts: integer('failed_attempts').notNull().default(0),
		lockedUntil: timestamp('locked_until', { withTimezone: true }),
		/** Último acesso: entrada, convite aceito ou app aberto (a renovação conta uma vez por dia). */
		lastLoginAt: timestamp('last_login_at', { withTimezone: true }),

		/**
		 * Senha provisória definida pelo suporte (liderança): a pessoa é levada a
		 * criar a própria senha logo depois de entrar. Quem definiu a provisória
		 * não deve continuar sabendo a senha de ninguém.
		 */
		mustChangePassword: boolean('must_change_password').notNull().default(false),
		/** Última vez que a senha foi definida (convite, redefinição, troca ou suporte). */
		passwordChangedAt: timestamp('password_changed_at', { withTimezone: true }),
		/** "Esqueci minha senha" que o app não conseguiu enviar sozinho: a liderança manda o link. */
		passwordRequestedAt: timestamp('password_requested_at', { withTimezone: true }),

		disabledAt: timestamp('disabled_at', { withTimezone: true }),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [
		uniqueIndex('user_account_person_idx').on(t.personId),
		uniqueIndex('user_account_email_idx')
			.on(sql`lower(${t.email})`)
			.where(sql`${t.email} is not null`),
		uniqueIndex('user_account_phone_idx')
			.on(t.phone)
			.where(sql`${t.phone} is not null`)
	]
);

export const session = pgTable(
	'session',
	{
		id: pk(),
		accountId: uuid('account_id')
			.notNull()
			.references(() => userAccount.id, { onDelete: 'cascade' }),

		/** SHA-256 do token. O token em claro só existe no cookie do usuário. */
		tokenHash: text('token_hash').notNull().unique(),

		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		/** Marca temporal da última reautenticação, para operações sensíveis. */
		reauthenticatedAt: timestamp('reauthenticated_at', { withTimezone: true }),
		/** Última renovação pelo uso (`renewSession`). Nula: só foi usada no dia da entrada. */
		renewedAt: timestamp('renewed_at', { withTimezone: true }),

		ip: text('ip'),
		userAgent: text('user_agent'),

		revokedAt: timestamp('revoked_at', { withTimezone: true }),
		createdAt: createdAt()
	},
	(t) => [
		index('session_account_idx').on(t.accountId),
		index('session_expires_idx').on(t.expiresAt)
	]
);

export const invite = pgTable(
	'invite',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id),
		/** O convite sempre aponta para uma pessoa já cadastrada (ADR 0004). */
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),

		tokenHash: text('token_hash').notNull().unique(),

		createdByPersonId: uuid('created_by_person_id').references(() => person.id),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		usedAt: timestamp('used_at', { withTimezone: true }),
		revokedAt: timestamp('revoked_at', { withTimezone: true }),
		createdAt: createdAt()
	},
	(t) => [index('invite_person_idx').on(t.personId)]
);

// ---------------------------------------------------------------------------
// RBAC — papéis e permissões são DADOS, não código (RF-03.1)
// ---------------------------------------------------------------------------

export const permission = pgTable('permission', {
	/** A própria string `recurso.acao` é a chave. */
	key: text('key').primaryKey(),
	description: text('description').notNull()
});

export const role = pgTable(
	'role',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id),
		key: text('key').notNull(),
		name: text('name').notNull(),
		description: text('description'),
		/** Protege contra exclusão acidental. NÃO congela as permissões. */
		isSystem: boolean('is_system').notNull().default(false),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [uniqueIndex('role_team_key_idx').on(t.teamId, t.key)]
);

export const rolePermission = pgTable(
	'role_permission',
	{
		roleId: uuid('role_id')
			.notNull()
			.references(() => role.id, { onDelete: 'cascade' }),
		permissionKey: text('permission_key')
			.notNull()
			.references(() => permission.key, { onDelete: 'cascade' })
	},
	(t) => [uniqueIndex('role_permission_idx').on(t.roleId, t.permissionKey)]
);

export const personRole = pgTable(
	'person_role',
	{
		id: pk(),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		roleId: uuid('role_id')
			.notNull()
			.references(() => role.id, { onDelete: 'cascade' }),

		/** 'global' | 'group' | 'self' — o eixo de pertencimento (seção 5.2). */
		scopeType: text('scope_type').notNull(),
		/** Id do grupo quando scopeType = 'group'. Nulo nos demais. */
		scopeId: uuid('scope_id'),

		grantedByPersonId: uuid('granted_by_person_id').references(() => person.id),
		expiresAt: timestamp('expires_at', { withTimezone: true }),
		createdAt: createdAt()
	},
	(t) => [
		index('person_role_person_idx').on(t.personId),
		// Unicidade com NULL não funciona no Postgres, então são dois índices parciais.
		uniqueIndex('person_role_scoped_idx')
			.on(t.personId, t.roleId, t.scopeType, t.scopeId)
			.where(sql`${t.scopeId} is not null`),
		uniqueIndex('person_role_unscoped_idx')
			.on(t.personId, t.roleId, t.scopeType)
			.where(sql`${t.scopeId} is null`)
	]
);

// ---------------------------------------------------------------------------
// Sistema — configurações, chaves de funcionalidade e auditoria
// ---------------------------------------------------------------------------

export const setting = pgTable(
	'setting',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id),
		key: text('key').notNull(),
		value: jsonb('value').notNull(),
		/** 'global' | 'group' | 'person' */
		scopeType: text('scope_type').notNull().default('global'),
		scopeId: uuid('scope_id'),
		updatedByPersonId: uuid('updated_by_person_id').references(() => person.id),
		updatedAt: updatedAt()
	},
	(t) => [
		uniqueIndex('setting_scoped_idx')
			.on(t.teamId, t.key, t.scopeType, t.scopeId)
			.where(sql`${t.scopeId} is not null`),
		uniqueIndex('setting_unscoped_idx')
			.on(t.teamId, t.key, t.scopeType)
			.where(sql`${t.scopeId} is null`)
	]
);

/**
 * Chaves de funcionalidade. TODAS nascem desligadas (RN-29): o estado padrão
 * de instalação é o sistema menos burocrático possível, e ligar cada controle
 * é uma decisão consciente da liderança.
 */
export const featureFlag = pgTable(
	'feature_flag',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id),
		key: text('key').notNull(),
		enabled: boolean('enabled').notNull().default(false),
		description: text('description'),
		updatedByPersonId: uuid('updated_by_person_id').references(() => person.id),
		updatedAt: updatedAt()
	},
	(t) => [uniqueIndex('feature_flag_team_key_idx').on(t.teamId, t.key)]
);

/**
 * Auditoria append-only (RN-28).
 *
 * Gatilhos do banco recusam UPDATE e DELETE nesta tabela (migração 0001), menos
 * para tirar o nome de quem foi excluído definitivamente (migração 0028).
 */
export const auditLog = pgTable(
	'audit_log',
	{
		id: pk(),
		teamId: uuid('team_id').references(() => team.id),
		actorPersonId: uuid('actor_person_id').references(() => person.id),
		action: text('action').notNull(),
		entity: text('entity').notNull(),
		entityId: uuid('entity_id'),
		before: jsonb('before'),
		after: jsonb('after'),
		ip: text('ip'),
		userAgent: text('user_agent'),
		at: timestamp('at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		index('audit_log_at_idx').on(t.at),
		index('audit_log_entity_idx').on(t.entity, t.entityId),
		index('audit_log_actor_idx').on(t.actorPersonId)
	]
);

// ---------------------------------------------------------------------------
// Redefinição de senha e solicitação de cadastro (Opção B: API separada)
// ---------------------------------------------------------------------------

/**
 * Tokens de redefinição de senha ("esqueci minha senha").
 * Expiram em 15 minutos e são de uso único.
 */
export const senhaReset = pgTable(
	'senha_reset',
	{
		id: pk(),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		token: text('token').notNull().unique(),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		usedAt: timestamp('used_at', { withTimezone: true }),
		createdAt: createdAt()
	},
	(t) => [index('senha_reset_person_idx').on(t.personId)]
);

/**
 * Solicitações de cadastro pendentes de convite do conselheiro.
 * O produto Eagles não permite cadastro livre: o conselheiro gera o convite.
 */
export const cadastroPendente = pgTable(
	'cadastro_pendente',
	{
		id: pk(),
		nome: text('nome').notNull(),
		email: text('email').notNull(),
		telefone: text('telefone'),
		criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [uniqueIndex('cadastro_pendente_email_idx').on(t.email)]
);

/**
 * Link de cadastro da equipe: vai no grupo do WhatsApp para as pessoas
 * preencherem a própria ficha. Um ativo por equipe; trocar o link desativa o
 * anterior (links já enviados param de funcionar).
 *
 * O token fica em texto: este link é público por natureza (vai num grupo) e
 * só permite ENVIAR uma ficha para a fila de revisão, nunca entrar no app.
 * A liderança precisa poder copiá-lo de novo a qualquer momento.
 */
export const linkCadastro = pgTable(
	'link_cadastro',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		token: text('token').notNull(),
		criadoPorPersonId: uuid('criado_por_person_id').references(() => person.id, {
			onDelete: 'set null'
		}),
		expiraEm: timestamp('expira_em', { withTimezone: true }),
		desativadoEm: timestamp('desativado_em', { withTimezone: true }),
		desativadoPorPersonId: uuid('desativado_por_person_id').references(() => person.id, {
			onDelete: 'set null'
		}),
		criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		uniqueIndex('link_cadastro_token_idx').on(t.token),
		uniqueIndex('link_cadastro_ativo_idx')
			.on(t.teamId)
			.where(sql`${t.desativadoEm} is null`)
	]
);

/**
 * Ficha enviada pelo link, aguardando revisão (decisão do usuário,
 * 30/11/2026: fila de revisão). Só vira pessoa quando alguém aprova.
 *
 * Minimização (LGPD): decidida a ficha (aprovada ou descartada), os dados
 * pessoais daqui são apagados. Na aprovação eles já foram para a ficha da
 * pessoa; no descarte, não há por que guardá-los. Fica o nome e quem decidiu.
 */
export const cadastroRecebido = pgTable(
	'cadastro_recebido',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		linkId: uuid('link_id').references(() => linkCadastro.id, { onDelete: 'set null' }),
		/** 'pendente' | 'aprovado' | 'descartado' */
		status: text('status').notNull().default('pendente'),
		nome: text('nome').notNull(),
		nascimento: date('nascimento'),
		/** 16 ou 17 anos na data do envio: ficha reduzida (ADR 0003). */
		menor: boolean('menor').notNull().default(false),
		email: text('email'),
		telefone: text('telefone'),
		/** O restante da ficha, validado no envio (ver `$server/cadastro/ficha`). */
		respostas: jsonb('respostas'),
		/** Quando a pessoa (maior de idade) aceitou o uso dos dados descrito no link. */
		aceiteEm: timestamp('aceite_em', { withTimezone: true }),
		/**
		 * Foto da pessoa (maior de idade), já comprimida, até a decisão: na
		 * aprovação vira a foto de perfil; aprovar ou descartar apaga as duas.
		 */
		fotoBase64: text('foto_base64'),
		fotoMime: text('foto_mime'),
		criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
		decididoEm: timestamp('decidido_em', { withTimezone: true }),
		decididoPorPersonId: uuid('decidido_por_person_id').references(() => person.id, {
			onDelete: 'set null'
		}),
		/** A pessoa criada ou completada na aprovação. */
		personId: uuid('person_id').references(() => person.id, { onDelete: 'set null' }),
		motivoDescarte: text('motivo_descarte')
	},
	(t) => [index('cadastro_recebido_fila_idx').on(t.teamId, t.status, t.criadoEm)]
);

// ---------------------------------------------------------------------------
// Edições do Outside configuráveis pela liderança (tempo de equipe / cadastro)
// ---------------------------------------------------------------------------

export const outsideEdition = pgTable(
	'outside_edition',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		year: integer('year').notNull(),
		name: text('name').notNull(),
		position: integer('position').notNull().default(0),
		archivedAt: timestamp('archived_at', { withTimezone: true }),
		createdByPersonId: uuid('created_by_person_id').references(() => person.id, {
			onDelete: 'set null'
		}),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [index('outside_edition_team_year_idx').on(t.teamId, t.year, t.position)]
);

// ---------------------------------------------------------------------------
// Módulo 02 — Pessoas: perfil estendido e histórico de evolução de status
// ---------------------------------------------------------------------------

/**
 * Perfil estendido da pessoa. Campos opcionais do cadastro progressivo.
 * A pessoa existe sem perfil completo (RN-01); preenchimento é progressivo.
 */
export const personProfile = pgTable(
	'person_profile',
	{
		id: pk(),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),

		// Contato
		phone: text('phone'),
		whatsapp: text('whatsapp'),
		email: text('email'),

		// Identidade
		birthDate: date('birth_date'),
		photoUrl: text('photo_url'),
		/** Como a pessoa gosta de ser chamada no app (apelido, nome abreviado...). Opcional. */
		apelido: text('apelido'),

		// Relacionamento e família
		relationshipStatus: text('relationship_status'), // solteiro, namorado, casado, etc.
		siblings: text('siblings'), // nomes dos irmãos
		familyTies: text('family_ties'), // vínculos familiares na comunidade

		// Pertencimento
		groupId: uuid('group_id'), // grupo/PG atual (opcional até ser atribuído)
		roleKey: text('role_key'), // função dentro do grupo (opcional)
		status: text('status').notNull().default('visitante'), // visitante, recorrente, membro, conselheiro, lider
		joinedAt: timestamp('joined_at', { withTimezone: true }), // data de entrada como membro

		// Participação
		frequency: integer('frequency').notNull().default(0),
		notes: text('notes'),

		// Região (cadastro pelo link). Só o CEP é perguntado; bairro, cidade e
		// UF vêm do ViaCEP. Finalidade dita à pessoa: logística e escolha dos
		// locais das programações mais perto de quem participa.
		cep: text('cep'),
		bairro: text('bairro'),
		cidade: text('cidade'),
		uf: text('uf'),

		// Para conhecer quem chega (cadastro pelo link). Tudo opcional.
		/** 'amigo' | 'redes' | 'igreja' | 'evento' | 'outro' (ver `$shared/cadastro`). */
		comoConheceu: text('como_conheceu'),
		convidadoPor: text('convidado_por'),
		/** Ano em que entrou na equipe (2015..ano atual). Sincronizado com a edição do Outside quando houver. */
		entradaAno: integer('entrada_ano'),
		/** Edição do Outside pela qual entrou na equipe (configurável pela liderança). */
		entradaOutsideId: uuid('entrada_outside_id').references(() => outsideEdition.id, {
			onDelete: 'set null'
		}),
		/** True quando a pessoa marcou explicitamente "Ainda não fui a um Outside". */
		aindaSemOutside: boolean('ainda_sem_outside'),
		/** Dias da semana em que pode ir ao PG: 'seg'...'dom'. */
		diasDisponiveis: text('dias_disponiveis').array(),
		/** 'manha' | 'tarde' | 'noite'. */
		turnosDisponiveis: text('turnos_disponiveis').array(),
		temConducao: boolean('tem_conducao'),
		podeDarCarona: boolean('pode_dar_carona'),
		/** Chaves de `TALENTOS` em `$shared/cadastro`. */
		talentos: text('talentos').array(),

		// Responsável por quem tem 16 ou 17 anos (ADR 0003): o contato do adulto
		// que responde pelo menor, não o do menor.
		responsavelNome: text('responsavel_nome'),
		responsavelTelefone: text('responsavel_telefone'),

		/** O último aviso dado à liderança sobre a pessoa, para não repetir (`$server/presenca/acompanhamento`). */
		avisoAcompanhamento: text('aviso_acompanhamento').$type<Sinal>(),

		/** Os emblemas que a pessoa escolheu para a carta; nula enquanto não escolhe. */
		emblemasNaCarta: uuid('emblemas_na_carta').array(),

		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [
		uniqueIndex('person_profile_person_idx').on(t.personId),
		index('person_profile_status_idx').on(t.status),
		index('person_profile_group_idx').on(t.groupId),
		index('person_profile_entrada_ano_idx').on(t.entradaAno),
		index('person_profile_entrada_outside_idx').on(t.entradaOutsideId)
	]
);

/**
 * Histórico de evolução de status da pessoa.
 * Registra cada transição: primeiro contato, participação em PGs, evento,
 * mudança de status, entrada nos Eagles, mudança de equipe, etc.
 */
export const personStatusHistory = pgTable(
	'person_status_history',
	{
		id: pk(),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		fromStatus: text('from_status'),
		toStatus: text('to_status').notNull(),
		reason: text('reason'), // motivação da mudança
		changedByPersonId: uuid('changed_by_person_id').references(() => person.id),
		eventId: uuid('event_id'), // evento relacionado (quando aplicável)
		groupId: uuid('group_id'), // grupo relacionado (quando aplicável)
		occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
		createdAt: createdAt()
	},
	(t) => [
		index('person_status_history_person_idx').on(t.personId),
		index('person_status_history_occurred_idx').on(t.occurredAt)
	]
);

// ---------------------------------------------------------------------------
// Módulo 04 — Grupos/PGs
// ---------------------------------------------------------------------------

/**
 * Grupos/PGs — divisões organizacionais dos membros.
 * Não representam níveis hierárquicos; todos os membros de um grupo possuem
 * essencialmente o mesmo nível de permissão.
 */
export const group = pgTable(
	'group',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		slug: text('slug').notNull(),
		description: text('description'),
		createdByPersonId: uuid('created_by_person_id').references(() => person.id),
		/**
		 * "Excluir" um PG é arquivá-lo: some das listas e não recebe ninguém,
		 * mas eventos, escalas e o histórico de quem passou por ele continuam
		 * apontando para um grupo que existe. Só arquiva PG vazio.
		 */
		archivedAt: timestamp('archived_at', { withTimezone: true }),
		archivedByPersonId: uuid('archived_by_person_id').references(() => person.id),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [
		index('group_team_idx').on(t.teamId),
		uniqueIndex('group_team_slug_idx').on(t.teamId, t.slug)
	]
);

/**
 * Vínculo pessoa ↔ grupo. Uma pessoa pertence a apenas um grupo por vez.
 */
export const groupMember = pgTable(
	'group_member',
	{
		id: pk(),
		groupId: uuid('group_id')
			.notNull()
			.references(() => group.id, { onDelete: 'cascade' }),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		roleKey: text('role_key'), // função dentro do grupo (opcional)
		joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [
		index('group_member_group_idx').on(t.groupId),
		index('group_member_person_idx').on(t.personId),
		uniqueIndex('group_member_person_unique_idx').on(t.personId) // uma pessoa, um grupo por vez
	]
);

/**
 * Histórico de PG: cada entrada, saída e transferência (seção 5: os grupos
 * são reorganizados ao longo do ano, e isso precisa ficar contado).
 *
 * `group_member` guarda só o PG ATUAL; aqui fica o caminho. Append-only,
 * garantido por gatilho no banco, como a auditoria.
 *
 * `fromGroupId` nulo = entrou sem vir de PG nenhum; `toGroupId` nulo = saiu
 * de todos os PGs.
 */
export const groupMemberHistory = pgTable(
	'group_member_history',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		fromGroupId: uuid('from_group_id').references(() => group.id),
		toGroupId: uuid('to_group_id').references(() => group.id),
		reason: text('reason'),
		/** 'cadastro' | 'manual' | 'ia' (sugestão da IA aceita por alguém). */
		origin: text('origin').notNull().default('manual'),
		changedByPersonId: uuid('changed_by_person_id').references(() => person.id),
		occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		index('group_member_history_person_idx').on(t.personId, t.occurredAt),
		index('group_member_history_to_idx').on(t.toGroupId, t.occurredAt),
		index('group_member_history_from_idx').on(t.fromGroupId, t.occurredAt)
	]
);

// ---------------------------------------------------------------------------
// Módulo 05 — Eventos
// ---------------------------------------------------------------------------

/**
 * Tipos de evento configuráveis (reunião, encontro, PG, Outside, viagem,
 * acampamento, treinamento, ação social, etc.).
 */
export const eventType = pgTable(
	'event_type',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		slug: text('slug').notNull(),
		description: text('description'),
		color: text('color').default('#A91825'),
		/**
		 * Tipo desativado não aparece para novos eventos, mas continua valendo
		 * para os que já o usam. Não existe exclusão: apagar um tipo apagaria
		 * (ou órfanaria) o histórico de eventos dele.
		 */
		active: boolean('active').notNull().default(true),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [
		index('event_type_team_idx').on(t.teamId),
		uniqueIndex('event_type_team_slug_idx').on(t.teamId, t.slug)
	]
);

/**
 * Eventos e compromissos dos Eagles.
 */
export const event = pgTable(
	'event',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		eventTypeId: uuid('event_type_id')
			.notNull()
			.references(() => eventType.id),
		title: text('title').notNull(),
		description: text('description'),
		startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
		endsAt: timestamp('ends_at', { withTimezone: true }),
		location: text('location'),
		/** Link opcional do local (Google Maps / Waze, https://, até 500 chars). */
		locationUrl: text('location_url'),
		responsiblePersonId: uuid('responsible_person_id').references(() => person.id),
		/** Subgrupo anfitrião (ex.: PG que se reúne). Não é o público-alvo. */
		groupId: uuid('group_id').references(() => group.id),
		/**
		 * Público-alvo (RF-05.5): `all` = equipe toda, `groups` = subgrupos
		 * escolhidos, `people` = pessoas escolhidas. Os alvos ficam em
		 * `event_audience`; `all` não tem linhas.
		 */
		audienceScope: text('audience_scope').notNull().default('all'),
		status: text('status').notNull().default('scheduled'), // scheduled, ongoing, completed, cancelled
		/**
		 * Cancelar não apaga nada: as confirmações de presença ficam no
		 * histórico (decisão do usuário, ciclo 1 do M05). Estes campos dizem
		 * quem cancelou, quando e por quê; são limpos se o evento for reativado.
		 */
		cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
		cancelledByPersonId: uuid('cancelled_by_person_id').references(() => person.id),
		cancelReason: text('cancel_reason'),
		rsvpEnabled: boolean('rsvp_enabled').notNull().default(true),
		rsvpOptions: jsonb('rsvp_options')
			.notNull()
			.default([
				{ key: 'confirmado', label: 'Confirmado' },
				{ key: 'talvez', label: 'Talvez' },
				{ key: 'nao_vou', label: 'Não vou' },
				{ key: 'atrasado', label: 'Chegarei atrasado' },
				{ key: 'convidado', label: 'Vou levar convidado' }
			]),
		/** Série recorrente a que a ocorrência pertence (Onda 4); null = evento avulso. */
		seriesId: uuid('series_id').references(() => eventSeries.id, { onDelete: 'set null' }),
		/** Posição da ocorrência na série (0, 1, 2…). */
		seriesIndex: integer('series_index'),
		/** Texto próprio do convite (até 2000 caracteres); null = texto padrão gerado na hora. */
		conviteTexto: text('convite_texto'),
		/** Arte do convite, já limpa pelo container de mídias (`file_asset` de escopo `evento_convite`). */
		conviteArquivoId: uuid('convite_arquivo_id').references(() => fileAsset.id, {
			onDelete: 'set null'
		}),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [
		index('event_team_idx').on(t.teamId),
		index('event_type_idx').on(t.eventTypeId),
		index('event_starts_at_idx').on(t.startsAt),
		index('event_group_idx').on(t.groupId),
		index('event_series_starts_idx').on(t.seriesId, t.startsAt),
		uniqueIndex('event_series_index_unique_idx')
			.on(t.seriesId, t.seriesIndex)
			.where(sql`${t.seriesId} is not null`)
	]
);

/**
 * Público-alvo de um evento (RF-05.5). Cada linha aponta para UM alvo:
 * um subgrupo (`group_id`) ou uma pessoa (`person_id`), nunca os dois.
 *
 * `event.audience_scope = 'all'` não usa esta tabela. A restrição garante que
 * não existam linhas órfãs quando o escopo é "todos".
 */
export const eventAudience = pgTable(
	'event_audience',
	{
		id: pk(),
		eventId: uuid('event_id')
			.notNull()
			.references(() => event.id, { onDelete: 'cascade' }),
		groupId: uuid('group_id').references(() => group.id, { onDelete: 'cascade' }),
		personId: uuid('person_id').references(() => person.id, { onDelete: 'cascade' }),
		createdAt: createdAt()
	},
	(t) => [
		index('event_audience_event_idx').on(t.eventId),
		index('event_audience_group_idx').on(t.groupId),
		index('event_audience_person_idx').on(t.personId),
		uniqueIndex('event_audience_group_unique_idx').on(t.eventId, t.groupId),
		uniqueIndex('event_audience_person_unique_idx').on(t.eventId, t.personId)
	]
);

/**
 * RSVP / inscrições em eventos.
 * Cada pessoa pode ter apenas uma resposta por evento.
 */
export const eventRegistration = pgTable(
	'event_registration',
	{
		id: pk(),
		eventId: uuid('event_id')
			.notNull()
			.references(() => event.id, { onDelete: 'cascade' }),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		option: text('option').notNull(), // chave do rsvpOptions
		guests: integer('guests').notNull().default(0), // número de convidados (para 'vou levar convidado')
		notes: text('notes'),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [
		index('event_registration_event_idx').on(t.eventId),
		index('event_registration_person_idx').on(t.personId),
		uniqueIndex('event_registration_person_event_unique_idx').on(t.personId, t.eventId)
	]
);

/**
 * Histórico de respostas de presença (RN-12): cada resposta dada, inclusive as
 * que foram trocadas depois. `event_registration` guarda só a resposta ATUAL;
 * aqui fica o caminho ("confirmou na segunda, desmarcou na quinta").
 *
 * Append-only, garantido por gatilho no banco. Observações não são copiadas:
 * o histórico responde "o que respondeu e quando", não guarda texto livre.
 */
export const rsvpHistory = pgTable(
	'rsvp_history',
	{
		id: pk(),
		eventId: uuid('event_id')
			.notNull()
			.references(() => event.id, { onDelete: 'cascade' }),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		option: text('option').notNull(),
		guests: integer('guests').notNull().default(0),
		/** Quem registrou a resposta (hoje, sempre a própria pessoa). */
		answeredByPersonId: uuid('answered_by_person_id').references(() => person.id),
		answeredAt: timestamp('answered_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [index('rsvp_history_event_person_idx').on(t.eventId, t.personId, t.answeredAt)]
);

// ---------------------------------------------------------------------------
// Módulo 06 — Presença e Check-in
// ---------------------------------------------------------------------------

/**
 * Presença efetiva em eventos.
 * Separada do RSVP: uma pessoa pode confirmar presença no RSVP mas não comparecer,
 * ou comparecer sem ter confirmado.
 */
export const presence = pgTable(
	'presence',
	{
		id: pk(),
		eventId: uuid('event_id')
			.notNull()
			.references(() => event.id, { onDelete: 'cascade' }),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		/**
		 * 'present' - compareceu
		 * 'absent' - não compareceu (marcado pelo conselheiro)
		 * 'late' - chegou atrasado
		 */
		status: text('status').notNull().default('present'),
		/**
		 * Como a presença foi registrada:
		 * 'manual' - conselheiro marcou
		 * 'qr_code' - check-in via QR Code
		 * 'self' - própria pessoa confirmou no app
		 */
		registrationMethod: text('registration_method').notNull().default('manual'),
		registeredByPersonId: uuid('registered_by_person_id').references(() => person.id),
		registeredAt: timestamp('registered_at', { withTimezone: true }).notNull().defaultNow(),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [
		index('presence_event_idx').on(t.eventId),
		index('presence_person_idx').on(t.personId),
		uniqueIndex('presence_person_event_unique_idx').on(t.personId, t.eventId)
	]
);

/**
 * Check-in por QR Code (funcionalidade opcional).
 * Gera um código único por evento que expira após um tempo.
 * Apenas pessoas presentes no local podem escanear.
 */
export const eventCheckin = pgTable(
	'event_checkin',
	{
		id: pk(),
		eventId: uuid('event_id')
			.notNull()
			.references(() => event.id, { onDelete: 'cascade' }),
		/**
		 * Código QR gerado para este evento.
		 * Expira após checkinExpiresAt.
		 */
		qrCode: text('qr_code').notNull().unique(),
		/**
		 * Quando o QR Code expira. Após isso, não pode mais ser usado.
		 */
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		/**
		 * Se o QR Code está ativo (pode ser desativado antecipadamente).
		 */
		isActive: boolean('is_active').notNull().default(true),
		createdByPersonId: uuid('created_by_person_id').references(() => person.id),
		createdAt: createdAt()
	},
	(t) => [
		index('event_checkin_event_idx').on(t.eventId),
		index('event_checkin_qr_idx').on(t.qrCode)
	]
);

/**
 * Registro de uso de QR Code (quem escaneou, quando e de onde).
 */
export const checkinScan = pgTable(
	'checkin_scan',
	{
		id: pk(),
		checkinId: uuid('checkin_id')
			.notNull()
			.references(() => eventCheckin.id, { onDelete: 'cascade' }),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		scannedAt: timestamp('scanned_at', { withTimezone: true }).notNull().defaultNow(),
		ipAddress: text('ip_address'),
		userAgent: text('user_agent')
	},
	(t) => [
		index('checkin_scan_checkin_idx').on(t.checkinId),
		index('checkin_scan_person_idx').on(t.personId)
	]
);

// ---------------------------------------------------------------------------
// Relações
// ---------------------------------------------------------------------------

export const personRelations = relations(person, ({ one, many }) => ({
	team: one(team, { fields: [person.teamId], references: [team.id] }),
	account: one(userAccount, { fields: [person.id], references: [userAccount.personId] }),
	roles: many(personRole),
	senhaResets: many(senhaReset),
	profile: one(personProfile, { fields: [person.id], references: [personProfile.personId] }),
	statusHistory: many(personStatusHistory),
	groupMemberships: many(groupMember),
	eventRegistrations: many(eventRegistration),
	presences: many(presence),
	checkinScans: many(checkinScan)
}));

export const userAccountRelations = relations(userAccount, ({ one, many }) => ({
	person: one(person, { fields: [userAccount.personId], references: [person.id] }),
	sessions: many(session)
}));

export const sessionRelations = relations(session, ({ one }) => ({
	account: one(userAccount, { fields: [session.accountId], references: [userAccount.id] })
}));

export const roleRelations = relations(role, ({ many }) => ({
	permissions: many(rolePermission),
	assignments: many(personRole)
}));

export const rolePermissionRelations = relations(rolePermission, ({ one }) => ({
	role: one(role, { fields: [rolePermission.roleId], references: [role.id] }),
	permission: one(permission, {
		fields: [rolePermission.permissionKey],
		references: [permission.key]
	})
}));

export const personRoleRelations = relations(personRole, ({ one }) => ({
	person: one(person, { fields: [personRole.personId], references: [person.id] }),
	role: one(role, { fields: [personRole.roleId], references: [role.id] })
}));

export const senhaResetRelations = relations(senhaReset, ({ one }) => ({
	person: one(person, { fields: [senhaReset.personId], references: [person.id] })
}));

export const groupRelations = relations(group, ({ one, many }) => ({
	team: one(team, { fields: [group.teamId], references: [team.id] }),
	createdBy: one(person, { fields: [group.createdByPersonId], references: [person.id] }),
	members: many(groupMember)
}));

export const groupMemberRelations = relations(groupMember, ({ one }) => ({
	group: one(group, { fields: [groupMember.groupId], references: [group.id] }),
	person: one(person, { fields: [groupMember.personId], references: [person.id] })
}));

export const eventTypeRelations = relations(eventType, ({ one, many }) => ({
	team: one(team, { fields: [eventType.teamId], references: [team.id] }),
	events: many(event)
}));

export const eventRelations = relations(event, ({ one, many }) => ({
	team: one(team, { fields: [event.teamId], references: [team.id] }),
	type: one(eventType, { fields: [event.eventTypeId], references: [eventType.id] }),
	responsible: one(person, { fields: [event.responsiblePersonId], references: [person.id] }),
	group: one(group, { fields: [event.groupId], references: [group.id] }),
	registrations: many(eventRegistration),
	presences: many(presence),
	checkins: many(eventCheckin),
	audience: many(eventAudience)
}));

export const eventAudienceRelations = relations(eventAudience, ({ one }) => ({
	event: one(event, { fields: [eventAudience.eventId], references: [event.id] }),
	group: one(group, { fields: [eventAudience.groupId], references: [group.id] }),
	person: one(person, { fields: [eventAudience.personId], references: [person.id] })
}));

export const eventRegistrationRelations = relations(eventRegistration, ({ one }) => ({
	event: one(event, { fields: [eventRegistration.eventId], references: [event.id] }),
	person: one(person, { fields: [eventRegistration.personId], references: [person.id] })
}));

export const presenceRelations = relations(presence, ({ one }) => ({
	event: one(event, { fields: [presence.eventId], references: [event.id] }),
	person: one(person, { fields: [presence.personId], references: [person.id] }),
	registeredBy: one(person, { fields: [presence.registeredByPersonId], references: [person.id] })
}));

export const eventCheckinRelations = relations(eventCheckin, ({ one, many }) => ({
	event: one(event, { fields: [eventCheckin.eventId], references: [event.id] }),
	createdBy: one(person, { fields: [eventCheckin.createdByPersonId], references: [person.id] }),
	scans: many(checkinScan)
}));

export const checkinScanRelations = relations(checkinScan, ({ one }) => ({
	checkin: one(eventCheckin, { fields: [checkinScan.checkinId], references: [eventCheckin.id] }),
	person: one(person, { fields: [checkinScan.personId], references: [person.id] })
}));

// ---------------------------------------------------------------------------
// Módulo 07 - Responsabilidades e Escalas
// ---------------------------------------------------------------------------

/**
 * Tipos de responsabilidade configuráveis (palestra, música, alimentação,
 * organização, recepção, etc.). Configuráveis por líderes e conselheiros.
 */
export const responsabilidade = pgTable(
	'responsabilidade',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		nome: text('nome').notNull(),
		descricao: text('descricao'),
		/** Intervalo mínimo em dias entre repetições da mesma pessoa (RF-07.6 / RN-19). */
		intervaloMinimoDias: integer('intervalo_minimo_dias').notNull().default(14),
		ativo: boolean('ativo').notNull().default(true),
		ordem: integer('ordem').notNull().default(0),
		/**
		 * Tipo de evento em que esta responsabilidade aparece como categoria fixa
		 * (ex.: as categorias do PG). Null = responsabilidade comum da escala.
		 */
		tipoEventoId: uuid('tipo_evento_id').references(() => eventType.id, { onDelete: 'set null' }),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [
		index('responsabilidade_team_idx').on(t.teamId),
		index('responsabilidade_tipo_evento_idx').on(t.tipoEventoId),
		uniqueIndex('responsabilidade_team_nome_idx').on(t.teamId, t.nome)
	]
);

/**
 * Escala de responsabilidades para um evento específico.
 * Define quem é responsável por quê em cada evento.
 */
export const escala = pgTable(
	'escala',
	{
		id: pk(),
		eventId: uuid('event_id')
			.notNull()
			.references(() => event.id, { onDelete: 'cascade' }),
		responsabilidadeId: uuid('responsabilidade_id')
			.notNull()
			.references(() => responsabilidade.id, { onDelete: 'cascade' }),
		/** Pessoa do app; null quando o item tem nome digitado (o banco exige um dos dois). */
		personId: uuid('person_id').references(() => person.id, { onDelete: 'cascade' }),
		/**
		 * Nome digitado à mão para quem não tem cadastro (ou "todos"). Sempre
		 * confirmado e manual: sem notificação, troca, "Minhas escalas" nem gerador.
		 */
		nomeLivre: text('nome_livre'),
		/** `lower(nome_livre)`, gerada pelo banco: base do índice que impede nome repetido. */
		nomeLivreChave: text('nome_livre_chave').generatedAlwaysAs(sql`lower("nome_livre")`),
		/** 'proposta' | 'confirmada' | 'trocada' | 'cumprida' */
		status: text('status').notNull().default('confirmada'),
		/** 'manual' | 'gerada' */
		origem: text('origem').notNull().default('manual'),
		/** Agrupa itens gerados juntos para revisão e confirmação humana (RN-18). */
		propostaId: uuid('proposta_id'),
		/** Pessoa que assumiu em caso de troca (RF-07.5). */
		substituidoPorPersonId: uuid('substituido_por_person_id').references(() => person.id),
		confirmadoPorPersonId: uuid('confirmado_por_person_id').references(() => person.id),
		confirmadoEm: timestamp('confirmado_em', { withTimezone: true }),
		/** 'posso' | 'nao_posso', dito pela própria pessoa; nula enquanto ela não responde. */
		resposta: text('resposta').$type<RespostaDaEscala>(),
		/** Por que não pode (opcional). Só para a pessoa e para quem cuida da escala. */
		motivoResposta: text('motivo_resposta'),
		respondidoEm: timestamp('respondido_em', { withTimezone: true }),
		ordem: integer('ordem').notNull().default(0),
		observacoes: text('observacoes'),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [
		index('escala_event_idx').on(t.eventId),
		index('escala_person_idx').on(t.personId),
		index('escala_proposta_idx').on(t.propostaId),
		uniqueIndex('escala_event_responsabilidade_person_ativa_idx')
			.on(t.eventId, t.responsabilidadeId, t.personId)
			.where(sql`${t.status} <> 'trocada'`),
		uniqueIndex('escala_event_responsabilidade_nome_ativo_idx')
			.on(t.eventId, t.responsabilidadeId, t.nomeLivreChave)
			.where(sql`${t.nomeLivreChave} is not null and ${t.status} <> 'trocada'`)
	]
);

/**
 * Histórico de alterações de escala (quem escalou quem, quando e por que).
 */
export const escalaHistorico = pgTable(
	'escala_historico',
	{
		id: pk(),
		escalaId: uuid('escala_id')
			.notNull()
			.references(() => escala.id, { onDelete: 'cascade' }),
		acao: text('acao').notNull(), // 'adicionada', 'removida', 'alterada'
		pessoaAlvoId: uuid('pessoa_alvo_id').references(() => person.id),
		alteradoPorPersonId: uuid('alterado_por_person_id').references(() => person.id),
		observacoes: text('observacoes'),
		createdAt: createdAt()
	},
	(t) => [
		index('escala_historico_escala_idx').on(t.escalaId),
		index('escala_historico_pessoa_alvo_idx').on(t.pessoaAlvoId),
		index('escala_historico_alterado_por_idx').on(t.alteradoPorPersonId)
	]
);

export const responsabilidadeRelations = relations(responsabilidade, ({ one, many }) => ({
	team: one(team, { fields: [responsabilidade.teamId], references: [team.id] }),
	escalas: many(escala)
}));

export const escalaRelations = relations(escala, ({ one, many }) => ({
	evento: one(event, { fields: [escala.eventId], references: [event.id] }),
	responsabilidade: one(responsabilidade, {
		fields: [escala.responsabilidadeId],
		references: [responsabilidade.id]
	}),
	pessoa: one(person, { fields: [escala.personId], references: [person.id] }),
	historico: many(escalaHistorico)
}));

// ---------------------------------------------------------------------------
// Módulo 08 — Comunicação (RF-09.1 a RF-09.5, F6, RN-29, RN-33)
// ---------------------------------------------------------------------------

/**
 * Anúncios internos com público-alvo (todos, grupo específico ou status).
 */
export const announcement = pgTable(
	'announcement',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		body: text('body').notNull(),
		/** 'all' | 'group' | 'status' | 'role' */
		audienceScope: text('audience_scope').notNull().default('all'),
		/** Grupo alvo quando audienceScope = 'group'. */
		groupId: uuid('group_id').references(() => group.id, { onDelete: 'set null' }),
		/** Status alvo quando audienceScope = 'status' (ex.: 'membro', 'conselheiro'). */
		targetStatus: text('target_status'),
		/** Papel RBAC alvo quando audienceScope = 'role' (ex.: 'conselheiro', 'lider'). */
		targetRoleKey: text('target_role_key'),
		/** Evento opcional vinculado ao aviso. */
		eventId: uuid('event_id').references(() => event.id, { onDelete: 'set null' }),
		/** 'draft' | 'published' | 'archived' */
		status: text('status').notNull().default('draft'),
		authorPersonId: uuid('author_person_id')
			.notNull()
			.references(() => person.id),
		publishedAt: timestamp('published_at', { withTimezone: true }),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [
		index('announcement_team_idx').on(t.teamId),
		index('announcement_status_idx').on(t.teamId, t.status),
		index('announcement_group_idx').on(t.groupId)
	]
);

/**
 * Modelos de mensagem reutilizáveis com variáveis ({{evento}}, {{data}}, {{local}}, {{escala}}, {{grupo}}).
 */
export const messageTemplate = pgTable(
	'message_template',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		/** 'evento' | 'escala' | 'lembrete' | 'aviso' */
		category: text('category').notNull().default('aviso'),
		content: text('content').notNull(),
		active: boolean('active').notNull().default(true),
		createdByPersonId: uuid('created_by_person_id').references(() => person.id),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [
		index('message_template_team_idx').on(t.teamId),
		uniqueIndex('message_template_team_name_idx').on(t.teamId, t.name)
	]
);

/**
 * Preferências de notificação por pessoa (RF-09.4 / Fluxo F6).
 * Respeita janela de silêncio (padrão 22h–7h) e limite diário anti-excesso.
 */
export const notificationPreference = pgTable(
	'notification_preference',
	{
		id: pk(),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		announcementsEnabled: boolean('announcements_enabled').notNull().default(true),
		eventRemindersEnabled: boolean('event_reminders_enabled').notNull().default(true),
		rsvpRemindersEnabled: boolean('rsvp_reminders_enabled').notNull().default(true),
		responsibilityRemindersEnabled: boolean('responsibility_reminders_enabled')
			.notNull()
			.default(true),
		/** Hora de início da janela de silêncio (0-23, padrão 22h — F6). */
		quietStartHour: integer('quiet_start_hour').notNull().default(22),
		/** Hora de fim da janela de silêncio (0-23, padrão 7h — F6). */
		quietEndHour: integer('quiet_end_hour').notNull().default(7),
		/** Entrega em segundo plano via Web Push quando o navegador está inscrito. */
		pushEnabled: boolean('push_enabled').notNull().default(true),
		/** Entrega direta de lembretes e avisos via WhatsApp (quando conectado pelo Master). */
		whatsappEnabled: boolean('whatsapp_enabled').notNull().default(true),
		updatedAt: updatedAt()
	},
	(t) => [uniqueIndex('notification_preference_person_idx').on(t.personId)]
);

export const announcementRelations = relations(announcement, ({ one }) => ({
	team: one(team, { fields: [announcement.teamId], references: [team.id] }),
	group: one(group, { fields: [announcement.groupId], references: [group.id] }),
	event: one(event, { fields: [announcement.eventId], references: [event.id] }),
	author: one(person, { fields: [announcement.authorPersonId], references: [person.id] })
}));

export const messageTemplateRelations = relations(messageTemplate, ({ one }) => ({
	team: one(team, { fields: [messageTemplate.teamId], references: [team.id] }),
	createdBy: one(person, { fields: [messageTemplate.createdByPersonId], references: [person.id] })
}));

export const notificationPreferenceRelations = relations(notificationPreference, ({ one }) => ({
	person: one(person, { fields: [notificationPreference.personId], references: [person.id] })
}));

// ---------------------------------------------------------------------------
// Módulo 09 — Financeiro (RN-20 a RN-25, RF-08.1 a RF-08.11)
// Regras rígidas: valores SEMPRE em centavos inteiros; movimentação confirmada
// é imutável (correção = estorno + novo lançamento); toda operação gera audit_log.
// ---------------------------------------------------------------------------

/**
 * Contas / caixas (ex.: Caixa Geral, PIX, Espécie) para conciliação simples.
 */
export const financeAccount = pgTable(
	'finance_account',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		/** 'caixa' | 'pix' | 'especie' | 'banco' */
		kind: text('kind').notNull().default('caixa'),
		active: boolean('active').notNull().default(true),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [
		index('finance_account_team_idx').on(t.teamId),
		uniqueIndex('finance_account_team_name_idx').on(t.teamId, t.name)
	]
);

/**
 * Categorias configuráveis de entrada e saída (RF-08.1).
 * `isDonation = true` impede qualquer regra de valor mínimo (RN-22).
 */
export const financeCategory = pgTable(
	'finance_category',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		slug: text('slug').notNull(),
		/** 'entrada' | 'saida' */
		kind: text('kind').notNull(),
		isDonation: boolean('is_donation').notNull().default(false),
		active: boolean('active').notNull().default(true),
		/**
		 * Categoria do sistema: 'saldo_inicial' | 'transferencia' ("entre contas").
		 * Não aparece nos botões, não se edita e fica fora de arrecadado e despesas.
		 */
		systemKind: text('system_kind'),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [
		index('finance_category_team_idx').on(t.teamId),
		uniqueIndex('finance_category_team_slug_idx').on(t.teamId, t.slug)
	]
);

/**
 * Regra de valor mínimo de contribuição por papel (RN-22 / RF-08.6 / RF-08.7).
 * Doação nunca tem valor mínimo.
 */
export const contributionRule = pgTable(
	'contribution_rule',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		categoryId: uuid('category_id')
			.notNull()
			.references(() => financeCategory.id, { onDelete: 'cascade' }),
		/** Chave do papel (ex.: 'membro', 'conselheiro') ou null para todos. */
		roleKey: text('role_key'),
		/** Valor mínimo em centavos inteiros (> 0). */
		minAmountCents: integer('min_amount_cents').notNull(),
		/** 'mensal' | 'avulso' */
		period: text('period').notNull().default('mensal'),
		active: boolean('active').notNull().default(true),
		/** Primeiro mês em que vale (`AAAA-MM`); vazio nas regras de antes do histórico. */
		fromMonth: text('from_month'),
		/** Último mês em que vale (`AAAA-MM`); vazio enquanto não foi trocada. */
		untilMonth: text('until_month'),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [
		index('contribution_rule_team_idx').on(t.teamId),
		index('contribution_rule_category_idx').on(t.categoryId)
	]
);

/**
 * Livro-caixa: movimentações financeiras imutáveis (RN-20, RN-21, RN-23, RN-25).
 * Valores SEMPRE em centavos inteiros positivos (`amount_cents > 0`).
 * Correções geram estorno (`reverses_transaction_id`), nunca edição ou exclusão física.
 */
export const financeTransaction = pgTable(
	'finance_transaction',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		accountId: uuid('account_id').references(() => financeAccount.id, { onDelete: 'set null' }),
		categoryId: uuid('category_id')
			.notNull()
			.references(() => financeCategory.id),
		/** 'entrada' | 'saida' */
		kind: text('kind').notNull(),
		/** Valor em centavos inteiros (> 0). Nunca float. */
		amountCents: integer('amount_cents').notNull(),
		occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
		/** 'pix' | 'especie' | 'cartao' | 'transferencia' | 'outro' */
		paymentMethod: text('payment_method').notNull().default('pix'),
		description: text('description').notNull(),
		/** Quem lançou/é responsável pela movimentação (RN-20). */
		responsiblePersonId: uuid('responsible_person_id')
			.notNull()
			.references(() => person.id),
		/** Pessoa contribuinte/doadora (opcional; usado para `finance.view_own` RN-24). */
		personId: uuid('person_id').references(() => person.id, { onDelete: 'set null' }),
		/** Evento vinculado (opcional — RF-08.5 / F5). */
		eventId: uuid('event_id').references(() => event.id, { onDelete: 'set null' }),
		/** Grupo/PG vinculado (opcional — despesa simples de PG RN-25). */
		groupId: uuid('group_id').references(() => group.id, { onDelete: 'set null' }),
		/** Comprovante opcional (nunca obrigatório — RN-20). */
		receiptUrl: text('receipt_url'),
		/** 'confirmada' | 'pendente_aprovacao' | 'rejeitada' */
		status: text('status').notNull().default('confirmada'),
		/** Preenchido quando esta movimentação é o estorno de outra (RN-21). */
		reversesTransactionId: uuid('reverses_transaction_id'),
		approvedByPersonId: uuid('approved_by_person_id').references(() => person.id),
		approvedAt: timestamp('approved_at', { withTimezone: true }),
		rejectionReason: text('rejection_reason'),
		/**
		 * Etapas de aprovação exigidas, congeladas no lançamento (Onda 4), em
		 * ordem: ex. `["conselheiro", "lider"]`. Null = não passou por aprovação.
		 */
		approvalLevels: jsonb('approval_levels'),
		/** Mês (`AAAA-MM`) a que a contribuição mensal se refere; só na categoria mensal. */
		referenceMonth: text('reference_month'),
		/** Liga os dois lados de um "entre contas" (a saída de uma conta e a entrada na outra). */
		transferId: uuid('transfer_id'),
		createdAt: createdAt()
	},
	(t) => [
		index('finance_tx_team_idx').on(t.teamId),
		index('finance_tx_occurred_idx').on(t.teamId, t.occurredAt),
		index('finance_tx_group_idx').on(t.groupId),
		index('finance_tx_event_idx').on(t.eventId),
		index('finance_tx_person_idx').on(t.personId),
		index('finance_tx_reference_idx').on(t.teamId, t.categoryId, t.personId, t.referenceMonth),
		index('finance_tx_transfer_idx').on(t.transferId),
		uniqueIndex('finance_tx_reverses_unique_idx')
			.on(t.reversesTransactionId)
			.where(sql`${t.reversesTransactionId} is not null`)
	]
);

/**
 * Quem contribui todo mês, por categoria mensal (spec 2026-12-05, seção 3). O
 * início e o fim (opcional) são meses `AAAA-MM`; tirar alguém é dar um fim, e o
 * histórico fica.
 */
export const financeContributor = pgTable(
	'finance_contributor',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		categoryId: uuid('category_id')
			.notNull()
			.references(() => financeCategory.id),
		startMonth: text('start_month').notNull(),
		endMonth: text('end_month'),
		createdByPersonId: uuid('created_by_person_id').references(() => person.id, {
			onDelete: 'set null'
		}),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [
		index('finance_contributor_team_category_idx').on(t.teamId, t.categoryId),
		uniqueIndex('finance_contributor_team_person_category_idx').on(
			t.teamId,
			t.personId,
			t.categoryId
		)
	]
);

export const financeAccountRelations = relations(financeAccount, ({ one, many }) => ({
	team: one(team, { fields: [financeAccount.teamId], references: [team.id] }),
	transactions: many(financeTransaction)
}));

export const financeCategoryRelations = relations(financeCategory, ({ one, many }) => ({
	team: one(team, { fields: [financeCategory.teamId], references: [team.id] }),
	transactions: many(financeTransaction),
	rules: many(contributionRule)
}));

export const financeContributorRelations = relations(financeContributor, ({ one }) => ({
	team: one(team, { fields: [financeContributor.teamId], references: [team.id] }),
	person: one(person, { fields: [financeContributor.personId], references: [person.id] }),
	category: one(financeCategory, {
		fields: [financeContributor.categoryId],
		references: [financeCategory.id]
	})
}));

export const contributionRuleRelations = relations(contributionRule, ({ one }) => ({
	team: one(team, { fields: [contributionRule.teamId], references: [team.id] }),
	category: one(financeCategory, {
		fields: [contributionRule.categoryId],
		references: [financeCategory.id]
	})
}));

export const financeTransactionRelations = relations(financeTransaction, ({ one }) => ({
	team: one(team, { fields: [financeTransaction.teamId], references: [team.id] }),
	account: one(financeAccount, {
		fields: [financeTransaction.accountId],
		references: [financeAccount.id]
	}),
	category: one(financeCategory, {
		fields: [financeTransaction.categoryId],
		references: [financeCategory.id]
	}),
	responsible: one(person, {
		fields: [financeTransaction.responsiblePersonId],
		references: [person.id]
	}),
	contributor: one(person, { fields: [financeTransaction.personId], references: [person.id] }),
	event: one(event, { fields: [financeTransaction.eventId], references: [event.id] }),
	group: one(group, { fields: [financeTransaction.groupId], references: [group.id] })
}));

// ---------------------------------------------------------------------------
// Módulo 10 — IA Assistiva (RN-26, RN-27, RN-29, RF-10.1 a RF-10.7)
// Padrão obrigatório: sugerir → revisar → confirmar → aplicar.
// ---------------------------------------------------------------------------

/**
 * Sugestões produzidas pela IA/motor determinístico que exigem revisão humana (RN-27).
 */
export const aiSuggestion = pgTable(
	'ai_suggestion',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		/** 'redacao_aviso' | 'resumo_ata' | 'divisao_grupos' | 'sinais_atencao' | 'resumo_financeiro' */
		kind: text('kind').notNull(),
		requestedByPersonId: uuid('requested_by_person_id')
			.notNull()
			.references(() => person.id),
		inputSnapshot: jsonb('input_snapshot').notNull(),
		output: jsonb('output').notNull(),
		/** 'pendente' | 'aceita' | 'rejeitada' | 'expirada' */
		status: text('status').notNull().default('pendente'),
		decidedByPersonId: uuid('decided_by_person_id').references(() => person.id),
		decidedAt: timestamp('decided_at', { withTimezone: true }),
		appliedChanges: jsonb('applied_changes'),
		expiresAt: timestamp('expires_at', { withTimezone: true }),
		createdAt: createdAt()
	},
	(t) => [
		index('ai_suggestion_team_idx').on(t.teamId),
		index('ai_suggestion_status_idx').on(t.teamId, t.status),
		index('ai_suggestion_requester_idx').on(t.requestedByPersonId)
	]
);

/**
 * Auditoria de interações com a IA (seção 12.4): quem perguntou, com qual
 * permissão, que escopo entrou e qual motor respondeu.
 */
export const aiInteractionLog = pgTable(
	'ai_interaction_log',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		actorPersonId: uuid('actor_person_id')
			.notNull()
			.references(() => person.id),
		kind: text('kind').notNull(),
		permissionUsed: text('permission_used').notNull(),
		provider: text('provider').notNull().default('deterministico'),
		promptSummary: text('prompt_summary').notNull(),
		tokensEstimated: integer('tokens_estimated').notNull().default(0),
		createdAt: createdAt()
	},
	(t) => [
		index('ai_interaction_log_team_idx').on(t.teamId),
		index('ai_interaction_log_actor_idx').on(t.actorPersonId)
	]
);

export const aiSuggestionRelations = relations(aiSuggestion, ({ one }) => ({
	team: one(team, { fields: [aiSuggestion.teamId], references: [team.id] }),
	requestedBy: one(person, {
		fields: [aiSuggestion.requestedByPersonId],
		references: [person.id]
	}),
	decidedBy: one(person, { fields: [aiSuggestion.decidedByPersonId], references: [person.id] })
}));

export const aiInteractionLogRelations = relations(aiInteractionLog, ({ one }) => ({
	team: one(team, { fields: [aiInteractionLog.teamId], references: [team.id] }),
	actor: one(person, { fields: [aiInteractionLog.actorPersonId], references: [person.id] })
}));

// ---------------------------------------------------------------------------
// Liderança — os 2 líderes e seus mandatos de 2 anos
// ---------------------------------------------------------------------------

/**
 * Mandato de líder. A equipe tem no máximo 2 mandatos ABERTOS (sem
 * `encerrado_em`) — garantido por gatilho no banco (migração 0007), não só na
 * aplicação. O acesso em si continua sendo o papel `lider` global em
 * `person_role`; esta tabela é o registro do mandato e o histórico de quem
 * liderou e quando.
 *
 * Mandato vencido (`fim` no passado) e não encerrado CONTINUA dando acesso:
 * decisão da liderança — a equipe não fica sem líder por esquecimento. A
 * tela avisa até alguém renovar ou substituir.
 */
export const mandatoLider = pgTable(
	'mandato_lider',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		inicio: date('inicio').notNull(),
		fim: date('fim').notNull(),
		nomeadoPorPersonId: uuid('nomeado_por_person_id').references(() => person.id),
		encerradoEm: timestamp('encerrado_em', { withTimezone: true }),
		encerradoPorPersonId: uuid('encerrado_por_person_id').references(() => person.id),
		/** renovado | substituido | renuncia | encerrado */
		motivoEncerramento: text('motivo_encerramento'),
		createdAt: createdAt()
	},
	(t) => [
		index('mandato_lider_team_idx').on(t.teamId),
		// Uma pessoa não tem dois mandatos abertos ao mesmo tempo.
		uniqueIndex('mandato_lider_aberto_pessoa_idx')
			.on(t.teamId, t.personId)
			.where(sql`${t.encerradoEm} is null`)
	]
);

// ---------------------------------------------------------------------------
// Perfis de Atributos & Draft — avaliação em 4 eixos (0–10) + dados básicos
// ---------------------------------------------------------------------------

/**
 * Perfil de atributos para Draft e organização de atividades/provas.
 *
 * Separado de `person_profile` para manter isolados os dados sensíveis de
 * contato/família (`person.view_sensitive`) do perfil de atributos visível
 * aos membros Eagles (`person.view`).
 */
export const personAttribute = pgTable(
	'person_attribute',
	{
		id: pk(),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),

		// Os 4 atributos principais (escala 0 a 10, opcionais até avaliação)
		physical: integer('physical'),
		biblical: integer('biblical'),
		mental: integer('mental'),
		motor: integer('motor'),

		// Dados complementares sólidos e não invasivos (sempre opcionais)
		/** Altura em centímetros (100 a 250). */
		heightCm: integer('height_cm'),
		/** Peso em décimos de kg (ex.: 725 = 72,5 kg; 300 a 2500). */
		weightTenthsKg: integer('weight_tenths_kg'),
		/** 'destro' | 'canhoto' | 'ambidestro' */
		dominantSide: text('dominant_side'),
		/** 'PP' | 'P' | 'M' | 'G' | 'GG' | 'XG' */
		shirtSize: text('shirt_size'),
		/** Pontos fortes / especialidades (ex.: velocidade, memória bíblica). */
		strengths: text('strengths'),
		/** Observação para provas/draft (preferências ou restrição física leve). */
		draftNotes: text('draft_notes'),

		/**
		 * Autoavaliação nos 4 eixos, feita pela própria pessoa no cadastro pelo
		 * link. NÃO é a nota oficial: o Draft usa só a avaliação da liderança
		 * (colunas acima), que vê esta como referência e decide.
		 */
		selfPhysical: integer('self_physical'),
		selfBiblical: integer('self_biblical'),
		selfMental: integer('self_mental'),
		selfMotor: integer('self_motor'),
		selfAssessedAt: timestamp('self_assessed_at', { withTimezone: true }),

		evaluatedByPersonId: uuid('evaluated_by_person_id').references(() => person.id, {
			onDelete: 'set null'
		}),
		evaluatedAt: timestamp('evaluated_at', { withTimezone: true }),

		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [uniqueIndex('person_attribute_person_idx').on(t.personId)]
);

/**
 * Sessões de Draft salvas pela liderança/conselheiros (sugerir → ajustar → salvar).
 */
export const draftSession = pgTable(
	'draft_session',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		notes: text('notes'),
		/** 'equilibrado' | 'fisico' | 'biblico' | 'mental' | 'coordenacao' */
		focus: text('focus').notNull().default('equilibrado'),
		/** Array de times: [{ nome, membros: [{ personId, nome }] }] */
		teams: jsonb('teams').notNull(),
		createdByPersonId: uuid('created_by_person_id')
			.notNull()
			.references(() => person.id),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [index('draft_session_team_idx').on(t.teamId, t.createdAt)]
);

export const personAttributeRelations = relations(personAttribute, ({ one }) => ({
	person: one(person, { fields: [personAttribute.personId], references: [person.id] }),
	evaluatedBy: one(person, {
		fields: [personAttribute.evaluatedByPersonId],
		references: [person.id]
	})
}));

export const draftSessionRelations = relations(draftSession, ({ one }) => ({
	team: one(team, { fields: [draftSession.teamId], references: [team.id] }),
	createdBy: one(person, { fields: [draftSession.createdByPersonId], references: [person.id] })
}));

// ---------------------------------------------------------------------------
// Notificações in-app e assinaturas Web Push (§19 / F6)
// ---------------------------------------------------------------------------

/**
 * Notificações entregues à pessoa dentro do app (e opcionalmente via Web Push).
 * `dedupeKey` garante idempotência dos lembretes automáticos por pessoa.
 */
export const notification = pgTable(
	'notification',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		/** 'evento' | 'rsvp' | 'escala' | 'anuncio' | 'financeiro' | 'grupo' | 'sistema' | 'aniversario' */
		kind: text('kind').notNull(),
		title: text('title').notNull(),
		body: text('body').notNull(),
		href: text('href'),
		dedupeKey: text('dedupe_key'),
		readAt: timestamp('read_at', { withTimezone: true }),
		/** Apagada pela pessoa: sobra só a `dedupeKey`, que impede o lembrete de voltar. */
		deletedAt: timestamp('deleted_at', { withTimezone: true }),
		createdAt: createdAt()
	},
	(t) => [
		index('notification_person_created_idx').on(t.personId, t.createdAt),
		uniqueIndex('notification_person_dedupe_idx')
			.on(t.personId, t.dedupeKey)
			.where(sql`${t.dedupeKey} is not null`)
	]
);

/**
 * Assinaturas Web Push registradas pelo navegador/PWA da pessoa (opcional).
 */
export const pushSubscription = pgTable(
	'push_subscription',
	{
		id: pk(),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		endpoint: text('endpoint').notNull(),
		p256dh: text('p256dh').notNull(),
		auth: text('auth').notNull(),
		userAgent: text('user_agent'),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [
		uniqueIndex('push_subscription_endpoint_idx').on(t.endpoint),
		index('push_subscription_person_idx').on(t.personId)
	]
);

export const notificationRelations = relations(notification, ({ one }) => ({
	team: one(team, { fields: [notification.teamId], references: [team.id] }),
	person: one(person, { fields: [notification.personId], references: [person.id] })
}));

export const pushSubscriptionRelations = relations(pushSubscription, ({ one }) => ({
	person: one(person, { fields: [pushSubscription.personId], references: [person.id] })
}));

/**
 * Web Push e WhatsApp que ainda não saíram (`$server/notificacoes/fila`).
 * A linha some assim que a mensagem sai ou desiste: aqui só fica o pendente.
 */
export const filaEnvio = pgTable(
	'fila_envio',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		/** Nulo quando o destino é um grupo do WhatsApp. */
		personId: uuid('person_id').references(() => person.id, { onDelete: 'cascade' }),
		/** 'push' | 'whatsapp' */
		canal: text('canal').notNull(),
		conteudo: jsonb('conteudo').notNull(),
		/** O que gerou o envio (ex.: `anuncio:<id>`), para poder cancelar. */
		referencia: text('referencia'),
		respeitarSilencio: boolean('respeitar_silencio').notNull().default(true),
		tentativas: integer('tentativas').notNull().default(0),
		enviarEm: timestamp('enviar_em', { withTimezone: true }).notNull().defaultNow(),
		createdAt: createdAt()
	},
	(t) => [index('fila_envio_canal_enviar_idx').on(t.canal, t.enviarEm)]
);

/**
 * Histórico sanitizado de disparos diretos via WhatsApp (observabilidade do Master).
 * Nunca armazena corpo completo de mensagens privadas, links de convite/senha ou tokens.
 */
export const whatsappDeliveryLog = pgTable(
	'whatsapp_delivery_log',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		/** 'evolution' | 'meta_cloud' | 'uazapi' | 'webhook' */
		provider: text('provider').notNull(),
		/** 'lembrete' | 'aviso' | 'convite' | 'link_senha' | 'modelo' | 'teste' */
		kind: text('kind').notNull(),
		/** Destino mascarado (ex.: "••• 8535" ou "Grupo: Eagles Geral"). */
		targetMasked: text('target_masked').notNull(),
		/** 'enviado' | 'erro' | 'ignorado' */
		status: text('status').notNull(),
		errorMessage: text('error_message'),
		actorPersonId: uuid('actor_person_id').references(() => person.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [index('whatsapp_delivery_log_team_created_idx').on(t.teamId, t.createdAt)]
);

export const whatsappDeliveryLogRelations = relations(whatsappDeliveryLog, ({ one }) => ({
	team: one(team, { fields: [whatsappDeliveryLog.teamId], references: [team.id] }),
	actor: one(person, { fields: [whatsappDeliveryLog.actorPersonId], references: [person.id] })
}));

// ---------------------------------------------------------------------------
// Arquivos e Anexos (§8 anexos, §11 foto de perfil, §13 comprovantes, §25)
// ---------------------------------------------------------------------------

/**
 * Armazenamento seguro de uploads validados (até 3 MB; até 12 MB em `award_audio`, magic bytes conferidos).
 * Mantido no Postgres para sobreviver automaticamente ao backup criptografado
 * e passar sempre por verificação RBAC/LGPD no download (`/api/arquivos/[id]`).
 */
export const fileAsset = pgTable(
	'file_asset',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		/** 'perfil_foto' | 'comprovante' | 'evento_anexo' | 'consentimento' | 'trofeu_arte' | 'trofeu_foto' | 'award_audio' | 'evento_convite' | 'award_foto' | 'lider_foto' */
		scope: text('scope').notNull(),
		ownerPersonId: uuid('owner_person_id').references(() => person.id, { onDelete: 'set null' }),
		filename: text('filename').notNull(),
		/** 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf' | 'audio/mpeg' | 'audio/wav' | 'audio/ogg' | 'audio/mp4' | 'audio/webm' */
		mimeType: text('mime_type').notNull(),
		sizeBytes: integer('size_bytes').notNull(),
		dataBase64: text('data_base64').notNull(),
		uploadedByPersonId: uuid('uploaded_by_person_id')
			.notNull()
			.references(() => person.id),
		/**
		 * Quando a imagem foi limpa, ou conferida, dos dados do celular (lugar, data, aparelho).
		 * Nos comprovantes, termos e anexos, null é a que a rotina periódica ainda vai limpar; nos
		 * outros escopos, não quer dizer nada.
		 */
		limpaEm: timestamp('limpa_em', { withTimezone: true }),
		createdAt: createdAt()
	},
	(t) => [index('file_asset_team_scope_idx').on(t.teamId, t.scope)]
);

/**
 * Anexos vinculados a eventos (§8: roteiros, avisos em PDF, imagens de mapa).
 */
export const eventAttachment = pgTable(
	'event_attachment',
	{
		id: pk(),
		eventId: uuid('event_id')
			.notNull()
			.references(() => event.id, { onDelete: 'cascade' }),
		fileAssetId: uuid('file_asset_id')
			.notNull()
			.references(() => fileAsset.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		uploadedByPersonId: uuid('uploaded_by_person_id')
			.notNull()
			.references(() => person.id),
		createdAt: createdAt()
	},
	(t) => [
		index('event_attachment_event_idx').on(t.eventId),
		uniqueIndex('event_attachment_file_idx').on(t.fileAssetId)
	]
);

/**
 * Fotos e vídeos dos momentos do evento. O arquivo fica no container de
 * mídias (volume próprio, sem internet); aqui ficam só os dados. Sem nome
 * original do arquivo.
 */
export const eventoMidia = pgTable(
	'evento_midia',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		eventId: uuid('event_id')
			.notNull()
			.references(() => event.id, { onDelete: 'cascade' }),
		tipo: text('tipo').$type<'foto' | 'video'>().notNull(),
		situacao: text('situacao')
			.$type<'enviando' | 'processando' | 'pronta' | 'recusada'>()
			.notNull()
			.default('enviando'),
		motivoRecusa: text('motivo_recusa'),
		partesEsperadas: integer('partes_esperadas').notNull(),
		bytesDeclarados: bigint('bytes_declarados', { mode: 'number' }).notNull(),
		largura: integer('largura'),
		altura: integer('altura'),
		duracaoSegundos: integer('duracao_segundos'),
		bytes: bigint('bytes', { mode: 'number' }),
		enviadoPorPersonId: uuid('enviado_por_person_id').references(() => person.id, {
			onDelete: 'set null'
		}),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [
		index('evento_midia_event_idx').on(t.eventId),
		index('evento_midia_team_idx').on(t.teamId)
	]
);

export const eventoMidiaRelations = relations(eventoMidia, ({ one }) => ({
	evento: one(event, { fields: [eventoMidia.eventId], references: [event.id] }),
	enviadoPor: one(person, { fields: [eventoMidia.enviadoPorPersonId], references: [person.id] })
}));

export const fileAssetRelations = relations(fileAsset, ({ one }) => ({
	team: one(team, { fields: [fileAsset.teamId], references: [team.id] }),
	owner: one(person, { fields: [fileAsset.ownerPersonId], references: [person.id] }),
	uploadedBy: one(person, { fields: [fileAsset.uploadedByPersonId], references: [person.id] })
}));

export const eventAttachmentRelations = relations(eventAttachment, ({ one }) => ({
	event: one(event, { fields: [eventAttachment.eventId], references: [event.id] }),
	file: one(fileAsset, { fields: [eventAttachment.fileAssetId], references: [fileAsset.id] }),
	uploadedBy: one(person, { fields: [eventAttachment.uploadedByPersonId], references: [person.id] })
}));

// ---------------------------------------------------------------------------
// Onda 3 — Estágios da jornada configuráveis (ESCOPO §10)
// ---------------------------------------------------------------------------

/**
 * Estágios da jornada da pessoa (visitante → recorrente → membro, e os que a
 * liderança acrescentar, ex.: "Participou do Outside").
 *
 * Os três originais são `isSystem`: a chave e o papel base não mudam, porque o
 * acesso (papel `self`) e as rotas dependem deles. Rótulo, cor e ordem mudam.
 * `person_profile.status` guarda a `key` — a validade é garantida por gatilho
 * (migração 0016), já que o perfil não carrega `team_id`.
 */
export const journeyStage = pgTable(
	'journey_stage',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		key: text('key').notNull(),
		label: text('label').notNull(),
		description: text('description'),
		position: integer('position').notNull().default(0),
		color: text('color').notNull().default('#6B7280'),
		/** Papel base (escopo self) que o estágio dá: 'visitante' | 'membro'. */
		baseRole: text('base_role').notNull().default('visitante'),
		/** Entrar ou sair deste estágio é decisão dos líderes (ou Master). */
		leaderOnly: boolean('leader_only').notNull().default(false),
		isSystem: boolean('is_system').notNull().default(false),
		archivedAt: timestamp('archived_at', { withTimezone: true }),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [uniqueIndex('journey_stage_team_key_idx').on(t.teamId, t.key)]
);

// ---------------------------------------------------------------------------
// Onda 3 — Campos personalizados do cadastro (ESCOPO §11, §21)
// ---------------------------------------------------------------------------

/**
 * Definição de um campo extra do cadastro. Só vale com a flag
 * `campos_personalizados` ligada (RN-29). Arquivar esconde o campo sem apagar
 * os valores já preenchidos.
 */
export const customFieldDef = pgTable(
	'custom_field_def',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		key: text('key').notNull(),
		label: text('label').notNull(),
		helpText: text('help_text'),
		/** 'texto' | 'numero' | 'selecao' | 'booleano' | 'data' */
		fieldType: text('field_type').notNull(),
		/** Opções (lista de textos) quando fieldType = 'selecao'. */
		options: jsonb('options'),
		required: boolean('required').notNull().default(false),
		position: integer('position').notNull().default(0),
		archivedAt: timestamp('archived_at', { withTimezone: true }),
		createdByPersonId: uuid('created_by_person_id').references(() => person.id, {
			onDelete: 'set null'
		}),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [uniqueIndex('custom_field_def_team_key_idx').on(t.teamId, t.key)]
);

/** Valor de um campo personalizado para uma pessoa. */
export const customFieldValue = pgTable(
	'custom_field_value',
	{
		id: pk(),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		fieldId: uuid('field_id')
			.notNull()
			.references(() => customFieldDef.id, { onDelete: 'cascade' }),
		value: jsonb('value').notNull(),
		updatedByPersonId: uuid('updated_by_person_id').references(() => person.id, {
			onDelete: 'set null'
		}),
		updatedAt: updatedAt()
	},
	(t) => [
		uniqueIndex('custom_field_value_person_field_idx').on(t.personId, t.fieldId),
		index('custom_field_value_field_idx').on(t.fieldId)
	]
);

// ---------------------------------------------------------------------------
// Onda 3 — Consentimento LGPD (ADR 0003, RN-30 a RN-35)
// ---------------------------------------------------------------------------

/**
 * Histórico de consentimento, append-only (gatilhos na migração 0016).
 *
 * Cada linha é um ato: conceder ou revogar um tipo de consentimento. O estado
 * vigente de um tipo é a linha mais recente dele. Revogar cria linha nova e
 * remove os dados cobertos (RN-34); nada do histórico é apagado.
 */
export const consent = pgTable(
	'consent',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		/**
		 * 'dados_cadastrais' | 'foto'. Registros anteriores a 10/12/2026 podem ter
		 * 'compartilhamento_externo' | 'uso_ia': ficam como histórico.
		 */
		kind: text('kind').notNull(),
		/** 'concedido' | 'revogado' */
		action: text('action').notNull(),
		/** Quem consentiu: 'responsavel' (menor) | 'titular' (a própria pessoa, maior). */
		grantedBy: text('granted_by').notNull(),
		guardianName: text('guardian_name'),
		guardianRelation: text('guardian_relation'),
		/** Termo assinado fotografado (file_asset de escopo 'consentimento'). */
		evidenceFileId: uuid('evidence_file_id').references(() => fileAsset.id),
		notes: text('notes'),
		collectedByPersonId: uuid('collected_by_person_id')
			.notNull()
			.references(() => person.id),
		occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [index('consent_person_kind_idx').on(t.personId, t.kind, t.occurredAt)]
);

// ---------------------------------------------------------------------------
// Onda 4 — Séries de eventos recorrentes (ESCOPO §8)
// ---------------------------------------------------------------------------

/**
 * Uma série recorrente (semanal, quinzenal ou mensal). As ocorrências são
 * eventos comuns, materializados numa janela à frente: chamada, RSVP e
 * anexos continuam funcionando igual. Mudanças "desta em diante" são
 * aplicadas nas ocorrências futuras; as passadas (e seus RSVPs) ficam.
 */
export const eventSeries = pgTable(
	'event_series',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		/** 'semanal' | 'quinzenal' | 'mensal' */
		frequency: text('frequency').notNull(),
		/** Última data possível (inclusive). Null = sem fim (janela rolante). */
		untilDate: date('until_date'),
		/** Série encerrada: não gera mais ocorrências. */
		endedAt: timestamp('ended_at', { withTimezone: true }),
		createdByPersonId: uuid('created_by_person_id')
			.notNull()
			.references(() => person.id),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [index('event_series_team_idx').on(t.teamId)]
);

// ---------------------------------------------------------------------------
// Onda 4 — Tarefas (itens de ação de atas, ESCOPO §20)
// ---------------------------------------------------------------------------

export const tarefa = pgTable(
	'tarefa',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		titulo: text('titulo').notNull(),
		descricao: text('descricao'),
		responsavelPersonId: uuid('responsavel_person_id').references(() => person.id, {
			onDelete: 'set null'
		}),
		prazo: date('prazo'),
		/** 'aberta' | 'concluida' | 'cancelada' */
		status: text('status').notNull().default('aberta'),
		/** 'ata' | 'manual' */
		origem: text('origem').notNull().default('manual'),
		eventId: uuid('event_id').references(() => event.id, { onDelete: 'set null' }),
		groupId: uuid('group_id').references(() => group.id, { onDelete: 'set null' }),
		criadoPorPersonId: uuid('criado_por_person_id')
			.notNull()
			.references(() => person.id),
		concluidaEm: timestamp('concluida_em', { withTimezone: true }),
		concluidaPorPersonId: uuid('concluida_por_person_id').references(() => person.id, {
			onDelete: 'set null'
		}),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [
		index('tarefa_team_status_idx').on(t.teamId, t.status),
		index('tarefa_responsavel_idx').on(t.responsavelPersonId)
	]
);

// ---------------------------------------------------------------------------
// Onda 4 — Aprovação de despesas em etapas (ESCOPO §16)
// ---------------------------------------------------------------------------

/**
 * Decisões de cada etapa da aprovação, append-only (gatilho na 0017).
 * A despesa só muda de status (para confirmada ou rejeitada) na decisão
 * final — as etapas intermediárias não tocam no livro-caixa imutável.
 */
export const financeApproval = pgTable(
	'finance_approval',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		transactionId: uuid('transaction_id')
			.notNull()
			.references(() => financeTransaction.id),
		/** 'conselheiro' | 'lider' */
		level: text('level').notNull(),
		/** 'aprovado' | 'rejeitado' */
		decision: text('decision').notNull(),
		decidedByPersonId: uuid('decided_by_person_id')
			.notNull()
			.references(() => person.id),
		reason: text('reason'),
		decidedAt: timestamp('decided_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [uniqueIndex('finance_approval_tx_level_idx').on(t.transactionId, t.level)]
);

// ---------------------------------------------------------------------------
// Hall da Fama — estante de troféus e Eagles Awards (spec 2026-12-06, 0034)
// ---------------------------------------------------------------------------

/**
 * Troféu da equipe na estante. A arte do evento fica num quadro ao lado do troféu
 * desenhado; `art_format` guarda o formato do quadro (retrato, quadrado, paisagem).
 * Forma e emblema vêm da coleção em `src/lib/shared/hall/colecao.ts`.
 */
export const trophy = pgTable(
	'trophy',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		year: integer('year').notNull(),
		/** Evento da agenda; sem ele, `eventName` guarda o nome digitado. */
		eventId: uuid('event_id').references(() => event.id, { onDelete: 'set null' }),
		eventName: text('event_name'),
		shape: text('shape').notNull(),
		emblem: text('emblem').notNull(),
		/** 'ouro' | 'prata' | 'bronze' */
		metal: text('metal').notNull().default('ouro'),
		artFileId: uuid('art_file_id').references(() => fileAsset.id, { onDelete: 'set null' }),
		/** 'retrato' | 'quadrado' | 'paisagem' */
		artFormat: text('art_format'),
		story: text('story'),
		createdByPersonId: uuid('created_by_person_id').references(() => person.id, {
			onDelete: 'set null'
		}),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [index('trophy_team_year_idx').on(t.teamId, t.year)]
);

/** Fotos do troféu, na ordem da galeria. */
export const trophyPhoto = pgTable(
	'trophy_photo',
	{
		id: pk(),
		trophyId: uuid('trophy_id')
			.notNull()
			.references(() => trophy.id, { onDelete: 'cascade' }),
		fileId: uuid('file_id')
			.notNull()
			.references(() => fileAsset.id, { onDelete: 'cascade' }),
		position: integer('position').notNull(),
		createdAt: createdAt()
	},
	(t) => [
		index('trophy_photo_trophy_idx').on(t.trophyId, t.position),
		uniqueIndex('trophy_photo_file_idx').on(t.fileId)
	]
);

/**
 * Tema visual dedicado por ano da vitrine de Troféus do Hall da Fama (`ConfigVisualHall`).
 * Sem linha para o ano, os troféus daquele ano aderem ao tema global do Hall.
 */
export const trophyYearVisual = pgTable(
	'trophy_year_visual',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		year: integer('year').notNull(),
		visualConfig: jsonb('visual_config').notNull(),
		updatedByPersonId: uuid('updated_by_person_id').references(() => person.id, {
			onDelete: 'set null'
		}),
		updatedAt: updatedAt()
	},
	(t) => [uniqueIndex('trophy_year_visual_team_year_idx').on(t.teamId, t.year)]
);

/**
 * Eagles Awards de um ano. Rascunho só aparece para quem gerencia; publicada aparece
 * para todos na aba de resultados. `revision` cresce a cada gravação do conteúdo.
 */
export const awardEdition = pgTable(
	'award_edition',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		year: integer('year').notNull(),
		/** 'rascunho' | 'publicada' */
		status: text('status').notNull().default('rascunho'),
		revision: integer('revision').notNull().default(0),
		publishedAt: timestamp('published_at', { withTimezone: true }),
		publishedByPersonId: uuid('published_by_person_id').references(() => person.id, {
			onDelete: 'set null'
		}),
		/** Tema visual exclusivo desta edição (ConfigVisualHall); null herda o padrão global do Hall. */
		visualConfig: jsonb('visual_config'),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [uniqueIndex('award_edition_team_year_idx').on(t.teamId, t.year)]
);

export const awardCategory = pgTable(
	'award_category',
	{
		id: pk(),
		editionId: uuid('edition_id')
			.notNull()
			.references(() => awardEdition.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		// Título temático opcional (como nome de filme ou episódio); '' quando não há.
		themedTitle: text('themed_title').notNull().default(''),
		position: integer('position').notNull(),
		// Na cerimônia: true vai direto ao vencedor, sem mostrar os indicados.
		revealDirect: boolean('reveal_direct').notNull().default(false),
		// Ícone da águia exibido na categoria (catálogo em `aguias-awards.ts`).
		eagleIcon: text('eagle_icon').notNull().default('padrao'),
		// Efeito sonoro de reação ao revelar o vencedor na cerimônia.
		soundEffect: text('sound_effect').notNull().default('fanfarra'),
		createdAt: createdAt()
	},
	(t) => [index('award_category_edition_idx').on(t.editionId, t.position)]
);

/** Um registro da categoria: uma pessoa, um nome digitado ou um grupo de até 4. */
export const awardEntry = pgTable(
	'award_entry',
	{
		id: pk(),
		categoryId: uuid('category_id')
			.notNull()
			.references(() => awardCategory.id, { onDelete: 'cascade' }),
		groupLabel: text('group_label'),
		isWinner: boolean('is_winner').notNull().default(false),
		position: integer('position').notNull()
	},
	(t) => [
		index('award_entry_category_idx').on(t.categoryId, t.position),
		index('award_entry_winners_idx')
			.on(t.categoryId)
			.where(sql`${t.isWinner}`)
	]
);

/**
 * Membro de um registro: uma pessoa do cadastro (o nome é lido na hora) ou um nome
 * digitado. Sem ação no delete da pessoa: quem tem prêmio só é anonimizado.
 */
export const awardEntryMember = pgTable(
	'award_entry_member',
	{
		id: pk(),
		entryId: uuid('entry_id')
			.notNull()
			.references(() => awardEntry.id, { onDelete: 'cascade' }),
		personId: uuid('person_id').references(() => person.id),
		typedName: text('typed_name'),
		/** Foto enviada à mão, só para nome digitado (`file_asset` de escopo `award_foto`). */
		photoFileId: uuid('photo_file_id').references(() => fileAsset.id, { onDelete: 'set null' }),
		position: integer('position').notNull()
	},
	(t) => [
		index('award_entry_member_entry_idx').on(t.entryId, t.position),
		index('award_entry_member_person_idx').on(t.personId),
		index('award_entry_member_photo_idx').on(t.photoFileId)
	]
);

export const trophyRelations = relations(trophy, ({ one, many }) => ({
	team: one(team, { fields: [trophy.teamId], references: [team.id] }),
	event: one(event, { fields: [trophy.eventId], references: [event.id] }),
	art: one(fileAsset, { fields: [trophy.artFileId], references: [fileAsset.id] }),
	createdBy: one(person, { fields: [trophy.createdByPersonId], references: [person.id] }),
	photos: many(trophyPhoto)
}));

export const trophyPhotoRelations = relations(trophyPhoto, ({ one }) => ({
	trophy: one(trophy, { fields: [trophyPhoto.trophyId], references: [trophy.id] }),
	file: one(fileAsset, { fields: [trophyPhoto.fileId], references: [fileAsset.id] })
}));

export const awardEditionRelations = relations(awardEdition, ({ one, many }) => ({
	team: one(team, { fields: [awardEdition.teamId], references: [team.id] }),
	publishedBy: one(person, {
		fields: [awardEdition.publishedByPersonId],
		references: [person.id]
	}),
	categories: many(awardCategory)
}));

export const awardCategoryRelations = relations(awardCategory, ({ one, many }) => ({
	edition: one(awardEdition, { fields: [awardCategory.editionId], references: [awardEdition.id] }),
	entries: many(awardEntry)
}));

export const awardEntryRelations = relations(awardEntry, ({ one, many }) => ({
	category: one(awardCategory, { fields: [awardEntry.categoryId], references: [awardCategory.id] }),
	members: many(awardEntryMember)
}));

/** Áudios personalizados da cerimônia do Eagles Awards (aplausos, suspense, tambores, reações). */
export const awardAudio = pgTable(
	'award_audio',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		fileId: uuid('file_id')
			.notNull()
			.references(() => fileAsset.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		/** 'aplausos' | 'suspense' | 'tambores' | 'fanfarra' | 'comedia' | 'drama' | 'reacao' | 'trilha' */
		kind: text('kind').notNull().default('reacao'),
		/** Quando preenchido, substitui o som padrão da cerimônia ('cortina' | 'suspense' | 'vencedor' | 'trilha'). */
		slot: text('slot'),
		createdByPersonId: uuid('created_by_person_id').references(() => person.id, {
			onDelete: 'set null'
		}),
		createdAt: createdAt()
	},
	(t) => [
		index('award_audio_team_idx').on(t.teamId, t.createdAt),
		uniqueIndex('award_audio_file_idx').on(t.fileId),
		uniqueIndex('award_audio_team_slot_idx')
			.on(t.teamId, t.slot)
			.where(sql`${t.slot} is not null`)
	]
);

export const awardAudioRelations = relations(awardAudio, ({ one }) => ({
	team: one(team, { fields: [awardAudio.teamId], references: [team.id] }),
	file: one(fileAsset, { fields: [awardAudio.fileId], references: [fileAsset.id] }),
	createdBy: one(person, { fields: [awardAudio.createdByPersonId], references: [person.id] })
}));

/**
 * Hall dos Líderes: o que a liderança acrescenta ao mural. Quem lidera ou liderou pelo app já
 * está lá por `mandato_lider`, mesmo sem linha aqui. A linha é de uma pessoa do cadastro ou de
 * um nome digitado, e o banco confere que é só um dos dois.
 */
export const liderHall = pgTable(
	'lider_hall',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		personId: uuid('person_id').references(() => person.id, { onDelete: 'cascade' }),
		nome: text('nome'),
		/** `file_asset` de escopo `lider_foto`. Sem ela, vale a foto do perfil. */
		fotoFileId: uuid('foto_file_id').references(() => fileAsset.id, { onDelete: 'set null' }),
		frase: text('frase'),
		/** O que marcou aquela liderança. */
		legado: text('legado'),
		/** Fora do mural: nomeação feita por engano. O mandato continua no histórico. */
		oculto: boolean('oculto').notNull().default(false),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [
		uniqueIndex('lider_hall_team_person_idx').on(t.teamId, t.personId),
		index('lider_hall_foto_idx').on(t.fotoFileId)
	]
);

/** Os períodos de antes do app, lançados à mão. Sem o mês, só se sabe o ano. */
export const liderHallPeriodo = pgTable(
	'lider_hall_periodo',
	{
		id: pk(),
		liderId: uuid('lider_id')
			.notNull()
			.references(() => liderHall.id, { onDelete: 'cascade' }),
		inicioAno: integer('inicio_ano').notNull(),
		inicioMes: integer('inicio_mes'),
		fimAno: integer('fim_ano').notNull(),
		fimMes: integer('fim_mes')
	},
	(t) => [index('lider_hall_periodo_lider_idx').on(t.liderId)]
);

export const awardEntryMemberRelations = relations(awardEntryMember, ({ one }) => ({
	entry: one(awardEntry, { fields: [awardEntryMember.entryId], references: [awardEntry.id] }),
	person: one(person, { fields: [awardEntryMember.personId], references: [person.id] }),
	photo: one(fileAsset, { fields: [awardEntryMember.photoFileId], references: [fileAsset.id] })
}));

/** O que o aparelho da pessoa contou que ela fez, com o dia da primeira vez. */
export const conquista = pgTable(
	'conquista',
	{
		id: pk(),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		chave: text('chave').$type<MarcaDoAparelho>().notNull(),
		/** Nula nas que o aparelho já tinha antes de guardar o dia. */
		conquistadaEm: timestamp('conquistada_em', { withTimezone: true }),
		createdAt: createdAt()
	},
	(t) => [uniqueIndex('conquista_person_chave_idx').on(t.personId, t.chave)]
);

/** Emblemas da equipe: patches que a liderança cria. Com `regra`, o app entrega sozinho. */
export const emblema = pgTable(
	'emblema',
	{
		id: pk(),
		teamId: uuid('team_id')
			.notNull()
			.references(() => team.id, { onDelete: 'cascade' }),
		nome: text('nome').notNull(),
		/** Como se ganha. */
		descricao: text('descricao').notNull(),
		// O desenho. As opções estão em `$shared/emblemas`, e quem confere é a API.
		simbolo: text('simbolo').notNull(),
		forma: text('forma').notNull(),
		cor: text('cor').notNull(),
		/** Nula: só a liderança entrega. */
		regra: text('regra').$type<Regra>(),
		/** "A partir de" quanto, nas regras que contam. */
		meta: integer('meta'),
		/** Falso: ninguém mais ganha, e quem tem continua com ele. */
		ativo: boolean('ativo').notNull().default(true),
		/** Os iniciais vêm primeiro; os da liderança, na ordem em que foram criados. */
		ordem: integer('ordem').notNull().default(100),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [uniqueIndex('emblema_team_nome_idx').on(t.teamId, t.nome)]
);

/** Os emblemas de cada pessoa. Só ela e quem abre a ficha dela veem. */
export const emblemaPessoa = pgTable(
	'emblema_pessoa',
	{
		id: pk(),
		emblemaId: uuid('emblema_id')
			.notNull()
			.references(() => emblema.id, { onDelete: 'cascade' }),
		personId: uuid('person_id')
			.notNull()
			.references(() => person.id, { onDelete: 'cascade' }),
		/** O dia em que a pessoa fez o que ele pede; nulo quando ninguém anotou. */
		em: timestamp('em', { withTimezone: true }),
		/** Verdadeiro quando a liderança entregou à mão. */
		daLideranca: boolean('da_lideranca').notNull().default(false),
		/** O que a liderança escreveu ao entregar. A pessoa lê. */
		motivo: text('motivo'),
		entreguePorPersonId: uuid('entregue_por_person_id').references(() => person.id, {
			onDelete: 'set null'
		}),
		/** Quando o app mostrou à pessoa. */
		vistoEm: timestamp('visto_em', { withTimezone: true }),
		createdAt: createdAt()
	},
	(t) => [
		uniqueIndex('emblema_pessoa_unica_idx').on(t.personId, t.emblemaId),
		index('emblema_pessoa_emblema_idx').on(t.emblemaId)
	]
);
