-- Eagles Awards: suporte a trilha sonora de fundo (tipo e slot `trilha`) e limite de até 12 MB
-- para áudios da cerimônia (`award_audio`), mantendo 3 MB para os demais escopos de `file_asset`.

ALTER TABLE "award_audio" DROP CONSTRAINT "award_audio_kind_valid";
--> statement-breakpoint
ALTER TABLE "award_audio"
	ADD CONSTRAINT "award_audio_kind_valid" CHECK ("kind" IN ('aplausos', 'suspense', 'tambores', 'fanfarra', 'comedia', 'drama', 'reacao', 'trilha'));
--> statement-breakpoint

ALTER TABLE "award_audio" DROP CONSTRAINT "award_audio_slot_valid";
--> statement-breakpoint
ALTER TABLE "award_audio"
	ADD CONSTRAINT "award_audio_slot_valid" CHECK ("slot" IS NULL OR "slot" IN ('cortina', 'suspense', 'vencedor', 'trilha'));
--> statement-breakpoint

ALTER TABLE "file_asset" DROP CONSTRAINT "file_asset_size_valid";
--> statement-breakpoint
ALTER TABLE "file_asset"
	ADD CONSTRAINT "file_asset_size_valid" CHECK (("scope" = 'award_audio' AND "size_bytes" > 0 AND "size_bytes" <= 12582912) OR ("scope" <> 'award_audio' AND "size_bytes" > 0 AND "size_bytes" <= 3145728));
