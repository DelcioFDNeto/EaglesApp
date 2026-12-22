# Eagles App

Plataforma de gestão interna dos Eagles: pessoas, subgrupos, PGs (Pequenos Grupos) e eventos,
responsabilidades, presença e frequência, comunicação, financeiro e apoio de IA — o ano inteiro.

**Stack:** SvelteKit 2 (Svelte 5) · TypeScript · PostgreSQL 16 · Drizzle ORM · PWA · Capacitor (Android)

**Produção no ar:**

- **App (PWA / SPA):** https://eagles-app-pg.web.app (Firebase Hosting)
- **API (HTTPS):** https://api.164-152-195-199.sslip.io (VPS Oracle · Easypanel Compose + Caddy + PostgreSQL 16 + backup diário criptografado)

```
Navegador / PWA / APK ──HTTPS──▶ Firebase Hosting        (SPA estático: npm run build)
        └──────────────HTTPS──▶ Caddy → API Node na VPS  (npm run build:api, via Easypanel)
                                            └──▶ PostgreSQL 16 + backup diário criptografado
```

O mesmo código gera os dois alvos: o SPA chama a API por `fetch` com JWT, e o JWT
é sempre conferido contra a sessão no banco (sair e desconectar aparelhos valem na hora).
Como publicar e operar: [`DEPLOY.md`](DEPLOY.md).

---

## Estado atual do projeto

> Conferido em `22/12/2026`: **153** arquivos de rota da API, **47** telas SPA, **48** migrações SQL (`0000`–`0047`), **68** tabelas no schema, **134** suítes Vitest (**63** integração PGlite + **71** unidade, **1.347** testes) e **18** arquivos E2E Playwright (**83** testes ponta a ponta, sem Docker).

| Módulo                          | Situação                           | Entregas principais                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **M01 — Fundação**              | Em produção                        | Autenticação por convite + senha Argon2id, JWT conferido em sessão revogável no banco, bloqueio progressivo, rate limit pré-hash, PWA, cache offline IndexedDB (limpo no logout), prévia WhatsApp (OG), dashboard inicial por papel (`/inicio`) e navegação desktop/mobile                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **M02 — Pessoas e Draft**       | Em produção (Ciclo 2 + Link)       | Cadastro progressivo, **cadastro pelo link** em 9 etapas públicas (`/cadastro/[token]`, proxy ViaCEP, cartão de jogador ao vivo, fila de revisão `/pessoas/cadastros`, detecção de duplicados e autoavaliação Draft), perfil próprio com foto e "Minha frequência", ficha `/pessoas/[id]`, estágios configuráveis (`journey_stage`), campos personalizados (`campos_personalizados`), consentimento LGPD append-only (`consent`, ADR 0003) e tela `/draft`                                                                                                                                                                                                                                                                                                                                                                                                 |
| **M03 — RBAC**                  | Em produção (Onda 4)               | Ponto único de autorização (`policy.ts`), papéis configuráveis com escopo (`global` / `group` / `self`), permissões de solicitação e revisão financeira (`finance.request` / `finance.review`), Master invisível, até 2 líderes com mandato de 2 anos (`/lideranca`) e conselheiros com atuação global na equipe                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **M04 — Subgrupos**             | Em produção (Ciclo 3)              | Criação, edição, arquivamento/reativação pelo líder, transferência individual ou em lote com histórico imutável (`group_member_history`) e chegadas/saídas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **M05 — Eventos e PGs**         | Em produção (RF-05.4 + RF-05.5)    | Tipo padrão **PG (Pequeno Grupo)** criado de fábrica, agenda em **Lista, Mês e Semana** (`/eventos`), **público-alvo do evento** (`all` / `groups` / `people` via `event_audience`, com visibilidade garantida em agenda, detalhe, RSVP, check-in, anexos, lembretes e IA), séries recorrentes (`semanal`, `quinzenal`, `mensal`) com extensão automática de 90 dias, tipos configuráveis, RSVP configurável, **categorias do PG** no lugar do responsável geral (pessoa do app ou nome digitado, com a lista "precisamos providenciar" pronta para o WhatsApp), **convite com arte** e texto pronto ("Enviar convite"), **Momentos** com fotos e vídeos do evento, anexos seguros (magic bytes / 3 MB) e um **serviço de mídias isolado** (rede interna, sem internet e sem banco) que limpa localização e metadados de toda foto, vídeo e imagem enviada |
| **M06 — Presença e Frequência** | Em produção (Ciclo 4 + Onda 4)     | Histórico append-only de RSVP (`rsvp_history`), chamada rápida com busca sem acento, filtro por subgrupo e busca na equipe toda, check-in por QR Code opcional com UI completa em `/eventos/[id]`, tela `/frequencia`, ficha da pessoa e seção "Minha frequência" em `/perfil`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **M07 — Responsabilidades**     | Em produção (Onda 4)               | Tipos configuráveis com intervalo mínimo, escala manual e geração determinística (ponderando RSVP e frequência de 90d), sugestão dos top 3 substitutos, histórico de trocas e tela `/tarefas` para itens de ação extraídos de atas com lembrete de prazo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **M08 — Comunicação**           | Em produção (Onda 3)               | Anúncios internos por público (inclusive direcionados por papel RBAC), modelos reutilizáveis com variáveis prontos para WhatsApp (iniciais para menor sem consentimento externo), motor de notificações internas + lembretes agendados (`/notificacoes`), suporte a Web Push e preferências com janela de silêncio (`22h–7h`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **M09 — Financeiro**            | Em produção (Onda 4)               | Livro-caixa imutável em centavos inteiros (estorno único, gatilho no banco), regras de contribuição vs. doação, filtros completos e CSV filtrado, comprovantes reais, fluxo configurável de aprovação de despesas em etapas (`Membro → Conselheiro → Líder`, `finance_approval` append-only) e visibilidade por escopo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **M10 — Assistente de IA**      | Em produção (desligado por padrão) | Sob flag `ia_assistente`, motor determinístico (custo zero) + provedor Claude opcional (`IA_PROVEDOR=anthropic`), perguntas livres sob RBAC estrito com pseudonimização completa e limite diário, extração de tarefas de atas para `/tarefas`, redação de avisos, sinais de atenção, divisão de grupos, confirmação humana obrigatória (RN-27) e menores sempre como código                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **M11 — Administração**         | Em produção (Onda 3)               | Aba **Contas** (suporte: link de nova senha por WhatsApp, senha provisória com troca obrigatória, desbloqueio, desconectar aparelhos, desativar/reativar, trocar contato de login, remover acesso, histórico de acesso), remoção e restauração de pessoas, chaves de funcionalidade (nascem desligadas), gestão de papéis e atribuições por escopo, abas **Jornada** e **Cadastro**, e trilha de auditoria imutável (`audit_log`)                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Hall da Fama**                | Entregue na `main`                 | Estante de troféus por ano e visão detalhada em 3D (`/hall-da-fama`), **Eagles Awards** com cerimônia em tela cheia (`/hall-da-fama/cerimonia/[ano]`), cards de resultados, selo no cartão de jogador, áudios da equipe e **Estúdio 3D** com tema visual global e por ano                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

---

## Documentação

| Documento                                                                        | Para quê                                                                                                   |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| [`DEPLOY.md`](DEPLOY.md)                                                         | Topologia em produção, Firebase Hosting, Easypanel + Caddy, primeiro acesso (Master + 2 líderes) e backups |
| [`PRODUCT.md`](PRODUCT.md)                                                       | Personas, princípios do produto, fronteiras de escopo e acessibilidade                                     |
| [`DESIGN.md`](DESIGN.md)                                                         | Tokens de cor (WCAG AA), tipografia, espaçamento, moldura de navegação e regras visuais                    |
| [`docs/00-descoberta-e-arquitetura.md`](docs/00-descoberta-e-arquitetura.md)     | Requisitos, regras de negócio, modelo de dados, RBAC, riscos e arquitetura base                            |
| [`docs/01-modulo-01-fundacao.md`](docs/01-modulo-01-fundacao.md)                 | Fundação (M01) e critérios de aceitação                                                                    |
| [`docs/05-modulo-05-eventos-ciclo-1.md`](docs/05-modulo-05-eventos-ciclo-1.md)   | Ciclo 1 — Criar, editar, cancelar e reativar eventos e tipos de evento                                     |
| [`docs/02-modulo-02-pessoas-ciclo-2.md`](docs/02-modulo-02-pessoas-ciclo-2.md)   | Ciclo 2 — Editar pessoa, estágios na caminhada, histórico e regra de menores                               |
| [`docs/04-modulo-04-grupos-ciclo-3.md`](docs/04-modulo-04-grupos-ciclo-3.md)     | Ciclo 3 — Editar/arquivar PGs e transferir pessoas com histórico                                           |
| [`docs/06-modulo-06-presenca-ciclo-4.md`](docs/06-modulo-06-presenca-ciclo-4.md) | Ciclo 4 — Histórico de RSVP, chamada completa e relatórios de frequência                                   |
| [`docs/07-roadmap-proximas-ondas.md`](docs/07-roadmap-proximas-ondas.md)         | Fechamento na Onda 4 e pendências de operação, infraestrutura e piloto                                     |
| [`docs/08-cadastro-pelo-link.md`](docs/08-cadastro-pelo-link.md)                 | Cadastro pelo link público em 9 etapas, fila de revisão, ViaCEP, LGPD e animações                          |
| [`docs/adr/`](docs/adr/)                                                         | ADRs 0001–0004 (stack, escopo MVP, dados de menores, autenticação) com notas de evolução                   |

---

## Rodar localmente

Requisitos: **Node 22+** e **Docker** (só para o banco).

```bash
npm install
cp .env.example .env                                   # já vem pronto para o banco local

docker compose -f deploy/docker-compose.dev.yml up -d  # PostgreSQL 16 em localhost:5432

npm run db:migrate                                     # aplica as migrações (0000–0047)
npm run db:seed                                        # dados de exemplo (pode repetir)
npm run dev                                            # http://localhost:5173
```

Em desenvolvimento a API roda dentro do próprio `npm run dev` (mesma origem),
então não há nada mais para subir.

Contas criadas pela semeadura — senha `Eagles-desenvolvimento` (em banco semeado antes de 10/12/2026, continua `eagles-desenvolvimento`):

| Conta                  | Papel                                        |
| ---------------------- | -------------------------------------------- |
| `dev@eagles.local`     | Master (o desenvolvedor; invisível à equipe) |
| `ana@eagles.local`     | Líder, com mandato de 2 anos                 |
| `bruno@eagles.local`   | Líder, com mandato de 2 anos                 |
| `pedro@eagles.local`   | Conselheiro (equipe toda · Subgrupo A)       |
| `marina@eagles.local`  | Conselheira (equipe toda · Subgrupo B)       |
| `joao@eagles.local`    | Membro (Subgrupo A)                          |
| `leticia@eagles.local` | Membro (Subgrupo B)                          |

A semeadura também imprime um **link de convite** (Rafael Monteiro, que entra
pelo telefone) para testar o caminho real de entrada.

### Sem Docker?

Os testes rodam mesmo assim. Eles usam **PGlite** — o próprio PostgreSQL
compilado para WebAssembly, em memória. Mesmas migrações, mesmos gatilhos,
mesmas constraints, sem serviço nenhum na máquina:

```bash
npm test
```

Para abrir a aplicação no navegador, aí sim é preciso um Postgres acessível.

---

## Comandos

| Comando                   | O que faz                                                       |
| ------------------------- | --------------------------------------------------------------- |
| `npm run dev`             | App + API locais em http://localhost:5173                       |
| `npm test`                | Testes de unidade e integração (PGlite, sem Docker)             |
| `npm run test:e2e`        | Testes E2E de navegador com Playwright + PGlite (sem Docker)    |
| `npm run check`           | Verificação de tipos (`svelte-check`)                           |
| `npm run format`          | Formata o código (o CI exige `npm run format:check`)            |
| `npm run build`           | SPA estático para o Firebase (exige `.env.production`)          |
| `npm run build:api`       | Servidor Node da API (o que a imagem Docker da VPS roda)        |
| `npm run deploy:firebase` | Build do SPA + publicação no Firebase Hosting (`eagles-app-pg`) |
| `npm run db:generate`     | Gera migração a partir do schema                                |
| `npm run db:migrate`      | Aplica migrações pendentes (lê o `.env`)                        |
| `npm run db:seed`         | Semeia o ambiente de desenvolvimento (lê o `.env`; nunca prod)  |

Antes de enviar mudanças, rode o que o CI roda:
`npm run format:check && npm run check && npm test && npm run build && npm run build:api`.

---

## Organização

```
docker-compose.yml       compose de produção (raiz, para leitura do .env pelo Easypanel)
firebase.json            hosting SPA, cache do Service Worker e cabeçalhos de segurança
.env.production          configuração PÚBLICA do SPA (PUBLIC_API_URL e PUBLIC_SITE_URL)
src/
├── lib/
│   ├── server/          código que NUNCA vai para o navegador
│   │   ├── db/          schema (68 tabelas), migrações (0000–0047), conexão
│   │   ├── auth/        senha, sessão, JWT, convite, bloqueio, rate limit, e-mail
│   │   ├── policy/      autorização — o ponto único de decisão
│   │   ├── lideranca/   Master, os 2 líderes e seus mandatos
│   │   ├── bootstrap/   catálogo (inclui tipo PG e estágios padrão), primeiro acesso (Master), semente de dev
│   │   ├── cadastro/    campos personalizados e obrigatoriedade configurável
│   │   ├── pessoas/     alvo, jornada (estágios), regras de menores, consentimento LGPD, contato
│   │   ├── draft/       atributos de perfil (4 eixos 0–10 + medidas) e balanceador determinístico
│   │   ├── hall/        Hall da Fama: troféus, Eagles Awards, fotos, áudios e tema visual
│   │   ├── grupos/      transferência de subgrupo com histórico imutável
│   │   ├── eventos/     regras de criação, edição, cancelamento, séries recorrentes e tipos
│   │   ├── presenca/    cálculo de frequência (PGs da equipe, subgrupos, pessoa e mês)
│   │   ├── responsabilidades/ gerador determinístico de escalas
│   │   ├── tarefas/     itens de ação extraídos de atas e lembretes de prazo
│   │   ├── comunicacao/ renderização de modelos WhatsApp, público-alvo e janela de silêncio
│   │   ├── financeiro/  cálculos em centavos inteiros e fluxo de aprovação em etapas
│   │   ├── ia/          motor determinístico, perguntas livres sob RBAC e provedor Claude opcional com pseudonimização LGPD
│   │   ├── admin/       catálogo de feature flags
│   │   ├── audit/       registro imutável
│   │   ├── manutencao.ts limpeza periódica (sessões, links, rate limit)
│   │   └── env.ts       variáveis validadas na subida
│   ├── cache/           cache offline IndexedDB e sincronização (limpo no logout)
│   ├── eventos/         formulário e validação de eventos
│   ├── hall/            estante de troféus, cerimônia do Eagles Awards e Estúdio 3D (Three.js)
│   ├── pessoas/         visualização e editor do perfil de atributos (Draft)
│   ├── ui/              design system (Moldura, PainelEntrada, GraficoMensal, RadarAtributos, Botao, Campo, Marca…)
│   ├── styles/          tokens WCAG AA, tema claro e escuro, fonte Archivo
│   ├── shared/          utilitários compartilhados (senha, telefone, opções RSVP, atributos/Draft)
│   ├── navegacao.ts     menu lateral desktop e barra inferior mobile por permissão
│   ├── sessao.svelte.ts estado global da sessão no SPA
│   └── api.ts           cliente da API usado pelas telas
├── midias/              serviço isolado que limpa fotos e vídeos enviados (imagem Docker própria)
├── routes/
│   ├── api/             153 arquivos de rota da API (só no build da API e no dev)
│   └── …                47 telas do SPA
└── hooks.server.ts      CORS, cabeçalhos de segurança, manutenção
deploy/                  Dockerfile da API, backup diário, primeiro-master.ts, compose dev
tests/                   134 suítes Vitest (63 integração PGlite + 71 unidade) + 18 arquivos E2E Playwright
docs/                    arquitetura, ciclos de entrega e ADRs
infra/                   LEGADO (stack do M01 com Caddy) — não usada
```

O SvelteKit **impede** que `lib/server` seja importado por código de cliente.
Se um import quebrar o build por causa disso, a proteção funcionou.

---

## Regras que este projeto leva a sério

**Negação por padrão.** Toda rota de servidor declara sua permissão. Uma rota
sem `authorize()` nem `can()` **falha no teste** — veja
[`tests/unit/rotas-declaram-permissao.test.ts`](tests/unit/rotas-declaram-permissao.test.ts).
Tornar uma rota pública exige entrar numa lista explícita, com o motivo.

**Autorização é do servidor.** A interface apenas esconde o que o servidor já
proíbe. Existe **um** ponto de decisão: `src/lib/server/policy/policy.ts`.

**Permissão tem escopo.** O motor RBAC suporta escopos `global`, `group` (subgrupo) e `self`.
Conselheiros atuam em escopo `global` na equipe (abaixo dos 2 líderes), enquanto papéis
personalizados podem ser restritos a um subgrupo específico. Ambiguidade resolve-se negando.

**Topo do acesso fechado.** Acima de todos, o Master (o desenvolvedor),
invisível para a equipe. Abaixo, no máximo **2 líderes**, com mandato de 2
anos — garantido também por gatilho no banco. Ninguém mais distribui
permissões.

**Históricos e auditoria são append-only.** Gatilhos no banco recusam `UPDATE` e
`DELETE` direto em `audit_log`, `finance_transaction`, `finance_approval`,
`group_member_history`, `rsvp_history` e `consent` (permitindo apenas exclusão
em cascata nos históricos quando necessário pela LGPD).

**Funcionalidades de controle nascem desligadas.** Check-in por QR Code,
aprovação de despesas, notificações, assistente de IA e campos personalizados:
todas `false` na instalação.

**Rate limit antes do hash, bloqueio no banco.** O Argon2id custa ~610 ms de
CPU, então o limite por IP e por conta roda antes. Senha errada 5 vezes
bloqueia a conta, com tempo que dobra a cada vez — gravado no banco, sobrevive
a reinícios.

**Backup só conta se restaura.** Todo backup diário é restaurado num banco
descartável e conferido antes de ser criptografado e enviado para fora da VPS.

---

## Pendências conhecidas (operação, infra e pós-piloto)

Todas as ondas de escopo funcional (Ondas 1 a 4) estão concluídas. Veja o detalhamento em [`docs/07-roadmap-proximas-ondas.md`](docs/07-roadmap-proximas-ondas.md):

- **Operação / Infra:** configurar destino externo do backup diário na VPS (`BACKUP_B2_*` ou `BACKUP_RCLONE_CONF` + `BACKUP_DESTINO`; sem ele, nem o banco nem as fotos e vídeos dos Momentos saem da VPS), domínio próprio opcional substituindo `sslip.io`, variáveis opcionais do provedor Claude (`IA_PROVEDOR=anthropic` e `ANTHROPIC_API_KEY`) se desejar ligar LLM externo, chaves do serviço de mídias (`MIDIAS_CHAVE` e `MIDIAS_LINK_SEGREDO`, cada uma com `openssl rand -hex 32`) para ligar a arte do convite e as fotos e vídeos dos eventos — no primeiro deploy, conferir o build de `deploy/midias/Dockerfile` e se a API segue no domínio, porque não verificamos como o Easypanel trata a rede `internal` do serviço (DEPLOY.md §2.8), logo em SVG vetorial, auditoria automatizada de contraste WCAG e conferência no piloto de um PG
