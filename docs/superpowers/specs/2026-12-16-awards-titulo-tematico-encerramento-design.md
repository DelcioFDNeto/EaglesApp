# Eagles Awards: título temático das categorias e encerramento animado — design

**Data:** 16/12/2026
**Situação:** implementado em 16/12/2026 (aprovado em 16/12/2026)

## 1. Por quê

Pedido de 16/12/2026, a partir do protótipo offline enviado (`Premios_Eagles_2026_offline.html`): "Vamos aproveitar alguns elementos de customização presentes nesse protótipo como a adição de títulos antes do nome da categoria como se fossem nome de filmes, episódios e etc geralmente se aplicando somente quando a apresentação for temática mas deve poder ser usada globalmente. Importante também um encerramento tão animado e temático quanto a introdução e entre outros elementos".

Depois: "leia a main pois muitas características já existem lá e iremos acrescentar mais tarde no PR". A main (`05880a5`) já tem vários vencedores por categoria, trilha sonora, textos da introdução no estúdio visual, o painel "Categorias da noite", os temas (inclusive o galáctico) e os efeitos 3D. Falta:

- o título temático;
- um encerramento à altura da abertura e da introdução: hoje a águia vai embora e aparece "Fim da premiação";
- os textos da noite: despedida, mensagem e rodapé.

## 2. Decisões (respostas de 16/12/2026)

| #   | Decisão                                                                                                                                                                                                                                                        |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Cada categoria ganha um **título temático opcional**, digitado no cadastro da premiação. Preenchido, aparece em **qualquer tema**. Vazio, a categoria fica como hoje.                                                                                          |
| D2  | O título aparece **na cerimônia e nos cards de resultados** ("Também nos resultados"). O **selo** no cartão do membro continua só com o nome da categoria.                                                                                                     |
| D3  | **Encerramento**, com a cortina fechada: a águia volta mergulhando e pousa com os louros, fogos dourados, a despedida da noite em dourado e, depois, os **créditos subindo** com cada categoria e quem venceu ("Assim mesmo").                                 |
| D4  | Com **movimento reduzido**, tudo aparece parado: a águia já pousada, sem fogos, e os créditos como lista parada.                                                                                                                                               |
| D5  | Os **textos da noite** ficam no estúdio visual, numa aba nova **"Encerramento"** ao lado de "Intro", e valem para a equipe toda, como os textos da introdução. São quatro: despedida, mensagem, rodapé e créditos ligados ou desligados ("No estúdio visual"). |
| D6  | O trabalho parte da main atual ("Partir da main agora"). **Já feito:** o branch avançou até `05880a5`.                                                                                                                                                         |

Também foram oferecidos e **não** escolhidos: a música, a transição com raios de luz entre as telas e os vários vencedores. A main já tem música e vários vencedores.

## 3. Objetivos, fora do escopo e o que não pode acontecer

- **Objetivos:** D1 a D5.
- **Fora do escopo:**
  - a trilha, os raios de luz e a numeração "NN / TT" do protótipo;
  - textos de despedida próprios de cada tema;
  - textos da noite diferentes por premiação;
  - fotos nos créditos;
  - título temático no selo e na lista "Começar por" da cerimônia.
- **Não pode acontecer:**
  - nomes, fotos ou textos do protótipo entrarem no app. O protótipo tem nomes e fotos reais da equipe e os textos temáticos deste ano; o app ganha os campos, e a equipe escreve os textos;
  - a premiação em rascunho aparecer a quem só vê o Hall por causa do título temático. A regra de hoje vale: o rascunho só aparece a quem gerencia;
  - o cabeçalho das telas de indicados, suspense e vencedor encostar nos cards. No palco de 1280×720, os cards começam em y 236;
  - a equipe perder os textos da noite ao trocar de tema ou ao recarregar a página;
  - mudar algo para quem não preenche nada, fora o encerramento novo e os créditos. Sem título temático, as categorias ficam como hoje.

## 4. Abordagens

**Título temático**

- **Coluna nova na categoria (escolhida).** O título viaja com a categoria na API, no rascunho local, na cerimônia e nos resultados.
- Uma lista na configuração visual da equipe, por posição da categoria: quebra ao reordenar as categorias ou ao trocar de ano.
- Digitar "Título: Nome" no próprio nome: vazaria para o selo e estouraria os 60 caracteres do nome.

**Textos da noite**

- **No estúdio visual, valendo para a equipe (escolhida, D5).**
- Por premiação, em colunas da edição: mais telas, e os textos da introdução já são da equipe.
- Textos fixos: não atende "tão animado e temático quanto a introdução".

**Créditos** (minha escolha)

- **Etapa própria depois do encerramento, com botão (escolhida).** Quem apresenta decide quando os créditos sobem, por exemplo depois de agradecer de viva voz. Com movimento reduzido, é só mais uma tela parada.
- Continuação automática depois de alguns segundos: tira o controle de quem apresenta e complica o movimento reduzido.

## 5. O desenho

### 5.1 Título temático: dados e cadastro

- **Banco:** `award_category.themed_title text NOT NULL DEFAULT ''`, na migração `0044_awards_titulo_tematico.sql`. O `when` do journal tem de ser maior que o da 0043 (`1799200000000`).
- **API:**
  - na resposta, `CategoriaApi.tituloTematico: string`, com `''` quando não há título;
  - na entrada, `tituloTematico: z.string().trim().max(60, 'Use no máximo 60 caracteres.').default('')`.
  - **Sem o campo (app antigo), a categoria fica sem título temático.** É a mesma escolha do `revelarDireto`. Custo: um aparelho com o app antigo em cache que salvar a premiação apaga os títulos.
- **Rascunho local** (`edicao-local.ts`): lê e devolve o campo.
- **Criar a premiação copiando a anterior não copia o título temático** (minha escolha). O tema costuma mudar de um ano para o outro, e copiar obrigaria a apagar campo por campo.
- **Cadastro:** campo "Título temático (opcional)" logo abaixo de "Nome da categoria", com até 60 caracteres. Texto de ajuda: "Aparece acima do nome na cerimônia e nos resultados, como título de filme ou episódio."

### 5.2 Onde o título aparece

| Lugar                                             | Com título temático                                                                                                                                                                        |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Cerimônia, tela da categoria                      | O título temático é o texto grande em dourado, no lugar onde o nome fica hoje. O nome da categoria vem menor logo abaixo, antes de "Categoria N de M".                                     |
| Cerimônia, indicados, suspense e vencedor         | Cabeçalho com o título temático em dourado e, embaixo, o nome da categoria menor, como no protótipo. O cabeçalho pode ficar mais compacto, mas não encosta nos cards.                      |
| Cerimônia, "Categorias da noite"                  | Linha pequena com o título temático acima do nome, nas grades normal e compacta. Na grade densa (muitas categorias), só o nome (minha escolha).                                            |
| Créditos                                          | Acima do nome de cada categoria.                                                                                                                                                           |
| Cards de resultados                               | Linha pequena acima do nome da categoria, na frente e no verso. O nome acessível do card continua começando pelo nome da categoria (minha escolha), e os testes de hoje continuam valendo. |
| Anúncio para leitor de tela, na tela da categoria | "Categoria: {título temático} — {nome}".                                                                                                                                                   |
| Selo, lista "Começar por"                         | Sem mudança: só o nome.                                                                                                                                                                    |

### 5.3 Encerramento

Indo para a frente, sem movimento reduzido:

1. A cortina fecha, como hoje.
2. A águia entra mergulhando por cima e **pousa no centro**, acima dos textos. Os louros brotam em volta dela. No tema galáctico com os recursos temáticos ligados, entra o brasão galáctico no lugar dos louros, como na abertura.
3. **Fogos dourados:** quatro explosões douradas (tipo `ouro`), escalonadas em cerca de 2,5 s e espalhadas na metade de cima. Elas aparecem **por cima da cortina fechada**. Hoje a camada de partículas fica atrás da cortina (z-index 5, contra 6 da cortina). Ela sobe para a frente só no encerramento e nos créditos; as outras etapas continuam como estão. A força dos fogos segue o controle "explosão" do estúdio: no zero, não há fogos.
4. A **despedida** em letras douradas, a **mensagem** embaixo (se houver) e "Eagles Awards {ano}" como assinatura.

- **Voltar** ao encerramento mostra a tela pronta, sem animar, como nas outras etapas.
- **Movimento reduzido:** a águia já pousada, os louros e os textos, sem fogos.
- **Sem som automático novo** (minha escolha). A trilha continua, e a mesa de reações (Aplausos, Fanfarra…) fica à mão.
- A trava contra cliques repetidos continua sendo `tempos.encerramentoMs`.
- **Anúncio para leitor de tela:** a despedida, seguida da mensagem.

### 5.4 Créditos

- **Etapa nova `creditos`**, depois do encerramento, quando os créditos estão ligados e a premiação tem categorias. O botão no encerramento passa a ser **"Ver créditos"**.
- É a **última etapa**: no rascunho, "Publicar resultados" passa a aparecer nela, e não mais no encerramento. Com os créditos desligados, fica tudo como hoje.
- A cortina continua fechada.
- **Conteúdo:**
  - todas as categorias, na ordem, mesmo quando a cerimônia começou por uma delas;
  - em cada uma, o título temático (se houver), o nome da categoria e quem venceu, um por linha, com os nomes como a cerimônia já mostra (pessoa, nome digitado ou grupo);
  - com vários vencedores, todos aparecem;
  - categoria sem vencedor marcado mostra "—" (minha escolha).
- **Fecho:** os louros (ou o brasão galáctico) e "Eagles Awards {ano}". A rolagem **para no fecho**, e a tela não fica vazia enquanto alguém publica.
- **Estilo** (minha escolha): com o estilo de introdução "crawl-star-wars", os créditos sobem em perspectiva, como o crawl. Nos outros estilos, sobem retos, como créditos de cinema.
- **Velocidade:** constante e legível, ajustada pela "velocidade geral" do estúdio. A duração cresce com o número de categorias.
- **Movimento reduzido:** lista parada que cabe no palco, em colunas como o painel "Categorias da noite". Tem de caber com 30 categorias e dois vencedores em cada.
- **Anúncio:** "Créditos da noite". A lista fica na página como lista, para o leitor de tela.
- **Barra de controles:** fica visível na última etapa, como hoje fica no encerramento. Com os créditos ligados, a última etapa são os créditos.

### 5.5 Aba "Encerramento" no estúdio visual

- **Grupo novo `encerramento`** na configuração visual da equipe:

  | Campo       | Limite         | Padrão                                          |
  | ----------- | -------------- | ----------------------------------------------- |
  | `despedida` | 60 caracteres  | "Fim da premiação". Vazia, a tela usa o padrão. |
  | `mensagem`  | 200 caracteres | vazia. As quebras de linha são respeitadas.     |
  | `rodape`    | 80 caracteres  | vazio, ou seja, sem rodapé.                     |
  | `creditos`  | —              | ligado                                          |

- **A aba "Encerramento"** fica depois de "Intro", com os campos Despedida, Mensagem, Rodapé das telas e "Rolar os créditos no fim". Funciona como as outras abas: o ajuste pessoal vale na hora, e quem gerencia usa "Salvar p/ equipe". A fileira de abas tem de continuar cabendo, ou rolando, numa tela de 390 px.
- **`normalizarConfigVisual` passa a mesclar o grupo novo.** Hoje cada grupo é mesclado à mão; sem essa mudança, os textos salvos se perderiam na leitura, tanto os da equipe quanto os do ajuste pessoal.
- **Trocar de tema mantém os textos da noite.** Os temas não trazem textos de encerramento (minha escolha).
- **Rodapé:** pequeno, centralizado embaixo do palco. Aparece nas telas com a cortina aberta entre a abertura e o encerramento: "Categorias da noite", troféus, categoria, indicados, suspense e vencedor. Não aparece na abertura, na introdução, no encerramento nem nos créditos (minha escolha). Não pode encostar nos cards, na grade de troféus nem na grade de categorias.

## 6. Testes esperados

- **Unitários:**
  - a sequência com créditos: depois do encerramento, só com categorias, e também quando a cerimônia começa por uma categoria;
  - o rótulo "Ver créditos";
  - os padrões e limites do grupo `encerramento`;
  - a mescla em `normalizarConfigVisual`;
  - trocar de tema mantém os textos;
  - o campo `tituloTematico` na entrada: padrão `''`, espaços nas pontas removidos e limite de 60;
  - o servidor grava e devolve o título;
  - a cópia do ano anterior não leva o título.
- **E2E novo (`18-…`):**
  - o título temático digitado no cadastro aparece na cerimônia com o nome;
  - o cabeçalho dos indicados termina acima do primeiro card (medido pelas caixas);
  - o encerramento mostra a despedida escrita na aba "Encerramento";
  - os créditos mostram o título, a categoria e o vencedor;
  - publicar a partir dos créditos funciona;
  - o card de resultados mostra o título;
  - com movimento reduzido, os créditos ficam parados e cabem no palco.
- **E2E 10:** o laço que avança até "Publicar resultados" ganha uma etapa a mais (os créditos). Se faltar tentativa, o laço aumenta; o que o teste confere continua o mesmo.

## 7. O que fica para quem constrói

- Tamanhos, posições, tempos das animações e a arte do pouso. Sugestão: o mergulho com `aguia-mergulho.webp`, a mesma arte da abertura, e o pouso com `aguia-asas-abertas.webp`.
- Como subir a camada de partículas acima da cortina só no encerramento e nos créditos.
- A velocidade exata dos créditos.
- Onde o rodapé é desenhado (na página, fora da cena, evita que ele pisque a cada etapa).
- Cada lugar que hoje decide por `etapa.tipo === 'encerramento'` decide também o que fazer com `creditos`: a página da cerimônia, o `Palco`, a camada 3D e o `controle.ts`, onde `DURACAO_ETAPA_MS` exige a chave nova (sugestão: 2000 ms, como a introdução).
- Os nomes de componentes e classes.
