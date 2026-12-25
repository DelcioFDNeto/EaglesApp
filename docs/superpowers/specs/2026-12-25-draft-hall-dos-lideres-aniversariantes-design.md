# Draft repaginado, Hall dos Líderes e Aniversariantes — design

**Data:** 25/12/2026
**Pedido:** "No draft vamos repaginar ele completamente tanto para visão dos líderes quanto dos membros onde adicionaremos alguns efeitos de animação seguindo o padrão de qualidade do aplicativo de modo que seja algo bem chamativo e interativo para que os membros possam se divertir e se impressionar ao visualizar e também dando um direcionamento melhor. No Hall da Fama vamos adicionar o hall dos líderes onde teremos um "mural" com todos os líderes que já passaram pela equipe, podendo colocar seu período de mandato e etc. No módulo de aniversariantes só vamos dar uma repaginada visual na aba também incrementando com mais animações. A aplicação, apesar de haver muitas animações, deve ser otimizada e atender os requisitos e boas práticas de UX e UI."

## 1. Draft

Hoje a página tem três abas, um formulário comprido e uma lista de linhas com números. Funciona, mas o sorteio aparece todo de uma vez, membro e líder veem quase a mesma coisa, e ninguém diz por onde começar.

As abas passam a ser três lugares com trabalhos diferentes, no endereço (`?aba=`):

| Aba        | Para quê                 | Quem chega vê                                                                                              |
| ---------- | ------------------------ | ---------------------------------------------------------------------------------------------------------- |
| **Times**  | Saber em que time caiu   | O Draft mais recente, fechado, com "Revelar meu time". Depois, a carta da pessoa e os Drafts anteriores    |
| **Elenco** | Conhecer a equipe        | As cartas de todos, com foto, nome e o naipe de cada um                                                    |
| **Montar** | Dividir a turma em times | Três passos já preenchidos: quem joga, quantos times, equilibrar por quê. Dois toques até os times na mesa |

**O próximo passo, para cada um.** No alto de "Times", uma frase e um botão só. Membro: revelar o time; sem Draft salvo, conhecer a própria carta. Liderança: avaliar quem falta (o equilíbrio depende disso) ou montar os times.

**Naipes.** A carta de cada pessoa leva o naipe do que ela tem de mais forte: Físico, Bíblico, Mental ou Coordenação. Quem é parelho nos quatro (diferença de até 1 ponto) é **Coringa**. Sem avaliação, a carta mostra a foto do mesmo jeito, com a águia no lugar do naipe. O naipe junta cor, símbolo e palavra, filtra o elenco ("quem chamar para a prova bíblica?") e diz no que a pessoa é boa, em vez de dizer quem tem a maior nota: a média não aparece na frente da carta. Ordenar pela média e comparar até três pessoas continuam existindo, sem vencedor.

**A carta aberta.** Tocou, a carta vem para o centro e vira: na frente, a foto; no verso, o radar, as notas e as medidas. As setas, o teclado e o dedo passam para a próxima pessoa. Dela se compara, avalia ou abre a ficha, conforme a permissão.

**A revelação.** Uma cena escura em tela cheia. Cada time é uma mesa; a cada rodada, uma carta fechada cai em cada mesa, vira e entra na fila do time. A carta de quem assiste fica para a última rodada. No fim, os times completos, com uma chuva curta de penas.

- Ninguém é obrigado a assistir: "Ver os times" está ao lado, desde o começo, e a cena tem "Pular para o fim".
- A ordem é a mesma para todos (sai do Draft salvo), e o próprio nome vai para o fim.
- Passa sozinha ou de toque em toque, para quem apresenta numa televisão. Som desligado até alguém ligar.
- Com movimento reduzido, as cartas aparecem abertas, uma rodada por vez, sem virar nem cair.
- **Convidar para a revelação:** a liderança manda no WhatsApp o link do Draft, sem dizer os times. O texto com os nomes continua disponível.

**A mesa de montagem.** As cartas são dadas aos times em menos de um segundo. Para ajustar, toca-se numa pessoa e uma barra no pé da tela diz para onde levá-la; tocar em alguém de outro time troca os dois. Com mouse, também dá para arrastar. Cada pessoa desliza até o lugar novo, e o nome do time se muda ali mesmo. O equilíbrio muda na hora, com um ponto por time em cada atributo, e diz onde está a maior distância ("é em Físico: Judá passa Levi em 1,8"). "Outra combinação" mostra as outras divisões possíveis, numeradas ("2 de 13"), nenhuma pior que a primeira; antes, pedir de novo dava sempre a mesma.

**Avaliar em sequência.** Para a liderança: uma pessoa por vez, só quem falta, com "Pular". É o mesmo formulário de hoje.

**Fotos.** A carta usa a foto do perfil, com a regra que já vale no app ([ADR 0003](../../adr/0003-dados-de-menores.md)): foto de menor, só para ele e para quem vê os dados sensíveis dele. Sem foto, as iniciais.

**Abordagens.** (a) Uma aba "Times" com a revelação como atração, e a montagem em passos (escolhida). (b) Duas páginas, uma do membro e outra do líder: líder também joga e quer ver o próprio time, e tudo se repetiria. (c) Só enfeitar as três abas atuais: não resolve a falta de direção. Para a cena, CSS e a API nativa do navegador (escolhida) no lugar do Three.js: são cartas planas que viram, e uma biblioteca de 3D pesaria à toa numa página que o membro abre no celular.

## 2. Hall dos Líderes

Terceira aba do Hall da Fama (`?aba=lideres`), com o mesmo cenário e o mesmo Estúdio 3D.

**O que a pessoa vê.** Uma parede com retratos em moldura dourada. No alto, sob dois focos de luz, quem lidera hoje. Abaixo, uma linha dourada desce pelos anos, e cada retrato acende quando chega perto: a luz da moldura sobe e a placa aparece, com o nome e o período. Tocou, o retrato vem para a frente, com o que se registrou daquela liderança.

**De onde vêm os líderes.** Os de hoje e os que passaram pelo app entram sozinhos, dos mandatos que a tela Liderança já guarda (`mandato_lider`, desde a migração `0007`). A liderança acrescenta os de antes, à mão: alguém do cadastro ou um nome digitado, com foto, um ou mais períodos, uma frase e um texto sobre o que marcou. Em qualquer um dá para pôr foto, frase e texto.

| Regra | O que vale                                                                                                                                            |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| HL-01 | Vê o mural quem vê o Hall (líder, conselheiro e membro). Mexe quem cuida do Hall (líder e conselheiro).                                               |
| HL-02 | O mandato registrado em Liderança manda: não se muda pelo mural. Renovação emenda no período anterior.                                                |
| HL-03 | Período à mão tem ano de início e de fim; o mês é opcional. Sem o mês, o app mostra só os anos.                                                       |
| HL-04 | Períodos da mesma pessoa que se encostam viram um só ("jan. de 2023 a hoje").                                                                         |
| HL-05 | A mesma pessoa aparece uma vez, com todos os períodos.                                                                                                |
| HL-06 | Nomeação feita por engano pode ser escondida do mural. O mandato continua no histórico da Liderança.                                                  |
| HL-07 | O Master nunca aparece.                                                                                                                               |
| HL-08 | A foto enviada à mão passa pelo serviço de mídias, sem localização nem dados do aparelho. Sem ela, vale a do perfil, com a regra das fotos de menor.  |
| HL-09 | Quem sai do cadastro (remoção reversível) continua no mural: é a história da equipe. Quem é excluído em definitivo sai dele, com foto, frase e texto. |
| HL-10 | O mural não diz quem ficou mais tempo nem compara ninguém. A ordem é a do tempo.                                                                      |

**Abordagens.** Tabela própria só com o que falta, somada aos mandatos na leitura (escolhida: nomeou alguém em Liderança, ele já está no mural). Cadastro à mão de todos: ficaria desatualizado na primeira troca. Lançar os líderes antigos em `mandato_lider`: a tabela tem regras de acesso, um limite de dois e exige cadastro, e quem já saiu da equipe não tem.

## 3. Aniversariantes

O visual e o movimento. As regras de quem vê idade, contato e foto continuam na API.

- **O mês em rostos.** Um calendário do mês em que o dia de aniversário mostra a foto de quem faz. Tocou no dia, a lista desce até a pessoa. Hoje fica marcado.
- **A festa de hoje.** Quem faz aniversário hoje abre a página, com a foto atrás de um bolo de cinco velas. Na primeira visita do dia, a luz da sala baixa e as velas se acendem uma a uma; na volta, já estão acesas. "Soprar as velas" apaga, a luz volta e o confete cai: quem visita comemora junto, quantas vezes quiser. Ao lado do nome, "Dar os parabéns" abre o WhatsApp de quem já podia ver o telefone, e a liderança tem "Avisar a equipe". Quem abre no próprio aniversário lê "Hoje é o seu dia".
- **O próximo.** "Faltam 3 dias para o aniversário de Fulano", quando não é hoje, com uma vela por dia que falta (até sete). Tocou, a tela vai até a pessoa.
- **A lista** continua por subgrupo, com o dia em destaque; já passou no mês, fica mais discreto.
- Trocar de mês desliza para o lado em que se andou, e o mês vai para o endereço. O calendário não some enquanto o mês novo chega.
- **29 de fevereiro:** em ano comum, a festa é no dia 28. O lembrete do dia, na API, segue a mesma regra; antes, essa pessoa não era lembrada.

## 4. Movimento e desempenho

- **Nada em loop** fora da cena do Hall, que já tinha essa exceção. A revelação do Draft e a festa de hoje são **cenas** pequenas, que terminam sozinhas.
- **Só `transform` e `opacity`.** Virar, cair, voar para outro time e acender são isso; a luz que "acende" é um véu que some, não um filtro.
- **Só anima o que está à vista.** Retratos e cartas fora da tela não se movem, e as fotos só baixam ao chegar perto.
- **O que é pesado vem quando é usado:** a cena da revelação, o som, a carta aberta, a comparação e os formulários ficam em arquivos separados. O JavaScript inicial do app passou de 97,8 para 98,3 KB (limite do CI: 100 KB).
- **Movimento reduzido** vale em tudo: as telas ficam completas e paradas.

## 5. Publicar

A API primeiro, como sempre.

- **App antigo com a API nova:** nada muda para ele, e quem nasceu em 29 de fevereiro já passa a ser lembrado em ano comum.
- **App novo com a API antiga:** o Draft funciona sem as fotos e sem "Outra combinação"; a aba Líderes diz que o mural chega com a próxima atualização; Aniversariantes não depende de nada novo.
- **Migração `0055`:** cria as tabelas do mural e o tipo de arquivo da foto. Não muda nem apaga linha nenhuma.
