# Pedidos de acesso — design

**Data:** 22/12/2026
**Situação:** aprovado e implementado em 22/12/2026

## 1. Por quê

Quem toca em "Solicitar acesso", na tela de entrada, deixa nome, e-mail e telefone. O pedido vai para uma tabela que nenhuma tela mostra, ninguém é avisado e a limpeza apaga depois de 90 dias. A pessoa fica esperando uma resposta que não vem (`docs/07`, C1).

O objetivo: líderes e conselheiros verem quem pediu e responderem em um toque.

## 2. O que foi aprovado

| #   | Decisão                                                                                                                                                                                        |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | O formulário continua curto: nome, e-mail e **WhatsApp (opcional)**, mais a confirmação **"Tenho 18 anos ou mais"**. Quem tem 16 ou 17 pede por um responsável, com o contato dele (ADR 0003). |
| D2  | O pedido aparece em **Pessoas › Cadastros**, na seção "Pedidos de acesso", com há quanto tempo chegou e os contatos. Os parados há até 90 dias também aparecem.                                |
| D3  | O **Início** mostra "Cadastros para revisar" nas Pendências, somando pedidos e fichas.                                                                                                         |
| D4  | Um toque **manda a ficha no WhatsApp** da pessoa (o link de cadastro da equipe, com a mensagem pronta).                                                                                        |
| D5  | Se quem pediu **já está no cadastro**, o pedido mostra o cadastro dela, para gerar o convite por lá.                                                                                           |
| D6  | Quando a **ficha da pessoa chega**, o pedido sai da lista sozinho.                                                                                                                             |
| D7  | **"Tirar da lista"** apaga os dados do pedido.                                                                                                                                                 |

## 3. Abordagens

- **Lista de pedidos (escolhida).** Formulário curto, serve também para quem já tem cadastro e só não tem acesso, e aproveita os pedidos parados. Custo: alguém precisa mandar o link.
- **"Solicitar acesso" abre a ficha do link de cadastro.** Menos passos, mas o link passa a ser de qualquer visitante do site, não funciona sem link ativo e os pedidos parados continuam sem aparecer.

## 4. Decisões de construção (minhas, ajustáveis)

- **De quem é o pedido:** o e-mail ou o telefone é o da pessoa. A mesma regra vale para achar o cadastro (que compara também o nome), para tirar o pedido quando a ficha chega e na exclusão definitiva. Na ficha de quem tem 16 ou 17 anos vale o telefone do responsável, que é quem pediu.
- **Convite aceito também tira o pedido:** é o fim do outro caminho (D5). Sem isso o contador do Início ficaria parado.
- **Ficha já enviada:** se a pessoa pede acesso depois de mandar a ficha, o pedido aponta para a revisão dela, em vez de sugerir mandar a ficha de novo.
- **Sem WhatsApp:** a ficha vai por e-mail, com o texto pronto no aplicativo de e-mail de quem responde.
- **Pedido repetido** (mesmo e-mail): atualiza nome, telefone e data. Antes, o segundo envio era ignorado.
- **Aviso:** um por dia para líderes e conselheiros, sem o nome, como o das fichas (C-16). Só sai com as notificações ligadas, que vêm desligadas; os contadores não dependem disso.
- **Proteções da rota pública:** as que já existem (limite por IP), mais a armadilha para robôs e o teto de 300 pedidos, como na ficha.
- **Quem vê e tira:** `person.create`, a mesma permissão da fila de fichas, inclusive quem tem o papel só num subgrupo. O Início dessa pessoa é o de membro, e ganha só essa pendência.
- **`WHATSAPP_CONSELHEIRO` sai:** montava um link com o número do conselheiro que nenhuma tela mostrava, mas que a rota pública devolvia a qualquer um.
- **"Abrir cadastro" abre a lista de Pessoas** já na pessoa, e não a ficha dela: é na lista que fica o botão do convite. O endereço leva o identificador, e não o nome.
- **No celular, o que espera resposta vem primeiro:** pedidos, depois fichas, depois o link e as edições do Outside. No computador, o link continua à esquerda.
- **Cinco pedidos à vista**, e o resto em "Ver mais", para não empurrar a fila de fichas.
- **Sem migração:** a tabela já tem o necessário. Ela não guarda a equipe, e o app serve uma só.

## 5. Fora do escopo

- Registrar que a ficha já foi mandada: dois líderes podem mandar para a mesma pessoa.
- O app mandar a mensagem sozinho, por WhatsApp ou e-mail.

## 6. Plano

1. **API do pedido:** regras do formulário, aviso à liderança, fim do `WHATSAPP_CONSELHEIRO`.
2. **API da liderança:** lista com cadastro e ficha, tirar da lista, contagens em Pessoas e no Início, saída automática (ficha, convite, exclusão).
3. **Telas:** formulário, seção em Pessoas › Cadastros, atalho em Pessoas, Pendências do Início.
4. **Fechamento:** teste de navegador, documentos, verificação completa.

Cada parte começa pelo teste que falha.
