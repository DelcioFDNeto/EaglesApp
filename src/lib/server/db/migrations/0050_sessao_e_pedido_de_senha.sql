-- Sessão que dura enquanto é usada, e pedido de senha nova que chega à liderança.

ALTER TABLE "session" ADD COLUMN IF NOT EXISTS "renewed_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "user_account" ADD COLUMN IF NOT EXISTS "password_requested_at" timestamp with time zone;
--> statement-breakpoint
-- O convite aceito não contava como acesso: quem usa o app desde então aparecia como "Nunca entrou".
UPDATE "user_account" SET "last_login_at" = (
	SELECT max("acesso"."quando") FROM (
		SELECT "session"."created_at" AS "quando" FROM "session"
		WHERE "session"."account_id" = "user_account"."id"
		UNION ALL
		SELECT "invite"."used_at" FROM "invite"
		WHERE "invite"."person_id" = "user_account"."person_id"
	) AS "acesso"
) WHERE "last_login_at" IS NULL;
