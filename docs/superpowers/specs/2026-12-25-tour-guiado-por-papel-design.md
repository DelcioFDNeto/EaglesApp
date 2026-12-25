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

| Parte                  | O que mostra                                                                                                                                                      |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Capa**               | O papel da pessoa em uma frase, os módulos que ela tem e o que já viu. Começa do início, continua de onde parou, abre um módulo ou explica a tela em que ela está |
| **Abertura do módulo** | Para que ele serve, onde fica no menu, a lista do que a pessoa pode fazer ali e, quando há, o que é com a liderança                                               |
| **Tela e botões**      | Cada tela ou aba com um número em cada botão. Um botão por vez: a luz vai até ele, e o balão ao lado diz o que ele faz                                            |
| **Fim**                | Um próximo passo de verdade para o papel (responder, ver a escala, marcar um encontro, abrir as pendências)                                                       |

O tour rápido, de quem acabou de chegar, continua com 5 paradas e sem capa.

## Regras

| Regra | O que vale                                                                                                                                                                            |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TG-01 | O roteiro sai das permissões, não do nome do papel. Quem tem um papel personalizado vê exatamente o que ele abre.                                                                     |
| TG-02 | O nome de cada botão no tour é o que está escrito na tela. Um teste percorre o app nos quatro papéis e falha se um botão mudar de nome, sumir ou não estiver no papel que o tour diz. |
| TG-03 | Botão que só aparece em certa hora também é explicado, com "Aparece quando…".                                                                                                         |
| TG-04 | Durante o tour, tocar num botão da tela explica o botão. Não executa. Assim ninguém cancela um encontro para saber o que "Cancelar evento" faz.                                       |
| TG-05 | O tour não grava nada além do que a pessoa já viu, neste aparelho. Só o tour completo conta para o emblema Sobrevoo no cartão do Início, como hoje.                                   |
| TG-06 | "Próximo" fica sempre no mesmo lugar: no pé da tela, no celular; no canto de baixo, à direita, no computador.                                                                         |
| TG-07 | O texto diz o que o botão faz e o que acontece depois. Até 170 letras por botão.                                                                                                      |

## Movimento

Só `transform` e `opacity`, como manda o DESIGN.md.

- **A luz (a mira):** quatro cantos deslizam até o botão e a sombra em volta acompanha (420 ms). São retângulos fixos que mudam por `transform`, sem animar largura nem altura.
- **Trocar de aba:** a mira vai até a aba, um toque pisca nela, a aba troca, e o conteúdo entra do lado para onde se andou. Depois a mira segue para o botão. O conteúdo que entra do lado passa a valer para todas as abas do app, no componente `Abas`, e não só no tour.
- **Trocar de tela:** o tour ganha nome próprio na transição do navegador e fica por cima do começo ao fim. A luz fecha, a tela troca e a luz abre no lugar novo.
- Tocar de novo nunca espera: o passo seguinte interrompe o anterior. Pelo teclado e com movimento reduzido, tudo muda na hora.

## Peso e acessibilidade

- O tour continua fora do JS inicial (hoje 98,3 KB, limite de 100 KB). O estado que a moldura importa fica só com a porta de entrada; o motor, o roteiro e as telas baixam na primeira abertura.
- Diálogo com nome, foco preso e devolvido a quem abriu, setas e Esc, e o texto de cada passo lido por quem usa leitor de tela. "Automático" se pausa a qualquer hora, e o tempo de cada passo vem do tamanho do texto.

## O visitante

- As rotas de preferências e de aparelhos da própria conta passam a aceitar quem só vê eventos, igual às de notificações e alertas. É a conta dele: nenhum dado de outra pessoa entra nisso.
- O perfil continua fora do papel de visitante, como já estava decidido (EM-13). A tela deixa de mostrar um erro e diz o que há ali: a senha, os aparelhos e quando o perfil abre.

## Abordagens

(a) Mira, balão ao lado do botão e um comando fixo no pé da tela (escolhida): o texto fica junto do que explica, e a mão não procura o "Próximo". (b) Manter um cartão só, que anda pela tela: é o de hoje, cobre o que explica e muda o botão de lugar. (c) Uma página de ajuda com a lista de botões: mais barata, mas longe da tela, e a pessoa teria que procurar cada botão sozinha.

## Fora daqui

Vídeo, narração em voz e tour dentro das cenas (cerimônia e revelação do Draft).
