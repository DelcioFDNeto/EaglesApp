-- Apelido / nome de exibição da pessoa (opcional).
--
-- Permite que cada pessoa informe como gosta de ser chamado no app:
-- nome abreviado, apelido ou qualquer variação do nome completo.
-- Quando preenchido, é usado na exibição do perfil e em listas;
-- o nome completo continua sendo o registro oficial (full_name).

ALTER TABLE "person_profile" ADD COLUMN IF NOT EXISTS "apelido" text;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "person_profile_apelido_idx" ON "person_profile" ("apelido");
