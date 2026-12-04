# Cadastro pelo link

**Data:** 30/11/2026
**Status:** implementado e testado (API + telas). Telas conferidas no Chrome com a API simulada (celular 360/390 px e desktop, claro e escuro); falta conferir com o banco real.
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
Líder cria o link → manda no WhatsApp → a pessoa preenche (8 etapas, ~3 min)
   → ficha na fila → líder/conselheiro confere duplicados, escolhe estágio e subgrupo
   → aprova (pessoa nova, ou junta com quem já existe) → "Gerar convite" → WhatsApp
```

| Tela                      | Quem                    | O que faz                                                                        |
| ------------------------- | ----------------------- | -------------------------------------------------------------------------------- |
| `/cadastro/[token]`       | Qualquer um com o link  | Ficha em etapas, com o cartão do Draft se montando ao vivo; rascunho no aparelho |
| `/pessoas/cadastros`      | Líderes e conselheiros  | O link (copiar, WhatsApp, trocar, desativar), a fila, onde as pessoas moram      |
| `/pessoas/cadastros/[id]` | Líderes e conselheiros  | A ficha, possíveis duplicados, aprovar, juntar, descartar, gerar convite         |
| Ficha da pessoa           | Quem vê dados sensíveis | Seção "Do cadastro"; na avaliação do Draft, a autoavaliação e "Usar como base"   |

## Regras

| #    | Regra                                                                                                                                                                                                    | Origem          |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| C-05 | **Menos de 16 anos não entra. 16 e 17: só nome, nascimento e o nome e telefone de um responsável.** Contato próprio, CEP, extras e Draft são descartados no servidor antes de gravar, mesmo que cheguem. | ADR 0003, RN-30 |
| C-06 | Maior de idade: celular e CEP obrigatórios, e-mail opcional, **aceite do uso dos dados** obrigatório. O aceite vira um registro de consentimento (`titular`) na aprovação.                               | `[DEC]`, LGPD   |
| C-07 | **Autoavaliação nunca é nota oficial.** Fica em colunas próprias; o Draft usa só a avaliação da liderança, que pode partir dela ("Usar como base").                                                      | C-03            |
| C-08 | Aprovar como pessoa nova segue as mesmas regras do cadastro feito pela liderança (mesma função `criarPessoa`): "membro" só por líderes, contato de login não pode ser de outra pessoa.                   | `[DEC]`, J-02   |
| C-09 | **Juntar com quem já existe** só preenche o que está em branco: não apaga nada que a liderança anotou, não muda estágio nem subgrupo.                                                                    | `[DEC]`         |
| C-10 | Duplicados sugeridos por telefone, e-mail ou nome escrito de outro jeito (sem acento/maiúscula).                                                                                                         | `[DEC]`         |
| C-11 | **Minimização:** decidida a ficha (aprovada ou descartada), os dados pessoais dela saem da fila. Fica o nome, a decisão e quem decidiu.                                                                  | `[DEC]`, LGPD   |
| C-12 | O link nunca dá acesso ao app: só envia ficha para a fila. Token de 128 bits; trocar desativa o anterior na hora.                                                                                        | `[DEC]`         |
| C-13 | Proteções da rota pública: limite por IP (15 fichas/h, 40 CEPs/10 min, 30 aberturas de link/10 min), armadilha para robôs, teto de 300 fichas pendentes.                                                 | `[DEC]`         |
| C-14 | O CEP é consultado **pelo servidor**: só o CEP sai do app. Sem resposta do ViaCEP, a ficha segue só com o CEP; CEP inexistente é recusado.                                                               | C-04            |
| C-15 | A revogação do consentimento de um menor apaga também região, disponibilidade e talentos. O contato do responsável fica (é do adulto).                                                                   | RN-34           |
| C-16 | Quem revisa recebe **um** aviso por dia de fichas novas, sem o nome (a notificação pode aparecer na tela bloqueada).                                                                                     | `[DEC]`         |

## Banco (migração `0019_cadastro_por_link`)

- `link_cadastro` (um ativo por equipe, índice parcial) e `cadastro_recebido` (CHECK de status e de decisão coerente).
- `person_profile`: `cep`, `bairro`, `cidade`, `uf`, `como_conheceu`, `convidado_por`, `dias_disponiveis[]`, `turnos_disponiveis[]`, `tem_conducao`, `pode_dar_carona`, `talentos[]`, `responsavel_nome`, `responsavel_telefone`.
- `person_attribute`: `self_physical`, `self_biblical`, `self_mental`, `self_motor` (CHECK 0–10), `self_assessed_at`.
- A migração foi escrita à mão: as 0012–0018 (também à mão) deixaram o retrato do drizzle-kit desatualizado, e o gerador tentaria recriar tabelas existentes. O retrato `0019_snapshot.json` foi regerado e agora reflete o schema real.

## Movimento

Cenário **Arena** desde 04/12/2026 (DESIGN.md §1, §6 e §9; desenho em `docs/superpowers/specs/2026-12-04-cadastro-arena-design.md`): vinho escuro com a águia, igual em qualquer tema do aparelho.

- A etapa atual sai e a nova entra no sentido em que a pessoa anda, com os blocos em cascata curta; a que sai fica inerte (um toque rápido nunca cai nela).
- O progresso é uma trilha de voo: a águia avança de ponto em ponto. A cada etapa o fundo se desloca um pouco e para.
- Escolhas em cartões com ícone, dias em botões redondos, o resto em pílulas: ao marcar, "pop" e visto desenhado.
- O cartão do Draft é uma carta de jogador montada ao vivo; as notas de 0 a 10 **não** animam (seguem o dedo).
- No final, o cartão é revelado uma vez: chega de costas (brasão), vira, as barras enchem, a águia pousa nele com a estrela e penas caem. Depois, "O que acontece agora" em 3 passos.
- Movimento reduzido: só esmaecer; o cartão já aparece de frente. Sem bibliotecas novas.

## Testes

- `tests/unit/cadastro-ficha.test.ts` (8): regra de idade, minimização do menor, normalização, opções válidas, ViaCEP (achado, inexistente, fora do ar, cache).
- `tests/unit/cadastro-estado.test.ts` (6): etapas por idade, validação por etapa, corpo enviado, erro do servidor levando à etapa certa.
- `tests/integration/api-cadastro-link.test.ts` (13): link e troca, CEP só com link válido, envio de maior e de menor, recusas, robô, fila e duplicados, aprovação nova (membro só por líder), juntar, contato em uso, descarte, CHECKs, regiões, desativar.

## Fica para depois

- Editar CEP, disponibilidade e talentos pela ficha da pessoa (hoje só vêm pelo link).
- Usar disponibilidade e talentos nas sugestões de escala e de local do PG.
- O antigo "Solicitar acesso" (`/solicitar-cadastro`) continua existindo; pode passar a apontar para o link ativo.
