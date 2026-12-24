# ADR 0002 — Escopo do MVP: 6 módulos, sem financeiro e sem IA

- **Status:** aceita
- **Data:** 2026-08-18
- **Decisor:** usuário (D-02)

## Contexto

O briefing descreve 12 módulos. Construir todos antes de qualquer uso real levaria meses e entregaria um sistema calibrado por suposição, não por uso.

## Decisão

MVP com **6 módulos em ~10 semanas**: M01 Fundação, M02 Pessoas, M03 RBAC, M04 Grupos, M05 Eventos, M06 Presença — mais o botão de compartilhamento no WhatsApp.

**Financeiro (M09) na V1.2. IA (M10) na V2.0**, com a única exceção da redação de mensagens, antecipada para a V1.1 por não depender de histórico.

## Razões

**Critério de corte usado:** entra no MVP o que responde _sim_ a "sem isso, a liderança não consegue usar o app para o PG da próxima quinta-feira?"

- **Financeiro adiado** porque é alto valor para 3–5 pessoas. Adiá-lo não impede ninguém de usar o app; adiar presença impediria todo mundo.
- **IA adiada** porque quase toda funcionalidade de IA do briefing depende de histórico: sugerir divisão de grupos exige meses de frequência registrada, gerar escala exige histórico de responsabilidades, identificar afastamento exige série temporal. Estimo 8–12 semanas de uso real antes que gere valor honesto. Uma sugestão ruim na primeira semana queima a confiança da liderança na funcionalidade permanentemente.
- **Comunicação antes de Financeiro** (V1.1 vs V1.2) porque o compartilhamento no WhatsApp é o que faz o app circular na comunidade e sustenta a adoção — o risco número um do projeto.

## Consequências

- Nos primeiros meses a prestação de contas continua na planilha. É uma regressão aceita conscientemente.
- O banco começa a acumular histórico de frequência desde a semana 10, o que é exatamente o insumo que o M10 vai precisar.
- **Administração (M11) é transversal**: cada módulo entrega junto suas próprias configurações e eventos de auditoria, em vez de deixar constantes fixadas no código para parametrizar depois.

## Lançamento

Não lançar para todos de uma vez. **Um PG piloto por 3 semanas**, com um conselheiro paciente e comunicativo, antes de abrir para os demais. O custo de um lançamento geral ruim é a comunidade concluir coletivamente que "aquele app não funciona" — impressão quase impossível de reverter.

---

## Atualização de implementação (27/11/2026)

Na implementação (revisão `b9ee85d`), todos os **11 módulos (M01–M11)** já possuem schema, endpoints de API e telas funcionais no repositório, e os **4 ciclos bloqueadores do piloto** foram fechados e testados:

- **Ciclo 1 (`docs/05-modulo-05-eventos-ciclo-1.md`):** criação/edição/cancelamento de eventos, tipos de evento e opções de resposta configuráveis.
- **Ciclo 2 (`docs/02-modulo-02-pessoas-ciclo-2.md`):** ficha completa da pessoa, vínculos familiares e regime estrito de menores (piso de 16 anos e cadastro mínimo de 16–17).
- **Ciclo 3 (`docs/04-modulo-04-grupos-ciclo-3.md`):** gestão de PGs, transferências entre grupos e histórico.
- **Ciclo 4 (`docs/06-modulo-06-presenca-ciclo-4.md`):** chamada completa com histórico de mudanças de RSVP e painel de Frequência por pessoa, PG e equipe.

**Sobre M09 (Financeiro) e M10 (IA):** ambos foram entregues atrás de feature flags desligadas por padrão na tabela `feature_flag` (`financeiro` e `ia_assistente`). O motor de IA atual (`src/lib/server/ia/motor.ts`) é determinístico (heurísticas sobre dados reais, custo zero de LLM) e respeita a pseudonimização de menores.

A estratégia de **lançamento gradual com 1 PG piloto** definida neste ADR continua válida e em vigor para a entrada em uso real.

## Atualização de implementação (22/12/2026)

- **Correção da nota acima:** não existe uma chave `financeiro`. O acesso ao módulo é pelas permissões `finance.*`, e a única chave dele é `aprovacao_despesas`. A chave `ia_assistente` existe e continua valendo.
- **IA:** a base determinística ficou. O Assistente ganhou uma conversa e um provedor externo opcional, que o Master configura no app.
- **Além dos 11 módulos:** cadastro pelo link, Hall da Fama e Eagles Awards, convite e Momentos dos eventos, categorias do PG e aniversariantes. A lista completa está no [roteiro](../07-roadmap-proximas-ondas.md).

## Atualização de implementação (24/12/2026)

- **IA:** o Assistente abre em todas as telas. O que é dado da equipe, o banco responde, sem modelo; a conversa e os textos podem usar um modelo no nosso servidor, sem cobrança por uso ([desenho](../superpowers/specs/2026-12-23-ia-local-design.md)). Continua atrás da chave `ia_assistente`, desligada por padrão.
