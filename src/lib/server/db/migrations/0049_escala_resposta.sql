-- Escala: a própria pessoa diz se pode fazer a função. O motivo é opcional, só existe no
-- "Não posso" e só aparece para ela e para quem cuida da escala.

ALTER TABLE "escala" ADD COLUMN IF NOT EXISTS "resposta" text;
--> statement-breakpoint
ALTER TABLE "escala" ADD COLUMN IF NOT EXISTS "motivo_resposta" text;
--> statement-breakpoint
ALTER TABLE "escala" ADD COLUMN IF NOT EXISTS "respondido_em" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "escala" ADD CONSTRAINT "escala_resposta_valida" CHECK ("resposta" IS NULL OR "resposta" IN ('posso', 'nao_posso'));
--> statement-breakpoint
ALTER TABLE "escala" ADD CONSTRAINT "escala_motivo_resposta_valido" CHECK ("motivo_resposta" IS NULL OR ("resposta" IS NOT DISTINCT FROM 'nao_posso' AND char_length("motivo_resposta") BETWEEN 1 AND 200));
