ALTER TABLE "notification" DROP CONSTRAINT IF EXISTS "notification_kind_valid";
--> statement-breakpoint
ALTER TABLE "notification"
	ADD CONSTRAINT "notification_kind_valid" CHECK ("kind" IN ('evento', 'rsvp', 'escala', 'anuncio', 'financeiro', 'grupo', 'sistema', 'aniversario'));
