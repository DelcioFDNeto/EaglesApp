-- Eagles Awards: cada categoria escolhe como é revelada na cerimônia.
-- false (padrão): os indicados entram um a um antes do vencedor.
-- true: a categoria vai direto ao suspense e ao vencedor, sem mostrar os indicados.
ALTER TABLE "award_category" ADD COLUMN IF NOT EXISTS "reveal_direct" boolean DEFAULT false NOT NULL;
