# Product — Eagles App

<!-- impeccable:product-schema 1 -->

## Platform

web (PWA instalável + empacotamento Android via Capacitor)

## Users

- **Conselheiros (operadores centrais, escopo `global` abaixo dos líderes):** rotina operacional dos Eagles e dos PGs, chamada completa e frequência, movimentações simples, avisos no WhatsApp.
- **Membros Eagles (maior volume, escopo `self`):** celular, 1–3×/semana, sinal móvel fraco. Próximo PG, RSVP em 1 toque, responsabilidades próprias, subgrupos, contribuições financeiras.
- **Líderes (no máximo 2, mandato de 2 anos, escopo `global`):** panorama da comunidade, frequência, criação/arquivamento de subgrupos, transparência financeira, chaves de funcionalidade, auditoria.
- **Master (desenvolvedor, invisível à equipe):** instalação inicial, nomeação, manutenção técnica.
- **Visitantes e Participantes Recorrentes:** primeiro contato rápido, sem obrigatoriedade de conta ou app.

## Product Purpose

Plataforma interna dos Eagles para organizar pessoas, subgrupos, PGs, eventos, presença, responsabilidades/escalas, comunicação integrada ao WhatsApp, livro-caixa e apoio de IA (desligado por padrão). Fonte única de verdade que substitui WhatsApp disperso, cadernos e planilhas.

## Positioning

- Ferramenta de apoio à liderança, nunca substituta de decisão humana (fluxo sugerir → revisar → confirmar → aplicar).
- Convivência nativa com WhatsApp, sem competir com ele (mensagens formatadas para `wa.me`, prévia Open Graph).
- Anti-burocracia por padrão: funcionalidades de controle nascem desligadas.
- Fronteira clara: rotina anual dos Eagles; não organiza Outside nem outras equipes.

## Operating Context

- Encontros presenciais semanais em salões/residências com rede móvel instável.
- Mobile-first como PWA na tela de início (Android e iPhone): barra inferior + grade de módulos ("Menu") no celular, menu lateral de 256 px no desktop (recolhível em trilho de 76 px). Cada módulo tem um tom de ícone para ser reconhecido de relance.
- Três eixos independentes: estágio na caminhada, autoridade, pertencimento (máximo um subgrupo ativo por pessoa).

## Capabilities and Constraints

- **Arquitetura em produção:** SPA estático (adapter-static) no Firebase Hosting + API Node (adapter-node) na VPS Oracle + PostgreSQL 16. SvelteKit 2 / Svelte 5 / TypeScript estrito.
- **Módulos M01–M11 implementados:** fundação, pessoas/draft, RBAC, subgrupos, eventos/PGs, presença/frequência, responsabilidades, comunicação, financeiro, assistente de IA, administração.
- **Qualidade:** testes automatizados passando, verificação de tipos, formatação no CI.
- **Orçamento de JS de entrada < 100 KB comprimido** (RNF do M01).
- **Cache local IndexedDB** para rede fraca, limpo no logout.
- **Negação por padrão no servidor**; toda rota declara permissão.
- **WCAG 2.1 AA** obrigatório nas telas do produto.

## Brand Commitments

- Identificação: _Eagles_ na interface, manifesto PWA, prévia Open Graph; _Eagles App_ na documentação.
- Voz e tom (pt-BR): humana, clara, acolhedora e direta — nunca jargão técnico, tom policialesco ou mensagens genéricas de sistema.
- Ativos de marca: emblema da águia da logo sobre `#A91825`; águias ilustradas nas telas de entrada (`static/arte/`); ícones PWA, `apple-touch-icon`, `favicon`, imagem Open Graph.

## Product Principles

1. Cuidado com pessoas acima de controle.
2. Automação propõe, liderança decide.
3. Utilidade imediata no celular e simbiose com o WhatsApp.
4. Confiança e privacidade por construção.
5. Comunidade configurável sem depender de código.

## Accessibility & Inclusion

- WCAG 2.1 AA: contraste 4,5:1 texto, 3:1 bordas/controles, tema claro e escuro.
- Navegação integral por teclado, foco visível, rótulos explícitos.
- Sem dependência exclusiva de cor (ícone + texto em todo estado).
- Alvos de toque ≥ 44 × 44 px, cache local para rede fraca, 360/390/1440 px verificados.

---

## Mapa de telas por modo de operação

As telas do SPA são **modo Operate** (sistema, dashboard, formulários, admin), menos as telas de entrada, que usam o cenário **Arena** (ver DESIGN.md §1 e §9). Nunca aplicar ritmo ou estética de landing page dentro de fluxos operacionais.

### Autenticadas — dentro da Moldura (menu lateral desktop / barra inferior mobile)

| Rota                   | Modo    | Função                                                                                     | Nota visual                                                              |
| ---------------------- | ------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| `/inicio`              | Operate | Dashboard por papel (líder/conselheiro/membro)                                             | KPIs, próximos passos, pendências, responsabilidades                     |
| `/eventos`             | Operate | Agenda (Lista / Mês / Semana) + filtros por tipo                                           | Calendário, cards de evento, navegação de período                        |
| `/eventos/novo`        | Operate | Criar evento                                                                               | Formulário, datas, local, tipo, público-alvo                             |
| `/eventos/[id]`        | Operate | Detalhe do evento + chamada/RSVP                                                           | Informações, presença, comprovantes                                      |
| `/eventos/[id]/editar` | Operate | Editar evento                                                                              | Formulário pré-preenchido, motivo de cancelamento                        |
| `/eventos/tipos`       | Operate | Tipos de evento configuráveis                                                              | Lista, criação, edição                                                   |
| `/frequencia`          | Operate | Relatórios de frequência                                                                   | Filtros, tabelas, exportação                                             |
| `/draft`               | Operate | Draft de equipes (atributos 0–10)                                                          | Gráfico radar, balanceamento de times                                    |
| `/grupos`              | Operate | Subgrupos                                                                                  | Lista, criação, arquivamento                                             |
| `/grupos/[id]`         | Operate | Detalhe do subgrupo + integrantes                                                          | Transferência de pessoas                                                 |
| `/pessoas`             | Operate | Cadastro e lista de pessoas                                                                | Busca, convite, cadastro rápido                                          |
| `/pessoas/[id]`        | Operate | Ficha da pessoa                                                                            | Histórico, frequência, atributos, consentimentos                         |
| `/responsabilidades`   | Operate | Escalas e tarefas                                                                          | Criação, edição, confirmação                                             |
| `/comunicacao`         | Operate | Avisos, modelos WhatsApp, preferências                                                     | Abas: avisos / modelos / preferências                                    |
| `/financeiro`          | Operate | Livro-caixa, categorias, aprovação de despesas                                             | Filtros, lançamentos, comprovantes, CSV                                  |
| `/assistente`          | Operate | Assistente de IA (desligado por padrão)                                                    | Redação, atas, sugestões pendentes                                       |
| `/lideranca`           | Operate | Gestão de líderes e mandatos                                                               | Apenas líderes/Master                                                    |
| `/admin`               | Operate | Administração: **Contas** (suporte), funcionalidades, jornada, cadastro, papéis, auditoria | Apenas Master/líderes. `?aba=contas&pessoa=<id>` abre o painel da pessoa |
| `/perfil`              | Operate | Meu perfil + edição                                                                        | Foto, dados, atributos Draft, frequência                                 |
| `/conta/sessoes`       | Operate | Aparelhos conectados + sair                                                                | Revogação de sessões                                                     |
| `/conta/senha`         | Operate | Alterar a própria senha / criar após provisória                                            | Medidor de força, desconectar outros aparelhos                           |
| `/menu`                | Operate | "Menu" da barra inferior mobile                                                            | Grade de módulos, recentes, conta, aparência, sair                       |
| `/tarefas`             | Operate | Itens de ação extraídos de atas                                                            | Prazo, responsável, status                                               |

### Sem sessão — fora da Moldura (PainelEntrada, cenário Arena)

| Rota                  | Modo  | Função                          | Nota visual                           |
| --------------------- | ----- | ------------------------------- | ------------------------------------- |
| `/entrar`             | Arena | Login (e-mail/telefone + senha) | Painel da marca à esquerda no desktop |
| `/convite/[token]`    | Arena | Aceite de convite de uso único  | Definir senha, entrar                 |
| `/esqueci-senha`      | Arena | Recuperação de senha            | Solicitar redefinição                 |
| `/resetar-senha`      | Arena | Redefinir senha com token       | Nova senha                            |
| `/solicitar-cadastro` | Arena | Pedir acesso                    | Nome, telefone/e-mail, justificativa  |

### Sem sessão, layout próprio (cadastro público pelo link, cenário Arena)

| Rota                | Modo  | Função                                  | Nota visual                       |
| ------------------- | ----- | --------------------------------------- | --------------------------------- |
| `/`                 | —     | Redireciona para `/inicio` ou `/entrar` | Marca centralizada                |
| `/cadastro/[token]` | Arena | Cadastro pelo link (8 etapas públicas)  | Ficha + cartão de jogador ao vivo |
| `/cadastro`         | Arena | Link de cadastro da equipe              | Público, sem sessão               |

### Read — documentação estática

| Rota               | Modo | Função                                       |
| ------------------ | ---- | -------------------------------------------- |
| `docs/site/*.html` | Read | Conteúdo estático de documentação do projeto |

### Não existem (por escopo deliberado)

- **Persuade / landing / marketing:** nenhuma. O app é ferramenta interna; não há página de vendas, pricing, hero com gradientes ou copy de marketing.
- **Experiência / portfólio / galeria:** nenhuma.

---

## Orçamento de peso (RNF)

- JS de entrada < 100 KB comprimido.
- Sem bibliotecas de animação pesadas: CSS transitions, `@starting-style`, WAAPI (`transform`/`opacity`) somente.
- Orçamento de frame ≤ 8 ms (120 Hz): zero `setState` por `pointermove`/`scroll`, nada de `will-change` espalhado, `blur()` animado abaixo de 20 px.
- Telas verificadas em 1440px, 1024px, 768px, 390px (claro e escuro).
