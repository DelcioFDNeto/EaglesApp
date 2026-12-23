# Ninguém esquece — design

**Data:** 22/12/2026
**Situação:** aprovado e implementado em 22/12/2026 (propostas D15 e D16 do roadmap)

## 1. Por quê

Quem está na escala vê a função, mas não tem como dizer se pode: só a liderança confirma ou troca. A liderança descobre no dia, ou pelo WhatsApp. Quem responde "Não vou" ao encontro continua na escala sem ninguém ser avisado. O tour já promete que a pessoa "confirma sua disponibilidade", e isso não existia.

Os lembretes também não chegam a quem mais precisa: o botão dos alertas fica no fim de Notificações, e o convite para instalar o app aparece no topo do Início, fora de hora, e some para sempre com um "Agora não".

O objetivo: cada pessoa responde pela sua função num toque, a liderança sabe a tempo onde falta gente, e o app oferece os lembretes na hora em que eles fazem sentido.

## 2. O que foi aprovado

| #   | Decisão                                                                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D15 | **"Posso" e "Não posso" na escala:** a pessoa escalada responde pela função. Confirmar, trocar e remover continuam com a liderança.                                 |
| D16 | **Alertas e instalação na hora certa:** oferecidos logo depois de confirmar presença. "Agora não" deixa de esconder para sempre o convite de instalar o aplicativo. |

## 3. Abordagens

- **"Não posso": a pessoa continua na escala até a liderança trocar (escolhida).** Tirar na hora deixaria a função vazia sem ninguém decidir, e perderia quem já estava. A liderança vê o recado e usa o "Trocar", que já sugere três nomes.
- **Presença e função: duas respostas, ligadas no "não" (escolhida).** Uma resposta só para as duas coisas erraria nos dois sentidos: quem vai pode não poder cantar, e quem não vai pode fazer o convite de casa. Gravar "Vou" quando a pessoa diz "Posso" seria responder por ela. Já o "Não vou" diz o bastante para a liderança procurar outra pessoa.
- **Oferta dos alertas: depois de responder (escolhida).** No primeiro acesso a pessoa ainda não sabe para que servem, e um "não" ao navegador é difícil de desfazer. Só em Notificações, quase ninguém acha.

## 4. Decisões de construção (minhas, ajustáveis)

### Responder pela função

- **Quem responde:** só a própria pessoa, e só pelo que a liderança já confirmou. Proposta do gerador ainda não é escala (RN-18). Encontro cancelado ou que já terminou não recebe resposta.
- **Onde:** no cartão do próximo encontro, no Início; na página do encontro, logo abaixo da presença; e em Escalas › Minhas.
- **Um toque grava.** O motivo do "Não posso" é opcional e vem depois, para não virar um formulário. Dá para mudar a resposta enquanto o encontro não termina.
- **"Não vou" ao encontro** vale como "não pode" para as funções dela ali, inclusive as que ela tinha aceitado. A tela diz isso e oferece "Consigo fazer mesmo assim". Se ela voltar a dizer que vai, o app pergunta de novo.
- **Quem se coloca na escala** já respondeu: entra como "pode".
- **Visitante escalado** também responde: quem abre o encontro pela escala responde por ela.

### O que a liderança vê

- **Quem vê a resposta e o motivo:** quem gerencia a escala daquele encontro e a própria pessoa. Os demais veem a escala como hoje.
- **Na escala e nas categorias do encontro:** "Pode", "Não pode", "Não vai ao encontro" ou "Sem resposta" ao lado do nome.
- **No Início, em Pendências,** e no número ao lado de Escalas no menu: quantas funções precisam de outra pessoa.
- **Aviso para quem montou a escala.** Se essa pessoa saiu ou não gerencia mais a escala, vai para quem gerencia. O texto não traz o nome nem o motivo, porque pode aparecer na tela bloqueada (mesmo cuidado de C-16).
- **Um aviso por função.** Se a pessoa mudar de ideia antes de alguém ler, o aviso é retirado.
- **Texto para o grupo:** quem não pode fica de fora. Na escala e no `{{escala}}` dos modelos de mensagem, a função aparece como "a definir". Na lista de categorias a linha fica vazia, como já era quando falta alguém.
- **Sugestões:** quem disse que não pode não é sugerido de novo para a mesma função naquele encontro, e essa vez não conta como "serviu há pouco tempo" (RN-19).
- **Quem é trocado depois de avisar** recebe "Obrigado por avisar", e não só "sua atribuição foi substituída".

### Lembretes da escala

- **Quem disse que não pode, ou que não vai,** não recebe o "Você está na escala".
- **Quem ainda não respondeu** recebe o lembrete com o pedido de resposta.
- **Proposta sem confirmação não gera lembrete:** hoje gera, o que contraria a RN-18.

### Alertas por aparelho

- **O estado passa a ser o deste aparelho.** Hoje "Alertas neste aparelho" mostra "Ativo" se a pessoa ativou em qualquer um, e "Desativar" num segundo aparelho apaga os alertas de todos.
- **"Desativar em todos os aparelhos"** aparece quando há outros: serve para quem perdeu o celular.
- **Sair da conta desliga os alertas do aparelho.** Sem isso, o próximo a usar o celular recebe os avisos de quem saiu.

### Oferta na hora certa

- **Quando:** depois de um "Vou" (qualquer resposta que confirme presença) ou de um "Posso", no Início e na página do encontro.
- **Uma por vez:** no iPhone fora da tela de início, os passos para instalar, porque lá os alertas só funcionam depois disso; senão, os alertas, se este aparelho ainda não os recebe; senão, instalar.
- **Alertas só são oferecidos** com as notificações ligadas no sistema, a chave de envio configurada e o navegador sem bloqueio. Com elas desligadas, o convite de instalar não promete lembretes.
- **"Agora não" vale por 30 dias neste aparelho,** para as duas ofertas. Quem dispensou para sempre na regra antiga volta a receber a oferta.
- **"Instalar o app" fica no Menu,** sempre que der para instalar. O convite sai do topo do Início.
- **O convite do Android passa a ser ouvido desde a abertura do app.** Hoje só é ouvido depois que o Início termina de carregar, e pode ter passado.

### Publicação

- **Migração `0049`:** três colunas novas em `escala`, todas opcionais.
- **App novo com API antiga:** sem os campos novos, a tela fica como hoje.

## 5. Fora do escopo

- A liderança responder pela pessoa: ela já troca ou remove.
- A pessoa passar a função direto para outra.
- Cobrar quem não respondeu além do lembrete de 48 horas.
- Encerrar uma sessão em Aparelhos conectados desligar os alertas daquele aparelho.

## 6. Plano

1. **Resposta da escala:** migração, regras puras, rota da resposta, ligação com a presença.
2. **Liderança:** o que cada um enxerga, pendência, aviso, textos do grupo, sugestões e lembretes.
3. **Telas da pessoa:** Início, página do encontro e Escalas › Minhas.
4. **Alertas por aparelho:** módulo único, tela de Notificações, saída da conta.
5. **Oferta na hora certa:** alertas, instalação, 30 dias, Menu.
6. **Fechamento:** teste de navegador, documentos, verificação completa.

Cada parte começa pelo teste que falha.

## 7. Decidido durante a construção

### Escala

- **Remover quem disse que não pode** guarda o registro, para a pessoa não voltar como sugestão naquela função. Quem não tinha recusado é removido como antes.
- **Quem muda para "Posso"** tem o motivo apagado. Excluir a pessoa em definitivo também apaga.
- **O Assistente** diz à liderança quem não pode, sem o motivo.
- **Função já ocupada por quem não pode:** o gerador não põe outra pessoa por cima; ele manda usar o "Trocar".
- **Encontro cancelado ou que já foi:** ninguém aparece "Sem resposta".

### Alertas

- **O alerta de teste** vai só para o aparelho em que a pessoa está.
- **Se o Master trocar a chave de envio,** o aparelho aparece como desligado, e ativar de novo refaz o registro. Antes ele aparecia "Ativo", com um registro feito para a chave antiga. Navegador que não informa a chave do registro continua como "Ativo".
- **Sem chave de envio,** o app não pede mais a permissão ao navegador à toa.
- **Quem entra num aparelho que outra pessoa usava** não herda os alertas dela, mesmo que ela não tenha tocado em "Sair".
- **Sair sem internet:** o app desfaz o registro no próprio navegador, sem depender do servidor, e espera no máximo 4 segundos por isso.
- **Quem desligou os alertas em Preferências** vê "Desligado" em todos os aparelhos e não recebe a oferta.

### Oferta

- **"Não vou" não abre a oferta** e fecha a que estiver aberta. Responder em Escalas › Minhas também não abre.
- **Recusar a pergunta de instalar do próprio navegador** conta como "Agora não".
- **Depois do "Agora não",** uma frase diz onde achar aquilo mais tarde.
- **No iPhone, quem já recebe alertas num aparelho da Apple** não vê os passos: o link do WhatsApp abre no Safari mesmo para quem tem o app na tela de início.
- **"Instalar o app" também fica no menu lateral** do computador.
