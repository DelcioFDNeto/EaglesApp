# Eventos: convite com arte, categorias do PG e momentos — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** PG organizado por categorias (pessoa do app ou nome digitado), convite com arte limpa e envio pelo celular, e galeria de fotos e vídeos guardada e limpa num container isolado na VPS.

**Architecture:** As categorias são tipos de responsabilidade ligados a um tipo de evento; a escala passa a aceitar nome digitado no lugar de pessoa. Um serviço novo (`src/midias/`, Node + sharp + ffmpeg) roda em container próprio, sem internet, e é o único lugar que abre arquivo enviado: limpa imagens na hora e converte fotos e vídeos da galeria numa fila. A API conversa com ele por HTTP interno com chave, guarda no banco só os dados das mídias e entrega os arquivos por links assinados de 30 minutos.

**Tech Stack:** SvelteKit 2 (Svelte 5 runes), TypeScript, zod, Drizzle/Postgres (PGlite nos testes), sharp, ffmpeg/ffprobe, `node:http`, Docker Compose, rclone, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-10-eventos-convite-categorias-momentos-design.md`

## Global Constraints

- Categorias iniciais do tipo `pg`, nesta ordem (`ordem` 1 a 5): `Convite`, `Dinâmica`, `Momento de oração`, `Mensagem`, `Divisão das comidas`.
- Nome digitado: 1 a 80 caracteres depois de tirar os espaços das pontas e juntar espaços repetidos; único por (evento, responsabilidade) sem diferença de maiúsculas; sempre `status = 'confirmada'` e `origem = 'manual'`; sem notificação, confirmação, troca, "Minhas escalas", gerador e RN-19.
- Convite: `convite_texto` até 2000 caracteres; arte até 2048 px; imagem de anexo até 4096 px; resultado de `limpar-imagem` até 3 MB (PNG continua PNG; JPEG e WebP viram JPEG qualidade 90).
- Galeria: foto `grande` em JPEG qualidade 85 até 2048 px; `miniatura` em WebP de 480 px; vídeo em MP4 H.264 CRF 23 `veryfast` `yuv420p`, lado menor até `MIDIAS_VIDEO_ALTURA` (720), AAC 128 kb/s, `+faststart`; `capa` em WebP de 480 px. Foto até 25 MB; vídeo até `MIDIAS_VIDEO_MAX_MB` (300) e `MIDIAS_VIDEO_MAX_SEGUNDOS` (180); conversão até `MIDIAS_TEMPO_MAX_SEGUNDOS` (900); cota `MIDIAS_COTA_GB` (10, aceita fração); partes de `5 * 1024 * 1024` bytes, até 100 partes, 3 tentativas por parte; link assinado vale 30 minutos; envio abandonado (quarentena e linha `enviando`) some em 24 h; corpo de requisição do serviço até 8 MB.
- Só `src/midias/` abre arquivo enviado nos fluxos novos. Nada fora de `src/midias/` importa de lá; o serviço só usa módulos do Node, o `sharp` e código puro de `src/lib/shared/`, importado por caminho relativo (o esbuild não conhece `$lib`, `$shared` nem `$ui`; o código compartilhado que ele usa também não usa apelidos).
- Permissões: escala e categorias → `can(actor, 'responsibility.manage', { groupId })`; convite e gerenciar mídias → `can(actor, 'event.manage', { groupId })`; ver → `podeVerEvento`.
- Mensagens exatas:
  - `Informe uma pessoa do app ou um nome.` · `Este nome já está nesta responsabilidade neste evento.` · `Itens com nome digitado não têm confirmação nem troca.` · `Tipo de evento não encontrado.` · `O texto do convite pode ter até 2000 caracteres.`
  - `Fotos e vídeos ainda não estão configurados no servidor.` · `Não foi possível preparar a arte agora. Tente de novo em alguns minutos.` (com `a imagem` nos anexos e `o arquivo` na galeria)
  - `Só quem participou do evento pode adicionar fotos e vídeos.` · `Evento cancelado não recebe fotos e vídeos novos.` · `A foto passa de 25 MB.` · `O vídeo passa de {N} MB.` · `O espaço para fotos e vídeos acabou. Fale com a liderança.` · `Falta enviar parte do arquivo.`
  - Recusas do serviço: `Este arquivo não é uma foto ou vídeo válido.` · `Este formato de foto não é aceito. Envie em JPEG, PNG ou WebP.` · `Este arquivo não tem vídeo.` · `O vídeo passa de {limite}.` (`3 minutos`, `1 minuto`, `40 segundos`, `1 segundo`) · `Não foi possível preparar este arquivo.` · `O vídeo demorou demais para ser preparado.`
- Rótulos de tela: `Convite`, `Arte do convite`, `Enviar convite`, `Copiar texto`, `Baixar arte`, `Abrir WhatsApp`, `Voltar ao texto padrão`, `Categorias do encontro`, `A definir`, `Pessoa do app`, `Digitar nome`, `Enviar lista no WhatsApp`, `Copiar lista`, `Enviar escala no WhatsApp`, `Momentos`, `Adicionar fotos e vídeos`, `Preparando…`, `Baixar`, `Remover`, `Descartar`.
- Textos em português simples. Nenhum ID de modelo no repositório. Commits com as linhas `Co-Authored-By` e `Claude-Session` desta sessão. Exemplos com dados trocados (Fulano, Ciclano, Beltrana, Rua Exemplo, 100).
- Não enfraquecer `tests/unit/rotas-declaram-permissao.test.ts`: toda rota nova chama `can(...)`. Specs E2E temporários (`tests/e2e/zz-*.spec.ts`) são apagados antes de cada commit.
- E2E: `CI=1 PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/s/408568641850/scratchpad/pw npx playwright test <arquivos> --trace off --reporter=line --retries=0`

## Review Focus

1. Vídeo em pé gravado no celular (rotação nos metadados): sai em pé, com o lado menor até 720 px e sem a marca de rotação — teste na Task 6.
2. Pedido `Range` como o do Safari (`bytes=0-1`) e aberto (`bytes=100-`): 206 com `Content-Range` certo no serviço e repassado pela API — testes nas Tasks 6 e 10.
3. Envio interrompido (falta parte): `concluir` responde `Falta enviar parte do arquivo.`, e a linha `enviando` e a quarentena somem em 24 h — testes nas Tasks 6 e 10.
4. Foto HEIC escolhida no computador (o navegador não converte): recusa com `Este formato de foto não é aceito...`, nunca erro 500 — testes nas Tasks 5 e 10.
5. `Enviar convite` no iPhone: o Safari só abre o compartilhamento se `navigator.share` for chamado direto do toque, então a arte já está baixada como `File` antes do toque; se ainda assim for recusado (`NotAllowedError`), a tela mostra `Baixar arte` e `Abrir WhatsApp` — teste na Task 9.

---

### Task 1: Banco — migração 0039, esquema e categorias iniciais

**Files:**

- Create: `src/lib/server/db/migrations/0039_eventos_convite_momentos.sql`, `src/lib/server/eventos/categorias.ts`, `tests/integration/eventos-banco-0039.test.ts`
- Modify: `src/lib/server/db/migrations/meta/_journal.json`, `src/lib/server/db/schema/index.ts`, `src/lib/server/arquivos/validacao.ts`, `src/lib/server/bootstrap/catalogo.ts`
- Modify (só tipos, por causa de `escala.personId` nulo): `src/lib/server/ia/perguntas.ts`, `src/lib/server/notificacoes/motor.ts`, `src/routes/api/inicio/+server.ts`, `src/routes/api/escalas/+server.ts`, `src/routes/api/escalas/minhas/+server.ts`, `src/routes/api/escalas/gerar/+server.ts`, `src/routes/api/escalas/confirmar/+server.ts`, `src/routes/api/escalas/[id]/+server.ts`, `src/routes/api/escalas/[id]/substitutos/+server.ts`, `src/routes/api/comunicacao/renderizar/+server.ts`

**Interfaces:**

- Produces (Drizzle): `responsabilidade.tipoEventoId: string | null` (FK `event_type`, `on delete set null`, índice); `escala.personId: string | null`; `escala.nomeLivre: string | null`; `event.conviteTexto: string | null`; `event.conviteArquivoId: string | null` (FK `file_asset`, `on delete set null`); tabela `eventoMidia` (`evento_midia`): `id`, `teamId`, `eventId` (cascade), `tipo` (`'foto' | 'video'`), `situacao` (`'enviando' | 'processando' | 'pronta' | 'recusada'`, padrão `'enviando'`), `motivoRecusa`, `partesEsperadas` (1–100), `bytesDeclarados` (bigint > 0), `largura`, `altura`, `duracaoSegundos` (int), `bytes` (bigint), `enviadoPorPersonId` (`on delete set null`), `createdAt`, `updatedAt`; bigints em `mode: 'number'`.
- Produces: `CATEGORIAS_PG` (readonly, a lista das Global Constraints) e `garantirCategoriasPg(banco: Database, teamId: string): Promise<void>` em `src/lib/server/eventos/categorias.ts`; escopo de arquivo `evento_convite` com `MIMES_IMAGEM`.

- [ ] **Step 1: Write the failing test** `tests/integration/eventos-banco-0039.test.ts` (PGlite via `criarBancoDeTeste`; o teste cria o tipo `pg` da equipe):
  - `garantirCategoriasPg cria as cinco categorias ligadas ao PG, em ordem` → nomes por `ordem` iguais a `CATEGORIAS_PG`, `ordem` 1..5, `tipoEventoId` = id do tipo `pg`.
  - `garantirCategoriasPg liga a responsabilidade de mesmo nome e não duplica` → `Mensagem` criada antes, sem tipo; chamar duas vezes; o id de `Mensagem` é o mesmo e agora tem tipo; 5 responsabilidades com tipo.
  - `a semente da migração faz o mesmo numa equipe que já existia` → segunda equipe com tipo `pg`; executar com `ctx.cliente.exec`, duas vezes, só os trechos do arquivo da migração (separados por `--> statement-breakpoint`) que contêm `-- semente`; 5 categorias na segunda equipe.
  - `escala exige pessoa ou nome digitado, nunca os dois nem nenhum` (inserções diretas rejeitadas).
  - `nome digitado com espaço nas pontas é recusado pelo banco`.
  - `nome digitado não repete na mesma categoria do evento, sem diferença de maiúsculas` (`Todos` e depois `todos` → rejeitado; o mesmo nome em outra responsabilidade → aceito).
  - `evento_midia recusa tipo fora de foto e vídeo`.
  - `file_asset aceita o escopo evento_convite`.
  - `gerar não propõe ninguém para responsabilidade preenchida com nome digitado` (item `todos` inserido direto no banco; a proposta de `POST /api/escalas/gerar` para o evento não traz essa responsabilidade).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/integration/eventos-banco-0039.test.ts`
Expected: FAIL (módulo `categorias` e colunas inexistentes).

- [ ] **Step 3: Implement**
  - Migração com `--> statement-breakpoint` entre comandos (como a 0038): as colunas acima; `CHECK (("person_id" IS NULL) <> ("nome_livre" IS NULL))`; `CHECK ("nome_livre" IS NULL OR (char_length("nome_livre") BETWEEN 1 AND 80 AND "nome_livre" = btrim("nome_livre")))`; índice único `(event_id, responsabilidade_id, lower(nome_livre)) WHERE nome_livre IS NOT NULL AND status <> 'trocada'`; `CHECK` de 2000 caracteres em `convite_texto`; `file_asset_scope_valid` recriada com a lista da 0037 mais `'evento_convite'`; índices de `evento_midia` em `event_id` e `team_id`. Por último, dois trechos com o comentário `-- semente: categorias do PG`: um `UPDATE` que liga ao tipo `pg` da mesma equipe as responsabilidades de mesmo nome que estão sem tipo, e um `INSERT ... SELECT` com `VALUES` das cinco (nome, ordem) para cada tipo `pg`, com `ON CONFLICT (team_id, nome) DO NOTHING`.
  - Journal: `idx: 39`, `when: 1798800000000`, `tag: "0039_eventos_convite_momentos"`.
  - Esquema Drizzle espelhando a migração (restrições e índice único inclusos) e as relações de `eventoMidia`.
  - `garantirCategoriasPg`: o mesmo efeito da semente para uma equipe; `garantirCatalogo` chama depois de criar os tipos.
  - Tipos quebrados por `escala.personId` nulo: onde a consulta já faz `innerJoin` com pessoa, selecionar `personTable.id` em vez de `escala.personId`; onde não faz, filtrar `isNotNull(escala.personId)`. Exceção no `gerar`: `existentesNoEvento` mantém os itens com nome digitado (a responsabilidade conta como preenchida); só `jaEscaladosNoEvento` e o histórico do RN-19 ignoram `personId` nulo. O resto do comportamento do nome digitado fica para a Task 2.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/integration/eventos-banco-0039.test.ts tests/integration/api-responsabilidades.test.ts tests/integration/api-escalas-substituto.test.ts && npm run check`
Expected: PASS; check com 0 erros.

- [ ] **Step 5: Commit** — `feat(eventos): banco para categorias, convite e momentos`

### Task 2: Escala com nome digitado (API)

**Files:**

- Create: `src/lib/shared/categorias.ts` (nesta task, só `normalizarNomeLivre`), `tests/unit/categorias.test.ts`, `tests/integration/api-escala-nome-livre.test.ts`
- Modify: `src/routes/api/escalas/+server.ts`, `src/routes/api/escalas/[id]/+server.ts`, `src/routes/api/escalas/[id]/substitutos/+server.ts`, `src/routes/api/comunicacao/renderizar/+server.ts`

**Interfaces:**

- Consumes: colunas da Task 1.
- Produces: `normalizarNomeLivre(nome: string): string | null`; `POST /api/escalas` aceita `personId` **ou** `nomeLivre`; `GET /api/escalas?eventoId=` devolve em cada item `personId: string | null`, `nomeLivre: string | null` e `pessoaNome` (nome completo ou o nome digitado).

- [ ] **Step 1: Write the failing tests**
  - Unit: `normalizarNomeLivre('  Fulano   (Lions) ')` → `'Fulano (Lions)'`; `'   '` → `null`; 81 caracteres → `null`; 80 caracteres → o próprio texto.
  - Integration (montagem como em `api-responsabilidades.test.ts`):
    - `líder atribui nome digitado a uma responsabilidade` → 201; `personId` null, `nomeLivre` `todos`, `status` `confirmada`.
    - `mesmo nome na mesma responsabilidade do evento, sem diferença de maiúsculas, dá 400` (mensagem exata).
    - `pessoa e nome juntos, ou nenhum dos dois, dão 400` (mensagem exata).
    - `nome digitado não gera notificação` (contagem de `notification` igual antes e depois).
    - `lista do evento traz o nome digitado em pessoaNome`.
    - `Minhas escalas ignora item com nome digitado` (o líder também tem um item por pessoa; a lista dele tem só esse).
    - `troca, confirmação e substitutos de item com nome digitado dão 400` (mensagem exata).
    - `remover item com nome digitado funciona` (DELETE responde como já responde hoje).
    - `{{escala}} inclui o nome digitado` → `POST /api/comunicacao/renderizar` com `conteudo: '{{escala}}'` e `eventoId` → o texto contém `• Divisão das comidas: todos`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/categorias.test.ts tests/integration/api-escala-nome-livre.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement** — zod com `.refine` (exatamente um dos dois); nome passa por `normalizarNomeLivre` (inválido → 400 `Informe uma pessoa do app ou um nome.`); duplicado conferido antes de inserir (o índice do banco é a rede); histórico com `pessoaAlvoId: null` e `observacoes: 'Nome digitado: <nome>'`; sem `notificarPessoa`; GET com `leftJoin` em pessoa e `pessoaNome = fullName ?? nomeLivre`; guarda 400 nas ações de troca/status de `[id]` e em `substitutos`; `renderizar` monta `{{escala}}` com `leftJoin` e o mesmo `pessoaNome`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/categorias.test.ts tests/integration/api-escala-nome-livre.test.ts tests/integration/api-responsabilidades.test.ts tests/integration/api-comunicacao.test.ts && npm run check`
Expected: PASS; 0 erros.

- [ ] **Step 5: Commit** — `feat(escala): nome digitado no lugar de pessoa`

### Task 3: Categorias do PG (servidor)

**Files:**

- Modify: `src/lib/server/eventos/categorias.ts`, `src/lib/shared/categorias.ts`, `src/routes/api/responsabilidades/+server.ts`, `src/routes/api/responsabilidades/[id]/+server.ts`, `src/routes/api/eventos/+server.ts`, `src/routes/api/eventos/[id]/+server.ts`, `src/routes/api/eventos/opcoes/+server.ts`, `tests/unit/categorias.test.ts`
- Create: `tests/integration/api-eventos-categorias.test.ts`

**Interfaces:**

- Produces:
  - Em `src/lib/server/eventos/categorias.ts`: `tipoUsaCategorias(banco: Database, teamId: string, eventTypeId: string): Promise<boolean>` — há responsabilidade ativa da equipe com esse tipo.
  - `type CategoriaDoEvento = { responsabilidadeId: string; nome: string; itens: Array<{ escalaId: string; personId: string | null; nome: string }> }`, exportado de `src/lib/shared/categorias.ts`.
  - `categoriasDoEvento(banco, teamId, evento: { id: string; eventTypeId: string }): Promise<CategoriaDoEvento[] | null>` — `null` quando o tipo não usa categorias; categorias ativas por `ordem` e depois `nome`; itens sem `trocada`, por `escala.ordem` e `createdAt`.
  - Em `src/lib/shared/categorias.ts` (a tela usa): `montarListaProvidenciar(e: { titulo: string; inicio: string | Date; ehPg: boolean; categorias: Array<{ nome: string; nomes: string[] }> }): string` — data `dd/mm/aa` no fuso `America/Sao_Paulo`.
  - `GET /api/eventos/[id]`: `evento.usaCategorias: boolean`, `evento.ehPg: boolean` (slug do tipo é `pg`) e, na raiz, `categorias: CategoriaDoEvento[] | null`. `GET /api/eventos/opcoes`: cada tipo ganha `usaCategorias`. `POST/PATCH /api/responsabilidades`: `tipoEventoId?: string | null`.

- [ ] **Step 1: Write the failing tests**
  - Unit `montarListaProvidenciar`:
    - PG `PG na casa de Fulano`, `inicio: '2026-12-11T22:00:00Z'`, categorias `Convite: ['Ciclano']`, `Momento de oração: []`, `Divisão das comidas: ['todos']`, `Mensagem: ['Beltrana', 'Fulano']` → exatamente `'PG na casa de Fulano 11/12/26\n\nSe tiver PG, precisamos providenciar:\n• Convite: Ciclano\n• Momento de oração:\n• Divisão das comidas: todos\n• Mensagem: Beltrana, Fulano'` (na ordem recebida).
    - Tipo que não é PG → segunda linha `Precisamos providenciar:`.
    - `inicio: '2026-12-12T02:30:00Z'` → `11/12/26` (fuso de Brasília).
  - Integration:
    - `PG criado sem responsável mesmo se o corpo mandar um` → com `garantirCategoriasPg`; POST com `responsiblePersonId` → banco null; GET com `usaCategorias` true e 5 categorias com `itens: []`.
    - `evento de tipo sem categorias segue com o criador como responsável` (regressão).
    - `salvar PG antigo limpa o responsável` → responsável gravado direto no banco; PATCH do título → null.
    - `categorias trazem pessoa e nome digitado` → pessoa em `Convite` e `todos` em `Divisão das comidas` → nomes certos nas categorias 0 e 4.
    - `tipo com as categorias desativadas volta a usar responsável` → desativar as 5 → GET com `categorias: null` e `usaCategorias` false; evento novo grava o criador.
    - `responsabilidade aceita tipo da equipe e recusa tipo de outra equipe` → 404 `Tipo de evento não encontrado.`
    - `opções marcam o tipo que usa categorias`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/categorias.test.ts tests/integration/api-eventos-categorias.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement** — as funções acima; POST de evento: `responsiblePersonId = usaCategorias ? null : (corpo ?? ator)`; PATCH: se o tipo final usa categorias, grava null e ignora o enviado; GET monta `categorias` com `categoriasDoEvento`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/categorias.test.ts tests/integration/api-eventos-categorias.test.ts tests/integration/api-eventos.test.ts tests/integration/api-eventos-edicao.test.ts tests/integration/api-responsabilidades.test.ts && npm run check`
Expected: PASS; 0 erros.

- [ ] **Step 5: Commit** — `feat(eventos): PG com categorias e sem responsável geral`

### Task 4: Categorias do PG (telas)

**Files:**

- Create: `src/lib/eventos/CategoriasDoEncontro.svelte`, `src/lib/shared/whatsapp.ts`, `tests/unit/whatsapp.test.ts`, `tests/e2e/13-categorias-do-pg.spec.ts`
- Modify: `src/routes/eventos/[id]/+page.svelte`, `src/lib/eventos/FormularioEvento.svelte`, `src/routes/responsabilidades/+page.svelte`

**Interfaces:**

- Consumes: Task 3 (`categorias`, `usaCategorias`, `ehPg`, `usaCategorias` dos tipos, `montarListaProvidenciar`, `CategoriaDoEvento`); Task 2 (`POST /api/escalas` com `nomeLivre`).
- Produces: `linkWhatsapp(texto: string): string` (`https://wa.me/?text=` + `encodeURIComponent(texto.trim())`); componente `CategoriasDoEncontro` com props `{ eventoId: string; titulo: string; inicio: string; ehPg: boolean; categorias: CategoriaDoEvento[]; podeGerenciar: boolean; aoMudar: () => void }`.

- [ ] **Step 1: Write the failing tests**
  - Unit `linkWhatsapp('  Oi, PG! ')` → `https://wa.me/?text=Oi%2C%20PG!`.
  - E2E `13-categorias-do-pg.spec.ts` (líder do seed): abrir um PG; ver `Categorias do encontro` com as 5 linhas em `A definir`; em `Convite`, `Pessoa do app` → escolher uma pessoa; em `Divisão das comidas`, `Digitar nome` → `todos`; recarregar e ver os dois; `Copiar lista` mostra o aviso de cópia do app; não há a linha `Responsável`; na edição do PG não há o campo `Responsável`; em `/responsabilidades` o formulário tem `Categoria fixa de`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/whatsapp.test.ts` e o comando E2E com `tests/e2e/13-categorias-do-pg.spec.ts`
Expected: FAIL.

- [ ] **Step 3: Implement** — o componente mostra uma linha por categoria (remover com o `DELETE /api/escalas/[id]` existente; pessoas de `GET /api/pessoas`, carregadas ao abrir a escolha e filtradas por um campo de busca por nome; nome digitado com `POST /api/escalas`), mais `Enviar lista no WhatsApp` (abre `linkWhatsapp(montarListaProvidenciar(...))`) e `Copiar lista`. A página usa o componente quando `categorias` não é null e mantém o link `Gerenciar escala`; esconde a linha `Responsável` quando `usaCategorias`. O formulário esconde `Responsável` quando o tipo escolhido tem `usaCategorias`. `/responsabilidades` ganha `Categoria fixa de` (nenhum ou um tipo de `GET /api/eventos/tipos`) ao criar e editar.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/whatsapp.test.ts`, o comando E2E com `tests/e2e/13-categorias-do-pg.spec.ts tests/e2e/02-eventos-tarefas-financeiro.spec.ts` e `npm run check`
Expected: PASS; 0 erros.

- [ ] **Step 5: Commit** — `feat(eventos): tela das categorias do PG`

### Task 5: Serviço de mídias — base e limpeza de imagem

**Files:**

- Create: `src/lib/shared/midias.ts`, `src/midias/recusa.ts`, `src/midias/tipos.ts`, `src/midias/imagem.ts`, `src/midias/servidor.ts`, `src/midias/principal.ts`
- Create: `tests/unit/midias-tipos.test.ts`, `tests/unit/midias-isolamento.test.ts`, `tests/integration/midias-imagem.test.ts`
- Modify: `package.json` (script `midias:dev`: `esbuild src/midias/principal.ts --bundle --platform=node --format=esm --packages=external --outfile=.svelte-kit/midias.mjs --log-level=warning && node .svelte-kit/midias.mjs`)

**Interfaces:**

- Produces (`src/lib/shared/midias.ts`): `TAMANHO_PARTE = 5 * 1024 * 1024`; `MAX_PARTES = 100`; `type TipoMidia = 'foto' | 'video'`; `type SituacaoMidia = 'enviando' | 'processando' | 'pronta' | 'recusada'`; `type VarianteMidia = 'grande' | 'miniatura' | 'video' | 'capa'`; `variantesDe(tipo: TipoMidia): readonly VarianteMidia[]` (`foto` → `grande`, `miniatura`; `video` → `video`, `capa`); `CONTENT_TYPE_DA_VARIANTE: Record<VarianteMidia, string>` (`image/jpeg`, `image/webp`, `video/mp4`, `image/webp`); `formatarLimite(segundos: number): string` (a tela também usa).
- Produces (`src/midias/`):
  - `type CodigoRecusa = 'nao_e_midia' | 'formato' | 'sem_video' | 'video_longo' | 'falhou' | 'tempo_esgotado'`; `class Recusa extends Error { codigo: CodigoRecusa }` (a `message` é a mensagem exata).
  - `detectarTipo(bytes: Uint8Array): 'jpeg' | 'png' | 'webp' | 'heif' | 'video-iso' | 'matroska' | null` — `ftyp` com marca `heic`, `heix`, `heim`, `heis`, `hevc`, `hevx`, `mif1`, `msf1`, `avif` ou `avis` → `heif`; outro `ftyp` → `video-iso`; EBML `1A 45 DF A3` → `matroska`.
  - `limparImagem(bytes: Buffer, destino: 'arte' | 'anexo'): Promise<{ bytes: Buffer; mime: 'image/jpeg' | 'image/png'; largura: number; altura: number }>`.
  - `processarFoto(bytes: Buffer): Promise<{ grande: Buffer; miniatura: Buffer; largura: number; altura: number }>`.
  - `type ConfigServico = { raiz: string; chave: string; ladoMenorVideo: number; maxSegundosVideo: number; tempoMaxMs: number }`; `configDoAmbiente(env?: NodeJS.ProcessEnv): ConfigServico` (`MIDIAS_RAIZ`; `MIDIAS_CHAVE` com 32+ caracteres, senão erro; `MIDIAS_VIDEO_ALTURA`, `MIDIAS_VIDEO_MAX_SEGUNDOS`, `MIDIAS_TEMPO_MAX_SEGUNDOS` com os padrões); `criarServidorMidias(cfg: ConfigServico): import('node:http').Server`.
  - Rotas desta task, todas com o cabeçalho `x-midias-chave` (comparação em tempo constante; sem ele ou errado → 401): `GET /saude` → `ok`; `POST /limpar-imagem?destino=arte|anexo` (413 acima de 8 MB; 422 `{ codigo, mensagem }` para `Recusa`; 200 com o corpo limpo e `Content-Type`).

- [ ] **Step 1: Write the failing tests**
  - Unit tipos: cabeçalhos mínimos de JPEG, PNG, WebP (`RIFF....WEBP`), `ftyp` `isom` e `qt  ` → `video-iso`; `ftyp` `heic`, `mif1`, `avif` → `heif`; EBML → `matroska`; `#EXTM3U\n` → null; `ffconcat version 1.0\n` → null; vazio → null. `formatarLimite`: 180 → `3 minutos`, 60 → `1 minuto`, 40 → `40 segundos`, 1 → `1 segundo`.
  - Unit isolamento: nenhum `.ts`/`.svelte` de `src/` fora de `src/midias/` tem import que resolve para dentro de `src/midias/`; `src/midias/` não importa `drizzle-orm`, `pg` nem nada que comece com `$` (`$lib`, `$shared`, `$ui`, `$server`).
  - Integration imagem (sharp de verdade):
    - `tira EXIF e aplica a rotação` → JPEG 40×20 com `withMetadata({ orientation: 6, exif: { IFD0: { Copyright: 'MARCADOR-SECRETO' } } })` → saída sem `exif`, `xmp`, `iptc` e `orientation`, 20×40, e os bytes não contêm `MARCADOR-SECRETO`.
    - `descarta o que vem colado depois da imagem` → JPEG + `CARGA-ESCONDIDA` → a saída não contém esse texto.
    - `PNG continua PNG e WebP vira JPEG`.
    - `arte vai até 2048 px e anexo até 4096 px` (entrada 5000×100).
    - `resultado acima de 3 MB é reduzido até caber` (PNG de ruído 2500×2500) → até 3 MB.
    - `processarFoto gera grande JPEG e miniatura WebP de 480 px` (entrada 1000×500).
    - `texto e HEIC são recusados com o código certo` (`nao_e_midia`, `formato`).
    - HTTP (servidor na porta 0): `sem a chave dá 401`; `com a chave devolve a imagem limpa`; `corpo acima de 8 MB dá 413`; `GET /saude dá 401 sem chave e ok com ela`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/midias-tipos.test.ts tests/unit/midias-isolamento.test.ts tests/integration/midias-imagem.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement** — sharp com `{ limitInputPixels: 50_000_000, failOn: 'error' }`, `.rotate()` antes de redimensionar (`fit: 'inside', withoutEnlargement: true`), nunca `withMetadata`; transparência achatada em branco ao virar JPEG; para caber em 3 MB: qualidade 90 → 80 → 70 → 60 e depois 85% do lado por vez. `principal.ts`: `configDoAmbiente()`, `PORT` (padrão 4000), escuta em `0.0.0.0`.

- [ ] **Step 4: Run tests to verify they pass** — o mesmo comando do Step 2 e `npm run check`. Expected: PASS; 0 erros.

- [ ] **Step 5: Commit** — `feat(midias): serviço isolado com limpeza de imagem`

### Task 6: Serviço de mídias — galeria, vídeo e fila

**Files:**

- Create: `src/midias/armazenamento.ts`, `src/midias/video.ts`, `src/midias/fila.ts`, `tests/unit/midias-video.test.ts`, `tests/integration/midias-galeria.test.ts`
- Modify: `src/midias/servidor.ts`, `.github/workflows/ci.yml` (passo `sudo apt-get update && sudo apt-get install -y ffmpeg` antes de `npm test`)

**Interfaces:**

- Produces: `argsProbe(entrada: string): string[]`; `argsConverter(entrada: string, saida: string, ladoMenorMax: number): string[]`; `argsCapa(entrada: string, saida: string, segundo: number): string[]`; `FORMATOS_VIDEO = ['mov,mp4,m4a,3gp,3g2,mj2', 'matroska,webm']` (`format_name` do ffprobe); `processarVideo(entrada: string, pastaSaida: string, o: { ladoMenorMax: number; maxSegundos: number; tempoMaxMs: number }): Promise<{ largura: number; altura: number; duracaoSegundos: number; bytes: number }>`.
- Rotas (todas com a chave; `:id` só UUID, senão 400): `PUT /envios/:id/partes/:n` (0 ≤ n < 100, até 8 MB) → 204; `POST /envios/:id/concluir` `{ tipo, partes }` → 202, ou 400 `{ erro: 'falta_parte' }`; `GET /midias/:id` → `{ situacao: 'processando' | 'pronta' | 'recusada' | 'desconhecida', motivo?, largura?, altura?, duracaoSegundos?, bytes? }`; `GET /midias/:id/:variante` → 200/206 com `Accept-Ranges: bytes`, 404 se não pronta, 416 fora do arquivo; `DELETE /midias/:id` → 204 (idempotente).
- Pastas: `quarentena/<id>/<n>.parte` e `quarentena/<id>/pedido.json`; `acervo/<id>/` com `grande.jpg`, `miniatura.webp`, `video.mp4`, `capa.webp` e `situacao.json`.

Algoritmo (fixo):

- `argsProbe`: `['-v','error','-protocol_whitelist','file,pipe','-print_format','json','-show_format','-show_streams', entrada]`.
- `argsConverter`: `['-hide_banner','-nostdin','-protocol_whitelist','file,pipe','-i',entrada,'-map','0:v:0','-map','0:a:0?','-map_metadata','-1','-map_chapters','-1','-sn','-dn','-vf',"scale='if(gte(iw,ih),-2,trunc(min(A,iw)/2)*2)':'if(gte(iw,ih),trunc(min(A,ih)/2)*2,-2)'",'-c:v','libx264','-preset','veryfast','-crf','23','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-movflags','+faststart','-y',saida]` com `A = ladoMenorMax`.
- `argsCapa` (sobre o `video.mp4` já convertido): `['-hide_banner','-nostdin','-protocol_whitelist','file,pipe','-ss',String(segundo),'-i',entrada,'-frames:v','1','-map_metadata','-1','-y',saida]` com saída `.png` em `/tmp`; tenta o segundo 1 e depois o 0; sharp transforma em WebP de 480 px.
- Processamento: juntar as partes em `original`; `detectarTipo`: foto exige `jpeg`/`png`/`webp` (`heif` → `formato`); vídeo exige `video-iso`/`matroska`; tipo trocado → `nao_e_midia`. Vídeo: probe (`format_name` fora de `FORMATOS_VIDEO` → `nao_e_midia`; sem faixa de vídeo → `sem_video`; duração acima do máximo → `video_longo`), conversão com tempo limite (estourou → mata o processo, `tempo_esgotado`), capa. Erro inesperado → `falhou`. A pasta da quarentena sai no `finally`.
- Fila: um por vez; ao iniciar, enfileira todo `quarentena/*/pedido.json`; de hora em hora, apaga pasta de quarentena sem `pedido.json` com mais de 24 h.
- Range: aceita `bytes=a-b`, `bytes=a-` e `bytes=-n`.

- [ ] **Step 1: Write the failing tests**
  - Unit `midias-video`: as três listas têm `-protocol_whitelist file,pipe` antes do `-i`; `argsConverter` tem `-map_metadata -1`, `-map_chapters -1`, `-sn`, `-dn`, `+faststart` e a expressão de escala com 720.
  - Integration (ffmpeg real; vídeos gerados no `beforeAll` com `lavfi` `testsrc` e `sine`, 2 s, 320×240, com `-metadata title=MARCADOR -metadata location=+12.3456-045.6789/`):
    - `vídeo enviado em duas partes fica pronto, sem metadados` → ffprobe da saída sem `title` e `location`, codecs `h264` e `aac`; a `capa` existe e é WebP.
    - `vídeo em pé sai em pé, com lado menor até 720` → 1280×720 remuxado com `-display_rotation:v:0 90` (ffmpeg 6.1) → saída 720×1280, sem rotação nos metadados.
    - `Range devolve 206 com o pedaço certo` (`bytes=0-1` e `bytes=100-`) e `416 fora do arquivo`.
    - `foto fica pronta com grande e miniatura`.
    - `lista HLS disfarçada de vídeo é recusada e a quarentena fica vazia`.
    - `foto declarada como vídeo é recusada`.
    - `vídeo acima da duração é recusado com O vídeo passa de 1 segundo.` (`maxSegundosVideo: 1`).
    - `concluir sem todas as partes dá 400`.
    - `id que não é UUID dá 400`.
    - `retoma a fila depois de reiniciar` (partes e `pedido.json` gravados; servidor novo na mesma raiz → pronta).
    - `DELETE apaga e a situação vira desconhecida`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/midias-video.test.ts tests/integration/midias-galeria.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement** — `armazenamento.ts`, `video.ts` (`node:child_process` `spawn`, sem shell), `fila.ts` e as rotas.

- [ ] **Step 4: Run tests to verify they pass** — o mesmo comando, `tests/integration/midias-imagem.test.ts` e `npm run check`. Expected: PASS; 0 erros.

- [ ] **Step 5: Commit** — `feat(midias): fotos e vídeos da galeria no serviço isolado`

### Task 7: Implantação — container, compose, ambiente da API e E2E

**Files:**

- Create: `deploy/midias/Dockerfile`, `src/lib/server/midias/config.ts`, `tests/unit/midias-config.test.ts`, `tests/unit/compose-midias.test.ts`
- Modify: `deploy/docker-compose.yml`, `src/lib/server/env.ts`, `playwright.config.ts`, `README.md` (deploy: o serviço, as variáveis, `openssl rand -hex 32` para as chaves e o aviso de que não verificamos como o Easypanel trata rede `internal`)

**Interfaces:**

- Produces: variáveis opcionais da API `MIDIAS_URL` (url), `MIDIAS_CHAVE` (32+), `MIDIAS_LINK_SEGREDO` (32+), `MIDIAS_VIDEO_MAX_MB` (300), `MIDIAS_VIDEO_MAX_SEGUNDOS` (180, a mesma do serviço), `MIDIAS_COTA_GB` (10, aceita fração); `configMidias(): ConfigMidias | null`, com `ConfigMidias = { url: string; chave: string; segredoLink: string; videoMaxBytes: number; videoMaxSegundos: number; fotoMaxBytes: number; cotaBytes: number }` — `null` quando falta qualquer uma das três primeiras (avisa no log uma vez); `fotoMaxBytes` = 25 MB.
- Compose: serviço `midias` (build `deploy/midias/Dockerfile`; `read_only: true`; `tmpfs: [/tmp]`; `cap_drop: [ALL]`; `security_opt: [no-new-privileges:true]`; `pids_limit: 128`; `cpus: 1`; `mem_limit: 768m`; `MIDIAS_CHAVE: ${MIDIAS_CHAVE:-}` e os três limites com padrão; `eagles_midias:/dados`; só a rede `midias`); rede `midias` com `internal: true`; `api` nas redes `default` e `midias`, com `MIDIAS_URL: http://midias:4000`, `MIDIAS_CHAVE`, `MIDIAS_LINK_SEGREDO`, `MIDIAS_VIDEO_MAX_MB`, `MIDIAS_VIDEO_MAX_SEGUNDOS` e `MIDIAS_COTA_GB`; volume `eagles_midias`.
- Dockerfile: estágio de build com `npm ci` e `npx esbuild src/midias/principal.ts --bundle --platform=node --format=esm --target=node22 --packages=external --outfile=midias.mjs`; imagem final `node:22-alpine` com `apk add --no-cache ffmpeg`, só o `sharp` na versão do `package-lock.json` (`npm install --omit=dev --no-save sharp@<versão>`), usuário sem privilégios, `MIDIAS_RAIZ=/dados`, `PORT=4000`, `CMD ["node", "midias.mjs"]`.
- Playwright: `webServer` vira lista; antes do app, `npm run midias:dev` com `PORT=4317`, `MIDIAS_RAIZ` numa pasta temporária, uma `MIDIAS_CHAVE` de teste e `url: http://127.0.0.1:4317/saude` (o Playwright considera o 401 sem chave como pronto); o app recebe `MIDIAS_URL=http://127.0.0.1:4317`, a mesma chave e um `MIDIAS_LINK_SEGREDO` de teste.

- [ ] **Step 1: Write the failing tests**
  - Unit config: `sem MIDIAS_URL → null`; `URL sem chave → null`; `as três → padrões de 300 MB, 180 s, 25 MB e 10 GB`; `MIDIAS_COTA_GB=0.5 → 536870912 bytes`.
  - Unit compose (asserções sobre o texto do YAML): serviço `midias` com `read_only: true`, `cap_drop`, `no-new-privileges` e só a rede `midias`; rede `midias` com `internal: true`; `eagles_midias` montado só no `midias`; `api` com `MIDIAS_URL: http://midias:4000`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/midias-config.test.ts tests/unit/compose-midias.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement** — os arquivos acima.

- [ ] **Step 4: Run tests to verify they pass** — o mesmo comando, `npm run check` e o E2E `13-categorias-do-pg` (prova que a lista de `webServer` sobe). Se `docker info` responder, `docker build -f deploy/midias/Dockerfile .`; senão, registrar no ledger que a imagem não foi construída nesta sessão. Expected: PASS.

- [ ] **Step 5: Commit** — `feat(midias): container, compose e configuração`

### Task 8: API — cliente do serviço, link assinado e anexos limpos

**Files:**

- Create: `src/lib/server/midias/cliente.ts`, `src/lib/server/midias/link.ts`, `tests/unit/midias-link.test.ts`, `tests/integration/helpers/midias.ts`, `tests/integration/api-anexos-imagem.test.ts`
- Modify: `src/routes/api/eventos/[id]/anexos/+server.ts`, `tests/integration/api-arquivos.test.ts` (sobe o serviço onde envia imagem)

**Interfaces:**

- Consumes: `ConfigMidias` e `configMidias()` (Task 7); `ConfigServico` e `criarServidorMidias` (Task 5); `VarianteMidia`, `TipoMidia` (Task 5).
- Produces:
  - `MENSAGEM_NAO_CONFIGURADO`; `mensagemForaDoAr(oQue: 'a arte' | 'a imagem' | 'o arquivo'): string`.
  - `class MidiasNaoConfiguradas extends Error`; `class MidiasForaDoAr extends Error`; `class ArquivoRecusado extends Error { codigo: string }` (`message` = mensagem do serviço).
  - `clienteMidias(cfg: ConfigMidias | null = configMidias())` → `{ limparImagem(bytes: Uint8Array, destino: 'arte' | 'anexo'): Promise<{ bytes: Uint8Array; mime: 'image/jpeg' | 'image/png' }>; enviarParte(id: string, n: number, corpo: Uint8Array): Promise<void>; concluir(id: string, tipo: TipoMidia, partes: number): Promise<'ok' | 'falta_parte'>; situacao(id: string): Promise<{ situacao: 'processando' | 'pronta' | 'recusada' | 'desconhecida'; motivo?: string; largura?: number; altura?: number; duracaoSegundos?: number; bytes?: number }>; buscar(id: string, variante: VarianteMidia, range: string | null): Promise<Response>; remover(id: string): Promise<void> }` — `cfg` null → `MidiasNaoConfiguradas`; rede ou 5xx → `MidiasForaDoAr`; 422 → `ArquivoRecusado`.
  - `assinarLink(d: { midiaId: string; variante: VarianteMidia; personId: string; expiraEm: number }, segredo: string): string` (payload JSON em base64url + `.` + HMAC-SHA256 em base64url); `verificarLink(token: string, segredo: string, agora?: number): { midiaId: string; variante: VarianteMidia; personId: string } | null` (`timingSafeEqual`); `urlDaMidia(midiaId: string, variante: VarianteMidia, personId: string, segredo: string, agora?: number): string` → `/api/midias/<id>/<variante>?t=<token>`, válido por 30 minutos.
  - Helper de teste: `subirServicoMidias(opcoes?: Partial<ConfigServico>): Promise<{ url: string; chave: string; raiz: string; fechar(): Promise<void> }>` e `configurarAmbienteMidias(url: string, chave: string): void` (põe as três variáveis em `process.env` e chama `resetEnvCache`), mais `limparAmbienteMidias()`.

- [ ] **Step 1: Write the failing tests**
  - Unit link: `ida e volta`, `vencido dá null`, `variante trocada no payload dá null`, `segredo diferente dá null`, `lixo dá null`, `urlDaMidia monta o caminho com t=`.
  - Integration anexos: `imagem anexada chega limpa` (JPEG com `MARCADOR-SECRETO` no EXIF → o arquivo guardado não tem o marcador); `PDF continua igual sem o serviço`; `sem o serviço configurado, imagem dá 503 com a mensagem`; `serviço fora do ar dá 503 com Não foi possível preparar a imagem agora. Tente de novo em alguns minutos.`

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/midias-link.test.ts tests/integration/api-anexos-imagem.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement** — na rota de anexos, depois de `validarArquivo`, se o MIME é de imagem → `limparImagem(bytes, 'anexo')` → guarda o resultado com o MIME e o tamanho novos e a extensão do nome trocada.

- [ ] **Step 4: Run tests to verify they pass** — o mesmo comando, `tests/integration/api-arquivos.test.ts` e `npm run check`. Expected: PASS; 0 erros.

- [ ] **Step 5: Commit** — `feat(midias): cliente da API, link assinado e anexos limpos`

### Task 9: Convite

**Files:**

- Create: `src/lib/shared/convite.ts`, `src/routes/api/eventos/[id]/convite/+server.ts`, `src/routes/api/eventos/[id]/convite/arte/+server.ts`, `src/lib/eventos/ConviteDoEvento.svelte`, `src/lib/eventos/compartilhar-convite.ts`, `tests/unit/convite-texto.test.ts`, `tests/unit/compartilhar-convite.test.ts`, `tests/integration/api-convite.test.ts`, `tests/e2e/14-convite-do-evento.spec.ts`
- Modify: `src/routes/api/eventos/[id]/+server.ts`, `src/routes/api/arquivos/[id]/+server.ts`, `src/routes/eventos/[id]/+page.svelte`, `src/lib/imagem.ts`

**Interfaces:**

- Consumes: `clienteMidias`, `mensagemForaDoAr`, `MENSAGEM_NAO_CONFIGURADO` (Task 8); `linkWhatsapp` (Task 4).
- Produces:
  - `textoPadraoConvite(e: { titulo: string; inicio: string | Date; local: string | null; ehPg: boolean; agora?: Date }): string`.
  - `reduzirParaEnvio(arquivo: File, ladoMaximo = 2048): Promise<File>` em `src/lib/imagem.ts` (JPEG 0,9 com `desenharReduzida`; se o navegador não abre a imagem, devolve o arquivo original). A arte usa quando passa de 8 MB.
  - `PUT /api/eventos/[id]/convite` `{ texto: string | null }` (trim; vazio vira null; acima de 2000 → 400) → `{ texto }`.
  - `POST /api/eventos/[id]/convite/arte` (multipart `file`) → `{ arteUrl }`; `DELETE` → 204. Trocar a arte apaga o `file_asset` anterior.
  - `GET /api/eventos/[id]`: `evento.convite: { texto: string | null; arteUrl: string | null }` (`/api/arquivos/<id>`).
  - `/api/arquivos/[id]` com escopo `evento_convite`: ver = `podeVerEvento` do evento que aponta para o arquivo; remover por essa rota → 403.
  - `enviarConvite(o: { texto: string; arte: File | null }): Promise<'compartilhado' | 'cancelado' | 'sem-suporte'>` — com arte e `navigator.canShare({ files: [arte] })` → `navigator.share({ files: [arte], text })` (`AbortError` → `cancelado`; `NotAllowedError` → `sem-suporte`); com arte e sem suporte → `sem-suporte` (a tela mostra `Baixar arte` e `Abrir WhatsApp`); sem arte → abre `linkWhatsapp(texto)` com `window.open` e devolve `compartilhado`. A tela baixa a arte como `File` quando o convite carrega, nunca dentro do toque, para o Safari aceitar o compartilhamento.

Texto padrão do PG (fixo):

```
{Saudação} minhas águias! {Nesta sexta-feira | Neste sábado | No dia 21/12} temos mais um encontro especial do nosso PG! Vai ser um tempo leve e muito abençoado de comunhão, conversa boa e reflexão na Palavra. Tem um lugar esperando por você — e se quiser convidar um amigo, será super bem-vindo! 💛
📅 Data: Sexta-feira, 11/12
⏰ Horário: 19h
📍 Local: Rua Exemplo, 100
```

Outros tipos: `{Saudação}! Fica o convite para {título}.` e as mesmas três linhas. Saudação pela hora de `agora` em Brasília (até 11h59 `Bom dia`, até 17h59 `Boa tarde`, depois `Boa noite`). `Nesta`/`Neste` quando a diferença em dias de calendário (Brasília) vai de 0 a 6 (`Nesta` de segunda a sexta-feira, `Neste` no sábado e no domingo); mais longe, `No dia dd/mm`. Horário `19h` ou `19h30`. Sem local, a linha sai.

- [ ] **Step 1: Write the failing tests**
  - Unit texto (`agora = 2026-12-10T21:00:00Z`, quinta às 18h em Brasília): PG de sexta 11/12 às 19h (`2026-12-11T22:00:00Z`) com local `Rua Exemplo, 100` → igual ao bloco acima com `Boa noite` e `Nesta sexta-feira`; `Bom dia` com `agora` às 9h (`12:00Z`) e `Boa tarde` ao meio-dia (`15:00Z`); sábado → `Neste sábado`; dia 21/12 → `No dia 21/12`; 19h30 → `19h30`; sem local → sem `📍`; tipo comum → começa com `Boa noite! Fica o convite para Culto de Jovens.`
  - Unit `enviarConvite` (`vi.stubGlobal` para `navigator` e `window`): arte e texto juntos → `compartilhado`; `AbortError` → `cancelado`; `NotAllowedError` → `sem-suporte`; `canShare` falso → `sem-suporte` sem chamar `share`; sem arte → `window.open` com o link do WhatsApp.
  - Integration (`subirServicoMidias`): `quem gerencia salva e limpa o texto`; `texto acima de 2000 caracteres dá 400 com a mensagem`; `quem não gerencia recebe 403`; `arte chega limpa e abre para quem vê o evento` (marcador sumiu, `image/jpeg`); `trocar a arte apaga a anterior`; `DELETE tira a arte`; `quem não vê o evento não abre a arte`; `sem o serviço configurado, a arte dá 503 com a mensagem`; `serviço fora do ar dá 503 com Não foi possível preparar a arte agora. Tente de novo em alguns minutos.`
  - E2E 14 (líder do seed): sobe uma arte PNG gerada no teste e vê a prévia; edita o texto e salva; `Copiar texto` mostra o aviso de cópia; `Voltar ao texto padrão` traz o texto gerado; o topo tem `Enviar convite` e não tem `Compartilhar no WhatsApp`; com `navigator.canShare` forçado a responder falso (`addInitScript`), `Enviar convite` mostra `Baixar arte` e `Abrir WhatsApp`; num evento sem categorias, o bloco da escala tem `Enviar escala no WhatsApp`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/convite-texto.test.ts tests/unit/compartilhar-convite.test.ts tests/integration/api-convite.test.ts` e o E2E com `tests/e2e/14-convite-do-evento.spec.ts`
Expected: FAIL.

- [ ] **Step 3: Implement** — rotas, campo `convite` no GET do evento, escopo nos arquivos, `ConviteDoEvento` (arte com prévia; troca e remoção para quem gerencia; imagem acima de 8 MB reduzida no aparelho antes de subir; texto editável para quem gerencia; `Copiar texto` para todos), `Enviar convite` no topo para quem vê o evento; o texto que o antigo `compartilharWhatsapp()` montava vira `Enviar escala no WhatsApp` no bloco da escala, só em eventos sem categorias.

- [ ] **Step 4: Run tests to verify they pass** — os mesmos comandos, o E2E `02-eventos-tarefas-financeiro` e `npm run check`. Expected: PASS; 0 erros.

- [ ] **Step 5: Commit** — `feat(eventos): convite com arte e envio pelo celular`

### Task 10: Momentos — API

**Files:**

- Create: `src/lib/server/midias/regras.ts`, `src/routes/api/eventos/[id]/midias/+server.ts`, `src/routes/api/eventos/[id]/midias/[midiaId]/+server.ts`, `src/routes/api/eventos/[id]/midias/[midiaId]/partes/[n]/+server.ts`, `src/routes/api/eventos/[id]/midias/[midiaId]/concluir/+server.ts`, `src/routes/api/midias/[id]/[variante]/+server.ts`, `tests/unit/midias-regras.test.ts`, `tests/integration/api-momentos.test.ts`
- Modify: `src/lib/server/manutencao.ts`, `tests/integration/manutencao.test.ts`, `svelte.config.js` (`'media-src': origemApi ? ['self', 'blob:', origemApi] : ['self', 'blob:']`)

**Interfaces:**

- Consumes: Task 8 (cliente, link, helper de teste); `chavesQueConfirmam` (`src/lib/shared/rsvp.ts`), `lerOpcoes` (`src/lib/server/eventos/regras.ts`), `loadActor` (`src/lib/server/policy/actor.ts`), `podeVerEvento`.
- Produces:
  - `podeAdicionarMidia(c: { gerencia: boolean; participou: boolean; cancelado: boolean }): boolean`; `podeRemoverMidia(c: { gerencia: boolean; enviadoPor: string | null; personId: string }): boolean`; `participouDoEvento(banco: Database, evento: { id: string; rsvpOptions: unknown }, personId: string): Promise<boolean>` (presença `present` ou `late`, ou inscrição com chave em `chavesQueConfirmam(lerOpcoes(rsvpOptions))`).
  - `GET /api/eventos/[id]/midias` (exige `podeVerEvento`; senão 403 `Sem permissão para ver este evento.`, como o GET do evento) → `{ podeAdicionar: boolean; limites: { videoMaxSegundos: number; videoMaxMb: number }; itens: MidiaApi[] }`, com `MidiaApi = { id: string; tipo: TipoMidia; situacao: SituacaoMidia; motivo: string | null; largura: number | null; altura: number | null; duracaoSegundos: number | null; enviadoPorNome: string | null; podeRemover: boolean; urls: Partial<Record<VarianteMidia, string>> }` (urls só em `pronta`); antes de responder, atualiza as `processando` consultando o serviço (`desconhecida` vira `recusada` com `Não foi possível preparar este arquivo.`; serviço fora do ar → ficam como estão e a lista responde normalmente); `recusada` e `enviando` aparecem só para quem enviou.
  - `POST /api/eventos/[id]/midias` `{ tipo, bytes }` → 201 `{ id, partes, tamanhoParte }`; 403, 409, 413, 507 e 503 com as mensagens das Global Constraints (cota = soma de `bytes` das prontas + `bytes_declarados` das em `enviando`/`processando` da equipe + o novo).
  - `PUT .../partes/[n]` (corpo binário até `TAMANHO_PARTE`; só quem enviou; só em `enviando`) → 204. `POST .../concluir` → 200 `{ situacao: 'processando' }` ou 400 `Falta enviar parte do arquivo.`. `DELETE /api/eventos/[id]/midias/[midiaId]` → 204 para quem enviou ou quem gerencia, senão 403.
  - `GET /api/midias/[id]/[variante]?t=` → confere o link (id e variante iguais ao caminho), carrega o ator com `loadActor`, autoriza com `can(actor, 'event.manage', { groupId })` ou `podeVerEvento`; repassa o serviço com `Range`, `Content-Type` de `CONTENT_TYPE_DA_VARIANTE`, `X-Content-Type-Options: nosniff` e `Cache-Control: private, max-age=1800`; com `?baixar=1`, `Content-Disposition: attachment; filename="momento-<8 primeiros do id>.<jpg|mp4|webp>"`; link inválido, vencido ou sem acesso → 403.
  - `limparBanco` apaga `evento_midia` em `enviando` criada há mais de 24 h e devolve `midiasAbandonadas: number` em `ResultadoLimpeza`.

- [ ] **Step 1: Write the failing tests**
  - Unit regras: as combinações de `podeAdicionarMidia` (cancelado vence até quem gerencia) e de `podeRemoverMidia`.
  - Integration (`subirServicoMidias`):
    - `participante confirmado envia uma foto e ela fica pronta` → POST, PUT da parte 0, concluir, GET da lista até `pronta` (até 20 s) → `urls.grande` abre com 200, `image/jpeg` e `nosniff`.
    - `presença registrada como atrasado conta como participação`.
    - `quem não participou recebe 403 com a mensagem`.
    - `evento cancelado recebe 409 com a mensagem`.
    - `vídeo acima do limite dá 413 com O vídeo passa de 300 MB.`
    - `cota estourada dá 507` (`MIDIAS_COTA_GB=0.000001`).
    - `concluir faltando parte dá 400 com a mensagem`.
    - `link vencido, de outra variante ou de outra mídia dá 403`.
    - `Range passa pela API` (`bytes=0-9` na `grande` → 206 com `Content-Range`).
    - `recusada aparece só para quem enviou, com o motivo` (texto enviado como foto → `Este arquivo não é uma foto ou vídeo válido.`).
    - `quem enviou remove a sua; outro participante recebe 403; quem gerencia remove qualquer uma` (depois o serviço responde `desconhecida`).
    - `HEIC enviado como foto vira recusa com a mensagem de formato`.
    - `sem o serviço configurado, adicionar dá 503 com a mensagem`.
    - `quem não vê o evento recebe 403 na lista`.
    - `com o serviço fora do ar, a lista responde e a mídia segue processando` (serviço fechado depois do `concluir`).
  - `manutencao.test.ts`: `apaga envio abandonado há mais de 24 h e mantém o recente`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/midias-regras.test.ts tests/integration/api-momentos.test.ts tests/integration/manutencao.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement** — as rotas e funções acima.

- [ ] **Step 4: Run tests to verify they pass** — o mesmo comando, `tests/unit/rotas-declaram-permissao.test.ts` e `npm run check`. Expected: PASS; 0 erros.

- [ ] **Step 5: Commit** — `feat(eventos): momentos com fotos e vídeos (API)`

### Task 11: Momentos — tela

**Files:**

- Create: `src/lib/eventos/envio-midia.ts`, `src/lib/eventos/MomentosDoEvento.svelte`, `src/lib/eventos/VisualizadorMidia.svelte`, `tests/unit/envio-midia.test.ts`, `tests/e2e/15-momentos-do-evento.spec.ts`
- Modify: `src/lib/api.ts`, `src/routes/eventos/[id]/+page.svelte`

**Interfaces:**

- Consumes: Task 10 (rotas, `MidiaApi` e `limites`), Task 5 (`TAMANHO_PARTE`, `formatarLimite`), Task 9 (`reduzirParaEnvio`).
- Produces:
  - `urlDaApi(path: string): string` em `src/lib/api.ts` (a mesma base do `apiFetch`).
  - `enviarEmPartes(o: { total: Blob; tamanhoParte: number; enviarParte: (n: number, parte: Blob) => Promise<void>; aoProgredir?: (fracao: number) => void; tentativas?: number }): Promise<void>` (até 3 tentativas por parte; progresso de 0 a 1); `enviarMidia(eventoId: string, arquivo: File, limites: { videoMaxSegundos: number }, aoProgredir?: (fracao: number) => void): Promise<{ id: string }>` (foto → `reduzirParaEnvio`; vídeo → `duracaoDoVideo` e, acima do limite, recusa antes de subir com `O vídeo passa de ${formatarLimite(limite)}.`); `duracaoDoVideo(arquivo: File): Promise<number | null>`.

- [ ] **Step 1: Write the failing tests**
  - Unit `enviarEmPartes`: 11 MB em partes de 5 MB → 3 chamadas com 5, 5 e 1 MB; uma parte que falha 2 vezes passa na terceira; falhar 3 vezes rejeita sem chamar as seguintes; o progresso termina em 1.
  - E2E 15 (líder do seed, num evento do seed): `Adicionar fotos e vídeos` com uma foto (PNG gerado) e um vídeo de 1 s (gerado com ffmpeg no `beforeAll`); `Preparando…` aparece e some; as duas miniaturas aparecem (a do vídeo com o símbolo de play); abrir a foto mostra `Baixar` e `Remover`; `Remover` tira a foto.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/envio-midia.test.ts` e o E2E com `tests/e2e/15-momentos-do-evento.spec.ts`
Expected: FAIL.

- [ ] **Step 3: Implement** — seção `Momentos` (grade de miniaturas; `Adicionar fotos e vídeos` com vários arquivos e barra de progresso; consulta a lista a cada 4 s enquanto houver `enviando` ou `processando`; se uma imagem ou vídeo falhar ao carregar, busca a lista de novo uma vez, porque o link pode ter vencido; recusada com o motivo e `Descartar`), visualizador em tela cheia (foto ou vídeo com controles; `Baixar` com `?baixar=1`; `Remover` quando `podeRemover`), URLs montadas com `urlDaApi`.

- [ ] **Step 4: Run tests to verify they pass** — os mesmos comandos e `npm run check`. Expected: PASS; 0 erros.

- [ ] **Step 5: Commit** — `feat(eventos): galeria de momentos na tela do evento`

### Task 12: Backup das mídias

**Files:**

- Create: `deploy/backup/midias.sh`, `tests/unit/backup-midias.test.ts`
- Modify: `deploy/backup/backup.sh` (chama `midias.sh` depois do banco; falha dele → `falhar "a cópia das mídias falhou."`), `deploy/backup/restaurar.sh` (com `RESTAURAR_MIDIAS=1`, copia `midiascrypt:atual` para a pasta de mídias), `deploy/backup/Dockerfile` (copia `midias.sh`), `deploy/docker-compose.yml` (o `backup` monta `eagles_midias:/midias:ro` e recebe `MIDIAS_DIR=/midias/acervo`), `tests/unit/compose-midias.test.ts` (o volume também no `backup`, como `:ro`)

**Interfaces:**

- `midias.sh` recebe `REMOTO`, `BACKUP_SENHA`, `DATA`, `MIDIAS_DIR` e, se houver, `RCLONE_CONFIG`. Sem `REMOTO`: escreve `mídias sem cópia externa` e sai com 0. Com `REMOTO`: remoto `crypt` por variáveis (`RCLONE_CONFIG_MIDIASCRYPT_TYPE=crypt`, `RCLONE_CONFIG_MIDIASCRYPT_REMOTE="$REMOTO/midias"`, `RCLONE_CONFIG_MIDIASCRYPT_PASSWORD="$(rclone obscure "$BACKUP_SENHA")"`), depois `rclone sync "$MIDIAS_DIR" midiascrypt:atual --backup-dir "midiascrypt:removidas/$DATA"`, `rclone delete --min-age 90d midiascrypt:removidas` e `rclone rmdirs midiascrypt:removidas --leave-root`; qualquer falha do rclone → sai com erro.

- [ ] **Step 1: Write the failing tests** (um `rclone` de mentira no `PATH` grava os argumentos e `RCLONE_CONFIG_MIDIASCRYPT_REMOTE`, e responde `OBSCURECIDO` ao `obscure`):
  - `sem destino, avisa e não chama o rclone`.
  - `com destino, sincroniza criptografado e guarda os removidos por 90 dias` (as três chamadas, nessa ordem, com os argumentos exatos; o remoto aponta para `<REMOTO>/midias`).
  - `rclone falhando faz o script sair com erro`.
  - `backup.sh, restaurar.sh e midias.sh passam no sh -n`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/backup-midias.test.ts tests/unit/compose-midias.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement** — os scripts e o compose.

- [ ] **Step 4: Run tests to verify they pass** — o mesmo comando. Expected: PASS.

- [ ] **Step 5: Commit** — `feat(backup): cópia criptografada das mídias`

### Task 13: Documentos e verificação final

**Files:**

- Modify: `README.md`, `docs/07-roadmap-proximas-ondas.md` (seção nova e linha de base), `docs/05-modulo-05-eventos-ciclo-1.md` (convite, categorias e momentos), `docs/adr/0003-dados-de-menores.md` (nota de 10/12/2026: galeria de momentos sem regra extra para menores, decisão D6), situação do spec (`implementado em <data> (aprovado em 10/12/2026)`)

- [ ] **Step 1: Escrever os documentos.**
- [ ] **Step 2: Verificação completa**

Run: `npm test`, `npm run check`, `npm run build`, `npm run build:api`, `node deploy/peso-inicial.mjs`, `git ls-files -z | xargs -0 npx prettier --check --ignore-unknown` e todos os E2E
Expected: tudo passa; JS inicial até 100 KB.

- [ ] **Step 3: Commit** — `docs: convite, categorias do PG e momentos`
