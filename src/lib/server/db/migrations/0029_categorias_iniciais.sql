-- Categorias iniciais do financeiro para as equipes que já existem.
--
-- Sem nenhuma categoria, o botão "Novo lançamento" não aparecia e o módulo
-- ficava só para ver. Só entra em equipe SEM nenhuma categoria: o que a
-- liderança já montou nunca é mexido. Mesma lista de
-- src/lib/server/financeiro/categorias-iniciais.ts (equipes novas).
INSERT INTO "finance_category" ("id", "team_id", "name", "slug", "kind", "is_donation")
SELECT gen_random_uuid(), t."id", c.nome, c.slug, c.tipo, c.doacao
FROM "team" t
CROSS JOIN (
	VALUES
		('Contribuições', 'contribuicoes', 'entrada', false),
		('Ofertas e doações', 'ofertas-e-doacoes', 'entrada', true),
		('Inscrições e eventos', 'inscricoes-e-eventos', 'entrada', false),
		('Lanches e alimentação', 'lanches-e-alimentacao', 'saida', false),
		('Materiais', 'materiais', 'saida', false),
		('Transporte', 'transporte', 'saida', false),
		('Eventos e atividades', 'eventos-e-atividades', 'saida', false),
		('Outras despesas', 'outras-despesas', 'saida', false)
) AS c (nome, slug, tipo, doacao)
WHERE NOT EXISTS (
	SELECT 1 FROM "finance_category" fc WHERE fc."team_id" = t."id"
);
