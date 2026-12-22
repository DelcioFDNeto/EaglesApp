# Do convite à resposta — design

**Data:** 22/12/2026
**Situação:** aprovado e implementado em 22/12/2026

## 1. Por quê

O convite sai pelo WhatsApp sem dizer onde responder. Quem abre o link do encontro sem estar conectado faz o login e cai no Início, longe do encontro. Responder a partir do Início leva três toques, e o cartão continua pedindo a confirmação depois da resposta. Quem lidera só descobre quem não respondeu no meio da chamada. E cancelar ou mudar o encontro não avisa ninguém.

O objetivo: do convite até a resposta, cada pessoa com o menor caminho possível, e quem lidera sabendo com quem falta falar.

## 2. O que foi aprovado

| #   | Decisão                                                                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **Link no convite:** o texto padrão ganha uma última linha, "Confirme sua presença", com o link do encontro.                                                        |
| D2  | **Link que leva ao encontro:** quem abre o link sem estar conectado faz o login e volta para o encontro.                                                            |
| D3  | **Responder no Início:** "Vou" e "Não vou" no próprio cartão, que depois mostra o que a pessoa respondeu.                                                           |
| D4  | **Quem falta responder:** quem lidera vê a lista e tem uma mensagem pronta para o WhatsApp.                                                                         |
| D5  | **Aviso de mudança:** ao cancelar ou mudar dia, hora ou local, o app avisa as pessoas e deixa um texto pronto para o grupo. As notificações vêm desligadas (RN-29). |

## 3. Abordagens

- **Resposta no Início: dois botões (escolhida).** Um toque resolve o caso comum, e "Outras respostas" leva às demais. Mostrar todas as opções no cartão deixaria a tela inicial com cinco botões ou mais.
- **Aviso de mudança: o app avisa e oferece o texto (escolhida).** Só o texto dependeria de alguém lembrar de mandar; só a notificação não alcança a equipe enquanto elas estiverem desligadas.
- **Quem falta responder: na página do encontro (escolhida).** Uma tela própria separaria a lista do convite e da chamada, que já ficam ali.

## 4. Decisões de construção (minhas, ajustáveis)

### Link no convite

- **Quando entra:** só se o encontro pede confirmação e ainda não terminou.
- **Texto que a liderança já salvou não muda.** Se ele estiver sem o link, a seção Convite oferece "Incluir o link".
- **Texto com IA:** o link não vai para o provedor nem é escrito por ele; o app põe a linha no fim.
- **Endereço oficial do app** (`PUBLIC_SITE_URL`), e não o da página aberta: no aplicativo nativo a página fica num endereço que só abre no próprio aparelho. Vale também para o link da agenda, o QR de check-in e a mensagem da escala. Esta última copiava o endereço inteiro da página, inclusive o código do check-in.

### Voltar ao encontro

- **Vale para qualquer página do app**, não só encontros: notificações e avisos também têm link.
- **Só caminhos do próprio app** são aceitos, para o link de entrada não servir de atalho para outro site.
- **O código do check-in** (`?checkin=`) continua no caminho de volta.
- **Senha provisória:** a pessoa cria a senha e segue para o encontro.
- **Quem sai por conta própria** volta para a entrada comum.

### Responder no Início

- **"Vou"** grava a opção "Confirmado". Se o evento trocou as opções, vale a única que conta como "vou", com o texto dela; se houver mais de uma, o cartão manda escolher na página do encontro, em vez de adivinhar.
- **Se a única opção que conta como "vou" for a de levar convidado,** o cartão também manda para a página do encontro: falta dizer quantos.
- **"Não vou"** grava a opção de mesmo nome; sem ela, o botão não aparece.
- **Depois da resposta:** "Você vai", "Você não vai" ou o texto da opção escolhida, com "Mudar resposta" e "Ver encontro". O visto verde só aparece quando a resposta conta como "vou".
- **Quem não pode responder** (fora do público, ou encontro sem confirmação) vê "Ver encontro".
- **Observações continuam:** responder pelo Início não apaga o que a pessoa escreveu antes (alergia, carona). Para isso a API passa a manter a observação que não vier no pedido.
- **"Conta como vou" some ao editar o evento:** defeito antigo, corrigido junto, porque o "Vou" depende dessa marca.

### Quem falta responder

- **Quem conta:** o público do encontro, pela mesma regra do lembrete automático (na equipe toda, os membros ativos), menos quem já respondeu, contas desativadas e pessoas removidas.
- **Quem vê:** quem gerencia o encontro, enquanto ele não termina.
- **A mensagem do grupo não leva nomes**, só quantas respostas faltam: cobrar em público não combina com o cuidado que o app promete.
- **Botão de WhatsApp por pessoa** só para quem pode ver contatos. Quem tem 16 ou 17 anos sem o consentimento do responsável aparece sem o botão (RN-30).
- **"Sem acesso ao app"** aparece ao lado de quem ainda não aceitou o convite. A mensagem para essa pessoa pede a resposta na conversa, sem o link.
- **Os nomes** vêm abertos até 5 pessoas. Acima disso ficam recolhidos em "Nomes de quem falta", para a chamada não ficar longe.
- **Quem organiza e ainda não respondeu** aparece na lista como "Você", sem botão.
- **Ninguém faltando:** "Todo mundo respondeu." Se o encontro não convida ninguém ativo e ninguém respondeu, a seção não aparece.

### Aviso de mudança

- **O que conta como mudança:** cancelar, reativar, mudar o início ou o local. Título, descrição e término não avisam. Também não avisam o mesmo endereço escrito de outro jeito nem o link do mapa trocado sem mudar o endereço.
- **Só encontros que ainda vão acontecer** depois da mudança. Editar um encontro cancelado, concluído ou que já terminou não avisa.
- **Quem recebe:** o público, quem respondeu e quem está na escala, menos quem fez a mudança. No cancelamento, quem já tinha dito que não vai fica de fora, a não ser que esteja na escala.
- **Preferências e silêncio:** valem as de lembretes de encontros; para quem está na escala, as de escala. Se o encontro começa em menos de 9 horas, na data antiga ou na nova, o aviso não espera o fim do silêncio, porque chegaria tarde.
- **Série, "este e os próximos":** um aviso só, dizendo quantos encontros mudaram. Contam os que mudaram de fato e ainda vão acontecer. Se a série for cancelada, quem tinha recusado só alguns deles também é avisado.
- **Mudou de novo antes de o aviso sair:** no celular chega só o último; no app ficam os dois.
- **Quem respondeu e depois saiu do público** recebe o aviso, mas a página do encontro pode não abrir para essa pessoa.
- **WhatsApp direto,** se o Master configurou um provedor: segue a preferência de cada pessoa, como nos lembretes.
- **O texto do grupo** aparece logo depois da mudança, com ou sem notificações, e diz quantas pessoas o app avisou e quantas ainda não têm acesso a ele. Vale para aquela visita: fechado, ou depois de sair da página, não volta pelo histórico, porque pode estar velho. O motivo do cancelamento entra: o campo já diz que aparece para todos.
- **Antes de salvar,** com as notificações ligadas, a tela diz que as pessoas serão avisadas. Vale também para cancelar e reativar.
- **O próximo encontro que o menu mostra** se atualiza na hora. Antes, um encontro cancelado continuava ali até a pessoa passar pelo Início.
- **Lembretes automáticos na nova data:** o app manda cada lembrete uma vez por encontro. Se ele é adiado para mais de 48 horas à frente, os lembretes voltam a valer.

### Publicação

- **Sem migração.** O app novo funciona com a API antiga: o Início mostra o botão de hoje, e a lista e o aviso não aparecem até a API ser publicada.

## 5. Fora do escopo

- Mostrar a própria resposta na lista de Eventos.
- Quem lidera responder por outra pessoa.
- Avisar encontro novo ou mudança de público.
- Escolher, a cada mudança, se o app avisa ou não.

## 6. Plano

1. **Link no convite:** endereço oficial, linha do link, oferta de incluir, IA sem o link.
2. **Voltar ao encontro:** destino na entrada e na troca de senha provisória.
3. **Responder no Início:** API do Início, observações, cartão, marca "Conta como vou".
4. **Quem falta responder:** regra de público compartilhada com os lembretes, lista e mensagens.
5. **Aviso de mudança:** destinatários, notificação, texto do grupo, lembretes na nova data.
6. **Fechamento:** teste de navegador, documentos, verificação completa.

Cada parte começa pelo teste que falha.
