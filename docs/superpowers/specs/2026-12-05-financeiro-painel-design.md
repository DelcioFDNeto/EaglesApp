# Financeiro: painel, contribuições do mês e lançamento rápido

**Data:** 05/12/2026
**Status:** aprovado em 05/12/2026; implementado em 05/12/2026 (plano: `docs/superpowers/plans/2026-12-05-financeiro-painel.md`)
**Abordagem escolhida:** 3, "painel com cartões que abrem telas próprias" (decisão do usuário em
05/12/2026)
**Projeto 2 de 4:** depois do polimento das telas internas (feito) vêm este, o Hall da Fama e o
assistente de IA.

## Por quê

Os Eagles vão começar agora a registrar o dinheiro da equipe. Não há registro anterior em lugar
nenhum. O dinheiro vai entrar de dois jeitos:

- **Contribuição mensal do conselho.** Todo mês, cada pessoa do conselho contribui. Mais para frente,
  membros mais ativos também poderão contribuir.
- **Vendas nos eventos da igreja.** Comida e produtos feitos à mão, vendidos em eventos ao longo do
  ano.

Os gastos ainda não foram definidos. A conta bancária será de pessoa física (PF), e o banco ainda não
foi escolhido.

O módulo de hoje foi feito para ver; lançar era difícil (o botão ficava escondido até a correção
`3642e4b`, que ainda não está no main). Ele precisa responder de relance a três perguntas: quanto
temos, quem falta pagar e como foi a última venda. E registrar precisa caber em poucos toques, no
celular, no meio de um PG ou no fim de um evento.

## Objetivos

1. Um painel que responde às três perguntas acima, com cartões que abrem os detalhes.
2. Contribuição mensal com valor livre e um mínimo (escolha do usuário): está em dia quem deu pelo
   menos o mínimo no mês.
3. Lançamento rápido no celular: valor primeiro, categoria em botões, data de hoje já marcada.
4. O saldo do app igual ao real desde o primeiro dia: saldo inicial e dinheiro separado em conta e
   espécie.
5. O resultado de cada evento: o que entrou, o que saiu e a diferença.

## Fora do escopo

- Integração com banco, importação de extrato e Pix automático (RF-08.12 continua futuro).
- Registrar cada venda uma a uma (o app não é caixa registradora).
- Exportação em PDF (RF-08.11 continua só com CSV).
- Mudar as etapas de aprovação de despesas: o fluxo continua igual, só muda de lugar.
- Hall da Fama e assistente de IA (projetos seguintes).

## O que faria isto falhar, mesmo funcionando

- O saldo do app diferente do dinheiro que existe de verdade.
- Registrar uma contribuição levar mais que uns poucos toques.
- Alguém ver quanto outra pessoa pagou sem ter permissão para isso.
- Um lançamento poder ser editado ou apagado (o livro-caixa é imutável).
- O app ficar mais pesado no celular.

## Restrições

- **Livro-caixa imutável (RN-21):** nada se edita nem se apaga; corrige-se com estorno. O gatilho
  `finance_transaction_imutavel` continua valendo, e as colunas novas são preenchidas só ao lançar.
- **Valores em centavos inteiros**, nunca ponto flutuante.
- **RN-22 `[REQ]`:** contribuição pode ter valor mínimo definido pelos líderes; doação nunca tem
  mínimo.
- **RN-24 `[REQ]`:** líder vê tudo; conselheiro, conforme permissão; membro, as próprias
  contribuições.
- **Permissões só pelo `policy.ts`:** a tela esconde, mas quem barra é a API.
- **Peso:** JS inicial do Início abaixo de 100 KB (`node deploy/peso-inicial.mjs`, hoje 81,2 KB).
- **E2E no limite de login:** a suíte faz 20 logins de 127.0.0.1, exatamente o limite por IP em 5
  minutos (`ratelimit.ts`). Novos testes de ponta a ponta só cabem depois de abrir folga.
- **Meses no fuso de Brasília (-03:00, fixo),** como em `src/lib/server/eventos/recorrencia.ts`. Um
  pagamento às 22h de 31 de janeiro conta em janeiro, não em fevereiro.
- **Quem gerencia o financeiro,** neste documento: quem tem `finance.approve` ou `settings.manage`
  (hoje, os líderes). É o mesmo critério de "gerenciar categorias" de hoje.

## O que existe hoje (base para o desenho)

- **Lançamento:** a API já aceita data (`occurredAt`), contribuinte (`personId`) e conta
  (`accountId`). O formulário não manda nenhum dos três: tudo fica com a data de hoje e sem quem
  pagou.
- **Contas:** a tabela `finance_account` (tipos `caixa`, `pix`, `especie`, `banco`) e a API existem.
  Nenhuma tela usa.
- **Mínimos:** `contribution_rule` guarda o mínimo por categoria e papel (ou para todos), com período
  `mensal` ou `avulso`. Hoje a API **recusa** uma entrada abaixo do mínimo.
- **Visibilidade:** o conselheiro com escopo global (o padrão) já vê todos os lançamentos, inclusive
  quem pagou. O membro vê só os próprios.
- **Totais:** a tela do financeiro soma o saldo só sobre os 200 lançamentos mais recentes que passam
  pelos filtros. O Início soma tudo. Com o uso, os dois vão divergir.
- **Aviso ao contribuinte:** uma entrada confirmada com `personId` já notifica a pessoa.
- **Categorias iniciais (`3642e4b`):** Contribuições, Ofertas e doações, Inscrições e eventos
  (entrada); Lanches e alimentação, Materiais, Transporte, Eventos e atividades, Outras despesas
  (saída).

## Abordagens consideradas

| Abordagem                                     | Como fica                                                                  | Troca                                                           |
| --------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------- |
| 1) Uma tela só, rolando                       | Saldo, contribuições, último evento e lançamentos, um embaixo do outro.    | A mais rápida de fazer; fica comprida no celular com o uso.     |
| 2) Abas por assunto                           | Resumo, Contribuições, Eventos, Lançamentos, Ajustes.                      | Cada aba focada; trocar de aba para ver o básico; abas apertam. |
| **3) Painel com cartões e telas (escolhida)** | Painel com saldo e um cartão por assunto; cada cartão abre a própria tela. | Mais telas para fazer; o painel continua enxuto com o uso.      |

Escolha do usuário: **3**.

## O desenho

### 1. Painel (`/financeiro`)

```
Financeiro                                        [Ajustes]
Saldo R$ 1.250              conta R$ 900 · espécie R$ 350
[ Contribuições de dezembro     3 de 5 pagaram · 1 atrasado › ]
[ Bazar de dezembro      entrou 420 · saiu 240 · + R$ 180   › ]
[ Lançamentos de dezembro       12 · +R$ 890 · −R$ 310      › ]
[ Aprovações                    2 aguardando                › ]
                                                         [+]
```

_(valores de exemplo)_

- **Saldo:** o total e quanto há em cada conta. Aparece para quem vê todos os lançamentos (líder e
  conselheiro com escopo global). O membro não vê o saldo da equipe.
- **Contribuições do mês:**
  - Para quem vê todos os lançamentos: quantos pagaram e quantos estão atrasados.
  - Para os demais contribuintes: só a própria situação ("Sua contribuição de dezembro: paga").
- **Último evento** com lançamentos: o que entrou, o que saiu e o resultado.
- **Lançamentos do mês:** quantos, quanto entrou e quanto saiu.
- **Aprovações:** só com a aprovação de despesas ligada e para quem revisa ou aprova.
- **Primeiro uso:** para quem gerencia o financeiro, sem saldo inicial e sem lançamentos, o painel
  abre com um cartão "Comece pelo saldo de hoje", que leva aos Ajustes.
- **Botão [+]:** abre o lançamento rápido, para quem pode lançar ou pedir.
- **Membro:** vê a própria contribuição, os próprios lançamentos e, se a aprovação estiver ligada, o
  pedido de reembolso.

### 2. Lançamento rápido (folha por cima da tela)

Abre pelo [+] em qualquer tela do financeiro, e já preenchido quando vem de um cartão (contribuição
de alguém, venda de um evento).

1. **Tipo:** Entrada · Saída · Entre contas (este só para quem lança e só com duas contas ou mais).
2. **Valor** em número grande, com teclado numérico.
3. **Categoria** em botões (as categorias ativas do tipo; as de sistema não aparecem).
4. **Como:** Pix · Dinheiro · Cartão · Transferência. A conta vem disso: Dinheiro vai para Espécie,
   o resto vai para Conta. Com mais de uma conta que não seja espécie, aparece a escolha da conta.
5. **Data:** Hoje (marcado) · Ontem · escolher. Nunca no futuro.
6. **Campos que dependem da categoria:**
   - **Contribuição mensal:**
     - **Quem pagou:** obrigatório; a lista de contribuintes vem primeiro, e dá para buscar qualquer
       pessoa.
     - **Mês:** o atual já vem marcado. Dá para marcar meses anteriores ainda em aberto (desde o
       início da pessoa) e meses à frente (até 12). Vários meses criam um lançamento por mês.
     - **Valor:** é o valor de cada mês e já vem com o mínimo da pessoa. Com vários meses, a folha
       mostra o total. Abaixo do mínimo, o app avisa "fica faltando R$ X" e registra assim mesmo.
     - **Aviso à pessoa:** um por registro, mesmo com vários meses (hoje sai um por lançamento).
   - **Vendas:** evento (opcional) e, no lugar do valor único e do "Como", dois valores: Pix e
     Dinheiro. Isso cria até dois lançamentos, um em cada conta.
   - **Saída:** evento (opcional) e comprovante (foto da câmera ou da galeria, opcional, RN-20).
   - Subgrupo (PG) e descrição ficam em "Mais detalhes", fechado.
7. **Descrição:** opcional. Em branco, o servidor escreve uma (ex.: "Contribuição de dezembro/2026",
   "Vendas: Bazar de dezembro").
8. **Salvar:** aviso com o visto desenhado. "Lançar outro" mantém tipo, categoria, data e evento.

Com a aprovação de despesas ligada, quem só pode pedir vê a mesma folha no modo "Pedir reembolso",
como hoje.

### 3. Contribuições (`/financeiro/contribuicoes`)

- **Mês** escolhido no topo (o atual por padrão) e a lista de contribuintes com a situação:
  - **Pago:** deu pelo menos o mínimo no mês.
  - **Parcial:** deu menos; mostra quanto falta.
  - **Falta:** ainda não deu nada no mês atual.
  - **Atrasado:** algum mês anterior ficou incompleto; mostra quantos.
- Para quem pode lançar, tocar numa pessoa abre o lançamento já com ela, o mês e o mínimo.
- **Ano inteiro:** uma grade pessoa × mês. No celular, uma pessoa por linha, com os meses
  rolando de lado (ou outra solução, com quem constrói).
- **Lista de contribuintes** (quem gerencia o financeiro):
  - Começa com quem tem papel de conselheiro ou líder, a partir do mês em que a liderança configura
    a contribuição.
  - Dá para incluir qualquer pessoa (o membro que passar a contribuir), tirar alguém (a partir de um
    mês; o histórico fica) e mudar o mês de início de cada um.
  - O mês de início de cada pessoa é, por padrão, o mês de início geral ou o mês em que ela foi
    incluída, o que vier depois. Meses antes disso não contam para "em dia".
  - Quem vira conselheiro depois aparece numa sugestão "Fora da lista", com o botão Incluir.
- **Quando um mês vira atraso:** só quando ele acaba. O mês atual aparece como "falta", nunca como
  "atrasado".
- **Pagamento abaixo do mínimo:** é registrado, e o mês fica parcial. Vários pagamentos no mesmo mês
  se somam.
- **Estorno** de uma contribuição devolve o mês à situação anterior.
- **Quem vê a lista completa:** quem vê todos os lançamentos (líder e conselheiro com escopo global),
  o mesmo critério de hoje (RN-24). Os demais veem só a própria situação. Para esconder dos
  conselheiros, a liderança muda o escopo deles em Administração.
- Contribuição de alguém fora da lista vale como entrada normal e aparece nos lançamentos, mas sem
  "em dia".

### 4. Eventos (`/financeiro/eventos` e `/financeiro/eventos/[id]`)

- **Lista:** eventos com lançamentos, do mais recente para o mais antigo, com o que entrou, o que
  saiu e o resultado.
- **Detalhe:** os totais, os lançamentos do evento e os botões "Lançar venda" e "Lançar gasto"
  (abrem a folha já com o evento).
- **Resultado** é tudo o que entrou menos tudo o que saiu ligado ao evento, de qualquer categoria. Por
  isso também serve para o custo do Outside.
- O evento precisa existir no calendário do app. Para vender num evento da igreja, ele é criado em
  Eventos (com um tipo que a liderança cria, ex.: "Evento da igreja").

### 5. Lançamentos (`/financeiro/lancamentos`)

O livro-caixa de hoje, reorganizado:

- **Navegação:** um mês por vez (o atual por padrão), com setas para o anterior e o próximo. Assim a
  lista não esbarra no limite de 200 linhas.
- **Lista:** agrupada por dia, com categoria, conta, quem pagou, evento e comprovante.
- **Filtros:** os de hoje, numa gaveta: tipo, categoria, responsável, evento e subgrupo.
- **Ações:** estorno (líder) e, na mesma tela, a exportação em CSV e o resumo para o WhatsApp.
- **Entre contas:** os dois lados aparecem como uma linha só ("Espécie → Conta"), e o estorno desfaz
  os dois.

### 6. Aprovações (`/financeiro/aprovacoes`)

A fila de hoje (`AprovacoesFila`) na própria tela, sem mudar o comportamento.

### 7. Ajustes (`/financeiro/ajustes`)

Só para quem gerencia o financeiro.

- **Saldo inicial:**
  - Quanto há hoje em cada conta, com a data. A API aceita um por conta; outro só depois do estorno
    do anterior.
  - O texto lembra que, numa conta PF, entra só o dinheiro dos Eagles.
  - Saldo inicial e "entre contas" nunca passam pela aprovação de despesas.
- **Contas:**
  - Duas já vêm criadas: Conta (banco) e Espécie.
  - Dá para renomear (quando escolherem o banco), criar outra e desativar.
- **Contribuição mensal:** a categoria mensal (uma só; padrão: Contribuições), o mínimo por papel (as
  regras de hoje, com período mensal) e o mês de início geral. Definir o mês de início é o que liga a
  contribuição mensal: antes disso, o cartão e a tela de contribuições não aparecem (controle nasce
  desligado, como diz a descoberta).
- **Categorias:** as de hoje, mais "Vendas" (entrada) entre as iniciais.
- **Aprovação de despesas:** as etapas de hoje, mudadas para cá.

### 8. Regras de totais (em todo o app)

- **Saldo inicial e "entre contas"** não são arrecadação nem despesa. Ficam fora de "arrecadado" e
  "despesas" no painel, no Início, no assistente, no CSV e no resumo do WhatsApp. Entram no saldo:
  o total é o saldo inicial mais o que entrou menos o que saiu, e "entre contas" só muda quanto há
  em cada conta.
- **Somas sobre tudo:** os saldos são somados sobre todos os lançamentos confirmados, no banco, e
  não sobre a página que a tela listou. Isso corrige a diferença entre a tela do financeiro e o
  Início.
- **Lançamentos antigos sem conta** aparecem numa linha "Sem conta", só se houver.

### 9. Dados (decisões técnicas)

- **`finance_transaction`**, colunas novas, preenchidas só ao lançar:
  - `reference_month`: o mês a que a contribuição se refere; só em categoria mensal.
  - `transfer_id`: liga os dois lados de um "entre contas".
  - O gatilho de imutabilidade passa a conferir também essas colunas na transição de aprovação.
- **`finance_category`:** coluna nova `system_kind` (`saldo_inicial`, `transferencia` ou nada).
  Categorias de sistema não aparecem nos botões e não se editam.
- **Tabela nova de contribuintes:** equipe, pessoa, categoria, mês de início, mês de fim (opcional),
  quem incluiu e quando.
- **Mínimo de cada pessoa:** a regra mensal do papel dela. Se mais de uma se aplica, vale a maior.
  Sem regra de papel, vale a regra "para todos". Sem nenhuma regra, qualquer valor conta.
- **Categoria mensal:** guardada como configuração da equipe (uma só).
- **RN-22 na API:**
  - Na categoria mensal, a entrada abaixo do mínimo passa a ser aceita (o mês fica parcial).
  - Nas demais categorias, continua recusada, como hoje.
- **Dados iniciais:** as contas Conta e Espécie, a categoria Vendas e as duas categorias de sistema.
  Equipes novas nascem com elas. As que já existem recebem pela migração, só o que faltar, como na 0029.
- **API:** novos pontos para o painel, os contribuintes, a grade de contribuições, os eventos, o
  saldo inicial e o "entre contas". O formato fica com o plano.

### 10. Visual

- Segue o polimento (direção B):
  - números com `CardKpi` e `.tabular`;
  - cartões com o acabamento da carta de jogador;
  - a águia nas telas vazias;
  - "pop" e visto ao salvar;
  - tema claro e escuro;
  - movimento reduzido respeitado.
- Componentes que já existem: `Gaveta` para a folha e os filtros, `Segmentos` para o tipo, `Chips`
  para categoria e forma de pagamento, `GraficoMensal` se couber no detalhe.
- Feito primeiro para 360 px. No computador, o painel tem duas colunas.

### 11. Verificação

- **Primeiro, abrir folga no E2E:** um login por arquivo de teste (`storageState`), para caber o
  financeiro novo sem esbarrar no limite de 20 logins.
- **Unitários:**
  - situação de cada mês (pago, parcial, falta, atrasado), com mínimo por papel e mês de início e de
    fim;
  - totais com saldo inicial, "entre contas" e estorno;
  - contribuição de vários meses.
- **Integração (API):**
  - o membro não vê a situação de outra pessoa;
  - entrada abaixo do mínimo mensal aceita e avulsa recusada;
  - o "entre contas" e o estorno dele;
  - o saldo inicial só para quem gerencia.
- **E2E:**
  - saldo inicial;
  - contribuição pelo cartão de uma pessoa;
  - venda com Pix e dinheiro num evento;
  - "entre contas";
  - a visão do membro.
- **Checagens:** `format:check`, `check`, `npm test`, os dois builds e o peso; capturas em 360, 390
  e 1440 px, claro e escuro.
- **Documentos:** RF-08.7 passa a implementado no roadmap (`docs/07-roadmap-proximas-ondas.md`).

## Decisões tomadas por quem constrói (para o usuário conferir)

1. **Conselheiros veem a lista completa de contribuições.** Na conversa, eu tinha proposto mostrar só
   aos líderes. Mas o conselheiro já vê hoje todos os lançamentos, inclusive quem pagou; esconder a
   lista não protegeria nada. Para restringir, a liderança muda o escopo deles em Administração.
2. **Pagamento abaixo do mínimo é registrado** e deixa o mês parcial. Hoje o app recusa. Dinheiro
   recebido precisa entrar no caixa.
3. **O mês atual só vira atraso quando acaba.** Não há dia de vencimento.
4. **A lista de contribuintes começa com conselheiros e líderes**, e a liderança ajusta.
5. **Vendas entram pelo total do evento**, em Pix e em dinheiro no mesmo formulário. O evento é
   opcional, mas é ele que mostra o resultado.
6. **Para vender num evento da igreja, ele precisa estar no calendário do app.**
7. **O membro não vê o saldo da equipe** (RN-24).
8. **Duas contas já vêm criadas, Conta e Espécie**, e a forma de pagamento escolhe a conta.
9. **A descrição fica opcional;** em branco, o app escreve uma.
10. **"Entre contas"** existe para depositar o dinheiro das vendas na conta (ou sacar).

## Fica com quem constrói

- A divisão do `+page.svelte` de hoje (cerca de 1.440 linhas) em telas e componentes.
- O formato dos pontos novos da API.
- Se o "entre contas" usa uma categoria de sistema que serve aos dois lados (isenta da checagem de
  tipo) ou duas, uma de entrada e outra de saída.
- Como a grade do ano cabe no celular.
- Os textos exatos e o ajuste fino de espaço, dentro dos limites acima.
