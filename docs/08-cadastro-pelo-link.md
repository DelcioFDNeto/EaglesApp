# Cadastro pelo link

**Data:** 30/11/2026
**Status:** implementado e testado (API + telas). Telas conferidas no Chrome com a API simulada (celular 360/390 px e desktop, claro e escuro); falta conferir com o banco real.
**Atualizado em 10/12/2026:** foto obrigatória para maior, numa etapa antes do Draft; o aceite cobre dados cadastrais e foto; cada etapa diz para que serve (C-06, C-17 e C-18; desenho em `docs/superpowers/specs/2026-12-10-cadastro-foto-senha-consentimentos-design.md`).
**Atualizado em 18/12/2026:** quando a pessoa entrou nos Eagles, por uma edição do Outside ou pelo ano, no cadastro pelo link, no perfil e na ficha (C-19 a C-23).
**Atualizado em 22/12/2026:** quem toca em "Solicitar acesso" na tela de entrada aparece para líderes e conselheiros, que mandam a ficha em um toque (C-24 a C-30; desenho em `docs/superpowers/specs/2026-12-22-pedidos-de-acesso-design.md`).
**Por quê:** a equipe começou com só duas contas. Cadastrar cada membro à mão não escala; com o link, cada pessoa preenche a própria ficha, e a liderança só confere.

## Decisões do usuário (30/11/2026)

| #    | Decisão                                                                                                                                         |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| C-01 | **Fila de revisão.** Um link da equipe (trocável e desativável). Cada envio cai em "Cadastros recebidos" e só vira pessoa quando alguém aprova. |
| C-02 | Além de nome, nascimento, CEP, e-mail e celular: **como conheceu**, **disponibilidade e transporte**, **talentos** e **dados do Draft**.        |
| C-03 | Os dados do Draft são enviados no cadastro, mas **validados pelos líderes depois**.                                                             |
| C-04 | O **CEP completa bairro e cidade** (ViaCEP, consultado pelo servidor).                                                                          |

## O caminho

```
Líder cria o link → manda no WhatsApp → a pessoa preenche (9 etapas, ~3 min)
   → ficha na fila → líder/conselheiro confere duplicados, escolhe estágio e subgrupo
   → aprova (pessoa nova, ou junta com quem já existe) → "Gerar convite" → WhatsApp

Sem o link em mãos: "Solicitar acesso" na tela de entrada → pedido na lista da liderança
   → "Mandar ficha no WhatsApp" → a pessoa preenche → segue como acima
```

| Tela                      | Quem                    | O que faz                                                                                                                |
| ------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `/cadastro/[token]`       | Qualquer um com o link  | Ficha em etapas, com a foto antes do Draft e o cartão do Draft se montando ao vivo; rascunho no aparelho                 |
| `/solicitar-cadastro`     | Qualquer um             | Pedido de acesso: nome, e-mail e WhatsApp (opcional), só para maiores de 18 anos                                         |
| `/pessoas/cadastros`      | Líderes e conselheiros  | Os pedidos de acesso, a fila, o link (copiar, WhatsApp, trocar, desativar), onde as pessoas moram, as edições do Outside |
| `/pessoas/cadastros/[id]` | Líderes e conselheiros  | A ficha com a foto, possíveis duplicados, aprovar, juntar, descartar, gerar convite                                      |
| Ficha da pessoa           | Quem vê dados sensíveis | Seção "Do cadastro"; na avaliação do Draft, a autoavaliação e "Usar como base"                                           |

## Regras

| #    | Regra                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Origem                          |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| C-05 | **Menos de 16 anos não entra. 16 e 17: só nome, nascimento e o nome e telefone de um responsável.** Contato próprio, CEP, extras e Draft são descartados no servidor antes de gravar, mesmo que cheguem.                                                                                                                                                                                                                                                                         | ADR 0003, RN-30                 |
| C-06 | Maior de idade: celular, CEP e foto obrigatórios, e-mail opcional, **aceite do uso dos dados cadastrais e da foto** obrigatório. Na aprovação, o aceite vira dois registros de consentimento do titular, `dados_cadastrais` e `foto`, com a data do aceite; ficha antiga, sem foto, gera só `dados_cadastrais`.                                                                                                                                                                  | `[DEC]`, LGPD, 10/12/2026       |
| C-07 | **Autoavaliação nunca é nota oficial.** Fica em colunas próprias; o Draft usa só a avaliação da liderança, que pode partir dela ("Usar como base").                                                                                                                                                                                                                                                                                                                              | C-03                            |
| C-08 | Aprovar como pessoa nova segue as mesmas regras do cadastro feito pela liderança (mesma função `criarPessoa`): "membro" só por líderes, contato de login não pode ser de outra pessoa.                                                                                                                                                                                                                                                                                           | `[DEC]`, J-02                   |
| C-09 | **Juntar com quem já existe** só preenche o que está em branco: não apaga nada que a liderança anotou, não muda estágio nem subgrupo.                                                                                                                                                                                                                                                                                                                                            | `[DEC]`                         |
| C-10 | Duplicados sugeridos por telefone, e-mail ou nome escrito de outro jeito (sem acento/maiúscula).                                                                                                                                                                                                                                                                                                                                                                                 | `[DEC]`                         |
| C-11 | **Minimização:** decidida a ficha (aprovada ou descartada), os dados pessoais dela saem da fila. Fica o nome, a decisão e quem decidiu.                                                                                                                                                                                                                                                                                                                                          | `[DEC]`, LGPD                   |
| C-12 | O link nunca dá acesso ao app: só envia ficha para a fila. Token de 128 bits; trocar desativa o anterior na hora.                                                                                                                                                                                                                                                                                                                                                                | `[DEC]`                         |
| C-13 | Proteções da rota pública: limite por IP (15 fichas/h, 40 CEPs/10 min, 30 aberturas de link/10 min), armadilha para robôs, teto de 300 fichas pendentes.                                                                                                                                                                                                                                                                                                                         | `[DEC]`                         |
| C-14 | O CEP é consultado **pelo servidor**: só o CEP sai do app. Sem resposta do ViaCEP, a ficha segue só com o CEP; CEP inexistente é recusado.                                                                                                                                                                                                                                                                                                                                       | C-04                            |
| C-15 | A revogação do consentimento de um menor apaga também região, disponibilidade e talentos. O contato do responsável fica (é do adulto).                                                                                                                                                                                                                                                                                                                                           | RN-34                           |
| C-16 | Quem revisa recebe **um** aviso por dia de fichas novas, sem o nome (a notificação pode aparecer na tela bloqueada).                                                                                                                                                                                                                                                                                                                                                             | `[DEC]`                         |
| C-17 | **Foto de maior, antes do Draft:** "Tirar foto" (câmera da frente) ou "Escolher da galeria"; sem foto, a etapa não avança. O aparelho reduz para até 800 px (JPEG); o servidor confere o tipo pelo conteúdo (JPG, PNG ou WebP), comprime para WebP de até 800 px e guarda na própria ficha. Aprovar como pessoa nova: vira a foto de perfil. Juntar: só entra se a pessoa não tiver foto (C-09). Decidida a ficha, a foto sai dela (C-11). 16 e 17 anos não enviam foto (RN-31). | 10/12/2026                      |
| C-18 | **Só dois consentimentos:** dados cadastrais e foto. Os registros antigos de compartilhamento externo e de uso pela IA ficam no banco, fora das telas, e não se registram novos.                                                                                                                                                                                                                                                                                                 | ADR 0003 (emenda de 10/12/2026) |
| C-19 | **Quando entrou nos Eagles (opcional):** na etapa "Como você chegou", quem é maior pode escolher uma edição do Outside, dizer só o ano (de 2015 até hoje) ou marcar "Ainda não fui a um Outside", com o ano se quiser. No `/perfil` e na ficha da pessoa, o mesmo campo pode ser mudado depois. De 16 e 17 anos, o cadastro pelo link descarta a resposta antes de guardar.                                                                                                      | 18/12/2026                      |
| C-20 | **Edições do Outside:** ano e nome (até 80 caracteres), por equipe, na seção "Edições do Outside" de `/pessoas/cadastros`. Cria, edita, arquiva e restaura quem tem `settings.manage` ou `person.create` global. Mudar o ano de uma edição muda o ano de entrada de quem veio por ela.                                                                                                                                                                                           | 18/12/2026                      |
| C-21 | **Arquivar ou apagar:** a edição sem ninguém é apagada; com alguém vinculado, é arquivada. Arquivada, ela não pode ser escolhida de novo, mas fica com quem já entrou por ela, inclusive ao editar o perfil ou a ficha (até 22/12/2026, o campo aparecia em branco para quem não gerencia as edições).                                                                                                                                                                           | 18/12/2026                      |
| C-22 | **Na aprovação**, a entrada vai para a pessoa nova; ao juntar, só entra se a pessoa não tiver nenhuma (C-09). Se a edição foi apagada depois do envio, fica o ano.                                                                                                                                                                                                                                                                                                               | 18/12/2026                      |
| C-23 | A entrada na equipe é dado cadastral: revogar esse consentimento apaga também o ano e a edição.                                                                                                                                                                                                                                                                                                                                                                                  | RN-34                           |
| C-24 | **Pedido de acesso:** "Solicitar acesso", na tela de entrada, pede nome, e-mail, WhatsApp (opcional) e a confirmação de 18 anos ou mais. Quem tem 16 ou 17 pede por um responsável, com o contato dele. O pedido não dá acesso a nada.                                                                                                                                                                                                                                           | 22/12/2026, ADR 0003            |
| C-25 | **Quem vê e responde:** líderes e conselheiros (`person.create`, a permissão da fila), em `/pessoas/cadastros`, do pedido mais antigo para o mais novo. O Início e `/pessoas` mostram quantos esperam, somados às fichas. Com as notificações ligadas, sai um aviso por dia, sem o nome (como na C-16).                                                                                                                                                                          | 22/12/2026                      |
| C-26 | **Mandar a ficha:** o botão abre o WhatsApp da pessoa com a mensagem pronta e o link da equipe, ou o e-mail, quando ela não deixou número. Sem link ativo, o botão não aparece e a tela explica por quê. O app não registra que a ficha foi mandada.                                                                                                                                                                                                                             | 22/12/2026                      |
| C-27 | **Quem talvez já esteja no cadastro** é apontado por telefone, e-mail ou nome (C-10), com um botão que abre a lista de Pessoas já nela, onde fica o convite. Se a ficha da pessoa já chegou, o pedido leva à revisão.                                                                                                                                                                                                                                                            | 22/12/2026                      |
| C-28 | **O pedido sai da lista** quando chega a ficha com o mesmo e-mail ou telefone (na de 16 ou 17 anos, o telefone do responsável), quando a pessoa aceita o convite, quando alguém toca em "Tirar da lista", na exclusão permanente, na anonimização ou depois de 90 dias. Sair apaga o nome e os contatos; quando alguém tira, a auditoria guarda só quem tirou.                                                                                                                   | 22/12/2026, LGPD                |
| C-29 | **Pedido repetido** (mesmo e-mail) atualiza o que já existe, e os 90 dias recomeçam. A resposta é a mesma: a rota não conta a ninguém quem já pediu.                                                                                                                                                                                                                                                                                                                             | `[DEC]`                         |
| C-30 | Proteções da rota pública: limite de 5 pedidos por hora por IP, armadilha para robôs e teto de 300 pedidos na lista.                                                                                                                                                                                                                                                                                                                                                             | `[DEC]`                         |

## Banco (migração `0019_cadastro_por_link`)

- `link_cadastro` (um ativo por equipe, índice parcial) e `cadastro_recebido` (CHECK de status e de decisão coerente).
- `person_profile`: `cep`, `bairro`, `cidade`, `uf`, `como_conheceu`, `convidado_por`, `dias_disponiveis[]`, `turnos_disponiveis[]`, `tem_conducao`, `pode_dar_carona`, `talentos[]`, `responsavel_nome`, `responsavel_telefone`.
- `person_attribute`: `self_physical`, `self_biblical`, `self_mental`, `self_motor` (CHECK 0–10), `self_assessed_at`.
- A migração foi escrita à mão: as 0012–0018 (também à mão) deixaram o retrato do drizzle-kit desatualizado, e o gerador tentaria recriar tabelas existentes. O retrato `0019_snapshot.json` foi regerado para refletir o schema da época. Depois da `0021` o retrato parou de novo: o aviso está no [`README`](../README.md#comandos).

## Foto na ficha (migração `0038_cadastro_foto`)

- `cadastro_recebido`: `foto_base64` e `foto_mime`. A foto fica na ficha até a decisão porque todo arquivo do app tem uma pessoa como autora, e quem preenche o link ainda não é pessoa no app. Na aprovação, vira arquivo `perfil_foto` da pessoa, enviado por quem aprovou.
- A lista da fila não carrega fotos; só o detalhe da ficha devolve a foto, para quem revisa.
- O rascunho do aparelho guarda a foto. Se não houver espaço, guarda o resto, e a pessoa envia a foto de novo se recarregar a página.

## Entrada na equipe (migração `0045_entrada_outside`)

- `outside_edition`: `year` (CHECK 2015–2100), `name`, `position`, `archived_at` e quem criou, por equipe.
- `person_profile`: `entrada_ano` (CHECK 2015–2100), `entrada_outside_id` (vira nulo se a edição for apagada) e `ainda_sem_outside`.
- API: `GET` e `POST /api/cadastro/outside`, `PATCH` e `DELETE /api/cadastro/outside/[id]`. Quem só vê pessoas recebe as edições ativas; quem gerencia recebe também as arquivadas. Criar, editar, arquivar e apagar entram na auditoria.

## Pedidos de acesso (sem migração)

- `cadastro_pendente` já existia: nome, e-mail (único), telefone e data. Não guarda a equipe: quem pede ainda não é de nenhuma, e o app serve uma só.
- API: `POST /api/auth/solicitar-cadastro` (pública), `GET /api/cadastro/pedidos` e `DELETE /api/cadastro/pedidos/[id]`. As contagens saem em `/api/cadastro/link` e `/api/inicio`.
- As regras de quem é o pedido e de quando ele sai estão em `src/lib/server/cadastro/pedidos.ts`.

## Movimento

Cenário **Arena** desde 04/12/2026 (DESIGN.md §1, §6 e §9; desenho em `docs/superpowers/specs/2026-12-04-cadastro-arena-design.md`): vinho escuro com a águia, igual em qualquer tema do aparelho.

- A etapa atual sai e a nova entra no sentido em que a pessoa anda, com os blocos em cascata curta; a que sai fica inerte (um toque rápido nunca cai nela).
- O progresso é uma trilha de voo: a águia avança de ponto em ponto. A cada etapa o fundo se desloca um pouco e para.
- Escolhas em cartões com ícone, dias em botões redondos, o resto em pílulas: ao marcar, "pop" e visto desenhado.
- O cartão do Draft é uma carta de jogador montada ao vivo; as notas de 0 a 10 **não** animam (seguem o dedo).
- No final, o cartão é revelado uma vez: chega de costas (brasão), vira, as barras enchem, a águia pousa nele com a estrela e penas caem. Depois, "O que acontece agora" em 3 passos.
- Movimento reduzido: só esmaecer; o cartão já aparece de frente. Sem bibliotecas novas.

## Testes

- `tests/unit/cadastro-ficha.test.ts` (14): regra de idade, minimização do menor (sem foto), normalização, foto obrigatória para maior, opções válidas, entrada na equipe (anos, rótulos, tempo na equipe, edição arquivada no seletor, corpo enviado), ViaCEP (achado, inexistente, fora do ar, cache).
- `tests/unit/cadastro-estado.test.ts` (14): etapas por idade (a foto logo antes do Draft, menor sem foto), validação por etapa, corpo enviado (foto só de maior), erro do servidor levando à etapa certa, rascunho sem espaço para a foto.
- `tests/integration/api-cadastro-link.test.ts` (20): link e troca, CEP só com link válido, envio de maior (foto comprimida) e de menor, recusas (sem foto, arquivo que não é imagem, HEIC), robô, fila sem foto e detalhe com foto, aprovação nova (foto de perfil e dois consentimentos; membro só por líder), juntar (a foto antiga fica), contato em uso, descarte (a foto sai), ficha antiga sem foto, CHECKs, regiões, desativar, edições do Outside do cadastro à ficha (sincronizar o ano, arquivar, recusar a arquivada).
- `tests/e2e/04-cadastro-pelo-link.spec.ts`: o fluxo inteiro no navegador, com a etapa da foto, o aceite dos dois itens, a foto na revisão da liderança e a edição do Outside do link ao perfil, inclusive depois de arquivada.
- `tests/integration/api-pedidos-acesso.test.ts` (21): o formulário (idade, WhatsApp opcional, textos iguais aos da tela, pedido repetido, robô, teto), o aviso, a lista com o cadastro e a ficha de cada um, quem pode ver, as contagens e as saídas (ficha, responsável, convite, exclusão, "Tirar da lista").
- `tests/unit/pedidos-acesso.test.ts` (11) e `tests/unit/tempo.test.ts` (5): erros do formulário, mensagem do WhatsApp e do e-mail, resumo da contagem e "hoje", "ontem", "há N dias".
- `tests/e2e/19-pedidos-de-acesso.spec.ts`: do pedido na tela de entrada até o convite de quem já tem cadastro, e a lista esvaziando.

## Fica para depois (situação em 22/12/2026: nada feito ainda)

- Editar CEP, disponibilidade e talentos pela ficha da pessoa (hoje só vêm pelo link).
- Usar disponibilidade e talentos nas sugestões de escala e de local do PG (proposta D2 do [roteiro](07-roadmap-proximas-ondas.md#6-possíveis-incrementos-e-upgrades)).
