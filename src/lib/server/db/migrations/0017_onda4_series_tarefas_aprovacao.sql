-- Onda 4 — recorrência de agenda, tarefas de ata e aprovação de despesas em etapas.
--
--   1. Séries de eventos (`event_series` + `event.series_id`): ocorrências
--      materializadas, cada uma um evento comum (chamada e RSVP não mudam).
--   2. Tarefas (`tarefa`): itens de ação extraídos de atas ou criados à mão.
--   3. Aprovação em etapas (`finance_approval`, append-only) e o plano de
--      etapas congelado na despesa (`finance_transaction.approval_levels`).
--   4. Permissões novas: `finance.review` (etapa do conselheiro) e
--      `finance.request` (membro pede reembolso/despesa para aprovação).

-- ---------------------------------------------------------------------------
-- 1. Séries de eventos
-- ---------------------------------------------------------------------------

CREATE TABLE "event_series" (
	"id" uuid PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL,
	"frequency" text NOT NULL,
	"until_date" date,
	"ended_at" timestamp with time zone,
	"created_by_person_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "event_series" ADD CONSTRAINT "event_series_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_series" ADD CONSTRAINT "event_series_created_by_person_id_person_id_fk" FOREIGN KEY ("created_by_person_id") REFERENCES "public"."person"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_series_team_idx" ON "event_series" USING btree ("team_id");--> statement-breakpoint
ALTER TABLE "event_series"
	ADD CONSTRAINT "event_series_frequencia_valida" CHECK ("frequency" IN ('semanal', 'quinzenal', 'mensal'));
--> statement-breakpoint

ALTER TABLE "event" ADD COLUMN "series_id" uuid;
--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "series_index" integer;
--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_series_id_event_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."event_series"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_series_starts_idx" ON "event" USING btree ("series_id","starts_at");--> statement-breakpoint
-- Uma posição por série: a extensão automática não duplica ocorrência.
CREATE UNIQUE INDEX "event_series_index_unique_idx" ON "event" USING btree ("series_id","series_index") WHERE "series_id" IS NOT NULL;--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- 2. Tarefas (itens de ação de atas)
-- ---------------------------------------------------------------------------

CREATE TABLE "tarefa" (
	"id" uuid PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL,
	"titulo" text NOT NULL,
	"descricao" text,
	"responsavel_person_id" uuid,
	"prazo" date,
	"status" text DEFAULT 'aberta' NOT NULL,
	"origem" text DEFAULT 'manual' NOT NULL,
	"event_id" uuid,
	"group_id" uuid,
	"criado_por_person_id" uuid NOT NULL,
	"concluida_em" timestamp with time zone,
	"concluida_por_person_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tarefa" ADD CONSTRAINT "tarefa_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarefa" ADD CONSTRAINT "tarefa_responsavel_person_id_person_id_fk" FOREIGN KEY ("responsavel_person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarefa" ADD CONSTRAINT "tarefa_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarefa" ADD CONSTRAINT "tarefa_group_id_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."group"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarefa" ADD CONSTRAINT "tarefa_criado_por_person_id_person_id_fk" FOREIGN KEY ("criado_por_person_id") REFERENCES "public"."person"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarefa" ADD CONSTRAINT "tarefa_concluida_por_person_id_person_id_fk" FOREIGN KEY ("concluida_por_person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tarefa_team_status_idx" ON "tarefa" USING btree ("team_id","status");--> statement-breakpoint
CREATE INDEX "tarefa_responsavel_idx" ON "tarefa" USING btree ("responsavel_person_id");--> statement-breakpoint
ALTER TABLE "tarefa"
	ADD CONSTRAINT "tarefa_status_valido" CHECK ("status" IN ('aberta', 'concluida', 'cancelada'));
--> statement-breakpoint
ALTER TABLE "tarefa"
	ADD CONSTRAINT "tarefa_origem_valida" CHECK ("origem" IN ('ata', 'manual'));
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- 3. Aprovação de despesas em etapas
-- ---------------------------------------------------------------------------

-- Plano de etapas congelado no lançamento (ex.: ["conselheiro","lider"]).
-- Coluna nova não dispara o gatilho de imutabilidade: ele roda em UPDATE de
-- linha, e o plano só é escrito no INSERT.
ALTER TABLE "finance_transaction" ADD COLUMN "approval_levels" jsonb;
--> statement-breakpoint

CREATE TABLE "finance_approval" (
	"id" uuid PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL,
	"transaction_id" uuid NOT NULL,
	"level" text NOT NULL,
	"decision" text NOT NULL,
	"decided_by_person_id" uuid NOT NULL,
	"reason" text,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "finance_approval" ADD CONSTRAINT "finance_approval_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_approval" ADD CONSTRAINT "finance_approval_transaction_id_finance_transaction_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."finance_transaction"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_approval" ADD CONSTRAINT "finance_approval_decided_by_person_id_person_id_fk" FOREIGN KEY ("decided_by_person_id") REFERENCES "public"."person"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "finance_approval_tx_level_idx" ON "finance_approval" USING btree ("transaction_id","level");--> statement-breakpoint
ALTER TABLE "finance_approval"
	ADD CONSTRAINT "finance_approval_level_valido" CHECK ("level" IN ('conselheiro', 'lider'));
--> statement-breakpoint
ALTER TABLE "finance_approval"
	ADD CONSTRAINT "finance_approval_decision_valida" CHECK ("decision" IN ('aprovado', 'rejeitado'));
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "finance_approval_somente_insercao"()
RETURNS trigger AS $$
BEGIN
	RAISE EXCEPTION 'finance_approval e append-only: % nao e permitido', TG_OP
		USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER "finance_approval_imutavel"
	BEFORE UPDATE OR DELETE ON "finance_approval"
	FOR EACH ROW EXECUTE FUNCTION "finance_approval_somente_insercao"();
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- 4. Permissões novas, concedidas aos papéis de sistema já instalados
-- ---------------------------------------------------------------------------

INSERT INTO "permission" ("key", "description") VALUES
	('finance.review', 'Revisar despesas na etapa do conselheiro'),
	('finance.request', 'Pedir reembolso ou despesa para aprovação')
ON CONFLICT ("key") DO NOTHING;
--> statement-breakpoint
INSERT INTO "role_permission" ("role_id", "permission_key")
SELECT r."id", p.chave FROM "role" r
CROSS JOIN (VALUES ('finance.review'), ('finance.request')) AS p(chave)
WHERE r."key" IN ('lider', 'conselheiro')
	AND NOT EXISTS (
		SELECT 1 FROM "role_permission" rp
		WHERE rp."role_id" = r."id" AND rp."permission_key" = p.chave
	);
--> statement-breakpoint
INSERT INTO "role_permission" ("role_id", "permission_key")
SELECT r."id", 'finance.request' FROM "role" r
WHERE r."key" = 'membro'
	AND NOT EXISTS (
		SELECT 1 FROM "role_permission" rp
		WHERE rp."role_id" = r."id" AND rp."permission_key" = 'finance.request'
	);
