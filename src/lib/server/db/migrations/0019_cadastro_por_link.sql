-- Cadastro pelo link (30/11/2026): a pessoa preenche a própria ficha por um
-- link da equipe; a ficha entra numa fila e só vira pessoa quando alguém aprova.
--
-- Escrita à mão: o gerador do drizzle-kit partia de um retrato do schema
-- anterior às migrações 0012–0018 (também escritas à mão) e tentaria recriar
-- tabelas que já existem. O retrato 0019_snapshot.json foi regerado e agora
-- reflete o schema real.

CREATE TABLE "link_cadastro" (
	"id" uuid PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL,
	"token" text NOT NULL,
	"criado_por_person_id" uuid,
	"expira_em" timestamp with time zone,
	"desativado_em" timestamp with time zone,
	"desativado_por_person_id" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cadastro_recebido" (
	"id" uuid PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL,
	"link_id" uuid,
	"status" text DEFAULT 'pendente' NOT NULL,
	"nome" text NOT NULL,
	"nascimento" date,
	"menor" boolean DEFAULT false NOT NULL,
	"email" text,
	"telefone" text,
	"respostas" jsonb,
	"aceite_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"decidido_em" timestamp with time zone,
	"decidido_por_person_id" uuid,
	"person_id" uuid,
	"motivo_descarte" text
);
--> statement-breakpoint
ALTER TABLE "person_profile" ADD COLUMN "cep" text;--> statement-breakpoint
ALTER TABLE "person_profile" ADD COLUMN "bairro" text;--> statement-breakpoint
ALTER TABLE "person_profile" ADD COLUMN "cidade" text;--> statement-breakpoint
ALTER TABLE "person_profile" ADD COLUMN "uf" text;--> statement-breakpoint
ALTER TABLE "person_profile" ADD COLUMN "como_conheceu" text;--> statement-breakpoint
ALTER TABLE "person_profile" ADD COLUMN "convidado_por" text;--> statement-breakpoint
ALTER TABLE "person_profile" ADD COLUMN "dias_disponiveis" text[];--> statement-breakpoint
ALTER TABLE "person_profile" ADD COLUMN "turnos_disponiveis" text[];--> statement-breakpoint
ALTER TABLE "person_profile" ADD COLUMN "tem_conducao" boolean;--> statement-breakpoint
ALTER TABLE "person_profile" ADD COLUMN "pode_dar_carona" boolean;--> statement-breakpoint
ALTER TABLE "person_profile" ADD COLUMN "talentos" text[];--> statement-breakpoint
ALTER TABLE "person_profile" ADD COLUMN "responsavel_nome" text;--> statement-breakpoint
ALTER TABLE "person_profile" ADD COLUMN "responsavel_telefone" text;--> statement-breakpoint
ALTER TABLE "cadastro_recebido" ADD CONSTRAINT "cadastro_recebido_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cadastro_recebido" ADD CONSTRAINT "cadastro_recebido_link_id_link_cadastro_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."link_cadastro"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cadastro_recebido" ADD CONSTRAINT "cadastro_recebido_decidido_por_person_id_person_id_fk" FOREIGN KEY ("decidido_por_person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cadastro_recebido" ADD CONSTRAINT "cadastro_recebido_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_cadastro" ADD CONSTRAINT "link_cadastro_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_cadastro" ADD CONSTRAINT "link_cadastro_criado_por_person_id_person_id_fk" FOREIGN KEY ("criado_por_person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_cadastro" ADD CONSTRAINT "link_cadastro_desativado_por_person_id_person_id_fk" FOREIGN KEY ("desativado_por_person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cadastro_recebido_fila_idx" ON "cadastro_recebido" USING btree ("team_id","status","criado_em");--> statement-breakpoint
CREATE UNIQUE INDEX "link_cadastro_token_idx" ON "link_cadastro" USING btree ("token");--> statement-breakpoint
CREATE UNIQUE INDEX "link_cadastro_ativo_idx" ON "link_cadastro" USING btree ("team_id") WHERE "link_cadastro"."desativado_em" is null;--> statement-breakpoint
--> statement-breakpoint
ALTER TABLE "person_attribute" ADD COLUMN "self_physical" integer;--> statement-breakpoint
ALTER TABLE "person_attribute" ADD COLUMN "self_biblical" integer;--> statement-breakpoint
ALTER TABLE "person_attribute" ADD COLUMN "self_mental" integer;--> statement-breakpoint
ALTER TABLE "person_attribute" ADD COLUMN "self_motor" integer;--> statement-breakpoint
ALTER TABLE "person_attribute" ADD COLUMN "self_assessed_at" timestamp with time zone;--> statement-breakpoint

-- Regras que só o banco garante de verdade.
ALTER TABLE "cadastro_recebido"
	ADD CONSTRAINT "cadastro_recebido_status_valido" CHECK ("status" IN ('pendente', 'aprovado', 'descartado'));
--> statement-breakpoint
-- Decidida, a ficha tem quem decidiu e quando; pendente, não tem.
ALTER TABLE "cadastro_recebido"
	ADD CONSTRAINT "cadastro_recebido_decisao_coerente" CHECK (
		("status" = 'pendente') = ("decidido_em" IS NULL)
	);
--> statement-breakpoint
ALTER TABLE "person_attribute"
	ADD CONSTRAINT "person_attribute_autoavaliacao_0_10" CHECK (
		("self_physical" IS NULL OR "self_physical" BETWEEN 0 AND 10) AND
		("self_biblical" IS NULL OR "self_biblical" BETWEEN 0 AND 10) AND
		("self_mental" IS NULL OR "self_mental" BETWEEN 0 AND 10) AND
		("self_motor" IS NULL OR "self_motor" BETWEEN 0 AND 10)
	);
