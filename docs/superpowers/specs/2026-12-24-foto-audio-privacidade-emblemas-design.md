# Foto enquadrada, Asa que ouve, privacidade da IA e emblemas — design

**Data:** 24/12/2026
**Pedido:** "Na opção de foto de perfil deve ter uma opção de enquadramento onde o usuário escolhe como vai ficar disposta a imagem e não só fazer o upload centralizado. Permitir que o Asa escute audio, certificar-se de que os dados que IA está coletando do aplicativo não estão sendo vazados e incrementar os primeiros passos criando emblemas e badges para personalizar os perfis que o usuário ganha ao realizar determinada ação dentro ou fora do aplicativo podendo ser personalizado pelos líderes depois".

## 1. Foto de perfil enquadrada

**O que a pessoa vê.** Escolheu a imagem, abre a folha "Sua foto": o quadrado com o círculo por cima, igual ao do cadastro. Arrastar move, dois dedos ou o controle "Aproximar" aproximam, tocar centraliza, e o teclado faz o mesmo. "Usar esta foto" envia; "Escolher outra" e "Cancelar" não enviam nada. Vale no perfil e nos Primeiros passos.

- **Ajustar a foto que já está no perfil:** o botão "Ajustar enquadramento" reabre a foto guardada. Serve a quem mandou a foto antes disto e ficou com o rosto cortado. A original não fica guardada: depois do corte, dá para mover e aproximar dentro dele, não para afastar.
- **Link externo:** o navegador não deixa cortar imagem de outro site. O botão não aparece.
- **O que sai do aparelho:** só o quadrado escolhido, em JPEG de até 800 px, redesenhado (sem localização). O servidor limpa de novo, como sempre.

**Abordagens.** Cortar no aparelho, com a peça do cadastro (escolhida: já existe, já foi testada, e nada muda no servidor nem nas telas que mostram a foto). Guardar a foto inteira e a posição ao lado: permitiria afastar depois, mas toda tela que mostra foto teria de saber da posição, e o servidor guardaria mais imagem do que o app usa.

## 2. O Asa ouve

**O que a pessoa vê.** Um microfone no campo da conversa. Tocou, o navegador pede licença, aparece o tempo e a altura da voz; "Pronto" encerra. O que o Asa entendeu vai **para o campo**, e a pessoa confere antes de enviar: nome de gente é onde o modelo mais erra, e um pedido errado viraria cartão errado. Até 30 segundos por vez.

- **Quem ouve é só o nosso servidor,** com o mesmo modelo local da conversa (Gemma 4). Voz leva nome dentro, e não há como trocar por código antes de alguém ouvir. Por isso o áudio nunca vai a serviço de fora, qualquer que seja o provedor escolhido em Configurar IA, e o microfone só aparece quando o modelo local está no ar e sabe ouvir. Se quem responde à conversa é um serviço de fora, ouve o mais leve dos baixados: acertou quase tanto quanto o maior, na metade do tempo.
- **Nada fica guardado:** nem o áudio, nem o texto. O registro de uso diz só "Áudio".
- **O microfone fecha** ao terminar, cancelar, fechar o painel, sair da tela ou sair do app, e sozinho em 30 segundos.
- **Nome com outra grafia é a mesma pessoa.** Quem fala não escolhe entre "Vitor" e "Victor". O mesmo som, com inicial maiúscula, acha a pessoa nos pedidos e nas respostas e vira código no que vai à IA.
- **O servidor só repassa som.** Aceita WAV mono de 16 bits, confere o cabeçalho e monta outro arquivo só com as amostras. Sem voz, responde "Não deu para ouvir" sem acordar o modelo.

**Medido no laboratório** (4 processadores, sem placa de vídeo; 125 s de fala real em português do Brasil, do conjunto público FLEURS):

| Modelo                       | Palavras erradas | Tempo                      |
| ---------------------------- | ---------------- | -------------------------- |
| `gemma4:e4b` (o recomendado) | 2,0%             | 0,64 s por segundo de fala |
| `gemma4:e2b` (o mais leve)   | 2,4%             | 0,34 s por segundo de fala |

**Abordagens.** O endereço de transcrição do Ollama (`/v1/audio/transcriptions`) usa outro tamanho de contexto e recarrega o modelo a cada troca entre ouvir e conversar: 5,7 s para ouvir 7 s, e mais 3 s na pergunta seguinte. Pela porta da conversa (`/api/chat`), com o mesmo contexto, não recarrega: 1,1 a 2,4 s, e a pergunta seguinte sai na hora. Escolhida a segunda. O reconhecimento de voz do navegador e os serviços de fora ficam descartados: a voz sairia antes de qualquer código.

## 3. O que a IA lê, manda e guarda

A regra é a do [ADR 0003](../../adr/0003-dados-de-menores.md): nenhum nome, contato ou endereço vai ao modelo, e ninguém recebe do Asa o que não veria nas telas (RN-26). A leitura de todos os caminhos achou onde ela falhava:

| O quê                                                                                                                                                                       | O que muda                                                                                                                                      |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| A tela do Asa mostrava a qualquer conselheiro ou líder os avisos e as atas que **outras pessoas** pediram à IA, e as análises da equipe toda a quem só cuida de um subgrupo | Aviso e ata são só de quem pediu. Análise da equipe, só para quem tem a permissão na equipe toda. A mesma regra ao decidir e na conta do Início |
| O registro de uso guardava o tema do aviso e o título do encontro, escritos pela pessoa                                                                                     | Só o assunto. Os registros antigos são reescritos                                                                                               |
| Sugestão vencida (aviso, ata, análise) ficava no banco para sempre, com nomes                                                                                               | Some 7 dias depois de pedida, e o registro de uso, em 90 dias                                                                                   |
| O filtro não conhecia apelido, responsável, nomes das fichas nem nomes digitados no Eagles Awards                                                                           | Conhece todos os nomes que o app tem                                                                                                            |
| Menor com a data só no perfil era tratado como adulto                                                                                                                       | Vale a data do cadastro ou, na falta dela, a do perfil, como no resto do app                                                                    |
| CPF sem pontos, CEP, chave Pix aleatória e @usuário passavam                                                                                                                | Viram código                                                                                                                                    |
| O OpenRouter recebia o endereço e o nome do app, que aparecem nos rankings públicos dele                                                                                    | Não manda mais, e pede que quem responde não guarde os dados                                                                                    |
| A OpenAI decidia sozinha se guardava a conversa                                                                                                                             | O app pede para não guardar                                                                                                                     |

**Como provar.** Um teste enche o banco de iscas: cada coluna de texto recebe uma palavra só dela. O teste pergunta de tudo, com cada papel, e confere que só as colunas permitidas chegam ao provedor. Coluna nova já nasce vigiada. O que se achou e mudou está na nota de 24/12/2026 do [ADR 0003](../../adr/0003-dados-de-menores.md).

**O que continua sendo limite:** o nome de quem não está no app e um endereço digitado no meio da frase vão como foram escritos, a um provedor de fora. Com o modelo do nosso servidor, não saem da VPS.

## 4. Emblemas

**O que são.** Patches, como os costurados numa jaqueta de equipe: forma, cor, símbolo e a linha da costura. A pessoa ganha por algo que fez no app (o servidor confere) ou fora dele (a liderança entrega). As regras, numeradas, estão em [`docs/02`](../../02-modulo-02-pessoas-ciclo-2.md).

- **Primeiros passos:** cada passo mostra o patch que ele dá, em contorno. Feito, ele ganha cor no lugar, e o app não repete num aviso o que a tela acabou de mostrar. O cartão completo dá o seu.
- **Emblema novo:** um cartão curto aparece uma vez, em qualquer tela, com o patch e o que ele reconhece. A API o repete até o app confirmar que mostrou: num sinal ruim, a resposta pode se perder no caminho. Não aparece na cerimônia, que roda num telão. O que a liderança entregou avisa também no celular, se as notificações estiverem ligadas.
- **Perfil:** "Seus emblemas" mostra os da pessoa, com o dia e, se veio da liderança, o motivo. "Para ganhar" mostra os outros, em contorno, e leva aonde se faz o que cada um pede. Ela escolhe até três para a carta de jogador; com a carta cheia, a folha pergunta qual sai.
- **As conquistas viram emblemas.** As quatro que existiam continuam valendo, com o dia em que foram ganhas.
- **Liderança** (`/emblemas`): cria e muda com o desenho à vista enquanto escolhe; para de entregar ou apaga; entrega a uma ou várias pessoas, com um motivo curto; tira o que entregou por engano. Também dá para entregar na ficha da pessoa.
- **O Asa** sabe onde fica: "quais são meus emblemas?" abre o perfil, e "dá um emblema para o Fulano" recebe a tela certa. Ele ainda não entrega.
- **Regras que o app confere sozinho:** foto no perfil, ficha do Draft completa, tour, primeiros passos, app instalado, lembretes ligados, preparo do app pela liderança e, "a partir de N", encontros respondidos, encontros a que veio, encontros em que serviu, encontros com fotos dela nos Momentos, tarefas concluídas e anos de equipe.

**O que não muda** ([`PRODUCT.md`](../../../PRODUCT.md)): sem pontos, níveis, ranking, comparação nem "faltam duas". Ninguém vê quem não tem. Os emblemas de uma pessoa aparecem para ela e para quem já pode abrir a ficha dela.

**Quem mudar a regra não tira de ninguém:** quem ganhou continua com o emblema. Quem é excluído em definitivo perde a lista com o cadastro.

**Permissão nova:** `emblem.manage`, para líder e conselheiro. Criar e mudar pede a permissão na equipe toda; entregar, sobre aquela pessoa.

**Abordagens.** Regra conferida no servidor quando a pessoa faz algo ou abre o app (escolhida: o aviso chega com ela olhando), com uma rotina a cada 6 horas para quem não abre, senão a lista da liderança ficaria errada. Contar pontos por evento a cada gravação: espalharia a regra por dezenas de rotas. Imagem enviada pela liderança em vez de desenho montado: fica para depois; o desenho montado é leve, tem contraste conferido por teste e funciona sem internet.

**O que mudou deste desenho ao construir:**

- "Voo de reconhecimento" virou "Sobrevoo": a palavra quebrava no meio na grade do celular.
- A conquista "Primeiros passos" da liderança (preparar o app) e os primeiros passos de quem chega são coisas diferentes, e cada uma ganhou o seu emblema.
- Na entrega a várias pessoas, os já escolhidos ficam à vista durante a busca. Um teste no navegador mostrou que a escolha se perdia.

## 5. Publicar

O app e a API são publicados separados, a API primeiro.

- **App antigo com a API nova:** nada muda para ele, e os emblemas já vão sendo entregues. Quando o app novo abrir, um cartão mostra os que a pessoa ganhou nesse tempo.
- **App novo com a API antiga:** sem microfone, sem emblemas e sem a tela deles; o app comemora as conquistas como antes. A foto enquadrada funciona inteira.
- **Migrações:** a `0053` tira o tema dos avisos e o título dos encontros do registro de uso da IA; a `0054` cria os emblemas. Nenhuma apaga linha.
- **O microfone depende do cabeçalho do app publicado:** o Firebase hoje o proíbe (`microphone=()`), e passa a liberar só para o próprio app.
- **O Asa só ouve com o modelo local ligado** (`DEPLOY.md`, §2.9).
