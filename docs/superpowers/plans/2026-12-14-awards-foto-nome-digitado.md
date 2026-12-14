# Eagles Awards: foto para quem não tem cadastro — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** cada nome digitado de um registro do Eagles Awards pode ter uma foto enviada à mão, limpa pelo container de mídias, que aparece no lugar das iniciais na cerimônia e nos cards.

**Architecture:** `award_entry_member` ganha `photo_file_id` (arquivo do escopo novo `award_foto`, só em nome digitado). A foto entra por uma rota própria (`POST /api/hall/fotos`) que manda a imagem ao serviço de mídias (destino novo `retrato`, até 800 px) e guarda o resultado; salvar a premiação leva o `fotoId` junto do nome. A API já entrega `fotoUrl` por membro, e a cerimônia e os cards já usam `fotoUrl` de qualquer membro: a tela só muda na folha do registro.

**Tech Stack:** SvelteKit 2 (Svelte 5 runes), TypeScript, zod, Drizzle/Postgres (PGlite nos testes), sharp (no serviço de mídias), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-14-awards-foto-nome-digitado-design.md`

## Global Constraints

- Textos exatos da folha (D1): `Adicionar foto` · `Trocar foto` · `Remover foto`. No grupo, o nome acessível leva o nome: `Adicionar foto de {nome}` · `Trocar foto de {nome}` · `Remover foto de {nome}`. Durante o envio: `Enviando foto…`.
- Limite do envio: 8 MB (`8 * 1024 * 1024`), mensagem `A foto pode ter até 8 MB.`; a tela reduz no aparelho acima de 7 MB com `reduzirParaEnvio` (`src/lib/imagem.ts`), como a arte do convite.
- O serviço limpa no destino novo `retrato`: lado maior até 800 px, sem metadados, até 3 MB; PNG continua PNG, o resto vira JPEG.
- Escopo novo `award_foto`: só entra por `POST /api/hall/fotos` (`hall.manage`). A rota genérica `POST /api/arquivos` recusa com 400 `A foto de quem não tem cadastro se envia na folha do registro.`; o `DELETE /api/arquivos/[id]` recusa com 403 `A foto de quem não tem cadastro se troca ou remove na folha do registro.`; o `GET` entrega a quem tem `hall.view` (D5, sem regra de idade).
- Falhas do serviço: não configurado → 503 `Fotos e vídeos ainda não estão configurados no servidor.`; fora do ar → 503 `Não foi possível preparar a foto agora. Tente de novo em alguns minutos.`; recusado → 400 com a frase e o `codigo` do serviço.
- Foto só em nome digitado: CHECK no banco e `{ pessoaId }` continua `.strict()` no esquema.
- Salvar com `fotoId` inexistente, de outra equipe ou de outro escopo → 400 `Foto não encontrada.`
- Reaproveitamento (D4), dentro da mesma premiação: chave do nome = `nome.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR')`; vale a primeira foto na ordem categoria → registro → membro.
- Limpeza: `award_foto` que nenhum membro usa e foi criado antes do corte de 24 h sai em `apagarArquivosOrfaos`, como as imagens de troféu.
- Textos em português simples. Nomes de pessoas nos testes: fictícios (Fulano, Ciclano, Beltrano, Beltrana). Nenhum ID de modelo no repositório. Commits com as linhas `Co-Authored-By` e `Claude-Session` desta sessão.
- Não enfraquecer `tests/unit/rotas-declaram-permissao.test.ts` (todo `+server.ts` novo tem `can(`). Specs E2E temporários (`tests/e2e/zz-*.spec.ts`) são apagados antes de cada commit.
- E2E: `CI=1 PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/s/408568641850/scratchpad/pw npx playwright test <arquivos> --trace off --reporter=line --retries=0`

## Review Focus

1. `fotoId` de uma foto de troféu ou que não existe no salvar: 400 `Foto não encontrada.` e nada muda — teste na Task 2.
2. `{ pessoaId, fotoId }` no salvar: 400; e o banco recusa foto em membro com cadastro — testes nas Tasks 1 e 2.
3. A mesma foto em dois nomes: a limpeza mantém o arquivo enquanto algum membro usa e apaga o que ninguém usa — teste na Task 2 (manutenção).
4. Quem só vê o Hall abre a foto de uma premiação publicada; o visitante não abre; o membro não envia — testes nas Tasks 2 e 3.
5. Reaproveitar por nome ignora maiúsculas e espaços, e uma foto removida à mão não volta enquanto o nome continua o mesmo — teste na Task 4.

---

### Task 1: Banco — foto no membro e escopo `award_foto`

**Files:**

- Create: `src/lib/server/db/migrations/0041_awards_foto_nome_digitado.sql`
- Modify: `src/lib/server/db/migrations/meta/_journal.json`, `src/lib/server/db/schema/index.ts`, `src/lib/server/arquivos/validacao.ts`
- Test: `tests/integration/hall-banco.test.ts` (e `migracoes-batem-com-schema.test.ts` sem mudança)

**Interfaces:**

- Produces:
  - coluna `award_entry_member.photo_file_id uuid` → `file_asset(id)` `ON DELETE SET NULL`; CHECK `award_entry_member_photo_only_typed` (`photo_file_id IS NULL OR typed_name IS NOT NULL`); índice `award_entry_member_photo_idx (photo_file_id)`; `'award_foto'` no CHECK `file_asset_scope_valid`
  - Drizzle: `awardEntryMember.photoFileId`, relação `photo` em `awardEntryMemberRelations`
  - `ESCOPOS_VALIDOS` com `'award_foto'`, `MIMES_POR_ESCOPO.award_foto = MIMES_IMAGEM`, `ehEscopoFotoAward(scope: string): scope is 'award_foto'`

- [ ] **Step 1: Escrever o teste que falha** em `hall-banco.test.ts`, com o mesmo preparo de `membro do registro é pessoa ou nome digitado, nunca os dois nem nenhum`:

```ts
it('foto só em nome digitado; apagar o arquivo tira a foto do membro', async () => {
	// foto = file_asset da equipe com scope 'award_foto'
	// 1) membro { typedName: 'Fulano Antigo', photoFileId: foto.id } entra
	// 2) membro { personId: <pessoa>, photoFileId: foto.id } é recusado (rejects.toThrow)
	// 3) delete do file_asset → o membro do passo 1 fica com photoFileId null
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/integration/hall-banco.test.ts`
Expected: FAIL (coluna `photo_file_id` não existe; escopo `award_foto` recusado).

- [ ] **Step 3: Escrever a migração 0041, a entrada no journal** (`idx: 41`, `when: 1799000000000`, `tag: "0041_awards_foto_nome_digitado"`), **o schema e a validação**. O CHECK de escopo é recriado com a lista da 0039 mais `'award_foto'`.

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run tests/integration/hall-banco.test.ts tests/integration/migracoes-batem-com-schema.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit** — `feat(hall): banco guarda a foto do nome digitado`

### Task 2: API — salvar, ler, entregar e limpar a foto

**Files:**

- Modify: `src/lib/shared/hall/esquemas.ts`, `src/lib/shared/hall/tipos.ts`, `src/lib/server/hall/premiacoes.ts` (`carregarEdicao`, `salvarConteudo`), `src/routes/api/arquivos/[id]/+server.ts`, `src/lib/server/arquivos/fotos.ts` (`apagarArquivosOrfaos`)
- Test: `tests/integration/api-hall-premiacoes.test.ts`, `api-hall-resultados.test.ts`, `hall-arquivos.test.ts`, `manutencao.test.ts`

**Interfaces:**

- Consumes: Task 1 (`photoFileId`, `award_foto`, `ehEscopoFotoAward`).
- Produces:
  - `membroEntrada`: `{ pessoaId }` (strict, sem mudança) | `{ nome, fotoId?: string }` (strict; `fotoId` = `z.string().uuid('Foto inválida.')`)
  - `MembroApi = { pessoaId: string | null; nome: string; fotoUrl: string | null; fotoId: string | null }` — nome digitado com foto: `fotoId = <id>` e `fotoUrl = '/api/arquivos/<id>'`; pessoa do app: `fotoId: null` e `fotoUrl` pela regra de hoje (`podeVerFotoDePerfil`)

Os arquivos `award_foto` dos testes desta task entram direto no banco (a rota de envio é da Task 3).

- [ ] **Step 1: Escrever os testes que falham**

`api-hall-premiacoes.test.ts`:

```ts
it('nome digitado guarda a foto; a mesma foto serve a dois nomes', async () => {
	// salvar: categoria A com { nome: 'Fulano Antigo', fotoId: f1 } e { nome: 'Ciclano' };
	//         categoria B com { nome: 'fulano antigo', fotoId: f1 } → 200
	// abrir: o membro com foto volta como
	expect(membro).toEqual({
		pessoaId: null,
		nome: 'Fulano Antigo',
		fotoId: f1,
		fotoUrl: `/api/arquivos/${f1}`
	});
	// Ciclano: fotoId null e fotoUrl null; pessoa do app: fotoId null
});

it('foto que não existe ou de outro escopo é recusada e nada muda', async () => {
	// fotoId de um file_asset 'trofeu_foto' → { status: 400, corpo.erro: 'Foto não encontrada.' }
	// fotoId uuid aleatório → o mesmo; a revisão continua a mesma
});

it('foto junto de pessoa do app é recusada', async () => {
	// membros: [{ pessoaId: c.pessoas.membro, fotoId: f1 }] → status 400
});
```

`api-hall-resultados.test.ts`:

```ts
it('o membro vê a foto do nome digitado na premiação publicada e abre o arquivo; o visitante não', async () => {
	// premiação publicada com o vencedor { nome: 'Beltrano', fotoId: f1 }
	// resultado para o membro: fotoUrl `/api/arquivos/${f1}`
	// GET /api/arquivos/f1 (rota [id]): membro → 200; visitante → 403
});
```

`hall-arquivos.test.ts`:

```ts
it('foto de nome digitado não sai pela rota genérica (403) e continua no banco', async () => {
	// DELETE /api/arquivos/<award_foto> pela conselheira →
	// { status: 403, erro: 'A foto de quem não tem cadastro se troca ou remove na folha do registro.' }
});
```

`manutencao.test.ts` (no molde de `apaga arquivos órfãos do Hall…`):

```ts
it('apaga foto de nome digitado sem uso e mantém a usada e a recente', async () => {
	// award_foto antiga usada por um membro, antiga sem uso e recente sem uso
	// depois de apagarArquivosOrfaos: só a antiga sem uso sumiu
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/integration/api-hall-premiacoes.test.ts tests/integration/api-hall-resultados.test.ts tests/integration/hall-arquivos.test.ts tests/integration/manutencao.test.ts`
Expected: FAIL nos testes novos (`fotoId` recusado pelo esquema `.strict()`, `fotoId` ausente na resposta, GET/DELETE sem regra para `award_foto`, arquivo sem uso não apagado).

- [ ] **Step 3: Implementar.** `salvarConteudo` confere os `fotoId` distintos com uma consulta (`team_id` da equipe, `scope = 'award_foto'`) antes de gravar e grava `photoFileId`; `carregarEdicao` lê `photoFileId`. No `GET` de `/api/arquivos/[id]`, `award_foto` → `can(actor, 'hall.view', escopoDoHall(actor, 'hall.view'))`; no `DELETE`, a recusa vem antes da regra de quem enviou (como `evento_convite`). Rodar `npm run check` e acrescentar `fotoId: null` onde mais um `MembroApi` for montado.

- [ ] **Step 4: Rodar e ver passar** (mesmo comando do Step 2, mais `npm run check`)
      Expected: PASS; check com 0 erros.

- [ ] **Step 5: Commit** — `feat(hall): salvar e ler a foto do nome digitado`

### Task 3: Envio da foto pelo serviço de mídias

**Files:**

- Modify: `src/midias/imagem.ts` (`LADO_MAX.retrato = 800`; destino `'arte' | 'anexo' | 'retrato'`), `src/midias/servidor.ts` (aceita `retrato`), `src/lib/server/midias/cliente.ts`, `src/lib/server/midias/resposta.ts`, `src/lib/shared/hall/regras.ts`, `src/routes/api/arquivos/+server.ts`
- Create: `src/routes/api/hall/fotos/+server.ts`
- Test: `tests/integration/midias-imagem.test.ts`, `tests/integration/api-hall-fotos.test.ts` (novo)

**Interfaces:**

- Consumes: Task 1 (`award_foto`).
- Produces:
  - `clienteMidias().limparImagem(bytes, destino: 'arte' | 'anexo' | 'retrato')`; `mensagemForaDoAr` e `respostaDeFalhaDasMidias` aceitam `'a foto'`
  - `MAX_BYTES_FOTO_NOME = 8 * 1024 * 1024` e `REDUZIR_FOTO_NOME_ACIMA_DE = 7 * 1024 * 1024` em `$shared/hall/regras`
  - `POST /api/hall/fotos` (multipart `file`) → 201 `{ arquivo: { id: string; url: string } }`, `url = '/api/arquivos/<id>'`; arquivo `foto.jpg` ou `foto.png`, `ownerPersonId: null`; auditoria `file.enviado` com o mesmo `after` da rota genérica. Ordem: 401 → 403 `Sem permissão para enviar fotos do Eagles Awards.` → 400 `Formulário de envio inválido.` → 400 `Nenhum arquivo foi enviado.` → 400 `O arquivo enviado está vazio.` → 400 `A foto pode ter até 8 MB.` → falhas do serviço (`respostaDeFalhaDasMidias(e, 'a foto')`) → 201

- [ ] **Step 1: Escrever os testes que falham**

`midias-imagem.test.ts` (bloco do sharp de verdade):

```ts
it('retrato vai até 800 px', async () => {
	// JPEG 2000 × 1500 → limparImagem(bytes, 'retrato') → largura 800 e altura 600
});
```

`api-hall-fotos.test.ts` (com `montarCenarioHall` e `subirServicoMidias` / `configurarAmbienteMidias` / `limparAmbienteMidias`, enviando `FormData` como o `enviarArte` de `api-convite.test.ts`):

```ts
it('a conselheira envia: a foto chega limpa, com até 800 px, e o membro abre', async () => {
	// JPEG 2000 × 1500 com EXIF marcado → 201 e url /^\/api\/arquivos\/[0-9a-f-]{36}$/
	// GET pelo membro → 200, image/jpeg, sem o marcador, largura 800
});
it('o membro não envia (403)', ...); // { erro: 'Sem permissão para enviar fotos do Eagles Awards.' }
it('acima de 8 MB dá 400 com a mensagem', ...); // 8 * 1024 * 1024 + 1 bytes → { erro: 'A foto pode ter até 8 MB.' }
it('arquivo que não é imagem dá 400 com a mensagem do serviço', ...);
// → { erro: 'Este arquivo não é uma foto ou vídeo válido.', codigo: 'nao_e_midia' }
it('sem o serviço configurado dá 503 com a mensagem', ...);
// → { erro: 'Fotos e vídeos ainda não estão configurados no servidor.' }
it('serviço fora do ar dá 503 com a mensagem de tentar de novo', ...);
// → { erro: 'Não foi possível preparar a foto agora. Tente de novo em alguns minutos.' }
it('a rota genérica de arquivos não aceita o escopo da foto', ...);
// → 400 { erro: 'A foto de quem não tem cadastro se envia na folha do registro.' }
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/integration/midias-imagem.test.ts tests/integration/api-hall-fotos.test.ts`
Expected: FAIL (destino `retrato` desconhecido; rota não existe).

- [ ] **Step 3: Implementar** o destino, a rota (no molde de `POST /api/eventos/[id]/convite/arte`, com `can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))`) e a recusa na rota genérica, logo depois da recusa de `evento_convite`.

- [ ] **Step 4: Rodar e ver passar** (mesmo comando, mais `npx vitest run tests/unit/rotas-declaram-permissao.test.ts tests/unit/midias-isolamento.test.ts`)
      Expected: PASS.

- [ ] **Step 5: Commit** — `feat(hall): envio da foto do nome digitado pelo serviço de mídias`

### Task 4: Folha do registro — Adicionar, Trocar e Remover foto

**Files:**

- Modify: `src/lib/hall/edicao-local.ts`, `src/lib/hall/api.ts`, `src/lib/hall/FolhaRegistro.svelte`, `src/routes/hall-da-fama/premiacoes/[ano]/+page.svelte`
- Create: `src/lib/hall/FotoDoNome.svelte`
- Test: `tests/unit/hall-edicao-local.test.ts`, `tests/e2e/10-hall-da-fama.spec.ts`

**Interfaces:**

- Consumes: Task 2 (`MembroApi.fotoId`, `membroEntrada` com `fotoId`), Task 3 (`POST /api/hall/fotos`, `REDUZIR_FOTO_NOME_ACIMA_DE`).
- Produces (`edicao-local.ts`):
  - `type FotoLocal = { arquivoId: string; url: string }`
  - `type MembroLocal = { pessoaId: string; nome: string } | { nome: string; foto?: FotoLocal | null }`
  - `paraLocal`: nome digitado com `fotoId` → `foto: { arquivoId: fotoId, url: fotoUrl }`, sem → `foto: null`; `paraEntrada`: nome digitado com foto → `{ nome, fotoId }`, sem → `{ nome }`
  - `chaveDoNome(nome: string): string` (Global Constraints)
  - `fotosPorNome(categorias: CategoriaLocal[]): Map<string, FotoLocal>`
  - `type EstadoFotoDoNome = { foto: FotoLocal | null; origem: 'enviada' | 'reuso' | 'removida' | null; chave: string }`
  - `fotoAoDigitar(estado: EstadoFotoDoNome, nome: string, fotos: ReadonlyMap<string, FotoLocal>): EstadoFotoDoNome` — `enviada` fica; `removida` fica enquanto a chave não muda; nos outros casos vale `fotos.get(chave)` (`origem: 'reuso'`, ou `null` sem foto)
  - `api.ts`: `enviarFotoDoNome(arquivo: File): Promise<FotoLocal>`
  - `FotoDoNome.svelte`: props `nome: string`, `foto: FotoLocal | null`, `comNome?: boolean`, `enviando = $bindable(false)`, `aoMudar: (foto: FotoLocal | null) => void`, `aoErro: (mensagem: string | null) => void`. Mostra `AvatarFoto` (40 px) e os botões dos textos exatos; `input type="file"` escondido com `accept="image/jpeg,image/png,image/webp"`; reduz acima de 7 MB antes de enviar.

Na folha: no modo "Nome digitado", `FotoDoNome` fica logo abaixo do campo Nome e o estado segue `fotoAoDigitar` a cada mudança do nome (enviar → `origem: 'enviada'`, remover → `'removida'`). Ao abrir um registro salvo, a foto que ele já tem conta como `enviada` (mudar o nome não a troca). No modo "Grupo", abaixo das pílulas, uma lista `aria-label="Fotos de quem não tem cadastro"` com um `FotoDoNome comNome` por nome digitado; ao adicionar um nome, a foto vem de `fotosDosNomes` pela chave. Prop nova da folha: `fotosDosNomes: ReadonlyMap<string, FotoLocal>`; a página passa `fotosPorNome(categorias)`. `Salvar registro` fica desabilitado enquanto uma foto é enviada. Erros do envio aparecem na mensagem de erro que a folha já tem.

- [ ] **Step 1: Escrever os testes unitários que falham** em `hall-edicao-local.test.ts`:

```ts
it('paraLocal e paraEntrada levam a foto do nome digitado, e da pessoa do app só o id', () => {
	// membro da API { pessoaId: null, nome: 'Fulano Antigo', fotoId: F1, fotoUrl: `/api/arquivos/${F1}` }
	expect(local.membros[0]).toEqual({
		nome: 'Fulano Antigo',
		foto: { arquivoId: F1, url: `/api/arquivos/${F1}` }
	});
	expect(entrada.membros).toEqual([{ nome: 'Fulano Antigo', fotoId: F1 }]);
	// pessoa do app com fotoUrl de perfil → [{ pessoaId: P1 }]; nome sem foto → [{ nome: 'Ciclano' }]
});

it('fotosPorNome ignora maiúsculas e espaços e fica com a primeira foto na ordem', () => {
	// 'Fulano  Antigo' (F1) na 1ª categoria e 'fulano antigo' (F2) na 2ª
	expect(fotosPorNome(categorias).get(chaveDoNome(' FULANO antigo '))).toEqual(F1local);
	expect(fotosPorNome(categorias).has(chaveDoNome('Beltrano'))).toBe(false); // nome sem foto
});

it('fotoAoDigitar traz a foto do nome e respeita a enviada e a removida à mão', () => {
	// vazio + 'Fulano Antigo' → { foto: F1local, origem: 'reuso', chave: 'fulano antigo' }
	// reuso + 'Fulano Antig' → { foto: null, origem: null, chave: 'fulano antig' }
	// enviada (F9) + 'Fulano Antigo' → foto F9, origem 'enviada'
	// removida (chave 'fulano antigo') + 'Fulano Antigo ' → { foto: null, origem: 'removida' }
	// removida + 'Beltrano' → { foto: null, origem: null, chave: 'beltrano' }
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/hall-edicao-local.test.ts`
Expected: FAIL (`fotosPorNome`, `chaveDoNome` e `fotoAoDigitar` não existem; `paraLocal` não leva a foto).

- [ ] **Step 3: Implementar as funções de `edicao-local.ts`** e rodar o Step 2 de novo — Expected: PASS.

- [ ] **Step 4: Escrever o E2E que falha** em `10-hall-da-fama.spec.ts`:

```ts
test('premiação: foto para nome digitado, reaproveitada em outra categoria', async ({ page }) => {
	// ana@eagles.local, 390 × 844; criar a premiação de (ano atual − 2) preenchendo "Ano"
	// categoria 1: registro "Nome digitado" 'Fulano Antigo' → "Adicionar foto" → PNG 300 × 300 (sharp)
	//   → botões "Trocar foto" e "Remover foto" visíveis → "Salvar registro"
	// categoria 2: registro "Grupo" com uma pessoa do app (busca como no teste existente)
	//   e o nome digitado 'fulano antigo' → botão "Trocar foto de fulano antigo" já visível
	// "Salvar alterações", recarregar, abrir o registro do grupo (botão /^Editar .*fulano antigo/)
	//   → "Trocar foto de fulano antigo" visível; verificarSemOverflow; erros.verificar()
});
```

- [ ] **Step 5: Rodar e ver falhar**

Run: o comando E2E das Global Constraints com `tests/e2e/10-hall-da-fama.spec.ts -g "foto para nome digitado"`
Expected: FAIL (não acha `Adicionar foto`).

- [ ] **Step 6: Implementar `enviarFotoDoNome`, `FotoDoNome.svelte`, a folha e a página.**

- [ ] **Step 7: Rodar e ver passar**

Run: `npx vitest run tests/unit/hall-edicao-local.test.ts`, `npm run check` e o E2E 10 inteiro.
Expected: PASS; check com 0 erros.

- [ ] **Step 8: Commit** — `feat(hall): foto para nome digitado na folha do registro`

### Task 5: Documentos e verificação final

**Files:**

- Modify: `docs/07-roadmap-proximas-ondas.md` (seção do Hall da Fama: item "Foto para nome digitado (`0041_awards_foto_nome_digitado.sql`)", com D1 a D6, a dependência do serviço de mídias — `DEPLOY.md` §2.8 — e a linha de base atualizada), o spec (situação: implementado)

- [ ] **Step 1: Verificação completa.** `npm test`, `npm run check`, `npm run build`, `npm run build:api`, `node deploy/peso-inicial.mjs` (limite 100 KB), `git ls-files -z | xargs -0 npx prettier --check --ignore-unknown` e todos os E2E.
      Expected: tudo passa; anotar os números para a linha de base.

- [ ] **Step 2: Atualizar os documentos** com os números do Step 1 (rotas da API, migrações, suítes, testes, E2E e peso).

- [ ] **Step 3: Commit** — `docs: foto para nome digitado no Eagles Awards`
