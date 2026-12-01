-- Suporte a contas de acesso (Administração → Contas).
--
-- 1. `must_change_password`: a liderança pode definir uma senha provisória
--    para quem está sem acesso; a pessoa cria a própria senha ao entrar.
-- 2. `password_changed_at`: quando a senha foi definida pela última vez
--    (fica nulo para contas antigas: a data real não é conhecida).
-- 3. Permissão `account.manage`, reservada aos líderes como `rbac.manage`:
--    quem define a senha de alguém consegue entrar como essa pessoa. O papel
--    de líder já instalado a recebe aqui; o Master tem o catálogo inteiro.

ALTER TABLE "user_account" ADD COLUMN IF NOT EXISTS "must_change_password" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "user_account" ADD COLUMN IF NOT EXISTS "password_changed_at" timestamp with time zone;--> statement-breakpoint

INSERT INTO "permission" ("key", "description")
VALUES ('account.manage', 'Dar suporte a contas de acesso (senha, bloqueio, desativação)')
ON CONFLICT ("key") DO NOTHING;--> statement-breakpoint

INSERT INTO "role_permission" ("role_id", "permission_key")
SELECT "id", 'account.manage' FROM "role" WHERE "key" = 'lider'
ON CONFLICT DO NOTHING;
