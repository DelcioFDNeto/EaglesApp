# Cadastro com foto, senha nova e dois consentimentos — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** foto obrigatória no cadastro pelo link (antes do Draft), senha de 6 caracteres com maiúscula e minúscula e um guia ao vivo, e só dois consentimentos (dados cadastrais e foto).

**Architecture:** a regra da senha vira uma função compartilhada (`src/lib/shared/senha.ts`) usada pelo servidor e por um componente de guia. A foto do link fica na própria ficha (`cadastro_recebido`) até a decisão e vira foto de perfil na aprovação. Os dois tipos de consentimento que saem deixam de ser oferecidos, e o código que restringia menores por eles é removido.

**Tech Stack:** SvelteKit 2 (Svelte 5 runes), TypeScript, zod, Drizzle/Postgres (PGlite nos testes), sharp, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-10-cadastro-foto-senha-consentimentos-design.md`

## Global Constraints

- Senha: pelo menos 6 caracteres, uma letra maiúscula e uma minúscula (Unicode: `\p{Lu}` e `\p{Ll}`); continua recusando senha comum e senha com o próprio nome. Vale em convite, redefinir senha, trocar senha e senha provisória da Administração. Senhas existentes continuam entrando.
- Mensagens novas, exatas: `A senha precisa ter pelo menos 6 caracteres.` · `A senha precisa ter pelo menos uma letra maiúscula.` · `A senha precisa ter pelo menos uma letra minúscula.`
- Itens do guia, exatos: `Pelo menos 6 caracteres` · `Uma letra maiúscula` · `Uma letra minúscula` · `As duas senhas são iguais`.
- Consentimentos oferecidos: só `dados_cadastrais` e `foto`. Registros antigos dos outros tipos ficam no banco e não aparecem. Menores: nome completo nos textos de WhatsApp (RN-33 continua: nunca foto, telefone ou e-mail) e entram na IA só pseudonimizados.
- Foto do link: só para maiores, etapa logo antes do Draft, obrigatória (`Envie uma foto sua para continuar.`); guardada na ficha como WebP de até 800 px; vira `perfil_foto` com `photoUrl = /api/arquivos/<id>` na aprovação.
- Textos em português simples, frases curtas. Nenhum ID de modelo no repositório. Commits com as linhas `Co-Authored-By` e `Claude-Session` desta sessão.
- Não enfraquecer `tests/unit/rotas-declaram-permissao.test.ts`. Specs E2E temporários (`tests/e2e/zz-*.spec.ts`) são apagados antes de cada commit.
- E2E: `CI=1 PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/s/408568641850/scratchpad/pw npx playwright test <arquivos> --trace off --reporter=line --retries=0`

## Review Focus

1. Foto HEIC ou outro arquivo que não é imagem: o servidor responde 400 com `campo: 'foto'` e a pessoa volta para a etapa da foto com a mensagem — testes na Task 4 (HEIC) e na Task 5 (`etapaDoCampo('foto')`).
2. Rascunho com foto passando do limite do `localStorage`: o formulário continua funcionando, com a foto só na memória — teste na Task 5.
3. Ficha de maior enviada antes desta mudança (sem foto) ainda pode ser aprovada e gera só `dados_cadastrais` — teste na Task 4.
4. Letras com acento na senha: `Ágil12` passa; `çãoçãoç` falha por falta de maiúscula — teste na Task 1.
5. A lista da fila (até 300 fichas) não pode carregar fotos — teste na Task 4.

---

### Task 1: Regra da senha

**Files:**

- Modify: `src/lib/shared/senha.ts`, `src/lib/server/auth/password.ts`
- Create: `tests/unit/senha-regra.test.ts`
- Modify: os testes de integração das quatro rotas, `tests/integration/api-auth.test.ts`, `api-convite-pessoas.test.ts`, `primeiro-acesso.test.ts` e `api-contas-suporte.test.ts`, e `tests/e2e/06-navegacao-e-senha.spec.ts` (`NOVA_SENHA`)

**Interfaces:**

- Produces:
  - `MIN_PASSWORD_LENGTH = 6`
  - `type PasswordProblem = 'curta' | 'sem_maiuscula' | 'sem_minuscula' | 'comum' | 'contem_nome'` e `PASSWORD_PROBLEM_MESSAGE` com as mensagens exatas acima (as de `comum` e `contem_nome` não mudam)
  - `type RequisitoSenha = { chave: 'tamanho' | 'maiuscula' | 'minuscula'; texto: string; ok: boolean }`
  - `requisitosDaSenha(senha: string): RequisitoSenha[]`, nessa ordem, com os textos do guia
  - `validatePassword(password, fullName?)` checa na ordem: curta, sem_maiuscula, sem_minuscula, comum, contem_nome

- [ ] **Step 1: Write the failing test** (`tests/unit/senha-regra.test.ts`)

```ts
it('requisitos marcam o que a senha já cumpre', () => {
	expect(requisitosDaSenha('abc')).toEqual([
		{ chave: 'tamanho', texto: 'Pelo menos 6 caracteres', ok: false },
		{ chave: 'maiuscula', texto: 'Uma letra maiúscula', ok: false },
		{ chave: 'minuscula', texto: 'Uma letra minúscula', ok: true }
	]);
	expect(requisitosDaSenha('Aguia7').every((r) => r.ok)).toBe(true);
});
it('validatePassword segue a regra nova', () => {
	expect(validatePassword('Abcde')).toBe('curta');
	expect(validatePassword('abcdef')).toBe('sem_maiuscula');
	expect(validatePassword('ABCDEF')).toBe('sem_minuscula');
	expect(validatePassword('Aguia7')).toBeNull();
	expect(validatePassword('Minhasenha')).toBe('comum');
	expect(validatePassword('Marcos2024', 'Marcos Lima')).toBe('contem_nome');
});
it('letras com acento contam', () => {
	expect(validatePassword('Ágil12')).toBeNull();
	expect(validatePassword('çãoçãoç')).toBe('sem_maiuscula');
});
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/senha-regra.test.ts` — Expected: FAIL (`requisitosDaSenha` não existe).
- [ ] **Step 3: Implement** em `src/lib/shared/senha.ts` (constantes, tipos, `requisitosDaSenha`) e `validatePassword` em `password.ts` usando `requisitosDaSenha`.
- [ ] **Step 4: Run** o mesmo comando — Expected: PASS.
- [ ] **Step 5: Integração.** No arquivo que já testa cada rota (convite, redefinir, trocar e senha provisória), acrescente `recusa senha sem letra maiúscula`: senha `'abcdefgh'` → 400 e `erro` igual a `A senha precisa ter pelo menos uma letra maiúscula.`. Rode `npm test`; os testes que passarem a falhar com essa mensagem ganham a primeira letra maiúscula na senha (mesma intenção). `NOVA_SENHA` do E2E 06 vira `'Uma frase nova e comprida'`. Em `api-auth.test.ts`, acrescente também `senha antiga fora da regra ainda entra`: conta gravada com `hashPassword('uma senha antiga minuscula')` faz login → 200 (já passa hoje; protege a regra de que só senha nova segue a regra).
- [ ] **Step 6: Run** `npm test` — Expected: todos passam.
- [ ] **Step 7: Commit** `feat(senha): mínimo de 6 com maiúscula e minúscula`.

### Task 2: Guia da senha nas telas

**Files:**

- Create: `src/lib/ui/GuiaSenha.svelte`
- Modify: `src/routes/convite/[token]/+page.svelte`, `src/routes/resetar-senha/+page.svelte`, `src/routes/conta/senha/+page.svelte`, `src/routes/admin/PainelConta.svelte`
- Test: `tests/e2e/06-navegacao-e-senha.spec.ts`

**Interfaces:**

- Consumes: `requisitosDaSenha` (Task 1).
- Produces: `GuiaSenha` com props `{ senha: string; confirmacao?: string }`. Com `confirmacao` definida, acrescenta o item `As duas senhas são iguais` (ok quando não vazia e igual). Marcação: `<ul aria-label="O que a senha precisa ter">`, um `<li data-ok="true|false">` por item; um `role="status"` só para leitor de tela com `A senha cumpre todos os requisitos.` ou `Falta: ` + os itens que faltam em minúsculas, separados por vírgula, e ponto final.

- [ ] **Step 1: Write the failing test.** No teste de troca de senha do E2E 06, antes de preencher a senha nova: digitar `abc` em "Nova senha" e conferir `data-ok="false"` em `Pelo menos 6 caracteres` e `Uma letra maiúscula`, `data-ok="true"` em `Uma letra minúscula`; depois de preencher `NOVA_SENHA` nos dois campos, os quatro itens com `data-ok="true"`.
- [ ] **Step 2: Run** o E2E 06 — Expected: FAIL (a lista não existe).
- [ ] **Step 3: Implement** o componente e coloque-o embaixo do campo de senha nas quatro telas (com `confirmacao` onde há "Repita a senha"). Tire a ajuda antiga que citava `MIN_PASSWORD_LENGTH`.
- [ ] **Step 4: Run** o E2E 06 e `npm run check` — Expected: PASS e 0 erros.
- [ ] **Step 5: Commit** `feat(senha): guia com o que a senha precisa ter`.

### Task 3: Só dois consentimentos

**Files:**

- Modify: `src/lib/server/pessoas/consentimento.ts`, `src/routes/api/pessoas/[id]/consentimentos/+server.ts`, `src/lib/pessoas/ConsentimentosPessoa.svelte`, `src/lib/server/db/schema/index.ts` (comentário do `kind`)
- Modify (nomes no WhatsApp): `src/routes/api/escalas/+server.ts`, `src/routes/api/draft/perfis/+server.ts`, `src/routes/api/comunicacao/renderizar/+server.ts`, `src/routes/responsabilidades/+page.svelte`, `src/routes/eventos/[id]/+page.svelte`, `src/routes/draft/+page.svelte`
- Modify (IA): `src/lib/server/ia/perguntas.ts` (filtro por `uso_ia` perto da linha 404), `src/routes/api/ia/analisar/+server.ts` (perto da linha 188)
- Test: `tests/unit/onda3.test.ts`, `tests/integration/api-onda3.test.ts`, `tests/integration/api-ia.test.ts`, `tests/integration/api-responsabilidades.test.ts`, `tests/integration/api-draft.test.ts`, `tests/integration/api-comunicacao.test.ts`

**Interfaces:**

- Produces:
  - `TIPOS_CONSENTIMENTO = ['dados_cadastrais', 'foto'] as const`; `ROTULO_CONSENTIMENTO` só com os dois
  - a API de consentimentos recusa os outros tipos (o `z.enum` já faz isso) e devolve estados e histórico só com os dois tipos; as linhas antigas ficam no banco (a restrição `consent_kind_valido` da migração 0016 não muda)
  - saem `iniciais`, `nomeParaCompartilhar` e `nomesRestritos` de `consentimento.ts`, o campo `nomeParaCompartilhar` de `/api/escalas` e o `nomesRestritos` de `/api/draft/perfis`; as telas e `comunicacao/renderizar` usam o nome completo (`pessoaNome`)
  - `ConsentimentosPessoa.svelte`: mapa novo `O_QUE_COBRE`, mostrado embaixo do nome de cada item, seguido de `Se revogar: ` + o texto de `EFEITO_REVOGAR` (que perde os dois tipos que saíram). Textos exatos:
    - `dados_cadastrais`: `O que a pessoa informou no cadastro, como contato, família e região, para a equipe cuidar dela e organizar agenda e escalas.`
    - `foto`: `A foto de perfil, que aparece no cartão, nas listas e no Hall, só dentro do app.`

- [ ] **Step 1: Write the failing tests.**
  - `onda3.test.ts`: troque os testes de `nomeParaCompartilhar` e de `uso_ia` por `estados mostram só dados cadastrais e foto, mesmo com histórico antigo` (com linhas de `uso_ia` no histórico, `estadoDosConsentimentos` devolve exatamente os tipos `['dados_cadastrais', 'foto']`).
  - `api-onda3.test.ts`: registrar `tipo: 'uso_ia'` → 400 e `tipo: 'compartilhamento_externo'` → 400; o GET devolve 2 estados; uma linha antiga de `uso_ia` gravada direto no banco não aparece no histórico e continua no banco.
  - `api-ia.test.ts`: o teste do menor sem `uso_ia` passa a esperar que ele entre na análise, pseudonimizado.
  - `api-responsabilidades.test.ts`: o menor vem com o nome completo em `pessoaNome` e sem a chave `nomeParaCompartilhar`.
  - `api-draft.test.ts`: a resposta não tem `nomesRestritos`.
  - `api-comunicacao.test.ts`: `mensagem com a escala traz o nome completo do menor` (menor sem consentimento escalado no evento; o texto renderizado contém o nome completo dele).
- [ ] **Step 2: Run** `npx vitest run tests/unit/onda3.test.ts tests/integration/api-onda3.test.ts tests/integration/api-ia.test.ts tests/integration/api-responsabilidades.test.ts tests/integration/api-draft.test.ts tests/integration/api-comunicacao.test.ts` — Expected: FAIL nos casos novos.
- [ ] **Step 3: Implement.** Tire também o filtro por `uso_ia` do chat (`perguntas.ts`, perto da linha 404) e de `analisar` (perto da linha 188), e atualize os comentários que citam os dois tipos (`consentimento.ts` linhas 23-25, `perguntas.ts` linha 36, `schema/index.ts` linha 2036). No fim, `grep -rn "uso_ia\|compartilhamento_externo" src` só pode achar a migração 0016 e o comentário do schema.
- [ ] **Step 4: Run** o mesmo comando e `npm run check` — Expected: PASS e 0 erros.
- [ ] **Step 5: Commit** `feat(lgpd): só os consentimentos de dados cadastrais e foto`.

### Task 4: Foto na ficha (banco, rota pública e fila)

**Files:**

- Modify: `src/lib/server/db/schema/index.ts` (`cadastroRecebido`: `fotoBase64: text('foto_base64')`, `fotoMime: text('foto_mime')`)
- Create: `src/lib/server/db/migrations/0038_cadastro_foto.sql` e a entrada `idx 38`, tag `0038_cadastro_foto` em `meta/_journal.json` (copie o formato da 37, `when` maior)
- Modify: `src/lib/server/cadastro/ficha.ts`, `src/routes/api/cadastro/publico/[token]/+server.ts`, `src/routes/api/cadastro/recebidos/+server.ts`, `src/routes/api/cadastro/recebidos/[id]/+server.ts`, `src/lib/server/cadastro/fila.ts` e as três chamadas de `gravarFicha` em `src/routes/api/cadastro/recebidos/[id]/aprovar/+server.ts`
- Test: `tests/integration/api-cadastro-link.test.ts`

**Interfaces:**

- Produces:
  - `fichaSchema.foto: z.string().max(4_500_000).optional()` (3 MB, o `MAX_BYTES` de `validacao.ts`, em base64 com o prefixo); `FichaNormalizada.foto: string | null` (null para menor)
  - `normalizarFicha`: maior sem foto → `{ erro: 'Envie uma foto sua para continuar.', campo: 'foto' }`
  - `lerFotoDataUrl(dataUrl: string): { bytes: Uint8Array; mime: string } | null` em `ficha.ts`
  - rota pública: a foto é processada depois das checagens que já existem (limite por IP, link, armadilha, teto e CEP), logo antes do `insert`; foto que não abre ou que `validarArquivo({ ..., scope: 'perfil_foto' })` recusa → 400 `{ erro: 'Envie a foto em JPG, PNG ou WebP.', campo: 'foto' }`; aceita → `comprimirParaWebP({ bytes, qualidade: 85, larguraMaxima: 800 })` (se falhar, fica o arquivo validado) e grava `fotoBase64`/`fotoMime`
  - detalhe da fila: `foto: string | null` (`data:<mime>;base64,<...>`); a lista seleciona colunas explícitas, sem a foto
  - `gravarFicha`: `recebido` passa a incluir `fotoBase64` e `fotoMime`; com foto de maior e pessoa sem `photoUrl`, cria `fileAsset` `perfil_foto` (dona a pessoa, `uploadedByPersonId` = quem aprovou) e grava `photoUrl = /api/arquivos/<id>`; com aceite e foto, grava também o consentimento `foto` do titular, igual ao de `dados_cadastrais` que já existe (`notes: 'Aceite no link de cadastro.'`, `occurredAt: recebido.aceiteEm`)
  - `fecharRecebido` zera `fotoBase64` e `fotoMime`

- [ ] **Step 1: Write the failing tests.** Helper `fotoDeTeste()`: JPEG 40×40 feito com `sharp` em data URL; as fichas de maior que já existem no arquivo passam a mandar `foto`. Casos novos:
  - `ficha de maior sem foto é recusada` → 400, `campo: 'foto'`
  - `arquivo que não é imagem é recusado` (bytes de PDF) e `foto HEIC é recusada` (bytes `ftypheic`) → 400, `campo: 'foto'`
  - `ficha de maior guarda a foto comprimida` → `fotoMime === 'image/webp'` e `fotoBase64` preenchido
  - `ficha de menor não guarda foto` → `fotoBase64 === null`
  - `a lista da fila não traz a foto; o detalhe traz` → nenhum item da lista tem a chave `foto`; o detalhe começa com `data:image/webp;base64,`
  - `aprovar como pessoa nova: foto de perfil e os dois consentimentos` → `photoUrl === /api/arquivos/<id>`, arquivo `perfil_foto` da pessoa, consentimentos `['dados_cadastrais', 'foto']`, foto fora da ficha
  - `juntar com quem já tem foto mantém a foto antiga` → `photoUrl` igual ao de antes; foto fora da ficha
  - `descartar tira a foto da ficha` → `fotoBase64 === null`
  - `ficha antiga sem foto ainda é aprovada` (linha gravada direto, com `aceiteEm`) → 200 e só `dados_cadastrais`
- [ ] **Step 2: Run** `npx vitest run tests/integration/api-cadastro-link.test.ts` — Expected: FAIL nos casos novos.
- [ ] **Step 3: Implement** schema, migração, `ficha.ts`, rota pública, fila e as duas rotas da fila.
- [ ] **Step 4: Run** o mesmo comando, `npm test` e `npm run check` — Expected: PASS e 0 erros.
- [ ] **Step 5: Commit** `feat(cadastro): foto obrigatória na ficha do link`.

### Task 5: Etapa "Sua foto" na tela do link

**Files:**

- Modify: `src/lib/cadastro/estado.ts`, `src/lib/imagem.ts`, `src/lib/cadastro/CartaoEagles.svelte`, `src/routes/cadastro/[token]/+page.svelte`, a tela de revisão `src/routes/pessoas/cadastros/[id]/+page.svelte` (mostrar `foto`)
- Test: `tests/unit/cadastro-estado.test.ts`, `tests/e2e/04-cadastro-pelo-link.spec.ts`

**Interfaces:**

- Consumes: `foto` aceito pela rota pública e `foto` no detalhe da fila (Task 4).
- Produces:
  - `Etapa` ganha `'foto'`; `TITULO_ETAPA.foto = 'Sua foto'`; maior: `[..., 'talentos', 'foto', 'draft', 'revisar']`; menor sem mudança
  - `Ficha.foto: string | null` (`FICHA_VAZIA.foto = null`); `validarEtapa('foto')` sem foto → `{ foto: 'Envie uma foto sua para continuar.' }`; `etapaDoCampo('foto') === 'foto'`; `paraEnvio` leva `foto` só para maior
  - `salvarRascunho`: se gravar falhar, tenta de novo sem a foto; se falhar de novo, segue sem erro
  - `fotoParaFicha(arquivo: File): Promise<string>` em `imagem.ts`: JPEG em data URL, lado maior até 800 px, qualidade 0,85; rejeita quando o navegador não abre a imagem

- [ ] **Step 1: Write the failing tests.**
  - unidade: `maior: a foto vem logo antes do Draft`, `menor: sem etapa de foto`, `etapa da foto não avança sem foto`, `erro do servidor no campo foto volta para a etapa da foto`, `paraEnvio leva a foto de maior e não a de menor`, `rascunho grande demais não quebra` (`localStorage` falso cujo `setItem` lança quando o valor tem `data:image`: `salvarRascunho` não lança e grava a ficha sem a foto)
  - E2E 04, fluxo de maior: na etapa "Sua foto", "Próximo" sem foto mostra `Envie uma foto sua para continuar.`; enviar um JPEG feito com `sharp` em "Escolher da galeria" mostra a prévia; o cartão do Draft mostra a foto; na revisão, o aceite com os dois itens; enviar dá certo
- [ ] **Step 2: Run** `npx vitest run tests/unit/cadastro-estado.test.ts` e o E2E 04 — Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Etapa: a frase `Ela aparece no seu cartão do Draft e ajuda a equipe a te reconhecer. Só a equipe vê.`; dicas `Rosto de frente.`, `Lugar com boa luz.` e `Só você na foto.`; "Tirar foto" (`accept="image/*" capture="user"`) e "Escolher da galeria" (`accept="image/*"`); prévia e "Trocar foto"; se `fotoParaFicha` rejeitar, `Não conseguimos abrir essa foto. Tente outra, em JPG ou PNG.`
  - Revisar: os dois itens e a frase de cada um como na spec §5.2, `Você pode retirar a autorização quando quiser, em Perfil.` e a caixa `Autorizo o uso dos meus dados cadastrais e da minha foto pela equipe, como explicado acima.`
  - Cada etapa ganha uma linha curta dizendo para que a equipe pede aquilo (spec §5.5).
  - O cartão usa `ficha.foto` como retrato quando houver; a revisão da liderança mostra a `foto` do detalhe.
- [ ] **Step 4: Run** os mesmos testes e `npm run check` — Expected: PASS e 0 erros.
- [ ] **Step 5: Commit** `feat(cadastro): etapa Sua foto antes do Draft`.

### Task 6: Documentos e verificação final

**Files:**

- Modify: `docs/08-cadastro-pelo-link.md` (C-06 com os dois aceites; regra nova da foto; regra nova dos dois consentimentos; "8 etapas" → "9 etapas"; migração `0038`), `docs/adr/0003-dados-de-menores.md` (seção "Emenda de 10/12/2026" com D3 e D4; RN-33 e a pseudonimização continuam), `docs/07-roadmap-proximas-ondas.md` (seção nova; no chat, "menores sem `uso_ia` ficam fora dos dados" passa a "menores entram só como código"; baseline recontada), spec (`Situação: implementado`)

- [ ] **Step 1: Write** os documentos.
- [ ] **Step 2: Run** `npm run check`, `npm test`, `npm run build`, `npm run build:api`, `node deploy/peso-inicial.mjs`, `git ls-files -z | xargs -0 npx prettier --check --ignore-unknown` e o E2E completo — Expected: 0 erros, tudo passando, peso abaixo de 100 KB, formatação limpa.
- [ ] **Step 3: Commit** `docs: cadastro com foto, senha nova e dois consentimentos`.
