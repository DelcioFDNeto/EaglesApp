-- Eagles Awards: foto para quem não tem cadastro (spec 2026-12-14).
--
-- 1. O escopo novo `award_foto`: a foto de um nome digitado, já limpa pelo container de mídias.
-- 2. `award_entry_member.photo_file_id`: a foto do membro, só em nome digitado (quem tem cadastro
--    usa a foto do perfil). Apagar o arquivo tira a foto do membro, sem apagar o membro.

ALTER TABLE "file_asset" DROP CONSTRAINT "file_asset_scope_valid";
--> statement-breakpoint
ALTER TABLE "file_asset"
	ADD CONSTRAINT "file_asset_scope_valid" CHECK ("scope" IN ('perfil_foto', 'comprovante', 'evento_anexo', 'consentimento', 'trofeu_arte', 'trofeu_foto', 'award_audio', 'evento_convite', 'award_foto'));
--> statement-breakpoint
ALTER TABLE "award_entry_member" ADD COLUMN "photo_file_id" uuid;
--> statement-breakpoint
ALTER TABLE "award_entry_member" ADD CONSTRAINT "award_entry_member_photo_file_id_file_asset_id_fk" FOREIGN KEY ("photo_file_id") REFERENCES "public"."file_asset"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "award_entry_member"
	ADD CONSTRAINT "award_entry_member_photo_only_typed" CHECK ("photo_file_id" IS NULL OR "typed_name" IS NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "award_entry_member_photo_idx" ON "award_entry_member" USING btree ("photo_file_id");
