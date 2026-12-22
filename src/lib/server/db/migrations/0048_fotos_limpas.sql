-- Fotos sem localização: quando a imagem foi limpa (ou conferida) dos dados que o celular põe
-- nela. Nos comprovantes, termos e anexos, nula é a que a rotina periódica ainda vai limpar.

ALTER TABLE "file_asset" ADD COLUMN IF NOT EXISTS "limpa_em" timestamp with time zone;
