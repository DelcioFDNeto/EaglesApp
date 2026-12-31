# Product — Eagles App

<!-- impeccable:product-schema 1 -->

> **Atualizado em 24/12/2026.** Para uma apresentação curta, veja o [`README.md`](README.md). O que foi entregue, com datas, e o que pode vir estão em [`docs/07`](docs/07-roadmap-proximas-ondas.md).

## Platform

web (PWA instalável + empacotamento Android via Capacitor)

## Users

- **Conselheiros (operadores centrais, escopo `global` abaixo dos líderes):** a rotina dos Eagles e dos PGs: cadastrar e convidar, montar eventos e escalas, chamada e frequência, lançamentos no financeiro, avisos, emblemas e o Hall da Fama.
- **Membros Eagles (maior volume, escopo `self`):** celular, 1–3×/semana, sinal móvel fraco. Próximo PG, resposta em um toque (presença e escala), responsabilidades e tarefas próprias, subgrupos, contribuições, os emblemas que ganhou, o Asa (assistente) e o Hall da Fama.
- **Líderes (no máximo 2, mandato de 2 anos, escopo `global`):** panorama da comunidade, frequência, criação e arquivamento de subgrupos, transparência financeira e aprovação de despesas, contas de acesso, papéis, chaves de funcionalidade e auditoria.
- **Master (desenvolvedor, invisível à equipe):** instalação inicial, nomeação dos líderes, integrações (IA, WhatsApp e alertas) e manutenção técnica.
- **Visitantes e Participantes Recorrentes:** primeiro contato rápido, sem obrigatoriedade de conta ou app. Com conta, o visitante vê e responde só os eventos abertos a ele.

## Product Purpose

Plataforma interna dos Eagles para organizar pessoas, subgrupos, PGs e eventos, presença, escalas e tarefas, comunicação integrada ao WhatsApp, livro-caixa, a memória e o reconhecimento da equipe (Momentos dos eventos, emblemas, Hall da Fama e Eagles Awards) e apoio de IA, desligado por padrão. Fonte única de verdade no lugar de WhatsApp disperso, cadernos e planilhas.

## Positioning

- Ferramenta de apoio à liderança, nunca substituta de decisão humana (fluxo sugerir → revisar → confirmar → aplicar).
- Convivência nativa com o WhatsApp, sem competir com ele: mensagens formatadas para `wa.me`, convite com arte e texto, prévia Open Graph e, se o Master configurar um provedor, envio direto.
- Anti-burocracia por padrão: funcionalidades de controle nascem desligadas.
- Fronteira clara: rotina anual dos Eagles; não organiza o Outside nem outras equipes.

## Operating Context

- Encontros presenciais semanais em salões e residências, com rede móvel instável.
- Mobile-first como PWA na tela de início (Android e iPhone): barra inferior com quatro atalhos + grade de módulos ("Menu") no celular, menu lateral de 256 px no desktop (recolhível em trilho de 76 px). Cada módulo tem um tom de ícone para ser reconhecido de relance.
- Uma vez por ano, a cerimônia do Eagles Awards roda num telão, em tela cheia, comandada por teclado ou passador de slides.
- Três eixos independentes: estágio na caminhada, autoridade, pertencimento (máximo um subgrupo ativo por pessoa).

## Capabilities and Constraints

- **Arquitetura:** SPA estático (adapter-static) no Firebase Hosting + API Node (adapter-node) na VPS Oracle + PostgreSQL 16 + serviço de mídias isolado. SvelteKit 2 / Svelte 5 / TypeScript estrito.
- **Módulos prontos no código:** M01 a M11 (fundação, pessoas e Draft, papéis e permissões, subgrupos, eventos e PGs, presença e frequência, escalas e tarefas, comunicação, financeiro, assistente de IA, administração) e o Hall da Fama com o Eagles Awards. O que está publicado fica registrado no [`DEPLOY.md`](DEPLOY.md).
- **Cinco funcionalidades nascem desligadas:** check-in por QR Code, aprovação de despesas, notificações, assistente de IA e campos personalizados.
- **Qualidade:** 3.984 testes de unidade e integração, 215 de ponta a ponta, verificação de tipos e formatação. O CI roda tudo, menos os de ponta a ponta.
- **Orçamento de JS de entrada < 100 KB comprimido** (RNF-03), conferido no CI. Hoje: 98,7 KB.
- **Com sinal fraco, o app abre na hora:** ele e a última cópia do Início vêm do aparelho, e os dados novos entram no lugar quando chegam. Quem volta ao app depois de um tempo encontra a tela atualizada.
- **Uso sem internet: limitado.** Só o Início, o perfil e os aparelhos conectados têm cópia no aparelho. Ela não vence, e a tela diz de quando é. As outras telas precisam da rede e, sem ela, dizem que não carregaram e deixam tentar de novo. A cópia é apagada ao sair da conta. Melhorar isso está nas propostas de [`docs/07`](docs/07-roadmap-proximas-ondas.md#6-possíveis-incrementos-e-upgrades), §6.
- **Negação por padrão no servidor**; toda rota declara permissão.
- **Privacidade:** a ficha diz, antes da primeira pergunta e antes do envio, quem guarda os dados, para quê e quem vê o quê; mínimo de 16 anos, cadastro reduzido para menores sem consentimento do responsável, consentimentos registrados e revogáveis, fotos guardadas sem a localização do celular, e exclusão definitiva que tira o nome da pessoa dos registros, menos de textos escritos à mão e do termo assinado ([ADR 0003](docs/adr/0003-dados-de-menores.md)).
- **WCAG 2.2 AA** é a meta em todas as telas do produto.

## Brand Commitments

- Identificação: _Eagles_ na interface, manifesto PWA, prévia Open Graph; _Eagles App_ na documentação.
- Voz e tom (pt-BR): humana, clara, acolhedora e direta — nunca jargão técnico, tom policialesco ou mensagens genéricas de sistema.
- Ativos de marca: emblema da águia da logo sobre `#A91825`; águias ilustradas nas telas de entrada, nas telas vazias e no Hall da Fama, e o Asa, a águia robô que dá rosto ao assistente (`static/arte/`); ícones PWA, `apple-touch-icon`, `favicon`, imagem Open Graph.

## Product Principles

1. Cuidado com pessoas acima de controle.
2. Automação propõe, liderança decide.
3. Utilidade imediata no celular e simbiose com o WhatsApp.
4. Confiança e privacidade por construção.
5. Comunidade configurável sem depender de código.

## Accessibility & Inclusion

- Meta WCAG 2.2 AA: contraste 4,5:1 no texto, 3:1 em bordas e controles, tema claro e escuro.
- Navegação integral por teclado, foco visível, rótulos explícitos.
- Sem dependência exclusiva de cor (ícone + texto em todo estado).
- Alvos de toque ≥ 44 × 44 px e respeito a movimento reduzido.
- **O que é conferido por teste:** a estrutura (títulos, rótulos, foco, menus) de Início, Perfil, Menu, Eventos, Hall da Fama, Draft, Aniversariantes, Emblemas e Administração. **O que falta:** auditar o contraste de todas as telas.
- Larguras de referência: 360, 390, 768, 1024 e 1440 px, nos temas claro e escuro.

---

## Mapa de telas

São 51. Quase todas são **modo Operate** (sistema, painel, formulário), dentro da Moldura: menu lateral no desktop, barra inferior no celular. As telas de entrada usam o cenário **Arena**; a estante e o mural do Hall da Fama, a cerimônia, a revelação do Draft e a festa de aniversário são cenas escuras próprias (ver [`DESIGN.md`](DESIGN.md) §1 e §9). Nunca aplicar ritmo ou estética de landing page dentro de fluxos operacionais.

"Quem abre" é o que vale de fábrica; a liderança pode mudar as permissões de cada papel, e o Master abre todas. O servidor confere sempre.

### Dia a dia

| Rota                   | Quem abre                         | O que faz                                                                                                                                                                                                                                                                                                                                     |
| ---------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/inicio`              | Todos                             | Resumo conforme o papel: próximo encontro, com a resposta à presença e à escala num toque, primeiros passos de quem acabou de chegar, com o emblema que cada um dá, obrigado a quem serviu, fotos novas, indicadores, pendências, responsabilidades e último aviso                                                                            |
| `/eventos`             | Todos                             | Agenda em lista, mês e semana, com filtro por tipo, aniversariantes, feriados nacionais e pontos facultativos no calendário. `?dia=AAAA-MM-DD` abre naquele dia                                                                                                                                                                               |
| `/eventos/[id]`        | Público do evento e quem gerencia | Resposta à presença e à escala, convite, categorias do PG, quem falta responder, chamada, check-in por QR Code (se ligado), Momentos, anexos, mapa e "Salvar na agenda"; depois de mudar ou cancelar, o recado para o grupo. Para quem lidera, em abas (Encontro, Escala, Respostas e Chamada), e na hora do encontro a chamada abre primeiro |
| `/eventos/novo`        | Líder, Conselheiro                | Criar evento com nome, começo e local, ou duplicar um existente. Tipo, público, repetição e o resto ficam em "Mais opções"                                                                                                                                                                                                                    |
| `/eventos/[id]/editar` | Líder, Conselheiro                | O mesmo formulário, para editar; na série, "só este" ou "este e os próximos"                                                                                                                                                                                                                                                                  |
| `/eventos/tipos`       | Líder, Conselheiro                | Tipos de evento                                                                                                                                                                                                                                                                                                                               |
| `/grupos`              | Líder, Conselheiro, Membro        | Subgrupos; criar é só do líder                                                                                                                                                                                                                                                                                                                |
| `/grupos/[id]`         | Líder, Conselheiro, Membro        | Integrantes; para quem cuida, edição, transferência e chegadas e saídas                                                                                                                                                                                                                                                                       |
| `/responsabilidades`   | Líder, Conselheiro, Membro        | Escala por encontro (quem cuida vê quem não pode), "Minhas", com "Posso" e "Não posso", e tipos de responsabilidade                                                                                                                                                                                                                           |
| `/tarefas`             | Líder, Conselheiro, Membro        | O que ficou combinado: abertas, concluídas e todas                                                                                                                                                                                                                                                                                            |
| `/comunicacao`         | Todos                             | Avisos, modelos prontos para o WhatsApp e preferências de notificação                                                                                                                                                                                                                                                                         |
| `/notificacoes`        | Todos                             | Caixa de notificações por tipo e alertas neste aparelho                                                                                                                                                                                                                                                                                       |
| `/draft`               | Líder, Conselheiro, Membro        | Times, com a revelação animada; Elenco, com a carta de cada um, a comparação e a avaliação; e Montar, com o equilíbrio ao vivo                                                                                                                                                                                                                |
| `/aniversariantes`     | Líder, Conselheiro, Membro        | A festa de hoje, com o bolo e as velas, e o mês em rostos; idade e contato só para quem vê dados sensíveis                                                                                                                                                                                                                                    |

### Hall da Fama

| Rota                              | Quem abre                  | O que faz                                                                                            |
| --------------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------- |
| `/hall-da-fama`                   | Líder, Conselheiro, Membro | Troféus (estante por ano e visão detalhada em 3D), o mural dos líderes e resultados do Eagles Awards |
| `/hall-da-fama/trofeus/novo`      | Líder, Conselheiro         | Cadastrar troféu                                                                                     |
| `/hall-da-fama/trofeus/[id]`      | Líder, Conselheiro         | Editar troféu                                                                                        |
| `/hall-da-fama/premiacoes`        | Líder, Conselheiro         | Edições do Eagles Awards                                                                             |
| `/hall-da-fama/premiacoes/[ano]`  | Líder, Conselheiro         | Categorias, indicados e vencedores de um ano; publicar os resultados                                 |
| `/hall-da-fama/premiacoes/audios` | Líder, Conselheiro         | Áudios e trilha da cerimônia                                                                         |
| `/hall-da-fama/cerimonia/[ano]`   | Líder, Conselheiro         | A cerimônia em tela cheia, fora da Moldura                                                           |

### Cuidar

| Rota                        | Quem abre                                    | O que faz                                                                                                                                                                                                                                                                                                                                      |
| --------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/pessoas`                  | Líder, Conselheiro                           | Lista, busca, cadastro rápido e convite                                                                                                                                                                                                                                                                                                        |
| `/pessoas/[id]`             | Quem pode ver a pessoa                       | Ficha: caminhada, Draft, subgrupo, frequência, emblemas, dados do cadastro, consentimentos, histórico e cargo                                                                                                                                                                                                                                  |
| `/pessoas/cadastros`        | Líder, Conselheiro                           | Pedidos de acesso, fichas para revisar, link da equipe, onde as pessoas moram e edições do Outside                                                                                                                                                                                                                                             |
| `/pessoas/cadastros/[id]`   | Líder, Conselheiro                           | Uma ficha recebida: possíveis duplicados, aprovar, juntar ou descartar                                                                                                                                                                                                                                                                         |
| `/frequencia`               | Líder, Conselheiro                           | "Vale procurar", com o visitante que voltou e quem parou de vir nos últimos 60 dias, e a frequência da equipe, por subgrupo e por mês                                                                                                                                                                                                          |
| `/emblemas`                 | Líder, Conselheiro                           | Os emblemas da equipe: os que o app entrega sozinho, os que a liderança entrega e os parados                                                                                                                                                                                                                                                   |
| `/emblemas/novo`            | Líder, Conselheiro                           | Criar um emblema, com o desenho à vista: nome, como se ganha, símbolo, forma e cor                                                                                                                                                                                                                                                             |
| `/emblemas/[id]`            | Líder, Conselheiro                           | Quem tem, com o dia e o motivo; entregar a várias pessoas, tirar uma entrega, parar de entregar ou apagar                                                                                                                                                                                                                                      |
| `/emblemas/[id]/editar`     | Líder, Conselheiro                           | O mesmo formulário, para mudar                                                                                                                                                                                                                                                                                                                 |
| `/financeiro`               | Todos menos o visitante                      | Painel; o membro vê só a própria contribuição e os próprios lançamentos                                                                                                                                                                                                                                                                        |
| `/financeiro/lancamentos`   | Todos menos o visitante                      | Lançamentos mês a mês, estorno, comprovante e resumo para o WhatsApp                                                                                                                                                                                                                                                                           |
| `/financeiro/contribuicoes` | Todos menos o visitante                      | Contribuição mensal; para quem vê tudo, a situação de cada pessoa                                                                                                                                                                                                                                                                              |
| `/financeiro/eventos`       | Líder, Conselheiro                           | Resultado de cada evento                                                                                                                                                                                                                                                                                                                       |
| `/financeiro/eventos/[id]`  | Líder, Conselheiro                           | O que entrou, o que saiu e o resultado de um evento                                                                                                                                                                                                                                                                                            |
| `/financeiro/aprovacoes`    | Líder, Conselheiro                           | Despesas esperando decisão                                                                                                                                                                                                                                                                                                                     |
| `/financeiro/ajustes`       | Líder                                        | Saldo inicial, contas, contribuição mensal, categorias e etapas da aprovação                                                                                                                                                                                                                                                                   |
| `/assistente`               | Todos menos o visitante, com a função ligada | A conversa com o Asa em tela cheia, escrita ou falada (ele ouve se o modelo do nosso servidor estiver ligado), com o cartão preenchido do que a pessoa pede (só o toque grava), e os atalhos: redigir aviso, resumir ata, análises e sugestões pendentes. Nas outras telas, a mesma conversa abre pelo botão do canto. O Master configura a IA |

### Administrar

| Rota         | Quem abre | O que faz                                                                                                                                                                                                            |
| ------------ | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/lideranca` | Líder     | Líderes, mandatos e sucessão                                                                                                                                                                                         |
| `/admin`     | Líder     | Contas, funcionalidades, jornada, cadastro, papéis e permissões, integrações (só o Master) e auditoria. `?aba=contas&pessoa=<id>` abre o painel daquela pessoa, e `&filtro=pediu_senha` mostra quem pediu senha nova |

### Conta

| Rota             | Quem abre | O que faz                                                                                                                                                                                                                              |
| ---------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/perfil`        | Todos     | Cartão de jogador com até três emblemas, foto que a pessoa enquadra, dados, atributos do Draft, "Minha frequência", "Onde você serviu", os emblemas dela e consentimentos. O visitante vê a senha, os aparelhos e quando o perfil abre |
| `/conta/sessoes` | Todos     | Aparelhos conectados, com o último uso: desconectar um ou todos os outros                                                                                                                                                              |
| `/conta/senha`   | Todos     | Trocar a senha ou criar a própria depois de uma provisória; um guia marca o que a senha já cumpre                                                                                                                                      |
| `/menu`          | Todos     | "Menu" da barra inferior do celular: grade de módulos, visitados há pouco, conta, tour guiado (o que cada botão faz, só do que o papel abre), instalar o app, aparência e sair                                                         |

### Sem sessão (cenário Arena)

| Rota                  | O que faz                                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/`                   | Leva para `/inicio` ou `/entrar`                                                                                                                 |
| `/entrar`             | Entrar com e-mail ou telefone e senha                                                                                                            |
| `/convite/[token]`    | Aceitar o convite de uso único e criar a senha                                                                                                   |
| `/cadastro/[token]`   | Cadastro pelo link da equipe, em três partes (uma para quem tem 16 ou 17 anos), com a carta de jogador se completando e o aviso de quem vê o quê |
| `/esqueci-senha`      | Pedir o link de nova senha, com o e-mail ou o telefone de entrar                                                                                 |
| `/resetar-senha`      | Criar a nova senha pelo link                                                                                                                     |
| `/solicitar-cadastro` | Pedir acesso (maiores de 18): nome, e-mail e WhatsApp (opcional). Líderes e conselheiros respondem                                               |

### Fora do app

`docs/site/00-descoberta-e-arquitetura.html` é uma cópia da versão 0.1 do documento de arquitetura (18/08/2026), com um aviso de que está desatualizada. Vale o arquivo `.md`.

### Não existem (por escopo deliberado)

- **Landing, marketing ou preço:** o app é ferramenta interna; não há página de vendas, hero com gradientes ou texto de marketing.
- **Vitrine pública:** o Hall da Fama e os Momentos são só para quem é da equipe e tem acesso. Nada disso abre sem entrar na conta.
- **Ranking de presença, pontos ou níveis:** o destaque do Eagles Awards é escolhido por pessoas, uma vez por ano. Os emblemas dizem o que cada um fez, sem pontuação, comparação nem "falta pouco", e só a própria pessoa e quem já pode abrir a ficha dela veem.

---

## Orçamento de peso (RNF)

- JS de entrada < 100 KB comprimido, conferido no CI (`deploy/peso-inicial.mjs`).
- Nas telas de operação, só CSS transitions, `@starting-style` e WAAPI (`transform`/`opacity`), sem biblioteca de animação.
- Three.js e GSAP existem só no Hall da Fama e na cerimônia e ficam fora do JS de entrada.
- Depois de abrir, o service worker guarda o app inteiro em segundo plano: cerca de 3,8 MB no aparelho, ou 1,3 MB pela rede (medido em 28/12/2026). A versão anterior fica junto até a publicação seguinte, para quem está com o app aberto nela. As artes grandes ficam de fora.
- Orçamento de frame ≤ 8 ms (120 Hz) nas telas de operação: zero `setState` por `pointermove`/`scroll`, nada de `will-change` espalhado, `blur()` animado abaixo de 20 px.
