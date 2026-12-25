# DEPLOY.md — Eagles App (Firebase Hosting + API na VPS)

```
Navegador / PWA / APK ──HTTPS──▶ Firebase Hosting   (SPA estático: build/)
        │
        └──────────HTTPS──▶ Caddy (nexus-itam-cluster-caddy-1 + Let's Encrypt) na VPS 164.152.195.199
                                 └──▶ eagles_eagles-api-api-1:3000  (adapter-node: build-api/, via Easypanel Compose)
                                        ├──▶ db:5432 (Postgres 16, só na rede interna)
                                        ├──▶ midias:4000 (limpa fotos e vídeos; sem internet e sem banco, §2.8)
                                        └──▶ ollama:11434 (modelo de IA, opcional; sem porta e sem banco, §2.9)
```

- **Frontend**: Firebase Hosting, publicado em `https://eagles-app-pg.web.app` (também `https://eagles-app-pg.firebaseapp.com`, projeto `eagles-app-pg`).
- **API**: serviço Compose no Easypanel (`docker-compose.yml` na raiz), em `https://api.164-152-195-199.sslip.io`.
  O sslip.io é um DNS gratuito que resolve esse nome para o IP da VPS, e o proxy reverso Caddy (`nexus-itam-cluster-caddy-1`) emite o certificado HTTPS via Let's Encrypt sem derrubar o `nexus-itam`. Não precisa comprar domínio (ver §6 para trocar).
  **Esse endereço é só da API:** o build da API (`npm run build:api`) responde apenas `/api/*`. Uma tela aberta nele (ex.: `/inicio`, ou um link de cadastro copiado quando alguém usava o app por ali) recebe `307` para o mesmo caminho em `FRONTEND_URL`; outros métodos fora de `/api` recebem `404`. Arquivos estáticos do build ainda são servidos, mas nenhuma tela abre. Regra em `src/lib/server/http/somente-api.ts`, ligada pela constante de build `__EAGLES_SOMENTE_API__` (`vite.config.ts`).
- **Autenticação**: JWT no header `Authorization`, sempre conferido contra a
  sessão no banco (sair e desconectar aparelhos valem na hora).

> A pasta `infra/` (Caddy + app SSR completo) é da arquitetura antiga do M01 e
> **não é usada** neste deploy. O que vale é `docker-compose.yml` na raiz + `deploy/`.

---

## Estado da produção (conferido em 25/12/2026)

- **App (Firebase Hosting):** está no ar a versão gerada em 25/12/2026, às 4h58 (horário de Brasília), a partir da `main` em `f5a8c2a`, com o PR [nº 15](https://github.com/DelcioFDNeto/EaglesApp/pull/15). Conferido comparando o código publicado com um build dessa revisão.
- **API na VPS:** a versão **não foi conferida**. O último registro é de 01/12/2026 (`6e587db`), com as migrações `0000` a `0020`. Para saber qual está no ar, abra estes endereços no navegador, nesta ordem, sem entrar na conta. O primeiro que responder como na tabela diz a versão:

| Endereço                                                    | Se aparecer                | A API é                                             |
| ----------------------------------------------------------- | -------------------------- | --------------------------------------------------- |
| <https://api.164-152-195-199.sslip.io/api/hall/lideres>     | `Não autenticado`          | a com o Hall dos Líderes, mais nova que o app no ar |
| <https://api.164-152-195-199.sslip.io/api/emblemas>         | `Não autenticado`          | a com os emblemas, igual ao app no ar               |
| <https://api.164-152-195-199.sslip.io/api/health?ia=1>      | `"ia"` no meio da resposta | a de 24/12/2026, antes dos emblemas                 |
| <https://api.164-152-195-199.sslip.io/api/conquistas>       | `GET method not allowed`   | a de 23/12/2026                                     |
| <https://api.164-152-195-199.sslip.io/api/cadastro/pedidos> | `Não autenticado`          | a de 22/12/2026                                     |
| Nenhum dos cinco                                            | página de erro             | mais antiga que isso                                |

- **Serviço de mídias (§2.8):** também não conferido. Para testar, envie uma foto nos Momentos de um evento.

**Falta publicar na API, se ela for mais antiga que o app no ar.** O app já traz a parte dele. Nada quebra, mas:

- Fotos sem localização (migração `0048`): as fotos de comprovantes, termos e anexos continuam com o lugar em que foram tiradas.
- Do convite à resposta (sem migração): a resposta no Início e a lista de quem falta não aparecem.
- Ninguém esquece (migração `0049`): ninguém consegue responder à escala.
- Primeira semana (migração `0050`): a senha continua sendo pedida a cada 30 dias, a recuperação continua só por e-mail e os primeiros passos não aparecem.
- Vontade de voltar (migração `0051`): as fotos novas, o obrigado e as listas do perfil não aparecem.
- Cadastro que a pessoa termina (sem migração): a ficha nova funciona inteira, mas com os limites antigos: 15 fichas por hora na mesma rede, e abrir o link conta como tentativa.
- O Asa em todas as telas e o modelo local (§2.9, API e compose, sem migração): o botão dele não aparece, as respostas são as antigas e a tela do modelo local avisa que não conseguiu ver o servidor. O modelo continua desligado até alguém escrever `COMPOSE_PROFILES=ia`.
- Quem vale a pena procurar (migração `0052`): a lista e o aviso não aparecem. O primeiro aviso conta todo mundo que já está na regra; os seguintes, só quem é novo.
- **Privacidade da IA** (migração `0053`): é a API que troca por códigos os nomes e contatos que ainda passavam, mostra cada aviso e ata só a quem pediu e apaga o que venceu. Se a IA estiver ligada com um serviço de fora, esta é a parte que não convém adiar.
- Emblemas (migração `0054`): eles não aparecem, e as conquistas seguem como antes.
- O Asa ouve (sem migração): o microfone não aparece. Com a API nova, ele só ouve com o modelo local ligado (§2.9).

**Falta publicar no app e na API,** a API primeiro e os dois no mesmo dia:

- **Hall dos Líderes** (migração `0055`): com só a API, nada muda na tela. Com só o app, a aba "Líderes" diz que o mural chega com a próxima atualização.
- **Draft** (sem migração): com só o app, a tela nova funciona, mas as cartas ficam sem a foto e "Outra combinação" não aparece.
- **Aniversariantes:** a tela é só do app e funciona com qualquer versão da API. O lembrete de quem nasceu em 29 de fevereiro está na API.
- **Entrar logo depois de outra pessoa sair,** no mesmo aparelho: a correção é só do app.

Para publicar a versão atual, siga a §5 e o lembrete de [`docs/07`](docs/07-roadmap-proximas-ondas.md#5-lembrete-operacional-para-publicar), §5. Depois, atualize esta seção.

**O que foi conferido no deploy de 01/12/2026:**

- **Frontend (`eagles-app-pg`):** publicado em `https://eagles-app-pg.web.app` (Ciclo 4 + agenda Lista/Mês/Semana e público-alvo do evento, 121 arquivos, prévia Open Graph `/og-eagles.jpg` em `1200×630`, headers de cache e segurança conferidos).
- **API na VPS (`164.152.195.199`):** serviço Compose no Easypanel (`docker-compose.yml` na raiz) rodando `eagles_eagles-api-api-1`, `eagles_eagles-api-db-1` e `eagles_eagles-api-backup-1`, com migrações `0000`–`0020` aplicadas automaticamente.
- **HTTPS e roteamento na VPS:** o container Caddy existente (`nexus-itam-cluster-caddy-1`, `/home/ubuntu/nexus-itam/Caddyfile`) está conectado à rede Docker `eagles_eagles-api_default` e faz proxy reverso de `api.164-152-195-199.sslip.io` para `eagles_eagles-api-api-1:3000` sem expor porta HTTP pública e mantendo o `nexus-itam` intacto.
- **Health e CORS verificados:** `GET https://api.164-152-195-199.sslip.io/api/health` responde `200 OK` (`{"status":"ok","banco":true,"latenciaMs":...}`) e `Access-Control-Allow-Origin: https://eagles-app-pg.web.app`.

**Atenções operacionais do Caddy compartilhado na VPS:**

- Se o stack `nexus-itam` for recriado do zero, reconecte o Caddy à rede da API:
  ```bash
  docker network connect eagles_eagles-api_default nexus-itam-cluster-caddy-1
  ```
- Como `/home/ubuntu/nexus-itam/Caddyfile` é montado como arquivo único no container, após editá-lo valide e recarregue (ou reinicie o container se o `reload` acusar `config is unchanged` por troca de inode):
  ```bash
  docker exec nexus-itam-cluster-caddy-1 caddy validate --config /etc/caddy/Caddyfile
  docker restart nexus-itam-cluster-caddy-1
  ```

**Conferências recomendadas em operação:**

- Conferir nos logs do container `eagles_eagles-api-backup-1` as mensagens `restauração conferida` e `backup concluído` (e configurar a cópia externa no Backblaze B2 conforme §7.1 se ainda não estiver ativa).
- Validar com dados reais o fluxo completo do PG piloto (eventos, chamada e tela Frequência).

---

A ordem abaixo importa: o ID do projeto Firebase entra na configuração da API (CORS).

---

## 0. Criar o projeto no Firebase

1. Em <https://console.firebase.google.com>, **Adicionar projeto** (o plano gratuito Spark basta para Hosting).
2. Anote o **ID do projeto** (ex.: `eagles-app-1a2b3`). O site vai ficar em
   `https://<ID>.web.app` e também em `https://<ID>.firebaseapp.com`.
3. No repositório, troque `TROQUE-PELO-ID-DO-PROJETO` pelo ID em [`.firebaserc`](.firebaserc).

---

## 1. Pré-requisitos na VPS

- Easypanel instalado (ele ocupa as portas 80, 443 e 3000).
- Oracle Cloud → Security List: ingress **TCP 80 e 443** de `0.0.0.0/0`
  (o Let's Encrypt precisa da 80 para emitir o certificado).
- A porta **3001 pode ser fechada**: a API não fica mais exposta em HTTP.
- Conferir o DNS: `nslookup api.164-152-195-199.sslip.io` deve responder `164.152.195.199`.

---

## 2. API no Easypanel

### 2.1 Criar o serviço

1. Easypanel → **Create project** (ex.: `eagles`) → **+ Service** → **Compose**.
2. **Source**: GitHub, repositório `DelcioFDNeto/EaglesApp`, branch `main`.
   Se o repositório for privado, conecte a conta GitHub no Easypanel (Settings → GitHub).
3. **Compose file**: `docker-compose.yml` (na raiz, para que o Docker Compose leia o `.env` gravado pelo Easypanel).

O compose não tem `ports:` nem `container_name:`, como o Easypanel recomenda: o
tráfego entra só pelo domínio, em HTTPS.

### 2.2 Variáveis (aba Environment)

Cole o conteúdo de [`deploy/.env.example`](deploy/.env.example) e preencha:

| Variável                                                   | Valor                                                                                                                                                                          |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POSTGRES_PASSWORD`                                        | `openssl rand -hex 24`                                                                                                                                                         |
| `JWT_SECRET`                                               | `openssl rand -hex 32` (**obrigatória**, mínimo 32 caracteres)                                                                                                                 |
| `FRONTEND_URL`                                             | `https://<ID>.web.app`                                                                                                                                                         |
| `CORS_ORIGINS`                                             | `https://<ID>.firebaseapp.com,https://localhost` (o segundo é o APK)                                                                                                           |
| `PUBLIC_API_URL`                                           | `https://api.164-152-195-199.sslip.io`                                                                                                                                         |
| `SMTP_USER` / `SMTP_PASS`                                  | conta e **senha de app** do Gmail (para "esqueci minha senha"). Sem elas, o link vai pelo WhatsApp, se o envio direto estiver ligado, ou o pedido fica com a liderança         |
| `BACKUP_SENHA`                                             | `openssl rand -base64 24` (**obrigatória**; guarde fora da VPS)                                                                                                                |
| `BACKUP_B2_CONTA` / `BACKUP_B2_CHAVE` / `BACKUP_B2_BUCKET` | cópia externa do backup — ver §7                                                                                                                                               |
| `COMPOSE_PROFILES`                                         | opcional: `ia` sobe o modelo de IA na própria VPS, sem custo por uso (§2.9)                                                                                                    |
| `IA_PROVEDOR` e a chave dele                               | opcional: liga o assistente com um serviço de fora. Mais simples pelo app: Asa → Configurar IA, só o Master. O que for salvo lá vale mais que as variáveis                     |
| `APP_ENCRYPTION_KEY`                                       | opcional: cifra as chaves que o Master salva pelo app. Vazia, a cifra sai do `JWT_SECRET`. Decida antes de salvar a primeira: trocar depois obriga a digitar as chaves de novo |
| `MIDIAS_CHAVE` / `MIDIAS_LINK_SEGREDO`                     | `openssl rand -hex 32` cada uma, diferentes: ligam a arte do convite, a foto do Eagles Awards para quem não tem cadastro e as fotos e vídeos dos eventos (§2.8)                |

Sem `JWT_SECRET`, `POSTGRES_PASSWORD`, `FRONTEND_URL`, `PUBLIC_API_URL` ou
`BACKUP_SENHA`, o compose se recusa a subir e diz qual falta.

> `WHATSAPP_CONSELHEIRO` deixou de ser usada em 22/12/2026. Se ainda estiver cadastrada, pode apagar.

> Se gerar as senhas no Windows sem `openssl`: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

### 2.3 Domínio e proxy reverso

Em uma VPS onde o Easypanel detém as portas 80/443 (aba **Domains**):

- **Host**: `api.164-152-195-199.sslip.io`
- **HTTPS**: ligado
- **Service**: `api` — **Port**: `3000`

Na VPS atual (`164.152.195.199`), as portas 80/443 pertencem ao container Caddy `nexus-itam-cluster-caddy-1` (`/home/ubuntu/nexus-itam/Caddyfile`), conectado à rede `eagles_eagles-api_default`, com o bloco:

```caddyfile
api.164-152-195-199.sslip.io {
    import security_headers
    encode zstd gzip
    reverse_proxy eagles_eagles-api-api-1:3000 {
        header_up X-Real-IP {remote_host}
    }
}
```

### 2.4 Deploy e verificação

Clique em **Deploy**. Nos logs do serviço `api` devem aparecer, em ordem:

```
Executando migrações...
Migrações aplicadas.
Iniciando API...
Listening on http://0.0.0.0:3000
```

Se as migrações falharem, a API **não sobe** (de propósito: código novo contra
schema velho corrompe dados). O log mostra o erro.

Do seu computador:

```bash
curl https://api.164-152-195-199.sslip.io/api/health
# {"status":"ok","banco":true,"latenciaMs":...}
```

### 2.5 Primeiro acesso: o Master (uma vez só)

O banco sobe vazio: sem equipe, papéis nem pessoas. O primeiro acesso é o
**Master** — o desenvolvedor: acima dos líderes e invisível para a equipe. No
Easypanel, abra o **console do container `api`** e rode:

```bash
node tools/primeiro-master.mjs --nome "Seu Nome" --email voce@exemplo.com
```

Ele cria a equipe, as permissões, os papéis e as funcionalidades (todas
desligadas), cria o Master e imprime um **link de convite** de uso único. Abra
o link, escolha a senha e entre com o e-mail.

- Rodar de novo antes do aceite só renova o link.
- Com um Master já ativo, o script se recusa (use `--forcar` só se você
  perdeu o acesso).

Sem console no painel, pela SSH da VPS:
`docker exec -it $(docker ps -qf name=api) node tools/primeiro-master.mjs --nome "..." --email ...`

### 2.6 Os 2 líderes

Logo depois de entrar, o Master:

1. cadastra os 2 líderes em **Pessoas e convites** (`/pessoas`);
2. nomeia cada um em **Liderança** (`/lideranca`), escolhendo a **data de
   início** do mandato (padrão: hoje). Se os líderes atuais já estão no meio
   do mandato, use a data em que ele começou: o ciclo de 2 anos fica certo;
3. manda o convite de cada um pelo WhatsApp (em Pessoas).

Regras da liderança, garantidas no servidor e no banco:

| Regra               | Como funciona                                                                                                          |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| No máximo 2 líderes | A terceira nomeação é recusada (o banco também barra)                                                                  |
| Mandato de 2 anos   | A renovação abre 90 dias antes do fim e emenda mais 2 anos                                                             |
| Data de início      | Escolhida na nomeação e na troca: no passado (sem nascer vencido) ou até 90 dias à frente. O acesso começa na nomeação |
| Mandato vencido     | **Continua valendo**, com aviso no Início, até alguém renovar ou indicar quem assume                                   |
| Quem renova         | Cada líder o próprio mandato; o Master, qualquer um                                                                    |
| Quem troca          | O líder passa a própria liderança a qualquer momento; o do outro, só depois que venceu; o Master, sempre               |
| Último líder        | Não sai sem indicar sucessor (o Master pode encerrar mesmo assim)                                                      |
| Nível máximo        | Ninguém além de líderes e Master gerencia papéis; só o Master altera o papel de líder                                  |

> **Se o desenvolvedor Master também for um dos 2 líderes:** o Master é uma conta técnica invisível para o resto da equipe (`naoEhMaster`) e não pode ser nomeado líder. Mantenha o Master em uma conta técnica separada (por exemplo, nome `"Administração do Sistema"` com alias `+master` no Gmail, que chega na mesma caixa de entrada) e cadastre a pessoa real (nome real, telefone e e-mail principal) como um dos 2 líderes em **Pessoas** e **Liderança**. Assim o sistema nunca confunde a identidade técnica com o perfil de liderança.

### 2.7 Daí em diante: convites pelo app

Líderes e conselheiros cadastram e convidam pessoas em
**Início → Pessoas** (`/pessoas`):

1. **Cadastrar pessoa**: só o nome é obrigatório; o telefone com DDD vira o
   login dela e o destino do convite.
2. **Convidar**: gera o link de uso único (7 dias) e abre o WhatsApp já na
   conversa da pessoa, com a mensagem pronta. Sem telefone cadastrado, a
   tela pede na hora.
3. A pessoa abre o link, vê com que telefone/e-mail vai entrar, cria a senha e
   já entra. **Reenviar convite** invalida o link anterior.

Quem já tem acesso não recebe convite: se esqueceu a senha, usa
"Esqueci minha senha", com o e-mail ou o telefone de entrar. O link vai por
e-mail ou pelo WhatsApp (com o envio direto ligado em Integrações). Se o app não
conseguir enviar, o pedido aparece para os líderes em Administração → Contas, de
onde sai um link de 24 horas.

### 2.8 Serviço de mídias (fotos e vídeos dos eventos)

A arte do convite, as imagens dos anexos, as fotos de comprovantes e termos
assinados, a foto de quem não tem cadastro no Eagles Awards e as fotos e vídeos
dos **Momentos** de cada evento passam por um container próprio, o `midias` (código em
`src/midias/`, imagem em `deploy/midias/Dockerfile`). Ele tira a localização e
os demais metadados e converte foto para JPEG/WebP e vídeo para MP4 (H.264,
lado menor até 720 px). Arquivo que não é foto ou vídeo de verdade é recusado.
As fotos e os vídeos dos Momentos ficam no volume `eagles_midias`; as outras
imagens voltam limpas para a API, que guarda no banco.

O resto não passa por ele: a foto de perfil, a do cadastro pelo link e as
imagens dos troféus e do Eagles Awards são refeitas pela própria API. PDF é
guardado como chega.

Como ele fica isolado no compose:

- rede `midias` com `internal: true`: o serviço não sai para a internet e não
  enxerga o banco; só a API fala com ele (a API fica nas redes `default`,
  `midias` e `ia`);
- nenhuma porta publicada, disco só leitura fora de `/dados` e `/tmp`,
  `cap_drop: ALL`, `no-new-privileges`, até 1 CPU, 768 MB e 128 processos;
- a API se identifica com `MIDIAS_CHAVE`; os links de foto e vídeo que ela
  entrega ao app são assinados com `MIDIAS_LINK_SEGREDO` e valem 30 minutos.

| Variável                    | Padrão | Para quê                                                               |
| --------------------------- | ------ | ---------------------------------------------------------------------- |
| `MIDIAS_CHAVE`              | —      | `openssl rand -hex 32`; a mesma vai para a API e para o serviço        |
| `MIDIAS_LINK_SEGREDO`       | —      | `openssl rand -hex 32`, diferente da chave; assina os links das mídias |
| `MIDIAS_VIDEO_MAX_MB`       | `300`  | tamanho máximo de um vídeo enviado                                     |
| `MIDIAS_VIDEO_MAX_SEGUNDOS` | `180`  | duração máxima de um vídeo                                             |
| `MIDIAS_COTA_GB`            | `10`   | espaço total para fotos e vídeos (aceita fração, ex. `2.5`)            |
| `MIDIAS_VIDEO_ALTURA`       | `720`  | só no serviço: lado menor do vídeo convertido, em px                   |
| `MIDIAS_TEMPO_MAX_SEGUNDOS` | `900`  | só no serviço: tempo máximo para converter um vídeo                    |

Sem `MIDIAS_CHAVE` e `MIDIAS_LINK_SEGREDO`, o resto do app funciona como
antes: essas funções avisam "Fotos e vídeos ainda não estão configurados no
servidor." e o serviço `midias` fica parado, com o motivo no log. A exceção são
os comprovantes e termos: sem o serviço, a própria API limpa a foto, e o envio
não para.

**Fotos guardadas antes da limpeza.** Os comprovantes, os termos e as imagens
de anexos enviados antes da migração `0048` são limpos pela própria API, sem
ninguém pedir: um minuto depois de ela subir e a cada 6 horas. Só muda a foto
que tem dados escondidos, e **a troca não tem volta**. As imagens de anexos só o
serviço `midias` abre; sem ele, esperam. Quando há o que fazer, o log da API mostra uma
linha assim (os números são só exemplo):

```
[MANUTENÇÃO] fotos guardadas: 12 limpas dos dados do celular, 0 que não abriram e ficaram como estavam e 3 de anexos esperando o serviço de mídias
```

Os backups feitos antes disso guardam as fotos como eram, até saírem: os 7
últimos na VPS e 90 dias no remoto (§7).

Depois do deploy:

1. No log do serviço `midias` deve aparecer
   `[midias] ouvindo na porta 4000, pasta /dados`.
2. Confira que a API continua respondendo no domínio
   (`curl https://api.164-152-195-199.sslip.io/api/health`) e que o e-mail de
   "esqueci minha senha" ainda sai. **Não verificamos** como o Easypanel trata
   uma rede `internal` nem um serviço com `networks:` explícito. Se a API sumir
   do domínio, reverta na `main` o commit que trouxe o serviço de mídias
   (`git revert`), faça o deploy de novo e anote o que o painel mostrou.

### 2.9 Modelo local (o assistente sem custo por uso)

**É opcional.** O Asa, assistente do app, já responde sem modelo o que está no banco:
agenda, escala, quem vai, contribuições, aniversários. Também preenche os pedidos
("confirma que eu vou"). O modelo local acrescenta a conversa aberta e os textos
(aviso, convite, ata), sem pagar por uso e sem mandar nada para fora da VPS. Ele roda
no container `ollama`, que só sobe se você pedir.

| Modelo                            | Memória da VPS | Para baixar | Nos nossos testes                                                                                                         |
| --------------------------------- | -------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------- |
| `gemma4:e4b-it-qat` (recomendado) | 12 GB          | 6,1 GB      | Respostas em 4 a 16 segundos. De 14 perguntas sobre fatos da Bíblia, acertou as 14, com um detalhe errado ou confuso em 2 |
| `gemma4:e2b-it-qat` (mais leve)   | 8 GB           | 4,3 GB      | Respostas em 2 a 9 segundos. Das mesmas 14, errou 3 e respondeu 3 pela metade                                             |

Os tempos são de um computador com 4 processadores e sem placa de vídeo, com o
modelo já carregado; carregar leva mais uns 15 segundos. Na VPS podem ser outros:
o botão **Testar** mostra. Depois de ligar o servidor, o modelo sai inteiro do
disco, e num disco lento isso leva minutos. Quem pergunta nesse meio-tempo lê "O
Asa está acordando", e o app segue carregando. O Ollama ocupa mais uns 5 GB do disco, e o app não
começa a baixar um modelo se forem sobrar menos de 5 GB para o banco e as fotos.

**Ligar:**

1. Publique a API e o app (§5).
2. No app, com a conta Master: **Asa** → **Configurar IA** → **Modelo no
   nosso servidor**. Mesmo sem o Ollama, a tela mostra os processadores, a
   memória e o disco da VPS. Compare com a tabela.
3. No Easypanel, aba **Environment**, escreva `COMPOSE_PROFILES=ia` e clique em
   **Deploy**. Para o modelo mais leve, `IA_MEMORIA=6g` basta. O primeiro deploy
   demora: ele baixa o Ollama (2,6 GB em servidor ARM, 3,5 GB nos outros).
4. De volta à tela, **Procurar de novo**, escolha o modelo e **Baixar**. Pode
   fechar a tela: quem baixa é o servidor.
5. **Testar**. Se a velocidade servir, **Salvar**, com "Assistente ligado" em Sim.

**Se o Ollama não aparecer depois do deploy.** Conferimos com o Docker Compose
que `COMPOSE_PROFILES` no `.env` sobe o container; **não verificamos** se o
Easypanel faz o mesmo. Pela SSH da VPS:

```bash
cd "$(docker inspect eagles_eagles-api-api-1 --format '{{ index .Config.Labels "com.docker.compose.project.working_dir" }}')" && docker compose -p eagles_eagles-api --profile ia up -d ollama
```

**O Asa também ouve.** Com um modelo que ouça baixado aqui, aparece um microfone ao
lado do campo de mensagem: a pessoa fala por até 30 segundos, confere o texto e envia.

- **Vale mesmo com um serviço de fora respondendo:** a voz nunca sai da VPS. Nesse
  caso, quem ouve é o mais leve dos baixados.
- **Quais ouvem:** a tela **Configurar IA** diz, embaixo de cada modelo baixado. Os
  dois da tabela ouviram nos nossos testes, em versões montadas no laboratório; a
  versão oficial (`-it-qat`) nós não conseguimos baixar aqui, então **confirme na
  tela**.
- **Nos testes,** com fala de verdade em português, errou 2 em cada 100 palavras. Uma
  frase de 7 segundos levou de 1 a 5 segundos para virar texto, no mesmo computador da
  tabela.
- **Limites:** 30 segundos por áudio e 30 áudios por pessoa por dia.
- **O microfone não aparece?** O modelo não ouve, o Ollama está fora do ar, ou o app
  foi aberto sem HTTPS.

**Como ele fica isolado:**

- rede `ia`, só dele e da API: nenhuma porta publicada e nenhum caminho até o
  banco. Ela tem saída para a internet porque é assim que os modelos são baixados;
- os modelos da nuvem do Ollama ficam desligados no container, e o app também os
  recusa;
- sem privilégios de sistema; os outros containers passam na frente no
  processador e, se faltar memória na VPS, ele é o primeiro a cair;
- as mensagens e os áudios não ficam gravados: conferimos o log e o disco dele na
  versão `0.40.25`.

**No dia a dia:**

| Quero                               | Como                                                                                                                                                                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Saber se caiu                       | O vigia avisa por e-mail (§2.10)                                                                                                                                                                                                                                    |
| Resolver "não coube na memória"     | Aumente `IA_MEMORIA` e faça o deploy, ou escolha o modelo mais leve                                                                                                                                                                                                 |
| Que ele não demore depois de parado | O modelo sai da memória após 30 minutos sem perguntas, e abrir o assistente já o chama de volta. `IA_NA_MEMORIA=-1` o deixa sempre pronto, com a memória sempre ocupada                                                                                             |
| Ver os modelos e apagar um          | `docker exec eagles_eagles-api-ollama-1 ollama ls` e `ollama rm <nome>` no lugar de `ls`                                                                                                                                                                            |
| Trocar a versão do Ollama           | Mude o número nos dois `docker-compose.yml`, rode `npm test` e publique                                                                                                                                                                                             |
| Desligar                            | Em Configurar IA, escolha outro jeito de responder. Depois, deixe `COMPOSE_PROFILES` vazia e faça o deploy. Se o container continuar, `docker rm -f eagles_eagles-api-ollama-1`. Os modelos seguem no disco até `docker volume rm eagles_eagles-api_eagles_modelos` |

Com o modelo fora do ar, o assistente continua respondendo o que está no banco, e
aviso, convite e ata saem com o texto pronto do app. Os modelos não entram no
backup: é só baixar de novo.

### 2.10 Vigia (n8n)

O fluxo [`deploy/n8n/vigia.json`](deploy/n8n/vigia.json) pergunta à API, a cada 5
minutos, se ela, o banco e o modelo local estão de pé, e manda um e-mail quando
algo cai e outro quando volta. Uma falha isolada, como a de um deploy, não gera
aviso. Ele só usa o endereço público de saúde (`/api/health?ia=1`), que não pede
senha nem devolve dado da equipe.

1. No n8n, crie um fluxo e, no menu **⋯**, escolha **Import from file** com o
   `vigia.json`.
2. No bloco **Avisar por e-mail**, escolha ou crie a conta SMTP (a do Gmail que o
   app usa serve: `smtp.gmail.com`, porta 465, SSL ligado e a senha de app) e
   troque os dois endereços.
3. Ative em **Publish** (nas versões antigas, a chave **Inactive**).

Para receber no Telegram ou no WhatsApp, troque o último bloco. Provamos o fluxo
nas versões 1.60.1 e 3.7.5 do n8n, com quedas simuladas da API, do banco e do
modelo.

O n8n está na mesma VPS: se ela inteira parar, o vigia para junto. Para esse
caso, só um monitor de fora, apontado para o mesmo endereço.

---

## 3. Frontend no Firebase Hosting

Dois endereços vão **dentro do build**, vindos de [`.env.production`](.env.production)
(versionado; só tem URLs públicas). O build se recusa a sair sem os dois em `https://`:

| Variável          | Para quê                                                                                                                                                        |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PUBLIC_API_URL`  | Para onde o app manda as chamadas                                                                                                                               |
| `PUBLIC_SITE_URL` | Endereço do próprio app: vai nos links que saem dele (convite, escala, avisos, agenda e QR Code do check-in) e na prévia de links do WhatsApp (imagem e título) |

O WhatsApp guarda a prévia por endereço: um link já enviado antes de uma
mudança continua com a prévia antiga. Para conferir a nova, envie um endereço
ainda não usado (ex.: `…/inicio?v=2`).

```bash
# Uma vez: login na conta Google do projeto
npx firebase-tools login

# Traz as bibliotecas do computador para as versões do projeto, as mesmas dos testes
npm ci

# Build + deploy (usa .firebaserc e firebase.json)
npm run deploy:firebase
```

O [`firebase.json`](firebase.json) já configura:

- SPA: toda rota cai no `index.html`;
- cache de 1 ano para `/_app/immutable/**` (o nome muda a cada build);
- `no-cache` no resto, e `no-store` no `service-worker.js`, para que o app
  atualize no aparelho das pessoas logo após o deploy;
- cabeçalhos de segurança (HSTS, `X-Frame-Options`, `frame-ancestors`, etc.).

Confira depois do primeiro deploy (o Firebase não documenta a precedência
entre regras de cabeçalho; o esperado é a específica vencer):

```bash
curl -sI https://<ID>.web.app/ | grep -i cache-control                # no-cache
curl -sI https://<ID>.web.app/service-worker.js | grep -i cache-control  # no-cache, no-store...
curl -sI https://<ID>.web.app/_app/version.json | grep -i cache-control # no-cache
```

---

## 4. Teste de ponta a ponta

1. Abra `https://<ID>.web.app` → deve ir para **Entrar**.
2. Abra o link de convite do §2.5 → defina a senha → cai no **Início** como líder.
3. Saia e entre de novo com o e-mail e a senha.
4. **Esqueci minha senha** → o e-mail deve chegar com link para `https://<ID>.web.app/resetar-senha?token=...`.
5. No DevTools (aba Console), nenhum erro de CORS nem de CSP.

Se aparecer erro de CORS: a origem do site não está em `FRONTEND_URL`/`CORS_ORIGINS`.
Corrija no Easypanel e faça **Deploy** de novo (a lista é lida na subida).

---

## 5. Atualizações

- **API**: push na `main` → Easypanel → **Deploy** (ou ative o deploy
  automático no serviço). As migrações novas rodam sozinhas na subida.
- **Frontend**: `npm ci` e `npm run deploy:firebase`.
- **Os dois juntos** quando a mudança mexe no contrato da API: suba a API
  primeiro, depois o frontend.

Antes de qualquer deploy, rode o que o CI roda:

```bash
npm run format:check && npm run check && npm test && npm run build && npm run build:api && node deploy/peso-inicial.mjs
```

E os testes de ponta a ponta, que não rodam no CI:

```bash
npm run test:e2e
```

---

## 6. Trocar o sslip.io por um domínio próprio

O sslip.io depende de um serviço de terceiros e não tem garantia. Com um
domínio (ex.: `api.eagles.com.br` apontando para `164.152.195.199`), troque em
três lugares e faça deploy dos dois lados:

1. Proxy reverso na VPS (`/home/ubuntu/nexus-itam/Caddyfile` + `docker restart nexus-itam-cluster-caddy-1`, ou Easypanel → Domains se o Traefik gerir 80/443);
2. Easypanel → Environment → `PUBLIC_API_URL` (e redeploy da API);
3. `.env.production` → `PUBLIC_API_URL` → `npm run deploy:firebase`.

---

## 7. Backup do banco e das mídias

O serviço `backup` do compose roda **5 minutos depois de subir** e depois
**todo dia às 3h** (Brasília). Em cada execução:

1. faz o dump do banco;
2. **restaura o dump num banco descartável** e confere tabelas, pessoas e
   migrações — dump que não restaura é descartado e a execução falha;
3. criptografa com AES-256 (`BACKUP_SENHA`) e confere que decifra;
4. envia para fora da VPS e confere que a cópia chegou inteira;
5. mantém os 7 últimos na VPS e 90 dias no remoto;
6. copia as fotos e os vídeos dos **Momentos** (a pasta `acervo/` do volume
   `eagles_midias`, que o serviço `backup` monta só para leitura) para
   `<destino>/midias`, criptografados pelo `rclone` com a `BACKUP_SENHA`
   (nomes e conteúdo), enviando só o que mudou. O que foi removido no app vai
   para uma pasta de removidos no destino e sai depois de 90 dias.

As mídias não passam pela restauração de conferência que o banco passa. Sem
destino externo, a execução falha no passo 4 e nem o banco nem as mídias saem
da VPS.

O serviço fica **unhealthy** no Easypanel se passar 26 h sem um backup completo.
O motivo da última falha fica em `/backups/ultimo-erro.txt`.

### 7.1 Configurar a cópia externa (Backblaze B2, 10 GB grátis)

1. Crie uma conta em <https://www.backblaze.com/cloud-storage> e um **bucket
   privado** (ex.: `eagles-backup-<algo-unico>`).
2. Em **Application Keys**, crie uma chave com acesso **só a esse bucket**.
3. No Easypanel: `BACKUP_B2_CONTA` = keyID, `BACKUP_B2_CHAVE` = applicationKey,
   `BACKUP_B2_BUCKET` = nome do bucket. Deploy.
4. Depois de 5 minutos, nos logs do serviço `backup` deve aparecer
   `restauração conferida`, `cópia externa conferida` e `backup concluído`.

Outro provedor (Cloudflare R2, Google Drive…): configure o `rclone` no seu
computador e use `BACKUP_RCLONE_CONF` (o `rclone.conf` em base64) e
`BACKUP_DESTINO` (ex.: `meuremoto:pasta/eagles`).

**Guarde a `BACKUP_SENHA` num gerenciador de senhas, fora da VPS.** Sem ela,
nenhum backup abre — nem para você.

### 7.2 Restaurar

No console do container `backup`:

```bash
restaurar.sh listar                                   # backups locais e remotos
restaurar.sh eagles_2026-11-26_0300.dump.gpg          # num banco NOVO, para conferir
```

A restauração padrão vai para `eagles_restaurado`, sem tocar no banco da API.
Em caso de desastre, **pare o serviço `api`** e substitua o banco:

```bash
restaurar.sh eagles_2026-11-26_0300.dump.gpg eagles --substituir
```

Se a VPS inteira se perdeu: suba a stack numa VPS nova com as mesmas variáveis
(inclusive `BACKUP_SENHA` e as do B2), e rode o `restaurar.sh` acima — o
arquivo é baixado do remoto.

**Fotos e vídeos dos Momentos.** Para trazê-los de volta junto com o banco:

1. com o serviço `midias` de pé (ele prepara a pasta do volume), troque
   `eagles_midias:/midias:ro` por `eagles_midias:/midias` no serviço `backup`
   do compose e faça o deploy;
2. pare o serviço `api` e rode
   `RESTAURAR_MIDIAS=1 restaurar.sh eagles_2026-11-26_0300.dump.gpg eagles --substituir`;
3. devolva o `:ro` e faça o deploy de novo.

O acervo volta como estava no último backup, com o dono da pasta do volume.

---

## 8. Mobile (APK Android e PWA)

O mesmo `build/` serve às três frentes:

| Plataforma         | Entrega                                                                                                                             |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| PWA (iOS, desktop) | O próprio site do Firebase. No iPhone: Safari → Compartilhar (às vezes dentro do botão de três pontos) → Adicionar à Tela de Início |
| APK Android        | Capacitor embrulha o `build/` num WebView (`capacitor.config.ts`)                                                                   |

O APK chama a mesma API em HTTPS; a origem dele é `https://localhost`, por
isso ela está em `CORS_ORIGINS`.

```bash
npm run build
npx cap add android      # uma vez
npx cap sync android
npx cap open android     # Android Studio → Build → Build APK(s)
```

O APK `debug` é para instalar em aparelhos próprios; para distribuir, gere um `release` assinado.
Antes de gerar o primeiro, desligue `cleartext` em `capacitor.config.ts`: hoje ele permite conexão
sem criptografia (proposta B5 em `docs/07` §6).

---

## 9. Cache local (IndexedDB)

`perfil`, `sessoes` e `inicio` ficam em cache no aparelho (5 min) para
funcionar em rede fraca, e sincronizam quando a conexão volta. O cache é limpo
no logout. As outras telas não têm cópia: precisam da rede. Código em
`src/lib/cache/`.

---

## 10. Segurança

- Segredos só no Easypanel, nunca no repositório. `.env.production` é público por natureza.
- Trocar `JWT_SECRET` desconecta todo mundo (todos os tokens deixam de valer).
- O Postgres não tem porta publicada: só a API o alcança.
- O modelo local também não tem porta: só a API fala com ele, e ele não alcança o banco (§2.9).
- Atrás do proxy reverso (Caddy ou Traefik), a API usa o IP real do cliente (`X-Forwarded-For`,
  `XFF_DEPTH=1`) para o limite de tentativas. Se um dia houver outro proxy na
  frente (ex.: Cloudflare), aumente `XFF_DEPTH` para 2.
- O link de nova senha que o app manda vale 15 minutos; o gerado pela
  liderança (Administração → Contas) e a senha provisória valem 24 horas. Os links são de uso
  único e o banco guarda só o hash.
- A sessão vale 30 dias a partir do último uso, até 1 ano depois da entrada. Senha errada 5 vezes bloqueia a conta por 15 min,
  depois 30 min, 1 h… (até 24 h) — gravado no banco. Login, logout, falhas e
  bloqueios ficam na auditoria.
- Quando o banco recusa uma gravação, o log da API mostra "Erro do banco:", o motivo, a consulta
  e a pilha, sem os valores: nome, contato e senha ficam de fora (`src/lib/server/db/erro.ts`).
- A API limpa sozinha sessões e links antigos (a cada 6 h) e a memória do
  limite de tentativas (a cada 10 min).
