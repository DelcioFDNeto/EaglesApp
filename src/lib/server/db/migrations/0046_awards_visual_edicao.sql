-- Eagles Awards: tema visual dedicado por edição/ano (ex.: Star Wars em 2026),
-- isolado do tema global do Estúdio 3D do Hall da Fama.

ALTER TABLE "award_edition" ADD COLUMN IF NOT EXISTS "visual_config" jsonb;
--> statement-breakpoint
-- Preserva automaticamente o tema Star Wars já salvo pela equipe na edição de 2026,
-- para que visitar 2026 continue sempre em Star Wars mesmo ao trocar o Estúdio 3D global.
-- Em bancos novos (como testes automatizados), nenhuma edição existe neste momento.
UPDATE "award_edition" AS ae
SET "visual_config" = s."value"
FROM "setting" AS s
WHERE ae."year" = 2026
  AND ae."visual_config" IS NULL
  AND s."team_id" = ae."team_id"
  AND s."key" = 'hall.visual'
  AND s."scope_type" = 'global'
  AND s."scope_id" IS NULL
  AND (
    s."value"->>'preset' = 'star-wars'
    OR s."value"->'efeitos3d'->>'cenarioTema' = 'star-wars'
  );
