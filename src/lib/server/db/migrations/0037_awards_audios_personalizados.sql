-- Eagles Awards: biblioteca de áudios personalizados da equipe (aplausos, suspense, tambores,
-- reações e fanfarras) enviados em MP3, WAV, OGG, M4A ou WebM.

ALTER TABLE "file_asset" DROP CONSTRAINT "file_asset_scope_valid";
--> statement-breakpoint
ALTER TABLE "file_asset"
	ADD CONSTRAINT "file_asset_scope_valid" CHECK ("scope" IN ('perfil_foto', 'comprovante', 'evento_anexo', 'consentimento', 'trofeu_arte', 'trofeu_foto', 'award_audio'));
--> statement-breakpoint

ALTER TABLE "file_asset" DROP CONSTRAINT "file_asset_mime_valid";
--> statement-breakpoint
ALTER TABLE "file_asset"
	ADD CONSTRAINT "file_asset_mime_valid" CHECK ("mime_type" IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4', 'audio/webm'));
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "award_audio" (
	"id" uuid PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" text DEFAULT 'reacao' NOT NULL,
	"slot" text,
	"created_by_person_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "award_audio_kind_valid" CHECK ("kind" IN ('aplausos', 'suspense', 'tambores', 'fanfarra', 'comedia', 'drama', 'reacao')),
	CONSTRAINT "award_audio_slot_valid" CHECK ("slot" IS NULL OR "slot" IN ('cortina', 'suspense', 'vencedor'))
);
--> statement-breakpoint
ALTER TABLE "award_audio" ADD CONSTRAINT "award_audio_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "award_audio" ADD CONSTRAINT "award_audio_file_id_file_asset_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."file_asset"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "award_audio" ADD CONSTRAINT "award_audio_created_by_person_id_person_id_fk" FOREIGN KEY ("created_by_person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "award_audio_team_idx" ON "award_audio" USING btree ("team_id","created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "award_audio_file_idx" ON "award_audio" USING btree ("file_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "award_audio_team_slot_idx" ON "award_audio" USING btree ("team_id","slot") WHERE "slot" IS NOT NULL;
