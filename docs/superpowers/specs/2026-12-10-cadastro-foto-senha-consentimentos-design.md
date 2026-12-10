# Cadastro inicial: foto, senha e consentimentos — design

**Data:** 10/12/2026
**Situação:** implementado em 10/12/2026 (aprovado no mesmo dia)

## 1. Por quê

O app é interno, da equipe. O cadastro tem de ser simples e se explicar sozinho: a foto entra logo no cadastro pelo link (o cartão do Draft já aparece com ela), a senha é fácil de criar com um guia que mostra o que falta, e só existem dois consentimentos, aceitos no próprio cadastro.

## 2. Decisões de quem pediu (10/12/2026)

| #   | Decisão                                                                                                                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | No cadastro pelo link, a **foto é obrigatória** e vem **antes das informações do Draft**.                                                                                                                                |
| D2  | Ao criar o acesso, a senha tem **pelo menos 6 caracteres, uma letra maiúscula e uma minúscula**, com um **guia embaixo do campo** mostrando o que a senha já cumpre.                                                     |
| D3  | Ficam só os consentimentos de **dados cadastrais** e **foto**, aceitos no cadastro. Saem "Nome em mensagens compartilhadas (WhatsApp)" (`compartilhamento_externo`) e "Uso nas análises do assistente de IA" (`uso_ia`). |
| D4  | Opção A para quem tem 16 ou 17 anos: sem esses dois, o **nome completo** vai nas mensagens de WhatsApp (foto, telefone e e-mail continuam fora, RN-33) e o menor **entra nas análises da IA, só como código**.           |
| D5  | Tudo mais intuitivo e autoexplicativo.                                                                                                                                                                                   |

## 3. Objetivos, fora do escopo e o que não pode acontecer

- **Objetivos:** D1 a D5.
- **Fora do escopo:** "Solicitar acesso" (`cadastro_pendente`), o login, o caminho de quem tem 16 ou 17 anos no link (continua só nome, nascimento e responsável, sem foto e sem Draft — RN-31 exige o consentimento de foto do responsável) e a revisão da liderança além de mostrar a foto.
- **Não pode acontecer:** a foto chegar ao servidor antes do aceite; a foto ficar no banco depois que a ficha é descartada; a regra da senha ser diferente entre uma tela e outra; o histórico de consentimentos ser apagado.

## 4. Abordagens

Há um caminho sensato em cada ponto; as alternativas e por que não servem:

- **Foto:** vai junto com a ficha, no envio (escolhida). Subir na própria etapa da foto deixaria arquivos de quem desiste no meio e guardaria a foto antes do aceite. Pedir a foto só no primeiro acesso contraria D1.
- **Consentimentos:** deixar de oferecer os dois tipos e tratar os efeitos deles como sempre liberados, mantendo os registros antigos como histórico (escolhida). Uma migração apagando os registros perderia a prova do que foi autorizado, sem ganho para quem usa.
- **Senha:** uma regra só, compartilhada entre servidor e telas, mais um componente de guia (escolhida). Uma regra só na tela deixaria a API aceitar senha fora da regra.

## 5. Design

### 5.1 Cadastro pelo link: etapa "Sua foto"

- **Ordem para maiores:** Boas-vindas → Quem é você → Contato → Região → Chegada → Agenda → Talentos → **Sua foto** → Draft → Revisar. Para 16 e 17 anos, nada muda.
- **A etapa:** diz para que serve ("aparece no seu cartão do Draft e ajuda a equipe a te reconhecer; só a equipe vê"), dá dicas curtas (rosto de frente, boa luz, só você na foto) e oferece "Tirar foto" (câmera frontal no celular) e "Escolher da galeria". Com a foto escolhida, mostra a prévia e "Trocar foto". Sem foto, não avança: "Envie uma foto sua para continuar."
- **No aparelho:** a foto é reduzida para até 800 px (função nova em `src/lib/imagem.ts`; a `reduzirFoto` de hoje só reduz arquivos acima de 3 MB, e o rascunho do aparelho tem pouco espaço), aparece no cartão do Draft e na revisão e vai no rascunho do aparelho; se o aparelho não tiver espaço, fica só na memória e a pessoa reenvia se recarregar.
- **Envio:** a ficha vai com a foto em `POST /api/cadastro/publico/[token]`. O servidor confere o tipo pelo conteúdo (`validarArquivo`), comprime para WebP de até 800 px (`comprimirParaWebP`) e guarda a foto na própria ficha (`cadastro_recebido.foto_base64` e `foto_mime`). Ela só vira arquivo do app na aprovação: todo arquivo do app tem uma pessoa como autora, e quem preenche o link ainda não é pessoa no app. Ficha de maior sem foto é recusada (400). As proteções da rota pública (limite por IP, armadilha para robôs, teto de fichas) continuam.
- **Revisão (`/pessoas/cadastros/[id]`):** mostra a foto, que vem só no detalhe da ficha (a lista da fila não carrega fotos). O detalhe já é só de quem revisa a fila (`person.create`).
- **Fechar a ficha:**
  - aprovar como pessoa nova: a foto vira a foto de perfil (arquivo `perfil_foto`, dona a pessoa nova, enviado por quem aprovou);
  - juntar com quem já existe: a foto só entra se a pessoa não tiver foto (C-09); se tiver, fica a foto antiga;
  - nos dois casos e ao descartar, a foto sai da ficha junto com os outros dados pessoais (C-11).
- **Migração `0038`:** colunas `foto_base64` e `foto_mime` em `cadastro_recebido`.

### 5.2 Aceite no cadastro

- Na etapa Revisar, o aceite de quem é maior continua obrigatório e passa a listar os dois itens, cada um com uma frase:
  - **Dados cadastrais:** o que você preencheu, para a equipe cuidar de você e organizar agenda e escalas.
  - **Foto:** no seu cartão, nas listas e no Hall, só dentro do app.
  - Embaixo: "Você pode retirar a autorização quando quiser, em Perfil."
- Na aprovação, viram dois registros de consentimento do titular (`dados_cadastrais` e `foto`), com a data do aceite. Ficha antiga, sem foto, gera só `dados_cadastrais`.
- Menores: como hoje; o consentimento do responsável é registrado depois pela liderança, agora só com os dois tipos.

### 5.3 Só dois consentimentos

- **Tipos oferecidos:** `dados_cadastrais` e `foto`. Os registros antigos de `compartilhamento_externo` e `uso_ia` ficam no banco como histórico, não aparecem nas telas, e a API de consentimentos não aceita registrar novos.
- **Efeitos (D4):** o nome completo de todos vai nas escalas, no Draft e nas mensagens com a escala (`nomeParaCompartilhar` e `nomesRestritos` saem); as análises (`/api/ia/analisar`) e o chat (`perguntas.ts`) deixam de tirar o menor sem `uso_ia` — a pseudonimização de todos continua.
- **Telas:** Consentimentos, no Perfil e na ficha da pessoa, mostram só os dois, cada um com uma frase dizendo o que cobre e o que acontece ao revogar (regras de hoje, RN-34: revogar a foto apaga a foto; revogar os dados cadastrais apaga os dados cobertos).
- **ADR 0003:** emenda registrando D3 e D4; RN-33 e a pseudonimização na IA continuam.

### 5.4 Senha

- **Regra única** em `src/lib/shared/senha.ts`, usada pelo servidor e pelas telas: pelo menos 6 caracteres, uma letra maiúscula e uma minúscula. Continua recusando senha comum e senha com o próprio nome.
- **Onde vale:** criar acesso (convite), redefinir senha, trocar senha e a senha provisória da Administração.
- **Guia embaixo do campo (componente novo):** "Pelo menos 6 caracteres", "Uma letra maiúscula", "Uma letra minúscula"; cada item ganha um visto enquanto a pessoa digita, e o leitor de tela é avisado. Onde há "Repita a senha", mais uma linha: "As duas senhas são iguais".
- Senhas que já existem continuam valendo no login; a regra só vale ao escolher uma senha nova.

### 5.5 Textos

Cada etapa do cadastro ganha uma linha dizendo para que serve. O convite continua dizendo com qual e-mail ou celular a pessoa entra e mostra o guia da senha.

## 6. Testes

- **Unidade:** a regra da senha (cada requisito e as mensagens); a ordem das etapas (foto antes do Draft para maior; menor sem foto); a etapa da foto não avança sem foto; os estados de consentimento mostram só os dois tipos, mesmo com histórico antigo.
- **Integração:**
  - ficha de maior sem foto → 400; arquivo que não é imagem → 400; com foto → foto comprimida guardada na ficha; ficha de menor não guarda foto;
  - aprovar → foto de perfil e os dois consentimentos; juntar com quem já tem foto → fica a foto antiga; descartar → a foto sai da ficha; ficha antiga sem foto ainda é aprovada;
  - a lista da fila não traz a foto, o detalhe traz;
  - a API de consentimentos recusa os dois tipos que saíram;
  - as análises da IA incluem o menor sem `uso_ia`;
  - escalas, Draft e mensagens com a escala trazem o nome completo do menor;
  - senha fora da regra é recusada nas quatro rotas.
- **Ponta a ponta:** cadastro pelo link de maior com foto até o envio; o guia marcando os requisitos na troca de senha (o mesmo componente do convite, que não tem teste de ponta a ponta por depender de um link de convite).

## 7. Fica para quem constrói

Nomes de componentes, o texto final das dicas, o layout da etapa da foto e onde a prévia aparece no cartão do Draft.

## 8. Riscos

- A senha nova (6 caracteres, maiúscula e minúscula) é mais fraca que a de hoje (10 caracteres); o login continua com limite de tentativas por IP e por e-mail.
- Menores no WhatsApp e na IA: decisão consciente (D4), registrada na emenda do ADR 0003.
