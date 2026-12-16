-- Eagles Awards: título temático opcional de cada categoria (como nome de filme ou episódio),
-- mostrado acima do nome na cerimônia e nos cards de resultados. Vazio, a categoria fica como antes.

ALTER TABLE "award_category" ADD COLUMN IF NOT EXISTS "themed_title" text DEFAULT '' NOT NULL;
