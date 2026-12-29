# Auditoria do aplicativo: visual, animações e funções

Feita em 26/12/2026 sobre a `main` em `2787dce`. **Nada foi alterado no aplicativo:** este documento diz o que foi achado e o que se propõe. O tamanho (P, M ou G) estima o esforço, não o prazo. O que já estava no roteiro ([`docs/07`](07-roadmap-proximas-ondas.md) §6) aparece aqui só quando a auditoria trouxe algo novo sobre ele.

> **Depois da auditoria:** o pacote 1 foi feito no mesmo dia. Os 17 defeitos da seção 1 estão corrigidos, cada um com um teste ([`docs/07`](07-roadmap-proximas-ondas.md) §1, "Os 17 defeitos da auditoria"). O pacote 2 foi feito em 28/12/2026 ("Abrir na hora, mesmo com sinal fraco").

## Como foi feita

- As telas foram abertas no navegador (Chromium), em celular e computador, nos temas claro e escuro, com contas dos quatro papéis e nomes fictícios.
- O desempenho foi medido na versão de produção, com rede 4G lenta e processador 4 vezes mais lento.
- Cada tela foi aberta também sem internet, em telas de 320 a 1440 px e, 18 delas, com letras a 200%.
- **Reproduzido** quer dizer que o defeito aconteceu no teste. **Lido** quer dizer que foi visto no código, sem reproduzir.
- **Não foi conferido:** celular de verdade, iPhone, leitor de tela, placa de vídeo real e a API publicada na VPS.

## O que está bom e deve ficar

- **Fluidez:** rolagem a 60 quadros por segundo em início, pessoas, eventos, Draft, aniversariantes, perfil, financeiro, premiação e encontro, mesmo com o processador 4 vezes mais lento.
- **Animação:** nenhum `transition: all` e nenhuma animação de tamanho ou posição. Interromper gavetas, abas e telas no meio funcionou.
- **Identidade:** a Arena, a estante, o mural, o Draft e as velas são o que dá cara ao app. Nenhuma proposta os troca por algo mais neutro.
- **Letras a 200%:** nenhuma das 18 telas passou a rolar de lado.
- **Acesso por papel:** as 88 rotas de leitura da API foram chamadas sem login e com três papéis. Pessoas, financeiro, escalas e grupos recusam quem é visitante.
- **Bibliotecas:** `npm audit --omit=dev` sem vulnerabilidades. Nenhum link do app leva a uma página que não existe.

## 1. Defeitos (todos corrigidos em 26/12/2026)

As linhas são as da `2787dce`, antes da correção.

| Nº  | O que acontece                                                                                                  | Onde                                                      | Como foi visto |
| --- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | -------------- |
| 1   | Na chamada, com internet lenta, quem já foi marcado volta para a lista                                          | `src/routes/eventos/[id]/+page.svelte:737`                | Reproduzido    |
| 2   | Presença que não foi gravada: o erro aparece no topo da página, fora da tela                                    | `src/routes/eventos/[id]/+page.svelte:861`                | Reproduzido    |
| 3   | O encontro some do Início no minuto em que começa, justo na hora do check-in e da chamada                       | `src/routes/api/inicio/+server.ts:115`                    | Lido           |
| 4   | "Remover" apaga o anexo do encontro sem confirmar                                                               | `src/routes/eventos/[id]/+page.svelte:1402`               | Lido           |
| 5   | "Reativar" um encontro de série vale para um ou para todos, conforme a visita, sem avisar                       | `src/routes/eventos/[id]/+page.svelte:907`                | Lido           |
| 6   | "Comparecimento 0%" com pessoas presentes, quando ninguém confirmou pelo app                                    | `src/routes/api/eventos/[id]/presenca/+server.ts:303`     | Reproduzido    |
| 7   | Aviso rápido tocado no celular não some mais                                                                    | `src/lib/ui/Toaster.svelte:120`                           | Reproduzido    |
| 8   | A gaveta ignora o peteleco que vem depois de um arraste lento                                                   | `src/lib/ui/Gaveta.svelte:118`                            | Reproduzido    |
| 9   | Sem internet, a cópia do Início vale 5 minutos (C2 do roteiro), mas a faixa diz que os dados seguem disponíveis | `src/lib/cache/indexeddb.ts:119`                          | Reproduzido    |
| 10  | "Último aviso" some do Início quando os 10 mais novos são de outros subgrupos                                   | `src/routes/api/inicio/+server.ts:211`                    | Lido           |
| 11  | As setas da busca rápida levam a escolha para fora da parte visível da lista                                    | `src/lib/ui/PaletaComandos.svelte:197`                    | Lido           |
| 12  | Hall, Emblemas e Aniversariantes somem dos visitados recentemente ao reabrir o app                              | `src/lib/recentes.svelte.ts:26`                           | Lido           |
| 13  | Sair da conta não descarta o que ainda estava carregando                                                        | `src/lib/sessao.svelte.ts:226`                            | Reproduzido    |
| 14  | Sem internet, 9 telas mostram o erro e, junto, uma frase falsa de lista vazia                                   | Tarefas, Eventos, Tipos, Escalas, Avisos, Grupos e outras | Reproduzido    |
| 15  | Página que não existe e parte do app que não baixa mostram "Not Found" e "Internal Error", em inglês            | Falta um `src/hooks.client.ts`                            | Reproduzido    |
| 16  | O QR Code do check-in vence com a página aberta e continua como válido                                          | `src/routes/eventos/[id]/+page.svelte:284`                | Lido           |
| 17  | Duas variáveis de CSS que não existem (`--cor-primaria` e `--texto-md`): a cor e o tamanho não são aplicados    | Cadastro de troféu e premiação do ano                     | Lido           |

## 2. Desempenho

| O que foi medido                             | Resultado                                                                          | Proposta                                                                                                                                                         |
| -------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Abrir o app instalado com o servidor lento   | Com 2,5 s por resposta, a tela fica vazia por 2,6 s, e o conteúdo chega em 5,2 s   | Abrir a casca guardada no aparelho e mostrar a última cópia do Início enquanto a nova chega (M). **Feito em 28/12/2026:** 0,1 s, com qualquer demora do servidor |
| Estante do Hall da Fama                      | 445 KB, contra cerca de 200 KB nas outras; processador ~47% ocupado com ela parada | Baixar o 3D só quando um troféu abre ou quando o tema precisa dele (M)                                                                                           |
| Conteúdo que pula ao carregar (CLS, até 0,1) | Ficha da pessoa 0,51 e Menu aberto direto 0,50. As demais, até 0,08 (celular)      | Reservar o espaço do que ainda vai chegar (P). **Feito em 28/12/2026:** até 0,02 nas 36 telas medidas                                                            |
| JavaScript de abertura (limite de 100 KB)    | 98,97 KB; 98,7 KB depois do pacote 2                                               | O mapa de módulos saiu da abertura em 26/12/2026. Falta o menu lateral, que só o computador usa (P)                                                              |
| `/api/inicio` ao abrir                       | Pedido duas vezes                                                                  | Um pedido só, aproveitado pelos dois lugares (P). **Feito em 28/12/2026**                                                                                        |

Sobre o Hall: a poeira que se vê na estante é CSS. Sem a camada 3D do fundo, só 2% dos pontos da tela mudam. O troféu em 3D, a cerimônia e os temas que usam o espaço continuam iguais. A ocupação do processador foi medida sem placa de vídeo; num celular deve ser menor, mas o desenho não para.

## 3. Animações e gestos

| Nº  | Hoje                                                                                                            | Proposta                                                                                                                        | Tam. |
| --- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---- |
| M1  | A gaveta entra em 420 ms e some de uma vez ao fechar                                                            | Sair pelo caminho em que entrou: `translateY(100%)`, 260 ms, `--ease-gaveta`, com o fundo clareando junto. Vale para os 21 usos | P    |
| M2  | Só uma faixa de 20 px arrasta a gaveta                                                                          | Arrastar também pelo título; resistência ao puxar para cima. A velocidade do fim do gesto já veio com o defeito 8               | P    |
| M3  | As fotos em tela cheia não acompanham o dedo                                                                    | A foto segue o dedo para os lados; puxar para baixo fecha                                                                       | M    |
| M4  | O cartão de emblema não sai com o dedo e cobre o título por 6–12 s. O aviso rápido já sai arrastando para baixo | Arrastar para fora dispensa o cartão também; ele passa para perto da barra de baixo                                             | P    |
| M5  | 32 efeitos de passar o mouse ficam presos depois do toque no celular                                            | Colocar em `@media (hover: hover)`, como o `DESIGN.md` já manda                                                                 | P    |
| M6  | Na chamada, a pessoa marcada some da lista num salto                                                            | A linha sai em 160 ms, e as de baixo deslizam em 200 ms (`guardarLugares`, que já existe). O próximo toque não espera           | P    |
| M7  | Da lista para a ficha, a foto desaparece e outra aparece                                                        | A foto da lista viaja até a ficha (240 ms, `--ease-movimento`), com a transição do próprio navegador                            | M    |

Avaliadas e recusadas: cascata nas listas de dados, animação na busca rápida, números que contam no financeiro, paralaxe nas telas do dia a dia, brilho contínuo em cartões e biblioteca de animação nova. São telas de uso repetido: o movimento atrasaria ou pesaria.

## 4. Visual e acessibilidade

- **Contraste abaixo de 4,5:1:** "Membro Eagles" na ficha, no escuro (1,9), iniciais sem foto (3,4), selo "Vencedor" (3,6) e a contagem das listas, no escuro (4,3). (P)
- **Foto da pessoa:** o topo e o menu mostram as iniciais mesmo de quem tem foto. (P)
- **Nomes cortados na estante** ("Vice da Copa F…"), até em tela de 1280 px. (P)
- **Telas de 320 a 360 px:** "Subgrup…" e "Nascimen-to" quebram mal; "Ver minha carta" ocupa até três linhas. (P)
- **O mesmo lugar com dois nomes:** o menu diz "Escalas" e "Avisos"; as telas, "Responsabilidades" e "Comunicação". (P)
- **Notificações:** cerca de 7 linhas de controles antes do primeiro aviso no celular. Um botão de filtros resolve. (P)
- **Botão do Asa** cobre conteúdo no fim das telas: falta espaço embaixo. (P)
- **Letras pequenas:** 9 px no radar e 10 px nos sobrenomes do elenco. O mínimo proposto é 11 px. (P)
- **Áreas de toque baixas:** links de 18 a 34 px em Aniversariantes, Pessoas, ficha, perfil e Frequência. (P)

## 5. Funções, por papel

| Nº  | Para quem | Proposta                                                                                                                                                                                                                                                                                                                        | Tam. |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| F1  | Liderança | **Chamada rápida:** lista compacta com foto, um toque marca "Veio", e um botão marca quem respondeu "Vou". O QR Code vai para uma gaveta                                                                                                                                                                                        | M    |
| F2  | Todos     | **Encontro acontecendo:** o cartão do Início traz o botão da hora: check-in para quem participa, chamada para quem lidera. O selo "Agora" já veio com o defeito 3                                                                                                                                                               | M    |
| F3  | Todos     | **Responder com um toque:** "Sua participação" grava ao escolher, sem o segundo botão, e deixa desfazer                                                                                                                                                                                                                         | P    |
| F4  | Liderança | **Página do encontro conforme o momento:** antes, convidar e escalar; no dia, chamada; depois, fotos e ata. Hoje, o encontro que passou ainda oferece "Enviar convite"                                                                                                                                                          | M    |
| F5  | Todos     | **App sempre atual:** ao voltar para o app, a tela se atualiza sozinha. Antes, só o sino e o menu. **Feito em 28/12/2026**                                                                                                                                                                                                      | P    |
| F6  | Todos     | **Tentar de novo:** botão nas 15 telas (de 34 testadas) que ainda mostram só o erro. Nas outras, veio com o defeito 14. **Feito em 28/12/2026** em todas as telas com dados                                                                                                                                                     | P    |
| F7  | Todos     | **Atalhos no ícone do app:** segurar o ícone abre Próximo encontro, Minha escala ou Asa. No Android; no iPhone, não conferido                                                                                                                                                                                                   | P    |
| F8  | Todos     | **Barra do celular na cor do tema escolhido:** hoje segue o tema do aparelho                                                                                                                                                                                                                                                    | P    |
| F9  | Liderança | **Eventos mais limpos:** tirar "Agendado" e a data repetida de cada cartão; a semana começa em hoje, sem dias vazios no topo                                                                                                                                                                                                    | P    |
| F10 | Todos     | **Nada abre sem estilo:** achado no pacote 1. Se, na primeira visita, só o estilo de uma parte que baixa depois falhar, ela avisa; na segunda tentativa, abre como uma lista crua, até recarregar. Reproduzido na busca rápida. O Menu já estava protegido; pedir o estilo de novo resolveu para todas. **Feito em 28/12/2026** | P    |

## 6. Pacotes, na ordem recomendada

1. **Corrigir os defeitos** (M): a tabela da seção 1, com um teste para cada um. **Feito em 26/12/2026.**
2. **Abrir na hora, mesmo com sinal fraco** (M): casca e última cópia no aparelho, F5, F6, F10, telas que pulam e o pedido repetido. **Feito em 28/12/2026.**
3. **Dia do encontro** (M): F1 a F4, com M6.
4. **Gestos e movimento** (M): M1 a M5 e M7.
5. **Hall leve e acabamento visual** (M): o 3D sob demanda, a seção 4, F7 a F9.
