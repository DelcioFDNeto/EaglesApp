# Feriados no calendário e aviso de acompanhamento — design

**Data:** 24/12/2026
**Situação:** pronto no código em 24/12/2026 (`3e596af`). Pedido: "Continue com o que falta e adicione uma feature referente ao calendário que deve ser preenchido com os pontos facultativos e feriados nacionais ao longo dos anos". O que faltava era o aviso de acompanhamento, a última parte da Fase 2 do [`PLANEJAMENTO_IA_ZERO_COST.md`](../../../PLANEJAMENTO_IA_ZERO_COST.md) (D3 do [`docs/07`](../../07-roadmap-proximas-ondas.md)).

## 1. Por quê

- **Feriados:** quem marca um PG ou um retiro precisa saber se cai num feriado, e hoje sai do app para conferir.
- **Acompanhamento:** o app já sabe qual visitante voltou e quem parou de vir, mas só conta a quem lembra de perguntar.

## 2. Feriados: de onde vêm as datas

| O quê                                                                                        | Fonte                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1/1, 21/4, 1/5, 7/9, 2/11, 15/11 e 25/12                                                     | [Lei 662/1949](https://legis.senado.leg.br/norma/542212), na redação da [Lei 10.607/2002](https://legis.senado.leg.br/norma/552483)                                                                                                                                                                                                                                                                                                                                                                                                               |
| 12/10, Nossa Senhora Aparecida                                                               | [Lei 6.802/1980](https://www.planalto.gov.br/ccivil_03/leis/l6802.htm)                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 20/11, Consciência Negra, desde 2024                                                         | [Lei 14.759/2023](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2023/lei/l14759.htm)                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Paixão de Cristo, dois dias antes da Páscoa                                                  | As portarias anuais a listam como feriado nacional. Pela [Lei 9.093/1995](https://www.planalto.gov.br/ccivil_03/leis/l9093.htm), ela é feriado religioso, declarado em lei municipal                                                                                                                                                                                                                                                                                                                                                              |
| Pontos facultativos de 2025: os de todo ano, com o Dia do Servidor em 27/10, mais 2/5 e 20/6 | Portaria do Ministério da Gestão ([página oficial](https://www.gov.br/gestao/pt-br/assuntos/noticias/2024/dezembro/gestao-divulga-calendario-de-feriados-e-pontos-facultativos-em-2025)), a [mudança para 27/10](https://www.gov.br/gestao/pt-br/assuntos/noticias/2025/outubro/ponto-facultativo-do-dia-do-servidor-publico-sera-antecipado-para-27-de-outubro) e a [inclusão de 2/5](https://www.coad.com.br/home/noticias-detalhe/131503/mgi-altera-ato-que-dispoe-sobre-feriados-e-pontos-facultativos-para-as-reparticoes-publicas-federais) |
| Pontos facultativos de 2026: os de todo ano, com o Dia do Servidor em 30/10, mais 20/4 e 5/6 | Portaria MGI 11.460/2025 ([página oficial](https://www.gov.br/gestao/pt-br/assuntos/noticias/2025/dezembro/confira-o-calendario-oficial-de-feriados-nacionais-e-pontos-facultativos-em-2026)) e a [Portaria MGI 8.821/2026](https://legismap.com.br/leis-e-normas/portaria-mgi-n-8-821-de-26-10-2026), que mudou o dia                                                                                                                                                                                                                            |

Os de todo ano, iguais nas duas portarias: segunda e terça de Carnaval, Quarta-feira de Cinzas até as 14h, Corpus Christi, Dia do Servidor Público, e as vésperas do Natal e do Ano Novo a partir das 13h.

**A portaria de 2027 não foi encontrada publicada até 24/12/2026.** Por isso, de 2027 em diante os pontos facultativos aparecem como "previsto".

## 3. Feriados: abordagens

- **O app calcula (escolhida).** As datas dependem só do ano e da Páscoa, que se calcula. Funciona sem internet, para qualquer ano, sem tabela, sem cadastro e sem custo. O que não se calcula, porque o governo decide a cada ano, fica numa lista curta dentro do app: uma linha por portaria.
- **Buscar numa API de feriados.** O calendário dependeria de um serviço de terceiros para mostrar datas que não mudam, e o app deixaria de funcionar sem internet.
- **A liderança cadastra.** Trabalho todo ano, e o calendário ficaria vazio até alguém lembrar.

## 4. Feriados: o que a pessoa vê

- **Mês:** o dia ganha uma marca que não depende só da cor: traço cheio para feriado, tracejado para ponto facultativo. Logo abaixo da grade, a lista do mês, como na folhinha de parede. Tocar no dia diz qual é.
- **Semana:** o nome aparece embaixo do dia.
- **"Feriados de 2026":** abre o ano inteiro, com ‹ e › para trocar de ano. Tocar numa data leva ao dia no calendário.
- **Lista:** o cartão do encontro diz quando o dia dele é feriado.
- **Sem nenhum encontro marcado,** ou com um filtro sem resultado, o calendário continua à mão. Antes, ele sumia.
- **Corrigido no caminho:** a Semana abre no dia escolhido (abria sempre na primeira do mês), o título é "Dezembro de 2026" (era "Dezembro De 2026") e, no celular, a célula de hoje não invade mais a vizinha.
- **Novo evento, edição e o cartão do Asa:** quando o dia escolhido é feriado, o formulário diz qual. É só um aviso: dá para marcar assim mesmo.
- **O Asa responde, sem modelo:** "quando é o próximo feriado?", "tem feriado em abril?", "feriados de 2027", "dia 21/4 é feriado?". O botão "Ver no calendário" abre o mês com o dia escolhido (`/eventos?dia=AAAA-MM-DD`). Perguntado por um feriado do estado ou da cidade, ele diz que o app não tem.
- **E entende o feriado como dia:** "tem PG no feriado?", "marca um PG no feriado às 19h", "marca um culto no Natal às 10h". Em "marca um culto de Natal dia 24", o Natal continua sendo o nome do encontro.

**Fica de fora:** feriados estaduais e municipais, datas comemorativas e o que cada empresa ou escola decide sobre os pontos facultativos.

## 5. Acompanhamento: a regra

Uma só, no servidor, para o aviso, a tela Frequência, o Asa e as Análises.

- **Visitante que voltou:** quem está como visitante e veio a 3 encontros ou mais nos últimos 60 dias.
- **Quem sumiu:** quem já passou de visitante e não veio a nenhum encontro nos últimos 60 dias. Líder e conselheiro ficam de fora, pelo papel que têm hoje: são quem acompanha. Quem saiu da equipe ou está com a conta desativada também.
- **Sem alarme falso.** Só conta como sumido quem está cadastrado há 60 dias ou mais e poderia ter vindo a pelo menos 3 encontros com chamada feita: os da equipe toda, os do subgrupo em que estava no dia ou os que eram para ele. Encontro cancelado não conta. Antes, quem se cadastrou ontem aparecia para o Asa como "sem presença em 60 dias".
- **Vale o dia do encontro,** e não o dia em que a chamada foi registrada.
- **Quando ainda não dá para avaliar,** o Asa diz: "Ninguém com sinal de atenção nos últimos 60 dias. Ainda não dá para avaliar 2 pessoas: cadastro recente ou menos de 3 encontros com chamada."

## 6. Acompanhamento: abordagens

- **Aviso sem nomes, que leva a uma lista (escolhida).** O aviso pode aparecer na tela bloqueada, e a regra C-16 já tira o nome dos avisos para a liderança. A lista fica em Frequência, "Vale procurar", e serve também a quem não recebe avisos.
- **Um aviso por pessoa, com o nome.** Mais direto, mas fere a C-16, e a primeira rodada poderia mandar dezenas.
- **Abrir a conversa com o Asa.** Depende de o assistente estar ligado.

## 7. Acompanhamento: como funciona

- **Quando:** a partir das 8h, um aviso por dia no máximo, e só se houver alguém novo. Vale o que estava registrado até ontem: a chamada do PG de hoje fica para amanhã. Só no app e nos alertas do aparelho, e só com as notificações da equipe ligadas.
- **Para quem:** quem pode ver a frequência (líderes e conselheiros). Cada um recebe a conta de quem acompanha: a equipe toda ou o seu subgrupo, e nunca sobre si mesmo.
- **Não repete:** a pessoa entra no aviso uma vez. Volta a entrar só se vier de novo e sumir outra vez. Para isso, uma coluna nova no perfil guarda o último aviso dado, e ela é apagada com o perfil.
- **A lista "Vale procurar"** fica no alto da Frequência e mostra quem está na regra naquele momento, avisado ou não: primeiro os visitantes, depois quem parou de vir, com a data da última vez. Em ordem alfabética, porque não é ranking. Mostra cinco nomes, e o resto a um toque. Os filtros da tela não mexem nela: é sempre dos últimos 60 dias.

## 8. Publicar

O app e a API são publicados separados. O app novo com a API antiga não mostra "Vale procurar"; o app antigo ignora o que a API nova manda a mais. A migração só acrescenta uma coluna.
