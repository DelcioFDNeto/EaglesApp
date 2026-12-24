# Chat com IA no Assistente — desenho

- **Data:** 07/12/2026
- **Situação:** implementado. Refeito em 23 e 24/12/2026 ([desenho](2026-12-23-ia-local-design.md)): o banco responde o que é da equipe, a resposta aparece enquanto é escrita, a conversa abre em todas as telas e o modelo pode ser o do nosso servidor. O motor antigo (`perguntas.ts`) saiu
- **Pedido:** "fazer um rework no assistente de IA onde teremos um chat com a LLM porém com contexto voltado ao sistema e a bíblia no geral e ao banco de dados, e tornando suas configurações e funções envolvendo ele mais acessíveis e intuitivas para todos os usuários"

## 1. Intenção

Hoje o Assistente é um conjunto de ferramentas separadas em abas (pergunta, redigir aviso, resumir ata, análises, sugestões), e só o Master configura a IA, numa aba de Administração que ninguém mais vê. A equipe quer um **chat** que qualquer pessoa com acesso ao Assistente use no dia a dia. O chat é especialista no app e na Bíblia, responde também sobre outros assuntos e conhece os dados da equipe que a pessoa já vê nas telas. As funções e a configuração ficam fáceis de achar.

## 2. Objetivos, não objetivos e antiobjetivos

**Objetivos**

- Chat em `/assistente` para quem tem `ai.use_basic` (membro, conselheiro, líder; o Master tem tudo).
- O chat é especialista no app e na Bíblia e responde a qualquer outro assunto.
- Ele responde com os dados da equipe que a pessoa pode ver, com as regras de privacidade de hoje.
- Ele funciona com qualquer um dos 8 provedores de hoje.
- As funções de hoje viram atalhos dentro do chat.
- A configuração vira uma tela guiada para o Master dentro do Assistente.

**Não objetivos** (fora deste projeto)

- O guia escrito do app que entraria em toda mensagem (o "contexto fixo"). A pessoa que pediu o tirou do escopo.
- Ferramentas (tool use) e provedor único (caminho B, recusado).
- Conversas guardadas no servidor, histórico de conversas antigas, resposta aparecendo aos poucos (streaming), Markdown rico, anexos e voz.
- Mudar quem pode usar a IA (as permissões `ai.*` ficam como estão).

**Antiobjetivos** (o que faria o projeto falhar mesmo funcionando)

- Mandar ao provedor o nome ou o contato de alguém sem trocar por código, dados que a pessoa não vê nas telas, ou dados de menor sem o consentimento de uso de IA (ADR 0003).
- Gravar no servidor o texto das conversas.
- Mandar os dados de todos os assuntos a cada mensagem (o custo cresce sem necessidade).

## 3. Restrições

- **Privacidade:** o mesmo RBAC das telas e a troca de pessoas por `[P1]`, `[P2]`… (`Pseudonimos` em `src/lib/server/ia/perguntas.ts`). O menor aparece como "participante" e, sem consentimento `uso_ia`, nem entra.
- **Liga-desliga:** a chave da equipe `ia_assistente` continua obrigatória (RN-29).
- **Rotas:** a rota nova confere a permissão com `can(...)`, como exige `tests/unit/rotas-declaram-permissao.test.ts`.
- **Limite:** 30 mensagens por pessoa por dia, contadas no `ai_interaction_log` com `kind = 'pergunta'`, como a pergunta de hoje. O registro guarda só os assuntos e os tokens, nunca o texto.
- **Provedores:** as chamadas passam por `gerarRespostaLlm` (`src/lib/server/ia/provedor.ts`), que já atende os 8 provedores e nunca lança exceção.
- **Configuração:** salvar a configuração de IA continua exclusivo do Master (`settings.manage` + `ehMaster`). A chave de API continua cifrada e nunca volta ao navegador.

## 4. Caminhos considerados

- **A) Manter todos os provedores (escolhido pela pessoa que pediu).** A cada mensagem, o app decide o que buscar no banco (os assuntos da mensagem) e qualquer provedor responde. Funciona com o que já está configurado. Perguntas que cruzam vários assuntos ou pedem consultas em sequência ficam mais limitadas.
- **B) Só Claude, com ferramentas.** O modelo decide o que consultar. Responde melhor a perguntas em várias etapas, mas exige uma chave da Anthropic e tira os outros provedores. Recusado.
- **Ferramentas em todos os provedores.** Seriam vários formatos diferentes para escrever e testar. Descartado antes de propor.

## 5. O que a pessoa vê

### 5.1 Chat (`/assistente`)

- **Conversa vazia:** a águia do app, uma saudação curta e sugestões de pergunta. As sugestões dependem do que a pessoa pode ver: por exemplo "Quais são os próximos eventos?", "Quando eu sirvo na escala?" e "O que a Bíblia diz sobre ansiedade?".
- **Lista de mensagens** (da pessoa e do assistente), o campo de mensagem com o botão de enviar, e "Nova conversa", que apaga a conversa.
- **Enquanto espera:** um indicador de "pensando". A resposta chega inteira.
- **Avisos dentro da resposta:**
  - quando um assunto ficou de fora por falta de permissão;
  - quando o provedor externo falhou e a resposta veio direto dos dados;
  - "Restam N mensagens hoje", quando faltarem 5 ou menos.
- **A conversa fica só na memória do app:** sobrevive à troca de tela, mas some ao recarregar a página ou ao sair da conta. Nada vai para o armazenamento do aparelho nem para o servidor.
- **IA desligada ou sem provedor:**
  - com a chave desligada, o chat avisa e diz quem pode ligar: a liderança, em Administração, e o Master, em Configurar IA. A tela sabe o estado da chave e se a pessoa é o Master por `/api/ia/status`, que já devolve os dois;
  - sem provedor externo, o chat continua respondendo sobre os dados da equipe com a resposta automática de hoje. Para a Bíblia e outros assuntos, avisa que é preciso um provedor de IA.

### 5.2 Atalhos (as funções de hoje)

- **Onde ficam:** uma fileira de atalhos acima do campo de mensagem, conforme a permissão:
  - **Redigir aviso** e **Resumir ata** para `ai.use_basic`;
  - **Análises** (sinais de atenção, divisão de grupos e resumo financeiro, cada uma com a permissão de hoje);
  - **Sugestões pendentes**, para quem vê as análises.
- **Como funcionam:** cada atalho abre o formulário de hoje numa folha (Folha). O resultado entra na conversa como uma resposta com ações.
  - **Aviso:** versão do app e versão do WhatsApp, com "Copiar".
  - **Ata:** resumo e as tarefas encontradas, que só são criadas depois de "Confirmar" (o fluxo de `TarefasDaAta`).
  - **Análise:** "proposta criada como pendente" e a lista para decidir.
  - **Sugestões pendentes:** cada uma com Aprovar e Recusar.
- Nada é gravado sem a confirmação de hoje. As rotas de hoje (`/api/ia/redigir`, `/api/ia/analisar` e `/api/ia/sugestoes/[id]/decidir`) não mudam.
- O resultado de um atalho entra no histórico como resposta do assistente, em texto. A pessoa pode pedir ajustes por mensagem, como "deixa mais curto".

### 5.3 Configurar IA (só o Master)

- **Onde fica:** um botão "Configurar IA" no Assistente, visível só para o Master, que abre uma folha guiada.
  1. **Ligar o assistente:** a chave `ia_assistente`, pela rota de flags de hoje.
  2. **Escolher o provedor:** um cartão por provedor, com nome e uma linha de descrição (o `CATALOGO_PROVEDORES_IA` de hoje). "Sem IA externa" é a opção que não manda nada para fora.
  3. **Campos só do provedor escolhido:**
     - a chave, mostrada mascarada quando já existe;
     - o modelo, com "Buscar modelos" (rota `modelos` de hoje);
     - a URL, só para Ollama e OpenAI-compatível.
     - Esforço e tempo limite ficam fechados em "Avançado".
  4. **"Testar conexão"** (rota `testar` de hoje) e **"Salvar"**.
- **Administração > Integrações:** a seção de IA sai e dá lugar a um link para o Assistente. O resto das integrações, como o WhatsApp, não muda.

## 6. Como cada mensagem é respondida

Nova rota `POST /api/ia/conversa`, que substitui `POST /api/ia/perguntar`.

1. **Entrada:** `{ conversa, mensagens: [{ papel: 'pessoa' | 'assistente', texto }] }`.
   - `conversa` é um identificador aleatório que a tela cria a cada "Nova conversa" (veja o passo 5).
   - A tela manda só as últimas 12 mensagens. A última é a mensagem nova da pessoa, com 3 a 500 caracteres.
   - Cada mensagem anterior é aceita com até 20.000 caracteres. No texto enviado ao provedor, entra com no máximo 3.000, cortada com "…". Assim uma resposta longa, como uma agenda inteira, não trava a conversa.
   - O histórico vem da tela e conta como texto da pessoa: não dá acesso a nada e passa pela mesma limpeza.
2. **Portões, como hoje:**
   - autenticação;
   - a chave `ia_assistente` (403 com a mensagem de hoje);
   - `ai.use_basic` (403);
   - o limite diário (429 com "Volte amanhã"). Toda mensagem conta, inclusive a respondida sem provedor, como hoje.
3. **Assuntos:** `classificarPergunta` sobre a mensagem nova junto com a mensagem anterior da pessoa, para continuações como "e na semana que vem?".
4. **Dados:**
   - **com assunto:** `coletarContexto` com o RBAC de quem pergunta, como hoje;
   - **sem assunto:** nenhum dado da equipe vai ao provedor. Isso muda o caminho de hoje, que mandava todos os assuntos.
5. **Troca de nomes no texto da conversa.** Hoje a pergunta vai ao provedor como foi digitada. No chat, todo texto é limpo antes de sair.
   - **Códigos fixos durante a conversa:** antes de tudo, o servidor registra a equipe inteira no `Pseudonimos` (`conhecer`), numa ordem embaralhada pelo identificador `conversa`. Assim `[P7]` é a mesma pessoa em todas as mensagens da conversa, e outra pessoa numa conversa nova. Sem isso, o "participante P7" de uma resposta anterior poderia apontar para outra pessoa na mensagem seguinte.
   - **Limpeza:** `limparTexto` troca os nomes em todas as mensagens, as anteriores e a nova. O nome que uma resposta trouxe volta ao provedor como código.
   - **Nome de menor também vira código.** Hoje `limparTexto` deixa passar o nome de menor (`tests/unit/onda4.test.ts`: "menor não entra na lista de nomes"). Isso contraria o ADR 0003 ("nunca nome"), e no chat as pessoas digitam nomes à vontade. A regra muda em todos os usos, inclusive nos títulos de tarefa. Na resposta, o menor continua aparecendo como "participante Pn".
   - **Só volta o que saiu:** `revelar` troca apenas os códigos enviados nesta mensagem. Um código inventado pelo modelo fica como está, em vez de virar o nome de alguém.
   - **Marcações neutralizadas:** o texto das mensagens não consegue abrir nem fechar os blocos `<conversa>` e `<contexto>`.
6. **Chamada:** uma só, por `gerarRespostaLlm`, com:
   - `system` = as instruções do chat (seção 7);
   - `user` = a conversa anterior num bloco `<conversa>` (linhas "Pessoa:" e "Assistente:"), o bloco `<contexto>` quando houver dados, e a mensagem nova.
   - O histórico não usa o formato de mensagens de cada provedor, então funciona igual nos 8.
7. **Volta:** `revelar` troca os códigos pelos nomes. A resposta traz `{ resposta, topicos, semPermissao, provedor, aviso?, restantes }`.
8. **Sem provedor ou com falha:**
   - com assunto, vale a resposta automática de hoje (`responderDeterministico`), com o aviso de hoje quando o provedor falhou;
   - sem assunto, vale o texto `AJUDA` de hoje e a frase de que Bíblia e outros assuntos precisam de um provedor de IA.
9. **Registro:** `ai_interaction_log` com `kind = 'pergunta'`, os assuntos e os tokens, como hoje. O texto nunca é gravado.

## 7. Instruções do chat (o "especialista")

Elas substituem `INSTRUCOES` no chat. `perguntarAoLlm` sai junto com a rota antiga.

- Você é o assistente do app dos Eagles, um grupo de jovens de uma igreja, especialista no app e na Bíblia. Responde também a outros assuntos.
- Responde em português do Brasil, com respostas curtas, listas simples com hífen e sem tabelas.
- **Dados da equipe:**
  - só os do bloco `<contexto>`;
  - assunto marcado como `sem_permissao`: diz que a pessoa não tem acesso;
  - sem o dado: diz que não tem a informação e indica a tela do app que mostra isso.
- **Pessoas:** escreve os códigos `[P3]` como vieram e nunca inventa nomes.
- **Bíblia:**
  - dá a referência (livro capítulo:versículo);
  - não inventa versículos;
  - quando não tem certeza do texto exato, diz que é uma paráfrase.
- **Sempre:** não inventa números, datas nem conclusões, e não faz juízo sobre a vida espiritual de ninguém.
- **Datas:** no fuso de Brasília.
- **O app:** as telas que a pessoa pode abrir, com a descrição curta do menu (`itensNavegacao` em `src/lib/navegacao.ts`, com as permissões dela). São umas 10 linhas, geradas do menu, e não um guia escrito.

## 8. O que sai

- `POST /api/ia/perguntar`, `perguntarAoLlm` e o componente `PerguntaAssistente.svelte`.
- As abas do Assistente, que viram o chat com atalhos.
- A seção de IA de `IntegracoesMaster.svelte`, que vira um link.
- Os testes da rota antiga (`tests/integration/api-ia-perguntar-llm.test.ts`) passam para a rota nova. O E2E `tests/e2e/03-admin-lgpd-assistente.spec.ts`, que hoje clica em "Perguntar", passa a usar o chat.

## 9. Decisões

**Da pessoa que pediu**

- Caminho A: todos os provedores, e o app decide o que buscar.
- Especialista no app e na Bíblia, respondendo também a outros assuntos, sem o contexto fixo.
- As funções viram atalhos no chat (1), e a configuração vira uma tela guiada para o Master dentro do Assistente (a).
- Sem objeção às propostas de conversa sem gravação no servidor, limite de 30 mensagens por dia, quem usa e resposta automática sem provedor.
- Na revisão final (07/12/2026): para a pergunta sobre a Bíblia chegar inteira, a referência com capítulo ("João 3:16", "1 Pedro 5") nunca vira código, e um nome bíblico ou uma palavra comum de uma lista fixa (Pedro, Maria, Nascimento, Cruz…) passa quando aparece sozinho. Nome com sobrenome continua virando código, e nome de menor sempre vira. Custo: um primeiro nome sozinho de adulto, como "Pedro", pode chegar ao provedor.

**Minhas** (com o custo se estiverem erradas)

- **Sem assunto reconhecido, nenhum dado da equipe vai ao provedor.** Custo: uma pergunta sobre dados com palavras incomuns recebe "não tenho essa informação", e a pessoa reformula.
- **Histórico como texto num bloco só,** sem o formato de mensagens de cada provedor. Custo: conversas longas ficam um pouco menos naturais. Dá para trocar depois.
- **A lista de telas do menu nas instruções.** Custo: umas 10 linhas por mensagem. Se for considerada contexto fixo, sai, e o chat passa a só citar os nomes das telas.
- **Últimas 12 mensagens, e o mesmo contador de 30 por dia da pergunta de hoje.** Custo: em conversas muito longas, o começo é esquecido.
- **Mensagens anteriores cortadas em 3.000 caracteres.** Custo: o fim de uma resposta muito longa fica fora do que o modelo vê.
- **Códigos fixos por conversa,** pelo identificador da conversa. Custo: uma consulta à equipe a cada mensagem.
- **Nome de menor vira código em todo texto livre** (ADR 0003). Custo: quando a pessoa pergunta por um menor pelo nome, a resposta diz "participante Pn".
- **Resultado de atalho no histórico.** Custo: um resultado longo ocupa espaço no que é enviado (até 3.000 caracteres).
- **A seção de IA sai de Administração > Integrações** e fica só no Assistente. Custo: quem procurar no lugar antigo segue o link.
- **Sem streaming e sem Markdown rico.** A resposta aparece inteira, em texto com quebras de linha.

## 10. Testes

- **Integração (`/api/ia/conversa`, com o provedor simulado como nos testes de hoje):**
  - os portões (sem chave ligada, sem permissão, limite);
  - a troca de nomes também nas mensagens anteriores, com o nome devolvido numa resposta anterior chegando ao provedor como código;
  - sem assunto, nenhum dado da equipe;
  - assunto sem permissão vai como `sem_permissao`;
  - menor sem consentimento não entra;
  - falha do provedor cai na resposta automática;
  - os nomes voltam na resposta;
  - o mesmo `conversa` mantém os códigos entre mensagens, e outro `conversa` os muda;
  - o nome de um menor digitado na mensagem chega ao provedor como código;
  - um código que não foi enviado não vira nome na resposta;
  - uma mensagem anterior longa chega cortada;
  - `restantes`.
- **Unidade:**
  - a montagem do texto enviado (blocos `<conversa>` e `<contexto>`, corte e marcações neutralizadas);
  - a ordem embaralhada pela conversa;
  - `limparTexto` com nome de menor (a expectativa de hoje em `tests/unit/onda4.test.ts` se inverte).
- **E2E**, sem provedor externo:
  - o membro manda uma pergunta sobre agenda e recebe a resposta automática;
  - "Nova conversa" limpa;
  - o membro não vê "Configurar IA" e o Master vê;
  - o atalho "Redigir aviso" põe o resultado na conversa;
  - sem rolagem lateral a 360 px.

## 11. O que fica com quem constrói

- O visual do chat, dentro do padrão do app (águias, temas claro e escuro).
- Os textos exatos das sugestões e dos avisos.
- O formato das folhas dos atalhos, aproveitando os formulários de hoje.
- O nome dos componentes novos.
