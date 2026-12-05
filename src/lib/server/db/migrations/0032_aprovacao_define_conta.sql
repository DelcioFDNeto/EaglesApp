-- O reembolso pedido por membro chega sem conta e ganha a conta na aprovação final.
-- RN-21: a transição de aprovação continua sem mudar valores, e a conta só pode passar
-- de vazia a preenchida, ao confirmar. Uma conta que já existe não troca.
CREATE OR REPLACE FUNCTION impedir_mutacao_financeiro()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
	IF TG_OP = 'DELETE' THEN
		RAISE EXCEPTION 'Movimentações financeiras não podem ser excluídas fisicamente (RN-21). Faça um estorno.';
	END IF;

	IF TG_OP = 'UPDATE' THEN
		-- Permite transição de aprovação (pendente_aprovacao -> confirmada | rejeitada) sem alterar valores
		IF OLD.status = 'pendente_aprovacao'
			AND NEW.status IN ('confirmada', 'rejeitada')
			AND NEW.amount_cents = OLD.amount_cents
			AND NEW.kind = OLD.kind
			AND NEW.category_id = OLD.category_id
			AND NEW.occurred_at = OLD.occurred_at
			AND NEW.description = OLD.description
			AND NEW.reverses_transaction_id IS NOT DISTINCT FROM OLD.reverses_transaction_id
			AND NEW.reference_month IS NOT DISTINCT FROM OLD.reference_month
			AND NEW.transfer_id IS NOT DISTINCT FROM OLD.transfer_id
			AND (
				NEW.account_id IS NOT DISTINCT FROM OLD.account_id
				OR (OLD.account_id IS NULL AND NEW.status = 'confirmada')
			)
		THEN
			RETURN NEW;
		END IF;

		RAISE EXCEPTION 'Movimentação financeira confirmada é imutável (RN-21). Para corrigir, faça um estorno e lance novamente.';
	END IF;

	RETURN NEW;
END;
$$;
