-- Hall da Fama (spec 2026-12-06): a estante de troféus da equipe e o Eagles Awards.
--
-- 1. `trophy` e `trophy_photo`: os troféus da equipe, com a arte do evento num
--    quadro e até 8 fotos. Forma e emblema não têm CHECK: a coleção cresce no
--    código (src/lib/shared/hall/colecao.ts) e a API valida por ela.
-- 2. `award_edition`, `award_category`, `award_entry` e `award_entry_member`: o
--    Eagles Awards de cada ano. O banco garante um vencedor por categoria e que
--    cada membro de um registro seja uma pessoa do cadastro ou um nome digitado.
--    `award_entry_member.person_id` não tem ação no delete: quem tem prêmio sai
--    das listas pela anonimização, e a exclusão definitiva é recusada.
-- 3. Os arquivos ganham os escopos `trofeu_arte` e `trofeu_foto`.
-- 4. Permissões `hall.view` (líder, conselheiro e membro) e `hall.manage` (líder e
--    conselheiro). Papéis personalizados não recebem as permissões novas: quem
--    cuida dos papéis decide. O Master tem o catálogo inteiro.

CREATE TABLE IF NOT EXISTS "trophy" (
	"id" uuid PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL,
	"name" text NOT NULL,
	"year" integer NOT NULL,
	"event_id" uuid,
	"event_name" text,
	"shape" text NOT NULL,
	"emblem" text NOT NULL,
	"metal" text DEFAULT 'ouro' NOT NULL,
	"art_file_id" uuid,
	"art_format" text,
	"story" text,
	"created_by_person_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trophy_metal_valid" CHECK ("metal" IN ('ouro', 'prata', 'bronze')),
	CONSTRAINT "trophy_art_format_valid" CHECK ("art_format" IS NULL OR "art_format" IN ('retrato', 'quadrado', 'paisagem')),
	CONSTRAINT "trophy_year_valid" CHECK ("year" BETWEEN 1990 AND 2100)
);
--> statement-breakpoint
ALTER TABLE "trophy" ADD CONSTRAINT "trophy_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "trophy" ADD CONSTRAINT "trophy_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "trophy" ADD CONSTRAINT "trophy_art_file_id_file_asset_id_fk" FOREIGN KEY ("art_file_id") REFERENCES "public"."file_asset"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "trophy" ADD CONSTRAINT "trophy_created_by_person_id_person_id_fk" FOREIGN KEY ("created_by_person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "trophy_team_year_idx" ON "trophy" USING btree ("team_id","year");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trophy_photo" (
	"id" uuid PRIMARY KEY NOT NULL,
	"trophy_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "trophy_photo" ADD CONSTRAINT "trophy_photo_trophy_id_trophy_id_fk" FOREIGN KEY ("trophy_id") REFERENCES "public"."trophy"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "trophy_photo" ADD CONSTRAINT "trophy_photo_file_id_file_asset_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."file_asset"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "trophy_photo_trophy_idx" ON "trophy_photo" USING btree ("trophy_id","position");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "trophy_photo_file_idx" ON "trophy_photo" USING btree ("file_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "award_edition" (
	"id" uuid PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL,
	"year" integer NOT NULL,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"published_at" timestamp with time zone,
	"published_by_person_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "award_edition_status_valid" CHECK ("status" IN ('rascunho', 'publicada')),
	CONSTRAINT "award_edition_published_valid" CHECK (("status" = 'publicada') = ("published_at" IS NOT NULL)),
	CONSTRAINT "award_edition_year_valid" CHECK ("year" BETWEEN 1990 AND 2100)
);
--> statement-breakpoint
ALTER TABLE "award_edition" ADD CONSTRAINT "award_edition_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "award_edition" ADD CONSTRAINT "award_edition_published_by_person_id_person_id_fk" FOREIGN KEY ("published_by_person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "award_edition_team_year_idx" ON "award_edition" USING btree ("team_id","year");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "award_category" (
	"id" uuid PRIMARY KEY NOT NULL,
	"edition_id" uuid NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "award_category" ADD CONSTRAINT "award_category_edition_id_award_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."award_edition"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "award_category_edition_idx" ON "award_category" USING btree ("edition_id","position");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "award_entry" (
	"id" uuid PRIMARY KEY NOT NULL,
	"category_id" uuid NOT NULL,
	"group_label" text,
	"is_winner" boolean DEFAULT false NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "award_entry" ADD CONSTRAINT "award_entry_category_id_award_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."award_category"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "award_entry_category_idx" ON "award_entry" USING btree ("category_id","position");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "award_entry_one_winner_idx" ON "award_entry" USING btree ("category_id") WHERE "is_winner";
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "award_entry_member" (
	"id" uuid PRIMARY KEY NOT NULL,
	"entry_id" uuid NOT NULL,
	"person_id" uuid,
	"typed_name" text,
	"position" integer NOT NULL,
	CONSTRAINT "award_entry_member_kind_valid" CHECK (("person_id" IS NULL) <> ("typed_name" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "award_entry_member" ADD CONSTRAINT "award_entry_member_entry_id_award_entry_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."award_entry"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "award_entry_member" ADD CONSTRAINT "award_entry_member_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "award_entry_member_entry_idx" ON "award_entry_member" USING btree ("entry_id","position");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "award_entry_member_person_idx" ON "award_entry_member" USING btree ("person_id");
--> statement-breakpoint

-- A arte do evento e as fotos de troféu são arquivos novos.
ALTER TABLE "file_asset" DROP CONSTRAINT "file_asset_scope_valid";
--> statement-breakpoint
ALTER TABLE "file_asset"
	ADD CONSTRAINT "file_asset_scope_valid" CHECK ("scope" IN ('perfil_foto', 'comprovante', 'evento_anexo', 'consentimento', 'trofeu_arte', 'trofeu_foto'));
--> statement-breakpoint

INSERT INTO "permission" ("key", "description")
VALUES ('hall.view', 'Ver o Hall da Fama'), ('hall.manage', 'Gerenciar troféus e o Eagles Awards')
ON CONFLICT ("key") DO NOTHING;--> statement-breakpoint
INSERT INTO "role_permission" ("role_id", "permission_key")
SELECT "id", 'hall.view' FROM "role" WHERE "key" IN ('lider', 'conselheiro', 'membro')
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "role_permission" ("role_id", "permission_key")
SELECT "id", 'hall.manage' FROM "role" WHERE "key" IN ('lider', 'conselheiro')
ON CONFLICT DO NOTHING;
