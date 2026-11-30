-- Onda 3 — cadastro configurável, consentimento LGPD e fluxos de comunidade.
--
--   1. Estágios da jornada configuráveis (`journey_stage`), no lugar da CHECK
--      rígida de `person_profile.status` (ESCOPO §10).
--   2. Campos personalizados do cadastro (`custom_field_def` / `custom_field_value`,
--      ESCOPO §11 e §21), atrás da flag `campos_personalizados`.
--   3. Consentimento LGPD append-only (`consent`, ADR 0003, RN-30 a RN-35).
--   4. Anúncios direcionados por papel RBAC (`announcement.target_role_key`, §15/§18).

-- ---------------------------------------------------------------------------
-- 1. Estágios da jornada
-- ---------------------------------------------------------------------------

CREATE TABLE "journey_stage" (
	"id" uuid PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"description" text,
	"position" integer DEFAULT 0 NOT NULL,
	"color" text DEFAULT '#6B7280' NOT NULL,
	"base_role" text DEFAULT 'visitante' NOT NULL,
	"leader_only" boolean DEFAULT false NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "journey_stage" ADD CONSTRAINT "journey_stage_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "journey_stage_team_key_idx" ON "journey_stage" USING btree ("team_id","key");--> statement-breakpoint
ALTER TABLE "journey_stage"
	ADD CONSTRAINT "journey_stage_key_valida" CHECK ("key" ~ '^[a-z][a-z0-9_]{1,39}$');
--> statement-breakpoint
ALTER TABLE "journey_stage"
	ADD CONSTRAINT "journey_stage_base_role_valido" CHECK ("base_role" IN ('visitante', 'membro'));
--> statement-breakpoint
ALTER TABLE "journey_stage"
	ADD CONSTRAINT "journey_stage_cor_valida" CHECK ("color" ~ '^#[0-9A-Fa-f]{6}$');
--> statement-breakpoint

-- Os três estágios originais viram estágios de sistema em toda equipe que já
-- existe. Equipes novas recebem os mesmos pela semeadura (`garantirCatalogo`).
INSERT INTO "journey_stage" ("id", "team_id", "key", "label", "description", "position", "color", "base_role", "leader_only", "is_system")
SELECT gen_random_uuid(), t."id", s.key, s.label, s.descr, s.pos, s.cor, s.papel, s.lider, true
FROM "team" t
CROSS JOIN (VALUES
	('visitante', 'Visitante', 'Primeiro contato: começou a participar dos PGs.', 10, '#6B7280', 'visitante', false),
	('recorrente', 'Participante recorrente', 'Participa com frequência da vida dos Eagles.', 20, '#C08A2B', 'visitante', false),
	('membro', 'Membro Eagles', 'Entrada formal nos Eagles.', 30, '#A91825', 'membro', true)
) AS s(key, label, descr, pos, cor, papel, lider)
ON CONFLICT DO NOTHING;
--> statement-breakpoint

-- A CHECK fixa sai. No lugar, um gatilho aceita os estágios de sistema, os
-- valores legados (`conselheiro`, `lider`, de antes da jornada) e qualquer
-- estágio cadastrado para a equipe da pessoa.
ALTER TABLE "person_profile" DROP CONSTRAINT "person_profile_status_valido";
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "person_profile_status_valido"()
RETURNS trigger AS $$
BEGIN
	IF NEW."status" IN ('visitante', 'recorrente', 'membro', 'conselheiro', 'lider') THEN
		RETURN NEW;
	END IF;
	IF EXISTS (
		SELECT 1 FROM "journey_stage" js
		JOIN "person" p ON p."team_id" = js."team_id"
		WHERE p."id" = NEW."person_id" AND js."key" = NEW."status"
	) THEN
		RETURN NEW;
	END IF;
	RAISE EXCEPTION 'estagio "%" nao existe na equipe da pessoa', NEW."status"
		USING ERRCODE = 'check_violation';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "person_profile_status_valido"
	BEFORE INSERT OR UPDATE OF "status" ON "person_profile"
	FOR EACH ROW EXECUTE FUNCTION "person_profile_status_valido"();
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- 2. Campos personalizados do cadastro
-- ---------------------------------------------------------------------------

CREATE TABLE "custom_field_def" (
	"id" uuid PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"help_text" text,
	"field_type" text NOT NULL,
	"options" jsonb,
	"required" boolean DEFAULT false NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_by_person_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "custom_field_def" ADD CONSTRAINT "custom_field_def_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_field_def" ADD CONSTRAINT "custom_field_def_created_by_person_id_person_id_fk" FOREIGN KEY ("created_by_person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "custom_field_def_team_key_idx" ON "custom_field_def" USING btree ("team_id","key");--> statement-breakpoint
ALTER TABLE "custom_field_def"
	ADD CONSTRAINT "custom_field_def_tipo_valido" CHECK ("field_type" IN ('texto', 'numero', 'selecao', 'booleano', 'data'));
--> statement-breakpoint
ALTER TABLE "custom_field_def"
	ADD CONSTRAINT "custom_field_def_key_valida" CHECK ("key" ~ '^[a-z][a-z0-9_]{1,39}$');
--> statement-breakpoint
ALTER TABLE "custom_field_def"
	ADD CONSTRAINT "custom_field_def_opcoes_coerentes" CHECK (
		("field_type" = 'selecao' AND jsonb_typeof("options") = 'array' AND jsonb_array_length("options") > 0)
		OR ("field_type" <> 'selecao' AND "options" IS NULL)
	);
--> statement-breakpoint

CREATE TABLE "custom_field_value" (
	"id" uuid PRIMARY KEY NOT NULL,
	"person_id" uuid NOT NULL,
	"field_id" uuid NOT NULL,
	"value" jsonb NOT NULL,
	"updated_by_person_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "custom_field_value" ADD CONSTRAINT "custom_field_value_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_field_value" ADD CONSTRAINT "custom_field_value_field_id_custom_field_def_id_fk" FOREIGN KEY ("field_id") REFERENCES "public"."custom_field_def"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_field_value" ADD CONSTRAINT "custom_field_value_updated_by_person_id_person_id_fk" FOREIGN KEY ("updated_by_person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "custom_field_value_person_field_idx" ON "custom_field_value" USING btree ("person_id","field_id");--> statement-breakpoint
CREATE INDEX "custom_field_value_field_idx" ON "custom_field_value" USING btree ("field_id");--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- 3. Consentimento LGPD (ADR 0003) — append-only
-- ---------------------------------------------------------------------------

CREATE TABLE "consent" (
	"id" uuid PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"action" text NOT NULL,
	"granted_by" text NOT NULL,
	"guardian_name" text,
	"guardian_relation" text,
	"evidence_file_id" uuid,
	"notes" text,
	"collected_by_person_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "consent" ADD CONSTRAINT "consent_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent" ADD CONSTRAINT "consent_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent" ADD CONSTRAINT "consent_evidence_file_id_file_asset_id_fk" FOREIGN KEY ("evidence_file_id") REFERENCES "public"."file_asset"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent" ADD CONSTRAINT "consent_collected_by_person_id_person_id_fk" FOREIGN KEY ("collected_by_person_id") REFERENCES "public"."person"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consent_person_kind_idx" ON "consent" USING btree ("person_id","kind","occurred_at");--> statement-breakpoint
ALTER TABLE "consent"
	ADD CONSTRAINT "consent_kind_valido" CHECK ("kind" IN ('dados_cadastrais', 'foto', 'compartilhamento_externo', 'uso_ia'));
--> statement-breakpoint
ALTER TABLE "consent"
	ADD CONSTRAINT "consent_action_valida" CHECK ("action" IN ('concedido', 'revogado'));
--> statement-breakpoint
ALTER TABLE "consent"
	ADD CONSTRAINT "consent_granted_by_valido" CHECK ("granted_by" IN ('responsavel', 'titular'));
--> statement-breakpoint
-- Consentimento dado pelo responsável precisa dizer quem é o responsável.
ALTER TABLE "consent"
	ADD CONSTRAINT "consent_responsavel_identificado" CHECK (
		"action" = 'revogado' OR "granted_by" = 'titular' OR "guardian_name" IS NOT NULL
	);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "consent_somente_insercao"()
RETURNS trigger AS $$
BEGIN
	RAISE EXCEPTION 'consent e append-only: % nao e permitido (revogar cria linha nova)', TG_OP
		USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "consent_sem_update"
	BEFORE UPDATE ON "consent"
	FOR EACH ROW EXECUTE FUNCTION "consent_somente_insercao"();
--> statement-breakpoint
-- DELETE direto recusado; a cascata de exclusão da pessoa (LGPD) continua
-- possível pelo mesmo gatilho dos outros históricos (0011).
CREATE TRIGGER "consent_sem_delete"
	BEFORE DELETE ON "consent"
	FOR EACH ROW EXECUTE FUNCTION "historico_sem_delete_direto"();
--> statement-breakpoint

-- Evidência do consentimento (termo assinado fotografado) é um arquivo novo.
ALTER TABLE "file_asset" DROP CONSTRAINT "file_asset_scope_valid";
--> statement-breakpoint
ALTER TABLE "file_asset"
	ADD CONSTRAINT "file_asset_scope_valid" CHECK ("scope" IN ('perfil_foto', 'comprovante', 'evento_anexo', 'consentimento'));
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- 4. Anúncios direcionados por papel
-- ---------------------------------------------------------------------------

ALTER TABLE "announcement" ADD COLUMN "target_role_key" text;
--> statement-breakpoint
ALTER TABLE "announcement" DROP CONSTRAINT "announcement_scope_valido";
--> statement-breakpoint
ALTER TABLE "announcement"
	ADD CONSTRAINT "announcement_scope_valido" CHECK ("audience_scope" IN ('all', 'group', 'status', 'role'));
--> statement-breakpoint
ALTER TABLE "announcement"
	ADD CONSTRAINT "announcement_role_coerente" CHECK (
		("audience_scope" = 'role' AND "target_role_key" IS NOT NULL)
		OR ("audience_scope" <> 'role' AND "target_role_key" IS NULL)
	);
