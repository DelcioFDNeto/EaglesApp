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
- **IA variada (`POST /api/eventos/ia-texto`):** gera versões inéditas de convite e descrição de evento (tons `acolhedor`, `animado` e `direto`) usando o provedor de IA configurado na equipe (com fallback local rotativo que evita repetir versões anteriores), exigindo `event.manage` e a flag `ia_assistente` ligada. Desde 24/12/2026, nomes e contatos vão ao modelo como códigos, e quem escreve a data, o lugar e o mapa do convite é o app.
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

---

## Atualização de 23/12/2026 — vontade de voltar

Desenho em `docs/superpowers/specs/2026-12-23-vontade-de-voltar-design.md`. O app lembrava a pessoa do que faltava fazer e quase não devolvia nada do que ela viveu: as fotos ficavam dentro da página de cada encontro, quem serviu não recebia uma palavra, e a conquista aparecia por seis segundos e sumia.

| Camada | Entrega                                                                                                                                                    |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Banco  | Migração `0051_conquistas`: tabela `conquista`, uma linha por pessoa e por tipo                                                                            |
| API    | `GET /api/inicio`: `momentosNovos` e `obrigado` · `GET /api/pessoas/me`: `ondeServiu` e `conquistas` · `POST /api/conquistas`: guarda as da própria pessoa |
| Rotina | A cada 10 minutos, confere as fotos e os vídeos em preparo · a partir das 8h, avisa quem serviu                                                            |
| Telas  | `/inicio`: "Obrigado por servir" e "Fotos novas" · `/perfil`: "Onde você serviu" e "Conquistas" · `/eventos/[id]#momentos`: abre direto nas fotos          |

| #    | Regra                                                                                                                                                                                                                                                                                                                                                     | Origem                               |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| E-37 | **Fotos novas no Início.** Um cartão mostra um encontro por vez: o que recebeu fotos ou vídeos por último, nos 14 dias anteriores, com até 4 miniaturas, o nome, a data e quantos ele tem. Aparece para quem já pode ver o encontro, e só com o serviço de mídias configurado. O toque abre o encontro direto nas fotos.                                  | `[REQ]` usuário, 23/12/2026          |
| E-38 | **O que a pessoa já viu fica no aparelho.** O cartão sai quando as fotos daquele encontro aparecem na tela dela e volta se chegarem outras. O servidor não registra quem viu o quê.                                                                                                                                                                       | `[DEC]`                              |
| E-39 | **Quem serviu:** quem estava confirmado na escala de um encontro que terminou e não foi cancelado, menos quem disse "Não posso" ou "Não vou". Se houve chamada, só quem foi marcado como presente ou atrasado, como na Frequência. A função que a liderança marcou como cumprida vale por si. Nome digitado não conta.                                    | `[DEC]`                              |
| E-40 | **"Obrigado por servir" no Início,** com as funções e o encontro, nos 7 dias depois dele. Fica 24 horas a partir da primeira vez que aparece naquele aparelho e não pede para ser fechado. Quem assina é o app: o texto não diz que a liderança escreveu.                                                                                                 | `[REQ]` usuário, 23/12/2026, `[DEC]` |
| E-41 | **O aviso de obrigado** sai uma vez por encontro, no dia seguinte, a partir das 8h, para dar tempo de a chamada ser feita. Depende das notificações ligadas (RN-29), segue a categoria "Escalas e tarefas" de Preferências e não vai por WhatsApp. Se o servidor ficou parado, quem serviu anteontem ainda recebe.                                        | `[DEC]`                              |
| E-42 | **"Onde você serviu", no perfil,** lista os últimos 50 encontros, com as funções e a data. Só a própria pessoa vê, sem total e sem comparação.                                                                                                                                                                                                            | `[REQ]` usuário, 23/12/2026, `[DEC]` |
| E-43 | **As conquistas ficam guardadas** no servidor, com o dia da primeira vez, e o perfil mostra à própria pessoa só as que ela tem. As que o aparelho já conhecia sobem quando ela abre o perfil, sem o dia, que ele não guardava. A exclusão definitiva apaga. Em 24/12/2026 elas viraram emblemas (EM-12, em [`docs/02`](02-modulo-02-pessoas-ciclo-2.md)). | `[REQ]` usuário, 23/12/2026, `[DEC]` |

### Contratos

- `GET /api/inicio`: `momentosNovos` traz até 3 encontros, do que recebeu por último ao mais antigo: `{ eventoId, titulo, inicio, fotos, videos, ultimaEm, itens }`, com até 4 `itens`. O link de cada miniatura só muda a cada 15 minutos, para o aparelho aproveitar a que já baixou. `obrigado` é `{ eventoId, titulo, inicio, funcoes }` ou `null`.
- `GET /api/pessoas/me`: `ondeServiu`, no mesmo formato do `obrigado`, do mais recente ao mais antigo, e `conquistas`, `{ chave, em }`, com `em: null` quando o dia não é conhecido.
- `GET /api/eventos/[id]/midias`: ganha `ultimaEm`, quando a última ficou pronta.
- `POST /api/conquistas` `{ conquistas: [{ chave, em }] }`: responde 204. Mandar de novo não muda o dia guardado, e um dia no futuro vira a hora do servidor. Recusas: 400 para tipo desconhecido ou lista vazia; 403 para visitante, que não tem perfil.

### Defeito antigo corrigido no caminho

- Foto ou vídeo que terminava de ser preparado depois de fechada a tela de quem enviou só ficava pronto quando alguém abria aquele encontro.

### Testes

- Integração: `momentos-no-inicio` (8 casos), `quem-serviu` (23) e `conquistas` (11); `api-momentos` ganhou um caso.
- Unidade: `momentos-vistos`, `obrigado` e `conquistas-guardadas`.
- Ponta a ponta: `23-vontade-de-voltar`.

---

## Atualização de 23/12/2026 — telas de quem lidera

Desenho em `docs/superpowers/specs/2026-12-23-telas-de-quem-lidera-design.md`. Quem lidera usa a página do encontro em momentos diferentes: antes, monta a escala e convida; na hora, faz a chamada; depois, guarda as fotos. Estava tudo numa página só, e no celular a chamada só começava depois de quatro telas de rolagem. O formulário de evento ocupava três.

Só o app mudou: sem migração, sem rota nova e sem mudança na API.

| Tela                                    | O que mudou                                                                                                                          |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `/eventos/[id]`                         | Quatro abas para quem lidera: Encontro, Escala, Respostas e Chamada. Quem só participa continua com a página inteira, na mesma ordem |
| `/eventos/novo`, `/eventos/[id]/editar` | À vista, nome, começo e local. O resto fica em "Mais opções"                                                                         |

| #    | Regra                                                                                                                                                                                                                                                                                                                                                                                                   | Origem                               |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| E-44 | **A página do encontro tem abas para quem cuida do encontro, da escala ou da presença.** Encontro: a própria resposta, o convite, os Momentos e os anexos. Escala: as categorias e as outras responsabilidades. Respostas: quem falta e, depois, quem respondeu. Chamada: o check-in por QR Code (se ligado), a chamada e o resultado. O nome, a data, o local e os botões ficam sempre acima das abas. | `[REQ]` usuário, 23/12/2026          |
| E-45 | **Qual aba abre.** "Encontro". Para quem faz a chamada, de 1 hora antes do começo em diante, "Chamada". Vale a hora em que a página abriu: a aba não troca sozinha. Encontro cancelado abre em "Encontro". O link das fotos abre em "Encontro", e o do QR Code, em "Chamada".                                                                                                                           | `[DEC]`                              |
| E-46 | **A aba fica no endereço** (`?aba=`): recarregar e voltar abrem na mesma. Trocar de aba não perde o texto que estava sendo escrito nem interrompe o envio de fotos.                                                                                                                                                                                                                                     | `[DEC]`                              |
| E-47 | **Na hora do encontro, os Momentos sobem** para antes do convite, na aba Encontro, também a partir de 1 hora antes.                                                                                                                                                                                                                                                                                     | `[DEC]`                              |
| E-48 | **O formulário mostra nome, começo e local.** Os outros campos ficam em "Mais opções", que diz numa linha o que está valendo: ninguém cria um encontro com uma escolha que não viu. O tipo e o subgrupo ficam à vista quando são obrigatórios e o app não tem o que sugerir. Vale para criar, duplicar e editar.                                                                                        | `[REQ]` usuário, 23/12/2026, `[DEC]` |
| E-49 | **Erro num campo guardado** abre "Mais opções" e leva até ele.                                                                                                                                                                                                                                                                                                                                          | `[DEC]`                              |
| E-50 | **Mudar o começo leva o término junto,** com a mesma duração. Quem muda o término muda a duração, e um encontro sem término continua sem.                                                                                                                                                                                                                                                               | `[DEC]`                              |
| E-51 | **Endereço novo com o link do mapa antigo.** Se o endereço muda e o link que veio com ele continua o mesmo, a tela avisa e oferece tirar o link.                                                                                                                                                                                                                                                        | `[DEC]`                              |

### Defeitos antigos corrigidos no caminho

- No formulário, público sem ninguém e respostas repetidas mostravam o erro, mas a tela não ia até ele. E a mensagem do público continuava ali depois de a pessoa escolher alguém.
- Na chamada, o botão "Atrasou" tinha outro nome para leitor de tela e comando de voz ("chegou atrasado(a)"): quem dizia "Atrasou" não o acionava.
- No cabeçalho do encontro, um endereço comprido deixava o alfinete sozinho numa linha e empurrava o resto para baixo. E o link "Abrir no Maps" tinha 22 px de altura; a área de toque agora passa dos 44 px do projeto. Vale para todos.

### Testes

- Unidade: `abas-do-encontro` (6 casos); `formulario-evento` ganhou 12.
- Ponta a ponta: `24-telas-de-quem-lidera` (6). Os testes 02, 05, 14, 16, 17 e 20 passaram a abrir a aba ou "Mais opções" antes de usar o que ficou guardado, e a auditoria de acessibilidade do 13 passou a cobrir o formulário e as quatro abas.

---

## Atualização de 24/12/2026 — o Asa preenche, a pessoa confirma

Desenho em `docs/superpowers/specs/2026-12-24-asa-acoes-design.md`. Dá para pedir ao Asa "confirma que eu vou", "não posso na recepção", "coloca o Fulano na mensagem do PG" ou "marca um PG sábado às 19h". Ele mostra um cartão preenchido, e só o toque no botão grava.

Só as rotas que as telas já usavam gravam, e as regras deste módulo não mudaram: responde quem está no público ou gerencia o encontro, o que já aconteceu ou foi cancelado não recebe resposta, e ninguém entra duas vezes na mesma função. Se a rota recusar, a mensagem dela aparece no cartão.

| No cartão            | Grava em                            | Quem pode                                 |
| -------------------- | ----------------------------------- | ----------------------------------------- |
| Resposta ao encontro | `POST /api/eventos/[id]/inscricoes` | A própria pessoa                          |
| Resposta na escala   | `POST /api/escalas/[id]/resposta`   | A própria pessoa                          |
| Alguém na escala     | `POST /api/escalas`                 | Quem monta a escala daquele encontro      |
| Encontro novo        | `POST /api/eventos`                 | Quem pode criar encontro naquele subgrupo |

- **O encontro que ele supõe.** Sem dizer qual, o "vou" é do encontro aberto na tela ou, em outra tela, do próximo que ainda falta responder. O nome e a data aparecem no cartão, e dá para trocar quando há mais de um.
- **Encontro novo pelo Asa** traz o tipo, o começo e o que a pessoa disse. O que ficou de fora vale como em "Novo evento" (E-48), e o link do encontro criado aparece no cartão.
- **As telas abertas se atualizam:** Eventos, a página do encontro, Escalas e o Início mostram o que foi gravado sem recarregar a página.

### Defeito antigo corrigido no caminho

- Com a tela Escalas já aberta, tocar num aviso que leva à escala de outro encontro trocava o endereço, e a tela continuava no mesmo.

### Testes

- Integração: `ia-acoes`.
- Ponta a ponta: `27-asa-agindo-no-app`.

---

## Atualização de 24/12/2026 — feriados no calendário

Desenho e fontes das datas em `docs/superpowers/specs/2026-12-24-feriados-e-acompanhamento-design.md`. Quem marcava um PG ou um retiro saía do app para conferir se caía num feriado.

Sem migração e sem rota nova: o app calcula as datas. A API só mudou no que o Asa responde.

| Tela                                                      | O que mudou                                                                                                                                                            |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/eventos`                                                | Marca no dia, lista dos feriados do mês, nome do feriado na Semana e no cartão do encontro, e "Feriados de 2026", com troca de ano. `?dia=AAAA-MM-DD` abre naquele dia |
| `/eventos/novo`, `/eventos/[id]/editar` e o cartão do Asa | Dizem quando o dia escolhido é feriado                                                                                                                                 |

| #    | Regra                                                                                                                                                                                                                                                                                                                                                                | Origem                      |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| E-52 | **O calendário traz os feriados nacionais e os pontos facultativos federais,** com marcas diferentes: traço cheio para feriado, tracejado para ponto facultativo. Quando o ponto facultativo vale só parte do dia, o horário aparece ("até as 14h").                                                                                                                 | `[REQ]` usuário, 24/12/2026 |
| E-53 | **As datas são calculadas,** de 2003 em diante, pelas leis dos feriados e pela Páscoa. O que o governo decide a cada ano fica numa linha por portaria (`PORTARIAS`, em `src/lib/shared/feriados.ts`). Ano sem portaria mostra os pontos facultativos como "previsto". Antes de 2025, só os feriados aparecem, porque as portarias mais antigas não foram conferidas. | `[DEC]`                     |
| E-54 | **Feriado não impede nada.** O formulário avisa, e o encontro pode ser marcado assim mesmo.                                                                                                                                                                                                                                                                          | `[DEC]`                     |
| E-55 | **Feriado estadual, municipal e data comemorativa não entram.** Perguntado por um feriado do estado ou da cidade, o Asa diz que o app não tem.                                                                                                                                                                                                                       | `[DEC]`                     |

### Defeitos antigos corrigidos no caminho

- Sem nenhum encontro marcado, ou com um filtro sem resultado, o calendário sumia da tela.
- A Semana abria sempre na primeira do mês, e não no dia escolhido.
- No celular, a célula de hoje invadia a vizinha.

### Testes

- Unidade: `feriados` (6 casos, com as listas oficiais de 2025 e 2026); `ia-leitura` e `ia-acoes-leitura` ganharam casos.
- Integração: `ia-direto` ganhou casos.
- Ponta a ponta: `28-feriados`.
