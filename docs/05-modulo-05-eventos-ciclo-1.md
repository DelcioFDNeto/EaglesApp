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
