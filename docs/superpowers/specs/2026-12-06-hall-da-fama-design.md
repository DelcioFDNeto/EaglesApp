# Hall da Fama: estante de troféus e Eagles Awards

**Data:** 06/12/2026
**Status:** aprovado em 06/12/2026
**Plano:** `docs/superpowers/plans/2026-12-06-hall-da-fama.md`
**Abordagem escolhida:** C, "tudo numa entrega só" (decisão do usuário em 06/12/2026)
**Projeto 3 de 4:** depois do polimento das telas internas e do financeiro (feitos) vem este; depois,
o assistente de IA.
**Protótipos:** canvas privado "Hall da Fama — protótipos de animação"
(https://claude.ai/artifact/EnqGBe3qo8hTh53im1QuYb), página "Versão 2". O código das animações está
nos arquivos `EstanteGeral.dc.html`, `EstanteDetalhe.dc.html`, `ArteDoEvento.dc.html` (forma 2),
`Cerimonia.dc.html` e `ResultadosCards.dc.html`, copiados para
`docs/superpowers/prototipos/hall-da-fama/`. `ResultadosLista.dc.html` foi descartado (o usuário
escolheu os cards). A página "Primeira rodada" guarda as ideias que não seguiram.

## Por quê

Os Eagles querem um lugar no app para guardar e celebrar duas coisas:

- **As conquistas da equipe inteira:** vitória no acampamento (o Outside), vitória em eventos da
  igreja e outras. Cada uma com o seu ícone e com fotos. Exemplo do usuário: no Outside do ano
  passado o tema era "Sacrifício", com uma arte própria, e a ideia é essa arte aparecer junto do
  troféu.
- **O Eagles Awards:** no último PG do ano, os líderes e os conselheiros dão destaques e títulos a
  membros pelo que fizeram no Outside ou nos PGs. A premiação é apresentada na TV ou no projetor.

Os dois guardam também os anos anteriores. O usuário pediu animações chamativas e uma estante com
profundidade, separada das conquistas que o app já tem (os avisos de "primeira vez" em
`src/lib/conquistas`). Para o Eagles Awards, pediu uma cerimônia de cortina elaborada, com textura
realista, pensada como um módulo próprio, e uma tela só para ver quem ganhou o quê em cada ano.

## Objetivos

1. Uma estante de troféus da equipe, com profundidade e luz, em duas visões: a geral (todas as
   prateleiras) e a detalhada (um troféu por vez).
2. Cada troféu com um desenho único (forma, emblema e metal) e, quando houver, a arte do evento num
   quadro dourado ao lado dele, mais uma galeria de fotos.
3. O Eagles Awards de cada ano: categorias, indicados e vencedores cadastrados por líderes e
   conselheiros, apresentados numa cerimônia de cortina na TV.
4. Os resultados de cada ano em cards, para todos os membros, e um selo no cartão de jogador de quem
   ganhou.
5. Anos anteriores registráveis nos dois lados.
6. Animações chamativas, com a versão calma para quem usa movimento reduzido.

## Fora do escopo

- Votação dos membros: quem escolhe indicados e vencedores são os líderes e os conselheiros.
- A retrospectiva completa do ano (fotos e momentos). A cerimônia só abre com os troféus que a equipe
  ganhou no ano.
- Controlar a cerimônia pelo celular. O controle é pelo teclado ou pelo passador de slides do
  notebook ligado à TV.
- Som na cerimônia (rufar de tambores, música).
- Troféus individuais: a estante é só da equipe; o que é de uma pessoa vai para o Eagles Awards.
- Avisar os membros (notificação) quando os resultados saírem.
- Compartilhar os resultados no WhatsApp ou em redes sociais.
- Mudar o módulo de Conquistas que já existe.

## O que faria isto falhar, mesmo funcionando

- Um membro descobrir um vencedor antes da cerimônia, por qualquer tela ou resposta da API.
- A cerimônia travar, ou depender da internet do local, no meio da apresentação.
- Animações que engasgam no celular comum ou no notebook da cerimônia.
- A estante ficar genérica, sem a profundidade e a luz dos protótipos.
- A foto de alguém aparecer onde o app hoje não mostraria.
- O Início ficar mais pesado.

## Restrições

- **Permissão em toda rota:** `tests/unit/rotas-declaram-permissao.test.ts` exige `authorize(...)` ou
  `can(...)` em todo `+page.server.ts` e `+server.ts`. A tela esconde, mas quem barra é a API.
- **Papéis vivem no banco:** `roles.ts` é só a semente da primeira instalação. Permissão nova entra
  por migração, como na `0021_suporte_contas.sql`: insere em `permission` e concede em
  `role_permission` pelos papéis do sistema, por chave.
- **Arquivos no banco:** `file_asset` guarda o arquivo em base64 (`data_base64`), até 3 MB por envio.
  Muitas fotos pesam no banco; por isso os limites deste documento.
- **Foto de perfil e consentimento (ADR 0003):** a foto de um menor só é gravada com o consentimento
  `foto`, e a revogação apaga a foto (RN-34). O Hall usa a foto de perfil que existir no momento e
  nunca guarda cópia dela.
- **Anonimização (LGPD):** a pessoa anonimizada passa a ter o nome `NOME_CADASTRO_ANONIMIZADO`. O
  Hall mostra sempre o nome atual da pessoa e nunca guarda cópia do nome de quem tem cadastro.
- **Peso:** JS inicial do Início abaixo de 100 KB (`node deploy/peso-inicial.mjs`). O Hall fica nas
  próprias rotas e não entra no Início.
- **E2E e limite de login:** 20 logins por IP a cada 5 minutos (`ratelimit.ts`). Os testes novos
  entram com `entrarComo`, que reaproveita a sessão de cada pessoa.
- **Fonte de títulos:** o app tem só o Archivo Regular e o Bold, auto-hospedados
  (`static/fonts`). Os protótipos usaram versões mais largas e mais grossas, que o app não tem.
- **Temas e movimento:** o app tem tema claro e escuro e respeita o movimento reduzido
  (`movimentoReduzido()` em `src/lib/transicoes.ts` e a media query no CSS).
- **Nome:** "conquista" já é o nome dos avisos de primeira vez. No Hall, as palavras são "troféu" e
  "prêmio".

## O que existe hoje (base para o desenho)

- **Menu:** `src/lib/navegacao.ts` monta o menu pelas permissões. A barra do celular mostra os quatro
  primeiros itens do "dia a dia" e um "Mais". Cada módulo tem um ícone (`NomeIcone`) e uma cor
  (`--mod-*` em `tokens.css`).
- **Permissões:** catálogo em `src/lib/server/policy/permissions.ts`; papéis do sistema em
  `roles.ts`: líder, conselheiro, membro, visitante e o Master, que tem o catálogo inteiro.
- **Arquivos:** `POST /api/arquivos` confere a permissão por escopo; `GET /api/arquivos/[id]` também
  confere por escopo e responde com `Cache-Control: private, max-age=3600`. Escopos de hoje:
  `perfil_foto`, `comprovante`, `evento_anexo` e `consentimento`. Só `perfil_foto` passa por
  `comprimirParaWebP` (800 px de largura máxima por padrão).
- **Eventos:** tabela `event` (título, início, subgrupo, público e situação).
- **Pessoas:** `person` (nome, nascimento, `deleted_at`, `anonymized_at`) e
  `person_profile.photo_url`.
- **Cartão de jogador:** `src/lib/cadastro/CartaoEagles.svelte`, no Perfil e no cadastro pelo link.
  Já tem uma fileira de selos (idade e região).
- **Migrações:** SQL escrito à mão em `src/lib/server/db/migrations`. A última é a 0033.

## Abordagens consideradas

As escolhas técnicas têm um caminho só, e foram decididas assim: tudo dentro do app atual (mesmo
login, banco e envio de fotos); troféus, emblemas e o quadro desenhados pelo próprio app, em SVG,
como nos protótipos; a cerimônia é uma página do app em tela cheia, aberta no navegador do notebook.
A escolha do usuário foi a ordem de entrega:

| Abordagem                               | Como fica                                                                                             | Troca                                                                       |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| A) Eagles Awards primeiro               | Primeiro cadastro, cerimônia, resultados e selo; depois a estante e a abertura com os troféus do ano. | A cerimônia fica pronta antes; a abertura com troféus pode faltar no 1º PG. |
| B) Troféus primeiro                     | A ordem inversa.                                                                                      | Só faz sentido se a premiação deste ano não usar o app.                     |
| **C) Tudo numa entrega só (escolhida)** | Estante, Eagles Awards, cerimônia, resultados e selo juntos.                                          | Menos idas e vindas; nada fica pronto antes do conjunto.                    |

Escolha do usuário: **C**.

## O desenho

### 1. Onde fica e quem vê

- **Menu:** item "Hall da Fama" na seção "dia a dia", depois de Aniversariantes, para não mudar a
  barra do celular. Ícone de troféu novo e uma cor de módulo dourada que não se confunda com a do
  Financeiro.
- **Telas:** `/hall-da-fama` tem duas abas, Troféus e Eagles Awards. Em Troféus, uma chave alterna
  as visões Geral e Detalhe, como no protótipo.
- **Permissões novas:**
  - `hall.view`, "Ver o Hall da Fama": líder, conselheiro e membro;
  - `hall.manage`, "Gerenciar troféus e o Eagles Awards": líder e conselheiro.
- O visitante não vê o Hall. O Master tem tudo, como sempre.

### 2. Estante: visão geral

- Um armário de madeira com uma prateleira por ano que tem troféus, a mais recente no topo. Ano sem
  troféu não aparece.
- Cada prateleira é um nicho em perspectiva (fundo, teto, laterais e piso), com fita de LED que
  acende, brilho no fundo, poeira no ar, reflexo passando no vidro e uma placa de latão com o ano.
- Ao abrir, os troféus sobem para o lugar, e um brilho percorre cada um de tempos em tempos.
- **Troféu com arte:** um quadro dourado com a arte inteira fica ao lado do troféu, um pouco atrás
  dele (forma 2 do protótipo `ArteDoEvento`).
- **Mais troféus do que cabem:** a prateleira rola para o lado, com as paredes do nicho paradas.
- Tocar num troféu abre a visão detalhada daquele troféu.
- **Sem nenhum troféu:** a tela vazia com a águia. Para quem gerencia, com o botão "Cadastrar
  troféu".

### 3. Estante: visão detalhada

- Um troféu por vez, num pedestal com holofote. O troféu pousa, balança de leve e solta brilhos.
- **Com arte:** o quadro fica pendurado na parede do nicho, com uma luz de quadro, e o pedestal vai
  para o lado (forma 2 do protótipo).
- Abaixo do nicho:
  - nome, ano e evento. O evento vira link quando é da agenda do app e a pessoa pode vê-lo; senão,
    é só texto;
  - o texto sobre a conquista;
  - a galeria. Tocar numa foto abre em tela cheia, e dá para passar para o lado;
  - a posição ("3 de 7") e as setas de anterior e próximo, na ordem da estante. Deslizar para o lado
    faz o mesmo.
- Tocar na arte abre a arte inteira em tela cheia.
- Quem gerencia vê "Editar" e "Apagar".

### 4. Cadastro de troféu (`hall.manage`)

- **Campos:**
  - nome (obrigatório);
  - ano (obrigatório; não aceita ano futuro);
  - evento (opcional): escolhido da agenda do app ou digitado, para os antigos;
  - forma, emblema e metal (obrigatórios; o metal começa em ouro), com prévia do troféu enquanto se
    escolhe;
  - arte do evento (opcional, uma imagem);
  - texto sobre a conquista (opcional);
  - fotos (opcional, até 8).
- **Coleção inicial:** pelo menos as formas taça, medalha e escudo e os emblemas barraca, igreja,
  estrela e chama dos protótipos, nos metais ouro, prata e bronze. Quem constrói pode acrescentar
  outros no mesmo traço.
- **O quadro acompanha o formato da arte:** em pé, quadrado ou deitado.
- Dentro do ano, os troféus ficam na ordem em que foram cadastrados.
- Apagar pede confirmação e apaga a arte e as fotos junto.

### 5. Eagles Awards: cadastro (`hall.manage`)

- **Uma premiação por ano**, em rascunho até ser publicada. Ao criar, dá para começar vazia ou
  copiar as categorias do ano anterior (só os nomes e a ordem).
- **Categoria:** nome e posição. A ordem das categorias é a ordem da cerimônia, ajustável.
- **Registros de uma categoria:** de 1 a 6 para publicar. No rascunho, uma categoria pode ficar
  ainda sem registros. Cada registro é:
  - uma pessoa do app;
  - um nome digitado, para quem não tem cadastro (alguém que já saiu, por exemplo);
  - ou um grupo, como uma dupla, com até 4 pessoas e/ou nomes e, se quiser, um nome para o grupo.
- **Vencedor:** exatamente um registro por categoria.
- **Título direto:** uma categoria com um registro só não tem indicados. Na cerimônia, ela vai da
  categoria ao suspense, sem a etapa dos indicados.
- **Publicar resultados:**
  - fica no fim da cerimônia e também aqui no cadastro, para anos passados que não terão cerimônia;
  - exige vencedor em todas as categorias;
  - pede confirmação;
  - dá para voltar a premiação para rascunho, e editar continua possível depois de publicar.
- **Anos passados:** cria-se a premiação do ano, cadastram-se as categorias e os vencedores (os
  indicados são opcionais) e publica-se.
- **Apagar a premiação inteira:** só em rascunho, com confirmação. A publicada volta a rascunho
  antes.

### 6. Cerimônia (`hall.manage`)

- Abre pelo cadastro da premiação ("Abrir cerimônia"), numa página própria em tela cheia, sem o
  menu do app. Funciona com a premiação em rascunho (ensaio) e com a publicada (para reapresentar).
  Membros não a acessam.
- **Preparar:**
  - antes de começar, a página baixa tudo: os dados e todas as imagens (fotos dos indicados e
    troféus do ano). Mostra o progresso e só libera "Começar" quando terminar;
  - daí em diante, nada depende da rede; só "Publicar resultados" precisa da internet e, se falhar,
    pode ser tentado de novo;
  - a tela de preparo permite começar a partir de qualquer categoria, para retomar se o notebook
    fechar no meio da apresentação;
  - mostra o que falta (categoria sem vencedor) sem impedir o ensaio.
- **Sequência:**
  1. abertura com a cortina fechada e "Eagles Awards {ano}";
  2. os troféus que a equipe ganhou naquele ano, num palco atrás da cortina. Pula se o ano não tem
     troféu;
  3. para cada categoria: a categoria, os indicados (pula no título direto), o suspense com um foco
     de luz procurando entre os indicados, e o vencedor com confete e raios. Depois a cortina fecha
     e reabre na próxima;
  4. o encerramento, com "Publicar resultados" se a premiação ainda for rascunho.
- **Categoria ainda sem vencedor** (só acontece no ensaio): na hora da revelação aparece "Vencedor
  ainda não definido"; sem registros, ela também pula os indicados.
- **Controles:**
  - seta para a direita, espaço e Page Down avançam. O passador de slides costuma mandar Page Down
    ou as setas;
  - seta para a esquerda e Page Up voltam, sem repetir o suspense;
  - F entra e sai da tela cheia; Esc sai;
  - os botões na tela (canto de baixo) servem para o mouse e somem depois de alguns segundos parado.
- **Visual:** o do protótipo `Cerimonia.dc.html`:
  - veludo com textura, bandô com drapeados e franja, abraçadeiras, luzes na beira do palco e o
    holofote que vaga sobre a cortina fechada;
  - desenhado em 1280×720 e ajustado a qualquer tela 16:9, com faixas pretas nas outras proporções;
  - de 2 a 6 indicados por categoria, com o retrato que couber.
- **Retratos:** a foto de perfil, se a pessoa tiver; senão, as iniciais na moldura dourada. Grupo:
  os rostos lado a lado, com o nome do grupo se tiver um, ou os nomes ligados por "e".
- **Leitores de tela:** a cerimônia anuncia cada etapa numa região `aria-live`, como no protótipo.

### 7. Resultados (aba Eagles Awards, `hall.view`)

- Como no protótipo `ResultadosCards.dc.html`:
  - escolha do ano, só entre os publicados, do mais recente para o mais antigo;
  - a faixa "Eagles Awards {ano}" e os cards em duas colunas, distribuídos na tela. O último fica
    centralizado quando sobra um;
  - cada card tem a luz dourada correndo na borda, a coroa de louros em volta do retrato, a
    categoria e o vencedor;
  - tocar vira o card e mostra os indicados, com o vencedor marcado por estrela. Num título direto,
    ou num ano em que só o vencedor foi registrado, o verso diz isso.
- **Rascunhos nunca aparecem aqui**, nem para quem gerencia. Ficam só no cadastro.
- **Sem nenhum ano publicado:** a tela vazia com a águia; para quem gerencia, com "Criar premiação".

### 8. Selo no cartão de jogador

- Depois de publicada a premiação, quem venceu ganha um selo dourado no cartão de jogador
  (`CartaoEagles`), com a categoria e o ano. Com mais de um prêmio, aparece o mais recente: o do
  ano mais recente e, no mesmo ano, o da categoria que vem primeiro na cerimônia.
- Em grupo vencedor, cada pessoa do grupo ganha o selo.
- Nome digitado não tem cartão, então não tem selo.

### 9. Dados (decisões técnicas)

- **`trophy`:** equipe, nome, ano, evento (`event_id`, opcional; ao apagar o evento, fica vazio),
  nome digitado do evento (opcional), forma, emblema, metal, arte (`file_asset`, opcional), texto,
  quem cadastrou e datas.
- **`trophy_photo`:** troféu, arquivo e posição. No máximo 8 por troféu, conferido na API.
- **`award_edition`:** equipe, ano (único por equipe), situação (`rascunho` ou `publicada`), quando
  e por quem foi publicada.
- **`award_category`:** premiação, nome e posição.
- **`award_entry`** (registro): categoria, nome do grupo (opcional), se venceu e posição. Índice
  único parcial garante no máximo um vencedor por categoria. No máximo 6 por categoria, conferido na
  API.
- **`award_entry_member`:** registro, pessoa (`person_id`) ou nome digitado (exatamente um dos dois)
  e posição. No máximo 4 por registro.
- **Nomes:** de quem tem cadastro, lidos sempre de `person` (nada de cópia). Pessoa removida
  continua aparecendo pelo nome, como acontece com presença e históricos; a anonimizada aparece como
  "Cadastro excluído" (`NOME_CADASTRO_ANONIMIZADO`).
- **Arquivos:** escopos novos `trofeu_arte` e `trofeu_foto`.
  - Enviar pede `hall.manage`; abrir pede `hall.view`; apagar pede `hall.manage`, além da regra de
    hoje (quem enviou ou `settings.manage`).
  - As duas imagens passam por `comprimirParaWebP` com até 1200 px de largura, para ficarem nítidas
    em tela cheia.
- **Segredo dos resultados:** para quem só tem `hall.view`, a API devolve apenas premiações
  publicadas. Nada de rascunho sai do servidor para essa pessoa (nem categorias, nem indicados).
- **Migração 0034:**
  - cria as tabelas;
  - insere `hall.view` e `hall.manage` e concede aos papéis do sistema, por chave, como na 0021;
  - atualiza `permissions.ts` e `roles.ts` para as equipes novas;
  - papéis personalizados não recebem as permissões novas sozinhos: a liderança acrescenta em
    Administração, se quiser.
- **Auditoria:** cadastrar, editar e apagar troféu; criar premiação; publicar e voltar a rascunho.
  Registra como os outros módulos.
- **API:** pontos novos para troféus, premiações, cerimônia e resultados. O formato fica com o
  plano.

### 10. Visual

- **Fonte:** segue os protótipos da página "Versão 2". O código de cada animação está nos arquivos
  `.dc.html` citados no topo.
- **Cenas sempre escuras:** a estante, a cerimônia e os cards continuam escuros nos dois temas,
  porque são um palco. Cabeçalho, abas e formulários seguem o tema do app.
- **Títulos:** no Archivo Bold que o app já tem, sem as versões largas do protótipo.
- **Movimento reduzido:** a versão calma mostra o estado final de cada animação, como nos
  protótipos. A cerimônia segue a configuração do aparelho em que roda.
- **Desempenho:** animações só em `transform` e `opacity`. A textura de veludo (filtro SVG) fica só
  na cerimônia, nunca nas telas do celular.
- **Tamanhos:** feito primeiro para 360 px. No computador, a estante fica centralizada com largura
  máxima.

### 11. Verificação

- **Unitários:**
  - a sequência da cerimônia, inclusive pular os troféus num ano sem troféu, pular os indicados num
    título direto e começar por uma categoria;
  - as regras dos registros: de 1 a 6, um vencedor, grupo de até 4;
  - o selo mais recente;
  - o limite de 8 fotos;
  - o ano que não aceita futuro.
- **Integração (API):**
  - o membro não recebe premiação em rascunho, por nenhum ponto;
  - o membro não cadastra nem edita;
  - o visitante não vê o Hall;
  - os escopos novos de arquivo pedem as permissões certas;
  - publicar exige vencedor em todas as categorias;
  - apagar o troféu apaga as fotos e a arte.
- **E2E**, com `entrarComo`:
  - cadastrar um troféu com arte e foto e vê-lo na estante;
  - criar uma premiação com duas categorias (uma com indicados e um título direto);
  - percorrer a cerimônia até o fim pelo teclado e publicar;
  - o membro vê os cards e o selo no Perfil.
- **Checagens:**
  - `format:check`, `check`, `npm test`, os dois builds e o peso;
  - capturas em 360, 390 e 1440 px, nos temas claro e escuro;
  - a cerimônia em 1280×720 e 1920×1080.
- **Documentos:** o Hall da Fama entra em "O que já está entregue" no roadmap
  (`docs/07-roadmap-proximas-ondas.md`).

## Decisões tomadas por quem constrói (para o usuário conferir)

1. **O visitante não vê o Hall da Fama.** Só membros, conselheiros e líderes.
2. **Uma permissão para ver e uma para gerenciar,** que vale para os troféus e para o Eagles Awards
   juntos.
3. **Rascunhos nunca aparecem na aba de resultados,** nem para líderes, para ninguém ver um vencedor
   por cima do ombro de quem gerencia.
4. **"Publicar resultados" também fica no cadastro,** para anos passados que não terão cerimônia. E
   dá para voltar a rascunho.
5. **Ano com mais troféus do que cabem:** a prateleira rola para o lado.
6. **O quadro acompanha o formato da arte** (em pé, quadrado ou deitado), em vez de cortar a arte
   para caber.
7. **Cenas sempre escuras,** nos dois temas.
8. **Títulos no Archivo Bold** que o app já tem. Os protótipos usaram versões mais largas e mais
   grossas.
9. **A cerimônia segue o movimento reduzido** do notebook em que roda.
10. **A cerimônia pode começar de qualquer categoria,** para retomar se algo der errado no meio.
11. **Dá para ensaiar sem vencedor definido;** só publicar exige todos.
12. **Grupo de até 4 pessoas,** e o selo vai para cada uma delas.
13. **Arte e fotos com até 1200 px de largura** (a foto de perfil usa 800).
14. **Ano do troféu e da premiação não pode ser futuro.**
15. **Premiação só se apaga em rascunho.**
16. **Papéis personalizados não ganham as permissões novas sozinhos;** os papéis do sistema (líder,
    conselheiro e membro) ganham pela migração.

## Fica com quem constrói

- Os nomes das rotas internas e o formato dos pontos da API.
- Como o nicho em perspectiva se ajusta a larguras maiores.
- Os emblemas e as formas a mais da coleção, no mesmo traço.
- O arranjo de 2 a 6 indicados na tela da TV e os rostos de um grupo.
- O palco dos troféus do ano na cerimônia, dentro do visual da cortina.
- Os textos exatos e o ajuste fino de espaço, dentro dos limites acima.
