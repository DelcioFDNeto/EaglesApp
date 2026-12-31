# Abrir na hora, mesmo com sinal fraco — design

**Data:** 28/12/2026
**Pedido:** "Fazer pacote 2", o item 2 da ordem sugerida na [auditoria](../../09-auditoria-visual-animacoes-funcoes.md): casca e última cópia no aparelho, F5, F6, F10, telas que pulam e o pedido repetido.

## O que há hoje, medido

App já instalado, no build de produção, com o servidor levando o mesmo tempo em cada resposta:

| Cada resposta leva | Primeira pintura | Conteúdo do Início |
| ------------------ | ---------------- | ------------------ |
| 20 ms              | 120 ms           | 197 ms             |
| 400 ms             | 472 ms           | 936 ms             |
| 2.500 ms           | 2.572 ms         | 5.124 ms           |

- A tela fica vazia porque a página é pedida à rede, sem prazo, mesmo com todos os arquivos dela no aparelho. A cópia do Início só aparece depois que o pedido falha.
- `/api/inicio` sai duas vezes: a moldura e a tela pedem cada uma o seu.
- Se sai uma versão nova com o app aberto, os arquivos da que está aberta são apagados. A tela seguinte só abre porque o SvelteKit recarrega tudo depois do erro.
- O estilo que falha uma vez não é pedido de novo. A busca rápida abre como uma lista crua na segunda tentativa. Numa tela é pior: ela é pedida quando o dedo encosta e de novo quando toca, então **uma falha só já abre a tela crua**.
- Saltos: Menu aberto direto, 0,50 no celular e 0,21 no computador. Ficha da pessoa, 0,23 no celular.

## Regras

| Regra | O que vale                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AN-01 | **A casca abre do aparelho.** A página vazia do app, igual para todas as telas e sem dado de ninguém, é guardada na instalação e responde a toda abertura. Só é guardada se todos os arquivos que ela pede são da mesma versão.                                                                                                                                                                                         |
| AN-02 | **A versão nova entra na próxima troca de tela.** Ela baixa em segundo plano. A tela aberta continua com a dela, cujos arquivos ficam no aparelho até a publicação seguinte. Quando a pessoa toca num link para outra tela, o endereço abre do zero, já na versão nova. Só link: depois de salvar algo, o aviso "Salvo" não pode sumir.                                                                                 |
| AN-03 | **A última cópia do Início aparece na hora**, e a resposta entra no lugar dela, sem esqueleto e sem empurrar nada. Se a resposta demora mais de meio segundo, a tela diz que está atualizando e de quando é a cópia. Se falha, vale o aviso de hoje, com "Tentar de novo".                                                                                                                                              |
| AN-04 | **Um pedido só para quem pede o mesmo ao mesmo tempo.** Depois que a pessoa grava qualquer coisa, a resposta que já vinha não serve para quem pedir em seguida.                                                                                                                                                                                                                                                         |
| AN-05 | **Leitura tem prazo:** 20 segundos para a resposta começar. Sem ele, com a conexão parada, "Tentar de novo" nunca apareceria. Gravação não tem: cancelar deixaria a dúvida se salvou. Baixar um arquivo grande não é cortado, porque o prazo é só até a resposta começar.                                                                                                                                               |
| AN-06 | **Ao voltar, a tela se atualiza sozinha:** depois de 30 segundos fora, ou quando a internet volta. Troca no lugar, sem esqueleto, sem perder a rolagem nem o que foi digitado. Com uma janela aberta, um campo em uso ou um formulário já preenchido, não mexe. Se a resposta não vem, fica o que estava, sem aviso. Quando é o Asa que grava algo, a falha aparece, porque o que está na tela ficou velho com certeza. |
| AN-07 | **Toda tela que busca dados tem "Tentar de novo"**, no lugar do conteúdo que não veio, e ele nunca vira "Nenhum…". Na página do encontro e no Hall, cada parte diz a sua falha. Se a falha foi depois que a tela já mostrava algo, isso fica, com o erro em cima. Um teste lista as telas e falha se uma nova nascer sem isso ou sem a AN-06.                                                                           |
| AN-08 | **Nada abre sem estilo.** O estilo que falhou é esquecido e pedido de novo na tentativa seguinte, e quem toca enquanto ele ainda vem espera por ele. Vale para as telas e para as partes que baixam depois.                                                                                                                                                                                                             |
| AN-09 | **O que ainda vai chegar tem lugar:** o Menu espera saber quem é a pessoa antes de mostrar os módulos, a ficha espera as partes dela, pedidas todas juntas, e o menu lateral do computador guarda o lugar da saudação.                                                                                                                                                                                                  |
| AN-10 | **O que a pessoa gravou aparece na hora.** A tela mostra o que foi salvo sem esperar a releitura, e a próxima edição parte dali. A resposta que chega depois não mexe num formulário aberto nem no que ainda não foi salvo.                                                                                                                                                                                             |

## O que muda para quem publica

Ao abrir o app depois de uma publicação, a pessoa vê a versão anterior por alguns segundos, enquanto a nova baixa. A nova aparece no toque seguinte num link. Isso vale depois desta: ela mesma já aparece na primeira abertura, porque o app antigo ainda pede a página à rede. O navegador procura versão nova a cada abertura, e o app também procura quando a pessoa volta a ele, no máximo uma vez por hora.

O app antigo com a API nova, e o contrário, já precisavam funcionar, porque os dois são publicados separados. Trocar o endereço da API passa a exigir o antigo no ar por mais alguns dias.

## Caminhos descartados

- **Pedir a página à rede com um prazo curto e só então usar a guardada.** A versão nova chegaria na primeira abertura, mas toda abertura com sinal fraco esperaria o prazo inteiro, e logo depois de publicar ainda faltaria baixar os arquivos antes de mostrar algo.
- **Recarregar sozinho quando a versão nova chega.** Apagaria o que a pessoa está escrevendo.
- **Guardar a última cópia de todas as telas.** Fica mais dado da equipe no aparelho, e cada tela precisaria dizer o que não vale sem internet. O Início responde ao que se procura ao abrir o app.
- **Pôr o estilo dentro do código de cada parte**, como o Menu do celular. Resolve uma por uma, repete estilo e não alcança as telas.

## Como se confere

Testes de unidade do service worker inteiro (instalar, trocar de versão, abrir, sem rede), da cópia, do prazo, do pedido único e da volta. O conserto do estilo é testado num build de verdade. No navegador, E2E para a cópia, a volta e as falhas. A abertura, a troca de versão e os saltos são medidos no build de produção, antes e depois.

Depois, nas mesmas três velocidades: conteúdo do Início em 136, 106 e 115 ms, com um pedido só. A versão nova assume em cerca de 0,4 s com a rede local, e entra no toque seguinte sem pedir nada à rede. Nenhuma das 36 telas medidas passa de 0,02 de salto, no celular e no computador.
