-- Eagles Awards: cada categoria pode escolher o ícone da águia e o efeito sonoro de reação.
-- Sem CHECK no banco: o catálogo cresce em `src/lib/shared/hall/aguias-awards.ts`.
ALTER TABLE "award_category" ADD COLUMN IF NOT EXISTS "eagle_icon" text DEFAULT 'padrao' NOT NULL;
--> statement-breakpoint
ALTER TABLE "award_category" ADD COLUMN IF NOT EXISTS "sound_effect" text DEFAULT 'fanfarra' NOT NULL;
