# Roteiro do Eagles App: o que foi entregue e o que pode vir

> **Baseline atual:** 28/12/2026 (`7316f97`) — **170** arquivos de rota da API (`src/routes/api/**/+server.ts`), **51** telas SPA (`src/routes/**/+page.svelte`), **56** migrações SQL (`0000`–`0055`), **73** tabelas no schema e **245** suítes de testes automatizados (**91** de integração com PGlite + **154** de unidade, **3.984** testes), além de **37** arquivos de testes de ponta a ponta (Playwright, **215** testes). JS inicial do Início: **98,7 KB** comprimido (limite de 100 KB, RNF-03).
>
> Baselines anteriores: 26/12/2026 (`ff9d183`, antes do pacote do sinal fraco) — 170 rotas, 51 telas, 56 migrações, 73 tabelas, 238 suítes, 3.820 testes, 36 arquivos E2E (183 testes), JS inicial de 97,0 KB; 25/12/2026 (`519f6cc`, antes da correção dos defeitos da auditoria) — 170 rotas, 51 telas, 56 migrações, 73 tabelas, 228 suítes, 3.742 testes, 35 arquivos E2E (159 testes), JS inicial de 98,9 KB; 25/12/2026 (`92ba15f`, antes do tour guiado por papel) — 170 rotas, 51 telas, 56 migrações, 73 tabelas, 221 suítes, 3.645 testes, 34 arquivos E2E (154 testes), JS inicial de 98,3 KB; 24/12/2026 (`a6a5ff1`, antes do Draft repaginado, do Hall dos Líderes e da tela nova de aniversariantes) — 168 rotas, 51 telas, 55 migrações, 71 tabelas, 213 suítes, 3.514 testes, 31 arquivos E2E (146 testes), JS inicial de 97,8 KB; 24/12/2026 (`473a34d`, antes da foto enquadrada, da voz e dos emblemas) — 160 rotas, 47 telas, 53 migrações, 69 tabelas, 198 suítes, 3.170 testes, 29 arquivos E2E (136 testes), JS inicial de 97,4 KB; 24/12/2026 (`3e4cd83`, antes dos feriados e do acompanhamento) — 160 rotas, 52 migrações, 69 tabelas, 195 suítes, 3.062 testes, 27 arquivos E2E (130 testes), JS inicial de 99,8 KB; 24/12/2026 (`5d29068`, antes do Asa agindo no app) — 160 rotas, 52 migrações, 69 tabelas, 190 suítes, 2.560 testes, 26 arquivos E2E (127 testes), JS inicial de 99,5 KB; 24/12/2026 (`1aebe8e`, antes do Asa) — 160 rotas, 52 migrações, 69 tabelas, 189 suítes, 2.529 testes, 26 arquivos E2E (127 testes), JS inicial de 99,4 KB; 23/12/2026 (`931a9fc`, antes do assistente em todas as telas) — 158 rotas, 52 migrações, 69 tabelas, 172 suítes, 1.973 testes, 25 arquivos E2E (119 testes), JS inicial de 98,4 KB; 23/12/2026 (`6461cf8`, antes do cadastro que a pessoa termina) — 158 rotas, 52 migrações, 69 tabelas, 165 suítes, 1.896 testes, 24 arquivos E2E (113 testes), JS inicial de 98,1 KB; 23/12/2026 (`07a7bc9`, antes das telas de quem lidera) — 158 rotas, 52 migrações, 69 tabelas, 164 suítes, 1.878 testes, 23 arquivos E2E (107 testes), JS inicial de 98,1 KB; 23/12/2026 (`401659b`, antes da vontade de voltar) — 157 rotas, 51 migrações, 68 tabelas, 158 suítes, 1.819 testes, 22 arquivos E2E (104 testes), JS inicial de 97,7 KB; 22/12/2026 (`fe91632`, antes da primeira semana) — 156 rotas, 50 migrações, 151 suítes, 1.713 testes, 21 arquivos E2E (100 testes), JS inicial de 96,5 KB; 22/12/2026 (`07eedc0`, antes do pacote ninguém esquece) — 155 rotas, 49 migrações, 147 suítes, 1.581 testes, 20 arquivos E2E (94 testes), JS inicial de 94,1 KB; 22/12/2026 (`361dbdd`, antes do convite à resposta) — 142 suítes, 1.460 testes, 19 arquivos E2E (87 testes), JS inicial de 91,7 KB; 22/12/2026 (`89e8449`, antes das fotos sem localização) — 48 migrações, 139 suítes, 1.399 testes, 19 arquivos E2E (86 testes); 22/12/2026 (`a5fbe50`, antes dos pedidos de acesso) — 153 rotas, 135 suítes, 1.356 testes, 18 arquivos E2E (83 testes); 22/12/2026 (`48d7891`, antes das bibliotecas) — 134 suítes, 1.347 testes; 16/12/2026 (`ac3c3b3`) — 151 rotas, 47 telas, 45 migrações, 66 tabelas, 130 suítes, 1.310 testes, 18 arquivos E2E (69 testes); 14/12/2026 (`06619dd`) — 150 rotas, 47 telas, 42 migrações, 66 tabelas, 128 suítes, 1.275 testes, 17 arquivos E2E (61 testes); Onda 4 (30/11/2026) — 89 rotas, 29 telas, 18 migrações, 52 tabelas, 46 suítes, 511 testes; Onda 3 (`0b0afbb`) — 85 rotas, 17 migrações, 49 tabelas, 43 suítes; Onda 2 (`1906502`) — 78 rotas, 16 migrações, 45 tabelas, 41 suítes.

Este documento tem três partes:

- **O que já foi entregue**, com as decisões de cada etapa: §1 a §3.
- **O que falta para operar e publicar:** §4 e §5.
- **Possíveis incrementos e upgrades:** §6. São propostas, nenhuma decidida.

---

## 1. O que já está entregue

### Base (M01–M11 · Ciclos 1–4) + Módulo de Perfis e Draft (`b0c4402`)

- **M01 — Fundação:** autenticação por convite + Argon2id, sessão revogável em banco com JWT, bloqueio progressivo, rate limit pré-hash, PWA, última cópia do Início, do perfil e dos aparelhos conectados no aparelho (IndexedDB, apagada ao sair) e prévia OG para WhatsApp.
- **M02 — Pessoas e Draft:** cadastro progressivo, `/perfil`, ficha `/pessoas/[id]`, caminhada (`visitante` → `recorrente` → `membro`), proteção mínima de 16 anos + cadastro restrito para menores de 16–17 anos (ADR 0003), perfil de atributos em 4 eixos (**Físico**, **Bíblico**, **Mental**, **Coordenação Motora** de 0–10 + medidas opcionais) e `/draft` com radar comparativo e balanceamento de times (refeito em 25/12/2026, §1, "Draft, Hall dos Líderes e Aniversariantes").
- **M03 — RBAC:** ponto único em `src/lib/server/policy/policy.ts`, papéis com escopo `global` / `group` / `self`, Master invisível e até 2 líderes com mandato de 2 anos (`/lideranca`).
- **M04 — Subgrupos:** criação, edição, arquivamento/reativação, transferência individual e em lote com histórico imutável (`group_member_history`).
- **M05 — Eventos e PGs:** tipo padrão **PG (Pequeno Grupo)**, tipos configuráveis, criação/edição/cancelamento preservando respostas, opções de RSVP configuráveis e compartilhamento.
- **M06 — Presença e Frequência:** histórico append-only de RSVP (`rsvp_history`), chamada completa em PGs e encontros de subgrupo, `/frequencia` e resumo na ficha da pessoa.
- **M07–M11:** responsabilidades e escalas, comunicação com modelos WhatsApp e janela de silêncio (`22h–7h`), livro-caixa financeiro imutável em centavos com estorno único, assistente de IA determinístico sob feature flag e auditoria imutável (`audit_log`).

### Onda 1 (`4fa0cbf`)

- **Dashboards específicos por papel (`/inicio` / `GET /api/inicio`):** visão adaptada para Líder, Conselheiro, Membro e Visitante/Recorrente.
- **Motor de notificações (`0014_notificacoes.sql`):** scheduler horário para lembretes de eventos próximos e escalas pendentes, suporte a inscrições Web Push, sino com contador na moldura, `/notificacoes` e preferências do usuário.
- **UI de check-in por QR Code (`/eventos/[id]`):** gerador QR ISO/IEC 18004 sem dependências externas (`src/lib/eventos/qrcode.ts`) e interface completa para uso quando habilitado pela feature flag.

### Onda 2 (`1906502`)

- **Uploads seguros e anexos (`0015_arquivos_anexos.sql`):** tabelas `file_asset` e `event_attachment` com validação por magic bytes e limite de 3 MB; foto de perfil em `/perfil`, anexos em `/eventos/[id]` e comprovantes reais em `/financeiro`.
- **Filtros completos e exportação no financeiro (`/financeiro`):** filtros combináveis (`de`, `ate` inclusivo, `tipo`, `categoriaId`, `responsavelId`, `eventoId`, `grupoId`) em `/api/financeiro/movimentacoes` e exportação CSV respeitando os filtros em `/api/financeiro/exportar`.
- **Algoritmos avançados de subgrupos e escalas (`/assistente` e `/responsabilidades`):** divisão de subgrupos considerando agrupamento de família/casal, equilíbrio por faixa etária e frequência (com pseudonimização de menores); geração de escalas ponderando RSVP e histórico de presença de 90 dias, além de sugestão dos top 3 substitutos em `/api/escalas/[id]/substitutos`.

### Onda 3 (`0016_onda3_cadastro_consentimento.sql`)

- **Estágios da jornada configuráveis (`/admin` → Jornada, `/api/jornada/estagios`):** tabela `journey_stage` (ordem, cor, papel base `visitante`/`membro`, "só líderes", arquivamento). A `CHECK` rígida de `person_profile.status` virou gatilho que aceita os estágios de sistema, os valores legados (`conselheiro`/`lider`) e os estágios da equipe. Os três originais são `is_system` (chave e papel base imutáveis). Estágio que dá acesso de membro é sempre "só líderes"; estágio com pessoas não é arquivado nem troca o papel base.
- **Campos personalizados e obrigatoriedade (`/admin` → Cadastro, `/api/cadastro/*`, `/api/pessoas/[id]/campos`):** `custom_field_def`/`custom_field_value` (texto, número, seleção, sim/não, data) e campos padrão obrigatórios em `setting` (`cadastro.campos_obrigatorios`). Tudo bloqueado com a flag `campos_personalizados` desligada (agora listada em `/admin`). A obrigatoriedade barra só o autoatendimento (`/perfil`); para quem cadastra outra pessoa vira **pendência** visível na ficha (cadastro progressivo). Alterações auditadas sem o conteúdo.
- **Consentimento parental LGPD (`/api/pessoas/[id]/consentimentos`, seção na ficha e no `/perfil`):** tabela `consent` append-only (gatilhos recusam UPDATE/DELETE direto; a cascata de exclusão da pessoa continua possível), com responsável identificado e termo assinado como evidência (`file_asset` de escopo `consentimento`, protegido contra remoção). `dados_cadastrais` libera o cadastro completo do menor; foto exige também `foto` (RN-31). **Revogar remove os dados na mesma transação (RN-34):** contato, família, observações, foto (arquivos), atributos e campos extras — e, para menor, a conta de acesso e os convites abertos. RN-35: o consentimento parental deixa de valer aos 18 anos e a tela pede recoleta. `uso_ia` controlava a entrada de menores na IA e `compartilhamento_externo` o nome do menor em textos de WhatsApp; desde 10/12/2026 só existem `dados_cadastrais` e `foto` (ver "Cadastro com foto, senha nova e dois consentimentos"). Adulto que envia a própria foto registra o consentimento `foto` como titular (RNF-09) e pode revogá-lo.
- **Anúncios por papel RBAC (`audience_scope = 'role'`, `target_role_key`):** só quem cria avisos globais direciona por papel; o aviso é visto e notificado apenas a quem tem o papel (além do autor e da liderança) — nem conselheiros com criação global leem aviso só de líderes. Regra única em `src/lib/server/comunicacao/publico.ts`, usada no feed, no `/inicio` e nas notificações. O Master não é público-alvo.
- **"Minha frequência" no `/perfil`:** componente `ResumoFrequencia` (o mesmo da ficha) sobre `GET /api/frequencia/pessoa/[id]` com RBAC `self`.

### Onda 4 (`0017_onda4_series_tarefas_aprovacao.sql`)

- **Eventos e PGs recorrentes (`/eventos/novo`, `/eventos/[id]`):** séries semanais, quinzenais ou mensais (`event_series` + `event.series_id`/`series_index`). Cada ocorrência é um evento comum — chamada, RSVP, escalas e anexos não mudaram. As ocorrências são materializadas numa janela de 90 dias (ou até a data final, no máximo 2 anos) e a manutenção da API estende as séries sem fim a cada 6 h; o índice único `(series_id, series_index)` impede duplicata. Editar ou cancelar oferece **"só este"** ou **"este e os próximos"**; o passado e os RSVPs dele ficam intactos, e cancelar "desta em diante" encerra a série. Mensal no dia 31 cai no último dia dos meses curtos.
- **Tarefas de ata (`/tarefas`, `/api/tarefas`):** tabela `tarefa` (responsável, prazo, status aberta/concluída/cancelada, origem ata/manual, vínculo com encontro e subgrupo). No `/assistente`, o resumo de ata agora vira tarefas de verdade, revisadas antes de criar (responsável sugerido pelo nome). Gerencia quem tem `responsibility.manage` no PG da tarefa; o responsável só marca concluída/reaberta. Aviso ao receber a tarefa e lembrete quando o prazo é hoje ou amanhã.
- **Aprovação de despesas em etapas (`/financeiro`, `/api/financeiro/aprovacoes`):** com a flag `aprovacao_despesas`, o fluxo é **membro pede → conselheiro revisa → liderança aprova**, cada etapa a partir de um valor configurável (`setting` `financeiro.etapas_aprovacao`). O plano de etapas é congelado na despesa (`approval_levels`); as decisões intermediárias ficam em `finance_approval` (append-only) e o livro-caixa imutável só muda na decisão final — a mesma transição que o gatilho da 0005 já permitia. Permissões novas: `finance.request` (membro pede reembolso, no próprio nome e subgrupo, com comprovante) e `finance.review` (conselheiro revisa no próprio PG). Ninguém decide a própria despesa; a liderança pode concluir as etapas restantes de uma vez. Quem pediu é avisado da decisão.
- **Perguntas abertas ao assistente:** a pergunta avulsa da Onda 4 virou o chat do Assistente (ver "Chat com IA no Assistente" abaixo). Continuam valendo o RBAC por tópico, a pseudonimização, a resposta determinística quando não há provedor e o log só com os tópicos.
- **Chamada rápida (`/eventos/[id]`):** busca instantânea pelo nome (sem acento), filtro por subgrupo e busca na equipe toda para marcar quem veio de outro PG (só nome e subgrupo, sem contato).
- **Correção da Onda 3:** frequência, chamada e o painel do `/inicio` passam a contar como membro também os estágios criados pela liderança que dão acesso de membro.

### Contas, agenda, integrações e privacidade (30/11 a 05/12/2026, `0018` a `0029`)

Entregas que não estavam registradas neste roteiro. Incluídas em 22/12/2026, a partir do histórico do código.

- **Cadastro pelo link (`0019_cadastro_por_link.sql`):** um link da equipe leva a uma ficha em etapas, que cai numa fila de revisão antes de virar pessoa. Decisões e regras em `docs/08-cadastro-pelo-link.md`.
- **Agenda e público do evento (`0020_publico_evento.sql`):** `/eventos` em Lista, Mês e Semana. Cada evento vale para todos, para alguns subgrupos ou para pessoas escolhidas (`event.audience_scope` e `event_audience`).
- **Navegação:** cor por módulo, menu recolhível no desktop, grade de módulos no celular, contadores de pendência, visitados há pouco e a busca rápida (`Ctrl+K`).
- **Contas de acesso (`0021_suporte_contas.sql`, `/admin` → Contas):** quem tem `account.manage` cria uma senha provisória ou um link de nova senha (os dois valem 24 horas), desbloqueia, desconecta aparelhos, desativa e reativa a conta. A senha provisória tem de ser trocada no primeiro acesso, e o servidor bloqueia o resto até lá. A própria pessoa troca a senha em `/conta/senha`.
- **Remover, restaurar e excluir pessoas (`0023_anonimizacao_pessoa.sql`, `0028_auditoria_sem_nome.sql`):** remover tem volta. Ao cadastrar alguém que já tinha sido removido, o app oferece restaurar, ou restaurar e juntar os dados. A exclusão permanente e a anonimização são só do Master: o nome sai dos registros, inclusive da auditoria, e o livro-caixa e a trilha continuam. Texto escrito à mão (motivos, avisos, tarefas) não muda.
- **Poderes do Master:** retirar uma liderança e mudar as permissões do papel de Líder.
- **Apelido (`0022_apelido_pessoa.sql`):** nome de exibição da pessoa.
- **Integrações (`0024_integracoes_canais.sql`, `/admin` → Integrações, só o Master):** provedores de IA, envio direto pelo WhatsApp e alertas no aparelho (Web Push). As credenciais ficam criptografadas (AES-256-GCM), o registro de entrega guarda o destino mascarado, sem o texto, e cada pessoa escolhe os canais que quer receber.
- **Aniversariantes (`0025_notificacao_aniversario.sql`, `/aniversariantes`):** no calendário e em tela própria (refeita em 25/12/2026), com aviso no dia. Idade e contato aparecem só para quem vê dados sensíveis.
- **Fila de envio (`0026_fila_envio.sql`, `0027_notificacao_apagada.sql`):** alertas e mensagens passam por uma fila no banco, com novas tentativas em 1, 5 e 30 minutos e validade de 48 horas. Notificação apagada não é criada de novo.
- **Privacidade:** menor não muda a própria data de nascimento; o comprovante só abre para quem pode ver o lançamento; pedidos de acesso e nomes de fichas descartadas são apagados depois de 90 dias.
- **Outros:** categorias iniciais do financeiro (`0029_categorias_iniciais.sql`); foto de perfil comprimida em WebP e mostrada em mais telas; o endereço da API responde só `/api` e manda o resto para o app; cenário Arena no cadastro, cartão de jogador no perfil e três conquistas (primeiros passos, presença e ficha do Draft), que aparecem uma vez por pessoa em cada aparelho. Os desenhos estão em `docs/superpowers/specs/`.

### Financeiro com painel (`0030_financeiro_painel.sql` a `0033_minimo_vale_por_mes.sql`)

- **Painel no `/financeiro`:** o saldo em destaque, com o valor de cada conta (Conta e Espécie já vêm criadas), e cartões que abrem telas próprias: contribuições do mês, o último evento com o resultado, os lançamentos do mês e as aprovações pendentes. O membro não vê o saldo da equipe (RN-24): vê a própria contribuição e os próprios lançamentos.
- **RF-08.7 — mensalidade do conselho com controle de quem está em dia (`/financeiro/contribuicoes`):** a lista de contribuintes começa com líderes e conselheiros, e a liderança inclui, tira e muda o início de cada um. O valor é livre, com mínimo opcional por papel; um mínimo novo vale a partir do mês em que foi definido, e os meses passados continuam medidos pelo mínimo que valia neles (`from_month`/`until_month`). Cada pessoa aparece com a situação do mês (Pago, Parcial, Falta) e os meses atrasados; a vista do ano mostra pessoa × 12 meses. Pagamento abaixo do mínimo é registrado e deixa o mês parcial; o mês atual só vira atraso quando acaba. O lançamento guarda o mês de referência (`reference_month`).
- **Saldo inicial e "entre contas" (`/financeiro/ajustes`, `/api/financeiro/saldo-inicial`, `/api/financeiro/transferencias`):** o saldo de abertura de cada conta e o depósito ou saque entre contas (par ligado por `transfer_id`) entram no saldo, mas ficam fora de arrecadado e despesas (categorias de sistema). Contas podem ser criadas, renomeadas e desativadas.
- **Lançamento rápido:** o botão [+] abre a mesma folha em todas as telas do financeiro. A forma de pagamento escolhe a conta, a contribuição pode cobrir vários meses e a venda de um evento entra em Pix e em dinheiro no mesmo formulário. A descrição é opcional; em branco, o app escreve uma.
- **Reembolso pedido por membro:** chega sem conta e, na aprovação final, sai da conta da forma de pagamento; com mais de uma conta possível, quem aprova escolhe. O gatilho do livro-caixa só deixa a conta passar de vazia a preenchida, ao confirmar.
- **Telas próprias:** `/financeiro/lancamentos` (mês a mês, por dia, com estorno, comprovante e o resumo do mês para o WhatsApp, só para quem vê tudo), `/financeiro/aprovacoes`, `/financeiro/eventos` e `/financeiro/eventos/[id]` (o que entrou, o que saiu e o resultado) e `/financeiro/ajustes` (saldo inicial, contas, contribuição mensal, categorias e etapas da aprovação).

### Hall da Fama (`0034_hall_da_fama.sql` a `0047_trofeus_visual_ano.sql`)

- **O que é (`/hall-da-fama`):** item "Hall da Fama" no menu, depois de Aniversariantes, com três abas. **Troféus** é a estante da equipe: na visão Geral, uma prateleira por ano que tem troféu, a mais recente no topo; na visão Detalhe, um troféu por vez num pedestal com holofote, com o evento, o texto sobre a conquista, as fotos em tela cheia e a arte do evento num quadro dourado. **Eagles Awards** mostra os destaques do último PG do ano em cards, ano a ano. **Líderes**, desde 25/12/2026, é o mural de quem já liderou a equipe (entrega no fim desta parte). A estante, a cerimônia, os cards e o mural são cenas escuras nos dois temas.
- **Permissões:** `hall.view` ("Ver o Hall da Fama") vai para líder, conselheiro e membro; `hall.manage` ("Gerenciar troféus e o Eagles Awards"), para líder e conselheiro. O visitante não vê o Hall e o Master tem tudo. Papéis personalizados não recebem as permissões sozinhos: a liderança acrescenta em Administração.
- **Cadastro de troféu (`/hall-da-fama/trofeus/novo`, `hall.manage`):** nome, ano (sem ano futuro), evento da agenda ou digitado (para os antigos), o desenho com prévia ("Genérico", com forma, emblema e metal, ou um "Modelo exclusivo" da equipe, descrito abaixo), a arte do evento (o quadro acompanha o formato: em pé, quadrado ou deitado), o texto e as fotos. Apagar pede confirmação e leva a arte e as fotos junto.
- **Cadastro do Eagles Awards (`/hall-da-fama/premiacoes`, `hall.manage`):** uma premiação por ano, em rascunho até ser publicada; começa vazia ou com as categorias do ano anterior. Cada registro de uma categoria é uma pessoa do app, um nome digitado ou um grupo, com um ou mais vencedores por categoria (empate, desde `0042_awards_multiplos_vencedores.sql`); a categoria com um registro só é título direto, sem indicados. Com dois ou mais registros, cada categoria escolhe como é revelada na cerimônia: **Com indicados** (padrão) ou **Direto**, que vai do título ao suspense e ao vencedor sem mostrar os indicados no telão; nos cards, os indicados continuam no verso nos dois casos. A cópia do ano anterior leva essa escolha. Publicar exige vencedor em todas as categorias, pede confirmação e pode ser desfeito (volta a rascunho). Anos passados entram pelo mesmo cadastro e são publicados sem cerimônia. A premiação só é apagada em rascunho. Salvar, publicar, voltar para rascunho e apagar levam a revisão que a pessoa viu: se outra pessoa gravou depois, a API recusa (409) e pede para recarregar, em vez de agir sobre um conteúdo que ela não viu.
- **Segredo dos resultados:** para quem só tem `hall.view`, a API devolve apenas premiações publicadas; nenhum rascunho sai do servidor para essa pessoa (nem categorias, nem indicados). Na aba Eagles Awards, rascunho não aparece nem para quem gerencia. O service worker não guarda nada de `/api/hall/premiacoes`, para o rascunho com os vencedores não ficar no aparelho de quem gerencia depois que ele sai.
- **Cerimônia (`/hall-da-fama/cerimonia/[ano]`, `hall.manage`):** página própria em tela cheia, sem o menu, aberta pelo cadastro ("Abrir cerimônia"). Funciona em rascunho, como **ensaio** (mostra o que falta sem impedir), e depois de publicada, para reapresentar.
  - **Preparo:** antes de começar, a página baixa os dados, todas as imagens (inclusive as fotos dos troféus), os áudios da equipe e os modelos 3D dos troféus exclusivos, mostra o progresso e só libera "Começar" no fim; daí em diante, só usam a rede "Publicar resultados", o que for salvo no Estúdio 3D e a nova tentativa de um modelo 3D que não chegou. Cada arquivo tem prazo (15 s para imagem e modelo 3D, 45 s para áudio), para uma rede lenta não travar o começo. O que não chega, por prazo ou queda da rede, não impede de começar: a tela diz quantas imagens e quantos áudios faltaram, e a apresentação segue com as iniciais no lugar do retrato, o troféu sem a imagem (ou desenhado, se faltar o modelo 3D) e os efeitos sonoros prontos. "Começar por" retoma de qualquer categoria, se a apresentação parar no meio.
  - **Sequência:** abertura com a cortina, a introdução (se ligada), os troféus do ano, "Categorias da noite" (se ligada: entram uma por uma, com a águia de cada) e, em cada categoria, os indicados (menos nas categorias "Direto"), que entram um a um com um som de carta, o suspense com o foco de luz e o vencedor com confete e raios; no fim, o encerramento e os créditos (se ligados).
  - **A águia dos Eagles:** o brasão (a cabeça da águia) bordado em ouro no meio do bandô; na abertura, a águia mergulha de trás do bandô antes do título; em cada categoria, o brasão abre as asas sobre o nome; no vencedor, a águia chega com as estrelas e pousa no canto do card, com penas caindo junto do confete; no encerramento, ela volta mergulhando e pousa com os louros. As artes são as do cadastro e entram no preparo, junto das fotos. Na última etapa (os créditos, quando ligados), "Publicar resultados" se a premiação ainda for rascunho.
  - **Teclas:** seta para a direita, espaço e Page Down avançam (o passador de slides manda uma delas); seta para a esquerda e Page Up voltam; F entra e sai da tela cheia; G abre o roteiro, C o Estúdio 3D, H esconde e mostra a barra de controles, M pausa e retoma a trilha e 0 para o efeito que está tocando; Esc (ou o botão "Sair") volta ao preparo, com "Começar por" na categoria em que parou, sem abrir o cadastro com os vencedores. Enquanto uma etapa entra, avançar não faz nada, para o toque duplo do passador não pular etapa; com movimento reduzido, a espera é de 0,6 s, e de 1,6 s no vencedor. A espera conta de quando a etapa aparece na tela, e o toque vale pela hora em que foi dado: se montar um troféu em 3D travar a tela, os toques desse intervalo não avançam.
  - Desenhada em 1280×720 e ajustada a qualquer tela, com faixas pretas fora do 16:9. Com movimento reduzido, as etapas entram sem animação.
  - **Retratos no telão:** a foto de perfil de quem tem, inclusive de menores: o app é só da equipe, e a liderança decidiu que o telão mostra as mesmas fotos do cadastro. Vale a regra de sempre: a foto aparece se quem abre a cerimônia pode vê-la no app, e a foto de menor só existe com o consentimento de foto do responsável (ADR 0003, RN-31); sem foto, aparecem as iniciais.
- **Cards de resultados:** a águia com as estrelas pousa na faixa do ano, e o verso de cada card traz o brasão em ouro, apagado, atrás dos indicados.
- **Selo no cartão de jogador (`/perfil`):** com a premiação publicada, quem venceu ganha um selo dourado com a categoria e o ano do prêmio mais recente (no mesmo ano, o da categoria que vem primeiro na cerimônia). Em grupo vencedor, cada pessoa ganha o selo; nome digitado não tem cartão nem selo.
- **Limites:** até 8 fotos por troféu, de 1 a 6 registros por categoria para publicar e até 4 pessoas por registro, conferidos na API. Uma categoria pode ter mais de um vencedor (empate): `0042_awards_multiplos_vencedores.sql` trocou o índice único dos vencedores por um índice comum.
- **Águia e som por categoria (`0036_awards_aguia_e_som.sql`):** cada categoria escolhe a águia que aparece na cerimônia, de um catálogo de 23 (Brasão clássico, Águia dorminhoca, Prova bíblica, Passou mal no DRAFT, Águia turista, Águia zen…), e o efeito sonoro do vencedor, entre 8 (Fanfarra clássica, o padrão, Aplausos e festa, Épico / Campeão, Comédia, Drama, Plot twist, Hype / Corneta e Emocionante / Sinos) ou "Silencioso". O catálogo fica em `src/lib/shared/hall/aguias-awards.ts`, sem CHECK no banco, para poder crescer. A cópia do ano anterior leva a águia e o som junto com a forma de revelar.
- **Áudios da equipe (`0037_awards_audios_personalizados.sql`, `/hall-da-fama/premiacoes/audios`, `/api/hall/audios`, `hall.manage`):** a liderança sobe aplausos, suspense, tambores ou vinhetas próprias (MP3, WAV, OGG, M4A ou WebM, conferidos pelo conteúdo do arquivo) para tocar nas categorias, nos momentos padrão da cerimônia (cortina, suspense e vencedor, um áudio por momento) e na mesa de reações. Um áudio ligado a uma categoria não pode ser apagado direto pelo arquivo; apagar o áudio devolve a categoria à fanfarra. Membro e visitante não sobem, não listam nem gerenciam áudios.
- **Mesa de reações na cerimônia:** as teclas 1 a 8 tocam, ao vivo, Aplausos, Fanfarra, Ba-dum-tss, Womp-womp, Tambores, Plot twist, Hype! e Emocionante; segurar a tecla não repete. O palco ganhou poeira dourada contínua e explosões com gravidade, e o som é opcional.
- **Trilha sonora (`0043_awards_trilha_sonora.sql`):** os áudios da equipe ganharam o tipo e o momento `trilha`, e cada áudio da cerimônia vai até 12 MB (os demais arquivos seguem com até 3 MB). A trilha toca em loop, num canal à parte, e fica mais baixa enquanto um efeito sonoro toca.
- **Estante e cards:** a vitrine detalhada, a galeria e o compartilhamento de troféus foram reforçados; os cards do Eagles Awards ganharam destaque para os prêmios da própria pessoa, e o Hall ganhou atalhos.
- **Proteções:** o Master não aparece na lista de pessoas para indicar e não pode ser salvo como indicado; a arte ou foto ligada a um troféu não pode ser apagada direto (409); a limpeza periódica apaga arquivos órfãos do Hall e comprovantes antigos sem vínculo, e mantém os ligados e os recentes. Os formulários de troféu e premiação ganharam ajustes de acessibilidade, proteção do rascunho e reordenação.
- **Foto para nome digitado (`0041_awards_foto_nome_digitado.sql`):** desenho em `docs/superpowers/specs/2026-12-14-awards-foto-nome-digitado-design.md`.
  - **Na folha do registro (D1):** cada nome digitado, no modo "Nome digitado" e dentro de um "Grupo", tem "Adicionar foto"; com foto, aparecem a miniatura redonda, "Trocar foto" e "Remover foto". "Salvar registro" espera o envio terminar e, durante o envio, o modo do registro fica travado; se a folha for fechada no meio, a foto que chegar depois é descartada e não cai em outro registro. Ao passar de "Nome digitado" para "Grupo", o nome digitado, com a foto, vira o primeiro membro.
  - **Onde aparece (D2):** no lugar das iniciais, na cerimônia e nos cards de resultado, cortada no centro do círculo.
  - **Envio limpo (D3):** a foto vai pelo serviço de mídias (`POST /api/hall/fotos`, destino `retrato`, `DEPLOY.md` §2.8): até 8 MB, só imagem, sem localização nem metadados, com o lado maior até 800 px; acima de 7 MB, o aparelho reduz antes de enviar. Sem o serviço configurado, a folha avisa "Fotos e vídeos ainda não estão configurados no servidor.".
  - **A mesma pessoa em outra categoria (D4):** na mesma premiação, digitar um nome que já tem foto traz a foto junto, sem diferença de maiúsculas e espaços; vale a primeira foto na ordem da cerimônia. Uma foto escolhida ou removida à mão não é trocada enquanto o nome continua o mesmo.
  - **Quem vê (D5):** quem vê o Hall vê a foto, sem regra extra para menores.
  - **Quem mexe (D6):** só quem gerencia o Hall envia, troca ou remove. A rota genérica de arquivos não envia nem apaga essa foto; a foto enviada e não salva sai na limpeza periódica depois de 24 h, e a mesma foto em dois nomes fica enquanto algum deles a usa. Se a foto já saiu quando a premiação é salva, o erro diz de quem é e em qual categoria ("A foto de … na categoria … não foi encontrada. Abra o registro e envie a foto de novo."). No banco, `award_entry_member.photo_file_id` (arquivo do escopo `award_foto`) só vale para nome digitado.
- **Título temático e encerramento animado (`0044_awards_titulo_tematico.sql`):** desenho em `docs/superpowers/specs/2026-12-16-awards-titulo-tematico-encerramento-design.md`.
  - **Título temático (D1, D2):** cada categoria ganha um "Título temático (opcional)", de até 60 caracteres, como título de filme ou episódio. Preenchido, aparece em qualquer tema: na tela da categoria (grande, com o nome embaixo), no cabeçalho dos indicados e do vencedor, no painel "Categorias da noite" (menos com mais de 15 categorias) e nos cards de resultados. O selo, o "Começar por" e a cópia do ano anterior ficam só com o nome.
  - **Encerramento (D3):** com a cortina fechada, a águia volta mergulhando e pousa com os louros (no tema galáctico, com o brasão), quatro fogos dourados passam na frente da cortina e a despedida da noite aparece em dourado, com a mensagem da equipe embaixo.
  - **Créditos (D3):** "Ver créditos" leva da despedida aos créditos, que sobem com cada categoria, o título temático e quem venceu (sem vencedor, "—") e param com o fecho no meio do palco; no estilo de introdução do crawl, sobem inclinados. "Publicar resultados" fica na última etapa.
  - **Movimento reduzido (D4):** a águia já pousada, sem fogos, e os créditos como lista parada em colunas.
  - **Textos da noite (D5):** a aba "Encerramento" do estúdio visual, ao lado de "Intro", guarda a despedida (padrão "Fim da premiação"), a mensagem (até 200 caracteres), o rodapé (até 80, no painel de categorias, nos troféus e nas telas de cada categoria; sai de baixo da barra de controles enquanto ela está à vista) e os créditos ligados ou desligados. Valem para a equipe quando salvos.
- **Estúdio 3D (o estúdio visual):** painel que muda a aparência do Hall e da cerimônia, com prévia na hora. Abre pelo botão no topo do Hall, na cerimônia (tecla C) e em "Personalizar tema", no cadastro da premiação.
  - **Temas prontos:** Gala Eagles, Star Wars · Galáxia, Obsidiana & Ouro, Aurora Celestial, Brasa Imperial, Esmeralda Real e Cristal & Platina. A partir de um deles, dá para ajustar cores, luzes, 3D (completo, híbrido ou clássico; no clássico, o troféu é o desenho, sem modelo 3D), partículas, introdução, encerramento e tempos, e exportar ou importar o tema em JSON.
  - **Quem salva:** quem vê o Hall pode experimentar, e o ajuste do tema global fica só no aparelho da pessoa até ela usar "Restaurar equipe". "Salvar p/ equipe" exige `hall.manage` e entra na auditoria.
- **Tema por ano (`0046_awards_visual_edicao.sql` e `0047_trofeus_visual_ano.sql`):** cada edição do Eagles Awards e os troféus de cada ano podem ter um tema próprio, que vale só ali: no cadastro, na cerimônia e nos resultados daquela edição; na prateleira e na visão Detalhe daquele ano. Sem tema próprio, seguem o tema global, e dá para voltar a ele quando quiser. No Estúdio, quem gerencia escolhe entre "Hall global" e "Troféus por ano" (ou a edição). As migrações mantiveram em Star Wars a edição e os troféus de 2026 das equipes que já usavam esse tema. A API é `GET`, `PUT` e `DELETE /api/hall/visual`, com `?ano=` para a edição e `?escopo=trofeus&ano=` para os troféus; sem `hall.manage`, o tema de uma edição ainda não publicada responde 404.
- **Introdução (desligada por padrão):** entre a abertura e os troféus, um texto de até 1.600 caracteres, em "Crawl 3D (Star Wars)", "Cinema clássico" ou "Holonet (Transmissão)". No crawl, a cerimônia segue sozinha quando o texto acaba de subir (de 12 a 60 s); nos outros estilos, e com movimento reduzido, quem apresenta avança.
- **Troféus um por um:** a etapa dos troféus mostra "Todos juntos" (padrão) ou "Um por um em 3D", cada um com o troféu girando, a foto e o texto da conquista (até 4 linhas). A escolha fica na tela de preparo e no Estúdio, e pode mudar durante a apresentação.
- **Roteiro ao vivo:** a tecla G ou o botão do progresso abre a lista das etapas e leva direto à abertura, à introdução, aos troféus, a uma categoria, ao encerramento ou aos créditos. A lista não mostra quem venceu.
- **Modelos exclusivos de troféu:** Enigma e Bible Games, os medalhões oficiais em prata, com desenho próprio e modelo 3D (`static/arte/trofeus/`). Se o modelo 3D não chegar em 15 s, a cerimônia começa mesmo assim e o troféu aparece com o desenho dele na visão Detalhe e no telão (a estante usa sempre o desenho); o app tenta baixar o modelo de novo da próxima vez que o troféu aparecer (22/12/2026).

### Chat com IA no Assistente (07/12/2026, sem migração)

Refeito em 24/12/2026: o que mudou está em "Assistente em todas as telas, com o modelo no nosso servidor", no fim desta parte.

- **O que é (`/assistente`, `POST /api/ia/conversa`):** um chat sobre o app e a Bíblia, que também responde sobre outros assuntos e conhece os dados da equipe que a pessoa já vê nas telas. "Nova conversa" começa outra.
- **Dados da equipe:** cada assunto é lido com o mesmo RBAC das telas; sem permissão, a resposta diz isso. A pergunta que não cita a equipe não leva nenhum dado dela.
- **Privacidade:** o que vai ao modelo é pseudonimizado. Todas as pessoas da equipe viram `[P1]`, `[P2]`…, inclusive em texto livre e no histórico, e o menor continua como código até para quem pergunta. Para a pergunta sobre a Bíblia chegar inteira, a referência com capítulo ("João 3:16", "1 Pedro 5") nunca vira código, e um nome bíblico ou uma palavra comum de uma lista fixa (`src/lib/server/ia/nomes-biblicos.ts`: Pedro, Maria, Nascimento, Cruz…) passa quando aparece sozinho; com outra parte do mesmo nome ao lado vira código, e o nome de menor não tem essa exceção. Os **códigos são fixos dentro da conversa** (a ordem vem de um hash da conversa com a pessoa) e mudam de uma conversa para outra. Um código digitado pela pessoa não vira nome: só voltam a nome os códigos que o servidor mandou.
- **Onde a conversa fica:** só na memória do app. Some ao recarregar a página e ao sair da conta; o servidor não guarda o texto (o log registra só os assuntos).
- **Limites:** 30 mensagens por pessoa por dia (a tela avisa quando restam 5 ou menos); cada envio leva até 12 mensagens; a nova tem de 2 a 500 caracteres; as anteriores vão cortadas em 3.000 caracteres.
- **Atalhos:** acima do campo, "Redigir aviso" e "Resumir ata" (`ai.use_basic`), "Análises" e "Sugestões pendentes" (quem vê as análises). Cada atalho abre o formulário numa folha. O resultado entra na conversa como um cartão com as ações: copiar a versão do app e a do WhatsApp, criar as tarefas da ata depois de revisar, confirmar ou descartar sugestões. Ele volta ao assistente como texto, para a pessoa pedir ajustes por mensagem.
- **Configurar IA (só o Master):** botão na tela do assistente que abre uma folha com o interruptor "Assistente ligado" (flag `ia_assistente`), quem responde, só os campos do que foi escolhido (a chave volta mascarada), "Testar" e "Salvar". Em Administração → Integrações fica só o link "Configurar o Asa" (`/assistente?configurar=ia`).

### Abertura, Início e tour guiado (sem migração)

- **Tela de abertura (`src/lib/splash.ts`, `SplashScreen.svelte`):** aparece no máximo uma vez por sessão do navegador, por cerca de 1,2 s, enquanto `/inicio` ou `/entrar` carrega por trás. Não aparece com movimento reduzido, em testes automatizados, nos links públicos de cadastro nem na cerimônia em tela cheia.
- **Início:** cartões de indicadores da própria pessoa (por exemplo "Meu subgrupo", "Minha frequência (90d)" e "Minhas contribuições"), saudação e navegação revistas.
- **Tour guiado (`src/lib/tour/`)**, refeito em 25/12/2026 (última entrega desta seção): apresenta os módulos que a pessoa pode usar, abrindo as abas reais de cada tela. Abre pelo botão "Fazer tour" no Início (vira "Tour" depois de concluído), pelo Menu e pela busca rápida. O roteiro segue as permissões reais de cada papel (nunca mostra rota sem permissão) e muda entre celular (abaixo de 960 px: barra e gaveta do menu) e desktop (menu lateral e busca), inclusive se a janela mudar no meio. Tem avanço automático opcional; Esc encerra e as setas avançam e voltam. A conclusão fica marcada no aparelho, por pessoa. O roteiro e a tela do tour só são baixados quando alguém abre o tour, para não pesar no JS inicial (RNF-03).

### Ajustes de 07/12/2026 (sem migração)

- **Pessoas:** etiquetas de Líder e Conselheiro, bairro, cidade, UF e talentos no cartão, e gestão rápida de Conselheiro.
- **Financeiro:** as aprovações pendentes respeitam a etapa atual e o escopo do subgrupo e não contam a própria despesa; o mínimo da contribuição usa o maior mínimo entre os papéis ativos e ignora os vencidos; nenhuma movimentação pode ser ligada ao Master; o aviso de meses não consecutivos lista os meses com "e".
- **Administração:** a auditoria mostra rótulos legíveis para as ações do Hall da Fama, Financeiro, Avisos, Flags e IA, com um texto legível para ações desconhecidas.
- **Cache:** ao sair da conta, o app apaga os caches de dados do service worker (`eagles-dados-*`); o cache offline do perfil foi corrigido.

### Cadastro com foto, senha nova e dois consentimentos (`0038_cadastro_foto.sql`)

Desenho em `docs/superpowers/specs/2026-12-10-cadastro-foto-senha-consentimentos-design.md`; regras C-06, C-17 e C-18 em `docs/08-cadastro-pelo-link.md`.

- **Foto no cadastro pelo link:** quem é maior anexa a foto na etapa "Sua foto", logo antes do Draft ("Tirar foto" ou "Escolher da galeria"), e sem foto não avança. O aparelho reduz a foto para até 800 px; ela aparece no cartão do Draft e na revisão. O servidor confere o tipo pelo conteúdo (JPG, PNG ou WebP), comprime para WebP e guarda na própria ficha até a decisão: ao aprovar como pessoa nova, vira a foto de perfil; ao juntar, só entra se a pessoa não tiver foto; decidida a ficha, sai dela. A liderança vê a foto na revisão. Para 16 e 17 anos, nada muda.
- **Aceite:** a etapa Revisar lista o que a pessoa autoriza (dados cadastrais e foto, cada um com o que cobre); na aprovação, viram dois consentimentos do titular.
- **Senha:** pelo menos 6 caracteres, uma letra maiúscula e uma minúscula (`src/lib/shared/senha.ts`, a mesma regra no servidor e nas telas); continua recusando senha comum e senha com o próprio nome. Vale ao criar o acesso, redefinir, trocar e na senha provisória da Administração; senhas antigas continuam entrando. Embaixo do campo, um guia marca o que a senha já cumpre (e "As duas senhas são iguais" onde há confirmação) e avisa o leitor de tela; o medidor de força da troca de senha saiu. A senha da semeadura de desenvolvimento passou a `Eagles-desenvolvimento`.
- **Só dois consentimentos (emenda ao ADR 0003):** `dados_cadastrais` e `foto`. Os registros antigos de `compartilhamento_externo` e `uso_ia` ficam no banco, fora das telas, e a API recusa novos. O nome completo de quem tem 16 ou 17 anos vai nas escalas, no Draft e no WhatsApp (`nomeParaCompartilhar` e `nomesRestritos` saíram); nas análises e no chat, o menor entra só como código (`foraPorConsentimento` saiu). As telas de consentimento dizem o que cada um cobre e o que acontece ao revogar.
- **Textos:** cada etapa do cadastro ganhou uma linha dizendo para que serve.

### Convite, categorias do PG e momentos (`0039_eventos_convite_momentos.sql`)

Desenho em `docs/superpowers/specs/2026-12-10-eventos-convite-categorias-momentos-design.md`; regras E-10 a E-19 em `docs/05-modulo-05-eventos-ciclo-1.md`.

- **Categorias do PG:** um tipo de responsabilidade pode ser "Categoria fixa de" um tipo de evento (`/responsabilidades`). A migração cria, em cada equipe que tem o tipo PG, as categorias Convite, Dinâmica, Momento de oração, Mensagem e Divisão das comidas (e liga ao PG as de mesmo nome que já existiam). Na página do evento, "Categorias do encontro" mostra cada categoria com quem cuida dela ou "A definir"; quem gerencia a escala atribui uma pessoa do app ou digita um nome (para quem não tem cadastro, ou "todos") e envia ou copia a lista "Se tiver PG, precisamos providenciar:" no formato que o grupo já usa. Nome digitado não recebe notificação nem aparece em "Minhas escalas". O responsável geral ficou opcional em todos os tipos (E-10, na seção seguinte); itens da escala que não são categorias ficam em "Outras responsabilidades".
- **Quem está na escala abre o evento (E-19, 14/12/2026):** a pessoa do app escalada num evento (item não trocado) vê o evento na lista, no Início e nos dados do Assistente, e abre a página, mesmo fora do público e de outro grupo. Confirmar presença e fazer o próprio check-in continuam só para o público e para quem gerencia o evento: no lugar do bloco de presença, a página diz "A confirmação de presença é só para o público do evento." Os lembretes do evento seguem só para o público.
- **Convite:** uma arte por evento (quem gerencia envia, troca ou remove) e um texto pronto com data, horário e local, que dá para editar. "Enviar convite" (no lugar de "Compartilhar no WhatsApp") abre o compartilhamento do celular com a arte e o texto juntos; sem isso, aparecem "Baixar arte" e "Abrir WhatsApp"; "Copiar texto" está sempre lá. O texto da escala com o link, que o botão antigo mandava, virou "Enviar escala no WhatsApp", nos eventos sem categorias.
- **Momentos:** fotos e vídeos do evento numa grade, com tela cheia, "Baixar" e "Remover". Adiciona quem gerencia o evento ou participou dele; remove quem enviou ou quem gerencia. A foto é reduzida no aparelho; o vídeo sobe em partes de 5 MB, com barra de progresso e novas tentativas. Limites: foto até 25 MB, vídeo até 300 MB e 3 minutos, 10 GB por equipe (os três últimos ajustáveis no servidor).
- **Serviço de mídias isolado (`src/midias/`, `deploy/midias/Dockerfile`, `DEPLOY.md` §2.8):** limpa as fotos e os vídeos dos eventos. Tira localização e metadados, confere o tipo pelos bytes, converte vídeo para MP4 H.264 (lado menor até 720 px) e recusa o que não é foto ou vídeo de verdade. Roda numa rede interna, sem internet e sem banco, sem porta publicada, com disco só leitura e limites de CPU, memória e processos. A arte do convite e as imagens dos anexos também passam por ele (PDF segue como antes), e desde 22/12/2026 as fotos de comprovantes e termos. Os links das fotos e dos vídeos são assinados e valem 30 minutos.
- **Backup das mídias (`deploy/backup/midias.sh`, `DEPLOY.md` §7):** com destino externo configurado, o backup diário copia as fotos e os vídeos depois do banco, criptografados com a `BACKUP_SENHA` e enviando só o que mudou; o que foi removido no app fica 90 dias no destino. `RESTAURAR_MIDIAS=1` no `restaurar.sh` traz o acervo de volta.
- **Menores:** sem regra extra nas fotos e nos vídeos (D6, nota no ADR 0003).
- **Sem as chaves do serviço** (`MIDIAS_CHAVE` e `MIDIAS_LINK_SEGREDO`), o resto do app funciona e a arte, as imagens dos anexos e os Momentos avisam "Fotos e vídeos ainda não estão configurados no servidor."

### Acessibilidade e praticidades nos eventos (`0040_eventos_local_url.sql`)

Entregue na `main` em 10 e 11/12/2026 (`22d51a1`, `80d82b1` e `ba52aab`) e integrado a este branch em 14/12/2026. Detalhes dos eventos em `docs/05-modulo-05-eventos-ciclo-1.md` (regra E-10 e "Atualização de 11/12/2026").

- **Acessibilidade (WCAG 2.2 AA):** correções em 41 arquivos e o E2E `13-acessibilidade-wcag`, que trava as regressões. A busca rápida (Ctrl+K) é um diálogo com combobox ARIA e devolve o foco ao fechar; o tour não deixa o Tab escapar e devolve o foco no Esc. Início, Perfil, Menu, Eventos, Hall da Fama e Administração, no tema claro e no escuro, têm um único `<main>`, títulos sem saltos, nenhum `id` repetido, imagens com `alt`, campos com nome acessível e menus nomeados. No celular, a gaveta do Menu abre com Espaço, prende o foco e fecha com Esc, os alvos de toque de `/eventos` têm pelo menos 44 px e `/perfil` usa `autocomplete`. O contraste é medido só nos dias fora do mês do calendário (pelo menos 4,5:1 nos dois temas).
- **Responsável geral opcional (E-10):** vale para todos os tipos de evento, com "Sem responsável" como padrão. No PG, que já divide as funções por categoria, quem gerencia ainda pode escolher um responsável geral.
- **Praticidades nos eventos:** link opcional do Google Maps (`event.location_url`, só http ou https), que preenche o Local quando ele está vazio e entra no convite como "🗺️ Mapa:"; busca de endereço por CEP no servidor (`GET /api/eventos/cep/[cep]`, pelo ViaCEP); locais recentes em um toque; atalhos de duração (+1h30, +2h e +3h); "Duplicar" (`/eventos/novo?duplicar=…`), que repete título, local, link do Maps e descrição com a data uma semana depois; e, na página do evento, "Salvar na agenda" (Google Agenda e arquivo `.ics`) e "Abrir no Maps".
- **Textos com IA (`POST /api/eventos/ia-texto`):** versões novas do convite e da descrição em três tons (acolhedor, animado e direto), pelo provedor de IA da equipe; sem provedor ligado, ou se ele não responde, a versão sai do motor local do app. Exige `event.manage` e a flag `ia_assistente`.
- **Ajustes na integração (14/12/2026):** no celular, o bloco do CEP e do link do Maps passava 2 px da largura da tela; a coluna agora acompanha a largura do formulário. O E2E 05 passou a achar o aviso do público pelo texto, porque o formulário ganhou outro aviso ao vivo, o do CEP. O E2E 15 rola até a grade dos Momentos antes de esperar as miniaturas: elas carregam só perto da tela (`loading="lazy"`), e a grade ficou 1 px além desse limite.

### Entrada na equipe e edições do Outside (`0045_entrada_outside.sql`)

Entregue na `main` em 18/12/2026 (`8e6516e` e `602d618`). Regras C-19 a C-23 em `docs/08-cadastro-pelo-link.md`.

- **Edições do Outside (`/pessoas/cadastros`, `/api/cadastro/outside`):** a liderança cadastra cada edição com o ano (a partir de 2015) e o nome, edita, arquiva e restaura. Uma edição com alguém vinculado não é apagada, só arquivada.
- **Quando cada pessoa entrou:** por uma edição do Outside, só pelo ano ou "Ainda não fui a um Outside". A pergunta é opcional e está no cadastro pelo link (só para maiores), no `/perfil` e na ficha da pessoa.
- **Onde aparece:** no perfil, na ficha e nos cartões de `/pessoas`, que ganhou "Ordenar" por nome, mais tempo na equipe ou entrada mais recente.
- **Edição arquivada:** some das opções de quem não entrou por ela e continua com quem entrou, inclusive ao editar o perfil ou a ficha (corrigido em 22/12/2026: para quem não gerencia as edições, o campo aparecia em branco).

### Bibliotecas atualizadas (22/12/2026, sem migração)

Eram as propostas A1 a A3 deste roteiro. Nada muda nas telas. O `npm audit` foi de 17 avisos para 11.

- **Versões:** nodemailer 6.10 → 10.6.7, drizzle-orm 0.38 → 0.45.4, drizzle-kit 0.30 → 0.31.11, zod 3.25 → 4.6.7 e esbuild (o dos Dockerfiles) 0.19 → 0.25, além das correções compatíveis do `npm audit fix`. `@types/nodemailer` saiu: a biblioteca passou a trazer os próprios tipos.
- **Nodemailer 10, e não 11:** a 11 saiu no próprio dia 22/12/2026 e muda a leitura dos endereços. A 10.6.7 já não tem os avisos.
- **O que a troca quebraria, corrigido antes de entrar:**
  - Com duas nomeações de líder ao mesmo tempo, a segunda daria erro 500 em vez do aviso de que não há vaga. O drizzle novo embrulha o erro do banco; `erroDoBanco` (`src/lib/server/db/erro.ts`) lê o motivo original nos quatro lugares que decidem por ele.
  - Nome, contato e hash de senha iriam para o log do servidor quando uma gravação falhasse. O log agora mostra o motivo, a consulta e a pilha, sem os valores.
  - Um tema do Hall salvo antes de existirem todos os grupos de opções voltaria sem as cores e os textos padrão.
  - O teste do WhatsApp preencheria com o padrão o que a tela não enviasse, em vez de usar o que está salvo.
  - Quatro avisos do cadastro de troféu apareceriam em inglês.
- **Como foi conferido:** testes de unidade e integração, estes também num PostgreSQL 16 de verdade; os 83 de ponta a ponta; o pacote de produção antigo e o novo lado a lado, com as mesmas respostas em 57 rotas e o mesmo e-mail; e os dois zods lado a lado em todos os esquemas do app. **Não foi conferido:** a construção das imagens Docker, o envio pelo Gmail e a produção.

### Pedidos de acesso chegam à liderança (22/12/2026, sem migração)

Era a proposta C1 deste roteiro. Quem tocava em "Solicitar acesso", na tela de entrada, lia "Solicitação enviada", mas nenhuma tela mostrava o pedido. Regras C-24 a C-30 em [`docs/08`](08-cadastro-pelo-link.md); desenho em `docs/superpowers/specs/2026-12-22-pedidos-de-acesso-design.md`.

- **Na tela de entrada:** nome, e-mail, WhatsApp (opcional) e a confirmação de 18 anos ou mais. Quem tem 16 ou 17 pede por um responsável.
- **Em Pessoas › Cadastros:** a seção "Pedidos de acesso", com há quanto tempo cada um espera. Um toque manda a ficha no WhatsApp (ou por e-mail), abre quem já pode estar no cadastro ou leva à ficha que já chegou. No celular, o que espera resposta vem antes do link e das edições do Outside.
- **No Início e em Pessoas:** a contagem soma pedidos e fichas ("1 pedido de acesso, 2 fichas"). Vale também para o conselheiro de um subgrupo só.
- **Os pedidos antigos também aparecem:** a limpeza só apaga os que têm mais de 90 dias.
- **O pedido sai sozinho** quando a ficha da pessoa chega ou quando ela aceita o convite. "Tirar da lista" apaga os dados.
- **Corrigido no caminho:**
  - A exclusão permanente de uma pessoa deixava no banco o pedido feito com outro e-mail; agora procura também pelo telefone.
  - A rota pública devolvia a qualquer um o número cadastrado em `WHATSAPP_CONSELHEIRO`. Nenhuma tela usava esse dado, e a variável saiu da configuração.
  - Nas fichas, o que chegou ontem à noite aparecia como "hoje" na manhã seguinte.
  - Em três telas (o ano de entrada na ficha pública, as edições do Outside e as integrações do Master), a setinha das listas de escolha se repetia por cima do texto no tema escuro e sumia no claro.
- **Fica de fora:** registrar que a ficha já foi mandada e o app mandar a mensagem sozinho.

### Fotos de comprovantes e termos sem localização (22/12/2026, `0048_fotos_limpas.sql`)

Era a proposta B1 deste roteiro. Uma foto tirada no celular pode levar junto o lugar, a data e o aparelho, e as de comprovantes e termos eram guardadas como chegavam. Desenho em `docs/superpowers/specs/2026-12-22-fotos-sem-localizacao-design.md`.

- **Foto nova de comprovante ou termo:** é refeita antes de ser guardada e sai sem esses dados. Quem faz é o serviço de mídias, como nas imagens dos anexos. Se ele estiver desligado ou fora do ar, a própria API faz, e o envio não para.
- **Fotos já guardadas** (comprovantes, termos e imagens dos anexos): a API limpa sozinha, um minuto depois de subir e a cada 6 horas. Só troca a que tem dados escondidos, no mesmo endereço, e a troca não tem volta. A imagem de anexo espera o serviço de mídias. O log diz quantas foram limpas, quantas não abriram (ficam como estavam) e quantas esperam. A troca foi ensaiada com o build da API e um PostgreSQL 16, com e sem o serviço de mídias, só com fotos de teste.
- **Perfil, Hall e ficha do cadastro:** já eram refeitas, menos a que chegava em WebP pequeno, que passava com a localização. Agora todas são.
- **Foto que não abre é recusada, com aviso.** Antes era guardada assim mesmo, com o que tivesse dentro.
- **Imagem comprida, como a captura de tela com rolagem:** mantém a largura, para a letra não borrar. Vale também para os anexos dos eventos, que encolhiam até 4096 px de altura.
- **PDF continua como vem.**
- **Fica de fora:**
  - As fotos de perfil, do Hall e das fichas já guardadas (proposta B8).
  - Os backups feitos antes da limpeza: guardam as fotos como eram, até vencerem.
  - A captura comprida com mais de 3 MB: o aparelho ainda a encolhe antes de enviar.

### Do convite à resposta (22/12/2026, sem migração)

O caminho entre o grupo do WhatsApp e o app perdia gente: o convite não dizia onde responder, e quem abria o link sem estar conectado caía no Início. Inclui a proposta D1 deste roteiro. Regras E-20 a E-27 em [`docs/05`](05-modulo-05-eventos-ciclo-1.md); desenho em `docs/superpowers/specs/2026-12-22-do-convite-a-resposta-design.md`.

- **O convite termina com "Confirme sua presença" e o link do encontro.** O texto que a liderança já tinha salvo não muda; a seção Convite oferece "Incluir o link".
- **O link leva ao encontro, mesmo de quem precisa entrar antes.** Vale para qualquer página do app.
- **"Vou" e "Não vou" no próprio Início,** que depois mostra a resposta e deixa mudar. Eram três toques.
- **"Quem falta responder", na página do encontro:** a lista, um recado pronto para o grupo (sem nomes) e o "Chamar" no WhatsApp de cada pessoa.
- **Aviso de mudança:** cancelar, reativar ou mudar dia, hora ou local avisa pelo app quem precisa saber e deixa pronto o recado do grupo, com o que era antes. O aviso pelo app depende das notificações, que nascem desligadas; o recado, não.
- **Corrigido no caminho:**
  - Editar um evento apagava a marca "Conta como vou" das opções de resposta.
  - A mensagem da escala copiava o endereço inteiro da página, às vezes com o código do check-in.
  - No menu, um encontro cancelado continuava como o próximo até a pessoa passar pelo Início.
  - Encontro adiado para outra semana ficava sem lembrete na nova data para quem já tinha recebido o da antiga.
  - Dois testes de navegador falhavam conforme a hora do dia ou a rapidez da resposta; o defeito era deles, não do app.
- **Fica de fora:** avisar encontro novo, responder por outra pessoa e mostrar a própria resposta na lista de Eventos.

### Ninguém esquece (22/12/2026, `0049_escala_resposta.sql`)

Quem estava na escala via a função, mas não tinha como dizer se podia: a liderança descobria no dia ou pelo WhatsApp. E os alertas, que levam o lembrete até a pessoa, ficavam no fim de Notificações. Eram as propostas D15 e D16 deste roteiro. Regras E-28 a E-36 em [`docs/05`](05-modulo-05-eventos-ciclo-1.md); desenho em `docs/superpowers/specs/2026-12-22-ninguem-esquece-design.md`.

- **"Posso" e "Não posso" num toque,** no cartão do próximo encontro (Início), na página dele e em Escalas › Minhas. O motivo é opcional. Confirmar, trocar e remover continuam com a liderança.
- **Quem responde "Não vou" ao encontro** já aparece como quem não faz a função, e pode dizer que consegue fazer mesmo assim.
- **A liderança vê onde falta gente:** na escala, nas Pendências do Início e no número do menu. Com as notificações ligadas, também recebe um aviso. Só ela e a própria pessoa veem a resposta e o motivo.
- **Quem não pode sai do texto do grupo** e não volta como sugestão para aquela função.
- **Alertas e instalação na hora certa:** depois do "Vou" ou do "Posso", o app oferece o que falta naquele aparelho, uma coisa por vez. "Agora não" vale 30 dias, e não para sempre. "Instalar o app" fica no Menu.
- **Os alertas passaram a ser de cada aparelho:** o estado, o teste e o "Desativar" valem para aquele em que a pessoa está, e sair da conta desliga os dele.
- **Corrigido no caminho:**
  - O lembrete de 48 horas ia para quem só estava numa proposta de escala, ainda sem confirmação.
  - Encontro cancelado continuava em "Suas responsabilidades".
  - Na troca, a pessoa escolhida podia virar a primeira sugestão, se as sugestões demorassem a carregar.
  - "Alertas neste aparelho" dizia "Ativo" quando só outro aparelho recebia, e quem saía da conta deixava o aparelho recebendo os avisos dela.
  - Na página de um encontro, "Próximo encontro" no menu trocava o endereço, mas a tela continuava no anterior.
  - Um teste de navegador falhava quando a página demorava a responder; o defeito era dele, não do app.
- **Fica de fora:** a liderança responder pela pessoa, passar a função direto para outra, cobrar quem não respondeu além do lembrete de 48 horas e desligar os alertas de um aparelho ao encerrar a sessão dele em Aparelhos conectados.

### Primeira semana (23/12/2026, `0050_sessao_e_pedido_de_senha.sql`)

Quem acabava de criar o acesso encontrava um aviso, cartões vazios e um tour de 20 passos, sem nada dizer por onde começar. E a senha era pedida a cada 30 dias, mesmo de quem abria o app todo dia. Eram as propostas D17 e D18 deste roteiro. Desenho em `docs/superpowers/specs/2026-12-23-primeira-semana-design.md`; o que muda no acesso, no [ADR 0004](adr/0004-autenticacao.md).

- **Primeiros passos no Início,** nos 30 dias depois do convite aceito: responder ao próximo encontro, colocar a foto, instalar o app e receber os lembretes. Só aparece o que dá para fazer naquele aparelho, e cada linha é o próprio botão. "Agora não" guarda o cartão de vez ali.
- **Tour rápido, de 5 paradas,** a partir do cartão. O completo continua no topo do Início e no Menu.
- **"Seu resumo" só com o que tem o que mostrar.** Vazio, some.
- **A senha quase não é mais pedida:** quem abre o app ao menos uma vez a cada 30 dias continua dentro, por até 1 ano. Sair, desconectar, trocar a senha e desativar a conta continuam valendo na hora.
- **"Esqueci minha senha" aceita e-mail ou telefone.** O link vai por e-mail ou pelo WhatsApp, se o envio direto estiver ligado em Integrações. Se o app não consegue enviar, a liderança vê o pedido no Início, no número ao lado de Administração e em Contas, de onde manda o link. Criada a senha, a pessoa já entra.
- **O login aparece junto da senha** no convite e na senha nova, para o celular oferecer guardar os dois.
- **Aparelhos conectados e Contas** mostram o último dia de uso, e não só quando a pessoa digitou a senha.
- **Corrigido no caminho:**
  - Quem entra pelo telefone e não tem e-mail na conta pedia o link de senha e nunca recebia nada.
  - A demora da resposta dizia quais contatos tinham conta no app.
  - O link vencido só avisava depois de a pessoa escolher e repetir a senha.
  - Quem errava a senha demais continuava barrado por até 15 minutos, mesmo depois de criar outra.
  - Quem aceitava o convite e usava o app todo dia aparecia em Contas como "Nunca entrou".
  - No Menu do celular, "Administração" e "Aniversariantes" quebravam no meio da palavra (proposta C8).
- **Fica de fora:** entrar com a digital ou o rosto sem senha, código por SMS e link de senha mandado por conselheiro.

### Vontade de voltar (23/12/2026, `0051_conquistas.sql`)

O app lembrava a pessoa do que faltava fazer e quase não devolvia nada do que ela viveu: as fotos ficavam dentro da página de cada encontro, quem serviu não recebia uma palavra, e a conquista aparecia por seis segundos e sumia. Eram as propostas D19 a D21 deste roteiro. Regras E-37 a E-43 em [`docs/05`](05-modulo-05-eventos-ciclo-1.md); desenho em `docs/superpowers/specs/2026-12-23-vontade-de-voltar-design.md`.

- **Fotos novas no Início:** um cartão com as últimas fotos e vídeos do encontro que os recebeu há menos de 14 dias. O toque abre o encontro direto nelas. Vistas, o cartão sai; se chegarem outras, volta.
- **"Obrigado por servir",** no Início de quem fez alguma função num encontro dos últimos 7 dias. Fica um dia e não pede para ser fechado. Com as notificações ligadas, a pessoa também recebe um aviso na manhã seguinte.
- **"Onde você serviu", no perfil:** as funções, os encontros e as datas, só para a própria pessoa, sem total nem comparação.
- **Conquistas no perfil:** as que a pessoa tem, com o dia. Ficam no servidor e sobrevivem à troca de celular. As de antes desta versão aparecem sem o dia, que o aparelho não guardava.
- **Conta como quem serviu** quem estava confirmado na escala e não disse que não podia nem que não ia. Se houve chamada, só quem veio.
- **Corrigido no caminho:**
  - Foto que terminava de ser preparada depois de fechada a tela de quem enviou só ficava pronta quando alguém abria aquele encontro. Agora o servidor confere sozinho a cada 10 minutos.
  - Um teste de navegador podia falhar porque o servidor de teste encerrava uma conexão parada; o defeito era dele, não do app. A produção tem um caso parecido e raro, que virou a proposta C9.
- **Fica de fora:** alerta no celular quando chegam fotos, curtidas e comentários, conquistas novas e uma lista de quem serviu para a liderança.

### Telas de quem lidera (23/12/2026, sem migração)

A chamada é feita em pé, na porta, com gente chegando, e no celular ela só começava depois de quatro telas de rolagem. Criar um evento pedia para rolar três telas, passando por público, respostas e repetição, mesmo para quem só queria nome, data e local. Era a proposta D22 deste roteiro. Regras E-44 a E-51 em [`docs/05`](05-modulo-05-eventos-ciclo-1.md); desenho em `docs/superpowers/specs/2026-12-23-telas-de-quem-lidera-design.md`. Só o app mudou.

- **Página do encontro em abas,** para quem lidera: Encontro, Escala, Respostas e Chamada. Quem só participa continua com a página de antes.
- **Na hora, a chamada abre primeiro:** de 1 hora antes do começo em diante, para quem faz a chamada. Num celular de 390 × 844, ela começa em 526 px, na primeira tela; começava em 3.683 px.
- **Em "Respostas", quem falta vem antes** de quem já respondeu.
- **Formulário curto:** nome, começo e local à vista, com os locais recentes, e "Criar evento" na primeira tela, em 597 px (era 2.570 px). O resto fica em "Mais opções", que diz numa linha o que está valendo. Se há erro num campo guardado, a tela abre as opções e vai até ele. Vale também para editar e duplicar.
- **O término acompanha o começo** quando a data ou a hora muda, e a tela avisa quando o endereço mudou e o link do mapa continua o de antes.
- **Fica de fora:** atalho para a chamada no Início, número de pendências nas abas e data sugerida num evento novo.

### Cadastro que a pessoa termina (23/12/2026, sem migração)

A ficha pelo link é a primeira coisa que alguém faz no app, e ela travava: o erro continuava na tela depois de corrigido, o "voltar" do celular saía da ficha e a 16ª pessoa no mesmo Wi-Fi era recusada. Quatro das nove etapas não cabiam na tela, e nada dizia o que era obrigatório nem quem guarda os dados. Nenhum campo saiu. Regras C-13, C-17, C-19 e C-31 a C-36 em [`docs/08`](08-cadastro-pelo-link.md); desenho em `docs/superpowers/specs/2026-12-23-cadastro-imersivo-design.md`.

- **"Uso 100% interno", na abertura e de novo no envio:** as informações ficam guardadas só com a liderança, para organizar a equipe e registrar os membros, e nada é público. "Quem vê o quê" diz o que a liderança, os membros e os visitantes veem, conforme as permissões do servidor.
- **Três partes, uma pergunta por tela:** Você, Na equipe e Sua carta. O botão fica sempre no mesmo lugar, e o que é opcional tem "Pular". Num celular de 390 × 844, toda etapa abre cabendo na tela, menos a conferência, que passou a mostrar tudo o que foi preenchido, com "Mudar" em cada parte.
- **A própria carta de jogador,** em branco na abertura, sobe para o topo e se completa a cada resposta, até ser revelada no fim.
- **A pessoa enquadra a foto:** arrasta, aproxima e vê o que vai aparecer na carta.
- **Preencher ficou mais simples:** data, celular, CEP, altura e peso ganham forma ao digitar, o erro diz o que falta e some quando o campo fica certo, e o CEP que não existe para na hora.
- **Toda parada tem saída:** link vencido leva a "Solicitar acesso", sem internet dá para tentar de novo, e quem reabre o link depois de enviar vê que já foi.
- **A equipe inteira pelo mesmo Wi-Fi:** cabem 60 fichas por hora, e o link certo e o convite válido deixam de contar como tentativa.
- **Mais leve:** a fonte dos títulos, do app inteiro, foi de 222 KB para 56 KB, com os mesmos desenhos. A abertura da ficha baixa 264 KB (eram 357 KB); num celular simples com 4G lento, a tela fica completa em 2,98 s (eram 3,44 s).
- **Corrigido no caminho:**
  - A ficha enviada logo depois de marcar a autorização voltava como rascunho.
  - Altura escrita como 1,75 era recusada.
  - "Começar de novo" apagava tudo sem perguntar.
  - Na tela final, quem usa leitor de tela não encontrava o conteúdo principal.
  - No convite, o erro da senha não levava ao campo.
  - No tour, "Concluir" com o Perfil ainda abrindo deixava a pessoa no Perfil, em vez de voltar ao Início.
- **Fica de fora:** contar em que etapa as pessoas param, prévia própria do link no WhatsApp e avisar quem convidou (propostas D23 a D25).

### Assistente em todas as telas, com o modelo no nosso servidor (24/12/2026, sem migração)

O assistente ficava numa tela à parte. Sem um serviço pago, só devolvia listas; com um, a resposta chegava inteira, depois da espera. E o saldo e a escala que ele dizia não batiam com os das telas. Agora abre em qualquer tela, responde na hora o que é dado da equipe e conversa com um modelo que roda na nossa VPS, sem cobrança por uso. O plano, com o que mudou da primeira versão, está em [`PLANEJAMENTO_IA_ZERO_COST.md`](../PLANEJAMENTO_IA_ZERO_COST.md); desenho e medidas em `docs/superpowers/specs/2026-12-23-ia-local-design.md`.

- **Um botão no canto de todas as telas,** para quem pode usar o assistente. No celular a conversa sobe como folha; no computador abre no canto, com a tela à vista. As sugestões são da tela aberta, e na página de um encontro "quem vai?" é daquele encontro.
- **Pergunta sobre a equipe, o banco responde:** agenda, escala, quem vai, tarefas, frequência, aniversários e financeiro, com o número das telas, a permissão de quem pergunta e um botão para a tela da resposta. Entende período ("no sábado"), continuação ("e na semana que vem?") e duas perguntas na mesma frase. Funciona sem modelo nenhum.
- **O resto, o modelo responde:** só ele vê a pergunta aberta, com códigos no lugar dos nomes. A resposta aparece enquanto é escrita, dá para parar, e quem espera vê quantas pessoas há na frente. Se falhar, há "Tentar de novo", e a falha não gasta o limite do dia.
- **Modelo no nosso servidor:** o Ollama entra no `docker-compose.yml`, isolado e desligado até alguém pedir. Em Configurar IA, o Master vê a memória da VPS, baixa o modelo, testa e salva. Continua dando para usar um serviço de fora.
- **Bíblia:** o app confere cada referência citada, abre a passagem na NVI e avisa quando ela não existe.
- **Pedido de socorro:** quem escreve que quer morrer ou que sofre violência recebe na hora os telefones que atendem (188, 192, 100, 190), mesmo depois do limite do dia.
- **Vigia:** um fluxo pronto para o n8n avisa por e-mail quando a API, o banco ou o modelo cai, e quando volta.
- **Corrigido no caminho:**
  - Aviso, ata e convite mandavam ao provedor de IA o texto inteiro, com nomes, contatos e endereço.
  - A conversa longa era cortada sem aviso, e o modelo local respondia sobre um pedaço.
  - O saldo e a escala do assistente não batiam com os das telas.
  - As variáveis de IA escritas no Easypanel não chegavam à API.
  - O nome de um menor que saiu da equipe ainda aparecia em encontros antigos.
  - Quem tocava num link e voltava na hora ficava com uma tela aberta e o endereço da outra (era a proposta C10).
- **Tem nome e rosto:** o assistente é o **Asa**, uma águia robô. Atende quando chamam ("Asa, quem está na escala?"), devolve o cumprimento e diz o que sabe fazer, sem modelo nenhum. O rosto está no botão do canto, no menu, na busca, no tour e na conversa. Nas telas, "IA" ficou só na configuração. O nome mora num lugar só do código (`src/lib/shared/assistente.ts`). Pergunta sobre o rei Asa continua sendo da Bíblia, com as passagens certas: antes o modelo citava a história de outros reis.
- **Modelo acordando:** depois de ligar o servidor, o modelo sai inteiro do disco. Num disco lento, isso passava do limite de uma pergunta, e o app jogava fora o que já tinha carregado. Agora a carga tem prazo próprio, e quem pergunta nesse meio-tempo sabe por que esperar.
- **Falta conferir na VPS:** a velocidade e a memória do modelo, e se o Easypanel liga o serviço opcional ([`DEPLOY.md`](../DEPLOY.md) §2.9).
- **Fica de fora:** conhecer os documentos da equipe, o texto da Bíblia no app e uma tela de uso para o Master (propostas D27 a D29). Agir pela conversa veio no mesmo dia, logo abaixo.

### O Asa age no app (24/12/2026, sem migração)

O Asa respondia e mostrava a tela certa, mas quem pedia "confirma que eu vou" ainda tinha de abrir a tela e preencher. Agora ele mostra um cartão preenchido, e só o toque no botão grava, pelas mesmas rotas e permissões das telas. É a parte principal da fase 2 do plano (era a proposta D26). Desenho em `docs/superpowers/specs/2026-12-24-asa-acoes-design.md`.

- **O que ele preenche:** a resposta a um encontro, com convidados, atraso e observação; "Posso" ou "Não posso" na escala, com o motivo; e a tarefa que a pessoa terminou. Para quem cuida, também tarefa nova, alguém na escala e encontro novo.
- **Quem entende o pedido é o app, sem modelo:** responde na hora, funciona sem nenhum modelo ligado, e o pedido não vai a provedor nenhum. O que ele não reconhece segue para a conversa, com códigos no lugar dos nomes. De 90 pedidos escritos para conferir, e que não estavam nos testes, ele entendeu 71 de primeira e 82 depois dos ajustes.
- **Só o toque grava.** Escrever "sim" ou apertar Enter não grava, e os campos podem ser corrigidos antes. O que falta fica vazio, e ele pergunta em vez de adivinhar: a hora sem dizer se é da noite, ou duas pessoas com o mesmo nome.
- **A tela de baixo acompanha:** Início, Eventos, a página do encontro, Tarefas e Escalas mostram o que foi gravado, sem apagar o que a pessoa estava preenchendo.
- **A conversa continua:** depois de "coloca o Fulano na recepção do PG", "quem vai?" é daquele PG, e "já foi?" diz se gravou.
- **O que ele ainda não faz, ele diz,** e abre a tela certa: mudar ou cancelar encontro, trocar alguém da escala, enviar aviso ou convite, fazer a chamada, lançar dinheiro, cadastrar pessoa e outros.
- **O modelo não diz mais que fez.** Nos testes, ele respondia "O grupo foi criado" sem criar nada. Agora o app responde antes dele ao que reconhece, e as instruções dizem que ele só conversa.
- **Ele se mexe,** com três imagens feitas pela equipe: pisca ao se apresentar, mexe o bico enquanto escreve e faz um joinha quando o toque grava. Com movimento reduzido, fica parado.
- **Corrigido no caminho:** "Ver escala", tocado com a tela Escalas já aberta, trocava o endereço e mais nada. Valia também para o aviso de função que ficou sem ninguém.
- **Fica de fora:** o modelo entender o pedido, mais de um pedido por mensagem, corrigir o cartão escrevendo e desfazer.

### Feriados no calendário e quem vale a pena procurar (24/12/2026, `0052_aviso_acompanhamento.sql`)

Quem marcava um PG ou um retiro saía do app para conferir se caía num feriado. E o app já sabia qual visitante voltou e quem parou de vir, mas só contava a quem lembrava de perguntar (era a proposta D3). Desenho, regras e as fontes das datas em `docs/superpowers/specs/2026-12-24-feriados-e-acompanhamento-design.md`.

- **O calendário traz os feriados nacionais e os pontos facultativos federais.** No mês, o dia ganha um traço cheio para feriado ou tracejado para ponto facultativo, com a lista logo abaixo. "Feriados de 2026" abre o ano inteiro, com troca de ano, e tocar numa data leva ao dia.
- **O app calcula as datas,** de 2003 em diante, sem internet e sem cadastro. O que o governo decide a cada ano (o dia do Dia do Servidor e as emendas) fica numa linha por portaria, em `src/lib/shared/feriados.ts`. As de 2025 e 2026 estão lá. De 2027 em diante, os pontos facultativos aparecem como "previsto" até a linha do ano entrar.
- **Ao marcar um encontro num feriado,** o formulário e o cartão do Asa dizem qual é. Dá para marcar assim mesmo.
- **O Asa responde** "quando é o próximo feriado?" e "tem feriado em abril?", e entende "marca um PG no feriado às 19h".
- **Um aviso por dia para quem vê a frequência,** quando há alguém novo para procurar: o visitante que veio a 3 encontros em 60 dias ou quem completou 60 dias sem vir. Sai a partir das 8h, sem nomes, com as notificações da equipe ligadas. Cada um recebe a conta de quem acompanha, e cada pessoa entra uma vez.
- **"Vale procurar", no alto da Frequência,** mostra os nomes e a última presença, mesmo com as notificações desligadas.
- **Uma regra só** para o aviso, a lista, o Asa e as Análises. Só conta como sumido quem está cadastrado há 60 dias ou mais e poderia ter vindo a pelo menos 3 encontros com chamada. Líder, conselheiro e conta desativada ficam de fora. Quando ainda não dá para avaliar, o Asa diz quantas pessoas são.
- **Corrigido no caminho:**
  - Quem se cadastrou ontem aparecia no Asa e nas Análises como "sem presença em 60 dias". E a presença valia pelo dia em que a chamada foi registrada, não pelo dia do encontro.
  - Sem nenhum encontro marcado, ou com um filtro sem resultado, o calendário sumia.
  - A Semana abria sempre na primeira do mês, e não no dia escolhido.
  - A abertura do app ia passar do limite de peso. A busca rápida (`Ctrl+K`) agora só baixa quando alguém a abre, e o JS inicial caiu para 97,4 KB.
- **Fica de fora:** feriados estaduais e municipais (proposta D30) e datas comemorativas.

### Publicar pelo Windows (24/12/2026, sem migração)

O `npm run deploy:firebase` parou com erro num computador com Windows, logo depois do [PR nº 13](https://github.com/DelcioFDNeto/EaglesApp/pull/13). Dois módulos do assistente tinham o nome de um componente e só mudavam na maiúscula (`conversa.svelte.ts` e `Conversa.svelte`), e o Windows não diferencia uma da outra. O CI roda em Linux e não viu.

- **Os dois mudaram de nome,** e um teste falha se outro par igual aparecer.
- **O guia pede `npm ci` antes de publicar** ([`DEPLOY.md`](../DEPLOY.md) §3), para o computador usar as mesmas bibliotecas dos testes.

### Foto enquadrada, voz, privacidade da IA e emblemas (24/12/2026, `0053_registro_da_ia_sem_texto.sql` e `0054_emblemas.sql`)

A foto de perfil era cortada no centro, sem perguntar. O Asa só lia. Ninguém tinha seguido, dado por dado, o que a IA recebe. E o app comemorava sempre as mesmas quatro coisas. Desenho em `docs/superpowers/specs/2026-12-24-foto-audio-privacidade-emblemas-design.md`; regras EM-01 a EM-13 em [`docs/02`](02-modulo-02-pessoas-ciclo-2.md).

- **A pessoa enquadra a foto de perfil** antes de enviar: arrasta, aproxima e vê o círculo das listas. Vale no perfil e nos primeiros passos. "Ajustar enquadramento" acerta a foto que já está no perfil.
- **O Asa ouve:** um microfone na conversa, até 30 segundos por vez. O que ele entendeu vai para o campo, e a pessoa confere antes de enviar. Quem ouve é só um modelo do nosso servidor, mesmo se um serviço de fora responde à conversa, e nada fica guardado. Sem um modelo que ouça, o microfone não aparece ([`DEPLOY.md`](../DEPLOY.md) §2.9).
- **Emblemas:** patches que a pessoa ganha por algo que fez no app, que confere sozinho, ou fora dele, entregues pela liderança com um motivo. A equipe começa com 16. Cada primeiro passo dá o seu, o perfil mostra os da pessoa e o que falta fazer para os outros, e ela escolhe até três para a carta de jogador.
- **A liderança personaliza** em `/emblemas`: cria e muda nome, regra, símbolo, forma e cor, com o desenho à vista; para de entregar; apaga; entrega a várias pessoas. Mudar a regra não tira de quem já tem.
- **As quatro conquistas viraram emblemas,** com o dia de cada uma. Continua sem pontos, níveis, ranking nem comparação.
- **O que a IA recebe foi conferido coluna por coluna do banco,** e um teste passou a vigiar: uma coluna nova que comece a sair derruba o teste. O que se achou, e foi fechado:
  - A tela do Asa mostrava a qualquer líder ou conselheiro os avisos e as atas que outras pessoas pediram à IA.
  - Apelido, responsável, familiares, quem está na fila de cadastro e quem foi digitado na premiação iam pelo nome, se alguém os escrevesse. CPF sem pontos, CEP, chave Pix e perfil de rede social também passavam.
  - O nome de um menor com a data de nascimento só no perfil podia aparecer na resposta.
  - As sugestões vencidas, com nomes, e o tema dos avisos ficavam no banco para sempre. Agora a sugestão some em 7 dias, e o registro de uso, em 90.
  - O OpenRouter recebia o nome e o endereço do app.
- **O que não dá para fechar num serviço de fora:** o nome de quem não está em lugar nenhum do app e um endereço sem número vão como foram escritos. Com o modelo do nosso servidor, nada sai da VPS. E a cota gratuita do Gemini permite ao Google usar e ler as mensagens ([termos](https://ai.google.dev/gemini-api/terms)): Configurar IA avisa.
- **Corrigido no caminho:**
  - Trocar a foto no meio da edição do perfil apagava o que já tinha sido digitado nos outros campos.
  - O Asa não reconhecia "Vitor" para quem está no cadastro como Victor. Agora compara pelo som.
- **Falta conferir:** num celular de verdade, o microfone com o app instalado e o aviso de "instalado" de cada navegador; na VPS, se o modelo baixado ouve.
- **Fica de fora:** ver os emblemas dos colegas, pedir ao Asa que entregue um emblema e emblema com imagem enviada (propostas D31 a D33).

### Draft, Hall dos Líderes e Aniversariantes (25/12/2026, `0055_hall_dos_lideres.sql`)

O sorteio aparecia todo de uma vez, membro e líder viam quase a mesma tela, e ninguém dizia por onde começar. O Hall contava os troféus, mas não quem liderou. Os aniversários eram uma lista. Desenho em `docs/superpowers/specs/2026-12-25-draft-hall-dos-lideres-aniversariantes-design.md`; regras HL-01 a HL-10 e as do Draft em [`docs/02`](02-modulo-02-pessoas-ciclo-2.md).

**Draft (`/draft`)**, em três abas:

- **Times:** o Draft mais recente chega fechado. "Revelar meu time" abre uma cena em tela cheia: a cada rodada, uma carta vira na mesa de cada time, e a de quem assiste é a última. "Ver os times" pula a cena, e "Pular para o fim" está sempre à vista. A liderança pode apresentar na TV, no ritmo do toque, e convidar pelo WhatsApp com um link que não conta quem caiu onde.
- **Elenco:** cada pessoa é uma carta com foto e naipe, que diz no que ela é boa (Físico, Bíblico, Mental, Coordenação ou Coringa). Tem busca, filtro por naipe e comparação de até três pessoas, e a carta vira para mostrar as notas. A média não aparece na frente. A liderança avalia uma pessoa ou todas em sequência.
- **Montar:** vem tudo respondido, e um toque monta. Na mesa, a pessoa se muda ou se troca com um toque, ou arrastando com o mouse, e o equilíbrio muda na hora. "Outra combinação" mostra as outras divisões possíveis.
- **A conta do equilíbrio ficou mais rápida:** com 80 pessoas em 8 times, de 345 ms para 2 ms na máquina de desenvolvimento, com o mesmo resultado em 1.500 turmas sorteadas.

**Hall dos Líderes (`/hall-da-fama?aba=lideres`):**

- **O mural:** quem lidera hoje sob dois focos de luz e, abaixo, quem já liderou, numa linha do tempo que se acende conforme a página desce. O retrato tocado vem para perto, com os períodos numa régua de anos, a frase e a história.
- **Quem lidera ou liderou pelo app entra sozinho,** pelos mandatos da tela Liderança. A liderança acrescenta quem veio antes, com ou sem cadastro no app: a foto enquadrada, até 6 períodos (o mês é opcional), a frase e a história.
- **Sem comparação:** a ordem é a do tempo, e o app não diz quem ficou mais. O Master não aparece, e uma nomeação feita por engano pode ser escondida.
- O tour e o Asa já indicam o mural.

**Aniversariantes (`/aniversariantes`):**

- **O mês em rostos:** no calendário, o dia do aniversário é a foto de quem faz. Tocar nele leva até a pessoa na lista, que continua por subgrupo.
- **A festa de hoje:** a pessoa aparece atrás de um bolo com cinco velas. A luz da sala baixa e elas se acendem; ao soprar, a luz volta e o confete cai. Ao lado, "Dar os parabéns", para quem já via o telefone, e "Avisar a equipe", para a liderança. Quando não é hoje, o topo diz quem é o próximo e quantos dias faltam.

**Desempenho:** cada cena, carta aberta, comparação e formulário só baixa quando alguém usa. No Chrome, com o processador 4 vezes mais lento, as três telas ficaram perto de 60 quadros por segundo. A abertura do app cresceu 0,5 KB.

- **Corrigido no caminho:**
  - Quem nasceu em 29 de fevereiro nunca era lembrado em ano comum. Agora o lembrete e a festa são no dia 28.
  - O calendário dos aniversariantes sumia a cada troca de mês, até o outro chegar.
  - No mesmo aparelho, quem entrava logo depois de outra pessoa sair podia cair na tela em que ela estava, ou ter a sessão nova encerrada, por causa de um pedido da sessão anterior ainda no caminho. Só atrapalhava: o que cada um pode ver continuava sendo decidido pelo servidor.
  - No computador, "Aparelhos", "Senha" e "Sair", no pé do menu lateral, apareciam cortados.
- **Falta conferir:** num celular de verdade, o arraste, o som da revelação e o ritmo das animações; com leitor de tela, a cena da revelação e o mural; na TV, a apresentação do Draft.
- **Fica de fora:** avisar no app quando sai um Draft novo (proposta D34).

### Tour guiado por papel e troca de abas (25/12/2026, sem migração)

O tour apontava para o topo de cada tela e falava do módulo em geral. Nenhum botão era explicado, nada dizia o que muda de um papel para outro, e a tela piscava a cada troca. Desenho em `docs/superpowers/specs/2026-12-25-tour-guiado-por-papel-design.md`, com as regras TG-01 a TG-07.

- **Botão por botão, só com o que o papel abre:** o roteiro sai das permissões. O visitante passa por 6 módulos e uns 60 botões; o membro, por 14 módulos; o conselheiro, por 17; o líder, por 19 módulos e mais de 300 botões, com o Asa ligado. Cada módulo começa dizendo para que serve e o que a pessoa pode fazer ali, e o que é com a liderança.
- **O botão que não está na tela também é explicado,** com "Aparece quando…", no fim de cada tela.
- **Nenhuma tela esquecida:** um teste falha quando uma tela do app não está no tour nem na lista das que ficam de fora, com o motivo de cada uma (as de antes de entrar, as cenas e os formulários que um botão já explicado abre).
- **Tocar num botão durante o tour explica o botão,** e não aperta. Ninguém cancela um encontro para descobrir o que "Cancelar evento" faz.
- **A capa é o índice:** acha um botão pelo nome, continua de onde a pessoa parou, abre um módulo ou explica a tela em que ela está. "Explicar esta tela" também está na busca rápida.
- **A luz vai de um botão a outro** e acompanha a rolagem. No computador, a explicação fica ao lado do botão, também na janela baixa de um notebook; no celular, em um cartão acima da barra, ou à direita com o aparelho deitado. "Próximo" não muda de lugar, e o tour pode passar sozinho, no tempo da leitura.
- **Trocar de aba, no app inteiro:** o conteúdo novo entra do lado para onde a pessoa andou. Pelo teclado e com movimento reduzido, a troca é na hora.
- **O tour rápido de quem chega** continua com 5 paradas, na tela nova.
- **Desempenho:** no Chrome, com o processador 4 vezes mais lento, o tour ficou entre 56 e 58 quadros por segundo, no celular e no computador. O roteiro e a tela dele só baixam na primeira abertura. A abertura do app cresceu 0,6 KB, pela troca de aba, que também está no Menu.
- **Corrigido no caminho:**
  - "Meu perfil", "Aparelhos conectados" e "Preferências" apareciam no menu do visitante, mas o servidor recusava. Os dois últimos abrem e guardam; o perfil diz quando abre e leva à senha e aos aparelhos.
  - O cartão do emblema novo aparecia por cima do que o tour explicava. Agora ele espera o tour fechar.
  - A página dos áudios da cerimônia, com algum áudio enviado, passava da largura da janela entre 900 e uns 1.120 px. Os quatro momentos agora cabem, e o nome comprido de um áudio quebra a linha.
- **Falta conferir:** num celular de verdade, o ritmo da luz, o cartão com o aparelho deitado e o "voltar" do Android, que deve fechar o tour sem sair do app; com leitor de tela, o tour inteiro.

### Os 17 defeitos da auditoria (26/12/2026, sem migração)

A [auditoria](09-auditoria-visual-animacoes-funcoes.md) de 26/12/2026 achou 17 defeitos. Todos foram corrigidos, e cada um ganhou um teste que falhava antes da correção, a maior parte no E2E `36-dezessete-defeitos`.

- **Chamada com internet lenta:** quem foi marcado sai da lista na hora e não volta, mesmo que uma resposta antiga chegue depois. Se a presença não for gravada, o motivo aparece ao lado da pessoa, e ela continua à vista ainda que a busca mude.
- **Comparecimento:** quando ninguém confirmou pelo app, aparece "—" no lugar de 0%.
- **Encontro em andamento:** fica no Início e no menu, com o selo "Agora", até terminar. Sem hora de término, por 3 horas, a mesma regra que já encerrava as respostas. Uma campanha do mês inteiro não esconde o PG da semana.
- **Último aviso:** o servidor procura entre os avisos que são para a pessoa, e não entre os 10 mais novos da equipe. A lista de Avisos tinha um corte igual, nos 50 mais novos, e também mudou.
- **Página do encontro:** "Remover" pergunta antes de apagar o anexo. Reativar um encontro de série encerrada pergunta se volta só ele ou os próximos também. O QR Code do check-in sai da tela quando vence.
- **No celular:** o aviso rápido e o cartão de emblema tocados com o dedo voltam a sair sozinhos, e a gaveta fecha com um peteleco mesmo depois de descer devagar.
- **Sem internet:** a cópia do Início, do perfil e dos aparelhos conectados não vence mais, e a tela diz de quando ela é. O menu não chama de próximo um encontro que já terminou. As telas que diziam "não há nada" sem saber agora dizem que não carregaram, com o motivo e "Tentar de novo".
- **Em português:** endereço que não existe, tela que não baixou e subgrupo que não existe têm cada um a sua frase.
- **Sair da conta** descarta o que ainda estava carregando.
- **Busca rápida:** a lista acompanha as setas. "Visitados recentemente" guarda também o Hall, os Emblemas e os Aniversariantes.
- **Hall:** duas cores e um tamanho de letra usavam variáveis que não existem. Um teste agora confere todas as do app.
- **Abertura do app:** as correções somaram 2,4 KB ao JavaScript do Início, que passou do limite de 100 KB. A grade do Menu do celular agora baixa logo depois da abertura, com o app parado, e a abertura ficou em 97,0 KB. A gaveta abre no toque mesmo que a grade ainda esteja chegando. Em 4G lento, com o processador 4 vezes mais lento, a grade aparece 0,15 s depois do toque; tocando no instante em que a barra surge, 0,31 s.
- **Corrigido no caminho:**
  - A escala de um encontro podia aparecer com o nome de outro, se o pedido falhasse.
  - Trocar o filtro com internet lenta podia trazer de volta a lista do filtro anterior, em Tarefas, Notificações, Subgrupos e na auditoria.
  - Sem internet, o app dizia "Notificações automáticas desligadas" e "O assistente está desligado" sem o servidor ter dito isso.
  - Na busca rápida, o mouse parado onde a lista abre escolhia a opção debaixo dele, e o Enter podia abrir outra tela.
  - O erro ao responder se vai ao encontro aparece no formulário, e não no topo da página. "Desfazer" cabe na chamada em telas de 360 px.
- **Para publicar:** a API e o app. O encontro em andamento e o último aviso só mudam com a API nova; o resto está no app. Um funciona com a versão antiga do outro.
- **Falta conferir:** num celular de verdade, o toque nos avisos e o peteleco da gaveta; no iPhone e com leitor de tela, o conjunto.

### Abrir na hora, mesmo com sinal fraco (28/12/2026, sem migração)

O pacote 2 da [auditoria](09-auditoria-visual-animacoes-funcoes.md), só no app. As regras (AN-01 a AN-10), as medidas de antes e os caminhos descartados estão no [desenho](superpowers/specs/2026-12-28-abrir-na-hora-design.md).

- **Abertura:** o app e a última cópia do Início vêm do aparelho, sem esperar a rede. Com o servidor levando 2,5 s em cada resposta, o Início aparecia em 5,1 s, depois de 2,6 s de tela vazia. Agora aparece em cerca de 0,1 s, com qualquer demora do servidor (até 0,6 s num processador quatro vezes mais lento), e os dados novos entram no lugar quando chegam. Se demoram mais de meio segundo, a tela diz que está atualizando e de quando é a cópia.
- **Versão nova:** baixa em segundo plano e entra no toque seguinte num link, sem interromper o que a pessoa faz. Os arquivos da versão aberta ficam no aparelho até a publicação seguinte.
- **Um pedido só:** a moldura e o Início pediam os mesmos dados, cada um o seu.
- **Conexão parada:** a leitura desiste depois de 20 segundos sem resposta, e aparece "Tentar de novo". A gravação não desiste, para não deixar a dúvida se salvou.
- **App sempre atual:** quem volta ao app depois de 30 segundos, ou recupera a internet, encontra a tela atualizada, no mesmo lugar e sem perder o que digitava. Formulário já preenchido não muda.
- **"Tentar de novo" em todas as telas com dados:** 19 das 41 ainda não tinham. A página do encontro e o Hall dizem qual parte não veio. Um teste falha se uma tela nova nascer sem isso.
- **Nada abre sem estilo:** o estilo que falhou é pedido de novo na tentativa seguinte. Numa tela, uma falha só já bastava para ela abrir crua.
- **Telas que pulam:** nenhuma das 36 medidas passa de 0,02, no celular e no computador; o recomendado é até 0,1. O Menu aberto direto dava 0,50 e a ficha da pessoa, 0,23.
- **O que se gravou aparece na hora:** a tela relia tudo depois de salvar e, até a resposta chegar, seguia com os dados de antes. Com sinal fraco eram segundos em que quem editava de novo partia do que era velho, e salvar desfazia a mudança anterior.
  - Valia para a ficha da pessoa, os papéis, os tipos de evento e o subgrupo; a lista de estágios sumia até a resposta chegar. No perfil e na resposta de presença, o que já se digitava era trocado quando ela chegava.
  - Outra ação da mesma tela apagava o que ainda não estava salvo: criar um campo do cadastro desmarcava os obrigatórios, testar o WhatsApp apagava a configuração digitada, gerar o link de senha apagava o contato novo, e publicar um aviso desfazia a preferência mudada em seguida.
  - Uma edição do Outside já salva era dada como perdida quando só a lista nova não vinha.
- **Corrigido no caminho:**
  - A página do encontro dizia "nenhuma responsabilidade", "nenhum anexo" e "nenhuma presença" quando a parte só não tinha chegado. O Draft fazia o mesmo com os Drafts guardados, e Administração → Cadastro, com os campos personalizados, que apareciam como desligados.
  - No Eagles Awards, sem a lista de áudios, o editor dizia que o som escolhido não existia mais. E um áudio já guardado voltava ao formulário se a lista falhasse em seguida, pronto para ser enviado duas vezes.
  - Duplicar um encontro que não carregou abria um formulário em branco, sem avisar.
  - No Hall, o ano que falhava continuava com erro mesmo depois de trocar de ano e voltar.
  - Em Comunicação, sem grupo geral no WhatsApp, o destino escolhido voltava ao primeiro a cada recarga.
  - Com sinal fraco, o Início, o perfil e os aparelhos conectados culpavam o servidor quando o que faltava era a internet.
  - No perfil, cancelar a edição deixava na tela o aviso do erro.
- **Peso da abertura:** 98,7 KB, de um limite de 100 KB. O app guarda cerca de 3,8 MB no aparelho por versão, 1,3 MB pela rede.
- **Para publicar:** só o app. Esta versão já aparece na primeira abertura, que ainda espera a rede; o app abre do aparelho da segunda em diante. Das próximas publicações em diante, a primeira abertura mostra a versão anterior, enquanto a nova baixa. Ao trocar o endereço da API, o antigo precisa ficar no ar por alguns dias ([`DEPLOY.md`](../DEPLOY.md#6-trocar-o-sslipio-por-um-domínio-próprio) §6).
- **Falta conferir:** num celular de verdade, com sinal fraco de verdade; no iPhone, a abertura e a troca de versão com o app instalado.

---

## 2. Onda 3 — Cadastro Configurável, Consentimento LGPD e Fluxos de Comunidade (✅ concluída em 30/11/2026)

> Mantido como registro do escopo. O que foi entregue está na seção 1; as decisões de implementação estão abaixo dos critérios.

| Item                                        | Origem (`ESCOPO.md` / ADRs) | O que precisa ser construído                                                                                                                                                                                                          | Dependências e notas técnicas                                                                                                                   |
| ------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Campos personalizados e obrigatoriedade** | §11, §21                    | Schema (`custom_field_def` e `custom_field_value`), configuração de obrigatoriedade dos campos padrão pela liderança, criação de campos personalizados (texto, número, seleção, booleano, data) e preenchimento em `/perfil` e ficha. | Ativar via flag `campos_personalizados` (já existe no catálogo de `src/lib/server/bootstrap/catalogo.ts` como `false`).                         |
| **Consentimento parental LGPD completo**    | §11, ADR 0003 (RN-30–RN-35) | Tabela `consent`, registro por categoria (`dados_cadastrais`, `foto`, `compartilhamento_externo`, `uso_ia`), UI na ficha `/pessoas/[id]` e rotina transacional de exclusão/anonimização ao revogar consentimento.                     | Cuidar das cascatas permitidas pelos gatilhos de históricos append-only e limpeza de `file_asset` vinculados a foto quando revogado.            |
| **Estágios de caminhada configuráveis**     | §10                         | Substituir a `CHECK` constraint rígida (`visitante`, `recorrente`, `membro`) em `person_profile` (`0002_modulos_02_06.sql`) por tabela configurável de estágios (ordem, cor, promoção e papel padrão) editável em `/admin`.           | Migração SQL deve preservar os 3 estágios atuais sem quebrar histórico nem rotas existentes.                                                    |
| **Anúncios direcionados por papel RBAC**    | §15                         | Expandir `audience_scope` em `announcement` (`0004_modulo_08_comunicacao.sql`, hoje `'all' \| 'group' \| 'status'`) para incluir `'role'`, permitindo publicar avisos apenas para determinados papéis (ex.: Conselheiros, Líderes).   | Validar no servidor quem pertence ao papel alvo para não vazar anúncios restritos no feed nem nas notificações.                                 |
| **Seção "Minha frequência" em `/perfil`**   | §9, `README.md`             | Exibir no próprio perfil do membro/usuário seu resumo e histórico recente de presença em PGs e encontros.                                                                                                                             | A API (`GET /api/frequencia/pessoa/[id]`) já existe; requer apenas integração na tela `src/routes/perfil/+page.svelte` respeitando RBAC `self`. |

### Critérios de aceite da Onda 3 — situação

- ✅ `custom_field_*` bloqueado quando `campos_personalizados = false` e auditado em `audit_log` quando alterado (`custom_field.criado`, `custom_field.atualizado`, `person.campos_atualizados`, `settings.alterada`).
- ✅ Revogação de consentimento remove imediatamente dados/mídias cobertos, testada em PGlite sem violar integridade referencial (`tests/integration/api-onda3.test.ts`).
- ✅ Migração de estágios compatível com `visitante` / `recorrente` / `membro` (as suítes de jornada, convite e semente seguem verdes).
- ✅ `rotas-declaram-permissao.test.ts` (7 rotas novas), `migracoes-batem-com-schema.test.ts`, `svelte-check` sem erros, `prettier --check` e builds SPA/API.

### Decisões tomadas na implementação (para revisão da liderança)

1. **Obrigatoriedade não barra o conselheiro.** Campo obrigatório vale quando a própria pessoa salva o perfil; quem cadastra outra pessoa vê a pendência, mas grava. Motivo: o primeiro contato tem só o nome (§10/§11).
2. **Menor sem consentimento não tem pendência** de contato/família — são campos que ele nem pode ter.
3. **IA mais restrita que antes:** menores sem `uso_ia` agora ficam fora das análises (antes entravam pseudonimizados). A resposta informa quantos ficaram de fora (`foraPorConsentimento`). _Revisto em 10/12/2026: o menor volta às análises, sempre como código, e `foraPorConsentimento` saiu._
4. **Revogar `dados_cadastrais` de menor apaga a conta de acesso** (o e-mail/telefone de login é dado cadastral); de adulto, a conta fica.
5. **Consentimento só é registrado com data de nascimento conhecida** — é ela que define se quem consente é o responsável ou o titular.

---

## 3. Onda 4 — Recorrência de Agenda, Ações de Ata, Aprovação Financeira e IA Conversacional (✅ concluída em 30/11/2026)

> Mantido como registro do escopo. O que foi entregue está na seção 1.

| Item                                             | Origem (`ESCOPO.md`) | O que precisa ser construído                                                                                                                                                                   | Dependências e notas técnicas                                                                                                |
| ------------------------------------------------ | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **Eventos e PGs recorrentes (RRULE)**            | §8                   | Suporte a séries (`semanal`, `quinzenal`, `mensal`) na criação de eventos/PGs, edição ou cancelamento de uma ocorrência vs. série futura, sem perder histórico de RSVP de datas passadas.      | Recomenda-se materializar ocorrências futuras em janela controlada ou vincular por `series_id` para manter chamadas simples. |
| **Tarefas / ações extraídas de atas**            | §20 (Reuniões)       | Evoluir o resumo de atas do assistente para criar e acompanhar itens de ação (responsável, prazo, status aberto/concluído e vínculo com evento ou subgrupo).                                   | Depende apenas de nova tabela simples de tarefas e endpoints protegidos por `authorize()`.                                   |
| **IA com perguntas abertas sob RBAC estrito**    | §20 (Administração)  | Consulta em linguagem natural no `/assistente` restrita estritamente ao escopo do usuário (`policy.ts`), com provedor LLM externo opcional por variável de ambiente e fallback determinístico. | Garantir pseudonimização antes de qualquer envio externo (quando configurado) e nunca expor dados fora do escopo RBAC.       |
| **Aprovação configurável de despesas em etapas** | §16                  | Fluxo opcional e configurável em múltiplos níveis (`Membro → Conselheiro → Líder`) antes da efetivação/aprovação da despesa no livro-caixa.                                                    | Respeitar os gatilhos de imutabilidade de `finance_transaction` (centavos inteiros e estorno único).                         |
| **Chamada rápida com busca na equipe toda**      | §9, `README.md`      | Campo de busca instantânea e filtro por subgrupo na tela de chamada de eventos grandes (retiros, cultos ou PGs com muitos visitantes).                                                         | Melhoria focada em frontend (`/frequencia` e `/eventos/[id]`) sem mudança estrutural obrigatória de banco.                   |

### Critérios de aceite da Onda 4 — situação

- ✅ Séries criam, estendem e editam ocorrências sem perder RSVP do passado e sem duplicar (`tests/integration/api-onda4.test.ts`, `tests/unit/onda4.test.ts`).
- ✅ Despesa só entra no saldo após a última etapa; decisões intermediárias append-only; trilha de auditoria da decisão final mantém os nomes de antes (`finance.transaction_approved` / `_rejected`).
- ✅ O caminho com LLM foi testado com provedor falso: o que sairia do servidor não contém nomes, contatos nem dados de tópicos sem permissão (hoje em `tests/integration/api-ia-conversa.test.ts`). Nenhum teste chama a API real.
- ✅ `rotas-declaram-permissao.test.ts` (4 rotas novas), `migracoes-batem-com-schema.test.ts`, `svelte-check` sem erros, `prettier --check` e builds SPA/API.

### Decisões tomadas na implementação (para revisão da liderança)

1. **Etapas por valor, padrão igual ao de antes.** Sem configurar, toda despesa de quem não aprova passa só pela liderança (como na Onda 2). A revisão do conselheiro é opcional.
2. **Liderança pode pular a revisão do conselheiro** ao aprovar (conclui as etapas restantes de uma vez). Se a regra tiver de ser estrita, é uma mudança pequena.
3. **Pedido de membro sempre passa por alguém**, mesmo abaixo dos limites.
4. **Tarefas sem subgrupo são da equipe toda**: só quem tem alcance global cria ou edita.
5. **A pseudonimização de texto livre troca qualquer parte de nome** (3+ letras, sem acento) por marcador — pode trocar uma palavra comum que coincide com um sobrenome; preferimos isso a deixar um nome sair. No chat, desde 07/12/2026, referências bíblicas e uma lista fixa de nomes bíblicos e palavras comuns são exceção (ver "Chat com IA no Assistente").
6. **Série sem fim**: 90 dias à frente, estendida automaticamente; a edição "desta em diante" vale também para as ocorrências que ainda vão nascer (elas copiam a última).

---

## 4. Infraestrutura, Operação, Design e Qualidade Contínua (Externos / Pós-Onda)

Estes itens dependem de serviços externos, decisões operacionais ou validação presencial em piloto — podem ser executados independentemente da Onda 3 ou Onda 4:

1. **Destino externo de backup na VPS (`DEPLOY.md` §7.1 / `deploy/backup/backup.sh`):**
   - Atualmente o backup diário já executa `pg_dump`, valida restaurando em `eagles_verificacao_backup` e criptografa em GPG AES-256, mas falha intencionalmente ao final por ausência de destino externo.
   - Falta cadastrar na VPS (Easypanel) as variáveis de **Backblaze B2** (`BACKUP_B2_*`) **ou** `BACKUP_RCLONE_CONF` + `BACKUP_DESTINO`.
   - Sem destino externo, as fotos e os vídeos dos Momentos também ficam só na VPS.
2. **Domínio próprio substituindo `sslip.io` (`DEPLOY.md` §6):**
   - Opcional; atualizar DNS, `PUBLIC_API_URL`, `ORIGIN` e configuração do proxy quando houver domínio definitivo.
3. **Marca e ícones vetoriais (SVG) (`DESIGN.md` / `README.md`):**
   - Cabeçalho, favicon e ícones PWA já saem da logo em alta (04/12/2026). Falta só a versão vetorial em cores, para impressão grande.
4. **Serviço de mídias no primeiro deploy (`DEPLOY.md` §2.8):**
   - Gerar `MIDIAS_CHAVE` e `MIDIAS_LINK_SEGREDO` (`openssl rand -hex 32` cada uma, diferentes) e cadastrar no Easypanel.
   - Conferir o build de `deploy/midias/Dockerfile` (não há registro de que a imagem já tenha sido construída; o ambiente onde ela foi escrita não tinha Docker) e se a API continua respondendo no domínio: não verificamos como o Easypanel trata a rede `internal` do serviço.
   - Enquanto ele não estiver no ar, as imagens de anexos já guardadas continuam com os dados do celular. Os comprovantes e termos não dependem dele.
5. **Auditoria WCAG automatizada e piloto real (`README.md` / `docs/adr/0002-escopo-mvp.md`):**
   - A suíte E2E de fluxos críticos (`npm run test:e2e`, `playwright.config.ts` + `tests/e2e/`) já roda ponta a ponta contra Vite + PGlite sem Docker, e o E2E `13-acessibilidade-wcag` confere a estrutura WCAG das rotas centrais; resta auditar o contraste WCAG AA de todas as telas (hoje ele é medido só nos dias fora do mês do calendário).
   - Validar calibração de regras e usabilidade com dados reais durante o piloto de 3 semanas em um PG.

---

## 5. Lembrete operacional para publicar

O app no ar é o da `main` de 26/12/2026 (`469aba6`), com as correções dos 17 defeitos da auditoria. A API foi publicada em 25/12/2026, com as migrações até a `0055`, segundo a equipe; não há registro das que vieram com o tour e com as correções, e o [`DEPLOY.md`](../DEPLOY.md#estado-da-produção-conferido-em-28122026) mostra como conferir. Por publicar: a API com as correções, se ainda não estiver no ar, e o app que abre na hora (§1). Nenhum dos dois tem migração.

**O que a API no ar faz sozinha:**

- Apaga as sugestões da IA vencidas (7 dias) e o registro de uso com mais de 90 dias.
- Troca as fotos guardadas de comprovantes, termos e anexos pelas versões sem localização (§1). **Essa troca não tem volta**, a não ser por um backup.

**O que falta conferir em produção:**

1. `/api/health`, um login, o e-mail de "esqueci minha senha", o envio de uma foto nos Momentos de um evento e, se havia fotos para limpar, a linha `fotos guardadas` no log da API (`DEPLOY.md` §2.8). O e-mail merece atenção: a biblioteca que envia mudou em 22/12/2026 e só foi testada com um servidor de e-mail simulado. Sem e-mail configurado nem envio direto pelo WhatsApp, o pedido aparece para a liderança em Administração → Contas.
2. As duas chaves do serviço de mídias no Easypanel, `MIDIAS_CHAVE` e `MIDIAS_LINK_SEGREDO` (§2.8). Sem elas, o resto do app funciona; ficam desligados os Momentos, a arte do convite, as imagens dos anexos e a foto de quem não tem cadastro no Eagles Awards, e as imagens de anexos já guardadas não são limpas.
3. Para os lembretes e alertas chegarem, "Notificações e lembretes" ligada em Administração → Funcionalidades, e as chaves em "Alertas Web Push (VAPID)" (Integrações, só o Master). Sem isso, o app não oferece os alertas a ninguém.
4. Opcional: o modelo local (`DEPLOY.md` §2.9) e o vigia no n8n (§2.10). Sem eles, o assistente não ouve e responde só o que está no banco, se "Asa (assistente de IA)" estiver ligado em Funcionalidades.

**Para a próxima publicação,** a ordem é sempre esta (detalhes no [`DEPLOY.md`](../DEPLOY.md)):

1. Conferir no log do backup a mensagem `restauração conferida` do dia (§7).
2. Subir primeiro a **API na VPS**. As migrações novas rodam sozinhas quando ela sobe; se alguma falhar, a API não sobe.
3. Publicar o **app no Firebase Hosting** (`npm run deploy:firebase`), no mesmo dia.
4. Conferir as duas versões e atualizar o estado da produção no [`DEPLOY.md`](../DEPLOY.md#estado-da-produção-conferido-em-28122026) e aqui.

---

## 6. Possíveis incrementos e upgrades

Levantados em 22/12/2026, lendo o código e os requisitos. **São propostas: nada aqui está decidido nem começou.** O tamanho (pequeno, médio ou grande) estima o esforço; não é prazo. RF e RNF são os requisitos de [`docs/00`](00-descoberta-e-arquitetura.md).

### 6.1 Por onde começar

1. **Rodar os testes de ponta a ponta no CI (B2), fazer a `main` exigir o CI verde (B6) e ligar um monitor de fora da VPS (C3).** São pequenos e avisam cedo quando algo quebra.
2. **Os pacotes 3 a 5 da auditoria de 26/12/2026**, sobre visual, animações e funções, em [`docs/09`](09-auditoria-visual-animacoes-funcoes.md). O próximo é o dia do encontro. Os dois primeiros estão feitos (§1).
3. **Uso sem internet de verdade (C2).** O app já abre na hora com sinal fraco; falta responder e fazer a chamada sem sinal. É um dos maiores trabalhos.

### 6.2 Atualização das bibliotecas

A1 a A3 foram feitas em 22/12/2026 (§1, "Bibliotecas atualizadas"). O `npm audit` ainda aponta 11 avisos: 2 críticos, 1 alto, 5 moderados e 3 baixos.

- **Os 2 críticos** são do Vitest e do tinypool, que rodam os testes e não vão para o servidor.
- **O alto** é do SvelteKit, que entra na API e no app. São quatro falhas, em recursos que o projeto não usa: formulários com `use:enhance`, páginas pré-geradas e funções remotas. A versão 2 não tem correção.
- **Quatro moderados** vêm do drizzle-kit, que só roda na máquina de quem desenvolve. A versão estável mais nova ainda os tem, e a única saída do `npm audit` é voltar para a 0.18.1.
- **As bibliotecas que o servidor instala** não têm nenhum (`npm audit --omit=dev`).

| Nº  | Upgrade                                            | O que corrige                                              | Situação    | Tamanho |
| --- | -------------------------------------------------- | ---------------------------------------------------------- | ----------- | ------- |
| A4  | Vitest 3 → 5                                       | Os 2 críticos e 1 moderado, só em desenvolvimento e no CI  | Não testado | Médio   |
| A5  | SvelteKit 3, Vite 8 e TypeScript 7, um de cada vez | O alto e os 3 baixos                                       | Não testado | Grande  |
| A6  | Capacitor 7 → 9                                    | Nada urgente; só faz sentido quando o APK for gerado (D13) | Não testado | Médio   |

### 6.3 Segurança e privacidade

A B1 foi feita em 22/12/2026 (§1, "Fotos de comprovantes e termos sem localização").

| Nº  | Proposta                                                | Por quê                                                                                                                                                                                                                                                                                                                                                                          | Tamanho |
| --- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| B2  | Testes de ponta a ponta no CI                           | Os 215 testes de navegador só rodam na máquina de quem lembra de rodar. Já aconteceu de uma tela mudar na `main` e o teste dela ficar para trás sem ninguém ver (o do Estúdio 3D, corrigido em 22/12)                                                                                                                                                                            | Pequeno |
| B3  | Segundo fator e senha de novo em ações sensíveis        | RF-01.5. O banco tem a coluna do segundo fator (TOTP), sem uso. Estornar um lançamento, mudar um papel ou excluir alguém não pede a senha outra vez; a confirmação de 15 minutos existe, mas só vale para trocar a senha provisória                                                                                                                                              | Médio   |
| B4  | Arquivos fora do banco                                  | Fotos de perfil, comprovantes, termos, anexos e imagens do Hall ficam dentro do Postgres em base64, que ocupa um terço a mais, e entram em todo backup diário. O serviço de mídias já guarda em disco e tem backup próprio, que só envia o que mudou                                                                                                                             | Grande  |
| B5  | Exigir HTTPS no APK                                     | `capacitor.config.ts` permite conexão sem criptografia (`cleartext: true`). Desligar antes de gerar o primeiro APK                                                                                                                                                                                                                                                               | Pequeno |
| B6  | Fazer a `main` exigir o CI verde                        | A `main` aceita envio direto, e o CI não barra nada. De 16/12 a 21/12, os 7 envios seguidos falharam na formatação, uma das primeiras etapas, e por isso tipos, testes e build não rodaram ali. Resolve com uma regra de proteção no GitHub, gratuita em repositório público                                                                                                     | Pequeno |
| B7  | Decidir se o repositório fica público                   | Hoje qualquer pessoa pode ler o código, esta documentação e o endereço do servidor. Em 22/12, uma busca pelos formatos mais comuns de chave e senha não achou nada nos arquivos nem no histórico. Se a ideia é ser só da equipe, basta mudar para privado: o Easypanel passa a precisar da conta GitHub conectada (`DEPLOY.md` §2), e a regra do B6 passa a exigir um plano pago | Pequeno |
| B8  | Limpar as fotos antigas de perfil, do Hall e das fichas | Até 22/12/2026, a foto que já chegava em WebP pequeno era guardada com a localização, se tivesse. Agora toda foto nova é refeita, mas a limpeza das guardadas (§1) não olha esses três lugares                                                                                                                                                                                   | Pequeno |
| B9  | Apagar a observação da presença na anonimização         | Quem tem histórico não é apagado, é anonimizado: o nome e o contato saem. A observação que a pessoa escreveu ao responder a um encontro continua guardada                                                                                                                                                                                                                        | Pequeno |
| B10 | Decidir se a auditoria mostra o Master                  | O app esconde o Master das listas da equipe, mas Administração → Auditoria mostra aos líderes o nome dele, por exemplo quando ele entra no app                                                                                                                                                                                                                                   | Pequeno |
| B11 | Ver o que a IA recebe                                   | O teste garante o que sai, mas ninguém vê acontecer. Uma tela só do Master mostraria uma pergunta de exemplo do jeito que ela chega ao provedor, já com os códigos                                                                                                                                                                                                               | Pequeno |

### 6.4 Correções, confiabilidade e uso no celular

A C1 foi feita em 22/12/2026 (§1, "Pedidos de acesso chegam à liderança"), a C8, em 23/12/2026 (§1, "Primeira semana"), e a C10, em 24/12/2026 (§1, "Assistente em todas as telas").

| Nº  | Proposta                              | Por quê                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Tamanho         |
| --- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| C2  | Uso sem internet                      | RNF-04 pede telas de leitura com cópia e fila de reenvio. Hoje só o Início, o perfil e os aparelhos conectados têm cópia, com a hora dela à vista, e o Início já abre com a dele (§1). A proposta é guardar também a última versão da agenda, das escalas e das tarefas, e pôr na fila a resposta de presença e a chamada feitas sem sinal                                                                                                                                                                                                                        | Grande          |
| C3  | Aviso quando algo quebra              | RNF-15. O vigia do n8n (§1) avisa quando a API, o banco ou o modelo cai, mas está na mesma VPS: se ela parar inteira, ele para junto. Um monitor de fora em `/api/health` é pequeno. Os erros continuam só no log do container; um registro com alerta é médio e precisa sair sem dados pessoais                                                                                                                                                                                                                                                                  | Pequeno a médio |
| C4  | Estado do sistema para o Master       | Nenhuma tela mostra quando foi o último backup, o que está parado na fila de envio ou quanto espaço as fotos e os vídeos ocupam. Hoje é preciso abrir os logs da VPS                                                                                                                                                                                                                                                                                                                                                                                              | Médio           |
| C5  | iPhone e Safari                       | Os testes automáticos abrem só o Chromium. O Playwright também roda o WebKit, a base do Safari. O check-in pela câmera depende do leitor de QR do navegador (`BarcodeDetector`), e o botão só aparece onde ele existe                                                                                                                                                                                                                                                                                                                                             | Médio           |
| C6  | WhatsApp com a aba bloqueada          | Os botões que abrem o WhatsApp em outra aba não avisam quando o navegador bloqueia a aba. Visto no código, sem teste num aparelho                                                                                                                                                                                                                                                                                                                                                                                                                                 | Pequeno         |
| C7  | Cerimônia no computador do telão      | No ambiente de teste, sem placa de vídeo, a montagem do troféu 3D travou a tela por mais de 2 segundos, e o feixe de luz termina numa linha reta no alto. Conferir no computador que vai ser usado antes de mexer                                                                                                                                                                                                                                                                                                                                                 | Pequeno         |
| C9  | Erro raro ao salvar                   | A API encerra a conexão parada com o Caddy depois de poucos segundos. Se o prazo vence com ela ocupada, e cada login a ocupa por cerca de 0,6 segundo, quem está salvando algo naquele instante recebe um erro 502 e precisa tentar de novo. Reproduzido em 23/12/2026 com o Caddy na frente de um servidor Node com o mesmo prazo, forçando a coincidência: 6 erros em 6 tentativas; com o prazo maior que o do Caddy, nenhum. Não há medida de quantas vezes isso acontece na produção. Resolve com uma variável no `docker-compose.yml` (`KEEP_ALIVE_TIMEOUT`) | Pequeno         |
| C11 | Aviso rápido atrás da folha aberta    | "Não foi possível salvar" e os outros avisos rápidos aparecem atrás da folha ou da janela que estiver aberta, e a pessoa só os vê ao fechar. Vale para o app inteiro: a janela do navegador fica sempre por cima. Visto em 24/12/2026                                                                                                                                                                                                                                                                                                                             | Pequeno         |
| C12 | Comando de voz em dois botões do topo | Para quem usa o app por voz, o atalho da busca e as iniciais do perfil têm um nome diferente do que está escrito neles. Achado por uma verificação automática em 24/12/2026                                                                                                                                                                                                                                                                                                                                                                                       | Pequeno         |
| C13 | Folga no peso da abertura             | O JavaScript que o Início baixa está em 98,7 KB, de um limite de 100 KB, e o CI falha acima dele. Já passou do limite duas vezes: em 24/12/2026 a busca rápida saiu da abertura para caber de novo, e em 26/12/2026 foi a vez da grade do Menu do celular. Há espaço para pouca coisa: uma novidade maior na abertura precisa de outro corte antes                                                                                                                                                                                                                | Médio           |
| C14 | Sino que para antes da hora           | No computador, quando chega a primeira notificação, o sino começa a balançar e para cedo: o fim da animação do número encerra também a dele. Visto no código em 28/12/2026, sem reproduzir. Cabe no pacote 4 da auditoria                                                                                                                                                                                                                                                                                                                                         | Pequeno         |

### 6.5 Novas funções

D1, D15 e D16 foram feitas em 22/12/2026; D17 a D22, em 23/12/2026; e D3 e D26, em 24/12/2026 (§1, "Do convite à resposta", "Ninguém esquece", "Primeira semana", "Vontade de voltar", "Telas de quem lidera", "O Asa age no app" e "Feriados no calendário e quem vale a pena procurar").

| Nº  | Proposta                                     | Por quê                                                                                                                                                                                                               | Tamanho |
| --- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| D2  | Escala que usa disponibilidade e talentos    | O cadastro pergunta dias, turnos e talentos, mas a sugestão de escala não usa essas respostas. A ficha mostra e ninguém consegue corrigir depois                                                                      | Médio   |
| D4  | Frequência: comparar períodos e exportar     | Pendente desde o Ciclo 4 (`docs/06`). A tela mostra um período por vez e não exporta                                                                                                                                  | Médio   |
| D5  | Pix na contribuição                          | O app registra o pagamento, mas não ajuda a pagar. Com a chave Pix da equipe, mostraria o "copia e cola" e o QR Code com o valor. A baixa continuaria manual; a conciliação automática (RF-08.12) depende de um banco | Médio   |
| D6  | Prestação de contas em PDF                   | RF-08.11 pede CSV e PDF, e só o CSV existe. Um resumo do mês pronto para mandar ao grupo                                                                                                                              | Médio   |
| D7  | Importar planilha e convidar várias pessoas  | RF-02.7. Hoje cada convite é gerado um por um                                                                                                                                                                         | Médio   |
| D8  | Assinar a agenda no celular                  | "Salvar na agenda" guarda um evento por vez e não acompanha mudanças. Um endereço de agenda por pessoa se atualizaria sozinho no Google Agenda e no iPhone                                                            | Médio   |
| D9  | Retrospectiva do ano                         | Ficou fora do Hall em 06/12, antes de existirem os Momentos. Agora dá para montar com as fotos, os PGs e os troféus do ano, na cerimônia ou no Hall                                                                   | Grande  |
| D10 | Avisar quando o Eagles Awards sair           | Hoje a publicação dos resultados não avisa ninguém                                                                                                                                                                    | Pequeno |
| D11 | Função dentro do subgrupo                    | A tela do subgrupo mostra a função de cada pessoa quando existe, mas nada no app permite definir uma                                                                                                                  | Pequeno |
| D12 | Exportar pessoas e baixar os próprios dados  | A permissão `person.export` existe sem nenhuma função ligada a ela. A LGPD dá a cada pessoa o direito de acessar os próprios dados, e hoje isso seria feito à mão                                                     | Médio   |
| D13 | APK e Play Store                             | O projeto Android ainda não foi gerado (`DEPLOY.md` §8). Vem depois de B5 e A6                                                                                                                                        | Médio   |
| D14 | Mais de uma equipe                           | As tabelas já separam por equipe (`team_id`), mas não há tela para criar ou trocar de equipe                                                                                                                          | Grande  |
| D23 | Saber em que etapa da ficha as pessoas param | Hoje só dá para contar as fichas que chegaram. Uma contagem por etapa, sem nome nem conteúdo, mostraria onde a ficha perde gente                                                                                      | Pequeno |
| D24 | Prévia própria do link da ficha no WhatsApp  | O link do cadastro aparece no grupo com a imagem e o texto gerais do app. Uma prévia só dele diria o que é e que o uso é interno                                                                                      | Pequeno |
| D25 | "Avisar quem me convidou" no fim da ficha    | Quem preenche diz quem convidou, mas a pessoa citada não fica sabendo. Um botão abriria o WhatsApp com a mensagem pronta                                                                                              | Pequeno |
| D27 | Perguntar sobre os documentos da equipe      | Atas, manuais e estatuto não ficam no app. Guardados nele, com quem pode ver cada um, o assistente acharia o trecho com a busca em português do Postgres e diria de onde saiu                                         | Grande  |
| D28 | Texto da Bíblia dentro do app                | Hoje a passagem abre em outro site. Depende de escolher uma tradução cuja licença permita                                                                                                                             | Médio   |
| D29 | Uso do assistente para o Master              | O registro já guarda quantas perguntas, de que assunto e quem respondeu, sem o texto. Nenhuma tela mostra                                                                                                             | Pequeno |
| D30 | Feriados do estado e da cidade               | O calendário traz só os nacionais, porque os outros mudam de lugar para lugar. A liderança cadastraria os da cidade uma vez, e eles se repetiriam todo ano                                                            | Pequeno |
| D31 | Ver os emblemas dos colegas                  | Hoje só a própria pessoa e quem pode abrir a ficha dela veem. Mostrar os três da carta a todos seria reconhecimento em público, mas abre a comparação que o app evita: quem tem poucos também aparece                 | Pequeno |
| D32 | O Asa entrega emblemas                       | "Dá o Mão estendida para o Fulano, ele ajudou na mudança" abriria o cartão preenchido, com o motivo. Hoje ele abre a tela                                                                                             | Pequeno |
| D33 | Emblema com imagem da equipe                 | O desenho é montado de formas, cores e símbolos prontos. Aceitar uma arte enviada pede limpeza da imagem, conferência de contraste e um corte na forma do patch                                                       | Médio   |
| D34 | Avisar quando sai um Draft novo              | Salvar um Draft não avisa ninguém: a liderança manda o link pelo WhatsApp. Uma notificação levaria direto à revelação, sem dizer o time                                                                               | Pequeno |

### 6.6 Arrumação

- **Atualizar o retrato do drizzle-kit:** ele parou na migração `0021`, e por isso `npm run db:generate` recria tabelas que já existem. As migrações seguintes foram escritas à mão.
- **Remover `infra/`:** é a estrutura antiga do M01, sem uso no deploy atual.
- **Refazer ou remover `docs/site/`:** é uma cópia em HTML da versão 0.1 do documento de arquitetura (18/08/2026). Em 22/12 ganhou um aviso de que está desatualizada.

Não entram na lista, por decisão já tomada: chat interno, ranking de presença e votação dos membros no Eagles Awards.
