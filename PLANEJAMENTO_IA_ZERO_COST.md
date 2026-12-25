# Planejamento de IA do Eagles App: custo zero por uso

- **Versão:** 2.1 (24/12/2026), com as ações na conversa. A 1.0, de 23/12/2026, está no histórico do Git (`793dca0`).
- **Situação:** a fase 1 e as ações na conversa, da fase 2, estão prontas no código. Falta publicar e ligar o modelo na VPS (§13).
- **Módulo:** M10, o assistente, que se chama **Asa**
- **Decisões técnicas e medidas:** [`2026-12-23-ia-local-design.md`](docs/superpowers/specs/2026-12-23-ia-local-design.md) e, para as ações na conversa, [`2026-12-24-asa-acoes-design.md`](docs/superpowers/specs/2026-12-24-asa-acoes-design.md)

O Asa, assistente do app, abre em qualquer tela, responde na hora o que é dado da equipe, deixa pronto o que a pessoa pede e conversa com um modelo que roda na nossa VPS. Nada é cobrado por uso e, com o modelo local, nenhuma pergunta sai do servidor.

## Sumário

1. [O que a equipe ganha](#1-o-que-a-equipe-ganha)
2. [Onde estamos](#2-onde-estamos)
3. [O que mudou da versão 1.0](#3-o-que-mudou-da-versão-10)
4. [Quanto custa](#4-quanto-custa)
5. [Como funciona](#5-como-funciona)
6. [O assistente em todas as telas](#6-o-assistente-em-todas-as-telas)
7. [O modelo no servidor](#7-o-modelo-no-servidor)
8. [O n8n](#8-o-n8n)
9. [Segurança e LGPD](#9-segurança-e-lgpd)
10. [Como acompanhar](#10-como-acompanhar)
11. [Riscos](#11-riscos)
12. [Próximas fases](#12-próximas-fases)
13. [Como ligar](#13-como-ligar)
14. [Teste de aceitação](#14-teste-de-aceitação)

---

## 1. O que a equipe ganha

- **Perguntar sem sair da tela.** Um botão no canto abre a conversa por cima do que a pessoa está vendo.
- **Pedir com as próprias palavras.** "Confirma que eu vou" ou "cria uma tarefa para sábado: comprar pão" abre um cartão preenchido, e só o toque da pessoa grava.
- **Número certo.** Agenda, feriados, escala, quem vai, tarefas, frequência, aniversários e financeiro saem do próprio app, com o mesmo cálculo das telas. O modelo não faz conta.
- **Conversa sobre a Bíblia e outros assuntos**, e textos prontos para revisar: aviso, convite e resumo de ata.
- **Nenhuma cobrança por uso** e nenhuma chave de fora para renovar.

Continua valendo o princípio do escopo original: a IA sugere, a pessoa revisa, o sistema executa.

## 2. Onde estamos

| Fase                                           | Situação                                                                 |
| ---------------------------------------------- | ------------------------------------------------------------------------ |
| 1. Assistente em todas as telas e modelo local | Pronta no código; falta publicar e ligar                                 |
| 2. Agir com confirmação                        | Pronta no código, menos o modelo entender o pedido, que é proposta (§12) |
| 3. Conhecer os documentos da equipe            | Proposta (§12)                                                           |
| 4. Ajustar com o uso                           | Depende de medir na VPS (§12)                                            |

## 3. O que mudou da versão 1.0

A 1.0 foi conferida com o código e com medições. O objetivo ficou; estes pontos mudaram.

### O rumo

| Na 1.0                                                            | Agora                                                                             | Por quê                                                                                                                               |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| O modelo responde tudo, inclusive "qual o próximo PG?"            | O banco responde o que é dado da equipe; o modelo fica com a conversa e os textos | É na hora, o número é o da tela e funciona com o modelo desligado                                                                     |
| `qwen2.5:3b`, "suficiente para 90% das perguntas"                 | Gemma 4 E4B, ou E2B se a memória for pouca                                        | Testado em português, o `qwen2.5:3b` errou quase todas as perguntas sobre a equipe e a Bíblia                                         |
| O n8n recebe a pergunta com o acesso da pessoa e consulta a API   | O n8n vigia o app e avisa quando algo cai (§8)                                    | Fora do app não há a troca de nomes por código nem o registro de uso, e o acesso da pessoa circularia por outro sistema               |
| pgvector para a memória e os documentos                           | Busca de texto em português do próprio Postgres, quando houver documentos (§12)   | A imagem do banco (`postgres:16-alpine`) não traz o pgvector, e um segundo modelo só para indexar disputaria a memória com o primeiro |
| Cache de respostas e roteador entre dois modelos                  | Nenhum dos dois                                                                   | O que se repete é pergunta de dados, e essa o banco já responde. Dois modelos dobrariam a memória                                     |
| Contexto da tela escrito nas instruções, com o título do encontro | A pergunta curta ("quem vai?") é do encontro aberto, sem o título nas instruções  | Quem cria um encontro poderia pôr ordens ao modelo no título                                                                          |

### O que não funcionaria como estava escrito

- **`IA_BASE_URL=http://localhost:11434`:** dentro do container da API, `localhost` é ela mesma. O certo é `http://ollama:11434`, que já vem como padrão.
- **As variáveis de IA não chegavam à API:** o `docker-compose.yml` de produção não as repassava. Agora repassa.
- **Uma rede separada para o Ollama e o n8n:** a API não faz parte dela, e um não acharia o outro.
- **Reserva de placa de vídeo NVIDIA:** sem uma placa, o container nem sobe. O modelo escolhido roda no processador.
- **Um segundo n8n com `N8N_BASIC_AUTH_*`:** a VPS já tem o n8n, e ele [deixou de aceitar esse login na versão 1.0](https://docs.n8n.io/1-0-preview/).
- **O exemplo do popup** mandava a última mensagem duas vezes e guardava a conversa num lugar diferente do da tela do Assistente. Agora é a mesma conversa nos dois.
- **"Resumo de ata em tarefas" e "Convite inteligente":** já existiam no app, com revisão antes de salvar.

### O que estava errado no assistente e foi corrigido

- Aviso, ata e convite mandavam o texto inteiro ao provedor de IA, com nomes (também de menores), contatos e endereço.
- O Ollama cortava calado a conversa longa e respondia sobre um pedaço dela.
- O saldo e a escala do motor antigo não batiam com os das telas.
- O nome de um menor que já saiu da equipe ainda aparecia em encontros antigos.

## 4. Quanto custa

| Item                     | Custo por uso                                                                                                                                                                                                                 |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Perguntas sobre a equipe | Nenhum: é o banco que já existe                                                                                                                                                                                               |
| Conversa e textos        | Nenhum: Ollama e [Gemma 4, de licença Apache 2.0](https://opensource.googleblog.com/2026/03/gemma-4-expanding-the-gemmaverse-with-apache-20.html), na mesma VPS                                                               |
| Vigia                    | Nenhum: roda no n8n que você já tem                                                                                                                                                                                           |
| O que pode virar custo   | Memória. O modelo recomendado pede uma VPS com 12 GB; o leve, 8 GB. Não sabemos quanto a atual tem: a tela **Configurar IA** mostra. Se faltar, dá para ficar sem modelo, e as perguntas sobre a equipe continuam respondidas |

## 5. Como funciona

```text
        A pessoa pergunta, em qualquer tela
                       │
                       ▼
             API do Eagles App ── confere a permissão e o limite do dia
                       │
   1. É pedido de socorro?         → telefones de ajuda, na hora
   2. É só uma passagem bíblica?   → confere se existe e abre para ler
   3. "Oi, Asa", "o que você faz?" → se apresenta, com um texto pronto
   4. É um pedido?                 → um cartão preenchido; só o toque grava
   5. É sobre a equipe?            → o banco responde, com o número das telas
   6. O resto                      → o modelo, com códigos no lugar dos nomes
                       │
                       ▼
        Ollama, na mesma VPS, sem porta aberta

  n8n ── a cada 5 minutos ──▶ /api/health?ia=1 ── caiu ou voltou ──▶ e-mail
```

- **Só o que a pessoa já vê.** Cada resposta do banco usa a permissão de quem pergunta. Sem permissão, a resposta diz isso.
- **O pedido vira um cartão.** Quem entende o pedido é o app, sem modelo, e o cartão usa as rotas e as permissões das telas. Os campos podem ser corrigidos antes do toque. O que o Asa ainda não faz, ele diz, e abre a tela certa.
- **O modelo recebe pouco.** Só os dados dos assuntos que a pergunta cita, com códigos no lugar dos nomes. "O que a Bíblia diz sobre ansiedade?" não leva dado nenhum da equipe.
- **A resposta aparece enquanto é escrita**, e dá para parar. Uma pergunta por vez: quem espera vê quantas pessoas há na frente.
- **Se o modelo cair,** as perguntas sobre a equipe e os pedidos continuam, e aviso, convite e ata saem com o texto pronto do app. Só a conversa aberta mostra o erro, com "Tentar de novo".

## 6. O assistente em todas as telas

- **Tem nome.** Ele se chama Asa: atende quando chamam ("Asa, quem está na escala?"), diz o que sabe fazer e que é um programa, não uma pessoa. O nome fica num lugar só do código (`src/lib/shared/assistente.ts`). Pergunta sobre o rei Asa continua sendo da Bíblia, e o modelo recebe onde está a história dele.
- **Tem rosto, e se mexe.** É uma águia robô: inteira na boas-vindas, onde pisca, e no cartão gravado, onde faz um joinha. No botão do canto, no menu e na conversa aparece só o rosto, e o bico mexe enquanto a resposta é escrita. O rosto pesa 11 KB e vai na instalação do app.
- **Ouve.** Dá para falar em vez de escrever: o microfone passa a voz para texto, e a pessoa confere antes de enviar. Quem ouve é sempre um modelo do nosso servidor (§7), e nada fica guardado.
- **Quem vê o botão:** quem pode usar o assistente (`ai.use_basic`), com a funcionalidade ligada. Ele some na tela do próprio Asa e durante o tour.
- **No celular,** a conversa sobe como folha. **No computador,** abre no canto, e a tela continua à vista. Fecha com Esc, no X ou tocando fora.
- **A conversa continua** ao trocar de tela e na tela cheia. Some ao recarregar ou sair da conta: o app não guarda o texto em lugar nenhum.
- **As sugestões são da tela aberta,** com perguntas e pedidos. Na página de um encontro, "quem vai?" é daquele encontro.
- **Não pesa na abertura do app:** a conversa só é baixada quando alguém toca no botão.

## 7. O modelo no servidor

| Modelo                            | Memória da VPS | Para baixar | Nas 14 perguntas sobre fatos da Bíblia               | Resposta        |
| --------------------------------- | -------------- | ----------- | ---------------------------------------------------- | --------------- |
| `gemma4:e4b-it-qat` (recomendado) | 12 GB          | 6,1 GB      | Acertou as 14, com um detalhe errado ou confuso em 2 | 4 a 16 segundos |
| `gemma4:e2b-it-qat` (mais leve)   | 8 GB           | 4,3 GB      | Errou 3 e respondeu 3 pela metade                    | 2 a 9 segundos  |

Medido num computador com 4 processadores e sem placa de vídeo. **Não foi medido na VPS** nem em processador ARM: o botão **Testar**, em Configurar IA, mede lá.

- **Tudo pela tela.** Em Asa → Configurar IA, o Master vê a máquina, baixa o modelo, testa e salva.
- **Isolado.** Rede só dele e da API, sem porta aberta, sem caminho até o banco e sem privilégios. Se faltar memória na VPS, ele cai antes da API e do banco.
- **Só modelo que roda aqui.** Os modelos da nuvem do Ollama são recusados.
- **Os dois ouvem.** Em 125 segundos de fala real em português do Brasil, o recomendado errou 2,0% das palavras e levou 0,64 segundo por segundo de fala; o mais leve, 2,4% e 0,34. Os números são das versões montadas no laboratório: a tela Configurar IA diz se a que foi baixada na VPS ouve.

O modelo erra. Por isso número, data e passagem bíblica são sempre do app, e o texto dele é rascunho para revisar.

## 8. O n8n

O fluxo [`deploy/n8n/vigia.json`](deploy/n8n/vigia.json) está pronto para importar. A cada 5 minutos ele confere a API, o banco e o modelo, e manda um e-mail quando algo cai e outro quando volta. Usa só o endereço público de saúde, sem senha e sem dado da equipe.

O n8n também já pode mandar o WhatsApp do app: em Administração → Integrações, a opção "Webhook HTTP genérico" entrega cada mensagem a um fluxo dele.

Os fluxos da versão 1.0:

| Fluxo da 1.0          | Situação                                                                                                                      |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Agente de Atendimento | Não vai para o n8n. O app responde, com a permissão de quem pergunta                                                          |
| Resumo de ata         | Já existe no app: a ata vira tarefas depois da revisão                                                                        |
| Convite inteligente   | Já existe no app, ao criar o encontro e na página dele                                                                        |
| Alerta de afastamento | Está na rotina do próprio app, que já sabe quem sumiu e quem pode ver isso (§12, fase 2)                                      |
| Aprovação de despesa  | O fluxo de aprovação já existe. Um palpite do modelo sobre dinheiro não ajuda quem decide: os limites por valor já são regras |

## 9. Segurança e LGPD

- **Nomes viram código** (`[P1]`, `[P2]`) antes de chegar ao modelo, no chat, no aviso, na ata e no convite. Telefone, e-mail, CPF e link também. O endereço do encontro não vai.
- **Menor continua como código até para quem pergunta** (ADR 0003).
- **O texto da conversa não é gravado** no servidor nem no aparelho. O registro de uso guarda só o assunto ou o tipo do pedido. Conferimos que ele também não fica no log nem no disco do Ollama.
- **Nada é feito sozinho.** Tarefa de ata, divisão de grupo e aviso só saem depois que alguém confirma. O que o Asa preenche também: escrever "sim" não grava, só o toque no botão do cartão. Nome de menor não vai na resposta do servidor: quem o mostra é a lista de pessoas do app, para quem já pode vê-lo.
- **O que não dá para garantir:** o nome de alguém que não está no app, digitado no meio de um texto, não é reconhecido e vai como está. Com o modelo local, ele não sai da VPS; com um serviço de fora, sairia.

## 10. Como acompanhar

| O quê                       | Onde                                                                            |
| --------------------------- | ------------------------------------------------------------------------------- |
| O app ou o modelo caiu      | E-mail do vigia                                                                 |
| Tempo e memória do modelo   | Asa → Configurar IA → **Testar**                                                |
| Memória e processador       | Painel do Easypanel, container `ollama`                                         |
| Quantas perguntas, por quem | Tabela `ai_interaction_log`: assunto e provedor, sem o texto. Ainda não há tela |

## 11. Riscos

| Risco                                  | O que já foi feito                                                                                                           |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Faltar memória na VPS                  | Limite por container, o Ollama cai primeiro, e a tela diz o que fazer                                                        |
| O modelo inventar                      | Números e datas vêm do banco; passagem que não existe é apontada; código inventado descarta o texto                          |
| O modelo dizer que gravou algo         | Aconteceu nos testes. O pedido que o app conhece não chega ao modelo, e para o resto as instruções dizem que ele só conversa |
| Várias pessoas ao mesmo tempo          | Fila com aviso de quantas há na frente, e 30 mensagens por pessoa por dia. Pedido de socorro passa mesmo depois do limite    |
| Ficar lento na VPS                     | Modelo mais leve, ou nenhum: as perguntas sobre a equipe não dependem dele                                                   |
| O Easypanel não ler `COMPOSE_PROFILES` | Não foi possível conferir. O `DEPLOY.md` §2.9 traz o comando para ligar pela SSH                                             |
| A VPS inteira parar                    | O n8n está nela e para junto. Só um monitor de fora avisa ([`docs/07`](docs/07-roadmap-proximas-ondas.md), C3)               |

## 12. Próximas fases

Da fase 2, as ações na conversa e o aviso de acompanhamento estão prontos. O resto são propostas, e nenhuma começou. O tamanho é de esforço, não de prazo.

### Fase 2: agir com confirmação

- **Aviso de acompanhamento** (feito em 24/12/2026): o visitante que veio a 3 encontros em 60 dias e quem completou 60 dias sem vir viram um aviso por dia para quem vê a frequência, sem nomes, pela rotina do próprio app. Os nomes ficam em Frequência, "Vale procurar". O Asa, em "quem está sumido?", segue a mesma regra.
- **Ações na conversa** (feito em 24/12/2026): "cria uma tarefa para sábado" ou "confirma que eu vou" mostram um cartão preenchido, e só o toque grava, pelas rotas e permissões das telas. Cada pessoa responde aos encontros e à escala e conclui tarefas; quem cuida também cria tarefa, põe gente na escala e marca encontro.
- **Entender o pedido com o modelo** (médio): o app reconhece os jeitos de falar mais comuns; o que ele não reconhece vai para a conversa. O modelo entenderia mais, e o cartão continuaria igual. Depende de medir a velocidade na VPS.

### Fase 3: conhecer os documentos da equipe

- **Perguntar sobre atas, manuais e estatuto** (grande): guardar os documentos no app, com quem pode ver cada um, e achar o trecho com a busca em português do Postgres. A resposta mostra de onde saiu.
- **Texto da Bíblia dentro do app** (médio): hoje a passagem abre no site da Bíblia. Depende de escolher uma tradução cuja licença permita.

Guardar o histórico das conversas ficou de fora: o texto pode ter pedido de oração e desabafo.

### Fase 4: ajustar com o uso

- **Medir na VPS** (pequeno): tempo e memória de verdade, e decidir entre o recomendado e o leve.
- **Tela de uso para o Master** (pequeno): quantas perguntas, de que assunto e quantas ficaram sem resposta.

## 13. Como ligar

O passo a passo está no [`DEPLOY.md`](DEPLOY.md): §2.9 para o modelo e §2.10 para o vigia. Em resumo:

1. Publicar a API e depois o app.
2. Em Configurar IA, ver a memória da VPS e escolher o modelo.
3. No Easypanel, escrever `COMPOSE_PROFILES=ia` e fazer o deploy.
4. De volta à tela: baixar, testar e salvar.
5. No n8n, importar o vigia, escolher a conta de e-mail e ativar.

Sem os passos 2 a 4, o assistente já funciona em todas as telas para as perguntas sobre a equipe.

## 14. Teste de aceitação

As perguntas do Anexo D da versão 1.0 e, no fim, as da fase 2. "Testado" quer dizer com teste automático; na VPS, falta conferir depois de publicar.

| Pergunta                                  | Resposta                                                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| O botão aparece em todas as telas?        | Sim, para quem pode usar o assistente (testado no navegador)                                            |
| O painel abre e fecha?                    | Sim, com o dedo, o mouse e o teclado (testado no navegador)                                             |
| "Qual é o próximo PG?" traz dado real?    | Sim, do banco, mesmo sem modelo (testado)                                                               |
| "Qual o meu saldo?" respeita a permissão? | Sim: o membro vê só a própria contribuição (testado)                                                    |
| Se o Ollama cair, o app continua?         | Sim (testado): as perguntas sobre a equipe e os textos prontos continuam; a conversa aberta avisa       |
| Menores vão como código?                  | Sim, e os adultos também (testado)                                                                      |
| O n8n consulta a API?                     | Só a saúde dela, de propósito (testado no n8n 1.60.1 e no 3.7.5, com quedas simuladas)                  |
| Um pedido grava alguma coisa sozinho?     | Não: só o toque no botão do cartão grava (testado no navegador)                                         |
| Um pedido respeita a permissão?           | Sim: quem não pode ouve com quem é, e a rota confere de novo na hora de gravar (testado)                |
| Ele diz que fez o que não fez?            | O que o app conhece, não (testado). O modelo pode errar; nas frases medidas com a regra nova, não disse |
