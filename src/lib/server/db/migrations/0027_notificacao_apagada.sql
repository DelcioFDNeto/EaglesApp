-- Notificação apagada some da tela, mas a chave que evita repetir o lembrete continua.

ALTER TABLE "notification" ADD COLUMN IF NOT EXISTS "deleted_at" timestamp with time zone;
