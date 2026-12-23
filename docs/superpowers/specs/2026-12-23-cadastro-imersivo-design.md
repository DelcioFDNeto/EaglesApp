# Cadastro que a pessoa termina — design

**Data:** 23/12/2026
**Situação:** aprovado e construído em 23/12/2026 ("não removendo nenhuma etapa pode construir tudo"). O que mudou no caminho está em §7

## 1. Por quê

A ficha pelo link é a primeira coisa que alguém faz no app. Percorrida como pessoa nova, num celular de 390×844, ela travava (erro que não some, "voltar" que sai da ficha, limite que barra a 16ª pessoa no mesmo Wi-Fi), confundia (não dizia o que é obrigatório) e cansava (4 de 9 etapas maiores que a tela).

O objetivo: terminar a ficha sem dúvida de como preencher, sabendo quem guarda os dados e para quê, com vontade de ver a própria carta pronta.

## 2. O que foi aprovado

| #   | Decisão                                                                                                                                                                                                                                                                     |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Nada trava:** erro some quando o campo fica certo, "voltar" do celular volta uma etapa, conferência com "Mudar", CEP inexistente segura a etapa dele, ficha enviada não volta como rascunho, foto sem cabeça cortada, data digitada, máscaras, saída para o link vencido. |
| 2   | **Três partes, nenhuma etapa a menos:** Você, Na equipe, Sua carta. Cada etapa cabe na tela, menos a conferência. "Continuar" fixo no mesmo lugar, "Pular" no que é opcional.                                                                                               |
| 3   | **A pessoa monta a própria carta:** em branco na abertura, sobe para o topo e se completa a cada resposta, até a revelação que já existe. Na foto, dá para arrastar e aproximar o rosto.                                                                                    |
| 4   | **Limites na mesma rede:** 60 fichas por hora (eram 15). Link certo e convite válido deixam de contar como tentativa.                                                                                                                                                       |
| 5   | **"Quando você entrou nos Eagles?"** com respostas que respondem à pergunta. Os dados guardados são os mesmos.                                                                                                                                                              |
| 6   | **A pessoa sabe para onde vão os dados** (pedido na aprovação): guardados só pela liderança, para organizar a equipe e registrar os membros; uso 100% interno, nunca público; no app só entram membros e, no máximo, visitantes da equipe. Mesmo que canse, isso é dito.    |

## 3. Abordagens

- **Reorganizar a ficha que existe (escolhida).** Os mesmos campos, a mesma API e o mesmo cenário.
- **Enviar logo depois do obrigatório, e completar depois.** Mais gente chegaria ao fim, mas a liderança receberia fichas vazias, e o app não tem onde a pessoa completar antes de ser aprovada.
- **Conversa em forma de chat.** Imersiva na primeira vez, cansativa em 30 respostas, e difícil de revisar.

## 4. Decisões de construção (minhas, ajustáveis)

### Uso interno, dito duas vezes

- **Na abertura,** logo abaixo do título, acima da dobra em qualquer celular. "Quem vê o quê" abre no lugar e diz só o que o código garante:
  - a liderança vê a ficha inteira; contato, CEP, nascimento completo, horários e talentos só ela vê;
  - os membros veem nome, foto, dia do aniversário e os dados do Draft (altura, peso, camiseta, pontos fortes e notas);
  - os visitantes veem só os encontros, com o nome de quem respondeu e de quem vai servir.
- **No envio,** a caixa obrigatória passa a dizer que a pessoa está ciente do uso interno e autoriza. Continuam os dois consentimentos (C-06 e C-18).
- **De 16 e 17 anos** vê o mesmo aviso, com a lista dele: a liderança vê a ficha e o contato do responsável; os membros, o nome e o dia do aniversário. A autorização continua com o responsável.

### Etapas

- **Você:** quem é você, contato, onde você mora. **Na equipe:** como chegou, horários, talentos. **Sua carta:** foto, medidas, como se avalia. Depois, conferir e enviar.
- "Seu cartão do Draft" tinha 16 controles em duas telas: vira duas etapas, "Suas medidas" e "Como você se avalia", com os mesmos campos.
- **Obrigatório:** nome, nascimento, celular, CEP, foto e a autorização. A abertura diz isso. As outras etapas mostram "Pular" enquanto estão vazias, e a conferência mostra o que ficou em branco, com "Preencher".
- **Quando você entrou:** "Estou chegando agora" (guarda o ano atual), "Por uma edição do Outside" e "Em outro momento" (guarda o ano). Nas que guardam o ano, dá para marcar "Ainda não fui a um Outside".

### Andar pela ficha

- Cada etapa é uma entrada no histórico do navegador. Ao enviar, essas entradas são desfeitas, para o "voltar" sair da ficha de uma vez.
- Na conferência, "Mudar" abre só aquela etapa; "Salvar e voltar" traz de volta ao mesmo ponto. Erro do servidor usa o mesmo caminho. Se a data corrigida muda a pessoa de menor para maior, ou o contrário, ela segue pelas etapas que faltam.
- Enter ou "Próximo" no teclado vai ao campo seguinte; no último, continua.
- Um segundo toque em menos de 300 ms, sem nada mexido no meio, não pula etapa.

### Digitar

- **Nascimento** em dd/mm/aaaa, teclado numérico. Aceita também o formato do preenchimento automático. Dia que não existe tem mensagem própria.
- **Celular** com máscara, aceita colar com +55. Dez números: pergunta se faltou o 9, sem barrar.
- **Altura** aceita 175 e 1,75.
- Exemplos ficam no texto de ajuda, nunca dentro do campo.

### Foto

- O quadro começa onde a carta corta hoje (25% de cima). Arrastar move, tocar centraliza naquele ponto, e o controle aproxima até 3 vezes. O teclado também move.
- O aparelho corta um quadrado de até 800 px, em JPEG. O servidor não muda.
- A foto original fica só na memória da tela, para reajustar. No rascunho vai só o corte.

### Depois de enviar

- O aparelho guarda só a data do envio, por 30 dias. Reabrir o link mostra "Sua ficha já foi enviada", com a data e "Preencher a de outra pessoa".
- O fim mostra o celular para onde vai o convite.

### Limites

- A tentativa só conta quando o link ou o convite não vale. Fichas: 60 por hora na mesma rede. CEP continua em 40 por 10 minutos: acima disso, a ficha segue sem a consulta.

### Movimento

Método das skills de Emil Kowalski: cada animação tem motivo, e o que se vê muitas vezes não anima.

| Momento            | O que acontece                                                                              | Valores                                                     | Para quê             |
| ------------------ | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | -------------------- |
| "Começar"          | O retrato em branco sai da carta da abertura e pousa no topo                                | 320 ms, `--ease-movimento`, só `transform`                  | Mostrar de onde veio |
| Trocar de etapa    | Uma entrada só: os blocos vêm 24 px do lado para onde a pessoa anda. O botão não se mexe    | 260 ms, `--ease-saida`, atrasos 0/40/70/90 ms; saída 140 ms | Direção              |
| Terminar uma parte | A águia completa o trecho, um brilho cruza a carta e a luz do fundo abre um nível           | 600 ms, 3 vezes na ficha inteira                            | Recompensa rara      |
| Marcar uma opção   | Comprime no toque e volta; o visto se desenha. Transição, para o toque seguinte interromper | 160 ms e 240 ms                                             | Resposta ao toque    |
| Corrigir um campo  | O erro sai e o visto se desenha, no espaço já reservado                                     | 200 ms para entrar, 120 ms para sair                        | Confirmar            |
| Enquadrar a foto   | Segue o dedo sem transição; ao continuar, pousa no retrato do topo                          | 320 ms, `--ease-movimento`                                  | Ligar a foto à carta |

**Descartado:** avançar sozinho ao escolher (tira o controle), tremer no erro (pune), confete a cada parte (cansa na segunda), animar os controles de nota (atrasa o dedo), abrir a carta inteira no meio (estraga a revelação).

**Movimento reduzido:** só esmaece. Nada percorre a tela.

### Peso

- A fonte dos títulos passa de TTF para WOFF2, com os mesmos desenhos: 222 KB viram 56 KB.
- Sem biblioteca nova. O JavaScript inicial continua abaixo de 100 KB.

### Publicação

- Sem migração. App novo com API antiga funciona; só os limites ficam os antigos.
- Rascunho da versão anterior abre na etapa certa: "draft" vira "medidas".

## 5. Fora do escopo

- Contar em que etapa as pessoas param.
- Prévia própria do link da ficha no WhatsApp.
- Botão "Avisar quem me chamou" no fim.
- Mudar quem vê os dados do Draft. Hoje os membros veem; o aviso passa a dizer.
- Explicar o que é o Outside: falta a frase da liderança.

## 6. Plano

1. **Limites:** link certo e convite válido não contam; 60 fichas por hora.
2. **Peças puras:** partes, erros que somem, digitação, entrada na equipe, conferência, ficha enviada, enquadramento.
3. **A ficha nova:** campo, topo fino, trilha em partes, barra fixa, histórico, abertura com o aviso, etapas e conferência.
4. **Foto:** enquadrar e pousar na carta.
5. **Movimento e peso:** troca de etapa, escolhas, brilho, luz e fonte.
6. **Vizinhas:** convite, link que não abre, tela final e ficha já enviada.
7. **Fechamento:** teste de navegador, documentos, verificação completa.

Cada parte começa pelo teste que falha.

## 7. O que mudou na construção

### Decisões que o caminho pediu

- **"Como você chegou?"** ficou como título da etapa, e "Quem te convidou?" aparece para toda resposta, menos "Pelas redes sociais".
- **Link vencido:** o botão se chama "Solicitar acesso", o mesmo nome da tela de entrada e da página que ele abre.
- **Enter** vai ao campo seguinte; no último, continua; antes de escolhas, só fecha o teclado.
- **A mensagem de erro acompanha o campo:** se o que falta muda enquanto a pessoa corrige, o texto muda junto.
- **O brilho da parte terminada** passa também na carta inteira, no computador.
- **A carta no fim da trilha** fica ao lado da águia. Atrás dela, sobrava um pedaço vermelho.
- **No convite,** o erro da senha leva ao campo que falta corrigir.

### Defeitos que os testes no navegador mostraram

- Quem voltava uma etapa logo depois de avançar encontrava a tela certa, mas invisível para o leitor de tela. O Svelte reaproveita a etapa que ainda estava saindo, e a marca de "saindo" ficava nela.
- A tela final não estava no conteúdo principal da página. Já era assim antes.
- "Preencher a de outra pessoa", na tela final, mostrava por um instante a conferência vazia por cima da abertura. E "Apagar e começar" deixava o foco perdido.
- Fora da ficha: no tour, "Concluir" com o Perfil ainda abrindo deixava a pessoa no Perfil. Já era assim antes.

### Medidas

Num celular de 390 × 844. A abertura foi medida nas duas versões compiladas, lado a lado, quatro vezes cada, com 4G lento e processador quatro vezes mais lento.

| Medida                                              | Antes     | Depois                    |
| --------------------------------------------------- | --------- | ------------------------- |
| Etapas maiores que a tela ao abrir                  | 4 de 9    | 1 de 10 (a conferência)   |
| "Como você chegou?" com as perguntas extras abertas | 1,51 tela | 1,11 tela                 |
| Conferência                                         | 1,73 tela | 2,37 telas                |
| Abertura: dados baixados                            | 357 KB    | 264 KB                    |
| Abertura: tela completa                             | 3,44 s    | 2,98 s                    |
| Abertura: "Começar" na tela                         | 2,61 s    | 2,68 s (igual, na margem) |
| Fonte dos títulos                                   | 222 KB    | 56 KB                     |

A conferência cresceu de propósito: mostra tudo o que a pessoa preencheu, com "Mudar" em cada parte, e repete o aviso de uso interno. Num celular menor (360 × 740), a abertura, "Sua foto" e "Como você se avalia?" também passam um pouco da tela (até 1,22), com o botão sempre à vista.
