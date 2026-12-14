-- Eagles Awards: libera múltiplos vencedores por categoria (empate / co-vencedores).
--
-- Remove o índice único parcial `award_entry_one_winner_idx` criado em 0034_hall_da_fama
-- e mantém um índice parcial comum para consultas rápidas de vencedores por categoria.

DROP INDEX IF EXISTS "award_entry_one_winner_idx";
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "award_entry_winners_idx" ON "award_entry" USING btree ("category_id") WHERE "is_winner";
