# Eagles Awards: foto para quem não tem cadastro — design

**Data:** 14/12/2026
**Situação:** implementado em 14/12/2026 (aprovado em 14/12/2026)

## 1. Por quê

No Eagles Awards, quem não tem cadastro no app entra como nome digitado (no modo "Nome digitado" ou dentro de um "Grupo" da folha do registro) e aparece só com as iniciais na moldura dourada, na cerimônia e nos cards de resultado. Pedido de 14/12/2026: "Pro caso de nem todos os vencedores ou participantes estiverem cadastrados no EaglesApp era bom incluir a opção de Upload de fotos deles manualmente".

O objetivo, aprovado junto com o desenho: a cerimônia no telão e os cards ficarem completos, sem iniciais no lugar de quem não está no app, como quem já saiu da equipe.

## 2. Decisões (aprovadas em 14/12/2026)

| #   | Decisão                                                                                                                                                                                                                                         |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Na folha do registro, cada nome digitado (no modo "Nome digitado" e dentro de um "Grupo") ganha **"Adicionar foto"**. Com a foto: miniatura redonda, **"Trocar foto"** e **"Remover foto"**.                                                    |
| D2  | A foto substitui as iniciais **na cerimônia e nos cards de resultado**, recortada no círculo pelo centro.                                                                                                                                       |
| D3  | O envio passa pelo **container isolado de mídias**, como a arte do convite: até **8 MB**, recusa o que não for imagem, e a imagem guardada sai sem localização nem metadados. Sem o serviço configurado, o envio avisa que não está disponível. |
| D4  | Na **mesma premiação**, digitar um nome que já tem foto em outra categoria **traz a foto junto** (dá para trocar ou remover).                                                                                                                   |
| D5  | **Quem vê o Hall vê a foto**, como já vê o nome digitado. Sem regra extra para menores (como a D6 dos Momentos, de 10/12/2026).                                                                                                                 |
| D6  | Só quem gerencia o Hall (`hall.manage`) envia, troca ou remove. Foto enviada e não salva é apagada depois de 24 h.                                                                                                                              |

## 3. Objetivos, fora do escopo e o que não pode acontecer

- **Objetivos:** D1 a D6.
- **Fora do escopo:**
  - foto manual para quem tem cadastro, mesmo sem foto no perfil: a foto de quem tem cadastro continua sendo a do perfil, com as regras do ADR 0003;
  - levar a foto para a premiação do ano seguinte: criar a premiação copiando a anterior continua copiando só as categorias;
  - ferramenta de recorte;
  - uma lista de "pessoas sem cadastro".
- **Não pode acontecer:**
  - uma imagem enviada chegar ao banco sem passar pelo serviço de mídias;
  - um membro descobrir quem foi indicado ou quem venceu antes da publicação por causa da foto (a regra do Hall: nenhuma tela ou resposta da API mostra a premiação em rascunho a quem só vê o Hall);
  - a cerimônia precisar da internet no meio da apresentação: a foto é baixada antes, com as outras imagens;
  - o arquivo ser apagado enquanto um registro salvo ainda usa a foto.

## 4. Abordagens

- **Foto em cada nome digitado do registro, limpa pelo container de mídias, reaproveitada por nome dentro da premiação (escolhida).**
- Uma lista de "pessoas sem cadastro" com foto, reaproveitada entre categorias e anos: mais telas e regras para um caso de exceção.
- Tratar a foto dentro da API, como as fotos de troféu: menos dependências, mas a imagem não passaria pela limpeza isolada pedida para os envios em 10/12/2026.

## 5. O desenho

- **Banco:** cada membro de um registro que é nome digitado pode ter uma foto, um arquivo do escopo novo `award_foto`, guardado como as outras imagens do Hall. Membro com cadastro não tem foto manual.
- **Envio:** rota própria, só para `hall.manage`, que recebe a imagem, manda o serviço de mídias limpar e guarda o resultado. A rota genérica de arquivos recusa esse escopo, como já recusa a arte do convite.
- **Salvar a premiação** aceita a foto junto do nome digitado. O servidor confere que o arquivo existe, é da equipe e é do escopo `award_foto`.
- **Leitura:** a premiação devolve a foto do nome digitado a quem já recebe a premiação hoje (quem gerencia, no rascunho; quem vê o Hall, nos resultados publicados). O arquivo é entregue a quem tem `hall.view`.
- **Limpeza:** o arquivo `award_foto` que nenhum membro usa sai na limpeza de arquivos órfãos, com a folga de 24 h das outras imagens do Hall.

## 6. O que fica para quem constrói

- O nome da rota de envio e o formato da resposta.
- Como comparar nomes no reaproveitamento (sugestão: sem diferença de maiúsculas e de espaços nas pontas).
- Os textos de erro, seguindo os da arte do convite.
- A redução da imagem no aparelho quando ela passa do limite, como na arte do convite.
