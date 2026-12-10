-- Eventos mais personalizáveis (10/12/2026):
--   * categorias do PG: responsabilidades ligadas a um tipo de evento;
--   * escala com nome digitado para quem não tem cadastro no app;
--   * convite com arte e texto próprios;
--   * momentos: fotos e vídeos guardados e limpos no container de mídias
--     (o banco guarda só os dados de cada mídia, nunca o arquivo).

ALTER TABLE "responsabilidade" ADD COLUMN "tipo_evento_id" uuid REFERENCES "event_type"("id") ON DELETE SET NULL;
--> statement-breakpoint
CREATE INDEX "responsabilidade_tipo_evento_idx" ON "responsabilidade" ("tipo_evento_id");
--> statement-breakpoint
ALTER TABLE "escala" ALTER COLUMN "person_id" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "escala" ADD COLUMN "nome_livre" text;
--> statement-breakpoint
ALTER TABLE "escala" ADD CONSTRAINT "escala_pessoa_ou_nome" CHECK (("person_id" IS NULL) <> ("nome_livre" IS NULL));
--> statement-breakpoint
ALTER TABLE "escala" ADD CONSTRAINT "escala_nome_livre_valido" CHECK ("nome_livre" IS NULL OR (char_length("nome_livre") BETWEEN 1 AND 80 AND "nome_livre" = btrim("nome_livre")));
--> statement-breakpoint
-- O nome em minúsculas fica numa coluna gerada (o drizzle-kit não lê índice
-- por expressão), e o índice único impede o mesmo nome, sem diferença de
-- maiúsculas, duas vezes na mesma categoria do mesmo evento.
ALTER TABLE "escala" ADD COLUMN "nome_livre_chave" text GENERATED ALWAYS AS (lower("nome_livre")) STORED;
--> statement-breakpoint
CREATE UNIQUE INDEX "escala_event_responsabilidade_nome_ativo_idx" ON "escala" ("event_id", "responsabilidade_id", "nome_livre_chave") WHERE "nome_livre_chave" IS NOT NULL AND "status" <> 'trocada';
--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "convite_texto" text;
--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_convite_texto_tamanho" CHECK ("convite_texto" IS NULL OR char_length("convite_texto") <= 2000);
--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "convite_arquivo_id" uuid REFERENCES "file_asset"("id") ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE "file_asset" DROP CONSTRAINT "file_asset_scope_valid";
--> statement-breakpoint
ALTER TABLE "file_asset"
	ADD CONSTRAINT "file_asset_scope_valid" CHECK ("scope" IN ('perfil_foto', 'comprovante', 'evento_anexo', 'consentimento', 'trofeu_arte', 'trofeu_foto', 'award_audio', 'evento_convite'));
--> statement-breakpoint
CREATE TABLE "evento_midia" (
	"id" uuid PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL REFERENCES "team"("id") ON DELETE CASCADE,
	"event_id" uuid NOT NULL REFERENCES "event"("id") ON DELETE CASCADE,
	"tipo" text NOT NULL,
	"situacao" text DEFAULT 'enviando' NOT NULL,
	"motivo_recusa" text,
	"partes_esperadas" integer NOT NULL,
	"bytes_declarados" bigint NOT NULL,
	"largura" integer,
	"altura" integer,
	"duracao_segundos" integer,
	"bytes" bigint,
	"enviado_por_person_id" uuid REFERENCES "person"("id") ON DELETE SET NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evento_midia_tipo_valido" CHECK ("tipo" IN ('foto', 'video')),
	CONSTRAINT "evento_midia_situacao_valida" CHECK ("situacao" IN ('enviando', 'processando', 'pronta', 'recusada')),
	CONSTRAINT "evento_midia_partes_validas" CHECK ("partes_esperadas" BETWEEN 1 AND 100),
	CONSTRAINT "evento_midia_bytes_validos" CHECK ("bytes_declarados" > 0)
);
--> statement-breakpoint
CREATE INDEX "evento_midia_event_idx" ON "evento_midia" ("event_id");
--> statement-breakpoint
CREATE INDEX "evento_midia_team_idx" ON "evento_midia" ("team_id");
--> statement-breakpoint
-- semente: categorias do PG. Liga ao tipo `pg` da mesma equipe as
-- responsabilidades de mesmo nome que ainda não têm tipo (e põe na ordem).
UPDATE "responsabilidade" AS r
SET "tipo_evento_id" = t."id", "ordem" = c."ordem", "updated_at" = now()
FROM "event_type" AS t,
	(VALUES ('Convite', 1), ('Dinâmica', 2), ('Momento de oração', 3), ('Mensagem', 4), ('Divisão das comidas', 5)) AS c("nome", "ordem")
WHERE t."team_id" = r."team_id"
	AND t."slug" = 'pg'
	AND r."tipo_evento_id" IS NULL
	AND r."nome" = c."nome";
--> statement-breakpoint
-- semente: categorias do PG. Cria as que faltam em cada equipe com tipo `pg`.
INSERT INTO "responsabilidade" ("id", "team_id", "nome", "ordem", "tipo_evento_id")
SELECT gen_random_uuid(), t."team_id", c."nome", c."ordem", t."id"
FROM "event_type" AS t
CROSS JOIN (VALUES ('Convite', 1), ('Dinâmica', 2), ('Momento de oração', 3), ('Mensagem', 4), ('Divisão das comidas', 5)) AS c("nome", "ordem")
WHERE t."slug" = 'pg'
ON CONFLICT ("team_id", "nome") DO NOTHING;
