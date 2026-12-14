# Roadmap das Próximas Ondas (Pós-Onda 4)

> **Baseline atual:** 14/12/2026 (`30b3dc5`) — **148** arquivos de rota da API (`src/routes/api/**/+server.ts`), **47** telas SPA (`src/routes/**/+page.svelte`), **41** migrações SQL (`0000`–`0040`), **66** tabelas no schema e **126** suítes de testes automatizados (**61** de integração com PGlite + **65** de unidade, **1.255** testes), além de **15** arquivos de testes de ponta a ponta (Playwright, **55** testes). JS inicial do Início: **90,6 KB** comprimido (limite de 100 KB, RNF-03).
>
> Baselines anteriores: Onda 4 (30/11/2026) — 89 rotas, 29 telas, 18 migrações, 52 tabelas, 46 suítes, 511 testes; Onda 3 (`0b0afbb`) — 85 rotas, 17 migrações, 49 tabelas, 43 suítes; Onda 2 (`1906502`) — 78 rotas, 16 migrações, 45 tabelas, 41 suítes.

Este documento consolida o que já foi entregue e validado até a **Onda 4** e organiza o que resta para as próximas ondas de implementação, além dos itens externos de infraestrutura, design e verificação em campo.

---

## 1. O que já está entregue e fechado até a Onda 4

### Base (M01–M11 · Ciclos 1–4) + Módulo de Perfis e Draft (`b0c4402`)

- **M01 — Fundação:** autenticação por convite + Argon2id, sessão revogável em banco com JWT, bloqueio progressivo, rate limit pré-hash, PWA, cache offline IndexedDB (limpo no logout) e prévia OG para WhatsApp.
- **M02 — Pessoas e Draft:** cadastro progressivo, `/perfil`, ficha `/pessoas/[id]`, caminhada (`visitante` → `recorrente` → `membro`), proteção mínima de 16 anos + cadastro restrito para menores de 16–17 anos (ADR 0003), perfil de atributos em 4 eixos (**Físico**, **Bíblico**, **Mental**, **Coordenação Motora** de 0–10 + medidas opcionais) e `/draft` com radar comparativo e balanceamento de times.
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

### Financeiro com painel (`0030_financeiro_painel.sql` a `0033_minimo_vale_por_mes.sql`)

- **Painel no `/financeiro`:** o saldo em destaque, com o valor de cada conta (Conta e Espécie já vêm criadas), e cartões que abrem telas próprias: contribuições do mês, o último evento com o resultado, os lançamentos do mês e as aprovações pendentes. O membro não vê o saldo da equipe (RN-24): vê a própria contribuição e os próprios lançamentos.
- **RF-08.7 — mensalidade do conselho com controle de quem está em dia (`/financeiro/contribuicoes`):** a lista de contribuintes começa com líderes e conselheiros, e a liderança inclui, tira e muda o início de cada um. O valor é livre, com mínimo opcional por papel; um mínimo novo vale a partir do mês em que foi definido, e os meses passados continuam medidos pelo mínimo que valia neles (`from_month`/`until_month`). Cada pessoa aparece com a situação do mês (Pago, Parcial, Falta) e os meses atrasados; a vista do ano mostra pessoa × 12 meses. Pagamento abaixo do mínimo é registrado e deixa o mês parcial; o mês atual só vira atraso quando acaba. O lançamento guarda o mês de referência (`reference_month`).
- **Saldo inicial e "entre contas" (`/financeiro/ajustes`, `/api/financeiro/saldo-inicial`, `/api/financeiro/transferencias`):** o saldo de abertura de cada conta e o depósito ou saque entre contas (par ligado por `transfer_id`) entram no saldo, mas ficam fora de arrecadado e despesas (categorias de sistema). Contas podem ser criadas, renomeadas e desativadas.
- **Lançamento rápido:** o botão [+] abre a mesma folha em todas as telas do financeiro. A forma de pagamento escolhe a conta, a contribuição pode cobrir vários meses e a venda de um evento entra em Pix e em dinheiro no mesmo formulário. A descrição é opcional; em branco, o app escreve uma.
- **Reembolso pedido por membro:** chega sem conta e, na aprovação final, sai da conta da forma de pagamento; com mais de uma conta possível, quem aprova escolhe. O gatilho do livro-caixa só deixa a conta passar de vazia a preenchida, ao confirmar.
- **Telas próprias:** `/financeiro/lancamentos` (mês a mês, por dia, com estorno, comprovante e o resumo do mês para o WhatsApp, só para quem vê tudo), `/financeiro/aprovacoes`, `/financeiro/eventos` e `/financeiro/eventos/[id]` (o que entrou, o que saiu e o resultado) e `/financeiro/ajustes` (saldo inicial, contas, contribuição mensal, categorias e etapas da aprovação).

### Hall da Fama (`0034_hall_da_fama.sql` a `0037_awards_audios_personalizados.sql`)

- **O que é (`/hall-da-fama`):** item "Hall da Fama" no menu, depois de Aniversariantes, com duas abas. **Troféus** é a estante da equipe: na visão Geral, uma prateleira por ano que tem troféu, a mais recente no topo; na visão Detalhe, um troféu por vez num pedestal com holofote, com o evento, o texto sobre a conquista, as fotos em tela cheia e a arte do evento num quadro dourado. **Eagles Awards** mostra os destaques do último PG do ano em cards, ano a ano. A estante, a cerimônia e os cards são cenas escuras nos dois temas.
- **Permissões:** `hall.view` ("Ver o Hall da Fama") vai para líder, conselheiro e membro; `hall.manage` ("Gerenciar troféus e o Eagles Awards"), para líder e conselheiro. O visitante não vê o Hall e o Master tem tudo. Papéis personalizados não recebem as permissões sozinhos: a liderança acrescenta em Administração.
- **Cadastro de troféu (`/hall-da-fama/trofeus/novo`, `hall.manage`):** nome, ano (sem ano futuro), evento da agenda ou digitado (para os antigos), forma, emblema e metal com prévia, a arte do evento (o quadro acompanha o formato: em pé, quadrado ou deitado), o texto e as fotos. Apagar pede confirmação e leva a arte e as fotos junto.
- **Cadastro do Eagles Awards (`/hall-da-fama/premiacoes`, `hall.manage`):** uma premiação por ano, em rascunho até ser publicada; começa vazia ou com as categorias do ano anterior. Cada registro de uma categoria é uma pessoa do app, um nome digitado ou um grupo, com exatamente um vencedor por categoria; a categoria com um registro só é título direto, sem indicados. Com dois ou mais registros, cada categoria escolhe como é revelada na cerimônia: **Com indicados** (padrão) ou **Direto**, que vai do título ao suspense e ao vencedor sem mostrar os indicados no telão; nos cards, os indicados continuam no verso nos dois casos. A cópia do ano anterior leva essa escolha. Publicar exige vencedor em todas as categorias, pede confirmação e pode ser desfeito (volta a rascunho). Anos passados entram pelo mesmo cadastro e são publicados sem cerimônia. A premiação só é apagada em rascunho. Salvar, publicar, voltar para rascunho e apagar levam a revisão que a pessoa viu: se outra pessoa gravou depois, a API recusa (409) e pede para recarregar, em vez de agir sobre um conteúdo que ela não viu.
- **Segredo dos resultados:** para quem só tem `hall.view`, a API devolve apenas premiações publicadas; nenhum rascunho sai do servidor para essa pessoa (nem categorias, nem indicados). Na aba Eagles Awards, rascunho não aparece nem para quem gerencia. O service worker não guarda nada de `/api/hall/premiacoes`, para o rascunho com os vencedores não ficar no aparelho de quem gerencia depois que ele sai.
- **Cerimônia (`/hall-da-fama/cerimonia/[ano]`, `hall.manage`):** página própria em tela cheia, sem o menu, aberta pelo cadastro ("Abrir cerimônia"). Funciona em rascunho, como **ensaio** (mostra o que falta sem impedir), e depois de publicada, para reapresentar.
  - **Preparo:** antes de começar, a página baixa os dados e todas as imagens, mostra o progresso e só libera "Começar" no fim; daí em diante, só "Publicar resultados" usa a rede. "Começar por" retoma de qualquer categoria, se a apresentação parar no meio.
  - **Sequência:** abertura com a cortina, os troféus do ano e, em cada categoria, os indicados (menos nas categorias "Direto"), o suspense com o foco de luz e o vencedor com confete e raios.
  - **A águia dos Eagles:** o brasão (a cabeça da águia) bordado em ouro no meio do bandô; na abertura, a águia mergulha de trás do bandô antes do título; em cada categoria, o brasão abre as asas sobre o nome; no vencedor, a águia chega com a estrela e pousa no canto do card, com penas caindo junto do confete; no encerramento, ela vai embora por trás do bandô. As artes são as do cadastro e entram no preparo, junto das fotos. No encerramento, "Publicar resultados" se a premiação ainda for rascunho.
  - **Teclas:** seta para a direita, espaço e Page Down avançam (o passador de slides manda uma delas); seta para a esquerda e Page Up voltam; F entra e sai da tela cheia; Esc (ou o botão "Sair") volta ao preparo, com "Começar por" na categoria em que parou, sem abrir o cadastro com os vencedores. Enquanto uma etapa entra, avançar não faz nada, para o toque duplo do passador não pular etapa; com movimento reduzido, a espera é de 0,6 s, e de 1,6 s no vencedor.
  - Desenhada em 1280×720 e ajustada a qualquer tela, com faixas pretas fora do 16:9. Com movimento reduzido, as etapas entram sem animação.
  - **Retratos no telão:** a foto de perfil de quem tem, inclusive de menores: o app é só da equipe, e a liderança decidiu que o telão mostra as mesmas fotos do cadastro. Vale a regra de sempre: a foto aparece se quem abre a cerimônia pode vê-la no app, e a foto de menor só existe com o consentimento de foto do responsável (ADR 0003, RN-31); sem foto, aparecem as iniciais.
- **Cards de resultados:** a águia com a estrela pousa na faixa do ano, e o verso de cada card traz o brasão em ouro, apagado, atrás dos indicados.
- **Selo no cartão de jogador (`/perfil`):** com a premiação publicada, quem venceu ganha um selo dourado com a categoria e o ano do prêmio mais recente (no mesmo ano, o da categoria que vem primeiro na cerimônia). Em grupo vencedor, cada pessoa ganha o selo; nome digitado não tem cartão nem selo.
- **Limites:** até 8 fotos por troféu, de 1 a 6 registros por categoria para publicar e até 4 pessoas por registro, conferidos na API. O banco garante no máximo um vencedor por categoria.
- **Águia e som por categoria (`0036_awards_aguia_e_som.sql`):** cada categoria escolhe a águia que aparece na cerimônia, de um catálogo de 17 (Brasão clássico, Águia dorminhoca, Prova bíblica, Passou mal no DRAFT…), e o efeito sonoro do vencedor, entre 8 (Fanfarra clássica, o padrão, Aplausos e festa, Épico / Campeão, Comédia, Drama, Plot twist, Hype / Corneta e Emocionante / Sinos). O catálogo fica em `src/lib/shared/hall/aguias-awards.ts`, sem CHECK no banco, para poder crescer. A cópia do ano anterior leva a águia e o som junto com a forma de revelar.
- **Áudios da equipe (`0037_awards_audios_personalizados.sql`, `/hall-da-fama/premiacoes/audios`, `/api/hall/audios`, `hall.manage`):** a liderança sobe aplausos, suspense, tambores ou vinhetas próprias (MP3, WAV, OGG, M4A ou WebM, conferidos pelo conteúdo do arquivo) para tocar nas categorias, nos momentos padrão da cerimônia (cortina, suspense e vencedor, um áudio por momento) e na mesa de reações. Um áudio ligado a uma categoria não pode ser apagado direto pelo arquivo; apagar o áudio devolve a categoria à fanfarra. Membro e visitante não sobem, não listam nem gerenciam áudios.
- **Mesa de reações na cerimônia:** as teclas 1 a 8 tocam, ao vivo, Aplausos, Fanfarra, Ba-dum-tss, Womp-womp, Tambores, Plot twist, Hype! e Emocionante; segurar a tecla não repete. O palco ganhou poeira dourada contínua e explosões com gravidade, e o som é opcional.
- **Estante e cards:** a vitrine detalhada, a galeria e o compartilhamento de troféus foram reforçados; os cards do Eagles Awards ganharam destaque para os prêmios da própria pessoa, e o Hall ganhou atalhos.
- **Proteções:** o Master não aparece na lista de pessoas para indicar e não pode ser salvo como indicado; a arte ou foto ligada a um troféu não pode ser apagada direto (409); a limpeza periódica apaga arquivos órfãos do Hall e comprovantes antigos sem vínculo, e mantém os ligados e os recentes. Os formulários de troféu e premiação ganharam ajustes de acessibilidade, proteção do rascunho e reordenação.
- **Foto para nome digitado (`0040_awards_foto_nome_digitado.sql`):** desenho em `docs/superpowers/specs/2026-12-14-awards-foto-nome-digitado-design.md`.
  - **Na folha do registro (D1):** cada nome digitado, no modo "Nome digitado" e dentro de um "Grupo", tem "Adicionar foto"; com foto, aparecem a miniatura redonda, "Trocar foto" e "Remover foto". "Salvar registro" espera o envio terminar.
  - **Onde aparece (D2):** no lugar das iniciais, na cerimônia e nos cards de resultado, cortada no centro do círculo.
  - **Envio limpo (D3):** a foto vai pelo serviço de mídias (`POST /api/hall/fotos`, destino `retrato`, `DEPLOY.md` §2.8): até 8 MB, só imagem, sem localização nem metadados, com o lado maior até 800 px; acima de 7 MB, o aparelho reduz antes de enviar. Sem o serviço configurado, a folha avisa "Fotos e vídeos ainda não estão configurados no servidor.".
  - **A mesma pessoa em outra categoria (D4):** na mesma premiação, digitar um nome que já tem foto traz a foto junto, sem diferença de maiúsculas e espaços; vale a primeira foto na ordem da cerimônia. Uma foto escolhida ou removida à mão não é trocada enquanto o nome continua o mesmo.
  - **Quem vê (D5):** quem vê o Hall vê a foto, sem regra extra para menores.
  - **Quem mexe (D6):** só quem gerencia o Hall envia, troca ou remove. A rota genérica de arquivos não envia nem apaga essa foto; a foto enviada e não salva sai na limpeza periódica depois de 24 h, e a mesma foto em dois nomes fica enquanto algum deles a usa. No banco, `award_entry_member.photo_file_id` (arquivo do escopo `award_foto`) só vale para nome digitado.

### Chat com IA no Assistente (sem migração)

- **O que é (`/assistente`, `POST /api/ia/conversa`):** um chat especialista no app e na Bíblia, que também responde sobre outros assuntos e conhece os dados da equipe que a pessoa já vê nas telas. A conversa vazia mostra a águia e sugestões de pergunta conforme a permissão; "Nova conversa" começa outra.
- **Dados da equipe:** os tópicos (agenda, escalas, tarefas, frequência, atenção, financeiro, pessoas) saem da mensagem nova e da mensagem anterior da pessoa, e cada um é lido com o mesmo RBAC das telas; sem permissão, vira "sem permissão". Sem tópico, nenhum dado da equipe vai junto.
- **Privacidade:** o que vai ao provedor é pseudonimizado. Todas as pessoas da equipe viram `[P1]`, `[P2]`…, inclusive em texto livre e no histórico; **o nome de menor também vira código** (antes passava em texto livre). Para a pergunta sobre a Bíblia chegar inteira, a referência com capítulo ("João 3:16", "1 Pedro 5") nunca vira código, e um nome bíblico ou uma palavra comum de uma lista fixa (`src/lib/server/ia/nomes-biblicos.ts`: Pedro, Maria, Nascimento, Cruz…) passa quando aparece sozinho; com outra parte do mesmo nome ao lado vira código, e o nome de menor não tem essa exceção. Os **códigos são fixos dentro da conversa** (a ordem vem de um hash da conversa com a pessoa) e mudam de uma conversa para outra. Um código digitado pela pessoa não vira nome: só voltam a nome os códigos que o servidor mandou. Contatos nunca entram, e menores entram só como código.
- **Provedor:** o que o Master configurar. Sem provedor, ou se ele falhar, a resposta vem direto dos dados, como antes; sem tópico do app, o chat avisa que a Bíblia e outros assuntos precisam de um provedor de IA.
- **Onde a conversa fica:** só na memória do app. Some ao recarregar a página e ao sair da conta; o servidor não guarda o texto (o log registra só os tópicos).
- **Limites:** 30 mensagens por pessoa por dia (a tela avisa quando restam 5 ou menos); cada envio leva até 12 mensagens; a nova tem de 3 a 500 caracteres; as anteriores vão cortadas em 3.000 caracteres.
- **Atalhos:** acima do campo, "Redigir aviso" e "Resumir ata" (`ai.use_basic`), "Análises" e "Sugestões pendentes" (quem vê as análises). Cada atalho abre o formulário de antes numa folha. O resultado entra na conversa como um cartão com as ações de antes: copiar a versão do app e a do WhatsApp, criar as tarefas da ata depois de revisar, confirmar ou descartar sugestões. Ele volta ao assistente como texto, para a pessoa pedir ajustes por mensagem. As rotas `/api/ia/redigir`, `/api/ia/analisar` e `/api/ia/sugestoes/[id]/decidir` não mudaram.
- **Configurar IA (só o Master):** botão no Assistente que abre uma folha guiada: o interruptor "Assistente ligado" (flag `ia_assistente`), um cartão por provedor, só os campos do provedor escolhido (chave mascarada, modelo com "Buscar modelos", URL quando o provedor pede ou aceita), "Avançado" (esforço, só para Anthropic, e tempo limite), "Testar conexão" e "Salvar". Em Administração → Integrações fica só o link "Configurar no Assistente" (`/assistente?configurar=ia`).

### Abertura, Início e tour guiado (sem migração)

- **Tela de abertura (`src/lib/splash.ts`, `SplashScreen.svelte`):** aparece no máximo uma vez por sessão do navegador, por cerca de 1,2 s, enquanto `/inicio` ou `/entrar` carrega por trás. Não aparece com movimento reduzido, em testes automatizados, nos links públicos de cadastro nem na cerimônia em tela cheia.
- **Início:** cartões de indicadores da própria pessoa (por exemplo "Meu subgrupo", "Minha frequência (90d)" e "Minhas contribuições"), saudação e navegação revistas.
- **Tour guiado (`src/lib/tour/`):** apresenta os módulos que a pessoa pode usar, abrindo as abas reais de cada tela. Abre pelo botão "Fazer tour" no Início (vira "Tour" depois de concluído), pelo Menu e pela busca rápida. O roteiro segue as permissões reais de cada papel (nunca mostra rota sem permissão) e muda entre celular (abaixo de 960 px: barra e gaveta do menu) e desktop (menu lateral e busca), inclusive se a janela mudar no meio. Tem avanço automático opcional; Esc encerra e as setas avançam e voltam. A conclusão fica marcada no aparelho, por pessoa. O roteiro e a tela do tour só são baixados quando alguém abre o tour, para não pesar no JS inicial (RNF-03).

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

Desenho em `docs/superpowers/specs/2026-12-10-eventos-convite-categorias-momentos-design.md`; regras E-10 a E-18 em `docs/05-modulo-05-eventos-ciclo-1.md`.

- **Categorias do PG no lugar do responsável geral:** um tipo de responsabilidade pode ser "Categoria fixa de" um tipo de evento (`/responsabilidades`). A migração cria, em cada equipe que tem o tipo PG, as categorias Convite, Dinâmica, Momento de oração, Mensagem e Divisão das comidas (e liga ao PG as de mesmo nome que já existiam). Na página do evento, "Categorias do encontro" mostra cada categoria com quem cuida dela ou "A definir"; quem gerencia a escala atribui uma pessoa do app ou digita um nome (para quem não tem cadastro, ou "todos") e envia ou copia a lista "Se tiver PG, precisamos providenciar:" no formato que o grupo já usa. Nome digitado não recebe notificação nem aparece em "Minhas escalas". O PG com categorias não tem mais o campo "Responsável"; itens da escala que não são categorias ficam em "Outras responsabilidades".
- **Convite:** uma arte por evento (quem gerencia envia, troca ou remove) e um texto pronto com data, horário e local, que dá para editar. "Enviar convite" (no lugar de "Compartilhar no WhatsApp") abre o compartilhamento do celular com a arte e o texto juntos; sem isso, aparecem "Baixar arte" e "Abrir WhatsApp"; "Copiar texto" está sempre lá. O texto da escala com o link, que o botão antigo mandava, virou "Enviar escala no WhatsApp", nos eventos sem categorias.
- **Momentos:** fotos e vídeos do evento numa grade, com tela cheia, "Baixar" e "Remover". Adiciona quem gerencia o evento ou participou dele; remove quem enviou ou quem gerencia. A foto é reduzida no aparelho; o vídeo sobe em partes de 5 MB, com barra de progresso e novas tentativas. Limites: foto até 25 MB, vídeo até 300 MB e 3 minutos, 10 GB por equipe (os três últimos ajustáveis no servidor).
- **Serviço de mídias isolado (`src/midias/`, `deploy/midias/Dockerfile`, `DEPLOY.md` §2.8):** é o único lugar que abre arquivo enviado. Tira localização e metadados, confere o tipo pelos bytes, converte vídeo para MP4 H.264 (lado menor até 720 px) e recusa o que não é foto ou vídeo de verdade. Roda numa rede interna, sem internet e sem banco, sem porta publicada, com disco só leitura e limites de CPU, memória e processos. A arte do convite e as imagens dos anexos também passam por ele (PDF segue como antes). Os links das fotos e dos vídeos são assinados e valem 30 minutos.
- **Backup das mídias (`deploy/backup/midias.sh`, `DEPLOY.md` §7):** com destino externo configurado, o backup diário copia as fotos e os vídeos depois do banco, criptografados com a `BACKUP_SENHA` e enviando só o que mudou; o que foi removido no app fica 90 dias no destino. `RESTAURAR_MIDIAS=1` no `restaurar.sh` traz o acervo de volta.
- **Menores:** sem regra extra nas fotos e nos vídeos (D6, nota no ADR 0003).
- **Sem as chaves do serviço** (`MIDIAS_CHAVE` e `MIDIAS_LINK_SEGREDO`), o resto do app funciona e a arte, as imagens dos anexos e os Momentos avisam "Fotos e vídeos ainda não estão configurados no servidor."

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
   - Conferir o build de `deploy/midias/Dockerfile` (a imagem ainda não foi construída: o ambiente onde ela foi escrita não tinha Docker) e se a API continua respondendo no domínio: não verificamos como o Easypanel trata a rede `internal` do serviço.
5. **Auditoria WCAG automatizada e piloto real (`README.md` / `docs/adr/0002-escopo-mvp.md`):**
   - A suíte E2E de fluxos críticos (`npm run test:e2e`, `playwright.config.ts` + `tests/e2e/`) já roda ponta a ponta contra Vite + PGlite sem Docker; resta adicionar auditoria automatizada de contraste WCAG AA.
   - Validar calibração de regras e usabilidade com dados reais durante o piloto de 3 semanas em um PG.

---

## 5. Lembrete operacional para publicar

A Onda 4 traz a migração **`0017_onda4_series_tarefas_aprovacao.sql`**: cria `event_series`, `tarefa` e `finance_approval`, acrescenta `event.series_id`/`series_index` e `finance_transaction.approval_levels`, e concede `finance.review` (conselheiro, líder) e `finance.request` (membro, conselheiro, líder) aos papéis já instalados. Ela é aditiva e não apaga dados. A dependência nova `@anthropic-ai/sdk` entra na imagem da API pelo `npm ci`; o assistente com Claude só liga com `IA_PROVEDOR=anthropic` e `ANTHROPIC_API_KEY` no Easypanel (ver `deploy/.env.example`). Ao publicar em produção siga a ordem do [`DEPLOY.md`](../DEPLOY.md):

1. Subir primeiro a **API na VPS (Easypanel)** para aplicar as migrações no boot;
2. Subir em seguida o **SPA estático no Firebase Hosting** (`npm run deploy:firebase`).
