-- Exclusão definitiva (LGPD): o nome da pessoa sai também da auditoria.
--
-- A auditoria continua append-only (RN-28). A única mudança que o banco aceita é tirar o
-- campo `nome` dos registros de quem não tem mais cadastro. Se qualquer outra coisa mudar
-- no mesmo comando, ele é recusado.
CREATE OR REPLACE FUNCTION "audit_log_somente_insercao"()
RETURNS TRIGGER AS $$
BEGIN
	IF TG_OP = 'UPDATE' THEN
		IF OLD."entity" = 'person'
			AND NOT EXISTS (
				SELECT 1 FROM "person" p
				WHERE p."id" = OLD."entity_id" AND p."anonymized_at" IS NULL
			)
			AND NEW."before" IS NOT DISTINCT FROM (OLD."before" - 'nome')
			AND NEW."after" IS NOT DISTINCT FROM (OLD."after" - 'nome')
			AND (to_jsonb(NEW) - 'before' - 'after') = (to_jsonb(OLD) - 'before' - 'after')
		THEN
			RETURN NEW;
		END IF;
	END IF;

	RAISE EXCEPTION 'audit_log e append-only: % nao e permitido', TG_OP
		USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;
