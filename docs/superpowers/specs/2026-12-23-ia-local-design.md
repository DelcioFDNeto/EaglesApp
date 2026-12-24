# Assistente sem custo por uso — desenho

- **Data:** 23 e 24/12/2026
- **Situação:** implementado; falta ligar na VPS ([`DEPLOY.md`](../../../DEPLOY.md) §2.9 e §2.10)
- **Pedido:** "leia o MD do planejamento IA ZERO COST e comece a implantação, alterando alguns aspectos no planejamento que você julgar melhor e achar mais viável, lembre-se que temos a VPS ao nosso dispor com N8N para hospedar o que quisermos" e, no meio do trabalho, "Corrigir tudo"
- **Plano:** [`PLANEJAMENTO_IA_ZERO_COST.md`](../../../PLANEJAMENTO_IA_ZERO_COST.md), agora na versão 2.0

## 1. Intenção

Um assistente que qualquer pessoa da equipe usa sem sair da tela em que está, que acerta os números da equipe e que não custa por uso nem manda a conversa para fora da VPS.

O plano 1.0 punha um modelo pequeno para responder tudo. As medições mudaram a divisão do trabalho: **o que é dado da equipe, o banco responde; o que é conversa ou texto, o modelo escreve.**

## 2. O que foi medido

Em 23 e 24/12/2026, num computador de 4 processadores (x86), sem placa de vídeo e com 15 GB de memória, com o Ollama 0.40.25 e as instruções do próprio app.

| Modelo                        | Como se saiu                                                                                                                                                                                          |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `qwen2.5:3b` (escolha da 1.0) | Errou quase todas as perguntas em português sobre a equipe e a Bíblia                                                                                                                                 |
| `qwen3.5:2b` e `qwen3.5:4b`   | Inventaram versículos                                                                                                                                                                                 |
| Gemma 4 E2B, 4 bits (QAT)     | De 14 perguntas sobre fatos da Bíblia, errou 3 e respondeu 3 pela metade. Resposta em 2 a 9 segundos. Ocupa 4 GB de memória com uma conversa cheia, num limite de 6 GB                                |
| Gemma 4 E4B, 4 bits (QAT)     | Das mesmas 14, acertou as 14, com um detalhe errado ou confuso em 2. Resposta em 4 a 16 segundos; aviso, convite e ata, em 8 a 21. Ocupa 5,8 GB de memória com uma conversa cheia, num limite de 8 GB |

Outras medidas que viraram decisão:

- A imitação da OpenAI no Ollama (`/v1`) corta calada a conversa maior que 4.096 tokens, e o modelo responde sobre um pedaço.
- Sem limite, a memória das conversas recentes cresce cerca de 28 MB por conversa longa, até 8 GB além do modelo. Com o limite, fica parada.
- Com menos memória do que o modelo pede, o sistema derruba o Ollama no meio da pergunta.
- Atrás do Caddy com `encode zstd gzip`, os pedaços da resposta chegam um a um, e quem fecha a tela para o modelo em cerca de um quarto de segundo.

A memória é a do container, com a parte de imagem que vem junto do modelo. O Ollama informa menos (4,7 GB no E4B), porque quase não conta essa parte: por isso o **Testar** diz "pelo menos".

**Não medido:** processador ARM, a VPS de verdade e os pacotes oficiais dos modelos. Os testes usaram os mesmos modelos publicados no Docker Hub. Os oficiais são maiores (6,1 GB contra 5,2 no E4B; 4,3 contra 3,6 no E2B) e podem ocupar essa diferença a mais, ainda dentro dos limites. O botão **Testar** mede na máquina onde o app roda.

## 3. Decisões

1. **Pergunta de dados é do banco, para qualquer provedor.** O app lê a frase sem modelo (`leitura.ts`) e responde com o mesmo cálculo das telas (`direto/`), com as permissões de quem pergunta. Só vale quando entendeu a frase inteira.
2. **Cliente próprio do Ollama** (`ollama.ts`): contexto de 8 mil tokens, sem raciocínio, uma pergunta por vez com fila curta, texto grande demais vira aviso, e modelo ou endereço da nuvem do Ollama é recusado.
3. **A resposta aparece enquanto é escrita**, no mesmo `POST /api/ia/conversa`, para quem pede `text/event-stream`. O app antigo continua recebendo tudo de uma vez. Parar gasta a mensagem, porque o modelo já trabalhou; falha não gasta.
4. **Dois modelos sugeridos:** Gemma 4 E4B (recomendado) e E2B (leve). Outros podem ser baixados pelo nome.
5. **As instruções fixas não têm exemplo nem citam o que não veio.** O modelo pequeno repete o que lê: escrevia o código de exemplo, a passagem de exemplo, telas que não existem e a marca `<dados>`. Cada regra dessas agora só vai junto daquilo de que fala, e o Ollama para se o modelo começar a escrever uma marca do pedido.
6. **Bíblia:** o modelo indica só a referência. O app confere se ela existe (66 livros, 1.189 capítulos), abre a passagem na NVI e avisa quando não existe. O texto bíblico não vem do modelo.
7. **Nada identificável sai do servidor.** No chat, no aviso, na ata e no convite, nome conhecido, telefone, e-mail, CPF e link viram código e voltam depois. O endereço do encontro, a data e o mapa do convite são escritos pelo app. Resposta com código inventado é descartada.
8. **Botão em todas as telas** para quem pode usar o assistente. Na página de um encontro, a pergunta curta é daquele encontro. O endereço dele vai na URL, só como contexto; o título nunca entra nas instruções, porque quem cria encontro poderia escrever ordens ao modelo ali.
9. **Pedido de socorro tem resposta fixa e imediata** (188, 192, 100, 190), sem modelo e mesmo depois do limite do dia (`cuidado.ts`).
10. **Configurar pela tela** (só o Master): a máquina, o download, o teste com tempo e memória. O download para antes de encher o disco, que é o mesmo do banco e das fotos.
11. **Um serviço a mais no mesmo compose**, `ollama`, desligado até alguém escrever `COMPOSE_PROFILES=ia`. Rede própria só com a API, sem porta, sem banco, sem privilégios, com menos processador e o primeiro a cair se faltar memória.
12. **O n8n vigia, e não conversa** (`deploy/n8n/vigia.json`). Ver a seção 5.
13. **O assistente é o Asa** (24/12/2026, a pedido: "Quero que o assistente tenha um nome próprio como Asa" e "Essa é a imagem que deve ser o 'rosto' ou a aparência do Asa"). O nome é uma constante, e o chamado sai da frase antes de ela ser lida. Cumprimento e "quem é você?" têm resposta pronta (`apresentacao.ts`). Há um rei Asa na Bíblia: com o nome nas instruções, o modelo respondeu sobre ele com a história de Ezequias e Manassés. Agora a pergunta sobre o rei leva junto onde está a história dele. Das 10 passagens citadas em 5 respostas, as 10 são dela.
14. **Carregar o modelo tem prazo próprio**, de 10 minutos. O Ollama joga fora a carga quando quem pediu desiste. Com o disco limitado de propósito, uma pergunta cortada no meio deixava a seguinte recomeçar do que estava guardado na memória, e as primeiras pessoas só viam erro. Agora a carga continua sem ninguém esperando por ela, e a pergunta seguinte aproveita.

## 4. Peças

| Peça                                                                 | O que faz                                                                       |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `src/lib/server/ia/responder.ts`                                     | A ordem da conversa: socorro, referência bíblica, banco e, por último, o modelo |
| `src/lib/server/ia/apresentacao.ts` e `src/lib/shared/assistente.ts` | O nome, atender por ele e dizer quem é                                          |
| `src/lib/server/ia/leitura.ts`                                       | Lê o assunto, o período e os filtros da frase                                   |
| `src/lib/server/ia/direto/`                                          | Uma resposta por assunto, com as permissões e os números das telas              |
| `src/lib/server/ia/conversa.ts`                                      | As instruções e o que vai junto de cada pergunta                                |
| `src/lib/server/ia/pseudonimos.ts`                                   | Nome e contato viram código e voltam                                            |
| `src/lib/server/ia/redacao.ts`                                       | Aviso, ata e convite pelo modelo, com os mesmos códigos                         |
| `src/lib/server/ia/ollama.ts` e `local.ts`                           | O modelo do servidor: pedir, baixar, testar, saber se está de pé                |
| `src/lib/server/ia/biblia.ts` e `cuidado.ts`                         | Referências que existem e pedidos de socorro                                    |
| `src/lib/server/http/eventos.ts`                                     | A resposta que sai aos poucos                                                   |
| `src/lib/assistente/`                                                | A conversa (uma só, na tela e no painel) e o botão                              |
| `src/routes/assistente/ConfigurarIa.svelte` e `ModeloLocal.svelte`   | Configurar IA                                                                   |
| `deploy/n8n/vigia.json`                                              | O fluxo para importar no n8n                                                    |

## 5. O que mudou em relação ao plano 1.0

O plano 2.0 traz a lista com os motivos. As três mudanças de rumo:

- **O chat não passa pelo n8n.** O fluxo da 1.0 mandava a pergunta e o acesso da pessoa para fora do app. Lá não há a troca de nomes por código nem o registro de uso, e cada consulta dependeria de um segundo sistema no ar. O n8n ficou com o que faz melhor: olhar o app de fora e avisar.
- **Sem pgvector por enquanto.** A imagem do banco (`postgres:16-alpine`) não traz a extensão, e um segundo modelo só para indexar disputaria a memória com o primeiro. Se a equipe quiser perguntar sobre atas e documentos, a busca de texto em português do próprio Postgres resolve o começo.
- **Sem cache nem roteador de modelos.** As perguntas que se repetem são as de dados, e essas o banco já responde na hora.

## 6. Limites conhecidos

- **Quem o app não conhece não vira código.** O nome de alguém de fora, digitado no meio de um texto, vai como está para o modelo. Com o modelo local, isso fica na VPS; com um serviço de fora, não.
- **O modelo local erra.** Menos que os outros testados, mas erra. Por isso número, data e passagem da Bíblia são do app, e o texto é sempre rascunho.
- **Uma pergunta por vez.** Com várias pessoas ao mesmo tempo, cada uma vê quantas há na frente.
- **O vigia mora na mesma VPS.** Se ela inteira parar, ele para junto.
- **O vigia confere se o Ollama responde e se o modelo está baixado**, sem fazer uma pergunta de verdade: isso ocuparia o modelo a cada 5 minutos.

## 7. Como foi verificado

- Testes de unidade e de integração para cada peça, com Ollama e provedor falsos, e de ponta a ponta no navegador (E2E 11 e 26).
- O Ollama 0.40.25 de verdade com os modelos da seção 2, rodando o código do app, inclusive sem privilégios e com limite de memória.
- O Docker Compose 5.8.1 com e sem `COMPOSE_PROFILES`, nos dois arquivos.
- O Caddy 2.11.9 com o bloco do `DEPLOY.md`.
- O fluxo do vigia no n8n 1.60.1 e no 3.7.5, com quedas simuladas.
- **Não verificado:** a VPS. Não há acesso a ela por aqui.
