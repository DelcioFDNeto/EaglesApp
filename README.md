# Eagles App

O aplicativo interno dos Eagles. Junta num lugar só as pessoas, os subgrupos, os PGs (Pequenos Grupos) e eventos, as escalas, a presença, os avisos, o financeiro, o Hall da Fama e o Asa, o assistente que responde e ajuda em qualquer tela. É para o ano inteiro, e feito primeiro para o celular.

**Abrir o app:** https://eagles-app-pg.web.app (funciona no navegador e pode ser instalado na tela de início)

**Nesta página:** [O que é](#o-que-é) · [O que dá para fazer](#o-que-dá-para-fazer) · [Situação do projeto](#situação-do-projeto) · [Próximos passos](#próximos-passos) · [Como funciona por dentro](#como-funciona-por-dentro) · [Rodar localmente](#rodar-localmente) · [Documentação](#documentação)

---

## O que é

Os Eagles têm liderança, conselheiros, subgrupos, PGs, eventos ao longo do ano, dinheiro entrando e saindo e visitantes que viram membros. O app guarda tudo isso num lugar só, em vez de espalhado entre conversas de WhatsApp, cadernos e planilhas, e mostra a cada pessoa o que cabe a ela.

### Quem usa

| Quem             | O que faz no app                                                                                                                                                                          |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Líderes**      | No máximo 2, com mandato de 2 anos. Veem a equipe inteira, criam e arquivam subgrupos, aprovam despesas e cuidam dos acessos, dos papéis e das configurações                              |
| **Conselheiros** | Tocam a rotina: cadastram e convidam pessoas, montam eventos e escalas, fazem a chamada, acompanham a frequência, lançam no financeiro, avisam e cuidam do Hall da Fama                   |
| **Membros**      | Confirmam presença, veem as escalas e dizem se podem, acompanham as tarefas, a própria frequência e as próprias contribuições, ganham emblemas, conversam com o Asa e veem o Hall da Fama |
| **Visitantes**   | Veem e respondem só os eventos abertos a eles                                                                                                                                             |
| **Master**       | O desenvolvedor: instala, mantém e configura as integrações. Não aparece para a equipe                                                                                                    |

### Como ele acompanha a rotina

1. **Antes do encontro.** O PG pode se repetir toda semana, a cada quinze dias ou todo mês. O convite sai pronto para o WhatsApp, com arte e o link do encontro. Cada pessoa responde num toque, no Início, e quem lidera vê quem falta responder. O app sugere a escala, quem cuida confirma, e quem foi escalado diz se pode fazer. Se o encontro muda ou é cancelado, o recado para o grupo já sai escrito.
2. **No dia.** Na hora do encontro, a página já abre na chamada, com busca pelo nome. Se a liderança ligar, também dá para fazer check-in por QR Code.
3. **Depois.** As fotos e os vídeos vão para os Momentos do evento e aparecem no Início de quem pode vê-lo. Quem serviu recebe um obrigado. O que entrou e saiu vai para o financeiro, que mostra o resultado daquele evento, e o que ficou combinado vira tarefa com responsável e prazo.
4. **Ao longo do ano.** A liderança acompanha a frequência dos PGs e a contribuição mensal, e o **Eagles Awards** premia os destaques do ano numa cerimônia em tela cheia.

### O que ele não faz, de propósito

- **Não substitui o WhatsApp.** A conversa continua lá; o app prepara o texto e a arte para compartilhar.
- **Não organiza o Outside.** O evento é de outra estrutura; o app só registra a participação dos Eagles, como a edição por onde cada pessoa entrou.
- **Não fiscaliza ninguém.** Não existe ranking de presença, os emblemas não viram ponto nem comparação, e o que é controle (check-in, aprovação de despesas) nasce desligado.
- **Não decide sozinho.** Escala, divisão de subgrupos e textos são sugestões: uma pessoa revisa e confirma. O que o Asa preenche também só grava com um toque.

---

## O que dá para fazer

| Área                             | O que tem hoje                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Entrada e conta** (M01)        | Convite de uso único, pedido de acesso, senha própria com recuperação por e-mail ou telefone, primeiros passos de quem chega, aparelhos conectados, tema claro e escuro, tour guiado que explica botão por botão o que o papel da pessoa abre, busca rápida (`Ctrl+K`) e instalação na tela de início do celular                                                                                                                                                                                                                                                                                                                 |
| **Pessoas e Draft** (M02)        | Cadastro pelo link da equipe em três partes, com a foto, a carta de jogador que se completa a cada resposta e o aviso de quem vê o quê; fila de revisão; ficha com a caminhada (visitante, recorrente, membro ou os estágios que a liderança criar), histórico e consentimentos; campos personalizados; entrada por edição do Outside ou por ano; foto de perfil que a pessoa enquadra; aniversariantes, com o mês em rostos e a festa de quem faz anos hoje; **Draft** com a carta de cada um, a montagem de times equilibrados num toque e a revelação animada, carta a carta                                                  |
| **Emblemas**                     | Patches que a pessoa ganha pelo que faz no app (a foto, a resposta a um encontro, servir, vir) ou fora dele, entregues pela liderança com um motivo. Ela escolhe até três para a carta de jogador. Líderes e conselheiros criam outros, com nome, regra, símbolo, forma e cor. Sem pontos nem ranking                                                                                                                                                                                                                                                                                                                            |
| **Papéis e permissões** (M03)    | Cada papel tem permissões e alcance: a equipe toda, um subgrupo ou só a própria pessoa. A liderança cria papéis novos sem mexer em código                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Subgrupos** (M04)              | Criar, editar, arquivar e reativar; mover uma ou várias pessoas, com histórico que não se apaga                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Eventos e PGs** (M05)          | Agenda em lista, mês e semana, com os feriados nacionais e os pontos facultativos de cada ano; eventos que se repetem; público (todos, subgrupos ou pessoas); respostas configuráveis; categorias do PG com quem cuida de cada uma; convite com arte e link; lista de quem falta responder; recado de mudança ou cancelamento; **Momentos** com fotos e vídeos, que aparecem no Início quando chegam; anexos                                                                                                                                                                                                                     |
| **Presença e frequência** (M06)  | Chamada rápida, check-in por QR Code (opcional), frequência por equipe, subgrupo, pessoa e mês, "Vale procurar" (o visitante que voltou e quem parou de vir) e "Minha frequência" no perfil                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Escalas e tarefas** (M07)      | Sugestão de escala que evita repetir as mesmas pessoas, "Posso" ou "Não posso" de quem foi escalado, sugestão de substitutos, histórico de trocas, obrigado a quem serviu, com o histórico no perfil só para a própria pessoa, e tarefas com responsável e prazo                                                                                                                                                                                                                                                                                                                                                                 |
| **Avisos e notificações** (M08)  | Avisos por público ou papel, textos prontos para o WhatsApp, notificações no app e alertas em cada aparelho, lembretes de encontro, escala, tarefa e aniversário e aviso de mudança do encontro, de função que ficou sem ninguém e de quem vale a pena procurar, com silêncio das 22h às 7h. Com um provedor configurado pelo Master, o app também envia direto pelo WhatsApp                                                                                                                                                                                                                                                    |
| **Financeiro** (M09)             | Painel com o saldo de cada conta, contribuição mensal com a situação de cada pessoa, resultado por evento, lançamento rápido, comprovantes, estorno, exportação em CSV e, se a liderança ligar, pedido de reembolso e aprovação em etapas                                                                                                                                                                                                                                                                                                                                                                                        |
| **Asa, o assistente** (M10)      | Abre em todas as telas, atende pelo nome e, com o modelo no nosso servidor, também ouve. O que é dado da equipe, o banco responde na hora, só com o que a pessoa já pode ver. Também deixa pronto o que pedem: "confirma que eu vou" ou "cria uma tarefa para sábado: comprar pão" abre um cartão preenchido, e só o toque grava. A conversa sobre a Bíblia e outros assuntos usa um modelo no nosso servidor, sem cobrança por uso, ou um serviço de fora. E ele redige avisos, transforma ata em tarefas e aponta sinais de atenção. Nasce desligado e, sem modelo, continua respondendo sobre a equipe e atendendo os pedidos |
| **Administração** (M11)          | Contas e senhas, papéis, funcionalidades que ligam e desligam, jornada, cadastro, integrações (só o Master) e auditoria                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Hall da Fama e Eagles Awards** | Estante de troféus por ano, com visão detalhada em 3D; **Hall dos Líderes**, o mural de quem já liderou a equipe, com retrato e mandato; premiação anual com cerimônia em tela cheia, resultados em cards e selo no perfil de quem venceu; áudios da equipe; **Estúdio 3D** para mudar o visual do Hall inteiro ou de um ano                                                                                                                                                                                                                                                                                                     |

O que cada tela faz está no mapa de telas do [`PRODUCT.md`](PRODUCT.md); o que foi entregue em cada etapa, com datas e decisões, em [`docs/07`](docs/07-roadmap-proximas-ondas.md).

---

## Situação do projeto

**Conferido em 28/12/2026.** Os módulos M01 a M11 e o Hall da Fama estão prontos no código.

| Medida                         | Valor                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------- |
| Telas                          | **51**                                                                                |
| Rotas da API                   | **170** arquivos                                                                      |
| Banco                          | **73** tabelas, **56** migrações (`0000`–`0055`)                                      |
| Testes de unidade e integração | **3.984**, em **245** arquivos (**91** de integração com PGlite e **154** de unidade) |
| Testes de ponta a ponta        | **215**, em **37** arquivos (Playwright, sem Docker)                                  |
| JavaScript inicial             | **98,7 KB** comprimido (limite de 100 KB)                                             |

**Produção:** o app no ar é o da `main` de 26/12/2026 (`469aba6`), com as correções da auditoria. A API foi publicada em 25/12/2026, segundo a equipe; não há registro das que vieram depois, e o [`DEPLOY.md`](DEPLOY.md#estado-da-produção-conferido-em-28122026) mostra como conferir. Falta publicar o app que abre na hora, mesmo com sinal fraco. A ordem está na [§5](DEPLOY.md#5-atualizações) dele.

---

## Próximos passos

**O que falta para operar** (detalhes em [`docs/07`](docs/07-roadmap-proximas-ondas.md#4-infraestrutura-operação-design-e-qualidade-contínua-externos--pós-onda), §4):

- **Cópia externa do backup.** Sem ela, o banco, as fotos e os vídeos existem só na VPS ([`DEPLOY.md`](DEPLOY.md#71-configurar-a-cópia-externa-backblaze-b2-10-gb-grátis) §7.1).
- **Serviço de mídias no ar.** Ele liga a arte do convite, as imagens dos anexos, os Momentos e a foto de quem não tem cadastro no Eagles Awards. Precisa de duas chaves, e não há registro de que já tenha sido publicado ([`DEPLOY.md`](DEPLOY.md#28-serviço-de-mídias-fotos-e-vídeos-dos-eventos) §2.8).
- **Piloto com um PG** e conferência das telas em celulares de verdade.
- **Opcionais:** o modelo de IA e o vigia do n8n na VPS ([`DEPLOY.md`](DEPLOY.md#29-modelo-local-o-assistente-sem-custo-por-uso) §2.9 e §2.10), domínio próprio no lugar do `sslip.io` e o logo em vetor.

**O que pode vir depois.** As melhorias, as ideias novas e as atualizações de bibliotecas que ainda faltam estão em [`docs/07`](docs/07-roadmap-proximas-ondas.md#6-possíveis-incrementos-e-upgrades), §6, com o motivo e o tamanho de cada uma. São propostas: nenhuma está decidida.

---

## Como funciona por dentro

**Tecnologias:** SvelteKit 2 (Svelte 5) · TypeScript · PostgreSQL 16 · Drizzle ORM · PWA · Three.js e GSAP (só no Hall da Fama) · Capacitor (para gerar o APK Android)

```
Navegador / PWA / APK ──HTTPS──▶ Firebase Hosting         (SPA estático: npm run build)
        └──────────────HTTPS──▶ Caddy → API Node na VPS   (npm run build:api, via Easypanel)
                                            ├──▶ PostgreSQL 16 + backup diário criptografado
                                            └──▶ serviço de mídias: limpa fotos e vídeos,
                                                 sem internet e sem acesso ao banco
```

- **App:** https://eagles-app-pg.web.app (Firebase Hosting)
- **API:** https://api.164-152-195-199.sslip.io (VPS Oracle · Easypanel Compose + Caddy)

O mesmo código gera os dois alvos: o SPA chama a API por `fetch` com JWT, e o JWT
é sempre conferido contra a sessão no banco (sair e desconectar aparelhos valem na hora).
Como publicar e operar: [`DEPLOY.md`](DEPLOY.md).

### Regras que este projeto leva a sério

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
em cascata nos históricos quando necessário pela LGPD). A única mudança aceita na
auditoria é tirar o nome de quem foi excluído em definitivo.

**Funcionalidades de controle nascem desligadas.** Check-in por QR Code,
aprovação de despesas, notificações, assistente de IA e campos personalizados:
todas `false` na instalação.

**Fotos e vídeos são limpos antes de guardar.** Saem a localização e os demais
dados que o celular põe no arquivo, e o que não é foto nem vídeo de verdade é
recusado. Quem limpa é o serviço de mídias, num container à parte, sem internet e
sem acesso ao banco. A própria API refaz as fotos de perfil, do cadastro e dos
troféus e, se o serviço estiver desligado, as de comprovantes e termos.

**Rate limit antes do hash, bloqueio no banco.** O Argon2id custa ~610 ms de
CPU, então o limite por IP e por conta roda antes. Senha errada 5 vezes
bloqueia a conta, com tempo que dobra a cada vez — gravado no banco, sobrevive
a reinícios.

**Backup só conta se restaura.** Todo backup diário é restaurado num banco
descartável e conferido antes de ser criptografado. Com o Backblaze configurado,
uma cópia vai também para fora da VPS.

---

## Rodar localmente

Requisitos: **Node 22+** e **Docker** (só para o banco).

```bash
npm install
cp .env.example .env                                   # já vem pronto para o banco local

docker compose -f deploy/docker-compose.dev.yml up -d  # PostgreSQL 16 em localhost:5432

npm run db:migrate                                     # aplica as migrações (0000–0054)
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

### Comandos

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
| `npm run db:generate`     | Gera migração a partir do schema (leia o aviso abaixo)          |
| `npm run db:migrate`      | Aplica migrações pendentes (lê o `.env`)                        |
| `npm run db:seed`         | Semeia o ambiente de desenvolvimento (lê o `.env`; nunca prod)  |

**Cuidado com `npm run db:generate`:** ele compara o schema com o último retrato do drizzle-kit, que é o da migração `0021`. As seguintes foram escritas à mão, sem retrato, e por isso o arquivo gerado recria tabelas que já existem. Apague do `.sql` gerado tudo o que já existe e guarde o retrato novo, que fica em `src/lib/server/db/migrations/meta/`: a partir dele, o gerador volta a acertar.

Antes de enviar mudanças, rode o que o CI roda:

```bash
npm run format:check && npm run check && npm test && npm run build && npm run build:api && node deploy/peso-inicial.mjs
```

Os testes de ponta a ponta (`npm run test:e2e`) não rodam no CI: rode na sua máquina antes de publicar.

---

## Organização

```
docker-compose.yml       compose de produção (raiz, para leitura do .env pelo Easypanel)
firebase.json            hosting SPA, cache do Service Worker e cabeçalhos de segurança
.env.production          configuração PÚBLICA do SPA (PUBLIC_API_URL e PUBLIC_SITE_URL)
src/
├── lib/
│   ├── server/          código que NUNCA vai para o navegador
│   │   ├── db/          schema (71 tabelas), migrações (0000–0054), conexão
│   │   ├── auth/        senha, sessão, JWT, convite, bloqueio, rate limit, e-mail
│   │   ├── policy/      autorização — o ponto único de decisão
│   │   ├── http/        CORS e a regra de que a API responde só /api
│   │   ├── lideranca/   Master, os 2 líderes e seus mandatos
│   │   ├── contas/      suporte às contas de acesso (senha provisória, desbloqueio, aparelhos)
│   │   ├── bootstrap/   catálogo (inclui tipo PG e estágios padrão), primeiro acesso (Master), semente de dev
│   │   ├── cadastro/    cadastro pelo link, pedidos de acesso, fila de revisão, campos personalizados e Outside
│   │   ├── pessoas/     alvo, jornada (estágios), regras de menores, consentimento LGPD, remoção
│   │   ├── draft/       atributos de perfil (4 eixos 0–10 + medidas) e a montagem dos times
│   │   ├── emblemas/    o que o app confere sozinho, a entrega pela liderança e os da carta
│   │   ├── hall/        Hall da Fama: troféus, líderes, Eagles Awards, fotos, áudios e tema visual
│   │   ├── grupos/      transferência de subgrupo com histórico imutável
│   │   ├── eventos/     regras de criação, edição, cancelamento, séries recorrentes, convite e tipos
│   │   ├── midias/      conversa com o serviço de mídias e links assinados
│   │   ├── arquivos/    anexos, comprovantes e fotos (conferência pelo conteúdo e limpeza)
│   │   ├── presenca/    cálculo de frequência (PGs da equipe, subgrupos, pessoa e mês)
│   │   ├── responsabilidades/ gerador determinístico de escalas, resposta de quem foi escalado e quem serviu
│   │   ├── tarefas/     itens de ação extraídos de atas e lembretes de prazo
│   │   ├── comunicacao/ renderização de modelos WhatsApp e público-alvo
│   │   ├── notificacoes/ motor de notificações, Web Push, fila de envio e janela de silêncio
│   │   ├── whatsapp/    envio direto pelo WhatsApp (provedor configurado pelo Master)
│   │   ├── financeiro/  cálculos em centavos inteiros, contribuições, painel e aprovação em etapas
│   │   ├── ia/          entende a pergunta e o pedido, responde do banco, preenche o cartão e fala com o modelo (local ou de fora), com códigos no lugar dos nomes
│   │   ├── admin/       catálogo de feature flags
│   │   ├── audit/       registro imutável
│   │   ├── manutencao.ts limpeza periódica, séries recorrentes e lembretes
│   │   └── env.ts       variáveis validadas na subida
│   ├── alertas/         alertas e instalação do app em cada aparelho
│   ├── arena/           cenário das telas de entrada (tema escuro da marca)
│   ├── assistente/      a conversa com o Asa, a voz e o cartão dos pedidos, na tela dele e no botão de todas as telas
│   ├── cache/           última cópia do Início, do perfil e dos aparelhos no IndexedDB (limpa no logout), e o que o service worker guarda
│   ├── cadastro/        etapas do cadastro pelo link, cartão de jogador e pedidos de acesso
│   ├── chegada/         primeiros passos de quem acabou de criar o acesso
│   ├── conquistas/      o que este aparelho guarda que a pessoa fez, até virar emblema
│   ├── emblemas/        o desenho dos patches, o aviso de emblema novo e as telas deles
│   ├── aniversariantes/ o mês em rostos e a festa de hoje
│   ├── draft/           cartas, montagem dos times e revelação
│   ├── eventos/         formulário, categorias, convite e Momentos
│   ├── financeiro/      folha de lançamento e peças do painel
│   ├── foto/            onde a pessoa enquadra a foto de perfil
│   ├── hall/            estante de troféus, mural dos líderes, cerimônia do Eagles Awards e Estúdio 3D (Three.js)
│   ├── inicio/          quanto falta para o encontro e os cartões de depois dele (obrigado e fotos novas)
│   ├── pessoas/         perfil de atributos (Draft), frequência, onde serviu e consentimentos
│   ├── tour/            tour guiado: o que cada papel pode fazer, botão por botão
│   ├── ui/              design system (Moldura, PainelEntrada, GraficoMensal, RadarAtributos, Botao, Campo, Marca…)
│   ├── styles/          tokens WCAG AA, tema claro e escuro, fonte Archivo
│   ├── shared/          regras usadas no servidor e na tela (senha, telefone, RSVP, idade, Hall…)
│   ├── navegacao.ts     menu lateral desktop e barra inferior mobile por permissão
│   ├── sessao.svelte.ts estado global da sessão no SPA
│   ├── carregamento.svelte.ts como toda tela carrega, deixa tentar de novo e se atualiza
│   ├── mudancas.ts      quando a tela se atualiza: a volta ao app, a internet e o que o Asa grava
│   ├── pedir.ts         espera a resposta da API e traduz a falha para a tela
│   ├── ordem-dos-pedidos.ts descarta a resposta que chega fora de ordem
│   └── api.ts           cliente da API usado pelas telas
├── midias/              serviço isolado que limpa fotos e vídeos enviados (imagem Docker própria)
├── routes/
│   ├── api/             170 arquivos de rota da API (só no build da API e no dev)
│   └── …                51 telas do SPA
├── hooks.client.ts      o que a página de erro diz, em português
└── hooks.server.ts      CORS, cabeçalhos de segurança, manutenção
deploy/                  Dockerfile da API e do serviço de mídias, backup diário, vigia do n8n, primeiro-master.ts, compose dev, peso da abertura e o estilo que é pedido de novo
tests/                   245 suítes Vitest (91 integração PGlite + 154 unidade) + 37 arquivos E2E Playwright
docs/                    arquitetura, ciclos de entrega, roteiro, decisões (ADRs) e desenhos
infra/                   LEGADO (stack do M01 com Caddy) — não usada
```

O SvelteKit **impede** que `lib/server` seja importado por código de cliente.
Se um import quebrar o build por causa disso, a proteção funcionou.

---

## Documentação

| Documento                                                                                        | Para quê                                                                                                            |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| [`PRODUCT.md`](PRODUCT.md)                                                                       | O produto: quem usa, princípios, limites e o mapa das 51 telas                                                      |
| [`docs/07-roadmap-proximas-ondas.md`](docs/07-roadmap-proximas-ondas.md)                         | **Roteiro:** tudo o que foi entregue, o que falta para operar e as propostas de incrementos e upgrades              |
| [`DEPLOY.md`](DEPLOY.md)                                                                         | Publicar e operar: Firebase, Easypanel e Caddy, primeiro acesso, serviço de mídias, backup e segurança              |
| [`DESIGN.md`](DESIGN.md)                                                                         | Cores, tipografia, espaçamento, movimento, navegação e regras visuais                                               |
| [`docs/08-cadastro-pelo-link.md`](docs/08-cadastro-pelo-link.md)                                 | Cadastro pelo link: etapas, quem vê o quê, pedidos de acesso, fila de revisão, CEP, LGPD e entrada pelo Outside     |
| [`docs/09-auditoria-visual-animacoes-funcoes.md`](docs/09-auditoria-visual-animacoes-funcoes.md) | Auditoria de 26/12/2026: defeitos conferidos e propostas de visual, animações e funções                             |
| [`docs/00-descoberta-e-arquitetura.md`](docs/00-descoberta-e-arquitetura.md)                     | A base: requisitos, regras de negócio (RN), modelo de dados, permissões e riscos, com nota do que mudou desde então |
| [`docs/01-modulo-01-fundacao.md`](docs/01-modulo-01-fundacao.md)                                 | Fundação (M01) e critérios de aceitação                                                                             |
| [`docs/02-modulo-02-pessoas-ciclo-2.md`](docs/02-modulo-02-pessoas-ciclo-2.md)                   | Ciclo 2 — editar pessoa, estágios na caminhada, histórico, regra de menores, foto de perfil e emblemas              |
| [`docs/04-modulo-04-grupos-ciclo-3.md`](docs/04-modulo-04-grupos-ciclo-3.md)                     | Ciclo 3 — editar e arquivar subgrupos e transferir pessoas com histórico                                            |
| [`docs/05-modulo-05-eventos-ciclo-1.md`](docs/05-modulo-05-eventos-ciclo-1.md)                   | Ciclo 1 — criar, editar, cancelar e reativar eventos e tipos de evento                                              |
| [`docs/06-modulo-06-presenca-ciclo-4.md`](docs/06-modulo-06-presenca-ciclo-4.md)                 | Ciclo 4 — histórico de respostas, chamada completa e relatórios de frequência                                       |
| [`docs/adr/`](docs/adr/)                                                                         | Decisões registradas (ADRs 0001–0004): stack, escopo do MVP, dados de menores e autenticação, com notas de evolução |
| [`docs/superpowers/`](docs/superpowers/)                                                         | Desenhos e planos das entregas de dezembro (cadastro, financeiro, Hall, chat, eventos, cerimônia), como registro    |
| [`ESCOPO.md`](ESCOPO.md)                                                                         | O pedido original do projeto, guardado como registro                                                                |
