-- Financeiro com painel (spec 2026-12-05): mês de referência da contribuição
-- mensal, "entre contas", lista de contribuintes e os dados iniciais (contas
-- Conta e Espécie, categoria Vendas e as categorias de sistema).
--
-- Os INSERT do fim só completam o que falta, como na 0029: rodar de novo não
-- duplica, e o que a liderança já montou nunca é mexido. Equipes novas recebem
-- o mesmo por src/lib/server/financeiro/categorias-iniciais.ts.
ALTER TABLE "finance_category" ADD COLUMN "system_kind" text;
--> statement-breakpoint
ALTER TABLE "finance_category" ADD CONSTRAINT "finance_category_system_kind_valid" CHECK ("system_kind" IS NULL OR "system_kind" IN ('saldo_inicial', 'transferencia'));
--> statement-breakpoint
ALTER TABLE "finance_transaction" ADD COLUMN "reference_month" text;
--> statement-breakpoint
ALTER TABLE "finance_transaction" ADD COLUMN "transfer_id" uuid;
--> statement-breakpoint
ALTER TABLE "finance_transaction" ADD CONSTRAINT "finance_tx_reference_month_valid" CHECK ("reference_month" IS NULL OR "reference_month" ~ '^\d{4}-(0[1-9]|1[0-2])$');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "finance_tx_reference_idx" ON "finance_transaction" USING btree ("team_id","category_id","person_id","reference_month");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "finance_tx_transfer_idx" ON "finance_transaction" USING btree ("transfer_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "finance_contributor" (
	"id" uuid PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"start_month" text NOT NULL,
	"end_month" text,
	"created_by_person_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "finance_contributor_start_valid" CHECK ("start_month" ~ '^\d{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "finance_contributor_end_valid" CHECK ("end_month" IS NULL OR ("end_month" ~ '^\d{4}-(0[1-9]|1[0-2])$' AND "end_month" >= "start_month"))
);
--> statement-breakpoint
ALTER TABLE "finance_contributor" ADD CONSTRAINT "finance_contributor_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "finance_contributor" ADD CONSTRAINT "finance_contributor_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "finance_contributor" ADD CONSTRAINT "finance_contributor_category_id_finance_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."finance_category"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "finance_contributor" ADD CONSTRAINT "finance_contributor_created_by_person_id_person_id_fk" FOREIGN KEY ("created_by_person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "finance_contributor_team_category_idx" ON "finance_contributor" USING btree ("team_id","category_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "finance_contributor_team_person_category_idx" ON "finance_contributor" USING btree ("team_id","person_id","category_id");
--> statement-breakpoint
-- RN-21: a única mudança aceita continua sendo a transição de aprovação, e agora
-- ela também não pode trocar o mês de referência nem o par do "entre contas".
CREATE OR REPLACE FUNCTION impedir_mutacao_financeiro()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
	IF TG_OP = 'DELETE' THEN
		RAISE EXCEPTION 'Movimentações financeiras não podem ser excluídas fisicamente (RN-21). Faça um estorno.';
	END IF;

	IF TG_OP = 'UPDATE' THEN
		-- Permite transição de aprovação (pendente_aprovacao -> confirmada | rejeitada) sem alterar valores
		IF OLD.status = 'pendente_aprovacao'
			AND NEW.status IN ('confirmada', 'rejeitada')
			AND NEW.amount_cents = OLD.amount_cents
			AND NEW.kind = OLD.kind
			AND NEW.category_id = OLD.category_id
			AND NEW.occurred_at = OLD.occurred_at
			AND NEW.description = OLD.description
			AND NEW.reverses_transaction_id IS NOT DISTINCT FROM OLD.reverses_transaction_id
			AND NEW.reference_month IS NOT DISTINCT FROM OLD.reference_month
			AND NEW.transfer_id IS NOT DISTINCT FROM OLD.transfer_id
		THEN
			RETURN NEW;
		END IF;

		RAISE EXCEPTION 'Movimentação financeira confirmada é imutável (RN-21). Para corrigir, faça um estorno e lance novamente.';
	END IF;

	RETURN NEW;
END;
$$;
--> statement-breakpoint
-- Vendas e as categorias de sistema, pelo slug, para toda equipe que ainda não tem.
INSERT INTO "finance_category" ("id", "team_id", "name", "slug", "kind", "is_donation", "system_kind")
SELECT gen_random_uuid(), t."id", c.nome, c.slug, c.tipo, false, c.sistema
FROM "team" t
CROSS JOIN (
	VALUES
		('Vendas', 'vendas', 'entrada', NULL::text),
		('Saldo inicial', 'saldo-inicial', 'entrada', 'saldo_inicial'),
		('Entre contas', 'entre-contas-entrada', 'entrada', 'transferencia'),
		('Entre contas', 'entre-contas-saida', 'saida', 'transferencia')
) AS c (nome, slug, tipo, sistema)
WHERE NOT EXISTS (
	SELECT 1 FROM "finance_category" fc WHERE fc."team_id" = t."id" AND fc."slug" = c.slug
);
--> statement-breakpoint
-- Conta (banco) e Espécie, só para equipe sem nenhuma conta.
INSERT INTO "finance_account" ("id", "team_id", "name", "kind")
SELECT gen_random_uuid(), t."id", c.nome, c.tipo
FROM "team" t
CROSS JOIN (VALUES ('Conta', 'banco'), ('Espécie', 'especie')) AS c (nome, tipo)
WHERE NOT EXISTS (SELECT 1 FROM "finance_account" fa WHERE fa."team_id" = t."id");
