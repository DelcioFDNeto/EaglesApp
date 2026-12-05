-- O mínimo de contribuição vale a partir do mês em que foi definido (RN-22). As regras
-- de antes ficam sem meses e valem sempre, como antes. Trocar uma regra fecha a anterior
-- no mês anterior ao da nova: o passado continua medido pelo mínimo que valia nele.
ALTER TABLE "contribution_rule" ADD COLUMN "from_month" text;
--> statement-breakpoint
ALTER TABLE "contribution_rule" ADD COLUMN "until_month" text;
--> statement-breakpoint
ALTER TABLE "contribution_rule" ADD CONSTRAINT "contribution_rule_from_month_valid" CHECK ("from_month" IS NULL OR "from_month" ~ '^\d{4}-(0[1-9]|1[0-2])$');
--> statement-breakpoint
ALTER TABLE "contribution_rule" ADD CONSTRAINT "contribution_rule_until_month_valid" CHECK ("until_month" IS NULL OR "until_month" ~ '^\d{4}-(0[1-9]|1[0-2])$');
