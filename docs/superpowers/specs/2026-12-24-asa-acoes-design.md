# O Asa age no app — design

**Data:** 24/12/2026
**Situação:** pronto no código em 24/12/2026. É o item "Ações na conversa" da Fase 2 do [`PLANEJAMENTO_IA_ZERO_COST.md`](../../../PLANEJAMENTO_IA_ZERO_COST.md); a regra já estava no plano, e o resto são decisões de construção.

## 1. Por quê

O Asa responde e mostra a tela certa, mas quem pede "confirma que eu vou" ou "cria uma tarefa para sábado" ainda precisa abrir a tela e preencher. Pior: com um modelo pequeno ligado, um pedido assim pode ouvir "pronto, confirmei" sem nada ter sido gravado.

O objetivo: a pessoa pede com as palavras dela, o Asa mostra um cartão preenchido, e só o toque em confirmar grava.

## 2. A regra

"Mostram um cartão preenchido, e só o toque em confirmar grava. Usa as mesmas rotas e permissões das telas." (Plano, §12)

## 3. Abordagens

- **O app lê o pedido por regras, sem modelo (escolhida).** Funciona sem modelo ligado, responde na hora, e o pedido não vai a provedor nenhum. O que ele não entende segue para a conversa, como hoje. O custo é entender menos jeitos de falar.
- **O modelo escolhe a ação e preenche os dados.** Entenderia mais jeitos de falar, mas o modelo que cabe na VPS erra data e nome, leva dezenas de segundos e pararia de agir sempre que estivesse desligado. Pode entrar depois, só para entender o pedido: o cartão e a gravação continuam iguais.
- **Só botões ("Confirmar presença", "Nova tarefa").** Já existem nas telas.

## 4. O que ele faz

| Pedido                                                                                                                  | Cartão                                         | Quem pode                       | Rota que grava                      |
| ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------- | ----------------------------------- |
| "Confirma que eu vou", "não vou no PG", "vou chegar atrasado", "só chego às 20h", "vou levar 2 amigos"                  | Encontro, resposta, convidados, observação     | Quem pode responder ao encontro | `POST /api/eventos/[id]/inscricoes` |
| "Não posso servir no sábado, vou viajar", "posso fazer a dinâmica", "alguém pode me substituir na recepção?"            | Função e encontro, resposta, motivo            | Quem está na escala             | `POST /api/escalas/[id]/resposta`   |
| "Terminei a tarefa do som", "já comprei o gelo"                                                                         | Tarefa                                         | Responsável ou quem gerencia    | `PATCH /api/tarefas/[id]`           |
| "Cria uma tarefa para sábado: comprar pão", "cria uma tarefa para o Fulano…", "anota aí: comprar gelo", "me lembra de…" | Título, responsável, prazo, encontro, subgrupo | Quem gerencia responsabilidades | `POST /api/tarefas`                 |
| "Coloca o Fulano na dinâmica do PG", "me escala no louvor"                                                              | Encontro, função, pessoa ou nome digitado      | Quem cuida da escala            | `POST /api/escalas`                 |
| "Marca um PG sexta às 19h30 na casa do Fulano", "marca um futebol sábado às 16h na quadra"                              | Título, tipo, dia, hora, local, subgrupo       | Quem gerencia eventos           | `POST /api/eventos`                 |

**O que ele ainda não faz, e diz isso:** cancelar ou mudar encontro; trocar ou tirar alguém da escala; mudar ou apagar tarefa; confirmar por outra pessoa; fazer a chamada; enviar aviso, recado ou convite; lançar dinheiro; cadastrar pessoa; responder a pedido de acesso; criar subgrupo; pôr fotos; cadastrar troféu; mudar os dados da conta, os alertas ou a aparência. A resposta é pronta e leva à tela onde se faz, para nenhum modelo dizer que fez.

## 5. Decisões de construção

### Ler o pedido

- **Quem lê é o app, com o mesmo leitor das perguntas:** ele tira da frase o que reconhece (o pedido, o dia, o tipo de encontro) e procura o resto no banco: encontro, função, tarefa, pessoa.
- **Presença, escala e tarefa concluída:** toda palavra precisa ser entendida. "Vou orar por isso" não é resposta a encontro nenhum e segue para a conversa.
- **Criar tarefa, escalar e marcar encontro** sempre abrem o cartão, porque o pedido é claro: o que falta vem vazio, para preencher. O que o app não reconhece vira o título ou o local, como a pessoa escreveu.
- **Pergunta não é pedido.** "Eu vou no PG?" e "como eu crio um evento?" continuam como hoje. "Pode confirmar minha presença?" é pedido, e "alguém pode me substituir na recepção?" também.
- **De qual encontro se fala:** o citado; senão, o da página aberta; senão, o de que se falava; senão, o próximo em que a resposta mudaria alguma coisa. Se mais de um serve, o cartão deixa escolher.
- **Nada é adivinhado em silêncio.** De 1 a 8 horas sem dizer manhã, tarde ou noite ("às 7", "7h"), a hora fica vazia, e ele pergunta. Das 9 em diante, vale como foi escrita. O término depois de um começo à noite é na manhã seguinte ("das 22h às 5h"), e o cartão diz isso. Nome que serve para mais de uma pessoa fica para escolher.
- **"Vou" e "não posso" soltos** só valem quando se falava de um encontro ou com a página dele aberta.

### O cartão

- **O servidor propõe, o app mostra, a pessoa grava.** A resposta da conversa traz a proposta (`acao`), e o toque chama a rota que a tela já usa. Não há rota nova: permissão, aviso, auditoria e histórico são os mesmos.
- **Os campos podem ser corrigidos antes do toque.**
- **O botão diz o que vai acontecer** ("Criar tarefa") e o resultado repete ("Tarefa criada"). Ao lado, "Agora não".
- **Um toque só grava uma vez,** mesmo fechando e abrindo a conversa no meio.
- **Escrever "sim" não grava:** ele aponta o botão. Escrever "não" dispensa o cartão. Nenhum dos dois gasta mensagem.
- **Depois do "Vou"**, se a pessoa está na escala e não respondeu, o cartão mostra o "Posso" e o "Não posso" que o Início já mostra.
- **A tela de baixo se atualiza sozinha,** sem recarregar nem perder o que estava sendo preenchido.

### Privacidade

- **O texto da mensagem não leva nome de pessoa.** Na tarefa nova e na escala, o cartão recebe só o id; quem mostra o nome é a lista de pessoas da própria tela, que segue a permissão de quem pede. Na tarefa de outra pessoa que alguém vai concluir, o nome do responsável adulto aparece, como na tela Tarefas. Nome de menor não sai: vira "participante P3", também em título e lugar.
- **O registro de uso** guarda o tipo do pedido, nunca o texto.

### Publicação

- **O app novo avisa no endereço que sabe mostrar o cartão** (`?acoes=1`). Sem o aviso, a API responde como antes, e o app antigo não muda.
- **Sem migração e sem dependência nova.** O cartão baixa junto com a conversa, e não na abertura do app.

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

## 8. Decidido durante a construção

- **Um pedido por vez.** Com dois na mesma mensagem, o cartão é do primeiro, e ele avisa: "Faço uma coisa de cada vez: depois desta, escreva a outra."
- **"Me lembra de comprar gelo" vira tarefa** da própria pessoa, para quem pode criar tarefa. Quem não pode ouve que ele ainda não guarda lembretes.
- **O que está no cartão é o que fica gravado.** A observação que a pessoa já tinha escrito aparece no campo; se ela apagar, some.
- **"Enter" num campo do cartão não grava:** no teclado do celular, gravaria antes de a pessoa conferir o resto.
- **"Já foi?" quem responde é o app.** O modelo não sabe o que foi gravado e dizia que não.
- **"Chego às 20h" não marca "Chegarei atrasado":** se é atraso, depende da hora do encontro. A resposta fica em "Confirmado", e a hora vai na observação.
- **Quem pede alguém no lugar está dizendo que não pode:** o cartão é o "Não posso". Trocar por uma pessoa certa continua com quem cuida da escala.
- **A conversa continua no encontro do pedido.** Depois de "coloca o Fulano na recepção do PG", "quem vai?" é do PG. Nome de pessoa, função e título de tarefa não passam por nome de encontro.
- **A tela de baixo recarrega no lugar.** O painel fica por cima, e o que a pessoa estava preenchendo continua ali. Quem toca em "Ver escala" já em Escalas também chega ao encontro certo.
- **Cartão mais alto que o espaço** aparece desde o começo, para ler de cima para baixo.
- **A comemoração do "Vou" espera o painel fechar,** ou sairia atrás dele.
- **Ele se mexe,** com três imagens feitas pela equipe: pisca ao se apresentar, fecha o bico enquanto pensa, mexe o bico enquanto a resposta é escrita e faz um joinha quando o toque grava. O bico para junto com a resposta, e os outros gestos acontecem uma vez. Quem pede menos movimento o vê parado.
- **As sugestões também são pedidos:** "Confirmar minha presença" para todos; "Marcar um encontro", "Criar uma tarefa" e "Colocar alguém na escala", nas telas delas, para quem pode.

### Quanto ele entende

Conferido em 24/12/2026 com 90 pedidos escritos do jeito que se fala, que não estavam nos testes: ele entendeu 71 de primeira. Ensinadas as frases que faltaram, 82; como o ajuste foi feito olhando para elas, a medida que vale para o uso é a primeira. O que ele não reconhece segue para a conversa, e nada é gravado.

O contrário também foi conferido: 410 mensagens de conversa (conselho, vida e fé, ajustes num texto), no banco de teste, como líder e como membro. Algumas abriam cartão ou recebiam resposta pronta sem ninguém ter pedido nada: "vou tentar", "me coloca pra cima", "me lembra que Deus me ama", "marcar um encontro com Deus", "não vou servir a dois senhores". Agora seguem para a conversa, e um teste guarda isso. O que tem mesmo forma de pedido ("lembrete: …", "marca uma festa") continua sendo lido como pedido: o cartão se dispensa com "Agora não".

### O modelo que dizia ter feito

Medido em 24/12/2026 com o Gemma 4 E4B. A "Cria um grupo novo chamado Águias" ele respondia "O grupo "Águias" foi criado."; a "Me coloca na lista de oração", "Adicionada à lista de oração." Nada tinha sido gravado. São duas defesas:

1. **O app reconhece o que ainda não faz** (§4) e responde antes do modelo.
2. **As instruções do modelo dizem que ele só conversa e escreve textos,** para o que o app não reconhece. A frase vale sempre: junto só dos pedidos, ele respondia "Não faço." até a "ora por mim".

No app antigo, que ainda não mostra o cartão, "cria uma tarefa para sábado: comprar pão" continua indo ao modelo, e ele escreve a tarefa como se fosse uma anotação. Some quando o app novo é publicado.
