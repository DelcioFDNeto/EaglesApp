-- Entrada na equipe (ano ou edição do Outside configurável pela liderança).
-- Permite saber desde quando cada membro faz parte dos Eagles e gerenciar as edições do Outside.

CREATE TABLE IF NOT EXISTS "outside_edition" (
	"id" uuid PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL REFERENCES "team"("id") ON DELETE cascade,
	"year" integer NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL DEFAULT 0,
	"archived_at" timestamp with time zone,
	"created_by_person_id" uuid REFERENCES "person"("id") ON DELETE set null,
	"created_at" timestamp with time zone NOT NULL DEFAULT now(),
	"updated_at" timestamp with time zone NOT NULL DEFAULT now(),
	CONSTRAINT "outside_edition_year_chk" CHECK ("year" >= 2015 AND "year" <= 2100),
	CONSTRAINT "outside_edition_name_chk" CHECK (length(trim("name")) >= 1)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "outside_edition_team_year_idx"
	ON "outside_edition" ("team_id", "year" DESC, "position" ASC);
--> statement-breakpoint
ALTER TABLE "person_profile"
	ADD COLUMN IF NOT EXISTS "entrada_ano" integer,
	ADD COLUMN IF NOT EXISTS "entrada_outside_id" uuid REFERENCES "outside_edition"("id") ON DELETE set null,
	ADD COLUMN IF NOT EXISTS "ainda_sem_outside" boolean;
--> statement-breakpoint
ALTER TABLE "person_profile"
	DROP CONSTRAINT IF EXISTS "person_profile_entrada_ano_chk";
--> statement-breakpoint
ALTER TABLE "person_profile"
	ADD CONSTRAINT "person_profile_entrada_ano_chk"
	CHECK ("entrada_ano" IS NULL OR ("entrada_ano" >= 2015 AND "entrada_ano" <= 2100));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "person_profile_entrada_ano_idx"
	ON "person_profile" ("entrada_ano");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "person_profile_entrada_outside_idx"
	ON "person_profile" ("entrada_outside_id");
