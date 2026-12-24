-- O último aviso dado à liderança sobre a pessoa (visitante que voltou, ou quem parou de vir), para
-- não avisar de novo todo dia. Só serve a isso: nenhuma tela mostra.

ALTER TABLE "person_profile" ADD COLUMN IF NOT EXISTS "aviso_acompanhamento" text;
--> statement-breakpoint
ALTER TABLE "person_profile" ADD CONSTRAINT "person_profile_aviso_acompanhamento_valido" CHECK ("aviso_acompanhamento" IS NULL OR "aviso_acompanhamento" IN ('visitante_pronto', 'afastamento'));
