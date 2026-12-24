# ADR 0003 — Tratamento de dados de menores de idade

- **Status:** aceita
- **Data:** 2026-08-18
- **Decisor:** usuário (D-03)
- **Emenda:** 10/12/2026 — só os consentimentos de dados cadastrais e foto (ver o fim)
- **Nota:** 10/12/2026 — fotos e vídeos dos eventos (Momentos) sem regra extra para menores (ver o fim)
- **Nota:** 24/12/2026 — o que chega ao modelo de IA, em cada função (ver o fim)
- **Revisada em:** 2026-08-18 — ver "Revisão" ao final
- **Criticidade:** alta — obrigação legal, não preferência de produto

## Contexto

Os Eagles têm membros e visitantes menores de 18 anos. A LGPD (Lei 13.709/2018), art. 14, determina que o tratamento de dados pessoais de crianças e adolescentes deve ser feito no melhor interesse do titular e **exige consentimento específico e em destaque de pelo menos um dos pais ou responsável legal**.

O desenho original do sistema tratava data de nascimento como um campo opcional qualquer e permitia foto, telefone e observações para qualquer pessoa cadastrada. Isso não é adequado.

## Decisão

O sistema passa a ter **dois regimes de tratamento de dados pessoais**, determinados pela idade, e o regime restrito é o padrão quando a idade é desconhecida.

### Estrutura

- `person.birth_date` — continua opcional no primeiro contato, mas é o campo que **determina o regime jurídico** do registro.
- `is_minor` — **derivado numa view**, nunca armazenado (ver Revisão).
- `person_relation` — ganha o tipo `responsavel_legal`.
- **`consent`** — tabela nova, append-only: `person_id`, `kind` (`dados_cadastrais` · `foto` · `compartilhamento_externo` · `uso_ia`), `granted_by_person_id`, `granted_at`, `revoked_at`, `evidence`, `collected_by`. Revogar cria linha nova; nada é apagado do histórico de consentimento.

### Regras

| ID    | Regra                                                                                                                                                         |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RN-30 | Menor sem responsável vinculado e sem consentimento de `dados_cadastrais` fica em **cadastro mínimo**: só nome e presença. Nenhum contato, foto ou observação |
| RN-31 | Foto de menor exige consentimento do tipo `foto` do responsável. Sem isso o campo de upload **não aparece** — ausência da funcionalidade, não um aviso        |
| RN-32 | Contato de menor é visível apenas para `person.view_sensitive`; nunca para outros membros, mesmo do mesmo grupo                                               |
| RN-33 | Compartilhamento no WhatsApp **nunca** inclui foto, telefone ou e-mail de menor, mesmo com consentimento — o destino é um grupo cujo conteúdo não controlamos |
| RN-34 | Consentimento é revogável a qualquer momento pelo responsável, e a revogação **remove o dado**, não apenas oculta                                             |
| RN-35 | Ao completar 18 anos, o sistema sinaliza para recoletar consentimento **com o próprio titular** — o consentimento parental não migra automaticamente          |

### Autocadastro público

O formulário de visitante pergunta a data de nascimento **antes** de qualquer campo opcional. Se for menor, reduz-se a nome + nome do responsável + contato do responsável, e sinaliza ao conselheiro que falta coletar o consentimento presencialmente. **Um menor não preenche o próprio contato num formulário público.**

### IA

Dados de menores entram no pipeline de IA sempre pseudonimizados, sem nenhum campo de contato, e apenas com consentimento de `uso_ia`. A IA vê "P7, 16 anos, frequência 80%" — nunca nome, nunca telefone.

## Razões

O consentimento parental não é um checkbox: é uma obrigação legal cujo descumprimento expõe a organização. Mais importante que o risco jurídico — o app vai guardar fotos e telefones de adolescentes de uma comunidade. O regime restrito por padrão é a única postura defensável.

Derivar `is_minor` em vez de armazená-lo elimina toda uma classe de bug: um registro marcado "não é menor" que envelheceu ao contrário, ou um adolescente que fez 18 anos e continuou sob regime restrito para sempre.

## Consequências

- **Custo:** +3 a 4 dias dentro do M02 (Pessoas). Não altera o prazo do MVP.
- **Positiva:** a mesma tabela `consent` resolve o consentimento de foto de adultos (RNF-09), que já era requisito.
- **Negativa:** o cadastro de menor tem mais etapas e depende de uma conversa presencial com o responsável. Isso é atrito **intencional** e correto.
- **Operacional:** a liderança precisa definir como coleta e arquiva o consentimento presencial. Recomendo termo em papel assinado, fotografado e anexado em `consent.evidence`.

---

## Revisão de 18/08/2026

Duas correções, ambas materiais.

### 1. Não há menores hoje; o piso de idade é 16

A liderança confirmou: **todos os Eagles são maiores de idade atualmente**, e a
idade mínima daqui para a frente será **16 anos**.

Isso NÃO cancela este ADR. Pessoas de 16 e 17 anos continuam sendo menores
perante a LGPD — o piso de 16 garante que menores são possíveis no futuro,
apenas não existem hoje. O que muda:

| Item                                            | Situação                                                                                                    |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Tabela `consent` e derivação de `is_minor`      | **Mantidas.** Custam pouco agora e evitam migração de risco com dados em produção                           |
| Regime de criança (menores de 12)               | **Removido.** O piso de 16 o torna impossível                                                               |
| Fluxo de consentimento parental (RN-30 a RN-35) | **Implementado, porém inativo.** Nenhuma tela de consentimento aparece enquanto não houver menor cadastrado |
| Custo no M02                                    | Cai de +3–4 dias para **+1–2 dias**                                                                         |

O consentimento de **foto**, esse continua valendo para todos — é requisito de
privacidade independente de idade (RNF-09).

### 2. Erro corrigido: `is_minor` não pode ser coluna gerada

A versão original deste ADR especificava `person.is_minor` como coluna
`GENERATED ALWAYS AS ... STORED`. **Isso não funciona no PostgreSQL:** coluna
gerada exige expressão imutável, e idade depende da data de hoje. O banco
recusaria a migração.

A implementação usa uma **view**, que aceita expressão não-imutável:

```sql
CREATE VIEW person_view AS
SELECT p.*,
  CASE WHEN p.birth_date IS NULL THEN NULL
       ELSE EXTRACT(YEAR FROM AGE(CURRENT_DATE, p.birth_date))::int END AS age_years,
  CASE WHEN p.birth_date IS NULL THEN NULL
       ELSE AGE(CURRENT_DATE, p.birth_date) < INTERVAL '18 years' END AS is_minor
FROM person p;
```

`is_minor` é **NULL** quando a data de nascimento é desconhecida. Quem consome
deve tratar NULL como _"aplique o regime restrito"_, nunca como _"é maior"_ —
há teste cobrindo os três casos em
[`tests/integration/banco.test.ts`](../../tests/integration/banco.test.ts).

---

## Atualização de implementação (27/11/2026)

No Ciclo 2 (`docs/02-modulo-02-pessoas-ciclo-2.md`, revisão `b9ee85d`), as regras de proteção de menores foram reforçadas no servidor (`src/lib/server/pessoas/menores.ts`) e cobertas por testes de integração:

- **Piso de 16 anos:** cadastro com idade inferior a 16 anos é recusado no servidor.
- **Cadastro mínimo para 16–17 anos (RN-30):** enquanto menor de 18 anos sem consentimento parental ativo, o servidor bloqueia contato (telefone/e-mail), vínculos familiares, observações pastorais e emissão de convite/conta de acesso.
- **IA pseudonimizada:** o motor em `src/lib/server/ia/motor.ts` pseudonimiza registros de menores antes de produzir análises.
- **Lacuna mantida aberta conscientemente:** a tabela `consent` existe no banco, mas o **fluxo de coleta, registro de evidência e revogação de consentimento parental na interface** (RN-31, RN-34, RN-35) e a foto de perfil com upload ainda não foram expostos na UI — enquanto isso, o regime restrito padrão continua bloqueando os campos sensíveis de menores no servidor.

---

## Atualização de implementação (30/11/2026) — Onda 3

A lacuna acima foi fechada (`docs/07-roadmap-proximas-ondas.md`, Onda 3; migração `0016`):

- **Tabela `consent` append-only**, com o desenho deste ADR ajustado a eventos: cada linha é um ato (`concedido`/`revogado`), com `granted_by` (`responsavel`/`titular`), nome e parentesco do responsável e evidência (`evidence_file_id`, termo fotografado em `file_asset` de escopo `consentimento`). Gatilhos recusam UPDATE e DELETE direto. Não foi criada `person_relation`: o responsável fica identificado no próprio ato de consentimento.
- **RN-30 / RN-31:** `validarIdade` considera os consentimentos vigentes — `dados_cadastrais` libera contato, família, observações, atributos, campos extras e conta; foto exige também `foto`.
- **RN-33:** além de nunca incluir contato/foto, o nome de menor sem `compartilhamento_externo` vai só por iniciais nos textos de WhatsApp.
- **RN-34:** revogar remove os dados na mesma transação (`removerDadosCobertos` em `src/lib/server/pessoas/consentimento.ts`).
- **RN-35:** consentimento dado pelo responsável deixa de valer aos 18 anos e a ficha sinaliza a recoleta com o titular.
- **IA:** menor só entra nas análises com `uso_ia` vigente.
- **Interface:** a seção "Consentimentos (LGPD)" aparece na ficha de menores (e de quem já tem algum registro), mantendo a decisão da revisão de 18/08: sem menor cadastrado, nenhuma tela de consentimento parental aparece. O adulto vê e revoga os próprios consentimentos no `/perfil`.

---

## Atualização de implementação (04/12/2026)

- **Data de nascimento:** ela define o regime do registro. Quem é menor pela data em vigor não muda nem apaga a própria; quem muda é a liderança. Toda mudança de data fica na auditoria, sem o valor.
- **Foto de menor:** o arquivo só é entregue a ele e a quem tem `person.view_sensitive` sobre ele. Antes a regra valia só na lista de aniversariantes, e o link abria para qualquer membro.
- **Foto trocada ou removida** (de qualquer idade): é apagada do banco ao salvar o perfil. A limpeza periódica apaga as que ficaram sem uso.

---

## Emenda de 10/12/2026 — só dois consentimentos

Decisão do usuário (D3 e D4 em `docs/superpowers/specs/2026-12-10-cadastro-foto-senha-consentimentos-design.md`), por o app ser de uso interno da equipe:

- **Tipos oferecidos:** só `dados_cadastrais` e `foto`. `compartilhamento_externo` e `uso_ia` deixam de ser registrados (a API recusa) e de aparecer nas telas. Os registros antigos ficam na tabela `consent` como histórico, que continua append-only.
- **Nome de menor nos textos:** o nome completo de quem tem 16 ou 17 anos vai nas escalas, no Draft e nas mensagens de WhatsApp com a escala; as iniciais saem. Foto, telefone e e-mail de menor continuam fora desses textos (RN-33).
- **Menor na IA:** entra nas análises e no chat sempre como código (`[P1]`, `[P2]`…), sem nenhum campo de contato e sem depender de `uso_ia`. A pseudonimização de todas as pessoas continua.
- **Continuam valendo:** RN-30, RN-31 (a foto de menor exige o consentimento `foto` do responsável), RN-33 no que toca a contato e foto, RN-34 e RN-35.
- **No cadastro pelo link:** o maior de idade aceita os dois no próprio cadastro; na aprovação, viram dois registros do titular (`dados_cadastrais` e `foto`). Quem tem 16 ou 17 anos continua enviando só nome, nascimento e responsável, sem foto.

---

## Nota de 10/12/2026 — fotos e vídeos dos eventos (Momentos)

Decisão do usuário (D6 em `docs/superpowers/specs/2026-12-10-eventos-convite-categorias-momentos-design.md`): fotos e vídeos dos eventos em que aparecem menores (16 e 17 anos) **não têm regra extra**.

- **Por quê:** a galeria é interna. Só vê as fotos e os vídeos de um evento quem pode ver o evento; os links são assinados e valem 30 minutos.
- **O que isso quer dizer:** a galeria não confere o consentimento `foto`. A RN-31 continua valendo para a foto de perfil do menor.
- **O que vale para todos:** todo arquivo enviado chega sem localização nem metadados (D5), e quem enviou ou quem gerencia o evento pode remover a mídia a qualquer momento. Remover apaga o arquivo do servidor na hora; a cópia criptografada no destino externo do backup sai depois de 90 dias.

---

## Nota de 22/12/2026 — foto do termo assinado

Decisão do usuário (`docs/superpowers/specs/2026-12-22-fotos-sem-localizacao-design.md`): a foto do termo não guarda mais o lugar, a data nem o aparelho em que foi tirada. O lugar podia ser a casa da família.

- **Termo novo:** a foto é refeita antes de ser guardada, e a que não abre é recusada.
- **Termos já guardados:** a API limpa sozinha depois do deploy, e só os que têm esses dados. A imagem continua legível, a troca não tem volta e o registro na tabela `consent` não muda.
- **Termo em PDF** continua como veio.

---

## Nota de 24/12/2026 — o que chega ao modelo de IA

A regra não mudou: nenhum nome, contato ou endereço vai ao modelo. Faltava cumpri-la fora do chat. Até aqui, o aviso, a ata e o convite mandavam ao provedor de IA o texto como a liderança escreveu, com nomes (também de menores), contatos e o endereço do encontro. Desenho: `docs/superpowers/specs/2026-12-23-ia-local-design.md`.

- **Vale para tudo:** chat, aviso, ata, convite e descrição de evento, com qualquer provedor, inclusive o modelo do nosso servidor.
- **Quem vira código:** quem está na equipe, quem já saiu e quem só foi escrito na escala. Telefone, e-mail, CPF e link também viram código. Data, lugar e mapa do convite são escritos pelo app.
- **Na volta:** no chat, o menor continua como "participante P3", até para quem pergunta e mesmo depois de sair da equipe. No aviso, na ata e no convite, o nome volta do jeito que a pessoa escreveu, porque o texto é dela.
- **O que não é reconhecido:** o nome de alguém que não está no app e um endereço digitado no meio de um texto. Vão como estão. Com o modelo do nosso servidor, não saem da VPS; com um serviço de fora, saem.
- **O que fica guardado:** nada do texto. O registro de uso tem só o assunto e o provedor.
- **Pedido de socorro:** quem escreve que quer morrer ou que sofre violência recebe na hora os telefones do CVV (188), do SAMU (192), do Disque 100 e da polícia (190). A resposta é fixa, não passa pelo modelo e não avisa a liderança: a mensagem é só da pessoa.

---

## Nota de 24/12/2026 — pedidos ao Asa

O Asa passou a preencher pedidos ("coloca o Fulano na escala"), e a pessoa confirma com um toque. Desenho: `docs/superpowers/specs/2026-12-24-asa-acoes-design.md`. A regra dos menores não mudou.

- **Quem lê o pedido é o app,** sem modelo: o texto não vai a provedor nenhum. O que ele não reconhece como pedido segue para a conversa, com códigos no lugar dos nomes (nota acima).
- **Nome de menor não vai na resposta.** Na tarefa nova e na escala, o cartão recebe só o identificador, e quem mostra o nome é a lista de pessoas do app, que já segue a permissão de quem pede. Em título e lugar, o menor continua como "participante P3".
- **Quem não tem acesso ao cadastro de um menor** não o encontra pelo nome no pedido: o cartão trata o nome digitado como o de quem não está no app.
- **O que fica guardado:** o tipo do pedido no registro de uso, nunca o texto. O que a pessoa grava segue as rotas, a auditoria e as permissões das telas.

---

## Nota de 24/12/2026 — conferência do que a IA recebe e guarda

A pedido do usuário, conferimos o caminho inteiro dos dados até a IA. A prova é um teste (`tests/integration/ia-nada-vaza.test.ts`): cada coluna de texto do banco recebe uma palavra só dela, e o teste vê quais chegam ao provedor. Uma coluna nova que comece a sair derruba o teste até alguém decidir, na lista dele, que pode.

- **Do banco, só isto vai ao modelo:** título e tipo do encontro, opções de resposta, função, tarefa, estágio da caminhada e, para quem vê o financeiro da equipe, conta e categoria. Sempre sem nomes e sem contatos.
- **Nomes que passaram a virar código:** apelido, responsável, quem está na fila de cadastro, quem convidou, irmãos e familiares (com nome e sobrenome) e quem foi digitado na premiação. Antes, quem os escrevesse numa pergunta mandava o nome como estava.
- **Contatos que passaram a virar código:** CPF sem pontos, CNPJ, RG, CEP, chave Pix, número de conta, perfil de rede social, link sem "https" e rua com número.
- **Menor com a data só no perfil** (cadastro antigo): o nome aparecia na resposta. Agora vale a data da pessoa ou, na falta dela, a do perfil.
- **Quem vê cada sugestão:** o aviso e a ata são só de quem pediu. A análise é de quem acompanha a equipe inteira; quem cuida de um grupo vê só as que pediu. Antes, um conselheiro via e decidia a ata da liderança.
- **O que fica guardado:** da conversa, nada. A sugestão (aviso, ata ou análise) some 7 dias depois de pedida, e a decisão sobre ela continua na auditoria. O registro de uso tem só o tipo do pedido e some em 90 dias; a migração `0053` tirou o tema dos avisos e o título dos encontros das linhas antigas. No aparelho, o app não guarda cópia de nada da IA.
- **O que se pede aos serviços de fora:** a OpenAI recebe o pedido de não guardar a mensagem, o OpenRouter só usa quem não guarda, e ele deixou de receber o nome e o endereço do app. No Gemini, a cota gratuita permite ao Google usar e ler as mensagens ([termos](https://ai.google.dev/gemini-api/terms)); a tela Configurar IA avisa.
- **O que continua sem solução num serviço de fora:** o nome de alguém que não está em lugar nenhum do app, um nome sozinho escrito em irmãos ou familiares e um endereço sem número vão como foram escritos. Com o modelo do nosso servidor, nada disso sai da VPS.

---

## Nota de 24/12/2026 — a voz

O Asa passou a ouvir: a pessoa toca no microfone, fala, e o que ele entendeu vai para o campo de mensagem. Voz leva nomes e contatos dentro, e não há como trocá-los por códigos antes de alguém ouvir. Por isso:

- **Quem ouve é só um modelo do nosso servidor,** mesmo quando um serviço de fora responde à conversa. Sem um que ouça, o microfone não aparece.
- **Nada fica guardado:** o áudio existe na memória até virar texto. O registro de uso diz "Áudio", sem o que foi dito.
- **A pessoa confere antes de enviar.** Do campo em diante, vale a regra do texto: nomes e contatos viram código.
- **Nome com outra grafia** ("Victor" para quem o cadastro tem como "Vitor") também vira código, na voz e no que é digitado, se tiver a inicial maiúscula. Um nome entendido errado, com outro som, vai como foi escrito.
- **O microfone só abre com um toque** e fecha ao terminar, cancelar, fechar o Asa ou sair do app. Sozinho, fecha em 30 segundos.
