# Eventos: convite com arte, categorias do PG e momentos — design

**Data:** 10/12/2026
**Situação:** implementado em 10/12/2026 (aprovado em 10/12/2026)

## 1. Por quê

Hoje o convite do PG é montado à mão no WhatsApp, em duas mensagens. A primeira é a lista do que providenciar, com quem cuida de cada parte; várias dessas pessoas não têm cadastro no app, e às vezes a resposta é "todos". A segunda é a arte do convite com um texto que traz data, horário e local. No app, o evento tem um "Responsável" geral, uma escala que só aceita pessoas cadastradas, anexos que só quem gerencia envia e um botão que compartilha só texto. O pedido é trazer esse jeito de trabalhar para dentro do evento e guardar os momentos do grupo, em fotos e vídeos, com segurança.

## 2. Decisões de quem pediu (10/12/2026)

| #   | Decisão                                                                                                                                                      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | O evento ganha uma **arte de convite**, para montar o convite e mandar no grupo do WhatsApp do jeito de hoje (arte + texto com data, horário e local).       |
| D2  | O evento ganha a opção de **adicionar e remover fotos e vídeos** para registrar os momentos do grupo.                                                        |
| D3  | O **PG não usa responsável geral**, e sim **categorias**; cada categoria recebe uma pessoa do app ou um **nome digitado** à mão, para quem não tem cadastro. |
| D4  | Fotos e vídeos ficam **no disco da VPS**, num **container isolado** (escolhido no lugar de um bucket S3 na VPS).                                             |
| D5  | Todo envio de imagem e vídeo chega **limpo**: sem localização, sem metadados e sem nada escondido que possa levar malware ou spyware.                        |
| D6  | Fotos e vídeos em que aparecem menores (16 e 17 anos): **sem regra extra**. A galeria é interna; só quem vê o evento vê as mídias.                           |

As duas mensagens de hoje, com nomes e endereço trocados:

```
PG na casa de Fulano 11/12/26

Se tiver PG, precisamos providenciar:
• Convite: Ciclano
• Dinâmica: Beltrano
• Momento de oração;
• Mensagem; Beltrana (Lions)
• Divisão das comidas: todos
```

```
Boa noite minhas águias! Nesta sexta-feira temos mais um encontro especial do nosso PG! Vai ser um tempo leve e muito abençoado de comunhão, conversa boa e reflexão na Palavra. Tem um lugar esperando por você — e se quiser convidar um amigo, será super bem-vindo! 💛
📅 Data: Sexta-feira, 11/12
⏰ Horário: 19h
📍 Local: Rua Exemplo, 100 (casa de Fulano)
```

## 3. Objetivos, fora do escopo e o que não pode acontecer

- **Objetivos:** D1 a D6.
- **Fora do escopo:**
  - mandar a arte pela integração de WhatsApp do app (hoje os quatro provedores só enviam texto; fica para depois);
  - limpar PDFs (anexos em PDF seguem como hoje);
  - outras telas que recebem imagem (foto de perfil, Hall da Fama); podem usar o container depois;
  - antivírus (ClamAV);
  - álbuns, legendas, curtidas e comentários nas mídias; avisar o grupo quando chega mídia nova; mídias na lista de eventos ou no Início.
- **Não pode acontecer:**
  - um arquivo enviado ser aberto ou decodificado fora do container de mídias;
  - uma foto ou um vídeo ser entregue com metadados originais (localização, aparelho, data original, nome do arquivo);
  - um arquivo da quarentena ser entregue a alguém;
  - alguém sem acesso ao evento ver uma mídia dele;
  - o container de mídias alcançar a internet ou o banco;
  - um nome digitado aparecer em "Minhas escalas", receber notificação ou entrar no gerador de escala;
  - mídias ficarem fora do backup quando o destino externo estiver configurado.

## 4. Abordagens

- **Onde guardar e limpar (D4):**
  - container próprio de mídias, com volume só dele, sem internet, falando só com a API (**escolha de quem pediu**);
  - bucket S3 na VPS (Garage ou SeaweedFS): mais um programa para manter, e a limpeza ainda precisaria de um lugar isolado;
  - volume e limpeza na própria API: o arquivo suspeito seria aberto no processo que tem a senha do banco (descartado);
  - no banco, como os anexos de hoje (base64, até 3 MB): vídeo incharia o banco e o backup diário (descartado).
- **Categorias do PG (D3):**
  - reaproveitar a escala, com o item podendo ter nome digitado no lugar de pessoa (**proposta, não contestada na conversa**): quem é do app continua vendo em "Minhas escalas";
  - uma lista própria no evento: mais simples, mas a pessoa do app não veria em "Minhas escalas" e o PG teria duas listas de quem faz o quê.
- **Envio do convite (D1):**
  - compartilhamento do próprio celular, com arte e texto juntos, escolhendo o grupo no WhatsApp (**proposta, não contestada na conversa**);
  - pela integração de WhatsApp do app: hoje ela só manda texto, e mandar imagem exige mexer nos quatro provedores (fica para depois).

## 5. Design

Página de um PG depois da mudança (rascunho de estrutura, não de visual):

```
PG de Sexta                       [Enviar convite] [Editar] [Cancelar evento]
sexta, 11/12, 19h, Rua Exemplo, 100

Convite
  [arte]  Texto do convite (quem gerencia edita)          [Copiar texto]

Categorias do encontro              [Enviar lista no WhatsApp] [Copiar lista]
  Convite              Ciclano                               [remover]
  Dinâmica             Beltrano                              [remover]
  Momento de oração    A definir          [+ Pessoa do app] [+ Digitar nome]
  Mensagem             Beltrana (Lions)                      [remover]
  Divisão das comidas  todos                                 [remover]

Momentos                                       [Adicionar fotos e vídeos]
  [foto] [foto] [vídeo ▶] [Preparando…]

Anexos (como hoje)
```

### 5.1 Categorias do PG

- **O que é uma categoria:** um tipo de responsabilidade (`responsabilidade`) com o campo novo `tipo_evento_id` (opcional; tipo de evento da mesma equipe). Uma responsabilidade com tipo aparece como categoria em todo evento daquele tipo, na ordem de `ordem`. Em `/responsabilidades`, o formulário do tipo ganha "Categoria fixa de" (nenhum ou um tipo de evento).
- **Categorias iniciais:** a migração 0039 cria, para cada equipe, as cinco do exemplo, ligadas ao tipo de slug `pg`, nesta ordem: Convite, Dinâmica, Momento de oração, Mensagem, Divisão das comidas. Se a equipe já tem uma responsabilidade com o mesmo nome e sem tipo, a migração só a liga ao PG. Equipes sem tipo `pg` ficam sem. O bootstrap do catálogo faz o mesmo para equipes novas.
- **Item da escala:** `escala.person_id` passa a aceitar vazio e ganha `nome_livre` (texto de 1 a 80 caracteres, sem espaços nas pontas). Uma restrição do banco exige exatamente um dos dois. O item com nome digitado é sempre `confirmada` e `origem = 'manual'`, não gera notificação, confirmação nem troca, fica fora de "Minhas escalas" e fora do gerador e do intervalo mínimo (RN-19). Um índice único novo impede o mesmo nome (sem diferença de maiúsculas) duas vezes na mesma categoria do mesmo evento. As listagens da escala do evento passam a trazer esses itens (hoje fazem `inner join` com pessoa).
- **Mais de uma entrada por categoria:** pessoas e nomes podem se somar, como a escala já permite.
- **Sem responsável geral:** quando o tipo do evento tem categorias ativas, o formulário do evento esconde "Responsável", a página não mostra a linha "Responsável" e a API grava `responsible_person_id` vazio ao criar ou salvar. PGs que já têm responsável ficam como estão até serem editados; a migração não apaga nada.
- **Na página do evento:** nesses eventos, o bloco "Escala do encontro" vira "Categorias do encontro", com todas as categorias do tipo, cada uma com quem foi atribuído ou "A definir". Quem gerencia a escala do evento (`responsibility.manage` no grupo) atribui ali mesmo: escolhe uma pessoa do app (busca por nome) ou digita um nome, inclusive "todos", e remove. Os outros só veem a lista. O link "Gerenciar escala" continua.
- **Enviar lista:** "Enviar lista no WhatsApp" (wa.me) e "Copiar lista". Formato, no padrão do exemplo:

  ```
  {título do evento} {dd/mm/aa}

  Se tiver PG, precisamos providenciar:
  • {categoria}: {nomes separados por ", "}
  • {categoria sem ninguém}:
  ```

  Em tipos que não são o PG, a segunda linha é "Precisamos providenciar:". Pessoas do app aparecem com o nome que a escala já mostra. Só nomes, nada de foto, telefone ou e-mail (RN-33).

- **Eventos de tipos sem categorias:** nada muda.

### 5.2 Container de mídias

- **Serviço `midias`** no `deploy/docker-compose.yml`, com imagem própria (`deploy/midias/Dockerfile`: Node 22 Alpine com ffmpeg e sharp) e código em `src/midias/` (TypeScript conferido pelo `npm run check` junto com o resto e empacotado num arquivo só; o app nunca importa de lá, e um teste garante isso).
- **Isolamento:**
  - rede `midias` com `internal: true`, só com `api` e `midias`: sem saída para a internet e sem acesso ao banco;
  - usuário sem privilégios, `read_only: true`, `/tmp` em tmpfs, `cap_drop: [ALL]`, `no-new-privileges`, limites de CPU, memória e processos (ponto de partida: 1 CPU e 768 MB, ajustáveis);
  - volume `eagles_midias` montado só nele, com `quarentena/` e `acervo/`;
  - toda chamada exige a chave `MIDIAS_CHAVE`, um segredo compartilhado só com a API.
- **O que ele faz (HTTP interno):**
  - `POST /limpar-imagem`: recebe uma imagem de até 8 MB e devolve a versão limpa na mesma resposta (arte do convite e imagens dos anexos);
  - `PUT /envios/{id}/partes/{n}` e `POST /envios/{id}/concluir`: recebe foto ou vídeo da galeria em partes, junta na quarentena e põe na fila;
  - `GET /midias/{id}`: situação (`processando`, `pronta` ou `recusada` com motivo), largura, altura, duração e bytes;
  - `GET /midias/{id}/{variante}`: entrega o arquivo limpo, com `Range`;
  - `DELETE /midias/{id}`.
- **Imagens:** o tipo é conferido pelos bytes (JPEG, PNG ou WebP; o resto, HEIC inclusive, é recusado); há limite de pixels na leitura; a rotação da foto é aplicada e só então todos os metadados são descartados.
  - Galeria: `grande` em JPEG qualidade 85, até 2048 px no lado maior (formato que qualquer aparelho abre e compartilha), e `miniatura` em WebP de 480 px.
  - `limpar-imagem`: PNG continua PNG; JPEG e WebP viram JPEG qualidade 90. Lado maior até 2048 px para a arte e 4096 px para anexos; se o resultado passar de 3 MB, reduz até caber.
- **Vídeos:**
  - aceita só a família MP4/MOV/3GP e WebM/MKV, conferidas pelos bytes; nada de listas de reprodução (HLS), `concat` ou sequências de imagens;
  - `ffprobe` e `ffmpeg` rodam com `-protocol_whitelist file,pipe`, para o arquivo não conseguir mandar o ffmpeg buscar outra coisa;
  - precisa ter uma faixa de vídeo e durar até `MIDIAS_VIDEO_MAX_SEGUNDOS` (padrão 180);
  - converte para MP4 H.264 (CRF 23, `veryfast`) com o lado menor até `MIDIAS_VIDEO_ALTURA` (padrão 720; vale para vídeo deitado ou em pé) e AAC de 128 kb/s, só com a primeira faixa de vídeo e a primeira de áudio, `-map_metadata -1`, `-map_chapters -1`, sem legendas nem faixas de dados, com `+faststart`;
  - `capa`: um quadro perto do primeiro segundo, em WebP de 480 px;
  - fila de um arquivo por vez, com tempo máximo por arquivo de `MIDIAS_TEMPO_MAX_SEGUNDOS` (padrão 900).
- **Depois da limpeza:** o original sai da quarentena, pronto ou recusado. Arquivo que não decodifica, passa dos limites ou dá erro é recusado. Envio abandonado some da quarentena em 24 h. Ao reiniciar, o serviço retoma a fila.
- **Nomes:** cada mídia recebe um id aleatório; o nome original do arquivo não é guardado em lugar nenhum.
- **Em desenvolvimento e nos testes:** o serviço roda como processo separado numa porta local (`npm run midias:dev`; nos testes de integração, o próprio teste sobe), nunca dentro do processo da API.

### 5.3 Convite

- **Arte:** uma por evento. Quem gerencia o evento (`event.manage`) envia, troca ou remove em "Convite". No aparelho, imagem acima de 8 MB é reduzida antes de subir. A API manda para `limpar-imagem` e guarda o resultado como arquivo do app (`file_asset`, escopo novo `evento_convite`, até 3 MB, como os anexos), ligado em `event.convite_arquivo_id` (novo). Com o container fora do ar, o envio falha com "Não foi possível preparar a arte agora. Tente de novo em alguns minutos."
- **Texto:** `event.convite_texto` (novo, opcional, até 2000 caracteres). Vazio quer dizer texto padrão, gerado na hora com os dados do evento. Quem gerencia edita, salva e pode "Voltar ao texto padrão".
- **Texto padrão do PG:** o do exemplo, com as partes que mudam calculadas.
  - Saudação pela hora em que o texto é gerado: "Bom dia" até 11h59, "Boa tarde" até 17h59, "Boa noite" depois.
  - Datas e dias da semana no fuso horário do app. Encontro nos próximos 6 dias: "Nesta sexta-feira", "Neste sábado" (artigo pelo dia da semana). Mais longe: "No dia 11/12".
  - "Data: Sexta-feira, 11/12"; horário "19h" ou "19h30"; sem local, a linha do local sai.
- **Texto padrão dos outros tipos:** "{saudação}! Fica o convite para {título}." seguido das mesmas linhas de data, horário e local.
- **Enviar convite:** quem vê o evento pode enviar, para chamar amigos como o próprio texto sugere.
  - Celular que compartilha arquivos (`navigator.canShare({ files })`): abre o compartilhamento do aparelho com a arte e o texto juntos.
  - Sem isso (no computador, por exemplo): "Baixar arte" e "Abrir WhatsApp" com o texto.
  - Sempre há "Copiar texto": alguns aplicativos podem descartar o texto quando recebem imagem junto, e isso não foi conferido em cada aparelho.
  - Sem arte, compartilha só o texto.
- **Botão do topo:** "Compartilhar no WhatsApp" vira "Enviar convite". O texto com a escala e o link que ele mandava passa para o bloco da escala como "Enviar escala no WhatsApp" (eventos sem categorias), para nada se perder.

### 5.4 Momentos

- **Seção "Momentos"** na página do evento: grade de miniaturas (fotos e capas dos vídeos com o símbolo de play). Tocar abre em tela cheia (foto, ou vídeo com controles), com "Baixar" e, quando permitido, "Remover".
- **Quem vê:** quem pode ver o evento (`podeVerEvento`).
- **Quem adiciona:** quem gerencia o evento e quem participou, ou seja, quem tem presença registrada como presente ou atrasado, ou respondeu ao RSVP com uma opção que conta como "vou" (confirmado, atrasado, "vou levar convidado" e opções novas marcadas assim, pela regra que o app já usa). Evento cancelado não recebe mídia nova; as que já estão lá ficam.
- **Quem remove:** quem enviou remove a sua; quem gerencia o evento remove qualquer uma. Remover apaga do container na hora.
- **Envio:** "Adicionar fotos e vídeos" aceita vários arquivos de uma vez.
  - Fotos: reduzidas no aparelho para até 2048 px antes de subir (função nova em `src/lib/imagem.ts`, sobre `desenharReduzida`). Isso também resolve fotos HEIC do iPhone quando o navegador consegue abri-las; quando não consegue, o servidor recusa.
  - Vídeos: sobem como estão, em partes de 5 MB (abaixo do limite de 8 MB por requisição da API), com até 3 tentativas por parte e barra de progresso. O aparelho confere a duração antes de subir.
  - Limites: vídeo até `MIDIAS_VIDEO_MAX_MB` (padrão 300) e espaço total até `MIDIAS_COTA_GB` (padrão 10, somado pelo banco). Passou, a API recusa com mensagem clara.
- **Situações:** `enviando` → `processando` → `pronta` ou `recusada`. A API controla o envio (quem, qual evento, quantas partes, tamanho total). Enquanto houver mídia processando, a tela pergunta de novo a cada poucos segundos e, a cada pergunta, a API consulta o container e atualiza o banco. A miniatura mostra "Preparando…". Mídia recusada só aparece para quem enviou, com o motivo ("Este arquivo não é uma foto ou vídeo válido.", "O vídeo passa de 3 minutos.") e "Descartar". Envio que ficou em `enviando` por mais de 24 h é apagado.
- **Dados (migração 0039):** tabela `evento_midia` com id, evento, tipo (`foto` ou `video`), situação, motivo da recusa, largura, altura, duração em segundos, bytes, quem enviou (vira vazio se a pessoa for apagada; a mídia fica) e quando. Sem nome original.
- **Entrega:** `<img>` e `<video>` não mandam o token de login, então a API devolve para cada mídia links assinados e curtos (`/api/midias/{id}/{variante}?t=…`, válidos por 30 minutos, HMAC com `MIDIAS_LINK_SEGREDO`), só depois de conferir `podeVerEvento`. Link expirado, adulterado ou de outra mídia dá 403. A API busca no container e repassa com `Range`, `Content-Type` fixo pela variante, `X-Content-Type-Options: nosniff` e `Cache-Control: private`. A CSP ganha `media-src` com a origem da API. Quando um link vence com a tela aberta, a tela busca a lista de novo. "Baixar" pede a mesma variante como download.

### 5.5 Imagens nos anexos

Imagens enviadas em "Anexos" passam por `limpar-imagem` antes de ir para o banco; PDF segue como hoje. Com o container fora do ar, o envio de imagem falha com mensagem clara, e o de PDF não depende dele.

### 5.6 Backup

- O serviço de backup monta `eagles_midias` só para leitura.
- Com destino externo configurado, depois do banco ele sincroniza `acervo/` com o destino, criptografado (`crypt` do rclone com senha derivada de `BACKUP_SENHA`), mandando só o que mudou. O que foi removido no app vai para uma pasta de removidos no destino e sai depois de 90 dias, a mesma retenção do banco.
- Sem destino externo, o log registra "mídias sem cópia externa". Hoje o destino externo ainda está pendente no README.
- `restaurar.sh` ganha a restauração das mídias.

### 5.7 Implantação

O compose ganha o serviço `midias`, a rede interna e o volume. A API ganha `MIDIAS_URL`, `MIDIAS_CHAVE` e `MIDIAS_LINK_SEGREDO` e os limites com padrão. Sem as três, o resto do app sobe e funciona, e todo envio de imagem ou vídeo (arte, anexo de imagem, galeria) responde "Fotos e vídeos ainda não estão configurados no servidor."; assim um deploy sem as variáveis não derruba a API. O README ganha o passo a passo. Subir na VPS (Easypanel) fica com quem administra.

### 5.8 Ordem de entrega

1. Categorias do PG (não depende do resto).
2. Container de mídias e imagens limpas nos anexos.
3. Convite.
4. Momentos.
5. Backup das mídias, documentos (com uma nota no ADR 0003 registrando D6) e verificação final.

## 6. Testes

- **Unidade:** a lista "precisamos providenciar" (categoria vazia, várias entradas, PG e outros tipos); o texto padrão do convite (saudação, "Nesta/Neste" e "No dia", "19h" e "19h30", sem local); quem pode adicionar e remover mídia; assinatura e expiração do link; tipo pelos bytes, com recusa de HLS e `concat`; argumentos do ffmpeg (`-protocol_whitelist`, `-map_metadata -1`).
- **Integração** (PGlite e o serviço de mídias de verdade numa porta local, com sharp e ffmpeg):
  - foto com GPS no EXIF sai sem nenhum metadado e com a rotação certa;
  - vídeo com localização nos metadados sai sem ela;
  - dados colados no fim de uma imagem não sobrevivem;
  - arquivo que não é mídia é recusado e a quarentena fica vazia depois;
  - `Range` devolve 206; chave errada dá 401;
  - escala com nome digitado: cria, aparece no evento, fica fora de "Minhas escalas", e a restrição de um dos dois funciona;
  - PG salvo sem responsável; arte e imagem de anexo chegam limpas;
  - cota estourada é recusada; link expirado dá 403; quem não participou não adiciona.
- **E2E:** PG com uma categoria por pessoa e outra por nome digitado, e a lista copiada; arte enviada e "Enviar convite" com o texto copiado; galeria com uma foto e um vídeo curto (gerado pelo ffmpeg na preparação do teste), e remover.
- **CI:** o job instala o ffmpeg.

## 7. Fica para quem constrói

- A organização interna de `src/midias/`, os nomes das rotas internas e o cabeçalho da chave.
- O layout das seções e do visualizador em tela cheia, com os componentes do app.
- O intervalo da consulta de situação e quando parar.
- Os valores finais de CPU e memória do container.

## 8. Riscos

- **Tamanho da VPS desconhecido:** converter vídeo pode demorar e disputar CPU com a API. Por isso a fila é de um por vez, o container tem limite de CPU e os padrões são conservadores (720p, 3 minutos), ajustáveis por variável.
- **Disco:** vídeo ocupa espaço; a cota padrão é de 10 GB.
- **Limpeza não é garantia absoluta:** um arquivo feito para atacar o decodificador fica contido pelo isolamento; dados escondidos nos próprios pixels podem sobreviver, mas não executam sozinhos.
- **Texto do convite no WhatsApp:** pode ser descartado ao compartilhar junto com imagem; "Copiar texto" cobre.
- **Backup das mídias:** depende do destino externo, que ainda não está configurado.
