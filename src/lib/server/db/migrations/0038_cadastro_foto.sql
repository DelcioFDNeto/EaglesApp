-- Cadastro pelo link: a foto da pessoa (maior de idade) fica na própria ficha
-- até a decisão. Todo arquivo do app tem uma pessoa como autora, e quem
-- preenche o link ainda não é pessoa no app: na aprovação a foto vira a foto
-- de perfil; aprovar ou descartar apaga as duas colunas (minimização, C-11).

ALTER TABLE "cadastro_recebido" ADD COLUMN "foto_base64" text;
--> statement-breakpoint
ALTER TABLE "cadastro_recebido" ADD COLUMN "foto_mime" text;
