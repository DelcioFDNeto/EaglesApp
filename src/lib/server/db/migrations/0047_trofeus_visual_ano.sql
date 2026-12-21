-- Hall da Fama (Troféus): tema visual dedicado por ano de troféu (ex.: 2026 em Star Wars),
-- permitindo que cada ano adira ao padrão global ou mantenha seu próprio tema.

CREATE TABLE IF NOT EXISTS "trophy_year_visual" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL REFERENCES "team"("id") ON DELETE cascade,
	"year" integer NOT NULL,
	"visual_config" jsonb NOT NULL,
	"updated_by_person_id" uuid REFERENCES "person"("id") ON DELETE set null,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "trophy_year_visual_team_year_idx" ON "trophy_year_visual" USING btree ("team_id","year");
--> statement-breakpoint
-- Preserva automaticamente o tema Star Wars de 2026 nos troféus de equipes que já tenham
-- troféus de 2026 cadastrados e visual Star Wars na edição 2026 ou no padrão global.
INSERT INTO "trophy_year_visual" ("team_id", "year", "visual_config")
SELECT DISTINCT
	t."team_id",
	2026,
	COALESCE(ae."visual_config", s."value")
FROM "trophy" AS t
LEFT JOIN "award_edition" AS ae
	ON ae."team_id" = t."team_id"
	AND ae."year" = 2026
	AND ae."visual_config" IS NOT NULL
LEFT JOIN "setting" AS s
	ON s."team_id" = t."team_id"
	AND s."key" = 'hall.visual'
	AND s."scope_type" = 'global'
	AND s."scope_id" IS NULL
	AND (
		s."value"->>'preset' = 'star-wars'
		OR s."value"->'efeitos3d'->>'cenarioTema' = 'star-wars'
	)
WHERE t."year" = 2026
	AND COALESCE(ae."visual_config", s."value") IS NOT NULL
ON CONFLICT ("team_id", "year") DO NOTHING;
