# M05 Eventos — Ciclo 1: criar, editar e cancelar pela tela

**Data:** 26/11/2026
**Status:** implementado e testado (API + telas). Telas conferidas com a API simulada; falta conferir com o banco real.
**Por quê agora:** primeiro dos bloqueios do PG piloto. Sem criar evento pela tela, ninguém tem o que confirmar.

## O que entrou

| Camada | Entrega                                                                                                                                |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Banco  | Migração `0008_eventos_edicao`: `event.cancelled_at`, `cancelled_by_person_id`, `cancel_reason`; `event_type.active`; CHECKs de status |
| API    | `PATCH /api/eventos/[id]` (editar, cancelar, reativar) · `GET /api/eventos/opcoes` · `PUT /api/eventos/tipos/[id]`                     |
| API    | `POST /api/eventos` passa a validar o responsável e a auditar; `POST /api/eventos/tipos` passa a auditar                               |
| Telas  | `/eventos/novo` · `/eventos/[id]/editar` · `/eventos/tipos` · botões Editar/Cancelar/Reativar no evento · "Novo evento" na lista       |

Fora deste ciclo: **eventos recorrentes** (o PG de toda quinta). ✅ Feito depois, na Onda 4: séries semanais, quinzenais ou mensais.

## Regras de negócio

| #    | Regra                                                                                                                                                    | Origem                                |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| E-01 | **Cancelar não apaga nada.** As respostas de presença ficam no histórico. O evento guarda quem cancelou, quando e o motivo (opcional, visível a todos).  | `[REQ]` usuário, 26/11/2026           |
| E-02 | Evento cancelado não aceita novas respostas; pode ser reativado, e reativar limpa os dados do cancelamento.                                              | `[DEC]`                               |
| E-03 | Não existe exclusão de evento. Cancelar cobre o caso sem perder histórico.                                                                               | `[DEC]` (decorre de E-01)             |
| E-04 | Editar exige `event.manage` no PG atual do evento **e** no PG de destino, se ele mudar. Evento da equipe toda (sem PG) exige permissão global.           | `[DEC]`, escopo de grupo (seção 11.2) |
| E-05 | Uma opção de resposta que já tem respostas pode mudar de rótulo, mas não pode ser removida (409). A chave é o que fica gravado.                          | `[DEC]`                               |
| E-06 | Tipo de evento não é excluído, é **desativado**: some dos eventos novos, continua valendo nos antigos.                                                   | `[DEC]`                               |
| E-07 | Criar tipo: qualquer um com `event.manage` (inclusive conselheiro). Editar/desativar: só `event.manage` **global**, porque muda o que todos os PGs veem. | `[DEC]`                               |
| E-08 | Responsável precisa ser da mesma equipe (antes não era conferido no POST).                                                                               | `[DEC]`, correção                     |
| E-09 | Toda criação, edição, cancelamento e reativação vai para a auditoria, com antes/depois **só do que mudou**. Salvar sem mudança não gera registro.        | RN-28                                 |

O banco garante sozinho: status só entre `scheduled`, `ongoing`, `completed` e `cancelled`; e o evento está cancelado **se e somente se** tem `cancelled_at`.

## Contratos

`PATCH /api/eventos/[id]`: todos os campos são opcionais, e um campo desconhecido devolve 400 (proteção contra _mass assignment_). `null` apaga um campo opcional.
`status: 'cancelled'` cancela (aceita `motivoCancelamento`); `status: 'scheduled'` a partir de um evento cancelado o reativa.
Respostas: 200 `{ alterado }` · 400 dados/período · 403 escopo · 404 fora da equipe · 409 opção com respostas.

`GET /api/eventos/opcoes`: `{ podeSemGrupo, tipos (só ativos), grupos (do escopo), pessoas (só id e nome) }`. Membro recebe 403.

## Testes

- `tests/integration/api-eventos-edicao.test.ts`: 14 casos (escopo de conselheiro, cancelamento preserva respostas, reativação, CHECKs do banco, opções de resposta, tipos, opções do formulário, isolamento entre equipes).
- `tests/unit/formulario-evento.test.ts`: 7 casos (datas locais, chaves de opção, validação, corpo enviado à API).

## Critérios de aceitação

- [x] Líder cria, edita, cancela e reativa um evento; conselheiro faz o mesmo só no próprio PG
- [x] Cancelar mantém as respostas e mostra o motivo a todos
- [x] Tipos podem ser criados, editados e desativados sem quebrar eventos antigos
- [x] Toda mudança aparece na auditoria
- [x] Telas conferidas no celular (360 px, claro e escuro) no Chrome com API simulada — falta apenas conferência ponta a ponta com PostgreSQL local numa máquina com Docker

---

## Atualização de 10/12/2026 — convite, categorias do PG e momentos

Desenho em `docs/superpowers/specs/2026-12-10-eventos-convite-categorias-momentos-design.md`. O convite do PG era montado à mão no WhatsApp, em duas mensagens (a lista do que providenciar e a arte com o texto); agora as duas saem do evento, e o evento guarda as fotos e os vídeos do encontro.

| Camada  | Entrega                                                                                                                                                                                                                                                                         |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Banco   | Migração `0039_eventos_convite_momentos`: `responsabilidade.tipo_evento_id`; `escala.person_id` opcional e `escala.nome_livre`; `event.convite_texto` e `event.convite_arquivo_id` (escopo de arquivo `evento_convite`); tabela `evento_midia`; cinco categorias iniciais do PG |
| API     | `PUT /api/eventos/[id]/convite` · `POST`/`DELETE /api/eventos/[id]/convite/arte` · `GET`/`POST /api/eventos/[id]/midias` · `PUT …/midias/[midiaId]/partes/[n]` · `POST …/midias/[midiaId]/concluir` · `DELETE …/midias/[midiaId]` · `GET /api/midias/[id]/[variante]`           |
| Serviço | Container `midias` (`src/midias/`, `deploy/midias/Dockerfile`): limpa imagens e converte vídeos, numa rede interna, sem internet e sem banco (`DEPLOY.md` §2.8)                                                                                                                 |
| Telas   | `/eventos/[id]`: "Categorias do encontro", "Convite", "Enviar convite", "Momentos" e "Enviar escala no WhatsApp" · `/responsabilidades`: "Categoria fixa de" em cada tipo                                                                                                       |
| Backup  | As fotos e os vídeos vão para o destino externo junto com o banco, criptografados (`deploy/backup/midias.sh`, `DEPLOY.md` §7)                                                                                                                                                   |

| #    | Regra                                                                                                                                                                                                                                                                                                                                                                                                                            | Origem                      |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| E-10 | **Responsável geral é opcional em todos os tipos de evento (padrão: sem responsável).** Categoria é um tipo de responsabilidade ligado a um tipo de evento ("Categoria fixa de"); aparece em todo evento desse tipo, na ordem do tipo (5 iniciais no PG). Mesmo em tipos com categorias, quem gerencia pode definir ou remover um responsável geral quando fizer sentido.                                                        | `[REQ]` D3 / 11/12/2026     |
| E-11 | Cada categoria recebe pessoas do app ou **nomes digitados** (1 a 80 caracteres, inclusive "todos"), quantos forem. O mesmo nome não se repete na mesma categoria do mesmo evento, sem diferença de maiúsculas.                                                                                                                                                                                                                   | `[REQ]` D3                  |
| E-12 | Nome digitado não tem confirmação, troca, "cumprida" nem notificação, e fica fora de "Minhas escalas", do gerador e do intervalo mínimo (RN-19).                                                                                                                                                                                                                                                                                 | `[DEC]`                     |
| E-13 | A lista "Se tiver PG, precisamos providenciar:" (nos outros tipos, "Precisamos providenciar:") leva só nomes, nunca foto, telefone ou e-mail (RN-33). Enviar, copiar, atribuir e remover ficam com quem gerencia a escala do evento.                                                                                                                                                                                             | `[REQ]` D3, `[DEC]`         |
| E-14 | **Convite:** uma arte por evento, enviada, trocada ou removida por quem gerencia o evento; o texto é editável (até 2000 caracteres) e, vazio, é gerado na hora com data, horário e local. Qualquer pessoa que vê o evento usa "Enviar convite".                                                                                                                                                                                  | `[REQ]` D1                  |
| E-15 | **Momentos:** veem as fotos e os vídeos todos que veem o evento. Adiciona quem gerencia o evento e quem participou (presença como presente ou atrasado, ou RSVP numa opção que conta como "vou"). Evento cancelado não recebe mídia nova.                                                                                                                                                                                        | `[REQ]` D2                  |
| E-16 | Quem enviou remove a sua mídia; quem gerencia o evento remove qualquer uma. Remover apaga o arquivo do serviço de mídias na hora (a tela pede confirmação).                                                                                                                                                                                                                                                                      | `[REQ]` D2                  |
| E-17 | **Nenhum arquivo enviado a um evento é aberto fora do container de mídias.** Foto, vídeo, arte do convite e imagem de anexo chegam sem localização nem metadados; o tipo é conferido pelos bytes, e o que não é foto ou vídeo de verdade é recusado. PDF segue como antes. As imagens de anexos guardadas antes disso são limpas pelo mesmo container (`docs/07` §1, 22/12/2026).                                                | `[REQ]` D4, D5              |
| E-18 | Menores (16 e 17 anos) nas fotos e nos vídeos: **sem regra extra**. A galeria é interna (ADR 0003, nota de 10/12/2026).                                                                                                                                                                                                                                                                                                          | `[REQ]` D6                  |
| E-19 | **Quem está na escala abre o evento**, mesmo fora do público e de outro grupo: vê o evento na lista e no Início e abre a página (vale para os itens de "Minhas escalas", fora os trocados). Confirmar presença e fazer o próprio check-in continuam só para o público e para quem gerencia o evento; a página mostra "A confirmação de presença é só para o público do evento." Os lembretes do evento seguem só para o público. | `[REQ]` usuário, 14/12/2026 |

### Contratos

- `PUT /api/eventos/[id]/convite` `{ texto }`: grava o texto do convite; vazio ou `null` volta ao texto padrão (a tela manda `null` quando o texto salvo é igual ao padrão, para ele continuar acompanhando data e local). Exige `event.manage` no evento.
- `POST /api/eventos/[id]/convite/arte` (multipart, até 8 MB) envia ou troca a arte; `DELETE` remove. A API manda a imagem ao serviço de mídias e guarda só a versão limpa (até 3 MB).
- `GET /api/eventos/[id]/midias`: lista do mais novo para o mais antigo, com links assinados que valem 30 minutos, `podeAdicionar` e os limites. Mídia recusada só aparece para quem a enviou.
- Envio de foto ou vídeo: `POST /api/eventos/[id]/midias` `{ tipo, bytes }` abre o envio, cada `PUT …/partes/[n]` leva 5 MB (a última, o resto) e `POST …/concluir` entrega ao serviço. Respostas de recusa: 403 sem participação, 409 evento cancelado, 413 acima do limite, 507 sem espaço, 503 com o serviço fora do ar ou sem configuração.
- `GET /api/midias/[id]/[variante]?t=…`: entrega o arquivo limpo, com `Range`; link vencido, adulterado ou de outra mídia dá 403. `&baixar=1` baixa como `momento-<8 caracteres>.jpg` (ou `.webp`, `.mp4`).
- Limites: foto até 25 MB; com padrão ajustável no servidor, vídeo até 300 MB e 3 minutos e 10 GB para todas as fotos e vídeos da equipe. No aparelho, a foto é reduzida para até 2048 px antes de subir.

### Testes

- Integração: `api-escala-nome-livre`, `api-eventos-categorias`, `eventos-banco-0039`, `api-convite`, `api-anexos-imagem`, `api-momentos`, `midias-imagem` e `midias-galeria` (as quatro últimas com o serviço de mídias de verdade numa porta local, com sharp e ffmpeg: foto com GPS sai sem metadados e na rotação certa, vídeo sai sem localização, dados escondidos no fim do arquivo não passam). `fotos-guardadas` cobre as imagens de anexos antigas.
- Unidade: `categorias`, `whatsapp`, `convite-texto`, `compartilhar-convite`, `midias-*` (tipos, vídeo, link, regras, configuração e isolamento), `envio-midia`, `compose-midias`, `backup-midias` e `eventos-qol`.
- Ponta a ponta: `14-convite-do-evento`, `15-momentos-do-evento`, `16-eventos-qol-ia` e `17-categorias-do-pg`.

---

## Atualização de 11/12/2026 — IA no convite/descrição, CEP, Google Maps e QoL

- **Banco (`0040_eventos_local_url`):** coluna opcional `event.location_url` (link do Google Maps/Waze, propagada em séries recorrentes e auditada).
- **IA variada (`POST /api/eventos/ia-texto`):** gera versões inéditas de convite e descrição de evento (tons `acolhedor`, `animado` e `direto`) usando o provedor de IA configurado na equipe (com fallback local rotativo que evita repetir versões anteriores), exigindo `event.manage` e a flag `ia_assistente` ligada.
- **Localização e QoL:** busca de endereço por CEP no servidor (`GET /api/eventos/cep/[cep]` via ViaCEP), campo opcional de link do Google Maps (com extração automática do endereço quando `Local` está vazio e inclusão de `🗺️ Mapa:` no convite), locais recentes em 1 toque (`GET /api/eventos/opcoes`), atalhos de duração (`+1h30`, `+2h`, `+3h`), botão **Duplicar** (`/eventos/novo?duplicar=…`) e **Salvar na agenda** (Google Agenda + download `.ics` RFC 5545) + **Abrir no Maps** na tela do evento.

---

## Atualização de 22/12/2026 — do convite à resposta

Desenho em `docs/superpowers/specs/2026-12-22-do-convite-a-resposta-design.md`. O convite saía sem dizer onde responder, quem abria o link do encontro sem estar conectado caía no Início, a resposta levava três toques, quem lidera descobria no meio da chamada quem não tinha respondido, e cancelar ou mudar um encontro não avisava ninguém. Sem migração.

| Camada | Entrega                                                                                                                                                                                                                                                   |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API    | `GET /api/inicio`: opções e resposta da própria pessoa no próximo encontro · `GET /api/eventos/[id]`: quem falta responder · `PATCH /api/eventos/[id]`: avisa a mudança · `POST /api/eventos/[id]/inscricoes`: mantém a observação que não vier no pedido |
| Telas  | `/inicio`: "Vou" e "Não vou" no cartão do próximo encontro · `/eventos/[id]`: "Quem falta responder" e "Avise o grupo" · `/entrar` e `/conta/senha`: voltam à página pedida                                                                               |

| #    | Regra                                                                                                                                                                                                                                                                                                                                                                              | Origem                      |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| E-20 | **O convite diz onde responder.** Enquanto o encontro recebe respostas (pede confirmação, não foi cancelado e não terminou), o texto padrão termina com "Confirme sua presença" e o link. O texto que a liderança já salvou não muda: sem o link, a seção Convite oferece "Incluir o link". O link não vai para o provedor de IA.                                                  | `[REQ]` usuário, 22/12/2026 |
| E-21 | **Quem abre um link do app sem estar conectado volta a ele depois de entrar**, mesmo passando pela troca da senha provisória. Só valem páginas do próprio app.                                                                                                                                                                                                                     | `[REQ]` usuário, 22/12/2026 |
| E-22 | **Responder no Início.** "Vou" grava o Confirmado ou, se ele não existir, a única opção que conta como "vou"; quando há dúvida, o cartão manda escolher na página do encontro. Depois mostra a resposta, com "Mudar resposta". Responder por ali não apaga a observação já escrita.                                                                                                | `[REQ]`, `[DEC]`            |
| E-23 | **Quem falta responder.** Quem gerencia vê o público do encontro menos quem já respondeu, pela mesma regra dos lembretes automáticos, enquanto ainda dá para responder. O recado do grupo diz só quantas respostas faltam, sem nomes. "Chamar" no WhatsApp aparece só para quem pode ver contatos, e nunca para quem tem 16 ou 17 anos sem o consentimento do responsável (RN-30). | `[REQ]`, `[DEC]`            |
| E-24 | **Aviso de mudança.** Cancelar, reativar ou mudar o início ou o local de um encontro que ainda vai acontecer avisa pelo app o público, quem respondeu e quem está na escala, menos quem fez a mudança. No cancelamento, fica de fora quem já tinha dito que não ia, a não ser que esteja na escala. Na série, é um aviso só, com o número de encontros que mudaram.                | `[REQ]`, `[DEC]`            |
| E-25 | **O aviso segue as notificações:** só sai com elas ligadas (RN-29), respeita o que cada pessoa escolheu em Avisos › Preferências e espera o fim do silêncio, a não ser que o encontro comece em menos de 9 horas.                                                                                                                                                                  | `[DEC]`                     |
| E-26 | **O recado para o grupo sai sempre**, com ou sem notificações: diz o que mudou e o que era antes, e a tela informa quantas pessoas o app avisou e quantas ainda não têm acesso a ele.                                                                                                                                                                                              | `[REQ]`, `[DEC]`            |
| E-27 | **Encontro adiado para mais de 48 horas à frente** volta a ter os lembretes automáticos na nova data. Antes, quem já tinha recebido o lembrete da data antiga não recebia outro.                                                                                                                                                                                                   | `[DEC]`                     |

### Contratos

- `GET /api/inicio`: `proximoEvento.resposta` traz `{ opcoes, minha }`, ou `null` para quem só vê o encontro.
- `GET /api/eventos/[id]`: `semResposta` é a lista de quem falta (`id`, `nome`, `apelido`, `temAcesso`, `whatsapp`), ou `null` para quem não gerencia e quando não dá mais para responder. `avisaMudancas` diz se as notificações estão ligadas, para a tela avisar antes de salvar.
- `PATCH /api/eventos/[id]`: a resposta ganha `mudanca`, com o antes e o depois, `avisados` e `semAcesso`; `null` quando nada do que mudou interessa a quem vai. Uma falha ao avisar não desfaz a edição.
- `POST /api/eventos/[id]/inscricoes`: sem `notes`, a observação que havia continua; vazia ou `null`, é apagada.

### Defeitos antigos corrigidos no caminho

- Editar um evento apagava a marca "Conta como vou" das opções de resposta.
- A mensagem da escala copiava o endereço inteiro da página, inclusive o código do check-in quando a página tinha sido aberta por ele.
- No menu, um encontro cancelado continuava como o próximo até a pessoa passar pelo Início.

### Testes

- Integração: `api-convite-a-resposta` (33 casos).
- Unidade: `recados-do-encontro`, `resposta-rapida`, `destino` e `endereco`; `convite-texto` e `api-cliente` ganharam casos.
- Ponta a ponta: `20-do-convite-a-resposta`.

---

## Atualização de 22/12/2026 — ninguém esquece

Desenho em `docs/superpowers/specs/2026-12-22-ninguem-esquece-design.md`. Quem estava na escala via a função, mas não tinha como dizer se podia; quem respondia "Não vou" ao encontro continuava nela sem ninguém ser avisado; e os alertas, que levam o lembrete até a pessoa, ficavam no fim de Notificações.

| Camada | Entrega                                                                                                                                                                                                                                                                                                           |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Banco  | Migração `0049_escala_resposta`: `escala.resposta`, `escala.motivo_resposta` e `escala.respondido_em`, todas opcionais                                                                                                                                                                                            |
| API    | `POST /api/escalas/[id]/resposta`: a pessoa responde pela função · `GET /api/escalas` e `GET /api/eventos/[id]`: a situação de cada um, para quem cuida da escala · `GET /api/inicio`: as funções da própria pessoa e as que precisam de outra · `/api/notificacoes/push`: teste e desligamento de um aparelho só |
| Telas  | `/inicio`, `/eventos/[id]` e `/responsabilidades`: "Posso" e "Não posso" · `/inicio` e `/eventos/[id]`: oferta dos alertas e da instalação · `/notificacoes`: "Alertas neste aparelho" · `/menu` e menu lateral: "Instalar o app"                                                                                 |

| #    | Regra                                                                                                                                                                                                                                                                                                                                                                                                                               | Origem                               |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| E-28 | **A pessoa escalada responde pela função:** "Posso" ou "Não posso", no cartão do próximo encontro (Início), na página do encontro ou em Escalas › Minhas. O motivo do "Não posso" é opcional (até 200 caracteres). Só ela responde, só pelo que a liderança já confirmou (RN-18), e pode mudar até o encontro terminar. Confirmar, trocar e remover continuam com a liderança.                                                      | `[REQ]` usuário, 22/12/2026          |
| E-29 | **"Não posso" não tira a pessoa da escala.** Ela fica na função até a liderança trocar ou remover. Depois disso, não volta como sugestão para a mesma função naquele encontro, e essa vez não conta para o intervalo mínimo (RN-19).                                                                                                                                                                                                | `[DEC]`                              |
| E-30 | **Presença e função são duas respostas.** "Posso" não confirma presença. "Não vou" ao encontro vale como "não pode" para as funções da pessoa ali e desfaz o "Posso" que ela tinha dado; a tela oferece "Consigo fazer mesmo assim". Quem se coloca na escala já entra como "Posso".                                                                                                                                                | `[DEC]`                              |
| E-31 | **Quem vê a resposta e o motivo:** a própria pessoa e quem gerencia a escala daquele encontro. Os demais veem a escala como antes. O motivo não vai para avisos, textos do grupo, histórico nem Assistente, e é apagado na exclusão definitiva.                                                                                                                                                                                     | `[DEC]`                              |
| E-32 | **Função que ficou sem ninguém** aparece para quem cuida da escala nas Pendências do Início, no número de Escalas no menu e, com as notificações ligadas (RN-29), num aviso a quem montou a escala. Se essa pessoa não cuida mais dela, o aviso vai a todos que cuidam. Ele não diz quem nem por quê, e some se ninguém leu e a pessoa mudou de ideia ou a troca foi feita.                                                         | `[DEC]`                              |
| E-33 | **No texto para o grupo, quem não pode fica de fora.** Na escala, a função aparece como "a definir"; na lista de categorias, a linha fica vazia.                                                                                                                                                                                                                                                                                    | `[DEC]`                              |
| E-34 | **O lembrete da escala** sai só para função confirmada, e não para quem disse que não pode ou que não vai. Quem ainda não respondeu recebe junto "Diga se você pode."                                                                                                                                                                                                                                                               | `[DEC]`                              |
| E-35 | **Os alertas são de cada aparelho.** Ativar, testar e desativar valem para aquele em que a pessoa está; "Desativar em todos os aparelhos" serve para quem perdeu o celular. Sair da conta desliga os do aparelho.                                                                                                                                                                                                                   | `[DEC]`                              |
| E-36 | **Depois do "Vou" ou do "Posso", o app oferece uma coisa só:** no iPhone fora da tela de início, os passos para instalar; senão, os alertas deste aparelho; senão, a instalação. Os alertas só são oferecidos quando podem chegar. "Agora não" vale 30 dias naquele aparelho, e "Instalar o app" fica no Menu. No Início, ela não aparece enquanto o cartão dos primeiros passos está na tela, que já oferece o mesmo (23/12/2026). | `[REQ]` usuário, 22/12/2026, `[DEC]` |

### Contratos

- `POST /api/escalas/[id]/resposta` `{ resposta: 'posso' | 'nao_posso', motivo? }`: devolve `{ funcao }`, a função como ficou. Sem `motivo`, o que havia continua; vazio ou `null`, é apagado. Recusas: 400 em proposta, função cumprida ou trocada e encontro cancelado ou que já terminou; 403 para qualquer outra pessoa, inclusive a liderança.
- `GET /api/escalas` e as categorias de `GET /api/eventos/[id]`: `situacao` (`pode`, `nao_pode`, `nao_vai`, `sem_resposta` ou `null`) e `motivoResposta`, só para quem cuida da escala e para a própria pessoa.
- `GET /api/eventos/[id]` e `POST /api/eventos/[id]/inscricoes`: `minhasFuncoes`, as funções da própria pessoa ali, com a resposta e `podeResponder`.
- `GET /api/escalas/minhas`: cada item ganha `minha`, no mesmo formato, e `cancelado`.
- `GET /api/inicio`: `proximoEvento.funcoes`, `situacao` em `proximasResponsabilidades` e, para quem cuida da escala, `dashboard.pendencias.escalasParaTrocar` `{ total, eventoId }`, com o encontro mais perto. Este último só vem quando há o que trocar.
- `GET /api/notificacoes/push`: ganha `desligadosNasPreferencias`. `PUT` (teste) e `DELETE` com `endpoint` valem para um aparelho; sem ele, para todos.

### Defeitos antigos corrigidos no caminho

- O lembrete de 48 horas e o aviso de mudança do encontro iam para quem só estava numa proposta, ainda sem confirmação da liderança.
- Quem se colocava na escala recebia o aviso da própria escalação.
- Encontro cancelado continuava em "Suas responsabilidades", no Início, e nas respostas do Assistente sobre a escala.
- Na troca, quem escolhia a pessoa antes de as sugestões carregarem via a escolha virar a primeira sugestão.
- "Alertas neste aparelho" dizia "Ativo" se a pessoa tivesse ativado em qualquer um, e "Desativar" num aparelho sem alertas apagava os de todos.
- Quem saía da conta deixava o aparelho recebendo os avisos dela.
- Quem desligava os alertas em Preferências continuava vendo "Ativo" em Notificações, e o atalho de lá para Preferências abria a aba errada.
- Na página de um encontro, tocar em "Próximo encontro" no menu trocava o endereço, mas a tela continuava no encontro anterior.

### Testes

- Integração: `api-resposta-da-escala` (50 casos); `api-integracoes-notificacoes` e `api-pedidos-acesso` ganharam casos.
- Unidade: `resposta-da-escala`, `alertas-do-aparelho` e `oferta-do-app`; `gerador-escala` e `navegacao` ganharam casos.
- Ponta a ponta: `21-ninguem-esquece`; `06-navegacao-e-senha` ganhou um caso.
