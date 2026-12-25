# M02 Pessoas — Ciclo 2: editar pessoa e caminhada (jornada), com histórico

**Data:** 26/11/2026
**Status:** implementado e testado (API + telas). Telas conferidas com a API simulada; falta conferir com o banco real.
**Nomes:** o que aqui se chama PG hoje se chama **subgrupo** (desde 27/11/2026), e o conselheiro atua na equipe toda.
**Por quê agora:** segundo bloqueio do PG piloto. Sem isso, ninguém leva um visitante a recorrente nem a membro (seção 10 do briefing).

## Decisões do usuário (26/11/2026)

| #    | Decisão                                                                                                                             |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------- |
| J-01 | **Só o estágio "membro Eagles" dá acesso de membro.** Visitante e recorrente ficam com o acesso de visitante. A troca é automática. |
| J-02 | **Conselheiro, no próprio PG, move entre visitante e recorrente.** Entrar em "membro" ou sair dele é dos líderes.                   |

## O que entrou

| Camada | Entrega                                                                                                                          |
| ------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Banco  | Migração `0009_jornada_estagio` (só dados): perfil para todos, estágio alinhado ao acesso, nascimento trazido para `person`      |
| API    | `GET` e `PATCH /api/pessoas/[id]` · `POST /api/pessoas/[id]/estagio`                                                             |
| API    | `POST /api/pessoas`: campo `estagio` (padrão visitante) no lugar de `papel`; grava o primeiro registro do histórico ("Cadastro") |
| API    | `PUT /api/pessoas/me`: não muda mais o estágio; nascimento gravado em `person`; regra de idade                                   |
| Telas  | `/pessoas/[id]` (dados, caminhada, histórico) · nome clicável e estágio na lista · cadastro com os estágios permitidos           |

## Regras de negócio

| #    | Regra                                                                                                                                                                                   | Origem                   |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| J-03 | A jornada tem três estágios: visitante, recorrente, membro. Conselheiro e líder são **papéis de acesso**, não estágios.                                                                 | `[DEC]`                  |
| J-04 | Mudar de estágio grava o histórico (de, para, motivo, quem, quando, PG) e a auditoria (inclusive a troca de papel base).                                                                | `[REQ]` §10, RN-28       |
| J-05 | A troca de acesso só mexe no papel base (`visitante` ↔ `membro`, escopo próprio). Papéis de PG (conselheiro), globais e personalizados não são tocados.                                 | `[DEC]`                  |
| J-06 | A primeira entrada em "membro" grava a data de entrada nos Eagles. Sair e voltar não a apaga.                                                                                           | `[DEC]`                  |
| J-07 | Cadastrar alguém direto como membro segue J-02: só líderes.                                                                                                                             | `[DEC]`, decorre de J-02 |
| J-08 | A própria pessoa não muda o próprio estágio (o campo é ignorado em `/api/pessoas/me`).                                                                                                  | `[DEC]`, decorre de J-04 |
| P-01 | Editar dados exige `person.update` e `person.view_sensitive` no PG da pessoa (ou globais). Líder só é editado por líder.                                                                | `[DEC]`, seção 11.2      |
| P-02 | Contato, nascimento, família e observações só aparecem com `person.view_sensitive` (ou para a própria pessoa).                                                                          | RN-32                    |
| P-03 | A auditoria de edição guarda **quais** campos mudaram, não os valores: contato e observações não vão para o log.                                                                        | `[DEC]`, RN-28           |
| P-04 | O contato editado na ficha é para falar com a pessoa. O contato de **login** só muda pelo convite.                                                                                      | `[DEC]`                  |
| I-01 | Idade mínima de 16 anos.                                                                                                                                                                | `[REQ]` D-03             |
| I-02 | 16 e 17 anos: só nome e presença. Contato, observações e família são recusados, e ninguém dessa idade fica com conta de acesso, até existir o registro de consentimento do responsável. | ADR 0003, RN-30          |
| I-03 | A data de nascimento que vale é `person.birth_date` (o perfil guarda só uma cópia).                                                                                                     | ADR 0003                 |

## Por que a migração mexe em dados

Antes deste ciclo, todo perfil nascia "visitante", inclusive o de quem foi cadastrado com acesso de membro. Com J-01 ligado sem alinhar os dados, o primeiro conselheiro que marcasse um desses membros como "recorrente" tiraria o acesso dele. A migração põe no estágio "membro" quem já tem papel `membro`, `conselheiro`, `lider` ou `master`. Ninguém perde nem ganha acesso com ela.

## Fica para depois (situação em 22/12/2026)

- ✅ **Anúncios "para conselheiros" e "para líderes"** usavam o campo de estágio, que não guarda mais esses valores. Feito na Onda 3: o aviso é direcionado pelo papel de acesso.
- ✅ **Registro de consentimento** do responsável (ADR 0003). Feito na Onda 3 e revisto em 10/12/2026: só dados cadastrais e foto.
- ✅ **Transferir de PG**. Feito no Ciclo 3 ([`docs/04`](04-modulo-04-grupos-ciclo-3.md)).

## Testes

`tests/integration/api-pessoas-jornada.test.ts`, com 17 casos:

- quem vê e quem edita;
- cada fronteira de J-02;
- a troca real de acesso, conferida no `loadActor`;
- data de entrada;
- papéis de PG preservados;
- auditoria sem valores sensíveis;
- piso de idade e regime de menor;
- perfil próprio;
- cadastro com estágio;
- a migração 0009 aplicada sobre dados no formato antigo.

## Critérios de aceitação

- [x] Líder e conselheiro editam os dados de uma pessoa do seu alcance
- [x] Conselheiro leva visitante a recorrente; líder leva a membro, e o acesso acompanha
- [x] Cada mudança aparece no histórico da pessoa e na auditoria
- [x] Regra de idade aplicada na ficha e no perfil próprio
- [x] Telas conferidas no celular (360 px, claro e escuro) no Chrome com API simulada — falta apenas conferência ponta a ponta com PostgreSQL local numa máquina com Docker

---

## Atualização de 24/12/2026 — foto enquadrada e emblemas

Desenho em `docs/superpowers/specs/2026-12-24-foto-audio-privacidade-emblemas-design.md`. A foto de perfil era cortada no centro, sem perguntar, e o app comemorava sempre as mesmas quatro coisas.

| Camada | Entrega                                                                                                                                                                                                                                                                               |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Banco  | Migração `0054_emblemas`: tabelas `emblema` e `emblema_pessoa`, coluna `person_profile.emblemas_na_carta`, permissão `emblem.manage` e os 16 emblemas com que a equipe começa                                                                                                         |
| API    | `GET` e `POST /api/emblemas` · `GET`, `PUT` e `DELETE /api/emblemas/[id]` · `POST /api/emblemas/[id]/pessoas` · `DELETE /api/emblemas/[id]/pessoas/[pessoaId]`: para quem cuida deles                                                                                                 |
| API    | `POST` e `PATCH /api/emblemas/conferir`: entrega os novos, e o app diz quais mostrou · `GET` e `PUT /api/pessoas/me/emblemas`: os da própria pessoa · `GET /api/pessoas/[id]/emblemas`: os de quem ela pode ver · `GET /api/inicio`: `chegada.emblemas`, o que cada primeiro passo dá |
| Telas  | `/emblemas`, `/emblemas/novo`, `/emblemas/[id]` e `/emblemas/[id]/editar` · seções no `/perfil` e na ficha · primeiros passos no `/inicio` · folha "Sua foto" no perfil e nos primeiros passos                                                                                        |

### Foto de perfil

- Escolhida a imagem, abre a folha "Sua foto": arrastar move, dois dedos ou o controle "Aproximar" aproximam, tocar centraliza, e o teclado tem os próprios controles. O círculo mostra como ela fica nas listas. É a mesma peça da ficha de cadastro.
- "Ajustar enquadramento" reabre a foto que já está no perfil. O app guarda só o quadrado escolhido: dá para mover e aproximar dentro dele, não para afastar. Quem quer mais espaço escolhe a imagem outra vez.
- Foto que veio de um link de fora não tem esse botão: o navegador não deixa cortar imagem de outro site.

### Regras dos emblemas

| #     | Regra                                                                                                                                                                                                                                                                                                                                       | Origem                               |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| EM-01 | **A pessoa ganha por algo que fez,** no app ou fora dele. O que o app sabe conferir, ele entrega sozinho; o resto, a liderança entrega.                                                                                                                                                                                                     | `[REQ]` usuário, 24/12/2026          |
| EM-02 | **A liderança personaliza:** cria, muda nome, frase, símbolo (36), forma (6), cor (9) e regra, para de entregar e apaga. O desenho é montado pelo app, para ficar legível nos dois temas. Não há imagem enviada.                                                                                                                            | `[REQ]` usuário, 24/12/2026, `[DEC]` |
| EM-03 | **O que o app confere sozinho:** foto no perfil, app instalado, lembretes ligados, primeiros passos completos, tour, ficha do Draft completa e o preparo do app pela liderança. E, "a partir de" um número: encontros respondidos, a que veio e em que serviu, encontros com fotos dela nos Momentos, tarefas concluídas e anos nos Eagles. | `[DEC]`                              |
| EM-04 | **Qualquer resposta vale.** "Não vou" também dá "Palavra dada": o emblema é por avisar, não por poder ir.                                                                                                                                                                                                                                   | `[DEC]`                              |
| EM-05 | **Quem já fez ganha na hora.** Criar um emblema com regra, ou mudar a regra, entrega a quem já cumpriu. O servidor confere quando a pessoa faz algo, quando abre o app e a cada 6 horas, para quem não o abre.                                                                                                                              | `[DEC]`                              |
| EM-06 | **Ninguém perde.** Mudar a regra ou parar de entregar não tira de quem tem. Só sai o que a liderança entregou à mão, se foi engano, ou o emblema apagado, que some de todos. A tela diz quantas pessoas o têm antes de apagar.                                                                                                              | `[DEC]`                              |
| EM-07 | **A liderança pode entregar qualquer um à mão,** a uma pessoa ou a até 200 de uma vez, com um motivo de até 140 caracteres que só aparece no app. O aviso no celular leva o nome do emblema, nunca o motivo.                                                                                                                                | `[DEC]`                              |
| EM-08 | **Quem cuida:** `emblem.manage`, de líder e conselheiro. Criar e mudar pede a permissão na equipe toda. Quem cuida de um subgrupo entrega, vê e conta só as pessoas dele.                                                                                                                                                                   | `[DEC]`                              |
| EM-09 | **Quem vê:** a própria pessoa e quem já pode abrir a ficha dela. A lista "Para ganhar" é só da própria pessoa.                                                                                                                                                                                                                              | `[DEC]`, persona "o fiscal"          |
| EM-10 | **Até três na carta de jogador,** escolhidos pela pessoa. Enquanto ela não escolhe, vão os mais recentes; se tira todos, a carta fica sem nenhum.                                                                                                                                                                                           | `[DEC]`                              |
| EM-11 | **Sem pontos, níveis, ranking nem comparação.** O app não diz quanto falta nem mostra quem não tem.                                                                                                                                                                                                                                         | `[DEC]`, P-05 do Ciclo 4             |
| EM-12 | **As quatro conquistas viraram emblemas,** com o dia em que foram ganhas: "Palavra dada", "Vestiu a camisa", "Boas-vindas ao ninho" e "Ninho pronto".                                                                                                                                                                                       | `[DEC]`                              |
| EM-13 | **O Master não coleciona,** porque é invisível para a equipe, e o visitante não tem perfil no app. A exclusão definitiva apaga os emblemas da pessoa.                                                                                                                                                                                       | `[DEC]`                              |

### Os 16 com que a equipe começa

| Emblema                                                  | Como se ganha                                                                                  |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Cara conhecida · Palavra dada · Sempre à mão · Na escuta | Os quatro primeiros passos: foto, responder a um encontro, instalar o app e ligar os lembretes |
| Boas-vindas ao ninho                                     | Os quatro primeiros passos completos                                                           |
| Sobrevoo                                                 | Fazer o tour                                                                                   |
| Primeiro voo · De casa                                   | Vir a 1 encontro e a 10 encontros                                                              |
| Mãos à obra · Coração de servo                           | Servir em 1 encontro e em 10 encontros                                                         |
| Olhar atento                                             | Mandar fotos de um encontro para os Momentos                                                   |
| Vestiu a camisa                                          | Completar a ficha do Draft                                                                     |
| Raízes                                                   | Completar 3 anos nos Eagles                                                                    |
| Ninho pronto                                             | Preparar o app para a equipe: aparece só para quem cuida disso                                 |
| Trouxe um amigo · Mão estendida                          | A liderança entrega                                                                            |

### Defeito antigo corrigido no caminho

- Trocar a foto no meio da edição do perfil apagava o que a pessoa já tinha digitado nos outros campos.

### Limites conhecidos

- **"Raízes" conta pelo ano de entrada,** porque o cadastro só guarda o ano: quem entrou em 2023 completa 3 anos em 1º de janeiro de 2026.
- **"Sempre à mão" depende do que o navegador conta.** O app sabe que foi instalado quando a pessoa aceita a instalação, quando o navegador avisa ou quando ela o abre pelo ícone. No iPhone, só pelo ícone.

### Testes

- Unidade: `foto-enquadrar`, `enviar-foto-de-perfil`, `emblemas`, `emblemas-no-app`, `emblemas-onde-ganhar` e `emblemas-gestao`.
- Integração: `emblemas`, `emblemas-regras`, `emblemas-iniciais` e `conquistas`.
- Ponta a ponta: `07-foto-do-celular`, `22-primeira-semana`, `23-vontade-de-voltar` e `31-emblemas`.

---

## Atualização de 25/12/2026 — Draft, Hall dos Líderes e Aniversariantes

Desenho em `docs/superpowers/specs/2026-12-25-draft-hall-dos-lideres-aniversariantes-design.md`. O Draft mostrava o sorteio todo de uma vez, e membro e líder viam quase a mesma tela. O Hall não contava quem já liderou a equipe. A tela de aniversariantes era uma lista.

| Camada | Entrega                                                                                                                                                    |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Banco  | Migração `0055_hall_dos_lideres`: tabelas `lider_hall` e `lider_hall_periodo` e o escopo de arquivo `lider_foto`. Não muda nem apaga linha nenhuma         |
| API    | `GET` e `POST /api/hall/lideres` · `PUT` e `DELETE /api/hall/lideres/[id]` · `POST /api/hall/fotos` com `uso=lider`                                        |
| API    | `GET /api/draft/perfis`: foto, apelido e quem é a pessoa da sessão · `POST /api/draft/sugerir`: `variacao`, para pedir outra combinação, e quantas existem |
| Telas  | `/draft` com as abas Times, Elenco e Montar · `/hall-da-fama?aba=lideres` · `/aniversariantes`                                                             |

### Regras do Hall dos Líderes

| #     | Regra                                                                                                                                                                                         | Origem                               |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| HL-01 | **Vê o mural quem vê o Hall:** líder, conselheiro e membro (`hall.view`). Mexe quem cuida do Hall: líder e conselheiro (`hall.manage`).                                                       | `[DEC]`                              |
| HL-02 | **O mandato registrado em Liderança manda.** Quem é nomeado já entra no mural, e o período não se muda por lá. Renovação emenda no período anterior.                                          | `[REQ]` usuário, 25/12/2026, `[DEC]` |
| HL-03 | **Quem liderou antes do app entra à mão:** alguém do cadastro ou só o nome, com até 6 períodos. O ano de início e o de fim são obrigatórios; o mês, não. Sem o mês, o app mostra só os anos.  | `[REQ]` usuário, 25/12/2026, `[DEC]` |
| HL-04 | **Períodos da mesma pessoa que se encostam viram um só.**                                                                                                                                     | `[DEC]`                              |
| HL-05 | **A mesma pessoa aparece uma vez,** com todos os períodos.                                                                                                                                    | `[DEC]`                              |
| HL-06 | **Nomeação feita por engano pode ser escondida do mural.** O mandato continua no histórico da Liderança.                                                                                      | `[DEC]`                              |
| HL-07 | **O Master nunca aparece.**                                                                                                                                                                   | `[DEC]`                              |
| HL-08 | **A foto enviada passa pelo serviço de mídias,** sem localização nem dados do aparelho. Sem ela, vale a do perfil, com a regra das fotos de menor ([ADR 0003](adr/0003-dados-de-menores.md)). | `[DEC]`                              |
| HL-09 | **Quem sai do cadastro continua no mural:** é a história da equipe. Quem é excluído em definitivo sai dele, com a foto, a frase e a história.                                                 | `[DEC]`                              |
| HL-10 | **O mural não compara ninguém** nem diz quem ficou mais tempo. A ordem é a do tempo.                                                                                                          | `[DEC]`, P-05 do Ciclo 4             |

A frase tem até 160 caracteres, e a história, até 800. As duas são opcionais.

### Regras do Draft

- **Naipe é o que a pessoa tem de mais forte:** Físico, Bíblico, Mental ou Coordenação. Quem é parelho nos quatro, com até 1 ponto de diferença, é Coringa. A média não aparece na frente da carta.
- **Um Draft novo chega fechado.** Cada um escolhe entre assistir à revelação e ver os times direto. O link que a liderança manda no WhatsApp convida sem dizer os times.
- **A primeira combinação é a melhor que o app encontra,** e nenhuma das outras fica pior que ela no equilíbrio.
- **Foto de menor** segue a regra de sempre: só para ele e para quem vê os dados sensíveis dele.

### Aniversariantes

- Quem vê idade, contato e foto não mudou. O WhatsApp de "Dar os parabéns" só abre para quem já via o telefone.
- **Quem nasceu em 29 de fevereiro** faz a festa no dia 28 quando o ano não é bissexto. O lembrete do dia também: antes, em ano comum, essa pessoa não era lembrada.

### Testes

- Unidade: `draft`, `draft-naipes`, `draft-regras`, `draft-revelacao`, `hall-lideres`, `hall-mural`, `aniversarios` e `pedacos`.
- Integração: `api-draft`, `api-hall-lideres`, `api-hall-fotos`, `exclusao-definitiva`, `ia-nada-vaza` e `api-calendario-aniversariantes`.
- Ponta a ponta: `32-draft`, `33-hall-dos-lideres`, `34-aniversariantes` e `13-acessibilidade-wcag`.
