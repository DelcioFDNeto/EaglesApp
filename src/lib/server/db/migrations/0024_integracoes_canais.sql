-- Preferências por canal (Web Push e WhatsApp) + histórico sanitizado de envios WhatsApp.

ALTER TABLE "notification_preference" ADD COLUMN IF NOT EXISTS "push_enabled" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
ALTER TABLE "notification_preference" ADD COLUMN IF NOT EXISTS "whatsapp_enabled" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "whatsapp_delivery_log" (
	"id" uuid PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"kind" text NOT NULL,
	"target_masked" text NOT NULL,
	"status" text NOT NULL,
	"error_message" text,
	"actor_person_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "whatsapp_delivery_log" ADD CONSTRAINT "whatsapp_delivery_log_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "whatsapp_delivery_log" ADD CONSTRAINT "whatsapp_delivery_log_actor_person_id_person_id_fk" FOREIGN KEY ("actor_person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "whatsapp_delivery_log_team_created_idx" ON "whatsapp_delivery_log" USING btree ("team_id","created_at");
