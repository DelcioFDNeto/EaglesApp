-- O registro de uso da IA guarda só o tipo do pedido (ADR 0003). O tema do aviso e o título do
-- encontro, que ficavam nele, saem das linhas antigas.
UPDATE "ai_interaction_log"
SET "prompt_summary" = CASE "kind"
	WHEN 'redacao_aviso' THEN 'Redação de aviso'
	WHEN 'convite_evento' THEN 'Convite de evento'
	ELSE 'Descrição de evento'
END
WHERE "kind" IN ('redacao_aviso', 'convite_evento', 'descricao_evento');
