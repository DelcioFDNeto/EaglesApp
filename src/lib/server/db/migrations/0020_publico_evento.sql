-- Público-alvo do evento (RF-05.5): todos, subgrupos específicos ou pessoas.
--
-- O subgrupo anfitrião (`event.group_id`) continua sendo "onde o evento
-- acontece"; o público é quem pode vê-lo e responder. `all` não gera linhas.

ALTER TABLE "event" ADD COLUMN "audience_scope" text DEFAULT 'all' NOT NULL;--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_audience_scope_check" CHECK ("audience_scope" IN ('all','groups','people'));--> statement-breakpoint

CREATE TABLE "event_audience" (
	"id" uuid PRIMARY KEY NOT NULL,
	"event_id" uuid NOT NULL,
	"group_id" uuid,
	"person_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_audience_alvo_check" CHECK (("group_id" IS NOT NULL) <> ("person_id" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "event_audience" ADD CONSTRAINT "event_audience_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_audience" ADD CONSTRAINT "event_audience_group_id_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_audience" ADD CONSTRAINT "event_audience_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_audience_event_idx" ON "event_audience" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_audience_group_idx" ON "event_audience" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "event_audience_person_idx" ON "event_audience" USING btree ("person_id");--> statement-breakpoint
CREATE UNIQUE INDEX "event_audience_group_unique_idx" ON "event_audience" USING btree ("event_id","group_id");--> statement-breakpoint
CREATE UNIQUE INDEX "event_audience_person_unique_idx" ON "event_audience" USING btree ("event_id","person_id");--> statement-breakpoint

-- Preserva o comportamento anterior: evento com PG anfitrião já era visto
-- pelos integrantes daquele PG. Sem o preenchimento, todo evento antigo
-- passaria a valer para a equipe inteira.
UPDATE "event" SET "audience_scope" = 'groups' WHERE "group_id" IS NOT NULL;--> statement-breakpoint
INSERT INTO "event_audience" ("id", "event_id", "group_id", "created_at")
SELECT gen_random_uuid(), "id", "group_id", now() FROM "event" WHERE "group_id" IS NOT NULL;
