-- Conquistas de cada pessoa: até aqui, só o aparelho lembrava.

CREATE TABLE IF NOT EXISTS "conquista" (
	"id" uuid PRIMARY KEY NOT NULL,
	"person_id" uuid NOT NULL REFERENCES "person"("id") ON DELETE cascade,
	"chave" text NOT NULL,
	"conquistada_em" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "conquista_person_chave_idx" ON "conquista" ("person_id", "chave");
