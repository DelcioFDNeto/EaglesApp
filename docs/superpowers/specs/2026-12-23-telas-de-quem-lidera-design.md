# Telas de quem lidera — design

**Data:** 23/12/2026
**Situação:** aprovado (proposta D22 do roadmap) e implementado em 23/12/2026

## 1. Por quê

Quem lidera usa a página do encontro em momentos diferentes: antes, monta a escala, convida e cobra resposta; na hora, faz a chamada; depois, guarda as fotos. Hoje tudo está numa página só, em sequência. Medida em 23/12/2026 num celular de 390 × 844, com 9 pessoas para marcar:

| Tela                                | Altura   | O que importa começa em                      |
| ----------------------------------- | -------- | -------------------------------------------- |
| Encontro do PG, para quem lidera    | 5.313 px | "Chamada" em 3.683 px (4,4 telas de rolagem) |
| Outro evento, para quem lidera      | 4.594 px | "Chamada" em 2.964 px (3,5 telas)            |
| Encontro do PG, para quem participa | 2.098 px | "Sua participação" na primeira tela          |
| Novo evento                         | 2.762 px | "Criar evento" em 2.570 px (3 telas)         |

A chamada é feita em pé, na porta, com gente chegando. E o formulário pede para rolar por público, respostas e repetição mesmo quando ninguém vai mexer neles.

## 2. O que foi aprovado

| #   | Decisão                                                                                             |
| --- | --------------------------------------------------------------------------------------------------- |
| D22 | **Página do encontro em abas:** a chamada deixa de ficar no fim de uma página comprida.             |
| D22 | **Novo encontro mais curto:** o formulário mostra nome, data e local, com o resto em "Mais opções". |

## 3. Abordagens

- **Página: abas (escolhida).** Um índice no topo que rola até a seção manteria a página comprida. Uma tela separada só para a chamada resolveria a chamada e deixaria o resto como está.
- **Resposta de quem lidera: na primeira aba (escolhida).** Acima das abas, um formulário de resposta aberto empurraria as abas para fora da primeira tela.
- **Quatro abas, com as fotos na primeira (escolhida).** Uma quinta aba, "Fotos", não cabe num celular de 360 px sem esconder as últimas.
- **Formulário: "Mais opções" que abre no lugar (escolhida).** Um passo a passo em telas acrescentaria toques a quem só quer nome, data e local.

## 4. Decisões de construção (minhas, ajustáveis)

### Página do encontro

- **Quem vê as abas:** quem gerencia o encontro, a escala ou a presença. Para os outros a página fica igual, na mesma ordem.
- **O cabeçalho fica sempre à vista,** acima das abas. Editar, Duplicar e Cancelar evento passam a caber numa linha.
- **Encontro:** a resposta e as funções de quem está vendo, o convite, os Momentos e os anexos.
- **Escala:** as categorias do encontro e as outras responsabilidades.
- **Respostas:** quem falta responder primeiro, porque é o que pede ação, e depois quem respondeu.
- **Chamada:** o check-in por QR Code, quando ligado, a chamada e o resultado.
- **Qual abre:** "Encontro". Para quem faz a chamada, de 1 hora antes do começo em diante abre "Chamada". Encontro cancelado abre em "Encontro".
- **Na aba Encontro, os Momentos sobem** para antes do convite a partir dessa mesma hora.
- **A aba fica no endereço** (`?aba=chamada`), como na Administração e no Hall: recarregar e voltar abrem na mesma. O link das fotos no Início (`#momentos`) e o do QR (`?checkin=`) abrem na aba certa.
- **Trocar de aba não perde nada:** o texto do convite que estava sendo escrito e o envio de fotos continuam.
- **"Enviar convite" funciona de qualquer aba.** Se o aparelho não envia a arte junto, a tela vai para a aba do convite.
- **Convite sem arte** deixa de reservar o espaço da arte, que no celular são 360 px de moldura vazia.

### Formulário

- **À vista:** nome, começo e local, com os locais recentes. O botão de criar cabe na primeira tela.
- **Tipo e subgrupo** vão para "Mais opções" quando o app já tem o que sugerir. Quando são obrigatórios e não há sugestão, ficam à vista.
- **"Mais opções" diz o que está valendo:** por exemplo, "PG (Pequeno Grupo), para toda a equipe, com confirmação de presença, não se repete". Assim ninguém cria um encontro com uma escolha que não viu.
- **Erro num campo guardado** abre "Mais opções" e leva até ele.
- **Mudar o começo leva o término junto,** com a mesma duração. Com o término guardado, ele ficaria para trás sem ninguém ver.
- **Mudar o local com o link do mapa do lugar anterior:** a tela avisa e oferece tirar o link.
- **Vale também para Editar e Duplicar.** Na série, a pergunta "só este ou os próximos" continua à vista.

### Publicação

- **Só o app muda.** Sem migração, sem rota nova e sem mudança na API.

## 5. Fora do escopo

- Mudar a página de quem participa.
- Atalho para a chamada no Início.
- Número de pendências nas abas.
- Redesenhar os cartões da chamada.
- Sugerir a data do próximo encontro num evento novo.

## 6. Plano

1. **Abas:** qual abre, no endereço, e a página do encontro.
2. **Formulário:** campos à vista, "Mais opções", término e link do mapa.
3. **Documentos, verificação completa e envio.**

## 7. Decidido durante a construção

- **Enquanto a lista de pessoas chega,** a aba Chamada mostra o carregamento. Sem isso, abria com um resultado vazio que depois saía do lugar.
- **Locais recentes numa linha só no celular,** que corre de lado. Empilhados, seis endereços empurrariam "Criar evento" para fora da tela.
- **O resumo some quando "Mais opções" está aberto.** Os campos já dizem, e o texto mudando de tamanho os tiraria do lugar debaixo do dedo.
- **O aviso do link do mapa não afirma que o lugar mudou.** O app não tem como saber se a pessoa trocou o endereço ou só completou. O texto é "O link do mapa não mudou. Se o encontro é em outro lugar, tire o link."
- **O erro do público vem antes da lista,** onde a pessoa vai escolher, e some quando ela escolhe.
- **Os avisos do CEP e do link** foram para perto do campo que eles preenchem ou do campo em que a pessoa está.
- **Corrigido no caminho,** por estar nas telas do pacote: o nome do botão "Atrasou" para leitor de tela e comando de voz e, no cabeçalho do encontro, o endereço comprido que deixava o alfinete sozinho numa linha e o link "Abrir no Maps", pequeno para o dedo.
- **Fora deste pacote:** um teste mostrou que voltar no instante em que uma tela abre deixa a tela errada. Já acontecia antes e ficou registrado no roadmap (C10).

### Depois, no mesmo celular de 390 × 844

| Tela                                        | Altura            | O que importa começa em                                            |
| ------------------------------------------- | ----------------- | ------------------------------------------------------------------ |
| Encontro do PG na hora, para quem lidera    | 2.413 px          | "Chamada" em 526 px, na primeira tela; o primeiro "Veio" em 911 px |
| Encontro do PG dias antes, para quem lidera | 2.084 px          | "Sua participação" em 543 px                                       |
| Abas Escala e Respostas                     | 1.443 px e 891 px | Logo abaixo das abas                                               |
| Encontro do PG, para quem participa         | 2.098 px          | Igual a antes                                                      |
| Novo evento                                 | 844 px            | "Criar evento" em 597 px, na primeira tela                         |
| Editar evento                               | 844 px            | "Salvar alterações" em 597 px, na primeira tela                    |
