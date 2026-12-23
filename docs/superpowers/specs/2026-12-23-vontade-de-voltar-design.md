# Vontade de voltar — design

**Data:** 23/12/2026
**Situação:** aprovado em 23/12/2026 (propostas D19, D20 e D21 do roadmap) e implementado no mesmo dia. A §7 diz o que mudou em relação a este desenho

## 1. Por quê

O app lembra a pessoa do que falta fazer, mas quase não devolve nada do que ela viveu. As fotos de um encontro ficam dentro da página dele, e só as acha quem vai procurar. Quem serviu vê a função virar passado sem uma palavra. E a conquista aparece por seis segundos e some.

O objetivo: quem abre o app depois de um encontro acha um motivo para ter aberto. Sem pontos, sem ranking e sem comparar ninguém.

## 2. O que foi aprovado

| #   | Decisão                                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| D19 | **Fotos novas no Início:** as fotos e os vídeos que chegaram há pouco aparecem na tela inicial, sem a pessoa precisar abrir cada encontro. |
| D20 | **Obrigado a quem serviu:** um agradecimento depois do encontro e um histórico no perfil, só para a própria pessoa.                        |
| D21 | **Conquistas guardadas no perfil:** as que existem deixam de sumir.                                                                        |

## 3. Abordagens

- **Fotos: um cartão no Início (escolhida).** Uma página com as fotos de todos os encontros seria mais uma tela para lembrar de abrir. Um alerta no celular a cada foto cansa.
- **Saber o que é novo: cada aparelho guarda o que já mostrou (escolhida).** No servidor, o app passaria a registrar quem viu o quê e quando, um dado que ninguém precisa ter.
- **Obrigado: automático, pela escala (escolhida).** Um botão "Agradecer" para a liderança seria mais uma tarefa, e quem fosse esquecido saberia.
- **Conquistas: guardadas no servidor (escolhida).** Só no aparelho, somem com a troca de celular. Calcular de novo a partir dos dados não serve: a chegada depende do aparelho, e a ficha não diz quando ficou completa.

## 4. Decisões de construção (minhas, ajustáveis)

### Fotos novas no Início

- **Quem vê:** quem já vê o encontro. Nada muda em quem pode abrir as fotos.
- **O que aparece:** um encontro por vez, o que recebeu fotos por último, com até 4 miniaturas, o nome, a data e quantas fotos e vídeos ele tem. O toque abre o encontro direto nas fotos.
- **Por quanto tempo:** 14 dias desde a última foto, ou até a pessoa ver as fotos daquele encontro naquele aparelho. Se chegarem outras, o cartão volta.
- **Quem envia não recebe a própria novidade:** ao enviar, já está vendo.
- **Foto que ficou pronta sem ninguém olhando:** hoje a foto só passa a "pronta" quando alguém abre aquele encontro. O servidor passa a conferir sozinho a cada 10 minutos.
- **Sem o serviço de mídias configurado,** o cartão não aparece.

### Obrigado a quem serviu

- **Quem serviu:** quem estava na escala confirmada ou cumprida de um encontro que terminou e não foi cancelado. Ficam de fora quem disse "Não posso" ou "Não vou" e quem a chamada marcou como ausente. Nome digitado não é pessoa do app.
- **No Início:** "Obrigado por servir", com as funções e o encontro, nos 7 dias seguintes. Fica por um dia depois que a pessoa vê, e não pede para ser fechado.
- **Aviso:** com as notificações ligadas, um por encontro, no dia seguinte a partir das 8h, quando a chamada já foi feita. Só no app e nos alertas do aparelho, sem mensagem no WhatsApp. Segue a categoria "Escalas e tarefas", o silêncio e o limite diário.
- **Quem assina é o app.** O texto não diz que a liderança escreveu.

### Onde você serviu

- **No perfil, só para a própria pessoa:** as funções, o encontro e a data, do mais recente ao mais antigo. Sem total, sem meta e sem comparação.
- **Mostra 5 encontros,** e "Mostrar mais" abre os outros, até 50. Tudo continua em Escalas › Minhas.

### Conquistas

- **O aviso com a águia não muda.** A conquista também vai para o servidor, com o dia da primeira vez.
- **As que o aparelho já tinha** sobem quando a pessoa abre o perfil. Dessas o app não sabe o dia, e a lista não inventa.
- **Só aparecem as que a pessoa tem.** Nada de "faltam duas".
- **Só a própria pessoa vê,** e a exclusão definitiva apaga.

### Publicação

- **Migração `0051`:** uma tabela nova, `conquista`. Nada muda no que existe.
- **App novo com API antiga:** os cartões e as seções não aparecem, e as conquistas ficam no aparelho até a API chegar.
- **API nova com app antigo:** nada muda para quem usa. O aviso de obrigado já sai.

## 5. Fora do escopo

- Alerta no celular quando chegam fotos.
- Curtida, comentário e legenda nas fotos.
- A liderança ver o histórico de quem serviu num só lugar.
- Conquistas novas.
- Retrospectiva do ano (D9).

## 6. Plano

1. **Fotos, API:** o que é novo no Início e a conferência das que estão em preparo.
2. **Fotos, tela:** cartão, o que já foi visto e a abertura direto nas fotos.
3. **Obrigado, API:** quem serviu, o agradecimento, o histórico e o aviso.
4. **Obrigado, telas:** cartão no Início e seção no perfil.
5. **Conquistas:** migração, API, envio das que estão no aparelho e seção no perfil.
6. **Fechamento:** teste de navegador, documentos, verificação completa.

Cada parte começa pelo teste que falha.

## 7. Decidido durante a construção

### Fotos novas

- **O servidor manda até 3 encontros,** e o aparelho mostra o primeiro que a pessoa ainda não viu. Assim, vistas as fotos de um, aparecem as de outro.
- **Ver é ter as fotos na tela.** Abrir o encontro sem chegar até elas não conta.
- **Quem envia:** o app marca como vista quando a foto fica pronta com a pessoa naquela tela. Se ela sair antes, o cartão aparece também para ela.
- **O título acompanha o que chegou:** "Fotos novas", "Vídeos novos" ou "Fotos e vídeos novos".
- **O toque leva às fotos e segura a tela nelas** enquanto o que fica acima termina de carregar. Qualquer gesto da pessoa solta. O obrigado usa o mesmo caminho até "Onde você serviu".
- **O link da miniatura só muda a cada 15 minutos,** para o aparelho não baixar a mesma imagem a cada abertura.
- **Sem internet,** o cartão fica só com o texto.

### Quem serviu

- **Mudou da §4:** numa chamada já feita, quem não foi marcado também não conta, e não só quem foi marcado como ausente. É a regra da Frequência: sem marca, a pessoa não veio. Sem chamada nenhuma, vale a escala.
- **A função que a liderança marcou como cumprida vale por si,** mesmo contra a chamada.
- **O dia do aviso é o seguinte ao fim do encontro,** no horário de São Paulo. Quem serviu anteontem ainda recebe, para um dia de servidor parado não engolir o obrigado.
- **"Um dia" no Início são 24 horas** a partir da primeira vez que o cartão apareceu naquele aparelho.
- **"Mostrar mais" virou "Ver mais" e "Ver menos",** como no resto do app.

### Conquistas

- **Vale o primeiro dia que chegou ao servidor.** Se outro aparelho mandar a mesma conquista depois, nada muda.
- **Relógio adiantado:** um dia no futuro vira a hora do servidor.
- **As do visitante ficam no aparelho,** porque ele não tem perfil. Sobem se ele virar membro.
- **Nenhuma das duas listas aparece no perfil do Master,** que não participa dos encontros.
