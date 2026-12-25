-- Hall dos Líderes: o que a liderança acrescenta ao mural. Quem lidera ou liderou pelo app entra
-- pelo `mandato_lider`; aqui ficam os líderes de antes do app, a foto, a frase e a história.
CREATE TABLE IF NOT EXISTS "lider_hall" (
	"id" uuid PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL,
	"person_id" uuid,
	"nome" text,
	"foto_file_id" uuid,
	"frase" text,
	"legado" text,
	"oculto" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	-- Alguém do cadastro ou um nome digitado, nunca os dois nem nenhum.
	CONSTRAINT "lider_hall_quem" CHECK (("person_id" IS NULL) <> ("nome" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "lider_hall" ADD CONSTRAINT "lider_hall_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "lider_hall" ADD CONSTRAINT "lider_hall_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "lider_hall" ADD CONSTRAINT "lider_hall_foto_file_id_file_asset_id_fk" FOREIGN KEY ("foto_file_id") REFERENCES "public"."file_asset"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "lider_hall_team_person_idx" ON "lider_hall" USING btree ("team_id","person_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lider_hall_foto_idx" ON "lider_hall" USING btree ("foto_file_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "lider_hall_periodo" (
	"id" uuid PRIMARY KEY NOT NULL,
	"lider_id" uuid NOT NULL,
	"inicio_ano" integer NOT NULL,
	"inicio_mes" integer,
	"fim_ano" integer NOT NULL,
	"fim_mes" integer,
	CONSTRAINT "lider_hall_periodo_valido" CHECK (
		"inicio_ano" BETWEEN 1990 AND 2100
		AND "fim_ano" BETWEEN 1990 AND 2100
		AND coalesce("inicio_mes", 1) BETWEEN 1 AND 12
		AND coalesce("fim_mes", 12) BETWEEN 1 AND 12
		AND "inicio_ano" * 12 + coalesce("inicio_mes", 1) <= "fim_ano" * 12 + coalesce("fim_mes", 12)
	)
);
--> statement-breakpoint
ALTER TABLE "lider_hall_periodo" ADD CONSTRAINT "lider_hall_periodo_lider_id_lider_hall_id_fk" FOREIGN KEY ("lider_id") REFERENCES "public"."lider_hall"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lider_hall_periodo_lider_idx" ON "lider_hall_periodo" USING btree ("lider_id");
--> statement-breakpoint

-- Novo escopo: 'lider_foto' (a foto do retrato). Entra pelo serviço de mídias, sem os dados do
-- celular, e vê quem vê o Hall.
ALTER TABLE "file_asset" DROP CONSTRAINT "file_asset_scope_valid";
--> statement-breakpoint
ALTER TABLE "file_asset"
	ADD CONSTRAINT "file_asset_scope_valid" CHECK ("scope" IN ('perfil_foto', 'comprovante', 'evento_anexo', 'consentimento', 'trofeu_arte', 'trofeu_foto', 'award_audio', 'evento_convite', 'award_foto', 'lider_foto'));
