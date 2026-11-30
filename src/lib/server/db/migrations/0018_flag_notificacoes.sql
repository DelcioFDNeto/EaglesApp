-- A semente do catálogo criava a funcionalidade `notificacoes_push`, mas todo
-- o código de notificações consulta `notificacoes_ativas`. A chave antiga
-- nunca teve efeito (aparecia em Administração como "Personalizada"), então
-- sai. Ligar as notificações continua sendo uma decisão consciente (RN-29):
-- nada é ligado aqui.
DELETE FROM "feature_flag" WHERE "key" = 'notificacoes_push';
