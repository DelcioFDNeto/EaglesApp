# Hall da Fama — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** criar o Hall da Fama (`/hall-da-fama`) com duas partes:

- a estante de troféus da equipe, nas visões geral e detalhada, com a arte do evento num quadro e
  fotos;
- o Eagles Awards: cadastro por líderes e conselheiros, cerimônia de cortina em tela cheia,
  resultados em cards e selo no cartão de jogador.

**Architecture:** a ordem de construção é:

1. o banco e as regras: migração 0034, permissões e funções puras;
2. a API: arquivos, troféus, premiações, resultados e selo;
3. as telas, uma por tarefa: a casca com o menu, a estante, o detalhe, o cadastro de troféu, o
   cadastro da premiação, a cerimônia e os cards.

Onde fica cada parte:

- regras puras em `src/lib/shared/hall/`, usadas pela API e pelas telas;
- regras de servidor em `src/lib/server/hall/`;
- componentes e lógica de tela em `src/lib/hall/`.

As rotas da API ficam finas, como no financeiro. O visual vem dos protótipos aprovados, que estão
copiados em `docs/superpowers/prototipos/hall-da-fama/`.

**Tech Stack:** SvelteKit 2, Svelte 5 (runes), TypeScript, Drizzle + PostgreSQL (PGlite nos testes),
Zod, sharp, Vitest (`node`), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-06-hall-da-fama-design.md`

## Global Constraints

- **Permissões:**
  - `hall.view`, "Ver o Hall da Fama": líder, conselheiro e membro;
  - `hall.manage`, "Gerenciar troféus e o Eagles Awards": líder e conselheiro;
  - o visitante não tem nenhuma das duas.
- **Escopo:** o Hall é da equipe inteira, então a permissão vale em qualquer escopo do papel
  (global, grupo ou `self`).
  - Toda rota pergunta `can(actor, 'hall.view', escopoDoHall(actor, 'hall.view'))` (Task 1), ou o
    mesmo com `hall.manage`.
  - O `can(` fica escrito na própria rota para o `tests/unit/rotas-declaram-permissao.test.ts`
    continuar valendo. Esse teste não muda.
- **Segredo dos resultados:**
  - premiação em rascunho só sai do servidor pelos pontos de gestão (`/api/hall/premiacoes…`), que
    pedem `hall.manage`;
  - os pontos de resultados (`/api/hall/resultados…`) devolvem só as publicadas, para todos,
    inclusive líderes;
  - rascunho e ano sem premiação têm a mesma resposta: 404.
- **Tela sem 403 à toa:** a tela só chama pontos de gestão para quem tem `hall.manage` em
  `sessao.dados.permissoes`. Um 403 vira erro de console, e o `monitorarErros` do E2E reprova
  erro de console.
- **Pessoas:**
  - o nome de quem tem cadastro é lido de `person.full_name` na hora, sem cópia;
  - a foto vem de `person_profile.photo_url`, só quando `podeVerFotoDePerfil` (Task 3) deixa quem
    pede abrir aquela foto;
  - sem foto permitida, a API manda `null` e a tela mostra as iniciais.
- **Arquivos:**
  - escopos `trofeu_arte` e `trofeu_foto`;
  - só imagem (JPEG, PNG ou WebP);
  - gravados em WebP com `comprimirParaWebP({ bytes, qualidade: 85, larguraMaxima: 1200 })`.
- **Limites** (`src/lib/shared/hall/regras.ts`):
  - 8 fotos por troféu;
  - 6 registros por categoria;
  - 4 pessoas por registro;
  - 30 categorias por premiação;
  - ano entre `ANO_MINIMO = 1990` e o ano atual no fuso de Brasília (pelo `mesDe` de
    `src/lib/shared/financeiro/meses.ts`).
- **Migração nova:** `0034_hall_da_fama.sql`.
  - Entrada no `_journal.json`: idx 34, `"when": 1798300000000`.
  - Instruções separadas por `--> statement-breakpoint`, porque o banco do E2E
    (`tests/e2e/pglite-db.mjs`) divide o arquivo por esse marcador.
- **Auditoria** (`audit` de `src/lib/server/audit/log.ts`). As ações novas são:
  - `hall.trofeu_criado`, `hall.trofeu_atualizado` e `hall.trofeu_apagado`;
  - `hall.premiacao_criada` e `hall.premiacao_apagada`;
  - `hall.premiacao_publicada` e `hall.premiacao_despublicada`.
- **Visual:**
  - **Protótipos:** siga os arquivos em `docs/superpowers/prototipos/hall-da-fama/`:
    `EstanteGeral`, `EstanteDetalhe`, `ArteDoEvento` (coluna 2), `Cerimonia` e
    `ResultadosCards`.
    - Porte o CSS, o SVG e as contas.
    - Deixe para trás a casca do canvas (`support.js`, `<x-dc>`, `<helmet>`, `{{…}}`,
      `data-dc-script`) e o link do Google Fonts.
  - **Fonte:** `var(--fonte-titulo)`, o Archivo Bold do app. Nada de `font-stretch`, eixo `wdth`
    ou fonte externa.
  - **Cores:**
    - a estante, o nicho, a cerimônia e os cards ficam sempre escuros, com as cores dos protótipos
      (fundo `#14080b`, ouro `#f2c14e`, brilho `#fff1b8`);
    - o cabeçalho, as abas e os formulários seguem os tokens do tema.
  - **Animações:** só em `transform` e `opacity`. O filtro de veludo fica só na cerimônia.
  - **Movimento reduzido** (`movimentoReduzido()` e a media query): o estilo de base é o estado
    final, e a animação só parte dele (`from`). Desligar a animação mostra o estado final.
  - **Tamanhos:** celular primeiro (360 px), sem estouro horizontal da página
    (`verificarSemOverflow`). A rolagem lateral de uma prateleira fica dentro dela.
- **Dependências e peso:**
  - nada de biblioteca nova;
  - o JS inicial do Início fica abaixo de 100 KB (`node deploy/peso-inicial.mjs`).
- **Textos:**
  - português do Brasil, sem jargão;
  - "troféu" e "prêmio", nunca "conquista" (que já é o nome dos avisos de primeira vez).
- **Integração:**
  - `tests/integration/helpers/hall.ts` (Task 3) monta o cenário;
  - as rotas são chamadas como no financeiro:
    `chamar(rota, metodo, caminho, token, corpo?, params?)`.
- **E2E:**
  - Comando:
    `CI=1 PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/s/408568641850/scratchpad/pw npx playwright test <spec> --trace off --reporter=line`.
    Se a pasta não existir mais, baixe nela o Chromium da versão do projeto:
    `PLAYWRIGHT_BROWSERS_PATH=… npx playwright install chromium`.
  - O banco do E2E é novo a cada execução e compartilhado entre os arquivos, que rodam em ordem
    alfabética.
  - Os casos do `10-hall-da-fama.spec.ts` rodam em ordem, e cada um usa o que o anterior deixou.
  - Pessoas da semente:
    - `ana@eagles.local` (líder);
    - `joao@eagles.local` (membro, João Vitor Cavalcanti);
    - Letícia Ferreira dos Santos e Marina Souza Albuquerque.
  - As imagens de teste são geradas com `sharp`, como em `07-foto-do-celular.spec.ts`.
- **Git:** os commits terminam com as linhas de atribuição da sessão. Push só em
  `claude/cool-rubin-tzyvq1`.

## Review Focus

1. **Tecla segurada ou passador apertado duas vezes durante o suspense** pula a revelação. Teste
   na Task 12: "tecla segurada não avança várias etapas" e "apertar durante o suspense não pula a
   revelação".
2. **Uma foto que não baixa no preparo** (apagada, sem permissão ou com a rede caindo) deixa a
   cerimônia presa em "Preparando".
   - Task 12: "uma imagem que falha não trava o preparo".
   - Task 13: o aviso aparece e "Começar" fica liberado.
3. **A mesma pessoa em dois registros da mesma categoria.**
   - Task 2: a regra, em `problemasDaEdicao`.
   - Task 5: a API responde 400 com a mensagem.
4. **Dois gestores editando a mesma premiação ao mesmo tempo,** e um apagando sem saber o trabalho
   do outro. Teste na Task 5: a revisão desatualizada responde 409.
5. **Projetor 4:3 ou notebook 16:10 cortando o palco.** Teste na Task 12: `ajustarPalco` com
   1024×768, 1440×900 e 2560×1080.

---

### Task 1: Banco, permissões e acesso ao Hall

**Files:**

- Create: `src/lib/server/db/migrations/0034_hall_da_fama.sql`
- Modify: `src/lib/server/db/migrations/meta/_journal.json`
- Modify: `src/lib/server/db/schema/index.ts` (seis tabelas e as relações; comentário de
  `fileAsset.scope`)
- Modify: `src/lib/server/policy/permissions.ts`, `src/lib/server/policy/roles.ts`
- Create: `src/lib/server/hall/acesso.ts`
- Modify: `src/lib/server/pessoas/remocao.ts` (`verificarImpedimentosExclusaoPermanente`)
- Test: `tests/unit/hall-acesso.test.ts`, `tests/integration/hall-banco.test.ts`

**Interfaces:**

- **Produces:** as tabelas abaixo, com o nome SQL e o nome Drizzle. Todas têm `id` com `pk()`.
  - `trophy` (`trophy`):
    - Colunas:
      - `teamId` (→ `team`, cascade);
      - `name`, `year` (integer), `eventId` (→ `event`, `set null`) e `eventName`;
      - `shape`, `emblem` e `metal` (padrão `'ouro'`);
      - `artFileId` (→ `file_asset`, `set null`), `artFormat` e `story`;
      - `createdByPersonId` (→ `person`, `set null`), `createdAt` e `updatedAt`.
    - Índice `trophy_team_year_idx (team_id, year)`.
    - CHECKs:
      - `metal IN ('ouro','prata','bronze')`;
      - `art_format IS NULL OR art_format IN ('retrato','quadrado','paisagem')`;
      - `year BETWEEN 1990 AND 2100`.
    - Forma e emblema ficam sem CHECK: a API valida pela coleção (Task 2).
  - `trophy_photo` (`trophyPhoto`):
    - Colunas: `trophyId` (→ `trophy`, cascade), `fileId` (→ `file_asset`, cascade), `position` e
      `createdAt`.
    - Índice `trophy_photo_trophy_idx (trophy_id, position)` e único `trophy_photo_file_idx (file_id)`.
  - `award_edition` (`awardEdition`):
    - Colunas:
      - `teamId` (cascade), `year` e `status` (padrão `'rascunho'`);
      - `revision` (integer, padrão 0);
      - `publishedAt` e `publishedByPersonId` (→ `person`, `set null`);
      - `createdAt` e `updatedAt`.
    - Único `award_edition_team_year_idx (team_id, year)`.
    - CHECKs:
      - `status IN ('rascunho','publicada')`;
      - `(status = 'publicada') = (published_at IS NOT NULL)`.
  - `award_category` (`awardCategory`):
    - Colunas: `editionId` (cascade), `name`, `position` e `createdAt`.
    - Índice `award_category_edition_idx (edition_id, position)`.
  - `award_entry` (`awardEntry`):
    - Colunas: `categoryId` (cascade), `groupLabel`, `isWinner` (padrão false) e `position`.
    - Índice `award_entry_category_idx (category_id, position)`.
    - Único parcial `award_entry_one_winner_idx (category_id) WHERE is_winner`.
  - `award_entry_member` (`awardEntryMember`):
    - Colunas: `entryId` (cascade), `personId`, `typedName` e `position`.
    - `personId` (→ `person`) fica **sem ação no delete**: quem tem prêmio não é apagado do banco,
      só anonimizado.
    - CHECK `(person_id IS NULL) <> (typed_name IS NULL)`.
    - Índices `award_entry_member_entry_idx (entry_id, position)` e
      `award_entry_member_person_idx (person_id)`.
  - O CHECK `file_asset_scope_valid` é refeito com `'trofeu_arte'` e `'trofeu_foto'`, com DROP e
    ADD como na 0016.
  - `escopoDoHall(actor: Actor, permissao: 'hall.view' | 'hall.manage'): PolicyContext`, em
    `src/lib/server/hall/acesso.ts`:
    - devolve `{ personId: actor.personId, groupId: groupsWhere(actor, permissao)[0] ?? null }`;
    - assim, `can(actor, permissao, escopoDoHall(actor, permissao))` é verdadeiro quando algum papel
      da pessoa tem a permissão, em qualquer escopo.

- [ ] **Step 1: Escrever os testes**

`tests/unit/hall-acesso.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { can, type Actor } from '../../src/lib/server/policy/policy';
import type { Permission, ScopeType } from '../../src/lib/server/policy/permissions';
import { escopoDoHall } from '../../src/lib/server/hall/acesso';

const ator = (
	scopeType: ScopeType,
	permissoes: Permission[],
	scopeId: string | null = null
): Actor => ({
	personId: 'p1',
	teamId: 't1',
	assignments: [{ roleKey: 'x', scopeType, scopeId, permissions: new Set(permissoes) }]
});
const pode = (a: Actor, p: 'hall.view' | 'hall.manage') => can(a, p, escopoDoHall(a, p));

describe('acesso ao Hall', () => {
	it('membro com papel "self" vê o Hall', () => {
		expect(pode(ator('self', ['hall.view']), 'hall.view')).toBe(true);
	});
	it('conselheiro de um PG gerencia o Hall inteiro', () => {
		expect(pode(ator('group', ['hall.view', 'hall.manage'], 'g1'), 'hall.manage')).toBe(true);
	});
	it('ver não é gerenciar', () => {
		expect(pode(ator('global', ['hall.view']), 'hall.manage')).toBe(false);
	});
	it('sem a permissão, nenhum escopo libera', () => {
		expect(pode(ator('global', ['event.view']), 'hall.view')).toBe(false);
	});
});
```

`tests/integration/hall-banco.test.ts`, com `criarBancoDeTeste()` e pessoas inseridas direto em
`person`. O código de erro do Postgres sai de `erro.code ?? erro.cause?.code`.

- `it('a migração concede hall.view a líder, conselheiro e membro e hall.manage a líder e conselheiro')`:
  1. apaga de `role_permission` as linhas `hall.%`;
  2. roda de novo as instruções `INSERT INTO "role_permission"` de `0034_hall_da_fama.sql`, lidas do
     arquivo e divididas por `--> statement-breakpoint`;
  3. confere, pela chave do papel:
     - `lider` e `conselheiro` com as duas permissões;
     - `membro` só com `hall.view`;
     - `visitante` sem nenhuma.
- `it('as sementes de roles.ts dão o mesmo resultado')`.
- `it('no máximo um vencedor por categoria')`: um segundo `award_entry` com `is_winner = true` na
  mesma categoria lança `'23505'`.
- `it('membro do registro é pessoa ou nome digitado, nunca os dois nem nenhum')`: os dois casos
  lançam `'23514'`.
- `it('uma premiação por ano na equipe')`: uma segunda `award_edition` com o mesmo ano lança
  `'23505'`.
- `it('arquivos de troféu passam no CHECK de escopo')`: `file_asset` com `scope` `'trofeu_arte'` e
  `'trofeu_foto'` grava.
- `it('quem tem prêmio não sai do banco na exclusão definitiva')`: com a pessoa num
  `award_entry_member`, `excluirPessoaPermanentemente` devolve `ok: false`, e `impedimentos` contém
  `'indicações no Eagles Awards'`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/hall-acesso.test.ts tests/integration/hall-banco.test.ts`
Expected: FAIL, porque `escopoDoHall` e as tabelas ainda não existem.

- [ ] **Step 3: Migração, journal e schema**

A 0034 começa com um comentário como o da 0021: o que entra e por quê, e que papéis personalizados
não recebem as permissões novas. Depois:

1. cria as seis tabelas, no formato da 0030;
2. refaz o CHECK de escopo de `file_asset`;
3. termina com:

```sql
INSERT INTO "permission" ("key", "description")
VALUES ('hall.view', 'Ver o Hall da Fama'), ('hall.manage', 'Gerenciar troféus e o Eagles Awards')
ON CONFLICT ("key") DO NOTHING;--> statement-breakpoint
INSERT INTO "role_permission" ("role_id", "permission_key")
SELECT "id", 'hall.view' FROM "role" WHERE "key" IN ('lider', 'conselheiro', 'membro')
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "role_permission" ("role_id", "permission_key")
SELECT "id", 'hall.manage' FROM "role" WHERE "key" IN ('lider', 'conselheiro')
ON CONFLICT DO NOTHING;
```

O schema Drizzle usa os mesmos nomes de índice, as mesmas FKs e o mesmo `ON DELETE`. O
`migracoes-batem-com-schema.test.ts` confere isso.

- [ ] **Step 4: Permissões, sementes, acesso e impedimento**
  - `permissions.ts`: `'hall.view': 'Ver o Hall da Fama'` e
    `'hall.manage': 'Gerenciar troféus e o Eagles Awards'`.
  - `roles.ts`: `'hall.view'` em `MEMBRO_PERMISSIONS` e `'hall.manage'` em `CONSELHEIRO_PERMISSIONS`.
    O líder herda as duas.
  - `acesso.ts`: `escopoDoHall`.
  - `remocao.ts`:
    - coluna nova no SQL:
      `exists (select 1 from "award_entry_member" where "person_id" = ${personId}) as "hall"`;
    - `if (linha?.hall) impedimentos.push('indicações no Eagles Awards');`

- [ ] **Step 5: Rodar e ver passar**

Run:
`npx vitest run tests/unit/hall-acesso.test.ts tests/integration/hall-banco.test.ts tests/integration/migracoes-batem-com-schema.test.ts && npm test 2>&1 | tail -4`
Expected: PASS, e a suíte inteira verde.

- [ ] **Step 6: Commit**

```bash
git add src/lib/server/db src/lib/server/policy src/lib/server/hall/acesso.ts src/lib/server/pessoas/remocao.ts tests/unit/hall-acesso.test.ts tests/integration/hall-banco.test.ts
git commit -m "feat(hall): tabelas, permissões e acesso do Hall da Fama"
```

---

### Task 2: Regras puras: coleção, limites, esquemas e tipos

**Files:**

- Create: `src/lib/shared/hall/colecao.ts`, `src/lib/shared/hall/regras.ts`,
  `src/lib/shared/hall/esquemas.ts`, `src/lib/shared/hall/tipos.ts`
- Test: `tests/unit/hall-regras.test.ts`

**Interfaces:**

- **Produces, em `colecao.ts`:**
  - `FORMAS = ['taca', 'medalha', 'escudo'] as const`;
  - `EMBLEMAS = ['barraca', 'igreja', 'estrela', 'chama'] as const`;
  - `METAIS = ['ouro', 'prata', 'bronze'] as const`;
  - `FORMATOS_ARTE = ['retrato', 'quadrado', 'paisagem'] as const`;
  - os tipos `Forma`, `Emblema`, `Metal` e `FormatoArte`;
  - os rótulos:
    - `ROTULO_FORMA`: Taça, Medalha e Escudo;
    - `ROTULO_EMBLEMA`: Barraca, Igreja, Estrela e Chama;
    - `ROTULO_METAL`: Ouro, Prata e Bronze;
  - `formatoDaArte(largura: number, altura: number): FormatoArte`. Pela razão largura/altura:
    menor que 0,9 é retrato, maior que 1,1 é paisagem, e o resto é quadrado.
- **Produces, em `regras.ts`:**
  - `LIMITE_FOTOS = 8`, `LIMITE_REGISTROS = 6`, `LIMITE_MEMBROS = 4`, `LIMITE_CATEGORIAS = 30` e
    `ANO_MINIMO = 1990`.
  - `anoAtual(agora?: Date): number`, no fuso de Brasília, por `mesDe`.
  - `erroDoAno(ano: number, agora?: Date): string | null`:
    - `'Ano inválido.'` para ano que não é inteiro ou é menor que 1990;
    - `'O ano não pode ser futuro.'`.
  - Os tipos:
    - `MembroRegra = { pessoaId: string } | { nome: string }`;
    - `RegistroRegra = { venceu: boolean; membros: MembroRegra[] }`;
    - `CategoriaRegra = { nome: string; registros: RegistroRegra[] }`.
  - `problemasDaEdicao(categorias: CategoriaRegra[], modo: 'salvar' | 'publicar'): string[]`. Cada
    problema começa pelo nome da categoria.
    - Sempre:
      - `'{c}: só um vencedor por categoria.'`;
      - `'{c}: a mesma pessoa aparece duas vezes.'`: o mesmo `pessoaId` em dois registros, ou duas
        vezes no mesmo registro;
      - `'{c}: no máximo 6 registros.'`;
      - `'{c}: no máximo 4 pessoas por registro.'`.
    - Só ao publicar:
      - `'Cadastre ao menos uma categoria.'`;
      - `'{c}: cadastre ao menos um registro.'`;
      - `'{c}: falta o vencedor.'`, quando há registros e nenhum vencedor.
  - `juntarNomes(nomes: string[]): string`. Exemplos: `'Ana'`, `'Ana e João'` e
    `'Ana, João e Bia'`.
  - `nomeDoRegistro(r: { nomeGrupo: string | null; membros: { nome: string }[] }): string`: o nome do
    grupo, se houver; senão, `juntarNomes`.
  - `ehTituloDireto(c: { registros: readonly unknown[] }): boolean`: verdadeiro com exatamente um
    registro.
  - `escolherSelo(premios: { ano: number; posicaoCategoria: number; categoria: string }[]): { ano: number; categoria: string } | null`:
    o maior ano e, no mesmo ano, a menor posição.
- **Produces, em `esquemas.ts` (zod):**
  - `trofeuEntrada`. Os campos são:
    - `nome`: com trim, de 1 a 80 caracteres, mensagem `'Dê um nome ao troféu.'`;
    - `ano`: inteiro, conferido por `erroDoAno`;
    - `eventoId`: uuid ou null;
    - `eventoNome`: com trim, até 120 caracteres, ou null. Fica de fora quando há `eventoId`;
    - `forma`, `emblema` e `metal`: os enums da coleção;
    - `arte`: `{ arquivoId: uuid, formato: FormatoArte }` ou null;
    - `texto`: com trim, até 1000 caracteres, ou null;
    - `fotos`: lista de uuid, até 8, mensagem `'No máximo 8 fotos.'`.
    - O tipo é `TrofeuEntrada`.
  - `membroEntrada`: `{ pessoaId: uuid }` ou `{ nome }`, com trim, de 1 a 60 caracteres e a
    mensagem `'Digite o nome.'`. Os dois com `.strict()`.
  - `registroEntrada`: `{ nomeGrupo: trim até 40 | null, venceu: boolean, membros: membroEntrada[] de 1 a 4 }`.
  - `categoriaEntrada`:
    `{ nome: trim 1–60 ('Dê um nome à categoria.'), registros: registroEntrada[] até 6 }`.
  - `edicaoEntrada`: `{ revisao: int ≥ 0, categorias: categoriaEntrada[] até 30 }`. O tipo é
    `EdicaoEntrada`.
  - `novaEdicaoEntrada`: `{ ano (como em trofeuEntrada), copiarAnterior: boolean }`.
- **Produces, em `tipos.ts`:** o contrato da API com as telas.

```ts
export type TrofeuApi = {
	id: string;
	nome: string;
	ano: number;
	/** `id` só quando quem pede pode abrir o evento na agenda; senão o título é só texto. */
	evento: { titulo: string; id: string | null } | null;
	forma: Forma;
	emblema: Emblema;
	metal: Metal;
	arte: { arquivoId: string; url: string; formato: FormatoArte } | null;
	texto: string | null;
	fotos: { arquivoId: string; url: string }[];
};
export type MembroApi = { pessoaId: string | null; nome: string; fotoUrl: string | null };
export type RegistroApi = { nomeGrupo: string | null; venceu: boolean; membros: MembroApi[] };
export type CategoriaApi = { nome: string; registros: RegistroApi[] };
export type EdicaoApi = {
	ano: number;
	situacao: 'rascunho' | 'publicada';
	publicadaEm: string | null;
	revisao: number;
	categorias: CategoriaApi[];
};
export type ResumoEdicaoApi = {
	ano: number;
	situacao: 'rascunho' | 'publicada';
	categorias: number;
	semVencedor: number;
};
export type SeloApi = { categoria: string; ano: number };
export type EventoParaTrofeuApi = { id: string; titulo: string; inicio: string };
export type PessoaParaIndicarApi = { id: string; nome: string };
```

- [ ] **Step 1: Escrever os testes** (`tests/unit/hall-regras.test.ts`)

```ts
describe('coleção', () => {
	it('o formato do quadro acompanha a arte', () => {
		expect(formatoDaArte(600, 800)).toBe('retrato');
		expect(formatoDaArte(890, 1000)).toBe('retrato');
		expect(formatoDaArte(900, 1000)).toBe('quadrado');
		expect(formatoDaArte(1080, 1000)).toBe('quadrado');
		expect(formatoDaArte(1600, 900)).toBe('paisagem');
	});
});

describe('ano', () => {
	const dezembro = new Date('2026-12-06T15:00:00Z');
	it('não aceita ano futuro', () => {
		expect(erroDoAno(2027, dezembro)).toBe('O ano não pode ser futuro.');
		expect(erroDoAno(2026, dezembro)).toBeNull();
	});
	it('recusa ano fora do razoável', () => {
		expect(erroDoAno(1989, dezembro)).toBe('Ano inválido.');
		expect(erroDoAno(2025.5, dezembro)).toBe('Ano inválido.');
	});
	it('o ano vira à meia-noite de Brasília', () => {
		expect(anoAtual(new Date('2027-01-01T01:00:00Z'))).toBe(2026);
	});
});

describe('registros da premiação', () => {
	const p = (id: string) => ({ pessoaId: id });
	const reg = (venceu: boolean, ...membros: MembroRegra[]) => ({ venceu, membros });
	const cat = (...registros: RegistroRegra[]) => ({ nome: 'Melhor amigo', registros });

	it('rascunho pode ter categoria vazia', () => {
		expect(problemasDaEdicao([cat()], 'salvar')).toEqual([]);
	});
	it('só um vencedor', () => {
		expect(problemasDaEdicao([cat(reg(true, p('a')), reg(true, p('b')))], 'salvar')).toEqual([
			'Melhor amigo: só um vencedor por categoria.'
		]);
	});
	it('a mesma pessoa não aparece duas vezes na categoria', () => {
		expect(
			problemasDaEdicao([cat(reg(true, p('a')), reg(false, p('b'), p('a')))], 'salvar')
		).toEqual(['Melhor amigo: a mesma pessoa aparece duas vezes.']);
	});
	it('nomes digitados iguais podem ser pessoas diferentes', () => {
		expect(
			problemasDaEdicao([cat(reg(true, { nome: 'João' }), reg(false, { nome: 'João' }))], 'salvar')
		).toEqual([]);
	});
	it('até 6 registros e grupo de até 4', () => {
		const sete = Array.from({ length: 7 }, (_, i) => reg(i === 0, p(`p${i}`)));
		expect(problemasDaEdicao([cat(...sete)], 'salvar')).toEqual([
			'Melhor amigo: no máximo 6 registros.'
		]);
		const cinco = reg(true, p('a'), p('b'), p('c'), p('d'), p('e'));
		expect(problemasDaEdicao([cat(cinco)], 'salvar')).toEqual([
			'Melhor amigo: no máximo 4 pessoas por registro.'
		]);
	});
	it('publicar exige categoria, registro e vencedor', () => {
		expect(problemasDaEdicao([], 'publicar')).toEqual(['Cadastre ao menos uma categoria.']);
		expect(problemasDaEdicao([cat()], 'publicar')).toEqual([
			'Melhor amigo: cadastre ao menos um registro.'
		]);
		expect(problemasDaEdicao([cat(reg(false, p('a')), reg(false, p('b')))], 'publicar')).toEqual([
			'Melhor amigo: falta o vencedor.'
		]);
		expect(problemasDaEdicao([cat(reg(true, p('a')))], 'publicar')).toEqual([]);
	});
	it('título direto é a categoria com um registro só', () => {
		expect(ehTituloDireto({ registros: [1] })).toBe(true);
		expect(ehTituloDireto({ registros: [1, 2] })).toBe(false);
		expect(ehTituloDireto({ registros: [] })).toBe(false);
	});
	it('nomes ligados por "e", e o grupo pelo nome dele', () => {
		expect(juntarNomes(['Ana'])).toBe('Ana');
		expect(juntarNomes(['Ana', 'João'])).toBe('Ana e João');
		expect(juntarNomes(['Ana', 'João', 'Bia'])).toBe('Ana, João e Bia');
		const membros = [{ nome: 'Ana' }, { nome: 'João' }];
		expect(nomeDoRegistro({ nomeGrupo: 'Dupla dinâmica', membros })).toBe('Dupla dinâmica');
		expect(nomeDoRegistro({ nomeGrupo: null, membros })).toBe('Ana e João');
	});
});

describe('selo', () => {
	it('fica o prêmio mais recente e, no mesmo ano, o que vem antes na cerimônia', () => {
		expect(
			escolherSelo([
				{ ano: 2024, posicaoCategoria: 0, categoria: 'A' },
				{ ano: 2025, posicaoCategoria: 3, categoria: 'B' },
				{ ano: 2025, posicaoCategoria: 1, categoria: 'C' }
			])
		).toEqual({ ano: 2025, categoria: 'C' });
		expect(escolherSelo([])).toBeNull();
	});
});

describe('esquemas', () => {
	const base = {
		nome: 'Campeões do Outside',
		ano: anoAtual() - 1,
		eventoId: null,
		eventoNome: 'Outside',
		forma: 'taca',
		emblema: 'barraca',
		metal: 'ouro',
		arte: null,
		texto: null,
		fotos: []
	};
	const mensagens = (r: { success: boolean; error?: z.ZodError }) =>
		r.error?.issues.map((i) => i.message) ?? [];

	it('troféu: até 8 fotos', () => {
		const nove = Array.from({ length: 9 }, () => crypto.randomUUID());
		expect(mensagens(trofeuEntrada.safeParse({ ...base, fotos: nove }))).toContain(
			'No máximo 8 fotos.'
		);
	});
	it('troféu: ano futuro, nome em branco e forma fora da coleção', () => {
		expect(mensagens(trofeuEntrada.safeParse({ ...base, ano: anoAtual() + 1 }))).toContain(
			'O ano não pode ser futuro.'
		);
		expect(mensagens(trofeuEntrada.safeParse({ ...base, nome: '   ' }))).toContain(
			'Dê um nome ao troféu.'
		);
		expect(trofeuEntrada.safeParse({ ...base, forma: 'coroa' }).success).toBe(false);
	});
	it('registro: nome em branco, membro vazio e grupo de 5', () => {
		const r = (membros: unknown[]) =>
			registroEntrada.safeParse({ nomeGrupo: null, venceu: false, membros });
		expect(mensagens(r([{ nome: '   ' }]))).toContain('Digite o nome.');
		expect(r([{}]).success).toBe(false);
		expect(r(Array.from({ length: 5 }, () => ({ nome: 'X' }))).success).toBe(false);
	});
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/hall-regras.test.ts`
Expected: FAIL, porque os módulos ainda não existem.

- [ ] **Step 3: Implementar `colecao.ts`, `regras.ts`, `esquemas.ts` e `tipos.ts`** com as
      assinaturas acima. `problemasDaEdicao` devolve os problemas na ordem das categorias e, dentro
      de cada uma, na ordem da lista acima.

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run tests/unit/hall-regras.test.ts && npm test 2>&1 | tail -4`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/shared/hall tests/unit/hall-regras.test.ts
git commit -m "feat(hall): regras, coleção, esquemas e tipos do Hall da Fama"
```

---

### Task 3: Arquivos do Hall e a regra da foto de perfil

**Files:**

- Modify: `src/lib/server/arquivos/validacao.ts` (`ESCOPOS_VALIDOS`, `MIMES_POR_ESCOPO`)
- Modify: `src/lib/server/arquivos/fotos.ts` (exporta `podeVerFotoDePerfil`)
- Modify: `src/routes/api/arquivos/+server.ts`, `src/routes/api/arquivos/[id]/+server.ts`
- Create: `tests/integration/helpers/hall.ts`
- Test: `tests/unit/foto-de-perfil.test.ts`, `tests/integration/hall-arquivos.test.ts`

**Interfaces:**

- **Consumes:** `escopoDoHall` (Task 1).
- **Produces:**
  - `podeVerFotoDePerfil(actor: Actor, dono: { personId: string; nascimento: string | null; grupoId: string | null }): boolean`:
    - é a regra que hoje está no ramo `perfil_foto` do `GET /api/arquivos/[id]`:
      - foto de menor: só ele e quem tem `person.view_sensitive` no grupo dele;
      - foto de adulto: quem tem `person.view` em algum escopo;
    - o GET passa a chamar a função, sem mudar o comportamento.
  - `montarCenarioHall(): Promise<CenarioHall>`, em `tests/integration/helpers/hall.ts`:

```ts
type Rota = Record<string, (evento: any) => Promise<Response>>;
export type CenarioHall = {
	ctx: BancoDeTeste;
	pessoas: { lider: string; conselheira: string; membro: string; visitante: string };
	tokens: { lider: string; conselheira: string; membro: string; visitante: string };
	chamar: (
		rota: Rota,
		metodo: 'GET' | 'POST' | 'PUT' | 'DELETE',
		caminho: string,
		token: string,
		corpo?: unknown,
		params?: Record<string, string>
	) => Promise<{ status: number; corpo: any }>;
	enviarImagem: (
		token: string,
		scope: 'trofeu_arte' | 'trofeu_foto',
		largura?: number,
		altura?: number
	) => Promise<{ status: number; id: string | null }>;
	fechar: () => Promise<void>;
};
```

O helper:

- prepara o ambiente como o `montarCenarioFinanceiro`, sem os dados do financeiro;
- cria as pessoas com `criarPessoaComPapel`:
  - Líder Ana (`lider`);
  - Conselheira Marina (`conselheiro`);
  - Membro João (`membro`, `self`);
  - Visitante Bia (`visitante`, `self`);
- `enviarImagem` gera um PNG com `sharp` (2400×1600 por padrão) e chama o `POST /api/arquivos` em
  JSON: `{ scope, filename: 'imagem.png', dataBase64 }`;
- `chamar` só lê o corpo quando a resposta é JSON. Num arquivo binário, `corpo` fica `null`.

Mudanças nas rotas de arquivo:

- **`POST /api/arquivos`:**
  - os escopos novos pedem `can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))`. Sem
    isso, 403 `'Sem permissão para enviar imagens do Hall da Fama.'`;
  - só aceitam imagem e comprimem com `larguraMaxima: 1200`;
  - a mensagem de escopo inválido passa a listar os seis escopos.
- **`GET /api/arquivos/[id]`:** os escopos novos pedem `hall.view`, com o mesmo `can` e o
  `escopoDoHall`.
- **`DELETE /api/arquivos/[id]`:** nos escopos novos, além de quem enviou e de quem tem
  `settings.manage`, também quem tem `hall.manage`.

- [ ] **Step 1: Escrever os testes**

`tests/unit/foto-de-perfil.test.ts` (com o construtor de `Actor` do `hall-acesso.test.ts`):

- `it('adulto: o membro vê a foto')`: membro `self` com `person.view`; dono com
  `nascimento: '1990-05-10'` → `true`.
- `it('menor: o membro não vê')`: dono nascido em 1º de janeiro de 17 anos atrás → `false`.
- `it('menor: ele mesmo vê')`: `dono.personId` igual ao do ator → `true`.
- `it('menor: quem vê dados sensíveis vê')`: ator global com `person.view` e
  `person.view_sensitive` → `true`.

`tests/integration/hall-arquivos.test.ts`:

- `it('o membro não envia imagem do Hall; a conselheira envia, e ela vira WebP com 1200 px')`:
  - `enviarImagem(membro, 'trofeu_arte')` → 403;
  - a mesma chamada da conselheira → 201;
  - `sharp(Buffer.from(dataBase64, 'base64')).metadata()` do `file_asset` gravado dá
    `format: 'webp'` e `width: 1200`.
- `it('PDF não entra como foto de troféu')` → 400.
- `it('o membro abre a arte; o visitante não')`: o `GET /api/arquivos/[id]` responde 200 para o
  membro e 403 para o visitante.
- `it('o membro não apaga foto do Hall; a conselheira apaga a que a líder enviou')`: 403 e 200.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/foto-de-perfil.test.ts tests/integration/hall-arquivos.test.ts`
Expected: FAIL. O POST responde 400 (escopo inválido), e `podeVerFotoDePerfil` ainda não existe.

- [ ] **Step 3: Implementar** a validação, `podeVerFotoDePerfil` e as três mudanças nas rotas de
      arquivo.

- [ ] **Step 4: Rodar e ver passar**

Run:
`npx vitest run tests/unit/foto-de-perfil.test.ts tests/integration/hall-arquivos.test.ts tests/integration/api-arquivos.test.ts && npm test 2>&1 | tail -4`
Expected: PASS. O `api-arquivos` continua verde.

- [ ] **Step 5: Commit**

```bash
git add src/lib/server/arquivos src/routes/api/arquivos tests/integration/helpers/hall.ts tests/unit/foto-de-perfil.test.ts tests/integration/hall-arquivos.test.ts
git commit -m "feat(hall): escopos de arquivo trofeu_arte e trofeu_foto"
```

---

### Task 4: API dos troféus

**Files:**

- Create: `src/lib/server/hall/respostas.ts`, `src/lib/server/hall/trofeus.ts`
- Create: `src/routes/api/hall/trofeus/+server.ts` (GET, POST),
  `src/routes/api/hall/trofeus/[id]/+server.ts` (PUT, DELETE),
  `src/routes/api/hall/eventos/+server.ts` (GET)
- Modify: `src/lib/server/audit/log.ts` (as sete ações `hall.*` em `AuditAction`)
- Test: `tests/integration/api-hall-trofeus.test.ts`

**Interfaces:**

- **Consumes:**
  - as tabelas e `escopoDoHall` (Task 1);
  - `trofeuEntrada`, `TrofeuApi` e `EventoParaTrofeuApi` (Task 2);
  - `montarCenarioHall` (Task 3);
  - `podeVerEvento` e `filtroVisibilidadeEventos`, de `src/lib/server/eventos/publico.ts`.
- **Produces, em `respostas.ts`:**
  - `type Resultado<T> = { ok: true; valor: T } | { ok: false; status: 400 | 404 | 409; erro: string; problemas?: string[] }`;
  - `responderFalha(f): Response`, que devolve `json({ erro, problemas? }, { status })`;
  - `lerAnoDaRota(param: string | undefined): number | null`: um inteiro de 4 dígitos, ou null.
- **Produces, em `trofeus.ts`:**
  - `listarTrofeus(banco: Database, actor: Actor): Promise<TrofeuApi[]>`:
    - ordem: ano decrescente e, dentro do ano, a ordem de cadastro (`created_at`, depois `id`);
    - fotos pela `position`;
    - `url` = `/api/arquivos/<id>`;
    - `evento` como descrito em `TrofeuApi`. O `podeVerEvento` decide se vai o `id`.
  - `salvarTrofeu(banco, actor, entrada: TrofeuEntrada, id?: string): Promise<Resultado<{ id: string }>>`.
    Tudo numa transação.
    - Confere que:
      - o evento é da equipe (400 `'Evento não encontrado.'`);
      - a arte é um `trofeu_arte` da equipe, e cada foto um `trofeu_foto` da equipe, sem repetir
        (400 `'Imagem não encontrada.'`);
      - nenhuma imagem está em outro troféu (400 `'Esta imagem já está em outro troféu.'`).
    - Grava as fotos na ordem recebida.
    - Na edição, apaga os `file_asset` que saíram: a arte trocada ou tirada e as fotos tiradas.
    - `eventoNome` só é gravado quando não há `eventoId`.
  - `apagarTrofeu(banco, actor, id): Promise<Resultado<{ nome: string; ano: number }>>`: apaga o
    troféu e, na mesma transação, os `file_asset` da arte e das fotos.
- **Produces, as rotas:**
  - `GET /api/hall/trofeus` (`hall.view`) → `{ trofeus: TrofeuApi[]; podeGerenciar: boolean }`.
  - `POST /api/hall/trofeus` (`hall.manage`) → 201 `{ id }`. Audita `hall.trofeu_criado`.
  - `PUT /api/hall/trofeus/[id]` (`hall.manage`) → `{ id }`; 404 `'Troféu não encontrado.'`. Audita
    `hall.trofeu_atualizado`.
  - `DELETE /api/hall/trofeus/[id]` (`hall.manage`) → `{ ok: true }`. Audita `hall.trofeu_apagado`.
  - `GET /api/hall/eventos?ano=AAAA` (`hall.manage`) → `{ eventos: EventoParaTrofeuApi[] }`:
    - eventos da equipe que começam naquele ano, no fuso de Brasília;
    - fora os de `status` `cancelled`;
    - só os que a pessoa enxerga (`filtroVisibilidadeEventos`);
    - do mais recente ao mais antigo.
  - Respostas de erro:
    - corpo inválido: 400 `{ erro: 'Dados inválidos.', detalhes: flatten().fieldErrors }`;
    - sem permissão de leitura: 403 `'Você não tem acesso ao Hall da Fama.'`;
    - sem permissão de gestão: 403 `'Só líderes e conselheiros cadastram troféus.'`.

- [ ] **Step 1: Escrever os testes** (`tests/integration/api-hall-trofeus.test.ts`)
  - `it('o membro vê a estante e não cadastra; o visitante não vê')`:
    - o GET do membro → 200, com `podeGerenciar: false`;
    - o POST do membro → 403;
    - o GET do visitante → 403.
  - `it('a conselheira cadastra com arte, fotos e evento digitado, e a lista vem na ordem da estante')`:
    - o troféu `'Campeões do Outside'`, ano `anoAtual() - 1`, `eventoNome: 'Outside'`;
    - arte de 600×800, com `formato: 'retrato'`, e duas fotos;
    - depois, um segundo troféu no mesmo ano e um no ano atual;
    - a ordem da lista é: o do ano atual, o primeiro e o segundo;
    - as fotos vêm na ordem enviada;
    - `evento` é `{ titulo: 'Outside', id: null }`.
  - `it('o evento da agenda vira link só para quem pode vê-lo')`. Os eventos são criados direto
    no banco:
    - com público `all`: o membro recebe o `id`;
    - com público `people` e sem alvos: o membro recebe só o `titulo` (`id: null`), e a líder
      recebe o `id`.
  - `it('evento que não é da equipe é recusado')`: um uuid qualquer → 400 `'Evento não encontrado.'`.
  - `it('imagem que não é do Hall ou que já está em outro troféu é recusada')`:
    - uma `perfil_foto` usada como arte → 400 `'Imagem não encontrada.'`;
    - uma foto do primeiro troféu usada num novo → 400 `'Esta imagem já está em outro troféu.'`.
  - `it('nove fotos são recusadas')` → 400.
  - `it('editar troca a arte e apaga a antiga; tirar uma foto apaga o arquivo')`: depois do PUT, os
    `file_asset` antigos não existem mais.
  - `it('apagar o troféu apaga a arte e as fotos')`:
    - os `file_asset` da arte e das fotos somem;
    - o `audit_log` tem `hall.trofeu_apagado`.
  - `it('eventos do ano para o cadastro')`:
    - a conselheira recebe o evento criado e não recebe um evento `cancelled`;
    - o membro recebe 403.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/integration/api-hall-trofeus.test.ts`
Expected: FAIL, porque as rotas ainda não existem.

- [ ] **Step 3: Implementar** `respostas.ts`, `trofeus.ts`, as três rotas e as ações de auditoria.
      As rotas só fazem a permissão (`can(` escrito na rota), o zod e a resposta.

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run tests/integration/api-hall-trofeus.test.ts && npm test 2>&1 | tail -4`
Expected: PASS. O `rotas-declaram-permissao` continua verde.

- [ ] **Step 5: Commit**

```bash
git add src/lib/server/hall src/lib/server/audit/log.ts src/routes/api/hall tests/integration/api-hall-trofeus.test.ts
git commit -m "feat(hall): API dos troféus"
```

---

### Task 5: API do Eagles Awards (gestão)

**Files:**

- Create: `src/lib/server/hall/premiacoes.ts`
- Create:
  - `src/routes/api/hall/premiacoes/+server.ts` (GET, POST);
  - `src/routes/api/hall/premiacoes/[ano]/+server.ts` (GET, PUT, DELETE);
  - `src/routes/api/hall/premiacoes/[ano]/publicar/+server.ts` (POST);
  - `src/routes/api/hall/premiacoes/[ano]/rascunho/+server.ts` (POST);
  - `src/routes/api/hall/pessoas/+server.ts` (GET).
- Test: `tests/integration/api-hall-premiacoes.test.ts`

**Interfaces:**

- **Consumes:**
  - as tabelas (Task 1);
  - `edicaoEntrada`, `novaEdicaoEntrada`, `problemasDaEdicao` e os tipos (Task 2);
  - `podeVerFotoDePerfil` (Task 3);
  - `Resultado`, `responderFalha` e `lerAnoDaRota` (Task 4).
- **Produces, em `premiacoes.ts`:**
  - `carregarEdicao(banco, actor, ano: number, opcoes: { somentePublicada: boolean }): Promise<EdicaoApi | null>`:
    - categorias, registros e membros pela `position`;
    - o nome vem de `person.full_name`;
    - `fotoUrl` vem de `person_profile.photo_url`, só quando
      `podeVerFotoDePerfil(actor, { personId, nascimento: person.birth_date, grupoId: group_member.group_id })`
      deixa;
    - `nomeGrupo` só existe em registro com 2 membros ou mais.
  - `listarEdicoes(banco, teamId): Promise<ResumoEdicaoApi[]>`, por ano decrescente.
  - `anosPublicados(banco, teamId): Promise<number[]>`, em ordem decrescente.
  - `criarEdicao(banco, actor, entrada): Promise<Resultado<{ ano: number }>>`:
    - 409 `'Já existe a premiação de {ano}.'`;
    - com `copiarAnterior`, copia o nome e a ordem das categorias da premiação mais recente de ano
      menor, sem os registros.
  - `salvarConteudo(banco, actor, ano, entrada: EdicaoEntrada): Promise<Resultado<{ revisao: number }>>`:
    - 404 quando a premiação não existe;
    - 409
      `'Esta premiação mudou desde que você abriu. Recarregue para ver a versão atual.'`
      quando `entrada.revisao` é diferente de `revision`;
    - 400 `'Pessoa não encontrada.'` para `pessoaId` que não é da equipe. Pessoa removida
      continua aceita, para dar para regravar anos antigos;
    - 400 `{ erro: 'Confira a premiação.', problemas }` com os problemas de
      `problemasDaEdicao(…, 'salvar')`. Numa premiação **publicada**, vale o modo `'publicar'`,
      para os resultados nunca ficarem sem vencedor;
    - troca todo o conteúdo numa transação e soma 1 à revisão.
  - `publicarEdicao(banco, actor, ano): Promise<Resultado<EdicaoApi>>`:
    - 400 `{ erro: 'Faltam dados para publicar.', problemas }` com os problemas de
      `problemasDaEdicao(…, 'publicar')`;
    - grava a situação, quando e quem publicou, e audita `hall.premiacao_publicada`;
    - publicar uma premiação já publicada responde ok, sem mudar nada.
  - `voltarParaRascunho(banco, actor, ano): Promise<Resultado<EdicaoApi>>`: limpa `published_at` e
    `published_by` e audita `hall.premiacao_despublicada`.
  - `apagarEdicao(banco, actor, ano): Promise<Resultado<null>>`:
    - numa publicada, 409 `'Volte a premiação para rascunho antes de apagar.'`;
    - audita `hall.premiacao_apagada`.
  - `pessoasParaIndicar(banco, teamId): Promise<PessoaParaIndicarApi[]>`: pessoas da equipe sem
    `deleted_at` nem `anonymized_at`, em ordem de nome.
- **Produces, as rotas.** Todas pedem `hall.manage`; sem ela, 403
  `'Só líderes e conselheiros cuidam do Eagles Awards.'`.
  - `GET /api/hall/premiacoes` → `{ edicoes: ResumoEdicaoApi[] }`.
  - `POST /api/hall/premiacoes` → 201 `{ ano }`. Audita `hall.premiacao_criada`.
  - `GET /api/hall/premiacoes/[ano]` → `EdicaoApi`, em rascunho ou publicada.
  - `PUT /api/hall/premiacoes/[ano]` → `{ revisao }`.
  - `DELETE /api/hall/premiacoes/[ano]` → `{ ok: true }`.
  - `POST …/[ano]/publicar` e `POST …/[ano]/rascunho` → a `EdicaoApi` atualizada.
  - `GET /api/hall/pessoas` → `{ pessoas: PessoaParaIndicarApi[] }`.
  - `[ano]` inválido → 400 `'Ano inválido.'`. Premiação que não existe → 404
    `'Premiação não encontrada.'`.

- [ ] **Step 1: Escrever os testes** (`tests/integration/api-hall-premiacoes.test.ts`)
  - `it('o membro não chega a nenhum ponto de gestão')`: cada rota e cada método acima → 403.
  - `it('criar, repetir o ano e ano futuro')`:
    - criar a do ano atual → 201;
    - criar de novo → 409;
    - criar a de `anoAtual() + 1` → 400.
  - `it('copiar as categorias da premiação anterior')`:
    1. criar a de `anoAtual() - 2` com as categorias `'Mais animado'` e `'Melhor amigo'`;
    2. criar a de `anoAtual() - 1` com `copiarAnterior: true`;
    3. o GET devolve as duas categorias, nessa ordem e sem registros.
  - `it('salvar troca o conteúdo e a revisão; uma revisão velha dá 409')`:
    - o PUT com `revisao: 0` devolve `{ revisao: 1 }`;
    - o mesmo PUT outra vez responde 409, com a mensagem.
  - `it('a mesma pessoa duas vezes na categoria é recusada')`: 400, com `problemas`
    `['Mais animado: a mesma pessoa aparece duas vezes.']`.
  - `it('pessoa de fora da equipe é recusada')` → 400 `'Pessoa não encontrada.'`.
  - `it('o que volta: o nome atual da pessoa, o nome digitado e o grupo')`:
    - os registros: o membro (vencedor), o nome digitado `'Pedro Antigo'` e o grupo
      [líder, conselheira] com `nomeGrupo: 'Dupla dinâmica'`;
    - depois de renomear o membro no banco, o GET mostra o nome novo;
    - o membro digitado vem com `pessoaId: null`;
    - num registro de uma pessoa só, o `nomeGrupo` enviado volta `null`.
  - `it('publicar exige vencedor em todas as categorias')`:
    - com uma categoria sem vencedor → 400, com `problemas` `['Melhor amigo: falta o vencedor.']`;
    - depois de corrigir → 200, com `situacao: 'publicada'`, e o `audit_log` tem
      `hall.premiacao_publicada`.
  - `it('uma premiação publicada não fica sem vencedor')`: o PUT que tira o vencedor dela → 400.
  - `it('a publicada não se apaga: volta a rascunho, e aí apaga')`:
    - o DELETE → 409;
    - `POST …/rascunho` → `situacao: 'rascunho'`, `publicadaEm: null`;
    - o DELETE → 200;
    - o GET → 404.
  - `it('lista de pessoas para indicar')`:
    - a conselheira recebe o membro e não recebe uma pessoa removida;
    - cada item tem só as chaves `id` e `nome`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/integration/api-hall-premiacoes.test.ts`
Expected: FAIL, porque as rotas ainda não existem.

- [ ] **Step 3: Implementar** `premiacoes.ts` e as cinco rotas.

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run tests/integration/api-hall-premiacoes.test.ts && npm test 2>&1 | tail -4`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/server/hall/premiacoes.ts src/routes/api/hall tests/integration/api-hall-premiacoes.test.ts
git commit -m "feat(hall): API de gestão do Eagles Awards"
```

---

### Task 6: Resultados e selo (API)

**Files:**

- Create: `src/lib/server/hall/selo.ts`
- Create: `src/routes/api/hall/resultados/+server.ts`, `src/routes/api/hall/resultados/[ano]/+server.ts`
- Modify: `src/routes/api/pessoas/me/+server.ts` (o campo `premio`), `src/lib/api.ts` (`Perfil.premio`)
- Test: `tests/integration/api-hall-resultados.test.ts`

**Interfaces:**

- **Consumes:** `carregarEdicao` e `anosPublicados` (Task 5); `escolherSelo` e `SeloApi` (Task 2).
- **Produces:**
  - `seloDaPessoa(banco, teamId: string, personId: string): Promise<SeloApi | null>`:
    - junta as vitórias da pessoa, inclusive em grupo, nas premiações publicadas da equipe;
    - a posição da categoria é `award_category.position`;
    - escolhe uma com `escolherSelo`.
  - `GET /api/hall/resultados` (`hall.view`) → `{ anos: number[] }`, só das publicadas.
  - `GET /api/hall/resultados/[ano]` (`hall.view`) → a `EdicaoApi` publicada. Para rascunho e para
    ano sem premiação, 404 `'Premiação não encontrada.'`.
  - O `GET /api/pessoas/me` ganha `premio: SeloApi | null`, e o `Perfil` de `src/lib/api.ts` ganha
    `premio?: { categoria: string; ano: number } | null`.

- [ ] **Step 1: Escrever os testes** (`tests/integration/api-hall-resultados.test.ts`)
  - `it('o rascunho não sai do servidor, nem para a líder')`. Com um rascunho que já tem vencedor:
    - membro e líder recebem `{ anos: [] }` e 404 em `/resultados/{ano}`;
    - o `premio` do `GET /api/pessoas/me` do membro é `null`.
  - `it('publicada: os anos, os cards e os indicados')`: depois de publicar, o membro recebe
    `{ anos: [ano] }` e a edição com as categorias, os registros, os nomes e o `venceu`.
  - `it('o visitante não vê os resultados')` → 403.
  - `it('a foto do menor só sai para quem pode vê-la')`:
    - o vencedor é um menor (17 anos) com `person_profile.photo_url = '/api/arquivos/<uuid>'`;
    - o membro recebe `fotoUrl: null`, e a líder recebe a URL.
  - `it('o selo é o prêmio mais recente e vai para cada pessoa do grupo')`:
    - no ano A (publicado):
      - categorias `'Mais animado'` (posição 0) e `'Melhor amigo'` (posição 1);
      - o grupo [membro, conselheira] vence `'Mais animado'`;
      - o membro sozinho vence `'Melhor amigo'`;
    - no ano A − 1 (publicado), o membro vence `'Mais animado'`;
    - resultado:
      - o `premio` do membro é `{ categoria: 'Mais animado', ano: A }`;
      - o `premio` da conselheira é o mesmo;
    - depois de voltar A para rascunho, o `premio` do membro é `{ categoria: 'Mais animado', ano: A - 1 }`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/integration/api-hall-resultados.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar** `selo.ts`, as duas rotas e o `premio` no `/api/pessoas/me`.

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run tests/integration/api-hall-resultados.test.ts && npm test 2>&1 | tail -4`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/server/hall/selo.ts src/routes/api/hall/resultados src/routes/api/pessoas/me src/lib/api.ts tests/integration/api-hall-resultados.test.ts
git commit -m "feat(hall): resultados publicados e selo do prêmio"
```

---

### Task 7: Menu, tela cheia e a casca do Hall

**Files:**

- Modify: `src/lib/navegacao.ts`, `src/lib/ui/Icone.svelte`, `src/lib/styles/tokens.css`,
  `src/routes/+layout.svelte`
- Create: `src/lib/hall/api.ts`
- Create: `src/routes/hall-da-fama/+page.svelte`
- Test: `tests/unit/navegacao.test.ts` (casos novos), `tests/e2e/10-hall-da-fama.spec.ts` (novo)

**Interfaces:**

- **Consumes:** os tipos e os esquemas (Task 2) e as rotas das Tasks 4 a 6.
- **Produces:**
  - `NomeIcone` ganha `'trofeu'`, e `TomModulo` ganha `'hall'`.
  - `--mod-hall` entra nos três blocos de `tokens.css`: `#8b6914` no claro e `#e9c46a` nos dois
    escuros.
  - O item de menu, logo depois de Aniversariantes, quando `tem(permissoes, 'hall.view')`:
    `{ href: '/hall-da-fama', rotulo: 'Hall da Fama', rotuloCurto: 'Hall', icone: 'trofeu', secao: 'dia_a_dia', tom: 'hall', descricao: 'Troféus da equipe e o Eagles Awards' }`.
  - `telaCheia(pathname: string): boolean`, em `navegacao.ts`, com
    `ROTAS_TELA_CHEIA = ['/hall-da-fama/cerimonia']`:
    - `usaMoldura` devolve `false` para essas rotas;
    - o `+layout.svelte` mostra só o conteúdo delas, como já faz em `/cadastro/`.
  - O ícone `trofeu` em `Icone.svelte`, na grade 16×16 com traço 1.5:
    - `{ d: 'M5 2.5h6v3.5a3 3 0 0 1-6 0Z' }`;
    - `{ d: 'M5 3.5H3c0 2 1 3 2.3 3.2M11 3.5h2c0 2-1 3-2.3 3.2' }`;
    - `{ d: 'M8 9v2.5M5.5 13.5h5l-.6-2H6.1Z' }`.
  - `src/lib/hall/api.ts` (cliente). Uma resposta de erro vira `ErroHall`, com o `erro` e os
    `problemas` da API. `enviarImagem` usa `api.upload('/api/arquivos', formData)`, com `file` e
    `scope`.

```ts
export class ErroHall extends Error {
	status: number;
	problemas: string[];
}
export function listarTrofeus(): Promise<{ trofeus: TrofeuApi[]; podeGerenciar: boolean }>;
export function salvarTrofeu(entrada: TrofeuEntrada, id?: string): Promise<{ id: string }>;
export function apagarTrofeu(id: string): Promise<void>;
export function enviarImagem(
	arquivo: File,
	scope: 'trofeu_arte' | 'trofeu_foto'
): Promise<{ id: string; url: string }>;
export function apagarArquivo(id: string): Promise<void>;
export function eventosDoAno(ano: number): Promise<EventoParaTrofeuApi[]>;
export function pessoasParaIndicar(): Promise<PessoaParaIndicarApi[]>;
export function listarEdicoes(): Promise<ResumoEdicaoApi[]>;
export function criarEdicao(ano: number, copiarAnterior: boolean): Promise<void>;
export function buscarEdicao(ano: number): Promise<EdicaoApi>;
export function salvarEdicao(ano: number, entrada: EdicaoEntrada): Promise<{ revisao: number }>;
export function publicarEdicao(ano: number): Promise<EdicaoApi>;
export function voltarParaRascunho(ano: number): Promise<EdicaoApi>;
export function apagarEdicao(ano: number): Promise<void>;
export function anosPublicados(): Promise<number[]>;
export function buscarResultado(ano: number): Promise<EdicaoApi>;
```

- **A página `/hall-da-fama`.** O estado fica na URL: `?aba=trofeus|premios`,
  `?visao=geral|detalhe`, `&t=<id>` e `&ano=<n>`.
  - O topo:
    - `h1` "Hall da Fama";
    - `Abas` "Troféus" e "Eagles Awards" (`rotuloLista` "Seções do Hall da Fama").
  - A aba Troféus:
    - `Segmentos` "Geral" e "Detalhe" (`rotuloGrupo` "Visão da estante");
    - para quem gerencia, o botão "Cadastrar troféu" (`href="/hall-da-fama/trofeus/novo"`);
    - sem nenhum troféu, `Vazio` com `titulo="A estante ainda está vazia"` e
      `descricao="Quando a equipe ganhar um troféu, ele aparece aqui."`. A águia é `mergulho`
      para quem gerencia (com o botão na `acao`) e `asas` para os outros.
  - A aba Eagles Awards:
    - sem nenhuma premiação publicada, `Vazio` com `aguia="asas"`,
      `titulo="Nenhuma premiação publicada"` e
      `descricao="Os vencedores de cada ano aparecem aqui depois da cerimônia."`;
    - para quem gerencia: o botão "Criar premiação" (`href="/hall-da-fama/premiacoes"`) no vazio
      e, sempre, o link "Gerenciar premiações".
  - Um 403 da API mostra `Vazio` com "Você não tem acesso ao Hall da Fama."

- [ ] **Step 1: Escrever os testes**

Em `tests/unit/navegacao.test.ts`:

```ts
it('Hall da Fama no dia a dia, logo depois de Aniversariantes, para quem tem hall.view', () => {
	const hrefs = itensNavegacao(['person.view', 'hall.view'])
		.filter((i) => i.secao === 'dia_a_dia')
		.map((i) => i.href);
	expect(hrefs.indexOf('/hall-da-fama')).toBe(hrefs.indexOf('/aniversariantes') + 1);
	expect(itensNavegacao(['person.view']).some((i) => i.href === '/hall-da-fama')).toBe(false);
});
it('a cerimônia abre sem a moldura do app', () => {
	expect(usaMoldura('/hall-da-fama/cerimonia/2026')).toBe(false);
	expect(telaCheia('/hall-da-fama/cerimonia/2026')).toBe(true);
	expect(usaMoldura('/hall-da-fama')).toBe(true);
	expect(telaCheia('/hall-da-fama')).toBe(false);
});
```

`tests/e2e/10-hall-da-fama.spec.ts` (novo, `test.describe('E2E 10 — Hall da Fama', …)`):

```ts
test('casca: menu, abas e estante vazia', async ({ page }) => {
	const erros = monitorarErros(page);
	await page.setViewportSize({ width: 360, height: 780 });
	await entrarComo(page, 'ana@eagles.local');
	await page.goto('/hall-da-fama', { waitUntil: 'networkidle' });
	await expect(page.getByRole('heading', { level: 1, name: 'Hall da Fama' })).toBeVisible();
	await expect(page.getByText('A estante ainda está vazia')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Cadastrar troféu' }).first()).toBeVisible();
	await page.getByRole('tab', { name: 'Eagles Awards' }).click();
	await expect(page.getByText('Nenhuma premiação publicada')).toBeVisible();
	await verificarSemOverflow(page, 'hall-360');
	erros.verificar();
});

test('membro: chega pelo menu e não vê o cadastro', async ({ page }) => {
	const erros = monitorarErros(page);
	await entrarComo(page, 'joao@eagles.local');
	await page.getByRole('link', { name: 'Hall da Fama' }).first().click();
	await expect(page.getByRole('heading', { level: 1, name: 'Hall da Fama' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Cadastrar troféu' })).toHaveCount(0);
	erros.verificar();
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/navegacao.test.ts`, depois o E2E 10.
Expected: FAIL, porque `telaCheia`, o item e a rota ainda não existem.

- [ ] **Step 3: Implementar** a navegação, o ícone, o token, o layout, `src/lib/hall/api.ts` e a
      página.

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run tests/unit/navegacao.test.ts tests/unit/tokens-tema.test.ts && npm test 2>&1 | tail -4`,
o E2E 10 e o E2E 01 (menu).
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/navegacao.ts src/lib/ui/Icone.svelte src/lib/styles/tokens.css src/routes/+layout.svelte src/lib/hall/api.ts src/routes/hall-da-fama tests/unit/navegacao.test.ts tests/e2e/10-hall-da-fama.spec.ts
git commit -m "feat(hall): menu, casca do Hall da Fama e cerimônia sem moldura"
```

---

### Task 8: Troféu desenhado, quadro, nicho e a estante geral

**Files:**

- Create: `src/lib/hall/desenho.ts`, `src/lib/hall/Trofeu.svelte`, `src/lib/hall/QuadroArte.svelte`,
  `src/lib/hall/Nicho.svelte`, `src/lib/hall/EstanteGeral.svelte`
- Modify: `src/routes/hall-da-fama/+page.svelte`
- Test: `tests/e2e/10-hall-da-fama.spec.ts` (um caso novo)

**Interfaces:**

- **Consumes:** `TrofeuApi` e a coleção (Task 2); `listarTrofeus` (Task 7); `buscarFotoUrl`
  (`src/lib/api.ts`).
- **Produces:**
  - `desenho.ts`: os traços de `EstanteGeral.dc.html` (`FORMAS`, `POS` e `EMBLEMAS`).
    - `PARTES_DA_FORMA: Record<Forma, Parte[]>`, com
      `type Parte = { d: string; preenchimento: 'metal' | 'acento' | 'vermelho' | 'nenhum'; traco: 'nenhum' | 'acento' | 'sombra' }`.
      As cores fixas do protótipo viram papéis:
      - `#c8902a` vira `acento`;
      - `#7a4f10` vira `sombra`;
      - `#a91825` vira `vermelho` (a fita da medalha);
      - uma parte sem cor própria usa o gradiente do metal.
    - `DESLOCAMENTO_DA_FORMA: Record<Forma, string>` e `CAMINHO_DO_EMBLEMA: Record<Emblema, string>`.
    - `CORES_DO_METAL: Record<Metal, { paradas: [number, string][]; acento: string; sombra: string }>`:
      - ouro (do protótipo): paradas `[0,'#fff1b8'], [0.35,'#f2c14e'], [0.72,'#c8902a'], [1,'#7a4f10']`;
        acento `#c8902a`; sombra `#7a4f10`;
      - prata: paradas `[0,'#ffffff'], [0.35,'#dfe3e8'], [0.72,'#a7b0ba'], [1,'#59626c']`; acento
        `#a7b0ba`; sombra `#59626c`;
      - bronze: paradas `[0,'#ffe0c2'], [0.35,'#e0a06a'], [0.72,'#a8642e'], [1,'#5c3215']`; acento
        `#a8642e`; sombra `#5c3215`.
  - `Trofeu.svelte`: props
    `{ forma: Forma; emblema: Emblema; metal: Metal; largura?: number /* 64 */; rotulo?: string }`.
    - `viewBox="0 0 64 80"`;
    - o id do gradiente vem de `$props.id()`, para não colidir entre troféus;
    - sem `rotulo`, `aria-hidden="true"`; com ele, `role="img"` e `aria-label`.
  - `QuadroArte.svelte`: props
    `{ src: string | null; formato: FormatoArte; tamanho: 'nicho' | 'parede'; alt: string; aoAbrir?: () => void }`.
    - É a moldura dourada da forma 2 de `ArteDoEvento.dc.html`, com classe `quadro-arte`.
    - A proporção é 3:4, 1:1 ou 4:3, pelo `formato`.
    - A imagem usa `object-fit: contain` sobre o passe-partout escuro e nunca corta a arte.
    - Com `src` nulo, que é o caso enquanto a imagem carrega, só o passe-partout aparece.
    - Com `aoAbrir`, o quadro é um botão com `aria-label` "Abrir a arte de {alt}".
  - `Nicho.svelte`: props `{ placa?: string; alto?: boolean; children: Snippet }`.
    - É o nicho em perspectiva de `EstanteGeral.dc.html`: fundo, teto, laterais e piso.
    - Tem a fita de LED (`ligar`), o brilho do fundo (`clarear`), 6 partículas de poeira
      (`poeira`), o reflexo no vidro (`vidro`) e a placa de latão, com classe `placa`.
    - `alto` é a versão do detalhe (`EstanteDetalhe.dc.html`).
  - `EstanteGeral.svelte`: props
    `{ trofeus: TrofeuApi[]; imagens: Map<string, string>; aoAbrir: (id: string) => void }`.
    - Uma prateleira por ano, na ordem da API; ano sem troféu não aparece.
    - Cada prateleira é um `Nicho` com a placa `{ano}`.
    - Os troféus ficam numa faixa com rolagem lateral dentro do nicho (`overflow-x: auto`,
      `scroll-snap-type: x mandatory`), com as paredes paradas.
    - Cada troféu é um botão com `aria-label="{nome}, {ano}"`. Quando tem arte, o
      `QuadroArte tamanho="nicho"` fica ao lado dele, um pouco atrás (forma 2).
    - Na entrada, os troféus sobem (`subir`) em sequência, com 90 ms entre um e outro. O brilho
      passa de tempos em tempos.
    - A largura máxima é 640 px, centralizada.
    - `imagens` leva a `url` da API à URL local que a página carregou com `buscarFotoUrl`.
  - A página: a visão Geral usa `EstanteGeral`, e tocar num troféu leva a
    `?visao=detalhe&t=<id>`.

- [ ] **Step 1: Escrever o teste (E2E 10)**

```ts
test('estante: o troféu cadastrado aparece na prateleira do ano', async ({ page }) => {
	const erros = monitorarErros(page);
	await page.setViewportSize({ width: 360, height: 780 });
	await entrarComo(page, 'ana@eagles.local');
	const ano = new Date().getFullYear() - 1;
	const token = await page.evaluate(() => localStorage.getItem('eagles_token'));
	const res = await page.request.post('/api/hall/trofeus', {
		headers: { Authorization: `Bearer ${token}` },
		data: {
			nome: 'Campeões do Outside (E2E)',
			ano,
			eventoId: null,
			eventoNome: 'Outside',
			forma: 'taca',
			emblema: 'barraca',
			metal: 'ouro',
			arte: null,
			texto: 'Tema: Sacrifício.',
			fotos: []
		}
	});
	expect(res.status()).toBe(201);
	await page.goto('/hall-da-fama', { waitUntil: 'networkidle' });
	await expect(page.locator('.placa', { hasText: String(ano) })).toBeVisible();
	await expect(
		page.getByRole('button', { name: `Campeões do Outside (E2E), ${ano}` })
	).toBeVisible();
	await verificarSemOverflow(page, 'estante-360');
	erros.verificar();
});
```

- [ ] **Step 2: Rodar e ver falhar** (o E2E 10)
      Expected: FAIL no caso novo.

- [ ] **Step 3: Implementar** os componentes e a visão Geral, portando dos protótipos. Para o
      movimento reduzido, use a classe `calmo` com `movimentoReduzido()` e a media query, como nos
      protótipos.

- [ ] **Step 4: Rodar e ver passar** (o E2E 10 e `npm run check`)
      Expected: PASS, sem erros de tipo.

- [ ] **Step 5: Commit**

```bash
git add src/lib/hall src/routes/hall-da-fama tests/e2e/10-hall-da-fama.spec.ts
git commit -m "feat(hall): troféus desenhados e a estante geral"
```

---

### Task 9: Visão detalhada e galeria

**Files:**

- Create: `src/lib/hall/gestos.ts`, `src/lib/hall/Galeria.svelte`, `src/lib/hall/DetalheTrofeu.svelte`
- Modify: `src/routes/hall-da-fama/+page.svelte`
- Test: `tests/unit/hall-gestos.test.ts`, `tests/e2e/10-hall-da-fama.spec.ts` (dois casos)

**Interfaces:**

- **Consumes:** `Trofeu`, `QuadroArte` e `Nicho` (Task 8); `apagarTrofeu` (Task 7).
- **Produces:**
  - `direcaoDoGesto(dx: number, dy: number): 'anterior' | 'proximo' | null`:
    - só vale com |dx| ≥ 50 e |dx| > 1,5·|dy|;
    - dx negativo é `'proximo'`.
  - `Galeria.svelte`: props
    `{ imagens: { src: string; alt: string }[]; indice: number /* bindable */; aberta: boolean /* bindable */ }`.
    - Um `<dialog>` em tela cheia, de fundo preto.
    - Mostra "Foto {i} de {n}" e as setas "Foto anterior" e "Próxima foto". Com uma imagem só,
      não mostra o contador nem as setas.
    - Deslizar usa `direcaoDoGesto`.
    - Esc e "Fechar" fecham. As setas do teclado trocam a foto.
  - `DetalheTrofeu.svelte`: props
    `{ trofeus: TrofeuApi[]; indice: number /* bindable */; imagens: Map<string, string>; podeGerenciar: boolean; aoApagado: () => void }`.
    - **O nicho** (`EstanteDetalhe.dc.html`):
      - um `Nicho alto` com pedestal e holofote (`acender`, `pulsar`);
      - o troféu pousa (`pousar`), balança de leve e solta brilhos (`cintilar`).
    - **Com arte** (`ArteDoEvento.dc.html`, coluna 2, painel do detalhe):
      - o `QuadroArte tamanho="parede"` fica pendurado, com a luz de quadro, e o pedestal vai para
        o lado;
      - tocar no quadro abre a `Galeria` só com a arte.
    - **Abaixo do nicho:**
      - `h2` com o nome, e depois o ano;
      - o evento: link `/eventos/{id}` quando há `evento.id`; senão, texto;
      - o texto sobre a conquista;
      - as miniaturas das fotos: botões "Abrir foto {i} de {n}", que abrem a `Galeria`.
    - **Navegação:** "{i} de {n}", os botões "Troféu anterior" e "Próximo troféu" (desabilitados
      nas pontas) e o deslizar sobre o nicho.
    - **Para quem gerencia:**
      - "Editar" (`href="/hall-da-fama/trofeus/{id}"`);
      - "Apagar", com `Confirmacao` `tom="perigo"`, título "Apagar troféu?", texto "O troféu, a
        arte e as fotos saem do Hall. Não dá para desfazer." e botão "Apagar";
      - depois de apagar, o toast "Troféu apagado" e `aoApagado()`.
  - A página:
    - a visão Detalhe abre no troféu `t` ou, sem ele, no primeiro da estante;
    - trocar de troféu atualiza o `t` na URL com `replaceState`.

- [ ] **Step 1: Escrever os testes**

`tests/unit/hall-gestos.test.ts`:

```ts
it('deslizar para a esquerda vai para o próximo', () => {
	expect(direcaoDoGesto(-80, 10)).toBe('proximo');
});
it('deslizar para a direita volta', () => {
	expect(direcaoDoGesto(80, 5)).toBe('anterior');
});
it('toque curto não troca', () => {
	expect(direcaoDoGesto(30, 0)).toBeNull();
});
it('rolar a página na vertical não troca', () => {
	expect(direcaoDoGesto(-80, 70)).toBeNull();
});
```

E2E 10:

```ts
test('detalhe: abre pela estante e mostra o que foi cadastrado', async ({ page }) => {
	const erros = monitorarErros(page);
	await entrarComo(page, 'ana@eagles.local');
	await page.goto('/hall-da-fama', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: /^Campeões do Outside \(E2E\)/ }).click();
	await expect(
		page.getByRole('heading', { level: 2, name: 'Campeões do Outside (E2E)' })
	).toBeVisible();
	await expect(page.getByText('Tema: Sacrifício.')).toBeVisible();
	await expect(page.getByText('1 de 1')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Editar' })).toBeVisible();
	erros.verificar();
});

test('detalhe: o membro não vê Editar nem Apagar', async ({ page }) => {
	const erros = monitorarErros(page);
	await entrarComo(page, 'joao@eagles.local');
	await page.goto('/hall-da-fama?visao=detalhe', { waitUntil: 'networkidle' });
	await expect(page.getByRole('heading', { level: 2 })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Editar' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Apagar' })).toHaveCount(0);
	erros.verificar();
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/hall-gestos.test.ts`, depois o E2E 10.
Expected: FAIL.

- [ ] **Step 3: Implementar** `gestos.ts`, a `Galeria`, o `DetalheTrofeu` e a visão Detalhe.

- [ ] **Step 4: Rodar e ver passar** (os dois testes e `npm run check`)
      Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/hall src/routes/hall-da-fama tests/unit/hall-gestos.test.ts tests/e2e/10-hall-da-fama.spec.ts
git commit -m "feat(hall): visão detalhada do troféu e galeria"
```

---

### Task 10: Cadastro de troféu

**Files:**

- Create: `src/lib/hall/FormTrofeu.svelte`
- Create: `src/routes/hall-da-fama/trofeus/novo/+page.svelte`,
  `src/routes/hall-da-fama/trofeus/[id]/+page.svelte`
- Test: `tests/e2e/10-hall-da-fama.spec.ts` (um caso novo)

**Interfaces:**

- **Consumes:**
  - `salvarTrofeu`, `enviarImagem`, `apagarArquivo`, `eventosDoAno` e `listarTrofeus` (Task 7);
  - `Trofeu` e `QuadroArte` (Task 8);
  - `trofeuEntrada`, `formatoDaArte`, `anoAtual`, `LIMITE_FOTOS` e os rótulos (Task 2).
- **Produces:** `FormTrofeu.svelte`, com props `{ inicial: TrofeuApi | null }`.
  - **Nome e ano:**
    - "Nome do troféu" (`Campo`);
    - "Ano" (`Campo` com `inputmode="numeric"`), que começa em `anoAtual()`.
  - **Evento:** `Segmentos` "Da agenda", "Digitar" e "Sem evento".
    - Da agenda: um `<select>` "Evento" com `eventosDoAno(ano)`, recarregado quando o ano muda.
      Sem eventos, mostra "Nenhum evento da agenda neste ano.".
    - Digitar: `Campo` "Nome do evento".
  - **Desenho:**
    - "Forma", "Emblema" e "Metal" em `Chips` de escolha única, com os rótulos da coleção. O
      metal começa em ouro;
    - a prévia `Trofeu` com `largura` 120 ao lado, atualizada a cada escolha.
  - **Arte do evento:**
    - um input de arquivo (`accept="image/jpeg,image/png,image/webp"`);
    - ao escolher, lê o tamanho com `createImageBitmap`, chama `formatoDaArte` e envia com
      `enviarImagem(arquivo, 'trofeu_arte')`;
    - mostra o `QuadroArte`, com os botões "Trocar arte" e "Tirar arte".
  - **Sobre a conquista:** `<textarea>` com até 1000 caracteres.
  - **Fotos:**
    - um input com várias fotos; cada uma vai por `enviarImagem(…, 'trofeu_foto')`, com o
      progresso;
    - as miniaturas têm o botão "Tirar foto {i}";
    - com 8 fotos, o input desabilita e mostra a ajuda "Até 8 fotos.".
  - **Erros:** por campo, vindos do `trofeuEntrada.safeParse` antes de enviar e dos `detalhes` da
    API.
  - **Salvar e cancelar:**
    - "Salvar troféu" chama `salvarTrofeu`, mostra o toast "Troféu salvo" e vai para
      `/hall-da-fama?visao=detalhe&t={id}`;
    - "Cancelar" apaga com `apagarArquivo` as imagens enviadas nesta tela e ainda não salvas, e
      volta.
- **As páginas:**
  - `novo`: título "Cadastrar troféu";
  - `[id]`: título "Editar troféu". Acha o troféu em `listarTrofeus()`; sem ele, mostra `Vazio`
    "Troféu não encontrado";
  - sem `podeGerenciar`, as duas mostram `Vazio` "Só líderes e conselheiros cadastram troféus."

- [ ] **Step 1: Escrever o teste (E2E 10)**

```ts
test('cadastro: troféu com evento digitado, arte e foto', async ({ page }) => {
	const erros = monitorarErros(page);
	await page.setViewportSize({ width: 390, height: 844 });
	await entrarComo(page, 'ana@eagles.local');
	await page.goto('/hall-da-fama/trofeus/novo', { waitUntil: 'networkidle' });
	await page.getByLabel('Nome do troféu').fill('Vitória na gincana (E2E)');
	await page.getByRole('radio', { name: 'Digitar' }).click();
	await page.getByLabel('Nome do evento').fill('Gincana da igreja');
	await page.getByRole('radio', { name: 'Escudo' }).click();
	await page.getByRole('radio', { name: 'Igreja' }).click();
	await page.getByRole('radio', { name: 'Prata' }).click();
	const imagem = (w: number, h: number, cor: string) =>
		sharp({ create: { width: w, height: h, channels: 3, background: cor } })
			.jpeg()
			.toBuffer();
	await page.getByLabel('Arte do evento').setInputFiles({
		name: 'arte.jpg',
		mimeType: 'image/jpeg',
		buffer: await imagem(600, 800, '#7a1d2a')
	});
	await expect(page.locator('.quadro-arte img')).toBeVisible();
	await page.getByLabel('Fotos').setInputFiles({
		name: 'foto.jpg',
		mimeType: 'image/jpeg',
		buffer: await imagem(800, 600, '#335577')
	});
	await expect(page.getByRole('button', { name: 'Tirar foto 1' })).toBeVisible();
	await page.getByRole('button', { name: 'Salvar troféu' }).click();
	await expect(
		page.getByRole('heading', { level: 2, name: 'Vitória na gincana (E2E)' })
	).toBeVisible();
	await expect(page.getByText('Gincana da igreja')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Abrir foto 1 de 1' })).toBeVisible();
	await verificarSemOverflow(page, 'trofeu-390');
	erros.verificar();
});
```

- [ ] **Step 2: Rodar e ver falhar** (o E2E 10)
      Expected: FAIL no caso novo.

- [ ] **Step 3: Implementar** o `FormTrofeu` e as duas páginas.

- [ ] **Step 4: Rodar e ver passar** (o E2E 10 e `npm run check`)
      Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/hall/FormTrofeu.svelte src/routes/hall-da-fama/trofeus tests/e2e/10-hall-da-fama.spec.ts
git commit -m "feat(hall): cadastro e edição de troféu"
```

---

### Task 11: Cadastro do Eagles Awards

**Files:**

- Create: `src/lib/hall/edicao-local.ts`, `src/lib/hall/FolhaRegistro.svelte`
- Create: `src/routes/hall-da-fama/premiacoes/+page.svelte`,
  `src/routes/hall-da-fama/premiacoes/[ano]/+page.svelte`
- Test: `tests/unit/hall-edicao-local.test.ts`, `tests/e2e/10-hall-da-fama.spec.ts` (dois casos)

**Interfaces:**

- **Consumes:**
  - `listarEdicoes`, `criarEdicao`, `buscarEdicao`, `salvarEdicao`, `publicarEdicao`,
    `voltarParaRascunho`, `apagarEdicao`, `pessoasParaIndicar` e `ErroHall` (Task 7);
  - `problemasDaEdicao`, `nomeDoRegistro`, `anoAtual` e os limites (Task 2).
- **Produces, em `edicao-local.ts`:** o modelo de edição da tela.
  - Os tipos:
    - `MembroLocal = { pessoaId: string; nome: string } | { nome: string }`;
    - `RegistroLocal = { chave: string; nomeGrupo: string; venceu: boolean; membros: MembroLocal[] }`;
    - `CategoriaLocal = { chave: string; nome: string; registros: RegistroLocal[] }`.
  - `paraLocal(edicao: EdicaoApi): CategoriaLocal[]`.
  - `paraEntrada(categorias: CategoriaLocal[], revisao: number): EdicaoEntrada`:
    - o nome de um membro com `pessoaId` não vai para a API;
    - `nomeGrupo` em branco vira `null`.
  - `moverCategoria(lista: CategoriaLocal[], de: number, para: number): CategoriaLocal[]`.
  - `marcarVencedor(categoria: CategoriaLocal, chave: string): CategoriaLocal`.
  - `paraBusca(texto: string): string`: sem acento e em minúsculas.
- **Produces, `FolhaRegistro.svelte`:** uma `Gaveta`, com o título "Novo registro" ou "Editar
  registro".
  - `Segmentos` "Pessoa", "Nome digitado" e "Grupo".
  - Pessoa:
    - o `Campo` "Buscar pessoa" filtra a lista de `pessoasParaIndicar()` pelo `paraBusca`;
    - aparecem até 8 resultados, cada um um botão com o nome;
    - tocar escolhe a pessoa.
  - Nome digitado: `Campo` "Nome".
  - Grupo:
    - a mesma busca, mas tocar acrescenta a pessoa ao grupo;
    - "Adicionar nome digitado" acrescenta um nome;
    - até 4 membros, cada um com "Tirar {nome}";
    - `Campo` "Nome do grupo (opcional)".
  - O botão "Salvar registro".
- **Produces, as páginas:**
  - **`/hall-da-fama/premiacoes`** (`h1` "Eagles Awards"):
    - cada premiação mostra o ano, o `BadgeStatus` "Rascunho" ou "Publicada", "{n} categorias" e
      "falta vencedor em {n}" (quando maior que 0), com link para o cadastro dela;
    - "Criar premiação" abre uma `Gaveta` com:
      - "Ano", que começa em `anoAtual()`;
      - a caixa "Copiar as categorias de {ano}", já marcada. O `{ano}` é o da premiação mais
        recente antes do ano escolhido; sem nenhuma, a caixa não aparece;
      - o botão "Criar", que leva ao cadastro. Um 409 mostra a mensagem da API no campo "Ano";
    - um 403 mostra `Vazio` "Só líderes e conselheiros cuidam do Eagles Awards."
  - **`/hall-da-fama/premiacoes/[ano]`:**
    - `h1` "Eagles Awards {ano}" e o `BadgeStatus`.
    - Cada categoria tem:
      - o `Campo` "Nome da categoria";
      - os botões "Subir", "Descer" e "Apagar categoria";
      - os registros, cada um com o nome por `nomeDoRegistro`, o radio "Vencedor" (dentro de um
        `radiogroup` com o nome "Vencedor de {categoria}") e os botões "Editar" e "Tirar";
      - o botão "Adicionar registro", desabilitado com 6 e com a ajuda "Até 6 registros.".
    - O botão "Adicionar categoria".
    - O `Aviso` "Para publicar, falta:" com `problemasDaEdicao(…, 'publicar')`. Some quando não
      falta nada.
    - Nenhum registro vem marcado como vencedor sozinho: quem cadastra marca.
    - **Ações:**
      - "Salvar alterações", quando há mudanças. Num 409, mostra a mensagem e o botão
        "Recarregar";
      - "Abrir cerimônia" (`href="/hall-da-fama/cerimonia/{ano}"`). Com mudanças não salvas, fica
        desabilitado, com "Salve antes de abrir a cerimônia.";
      - "Publicar resultados", no rascunho. Abre `Confirmacao` com o título "Publicar resultados
        de {ano}?", o texto "Os membros passam a ver os vencedores, e quem ganhou recebe o selo no
        cartão." e o botão "Publicar". Um 400 mostra os problemas;
      - "Voltar para rascunho", na publicada;
      - "Apagar premiação", no rascunho. Abre `Confirmacao` `tom="perigo"` com "Apagar a
        premiação de {ano}?" e "As categorias e os registros saem junto.".
    - Com mudanças não salvas, o `beforeNavigate` pede
      `confirm('Sair sem salvar as alterações?')`.

- [ ] **Step 1: Escrever os testes**

`tests/unit/hall-edicao-local.test.ts`:

- `it('ida e volta mantém a ordem e o tipo de cada membro')`:
  - `paraEntrada(paraLocal(edicao), 3)` de uma edição com pessoa, nome digitado e grupo devolve
    `{ pessoaId }`, `{ nome }` e o `nomeGrupo` nos lugares certos;
  - a `revisao` é 3.
- `it('marcar um vencedor desmarca o outro')`.
- `it('subir e descer categoria')`: `moverCategoria([a, b, c], 2, 1)` → `[a, c, b]`.
- `it('a busca ignora acento e maiúsculas')`:
  `paraBusca('João Vitor').includes(paraBusca('joao'))` é `true`.

E2E 10:

```ts
test('premiação: uma categoria com indicados e um título direto em grupo', async ({ page }) => {
	const erros = monitorarErros(page);
	await page.setViewportSize({ width: 390, height: 844 });
	await entrarComo(page, 'ana@eagles.local');
	const ano = new Date().getFullYear();
	await page.goto('/hall-da-fama/premiacoes', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Criar premiação' }).click();
	await page
		.getByRole('dialog', { name: 'Criar premiação' })
		.getByRole('button', { name: 'Criar' })
		.click();
	await expect(page.getByRole('heading', { level: 1, name: `Eagles Awards ${ano}` })).toBeVisible();

	await page.getByRole('button', { name: 'Adicionar categoria' }).click();
	await page.getByLabel('Nome da categoria').nth(0).fill('Mais animado');
	await page.getByRole('button', { name: 'Adicionar registro' }).nth(0).click();
	let folha = page.getByRole('dialog', { name: 'Novo registro' });
	await folha.getByLabel('Buscar pessoa').fill('joao');
	await folha.getByRole('button', { name: 'João Vitor Cavalcanti' }).click();
	await folha.getByRole('button', { name: 'Salvar registro' }).click();
	await page.getByRole('button', { name: 'Adicionar registro' }).nth(0).click();
	folha = page.getByRole('dialog', { name: 'Novo registro' });
	await folha.getByRole('radio', { name: 'Nome digitado' }).click();
	await folha.getByLabel('Nome', { exact: true }).fill('Pedro Antigo');
	await folha.getByRole('button', { name: 'Salvar registro' }).click();
	await page
		.getByRole('radiogroup', { name: 'Vencedor de Mais animado' })
		.getByRole('radio', { name: 'João Vitor Cavalcanti' })
		.check();

	await page.getByRole('button', { name: 'Adicionar categoria' }).click();
	await page.getByLabel('Nome da categoria').nth(1).fill('Melhor dupla');
	await page.getByRole('button', { name: 'Adicionar registro' }).nth(1).click();
	folha = page.getByRole('dialog', { name: 'Novo registro' });
	await folha.getByRole('radio', { name: 'Grupo' }).click();
	await folha.getByLabel('Buscar pessoa').fill('letícia');
	await folha.getByRole('button', { name: 'Letícia Ferreira dos Santos' }).click();
	await folha.getByLabel('Buscar pessoa').fill('marina');
	await folha.getByRole('button', { name: 'Marina Souza Albuquerque' }).click();
	await folha.getByLabel('Nome do grupo (opcional)').fill('Dupla dinâmica');
	await folha.getByRole('button', { name: 'Salvar registro' }).click();
	await page
		.getByRole('radiogroup', { name: 'Vencedor de Melhor dupla' })
		.getByRole('radio', { name: 'Dupla dinâmica' })
		.check();

	await page.getByRole('button', { name: 'Salvar alterações' }).click();
	await expect(page.getByText('Para publicar, falta')).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Abrir cerimônia' })).toBeVisible();
	await verificarSemOverflow(page, 'premiacao-390');
	erros.verificar();
});

test('membro: o cadastro da premiação não abre', async ({ page }) => {
	// Sem monitorarErros: o 403 esperado aparece no console do navegador.
	await entrarComo(page, 'joao@eagles.local');
	await page.goto(`/hall-da-fama/premiacoes/${new Date().getFullYear()}`, {
		waitUntil: 'networkidle'
	});
	await expect(page.getByText('Só líderes e conselheiros cuidam do Eagles Awards.')).toBeVisible();
	await expect(page.getByText('Mais animado')).toHaveCount(0);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/hall-edicao-local.test.ts`, depois o E2E 10.
Expected: FAIL.

- [ ] **Step 3: Implementar** `edicao-local.ts`, a `FolhaRegistro` e as duas páginas.

- [ ] **Step 4: Rodar e ver passar** (os dois testes e `npm run check`)
      Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/hall src/routes/hall-da-fama/premiacoes tests/unit/hall-edicao-local.test.ts tests/e2e/10-hall-da-fama.spec.ts
git commit -m "feat(hall): cadastro do Eagles Awards"
```

---

### Task 12: Cerimônia: sequência, controle, palco e preparo

**Files:**

- Create: `src/lib/hall/cerimonia/sequencia.ts`, `src/lib/hall/cerimonia/controle.ts`,
  `src/lib/hall/cerimonia/palco.ts`, `src/lib/hall/cerimonia/preparar.ts`
- Test: `tests/unit/hall-cerimonia.test.ts`

**Interfaces:**

- **Produces, em `sequencia.ts`:**

```ts
export type Etapa =
	| { tipo: 'abertura' }
	| { tipo: 'trofeus' }
	| { tipo: 'categoria' | 'indicados' | 'suspense' | 'vencedor'; indice: number }
	| { tipo: 'encerramento' };
export function montarSequencia(args: {
	temTrofeus: boolean;
	categorias: { registros: number }[];
	aPartirDe?: number;
}): Etapa[];
export function indiceAnterior(seq: Etapa[], indice: number): number;
export function rotuloDoAvanco(seq: Etapa[], indice: number): string | null;
```

A sequência:

1. a abertura;
2. os troféus, só com `temTrofeus`;
3. para cada categoria:
   - a categoria;
   - os indicados, só com 2 registros ou mais;
   - o suspense;
   - o vencedor;
4. o encerramento.

Com `aPartirDe = k`, a sequência começa na categoria k, sem a abertura nem os troféus.
`indiceAnterior` volta uma etapa pulando o suspense; no começo, fica em 0.

`rotuloDoAvanco` é o texto do botão de avançar na tela, como no protótipo:

- abertura: "Abrir a cortina";
- troféus: "Primeira categoria";
- categoria: "Mostrar indicados", ou "Revelar vencedor" quando a próxima etapa é o suspense;
- indicados: "Revelar vencedor";
- suspense: "Revelando…" (o botão fica desabilitado);
- vencedor: "Próxima categoria", ou "Encerrar" quando a próxima etapa é o encerramento;
- encerramento: `null`, sem botão de avançar.

- **Produces, em `controle.ts`:**

```ts
export type Comando = 'avancar' | 'voltar' | 'tela_cheia' | 'sair';
/** Quanto a etapa leva para entrar. Até lá, avançar não faz nada. */
export const DURACAO_ETAPA_MS: Record<Etapa['tipo'], number> = {
	abertura: 1200,
	trofeus: 2200,
	categoria: 1800,
	indicados: 1400,
	suspense: 3800,
	vencedor: 1600,
	encerramento: 1600
};
export const SUSPENSE_CALMO_MS = 800;
export function comandoDaTecla(e: { key: string; repeat: boolean }): Comando | null;
export type EstadoCerimonia = { indice: number; bloqueadoAte: number };
export function aplicarComando(
	seq: Etapa[],
	estado: EstadoCerimonia,
	comando: 'avancar' | 'voltar',
	agora: number,
	calmo: boolean
): EstadoCerimonia;
export function concluirSuspense(
	seq: Etapa[],
	estado: EstadoCerimonia,
	agora: number,
	calmo: boolean
): EstadoCerimonia;
```

- Teclas:
  - `ArrowRight`, espaço (`' '`) e `PageDown` avançam;
  - `ArrowLeft` e `PageUp` voltam;
  - `f` e `F` alternam a tela cheia;
  - `Escape` sai;
  - uma tecla com `repeat` dá `null`.
- Avançar:
  - com `agora` antes de `bloqueadoAte`, no suspense ou na última etapa, não muda nada;
  - senão, vai para a próxima etapa e bloqueia até `agora + DURACAO_ETAPA_MS[próxima]`. Com
    `calmo`, só até `agora`, menos no suspense, que dura `SUSPENSE_CALMO_MS`.
- O suspense termina sozinho, como no protótipo. A página agenda `concluirSuspense` para
  `bloqueadoAte`, e ela leva ao vencedor (bloqueado pela duração do vencedor, ou até `agora` com
  `calmo`). Fora do suspense, porque o apresentador voltou, ela não muda nada.
- Voltar nunca espera.
- Os tempos vêm do protótipo: a cortina fecha em 1,6 s (a troca leva 1,8 s), abre em 2,2 s, e o
  suspense dura 3,8 s, ou 0,8 s com movimento reduzido.

- **Produces, em `palco.ts`:**

```ts
export const PALCO = { largura: 1280, altura: 720 } as const;
export function ajustarPalco(
	largura: number,
	altura: number
): { escala: number; x: number; y: number };
export type LugarDoIndicado = {
	x: number;
	y: number;
	largura: number;
	altura: number;
	linha: 0 | 1;
};
export function arranjoDosIndicados(n: number): LugarDoIndicado[];
```

- `ajustarPalco`: a maior escala que cabe, e o palco centralizado, com faixas.
- `arranjoDosIndicados` dá o centro e o tamanho do card de cada indicado:
  - até 3: uma fileira, como no protótipo: cards de 200 × 250, centros a 248 px um do outro,
    centrada em x 640, com y 361;
  - de 4 a 6: duas fileiras, com `Math.ceil(n / 2)` em cima: cards de 128 × 160, centros a 220 px,
    cada fileira centrada em x 640, com y 300 e 480.

- **Produces, em `preparar.ts`:**

```ts
export async function prepararImagens(
	urls: string[],
	carregar: (url: string) => Promise<string | null>,
	aoProgredir: (feitas: number, total: number) => void,
	simultaneas = 4
): Promise<{ mapa: Map<string, string>; falhas: number }>;
```

- Nunca rejeita. Um erro ou `null` conta como falha.
- `aoProgredir` é chamada a cada imagem resolvida.
- Uma URL repetida baixa uma vez só.

- [ ] **Step 1: Escrever os testes** (`tests/unit/hall-cerimonia.test.ts`)

```ts
const cats = (...n: number[]) => n.map((registros) => ({ registros }));

describe('sequência', () => {
	it('abre, mostra os troféus do ano e percorre cada categoria', () => {
		expect(montarSequencia({ temTrofeus: true, categorias: cats(3, 1) })).toEqual([
			{ tipo: 'abertura' },
			{ tipo: 'trofeus' },
			{ tipo: 'categoria', indice: 0 },
			{ tipo: 'indicados', indice: 0 },
			{ tipo: 'suspense', indice: 0 },
			{ tipo: 'vencedor', indice: 0 },
			{ tipo: 'categoria', indice: 1 },
			{ tipo: 'suspense', indice: 1 },
			{ tipo: 'vencedor', indice: 1 },
			{ tipo: 'encerramento' }
		]);
	});
	it('ano sem troféu pula o palco dos troféus', () => {
		const seq = montarSequencia({ temTrofeus: false, categorias: cats(2) });
		expect(seq.some((e) => e.tipo === 'trofeus')).toBe(false);
	});
	it('categoria sem registros (ensaio) também pula os indicados', () => {
		expect(montarSequencia({ temTrofeus: false, categorias: cats(0) }).map((e) => e.tipo)).toEqual([
			'abertura',
			'categoria',
			'suspense',
			'vencedor',
			'encerramento'
		]);
	});
	it('começar por uma categoria pula a abertura e os troféus', () => {
		expect(montarSequencia({ temTrofeus: true, categorias: cats(3, 2), aPartirDe: 1 })).toEqual([
			{ tipo: 'categoria', indice: 1 },
			{ tipo: 'indicados', indice: 1 },
			{ tipo: 'suspense', indice: 1 },
			{ tipo: 'vencedor', indice: 1 },
			{ tipo: 'encerramento' }
		]);
	});
	it('voltar não repete o suspense', () => {
		const seq = montarSequencia({ temTrofeus: false, categorias: cats(3) });
		const vencedor = seq.findIndex((e) => e.tipo === 'vencedor');
		expect(seq[indiceAnterior(seq, vencedor)]).toEqual({ tipo: 'indicados', indice: 0 });
		expect(indiceAnterior(seq, 0)).toBe(0);
	});
	it('o botão de avançar diz o que vem a seguir', () => {
		const seq = montarSequencia({ temTrofeus: true, categorias: cats(3, 1) });
		expect(seq.map((_, i) => rotuloDoAvanco(seq, i))).toEqual([
			'Abrir a cortina',
			'Primeira categoria',
			'Mostrar indicados',
			'Revelar vencedor',
			'Revelando…',
			'Próxima categoria',
			'Revelar vencedor',
			'Revelando…',
			'Encerrar',
			null
		]);
	});
});

describe('controle', () => {
	it('tecla segurada não avança várias etapas', () => {
		expect(comandoDaTecla({ key: 'ArrowRight', repeat: true })).toBeNull();
		expect(comandoDaTecla({ key: 'ArrowRight', repeat: false })).toBe('avancar');
		expect(comandoDaTecla({ key: 'PageDown', repeat: false })).toBe('avancar');
		expect(comandoDaTecla({ key: ' ', repeat: false })).toBe('avancar');
		expect(comandoDaTecla({ key: 'PageUp', repeat: false })).toBe('voltar');
		expect(comandoDaTecla({ key: 'F', repeat: false })).toBe('tela_cheia');
		expect(comandoDaTecla({ key: 'Escape', repeat: false })).toBe('sair');
		expect(comandoDaTecla({ key: 'a', repeat: false })).toBeNull();
	});
	it('apertar durante o suspense não pula a revelação', () => {
		const seq = montarSequencia({ temTrofeus: false, categorias: cats(2, 2) });
		let e = { indice: 2, bloqueadoAte: 0 }; // indicados da categoria 0
		e = aplicarComando(seq, e, 'avancar', 1000, false);
		expect(seq[e.indice]).toEqual({ tipo: 'suspense', indice: 0 });
		expect(e.bloqueadoAte).toBe(4800);
		e = aplicarComando(seq, e, 'avancar', 1300, false);
		e = aplicarComando(seq, e, 'avancar', 5000, false);
		expect(seq[e.indice]).toEqual({ tipo: 'suspense', indice: 0 });
		e = concluirSuspense(seq, e, 4800, false);
		expect(e).toEqual({ indice: 4, bloqueadoAte: 6400 }); // vencedor da categoria 0
	});
	it('dois toques rápidos no vencedor trocam de categoria uma vez só', () => {
		const seq = montarSequencia({ temTrofeus: false, categorias: cats(2, 2) });
		let e = { indice: 4, bloqueadoAte: 0 }; // vencedor da categoria 0
		e = aplicarComando(seq, e, 'avancar', 1000, false);
		e = aplicarComando(seq, e, 'avancar', 1200, false);
		expect(seq[e.indice]).toEqual({ tipo: 'categoria', indice: 1 });
	});
	it('o suspense agendado não muda nada depois que o apresentador voltou', () => {
		const seq = montarSequencia({ temTrofeus: false, categorias: cats(2) });
		const e = { indice: 2, bloqueadoAte: 0 }; // indicados
		expect(concluirSuspense(seq, e, 9000, false)).toEqual(e);
	});
	it('com movimento reduzido, só o suspense espera, e por 0,8 s', () => {
		const seq = montarSequencia({ temTrofeus: false, categorias: cats(2, 2) });
		let e = aplicarComando(seq, { indice: 2, bloqueadoAte: 0 }, 'avancar', 1000, true);
		expect(e.bloqueadoAte).toBe(1800);
		e = concluirSuspense(seq, e, 1800, true);
		expect(e).toEqual({ indice: 4, bloqueadoAte: 1800 });
		e = aplicarComando(seq, e, 'avancar', 1800, true);
		expect(seq[e.indice]).toEqual({ tipo: 'categoria', indice: 1 });
	});
});

describe('palco', () => {
	it('o palco cabe em qualquer tela, com faixas nas outras proporções', () => {
		expect(ajustarPalco(1280, 720)).toEqual({ escala: 1, x: 0, y: 0 });
		expect(ajustarPalco(1920, 1080)).toEqual({ escala: 1.5, x: 0, y: 0 });
		expect(ajustarPalco(1024, 768)).toEqual({ escala: 0.8, x: 0, y: 96 });
		expect(ajustarPalco(1440, 900)).toEqual({ escala: 1.125, x: 0, y: 45 });
		expect(ajustarPalco(2560, 1080)).toEqual({ escala: 1.5, x: 320, y: 0 });
	});
	it('de 1 a 6 indicados cabem no palco, em uma ou duas fileiras', () => {
		expect(arranjoDosIndicados(1)).toEqual([
			{ x: 640, y: 361, largura: 200, altura: 250, linha: 0 }
		]);
		expect(arranjoDosIndicados(3).map((p) => p.x)).toEqual([392, 640, 888]);
		expect(arranjoDosIndicados(4).map((p) => p.linha)).toEqual([0, 0, 1, 1]);
		expect(arranjoDosIndicados(5).map((p) => p.linha)).toEqual([0, 0, 0, 1, 1]);
		for (let n = 1; n <= 6; n++) {
			for (const p of arranjoDosIndicados(n)) {
				expect(p.x - p.largura / 2).toBeGreaterThanOrEqual(0);
				expect(p.x + p.largura / 2).toBeLessThanOrEqual(1280);
				expect(p.y - p.altura / 2).toBeGreaterThanOrEqual(0);
				expect(p.y + p.altura / 2).toBeLessThanOrEqual(720);
			}
		}
	});
});

describe('preparo', () => {
	it('uma imagem que falha não trava o preparo', async () => {
		const progresso: number[] = [];
		const r = await prepararImagens(
			['/a', '/b', '/c', '/a'],
			async (u) => {
				if (u === '/b') throw new Error('rede');
				if (u === '/c') return null;
				return 'blob:a';
			},
			(feitas) => progresso.push(feitas)
		);
		expect(r.falhas).toBe(2);
		expect(r.mapa.get('/a')).toBe('blob:a');
		expect(progresso.at(-1)).toBe(3);
	});
	it('sem imagens, o preparo termina na hora', async () => {
		const r = await prepararImagens(
			[],
			async () => null,
			() => {}
		);
		expect(r).toEqual({ mapa: new Map(), falhas: 0 });
	});
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/hall-cerimonia.test.ts`
Expected: FAIL, porque os módulos ainda não existem.

- [ ] **Step 3: Implementar** os quatro módulos.

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run tests/unit/hall-cerimonia.test.ts && npm test 2>&1 | tail -4`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/hall/cerimonia tests/unit/hall-cerimonia.test.ts
git commit -m "feat(hall): sequência, controle e preparo da cerimônia"
```

---

### Task 13: Cerimônia: a página

**Files:**

- Create: `src/lib/hall/Retrato.svelte`, `src/lib/hall/cerimonia/Palco.svelte`,
  `src/lib/hall/cerimonia/CenaEtapa.svelte`
- Create: `src/routes/hall-da-fama/cerimonia/[ano]/+page.svelte`
- Test: `tests/e2e/10-hall-da-fama.spec.ts` (um caso novo)

**Interfaces:**

- **Consumes:**
  - os quatro módulos da Task 12;
  - `buscarEdicao`, `listarTrofeus` e `publicarEdicao` (Task 7);
  - `Trofeu` e `QuadroArte` (Task 8);
  - `nomeDoRegistro`, `juntarNomes` e `problemasDaEdicao` (Task 2);
  - `buscarFotoUrl` e `movimentoReduzido`.
- **Produces:**
  - **`Retrato.svelte`** (também usado pelos cards na Task 14): props
    `{ membros: { nome: string; foto: string | null }[]; tamanho: number }`.
    - A foto ou as iniciais, numa moldura dourada.
    - Num grupo, os rostos ficam lado a lado, sobrepostos, cada um com `tamanho * 0.7`.
  - **`Palco.svelte`:** props `{ aberta: boolean; calmo: boolean; children: Snippet }`.
    - O palco de 1280×720, posicionado com `transform: translate(x, y) scale(escala)` a partir de
      `ajustarPalco`, sobre o fundo preto.
    - De `Cerimonia.dc.html`:
      - a cortina com o filtro `veludo`;
      - o bandô com os drapeados e a franja (`SWAGS`);
      - as abraçadeiras e as luzes da beira do palco (`LUZES`);
      - o holofote que vaga sobre a cortina fechada (`vagar`);
      - a cortina abrindo e fechando (`abrirE`, `abrirD`, `fecharE` e `fecharD`).
  - **`CenaEtapa.svelte`:** props
    `{ etapa: Etapa; edicao: EdicaoApi; trofeus: TrofeuApi[]; imagens: Map<string, string>; calmo: boolean }`.
    Os textos e os tempos vêm do protótipo.
    - abertura: "Eagles Awards {ano}", com a cortina fechada.
    - troféus: os troféus do ano num palco atrás da cortina, com `Trofeu`, `QuadroArte` quando há
      arte, e os nomes (`surgir`).
    - categoria: "Categoria {n} de {total}" e o título (`entrar`).
    - indicados: o subtítulo "Os indicados são" e os cards (o `Retrato` e o nome) nos lugares de
      `arranjoDosIndicados`, um depois do outro (`entrar`, com o `flash`).
    - suspense:
      - o subtítulo "E o vencedor é…" (`piscar`) e a batida (`batida`);
      - o foco de luz passa pelos indicados e para em quem venceu. É uma camada com o furo de luz,
        movida por `transform`, com os quadros-chave montados por `element.animate()`. O protótipo
        anima `background-position`, e a regra é animar só `transform` e `opacity`;
      - no título direto, o palco fica vazio e o foco varre x 392, 888 e 640, sem mostrar quem
        venceu;
      - com movimento reduzido, só o subtítulo, sem o foco.
    - vencedor:
      - o card de quem venceu vai para o centro (640, 361), com 200 × 250 e escala 1,18; os outros
        ficam em escala 0,92 e esmaecem;
      - o nome grande embaixo (`surgir` e `ouroCorrendo`), os raios (`girarRaios`), o confete
        (`chuvaA` e `chuvaB`) e o `flash`;
      - sem vencedor definido: "Vencedor ainda não definido".
    - encerramento: "Fim da premiação" e "Eagles Awards {ano}", com a cortina fechada.
  - **A página `/hall-da-fama/cerimonia/[ano]`:**
    - **Carregar:** busca `buscarEdicao(ano)` e os troféus do ano em `listarTrofeus()`.
      - Um 403 mostra `Vazio` "Só líderes e conselheiros abrem a cerimônia." e o link "Voltar ao
        Hall".
      - Um 404 mostra "Premiação não encontrada".
    - **Preparo** (tela escura e simples):
      - "Eagles Awards {ano}" e o `BadgeStatus`: "Ensaio: rascunho" ou "Publicada";
      - `BarraProgresso` com o rótulo "Preparando as imagens" e `textoValor="{feitas} de {total}"`.
        As imagens vêm de `prepararImagens`: as `fotoUrl` dos membros e as artes dos troféus do
        ano, cada uma por `buscarFotoUrl`, com prazo de 15 s;
      - com falhas, o `Aviso` "{n} imagens não carregaram. Os retratos aparecem com as iniciais.";
      - "O que falta", com `problemasDaEdicao(…, 'publicar')`. É só informação e não impede o
        ensaio;
      - o `<select>` "Começar por": "Abertura" e o nome de cada categoria;
      - "Começar", habilitado quando o preparo termina. Monta a sequência e pede a tela cheia com
        `document.documentElement.requestFullscreen?.()`, ignorando a recusa.
    - **Apresentação:**
      - o `Palco` com a `CenaEtapa`;
      - `keydown` na `window` passa por `comandoDaTecla` e `aplicarComando`, com
        `agora = performance.now()` e `calmo = movimentoReduzido()`;
      - ao entrar no suspense, a página agenda `concluirSuspense` para `bloqueadoAte`;
      - a cortina fica fechada na abertura e no encerramento. Ao entrar numa categoria com a
        cortina aberta, ela fecha (`fecharE` e `fecharD`, 1,6 s) e reabre (`abrirE` e `abrirD`,
        2,2 s); vinda da abertura, só abre;
      - `tela_cheia` alterna a tela cheia; `sair` vai para `/hall-da-fama/premiacoes/{ano}`.
    - **Anúncio:** um `<p class="visualmente-oculto anuncio" aria-live="polite">` com o texto de
      cada etapa:
      - abertura: "Eagles Awards {ano}";
      - troféus: "Troféus de {ano}: {juntarNomes(nomes)}";
      - categoria: "Categoria: {nome}";
      - indicados: "Indicados: {juntarNomes(registros.map(nomeDoRegistro))}";
      - suspense: "E o vencedor é…";
      - vencedor: "Vencedor: {nomeDoRegistro(vencedor)}", ou "Vencedor ainda não definido";
      - encerramento: "Fim da premiação".
    - **Botões na tela**, no canto de baixo: "Voltar", o de avançar com o texto de
      `rotuloDoAvanco` (desabilitado no suspense), "Tela cheia" e "Sair".
      - Somem (`opacity`) depois de 3 s sem o mouse se mexer.
      - Voltam com o mouse ou com o foco.
    - **Encerramento de um rascunho:**
      - "Publicar resultados" abre `Confirmacao` com "Publicar resultados de {ano}?" e chama
        `publicarEdicao`;
      - deu certo: "Resultados publicados";
      - falhou: "Não deu para publicar agora. Confira a internet e tente de novo.", e o mesmo
        botão tenta de novo;
      - um 400 mostra os problemas.

- [ ] **Step 1: Escrever o teste (E2E 10)**

```ts
test('cerimônia: do começo ao fim pelo teclado e publicar', async ({ page }) => {
	const erros = monitorarErros(page);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.setViewportSize({ width: 1280, height: 720 });
	await entrarComo(page, 'ana@eagles.local');
	const ano = new Date().getFullYear();
	await page.goto(`/hall-da-fama/cerimonia/${ano}`, { waitUntil: 'networkidle' });
	await expect(page.getByRole('link', { name: 'Início' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Começar' }).click();
	const anuncio = page.locator('p.anuncio');
	const publicar = page.getByRole('button', { name: 'Publicar resultados' });
	const vistos = [(await anuncio.textContent())?.trim() ?? ''];
	for (let i = 0; i < 20 && !(await publicar.isVisible()); i++) {
		await page.keyboard.press('ArrowRight');
		// No suspense o aperto não faz nada; o vencedor vem sozinho em 0,8 s.
		await expect(anuncio).not.toHaveText(vistos.at(-1)!);
		vistos.push((await anuncio.textContent())?.trim() ?? '');
	}
	expect(vistos[0]).toBe(`Eagles Awards ${ano}`);
	expect(vistos).toContain(`Troféus de ${ano}: Vitória na gincana (E2E)`);
	expect(vistos).toContain('Indicados: João Vitor Cavalcanti e Pedro Antigo');
	expect(vistos).toContain('Vencedor: João Vitor Cavalcanti');
	expect(vistos).toContain('Vencedor: Dupla dinâmica');
	expect(vistos.some((t) => t.startsWith('Indicados: Dupla'))).toBe(false);
	await publicar.click();
	await page.getByRole('dialog').getByRole('button', { name: 'Publicar' }).click();
	await expect(page.getByText('Resultados publicados')).toBeVisible();
	erros.verificar();
});
```

- [ ] **Step 2: Rodar e ver falhar** (o E2E 10)
      Expected: FAIL no caso novo.

- [ ] **Step 3: Implementar** o `Retrato`, o `Palco`, a `CenaEtapa` e a página, portando de
      `Cerimonia.dc.html`.

- [ ] **Step 4: Rodar e ver passar** (o E2E 10 e `npm run check`)
      Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/hall src/routes/hall-da-fama/cerimonia tests/e2e/10-hall-da-fama.spec.ts
git commit -m "feat(hall): cerimônia de cortina do Eagles Awards"
```

---

### Task 14: Resultados em cards e o selo no cartão

**Files:**

- Create: `src/lib/hall/CardsResultados.svelte`
- Modify: `src/routes/hall-da-fama/+page.svelte` (aba Eagles Awards),
  `src/lib/cadastro/CartaoEagles.svelte`, `src/routes/perfil/+page.svelte`
- Test: `tests/e2e/10-hall-da-fama.spec.ts` (um caso novo)

**Interfaces:**

- **Consumes:**
  - `anosPublicados` e `buscarResultado` (Task 7);
  - `Retrato` (Task 13);
  - `nomeDoRegistro` e `ehTituloDireto` (Task 2);
  - `Perfil.premio` (Task 6).
- **Produces:**
  - **`CardsResultados.svelte`:** props `{ edicao: EdicaoApi; imagens: Map<string, string> }`. É o
    porte de `ResultadosCards.dc.html`.
    - A faixa "Eagles Awards {ano}".
    - Os cards em duas colunas, distribuídos em sequência (`distribuir`). Quando sobra um, o
      último fica centralizado: `grid-column: 1 / -1; justify-self: center; width: calc(50% - 6px)`.
    - Cada card é um `li` com um `button aria-pressed` que vira (`transform-style: preserve-3d`,
      0,7 s).
    - A frente do card:
      - a luz dourada correndo na borda (`ouroCorrendo`) e a varredura (`varrer`);
      - a categoria;
      - a coroa de louros (hastes e folhas de `ponto` e `folha`, nos ângulos de 110 a 218) em
        volta do `Retrato` do vencedor;
      - o nome, por `nomeDoRegistro`.
    - O verso do card:
      - os registros, com uma estrela no vencedor e o texto ", vencedor" em `.visualmente-oculto`;
      - quando há um registro só: "Nesta categoria só o vencedor foi registrado.".
    - O `aria-label` do botão é "{categoria}: {vencedor}". Com 2 registros ou mais, acrescenta "
      Toque para ver os indicados.".
  - **A aba Eagles Awards:**
    - busca `anosPublicados()`;
    - o `<select>` "Ano" mostra do mais recente ao mais antigo, ligado ao `?ano=`;
    - busca `buscarResultado(ano)` e carrega as fotos com `buscarFotoUrl`;
    - mostra `CardsResultados` e, para quem gerencia, o link "Gerenciar premiações".
  - **`CartaoEagles.svelte`:** prop `premio?: { categoria: string; ano: number } | null`, com
    padrão `null`.
    - Mostra o selo dourado na fileira `.selos`: `<span class="selo selo-premio">`, com uma estrela
      e "{categoria} {ano}".
    - A fileira aparece também quando só há o prêmio.
    - Com `premio` nulo, nada muda. O cadastro pelo link continua igual.
  - **O Perfil:** passa `premio={perfil.premio ?? null}`.

- [ ] **Step 1: Escrever o teste (E2E 10)**

```ts
test('resultados: o membro vê os cards, vira um e vê o selo no Perfil', async ({ page }) => {
	const erros = monitorarErros(page);
	await page.setViewportSize({ width: 360, height: 780 });
	await entrarComo(page, 'joao@eagles.local');
	const ano = new Date().getFullYear();
	await page.goto('/hall-da-fama?aba=premios', { waitUntil: 'networkidle' });
	await expect(page.getByText(`Eagles Awards ${ano}`)).toBeVisible();
	const card = page.getByRole('button', { name: /^Mais animado: João Vitor Cavalcanti/ });
	await card.click();
	await expect(card).toHaveAttribute('aria-pressed', 'true');
	await expect(card).toContainText('Pedro Antigo');
	await expect(page.getByRole('button', { name: /^Melhor dupla: Dupla dinâmica/ })).toBeVisible();
	await verificarSemOverflow(page, 'cards-360');
	await page.goto('/perfil', { waitUntil: 'networkidle' });
	await expect(page.locator('.selo-premio')).toContainText(`Mais animado ${ano}`);
	erros.verificar();
});
```

- [ ] **Step 2: Rodar e ver falhar** (o E2E 10)
      Expected: FAIL no caso novo.

- [ ] **Step 3: Implementar** os cards, a aba e o selo.

- [ ] **Step 4: Rodar e ver passar** (o E2E 10, o E2E 04 do cadastro pelo link, que usa o
      `CartaoEagles`, e `npm run check`)
      Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/hall/CardsResultados.svelte src/routes/hall-da-fama src/lib/cadastro/CartaoEagles.svelte src/routes/perfil tests/e2e/10-hall-da-fama.spec.ts
git commit -m "feat(hall): resultados em cards e selo do prêmio no cartão"
```

---

### Task 15: Verificação final e documentos

**Files:**

- Modify: `docs/07-roadmap-proximas-ondas.md`: uma seção nova "Hall da Fama
  (`0034_hall_da_fama.sql`)" depois de "Financeiro com painel"
- Modify: `docs/00-descoberta-e-arquitetura.md`: `hall.view` e `hall.manage` no bloco da seção 11.1

- [ ] **Step 1: Checagens**

Run:
`npm run format:check && npm run check && npm test 2>&1 | tail -4 && npm run build && npm run build:api && node deploy/peso-inicial.mjs`
Expected: tudo passa, e o peso fica abaixo de 100 KB.

- [ ] **Step 2: E2E inteira**

Run:
`CI=1 PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/s/408568641850/scratchpad/pw npx playwright test --trace off --reporter=line`
Expected: todos os arquivos passam, do 01 ao 10.

- [ ] **Step 3: Capturas e conferência visual**

As capturas usam um script Playwright no scratchpad, que entra como `ana@eagles.local` e salva com
`deviceScaleFactor: 1`. Abra e olhe cada uma.

- `/hall-da-fama` em 360, 390 e 1440 px, nos temas claro e escuro:
  - Troféus, na visão Geral;
  - Troféus, na visão Detalhe;
  - Eagles Awards (os cards).
- A cerimônia em 1280×720 e 1920×1080, com e sem movimento reduzido, nas etapas abertura,
  indicados, suspense e vencedor.

Expected:

- nada cortado nem estourando;
- as cenas escuras nos dois temas, com a profundidade e a luz dos protótipos;
- os textos legíveis;
- a cerimônia centralizada, com faixas pretas fora do 16:9.

- [ ] **Step 4: Documentos**
  - No roadmap, explique:
    - o que é o Hall (estante e Eagles Awards);
    - as permissões e quem as recebe;
    - o segredo dos resultados;
    - a cerimônia (preparo, teclas e ensaio);
    - o selo;
    - os limites (8 fotos, 6 registros e 4 pessoas por registro).
  - Na arquitetura, acrescente a linha `hall.view hall.manage` ao bloco da seção 11.1.

- [ ] **Step 5: Commit e push**

```bash
git add docs/07-roadmap-proximas-ondas.md docs/00-descoberta-e-arquitetura.md
git commit -m "docs: Hall da Fama no roadmap e na arquitetura"
git push -u origin claude/cool-rubin-tzyvq1
```
