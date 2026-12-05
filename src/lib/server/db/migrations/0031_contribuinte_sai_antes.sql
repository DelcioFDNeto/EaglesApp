-- Tirar alguém da lista no mês em que entrou (spec do painel, seção 3): o fim pode
-- ficar um mês antes do início, "saiu antes de começar". Os meses são 'AAAA-MM'; a
-- comparação vira número de meses (ano * 12 + mês).
ALTER TABLE "finance_contributor" DROP CONSTRAINT "finance_contributor_end_valid";--> statement-breakpoint
ALTER TABLE "finance_contributor" ADD CONSTRAINT "finance_contributor_end_valid" CHECK (
	"end_month" IS NULL OR CASE
		WHEN "end_month" ~ '^\d{4}-(0[1-9]|1[0-2])$' THEN
			substr("end_month", 1, 4)::int * 12 + substr("end_month", 6, 2)::int
				>= substr("start_month", 1, 4)::int * 12 + substr("start_month", 6, 2)::int - 1
		ELSE false
	END
);
