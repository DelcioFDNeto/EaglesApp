-- Fila de envio: Web Push e WhatsApp saem em segundo plano, com novas tentativas.

CREATE TABLE IF NOT EXISTS "fila_envio" (
	"id" uuid PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL,
	"person_id" uuid,
	"canal" text NOT NULL,
	"conteudo" jsonb NOT NULL,
	"referencia" text,
	"respeitar_silencio" boolean DEFAULT true NOT NULL,
	"tentativas" integer DEFAULT 0 NOT NULL,
	"enviar_em" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fila_envio_canal_valid" CHECK ("canal" IN ('push', 'whatsapp'))
);
--> statement-breakpoint
ALTER TABLE "fila_envio" ADD CONSTRAINT "fila_envio_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "fila_envio" ADD CONSTRAINT "fila_envio_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "fila_envio_canal_enviar_idx" ON "fila_envio" USING btree ("canal","enviar_em");
