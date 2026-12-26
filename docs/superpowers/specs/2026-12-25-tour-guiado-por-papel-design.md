# Tour guiado por papel — design

**Data:** 25/12/2026
**Pedido:** "Faça um aprimoramento tanto visual quanto prático no tour guiado, melhorando efeitos de transição de abas e mostrando o que cada botão faz e o que cada módulo é responsável, explicando ao usuário exatamente tudo o que ele pode fazer dentro do aplicativo de acordo com sua hierarquia (visitante, membro, conselheiro e líderes)"

## O que há hoje, conferido no app rodando

- O destaque cai no cabeçalho ou na fileira de abas, e o texto fala do módulo em geral. Nenhum botão é explicado, e nada diz o que muda de um papel para outro.
- **Troca de tela:** por uns 300 ms, o menu e o conteúdo passam por cima do tour. A tela "acende" e o cartão aparece cortado. É a foto da transição do navegador, que é pintada depois do tour.
- **Troca de aba:** o conteúdo muda de uma vez, o destaque só reage 200 ms depois, e o cartão para em cima do que está explicando. O botão "Próximo" muda de lugar a cada passo.
- O destaque anima largura e altura, o que as regras de movimento do [DESIGN.md](../../../DESIGN.md) não deixam.
- O membro e o visitante têm a aba "Modelos e WhatsApp" em Avisos, e o tour não diz.
- **Para o visitante, três telas não abrem:** "Meu perfil", "Aparelhos conectados" e "Preferências" aparecem no menu, mas o servidor recusa. O tour termina numa delas. As rotas irmãs (notificações, alertas e avisos) já aceitam o visitante.

## A ideia

O tour vira o manual do app para aquela pessoa, no próprio app: módulo por módulo, tela por tela, botão por botão, só com o que o papel dela alcança.

| Parte                   | O que mostra                                                                                                                                                                                                          |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Capa**                | O papel da pessoa em uma frase, os módulos que ela tem e quais já viu. Começa do início, continua de onde parou, explica a tela em que ela está ou acha um botão pelo nome. É também o índice, aberto a qualquer hora |
| **Abertura do módulo**  | Para que ele serve, onde fica no menu, a lista do que a pessoa pode fazer ali e, quando há, o que é com a liderança                                                                                                   |
| **Tela e botões**       | Cada tela ou aba com um número em cada botão, na ordem de leitura. Um botão por vez: a luz vai até ele, e a explicação diz o que ele faz                                                                              |
| **Também aparece aqui** | No fim da tela, os botões que não estão à vista agora, com o que fazem e quando aparecem                                                                                                                              |
| **Fim**                 | Comemora uma vez e mostra só os módulos que ainda faltam ver                                                                                                                                                          |

No computador, a explicação é um balão ao lado do botão, e os controles ficam no canto. Quando o balão esbarra nos controles, ele escorrega ao longo do botão até passar deles, com a seta ainda no botão; só quando uma seção enche a tela ele fica por cima dela, logo acima dos controles. No celular, é um cartão só, acima da barra de baixo. Com o celular deitado, ele cobriria o botão que explica: o cartão vai para a direita, de cima a baixo, e o app inteiro se aperta na parte que sobra.

O tour rápido, de quem acabou de chegar, continua com 5 paradas e sem capa.

## Regras

| Regra | O que vale                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TG-01 | O roteiro sai das permissões, não do nome do papel. Quem tem um papel personalizado vê exatamente o que ele abre.                                                                                                                                                                                                                                                                                                                        |
| TG-02 | O nome de cada botão no tour é o que está escrito na tela. Um teste confere cada nome com o código das telas; outro anda o tour inteiro nos quatro papéis e falha se a luz não achar um botão, se o cartão ou o balão taparem o que explicam, se uma tela passar da largura da janela ou se faltar dizer quando ele aparece. Um terceiro falha quando uma tela do app não está no tour nem na lista das que ficam de fora, com o motivo. |
| TG-03 | Botão que só aparece em certa hora também é explicado, com "Aparece quando…". Se ele não está à vista na hora do tour, vai para o "Também aparece aqui" da tela.                                                                                                                                                                                                                                                                         |
| TG-04 | Durante o tour, tocar num botão da tela explica o botão. Não executa. Assim ninguém cancela um encontro para saber o que "Cancelar evento" faz.                                                                                                                                                                                                                                                                                          |
| TG-05 | O tour não grava nada além dos módulos que a pessoa já viu e de onde ela parou, neste aparelho. O emblema Sobrevoo vem com o completo ou com o rápido, como hoje. Só o completo muda o botão do Início de "Fazer tour" para "Tour".                                                                                                                                                                                                      |
| TG-06 | "Próximo" fica sempre no mesmo lugar: no pé da tela, no celular; no canto de baixo, à direita, no computador e com o celular deitado.                                                                                                                                                                                                                                                                                                    |
| TG-07 | O texto diz o que o botão faz e o que acontece depois. Até 170 letras por botão.                                                                                                                                                                                                                                                                                                                                                         |

## Movimento

Só `transform` e `opacity`, como manda o DESIGN.md.

- **Os números:** um em cada botão da tela. Cada um procura um lugar em que não cobre nada do que está escrito: no canto do botão, um pouco abaixo, ao lado, em cima, no outro canto ou depois do nome. Quando a luz está no botão vizinho, ele sai de perto da moldura; quando só parte do botão está à vista, a conta vale para essa parte.
- **A luz (a mira):** quatro cantos deslizam até o botão e a sombra em volta acompanha, em 260 a 460 ms, conforme a distância. São retângulos fixos que mudam por `transform`, sem animar largura nem altura. A posição é sempre a do botão naquele quadro, mais um desvio que some: rolar a tela não atrasa a luz.
- **Trocar de aba:** a mira vai até a aba, um toque pisca nela, a aba troca, e o conteúdo entra do lado para onde se andou. Depois a mira segue para o botão. O conteúdo que entra do lado passa a valer para todas as abas e segmentos do app, e não só no tour.
- **Trocar de tela:** o tour ganha nome próprio na transição do navegador e fica por cima do começo ao fim. A luz fecha, a tela troca e a luz abre no lugar novo.
- Tocar de novo nunca espera: o passo seguinte interrompe o anterior. Pelo teclado e com movimento reduzido, tudo muda na hora.

## Como se comporta

- Um módulo de uma tela só não tem passo para a tela: a abertura já apresenta as duas coisas.
- Um botão que mora dentro de uma lista fechada ("Mais opções", a conta de uma pessoa) é mostrado: o tour abre a lista. Só abre o que apenas abre e fecha.
- A página de um encontro, de um subgrupo, de uma pessoa, de um emblema e de uma premiação usa um exemplo de verdade, entre os que a pessoa já pode abrir. Sem nenhum, os botões vão para o "Também aparece aqui".
- Pular vale para a tela e, na abertura, para o módulo inteiro. "Passar sozinho" segue no tempo da leitura, pausa a qualquer hora e com a aba do navegador escondida.
- Esc e o "voltar" do Android fecham primeiro o índice, depois o tour, e a pessoa fica na mesma tela. No Android, isso usa o `CloseWatcher` do navegador, porque quem abriu o app agora não tem tela anterior, e o "voltar" sairia do app. Onde ele não existe, o tour segura a volta no histórico quando há para onde voltar.
- O tour não enche o histórico nem os atalhos recentes.
- O menu recolhido se abre durante o tour e volta como estava.
- Os botões que só o Master tem ficam de fora: são configuração do sistema, e não da equipe.

## Peso e acessibilidade

- O tour continua fora do JS inicial. A abertura foi de 98,3 KB para 98,9 KB (limite de 100 KB), pela troca de aba animada, que também está no Menu. O estado que a moldura importa fica só com a porta de entrada; o motor, o roteiro e as telas baixam na primeira abertura.
- Diálogo com nome, foco preso e devolvido a quem abriu, setas e Esc, e o texto de cada passo lido por quem usa leitor de tela. O tempo de cada passo que passa sozinho vem do tamanho do texto.

## O visitante

- As rotas de preferências e de aparelhos da própria conta passam a aceitar quem só vê eventos, igual às de notificações e alertas. É a conta dele: nenhum dado de outra pessoa entra nisso.
- O perfil continua fora do papel de visitante, como já estava decidido (EM-13). A tela deixa de mostrar um erro e diz o que há ali: a senha, os aparelhos e quando o perfil abre.

## Abordagens

(a) Mira, balão ao lado do botão e um comando fixo no pé da tela (escolhida): o texto fica junto do que explica, e a mão não procura o "Próximo". (b) Manter um cartão só, que anda pela tela: é o de hoje, cobre o que explica e muda o botão de lugar. (c) Uma página de ajuda com a lista de botões: mais barata, mas longe da tela, e a pessoa teria que procurar cada botão sozinha.

## Fora daqui

Vídeo, narração em voz e tour dentro das cenas (cerimônia e revelação do Draft).

Também não têm passo a passo próprio, e o teste guarda a lista com o motivo de cada uma:

- as telas de antes de entrar no app: entrar, senha, convite e pedido de cadastro;
- os formulários que um botão já explicado abre: emblema, troféu e a edição do evento;
- duas páginas de dentro, contadas no botão que leva a elas: a ficha para revisar e as contas de um evento.
