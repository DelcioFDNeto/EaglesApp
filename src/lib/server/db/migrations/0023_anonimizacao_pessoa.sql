-- Anonimização definitiva (LGPD) pelo Master quando a pessoa possui histórico
-- financeiro ou de auditoria que impede a exclusão física (RN-21 / RN-28).
--
-- Marca a linha como anonimizada para que ela desapareça de "Pessoas removidas",
-- não possa ser restaurada nem acuse duplicidade em cadastros futuros.

ALTER TABLE "person" ADD COLUMN IF NOT EXISTS "anonymized_at" timestamp with time zone;
