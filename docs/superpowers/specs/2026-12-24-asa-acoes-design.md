# O Asa age no app — design

**Data:** 24/12/2026
**Situação:** pedido em 24/12/2026. É o item "Ações na conversa" da Fase 2 do [`PLANEJAMENTO_IA_ZERO_COST.md`](../../../PLANEJAMENTO_IA_ZERO_COST.md); a regra já estava no plano, e o resto são decisões de construção.

## 1. Por quê

O Asa responde e mostra a tela certa, mas quem pede "confirma que eu vou" ou "cria uma tarefa para sábado" ainda precisa abrir a tela e preencher. Pior: com um modelo pequeno ligado, um pedido assim pode ouvir "pronto, confirmei" sem nada ter sido gravado.

O objetivo: a pessoa pede com as palavras dela, o Asa mostra um cartão preenchido, e só o toque em confirmar grava.

## 2. A regra

"Mostram um cartão preenchido, e só o toque em confirmar grava. Usa as mesmas rotas e permissões das telas." (Plano, §12)

## 3. Abordagens

- **O app lê o pedido por regras, sem modelo (escolhida).** Funciona sem modelo ligado, responde na hora, e nenhum nome sai do servidor. O que ele não entende segue para a conversa, como hoje. O custo é entender menos jeitos de falar.
- **O modelo escolhe a ação e preenche os dados.** Entenderia mais jeitos de falar, mas o modelo que cabe na VPS erra data e nome, leva dezenas de segundos e pararia de agir sempre que estivesse desligado. Pode entrar depois, só para entender o pedido: o cartão e a gravação continuam iguais.
- **Só botões ("Confirmar presença", "Nova tarefa").** Já existem nas telas.

## 4. O que ele faz

| Pedido                                                                                        | Cartão                                         | Quem pode                       | Rota que grava                      |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------- | ----------------------------------- |
| "Confirma que eu vou", "não vou no PG", "vou chegar atrasado", "vou levar 2 amigos"           | Encontro, resposta, convidados, observação     | Quem pode responder ao encontro | `POST /api/eventos/[id]/inscricoes` |
| "Não posso servir no sábado, vou viajar", "posso fazer a dinâmica"                            | Função e encontro, resposta, motivo            | Quem está na escala             | `POST /api/escalas/[id]/resposta`   |
| "Terminei a tarefa do som", "já comprei o gelo"                                               | Tarefa                                         | Responsável ou quem gerencia    | `PATCH /api/tarefas/[id]`           |
| "Cria uma tarefa para sábado: comprar pão", "cria uma tarefa para o Fulano…", "me lembra de…" | Título, responsável, prazo, encontro, subgrupo | Quem gerencia responsabilidades | `POST /api/tarefas`                 |
| "Coloca o Fulano na dinâmica do PG", "me escala no louvor"                                    | Encontro, função, pessoa ou nome digitado      | Quem cuida da escala            | `POST /api/escalas`                 |
| "Marca um PG sexta às 19h30 na casa do Fulano"                                                | Título, tipo, dia, hora, local, subgrupo       | Quem gerencia eventos           | `POST /api/eventos`                 |

**O que ele ainda não faz, e diz isso:** cancelar ou mudar encontro, trocar ou tirar alguém da escala, mudar ou apagar tarefa, enviar aviso, lançar dinheiro, cadastrar ou convidar pessoa. A resposta é pronta e leva à tela onde se faz, para nenhum modelo dizer que fez.

## 5. Decisões de construção

### Ler o pedido

- **Quem lê é o app, com o mesmo leitor das perguntas:** ele tira da frase o que reconhece (o pedido, o dia, o tipo de encontro) e procura o resto no banco: encontro, função, tarefa, pessoa.
- **Presença, escala e tarefa concluída:** toda palavra precisa ser entendida. "Vou orar por isso" não é resposta a encontro nenhum e segue para a conversa.
- **Criar tarefa, escalar e marcar encontro** sempre abrem o cartão, porque o pedido é claro: o que falta vem vazio, para preencher. O que o app não reconhece vira o título ou o local, como a pessoa escreveu.
- **Pergunta não é pedido.** "Eu vou no PG?" e "como eu crio um evento?" continuam como hoje. "Pode confirmar minha presença?" é pedido.
- **De qual encontro se fala:** o citado; senão, o da página aberta; senão, o de que se falava; senão, o próximo em que a resposta mudaria alguma coisa. Se mais de um serve, o cartão deixa escolher.
- **Nada é adivinhado em silêncio.** Hora sem "h" nem "da noite" ("às 7") fica vazia, e ele pergunta se é de manhã ou à noite. Nome que serve para mais de uma pessoa fica para escolher.
- **"Vou" e "não posso" soltos** só valem quando se falava de um encontro ou com a página dele aberta.

### O cartão

- **O servidor propõe, o app mostra, a pessoa grava.** A resposta da conversa traz a proposta (`acao`), e o toque chama a rota que a tela já usa. Não há rota nova: permissão, aviso, auditoria e histórico são os mesmos.
- **Tudo no cartão pode ser corrigido antes do toque.**
- **O botão diz o que vai acontecer** ("Criar tarefa") e o resultado repete ("Tarefa criada"). Ao lado, "Agora não".
- **Um toque só grava uma vez,** mesmo fechando e abrindo a conversa no meio.
- **Escrever "sim" não grava:** ele aponta o botão. Escrever "não" dispensa o cartão. Nenhum dos dois gasta mensagem.
- **Depois do "Vou"**, se a pessoa está na escala e não respondeu, o cartão mostra o "Posso" e o "Não posso" que o Início já mostra.
- **A tela de baixo se atualiza sozinha,** sem recarregar nem perder o que estava sendo preenchido.

### Privacidade

- **O texto da mensagem não leva nome de pessoa.** O cartão recebe só o id; quem mostra o nome é a lista de pessoas da própria tela, que segue a permissão de quem pede. Título e lugar continuam sem nome de menor.
- **O registro de uso** guarda o tipo do pedido, nunca o texto.

### Publicação

- **O app novo avisa no endereço que sabe mostrar o cartão** (`?acoes=1`). Sem o aviso, a API responde como antes, e o app antigo não muda.
- **Sem migração e sem dependência nova.** O cartão baixa junto com a conversa: o peso inicial do app não muda.

## 6. Fora do escopo

- Entender o pedido com o modelo (abordagem 2).
- Vários pedidos na mesma mensagem.
- Corrigir o cartão escrevendo ("não, para domingo"): corrige-se no próprio cartão.
- Desfazer: a resposta muda com outro pedido; tarefa e encontro, na tela deles.

## 7. Plano

1. **Ler o pedido:** a frase que guarda o texto original, as horas e o leitor de pedidos.
2. **A proposta:** encontros, funções, tarefas e pessoas pelo banco; a rota; o que ele ainda não faz.
3. **O cartão:** campos, gravação, resultado, foco e leitor de tela.
4. **A tela de baixo:** Início, Eventos, página do encontro, Tarefas e Escalas.
5. **O modelo não promete:** a conversa aberta sabe que ele não gravou nada.
6. **Fechamento:** teste de navegador, documentos e verificação completa.

Cada parte começa pelo teste que falha.
