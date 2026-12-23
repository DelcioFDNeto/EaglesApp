# Primeira semana — design

**Data:** 23/12/2026
**Situação:** aprovado e implementado em 23/12/2026 (propostas D17 e D18 do roadmap)

## 1. Por quê

Quem acabou de criar o acesso encontra um aviso, três cartões vazios ("Sem subgrupo", "—", "Nenhum registro") e um tour de 20 passos. Nada diz o que fazer primeiro. O cartão "Primeiros passos" existe, mas só para quem organiza a equipe.

Quem já entrou é chamado a digitar a senha a cada 30 dias, mesmo abrindo o app todo dia: a sessão nasce com data para acabar e nada a renova. E quem esqueceu a senha só se recupera por e-mail. Quem entra pelo telefone e não tem e-mail na conta lê "você receberá instruções" e nunca recebe nada.

O objetivo: na primeira semana a pessoa deixa o app pronto em poucos toques, e depois disso a senha quase não aparece mais.

## 2. O que foi aprovado

| #   | Decisão                                                                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| D17 | **Primeiros passos do membro:** foto, primeiro encontro, alertas e instalação, no lugar do aviso solto, dos cartões vazios e do tour longo. |
| D18 | **Pedir menos a senha:** quem usa o app com frequência não digita a senha de novo, e a recuperação deixa de depender só do e-mail.          |

## 3. Abordagens

- **Sessão renovada pelo uso (escolhida).** Só aumentar o prazo para 90 dias adia o problema e deixa abertos por três meses os aparelhos que ninguém mais usa. Entrar com a digital ou o rosto resolveria melhor, mas pede tela, tabela e biblioteca novas, e a senha continuaria existindo. Fica para depois, se fizer falta.
- **Quem não tem e-mail: WhatsApp direto, se estiver configurado, ou a liderança (escolhida).** Código por SMS custa por mensagem. Exigir e-mail de todo mundo contraria o convite pelo WhatsApp (ADR 0004). A liderança já tem o "link de nova senha" em Contas; falta ela saber quem precisa.
- **Primeiros passos num cartão do Início (escolhida).** Uma sequência de telas logo depois do convite atrasa o que a pessoa veio ver, que é o encontro. Um tour maior explica, mas não deixa nada pronto.

## 4. Decisões de construção (minhas, ajustáveis)

### Sessão que dura enquanto é usada

- **Quem abre o app ao menos uma vez a cada 30 dias** não digita a senha de novo naquele aparelho. Quem passa 30 dias sem abrir, digita.
- **O app renova sozinho,** no máximo uma vez por dia em cada aparelho, ao abrir e ao voltar para a frente. Sem internet, tenta na próxima vez.
- **Limite de 1 ano** contado de quando a pessoa entrou. Uma senha por ano é pouco, e um aparelho perdido não fica aberto para sempre.
- **O que encerra o acesso não muda e continua imediato:** sair, desconectar outros aparelhos, trocar a senha, desativar a conta, remover a pessoa.
- **Senha provisória** não se renova: a pessoa tem que criar a dela.
- **"Aparelhos conectados"** passa a dizer quando cada aparelho foi usado pela última vez. Com sessões mais longas, é assim que se reconhece o que não deveria estar ali.
- **"Último acesso", em Contas,** passa a contar o convite aceito e o uso, e não só a tela de entrada. Hoje quem aceita o convite e usa o app todo dia aparece como "Nunca entrou".

### Esqueci minha senha

- **Aceita e-mail ou telefone,** o mesmo contato usado para entrar.
- **Caminho do link:** pelo contato digitado, se der; senão pelo outro contato da conta; senão, o pedido vai para a liderança. O telefone só recebe sozinho com o envio direto pelo WhatsApp ligado em Integrações.
- **A resposta é sempre a mesma** e sai antes do envio. Hoje a demora do e-mail denuncia quais contatos têm conta.
- **Validade:** 15 minutos no link automático e 24 horas no que a liderança envia, como já era.
- **O link vencido avisa ao abrir,** com o botão de pedir outro. Hoje a pessoa escolhe a senha, repete e só então descobre.
- **Depois de criar a senha nova, a pessoa já entra,** como no convite. Os outros aparelhos dela pedem a senha nova.
- **O login vai junto no formulário do convite e no da senha nova,** para o gerenciador de senhas do celular guardar os dois. No iPhone, o app instalado pede para entrar de novo, e aí basta o rosto ou a digital.

### O que a liderança vê

- **Quem recebe o pedido:** quem pode resolver. De membro e conselheiro, os líderes; de líder, só o Master, que é quem pode gerar o link dele.
- **Onde:** em Pendências no Início, no número ao lado de Administração e em Contas, com filtro, etiqueta e um aviso no painel da pessoa.
- **O aviso** não traz o nome, porque pode aparecer na tela bloqueada (C-16). É um por pessoa por dia.
- **O pedido some** quando a liderança envia o link ou define a senha provisória, quando a pessoa entra ou troca a senha, ou com "Dispensar pedido".

### Primeiros passos

- **Para quem:** quem criou o acesso nos últimos 30 dias, em qualquer papel. Para quem organiza, o cartão da equipe vem antes, e nunca aparecem os dois.
- **O que mostra,** só o que dá para fazer: responder ao próximo encontro, colocar a foto, instalar o app e ativar os alertas neste aparelho.
- **A foto se escolhe ali mesmo,** sem abrir o perfil e procurar o lápis. Visitante e menor sem consentimento de foto não veem esse passo.
- **"Agora não"** guarda o cartão de vez naquele aparelho. Cada coisa continua no lugar dela: perfil, Notificações, Menu.
- **Tudo feito:** a conquista da águia, com texto próprio, e o cartão some.
- **O aviso "Acesso criado"** entra no cartão. Sem cartão, continua como hoje.
- **A oferta de alertas e instalação** depois do "Vou" não aparece enquanto o cartão estiver na tela: é a mesma coisa.
- **Tour curto:** o cartão abre um tour de 5 paradas. O completo continua no topo do Início e no Menu.
- **"Seu resumo"** mostra só o que tem o que mostrar, para todos os membros. Vazio, some.

### Publicação

- **Migração `0050`:** uma coluna em `session` e uma em `user_account`, opcionais, e o "último acesso" acertado a partir das sessões que existem.
- **App novo com API antiga:** a renovação é ignorada, o cartão não aparece e a recuperação funciona por e-mail, como hoje.
- **API nova com app antigo:** nada muda para quem usa.

## 5. Fora do escopo

- Entrar com a digital ou o rosto sem senha (passkey).
- Código por SMS.
- Lembrar o último login na tela de entrada: em aparelho compartilhado, mostraria o contato de outra pessoa.
- Conselheiro enviar link de senha: continua só com a liderança.

## 6. Plano

1. **Sessão:** migração, renovação na API e no app, aparelhos conectados, último acesso.
2. **Recuperação:** pedido por e-mail ou telefone, link que avisa quando venceu, entrar direto.
3. **Liderança:** pendência, número no menu, Contas e aviso.
4. **Chegada:** o que a API diz, cartão, foto, tour curto e cartões vazios.
5. **Fechamento:** teste de navegador, documentos, verificação completa.

Cada parte começa pelo teste que falha.

## 7. Decidido durante a construção

### Senha

- **O login fica à vista no formulário,** só para leitura, em vez de escondido: nem todo gerenciador de senhas lê campo escondido, e a pessoa vê com o que vai entrar.
- **"Esqueci minha senha" abre com o que foi digitado na entrada.** Fica só na memória e some quando a pessoa entra.
- **Só o contato de login recebe o link,** nunca o do perfil. O do perfil a própria pessoa muda, e bastaria um celular emprestado para desviar o link.
- **No iPhone, pelo Safari,** a senha pode voltar antes: o navegador apaga o que um site guardou depois de 7 dias de uso sem visita a ele. O app na tela de início tem contagem própria. A regra é do Safari, e não foi conferida num aparelho.
- **Sem e-mail configurado no servidor,** o pedido segue na hora para o caminho seguinte. Servidor de e-mail que não responde falha em 15 segundos ou, se parar no meio, em 30.
- **Se nada foi enviado,** o link que a liderança já tinha mandado continua valendo. Se foi, só o mais novo vale.
- **No máximo 3 links por hora para a mesma conta,** por qualquer contato. Abrir o link tem limite próprio e não gasta as tentativas de trocar a senha.
- **Criar a senha nova** também libera quem tinha errado demais, encerra o convite que ainda estava aberto e tira da lista o "Solicitar acesso" da pessoa.

### Liderança

- **A pendência abre Contas já filtrada.** Com um pedido só, abre direto o painel da pessoa, com o aviso no alto. A conta aberta continua na tela depois de resolvida, com o link para copiar.
- **O pedido também some** quando o convite é reenviado e quando a pessoa é removida, anonimizada ou excluída. Desbloquear, desconectar, reativar ou trocar o contato não o encerram.
- **"Dispensar pedido"** fica na auditoria.
- **O pedido do Master não chega a ninguém:** a equipe não sabe que ele existe. Sem e-mail nem WhatsApp, ele volta a entrar pelo servidor (`DEPLOY.md` §2.5).

### Primeiros passos

- **Os 30 dias contam do primeiro convite aceito.** A conta pode nascer muito antes do acesso, e quem volta com outro convite já conhece o app.
- **O servidor diz se a pessoa já respondeu a algum encontro e se tem foto.** Da instalação e dos alertas quem sabe é o aparelho.
- **Cada linha é o próprio botão.** A resposta dada no cartão do encontro conta na hora.
- **O Início espera no máximo 2 segundos** pelo que o servidor sabe dos alertas. Passou disso, o cartão aparece sem esse passo.
- **Se o navegador recusar** a instalação ou os alertas, o passo sai da lista e uma frase diz onde ele fica. Se era o último, o cartão fecha sem comemorar.
- **Quem ficou sem instalar ou sem os alertas porque não quis** também não recebe a oferta de depois do "Vou" por 30 dias.
- **iPhone de quem já recebe alertas pelo ícone:** aberto no Safari, o passo de instalar conta como feito.
- **O tour curto** tem as mesmas 5 paradas em todos os papéis e não conta como o completo.
- **A foto sai por um caminho só,** usado pelo cartão e pelo perfil, com as mesmas frases.
