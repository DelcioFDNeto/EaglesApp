-- Emblemas: patches que a liderança cria e a pessoa ganha. Os que têm regra, o app entrega.
CREATE TABLE IF NOT EXISTS "emblema" (
	"id" uuid PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"descricao" text NOT NULL,
	"simbolo" text NOT NULL,
	"forma" text NOT NULL,
	"cor" text NOT NULL,
	"regra" text,
	"meta" integer,
	"ativo" boolean DEFAULT true NOT NULL,
	"ordem" integer DEFAULT 100 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "emblema" ADD CONSTRAINT "emblema_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "emblema_team_nome_idx" ON "emblema" USING btree ("team_id","nome");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "emblema_pessoa" (
	"id" uuid PRIMARY KEY NOT NULL,
	"emblema_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"em" timestamp with time zone,
	"da_lideranca" boolean DEFAULT false NOT NULL,
	"motivo" text,
	"entregue_por_person_id" uuid,
	"visto_em" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "emblema_pessoa" ADD CONSTRAINT "emblema_pessoa_emblema_id_emblema_id_fk" FOREIGN KEY ("emblema_id") REFERENCES "public"."emblema"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "emblema_pessoa" ADD CONSTRAINT "emblema_pessoa_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "emblema_pessoa" ADD CONSTRAINT "emblema_pessoa_entregue_por_person_id_person_id_fk" FOREIGN KEY ("entregue_por_person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "emblema_pessoa_unica_idx" ON "emblema_pessoa" USING btree ("person_id","emblema_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "emblema_pessoa_emblema_idx" ON "emblema_pessoa" USING btree ("emblema_id");
--> statement-breakpoint
ALTER TABLE "person_profile" ADD COLUMN IF NOT EXISTS "emblemas_na_carta" uuid[];
--> statement-breakpoint

-- Quem cuida da equipe cria e entrega.
INSERT INTO "permission" ("key", "description")
VALUES ('emblem.manage', 'Criar e entregar emblemas')
ON CONFLICT ("key") DO NOTHING;
--> statement-breakpoint
INSERT INTO "role_permission" ("role_id", "permission_key")
SELECT "id", 'emblem.manage' FROM "role" WHERE "key" IN ('lider', 'conselheiro')
ON CONFLICT DO NOTHING;
--> statement-breakpoint

-- A equipe começa com estes, os mesmos de `EMBLEMAS_INICIAIS`.
INSERT INTO "emblema" ("id", "team_id", "nome", "descricao", "simbolo", "forma", "cor", "regra", "meta", "ordem")
SELECT gen_random_uuid(), t."id", e.*
FROM "team" t
CROSS JOIN (VALUES
	('Cara conhecida', 'Colocar a foto no perfil.', 'retrato', 'redondo', 'turquesa', 'foto', NULL, 1),
	('Palavra dada', 'Responder se vai a um encontro.', 'joinha', 'escudo', 'verde', 'respostas', 1, 2),
	('Sempre à mão', 'Instalar o Eagles no celular ou no computador.', 'celular', 'hexagono', 'roxo', 'instalou', NULL, 3),
	('Na escuta', 'Ligar os lembretes do Eagles no aparelho.', 'sino', 'selo', 'laranja', 'alertas', NULL, 4),
	('Boas-vindas ao ninho', 'Completar os primeiros passos: foto, resposta a um encontro, app instalado e lembretes.', 'porta', 'flamula', 'vermelho', 'chegada', NULL, 5),
	('Voo de reconhecimento', 'Fazer o tour e conhecer o app.', 'bussola', 'losango', 'azul', 'tour', NULL, 6),
	('Primeiro voo', 'Vir a um encontro.', 'aguia', 'redondo', 'vermelho', 'presencas', 1, 7),
	('De casa', 'Vir a 10 encontros.', 'casa', 'escudo', 'dourado', 'presencas', 10, 8),
	('Olhar atento', 'Mandar fotos de um encontro para os Momentos.', 'camera', 'hexagono', 'rosa', 'momentos', 1, 9),
	('Mãos à obra', 'Servir em um encontro.', 'prancheta', 'flamula', 'turquesa', 'servicos', 1, 10),
	('Coração de servo', 'Servir em 10 encontros.', 'coracao', 'selo', 'vermelho', 'servicos', 10, 11),
	('Vestiu a camisa', 'Completar a ficha do Draft: altura, peso, lado dominante e camiseta.', 'camisa', 'escudo', 'azul', 'ficha-draft', NULL, 12),
	('Raízes', 'Completar 3 anos nos Eagles.', 'arvore', 'redondo', 'verde', 'anos', 3, 13),
	('Ninho pronto', 'Preparar o app para a equipe: pessoas, tipos de evento, subgrupos e o primeiro encontro.', 'ninho', 'hexagono', 'dourado', 'app-pronto', NULL, 14),
	('Trouxe um amigo', 'Trazer alguém para conhecer a equipe.', 'amigos', 'selo', 'roxo', NULL, NULL, 15),
	('Mão estendida', 'Ajudar alguém da equipe na hora em que precisou.', 'maos', 'losango', 'laranja', NULL, NULL, 16)
) AS e ("nome", "descricao", "simbolo", "forma", "cor", "regra", "meta", "ordem")
WHERE NOT EXISTS (SELECT 1 FROM "emblema" x WHERE x."team_id" = t."id")
ON CONFLICT DO NOTHING;
