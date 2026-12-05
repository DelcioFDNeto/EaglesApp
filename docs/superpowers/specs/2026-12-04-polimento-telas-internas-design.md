# Polimento das telas internas: a Arena, leve

**Data:** 04/12/2026
**Status:** aprovado em 04/12/2026; implementado em 05/12/2026 (plano: `docs/superpowers/plans/2026-12-04-polimento-telas-internas.md`)
**Direção escolhida:** B, "a identidade da Arena sem o cenário" (decisão do usuário em 04/12/2026)
**Projeto 1 de 3:** depois vêm o financeiro (projeto 2) e o assistente de IA (projeto 3).

## Por quê

O cadastro pelo link e a entrada ganharam o cenário Arena: águias, acabamento, movimento com
propósito. Quem entra no app, porém, encontra telas limpas mas simples. A qualidade precisa
continuar depois do cadastro, só que de forma leve: o app é usado toda semana, no celular, muitas
vezes com rede fraca.

## Objetivos

1. Mesma identidade da Arena nas telas internas, sem o cenário: as águias em pontos-chave, números
   e títulos com o mesmo acabamento, cartões consistentes.
2. Tema claro e escuro continuam valendo (nada forçado).
3. Movimento só quando a pessoa age (confirmar presença, concluir, salvar) e em conquistas. Nada em
   loop, nada em listas de dados.
4. Leve: JS inicial do Início abaixo de 100 KB (hoje 75,2 KB); imagens só quando aparecem.
5. Alcance grande com pouco código: melhorar primeiro os componentes que todas as telas usam, depois
   ajustar as telas mais usadas.

## Fora do escopo

- Novas funções do financeiro (projeto 2) e o chat do assistente (projeto 3). Eles nascem já com
  este visual.
- Dados, regras, API e banco: nada muda.
- Fundo escuro forçado, camadas de cenário, novas fontes ou bibliotecas.

## O que faria isto falhar, mesmo funcionando

- O app ficar mais lento ou mais pesado no celular.
- Animação que atrasa o toque ou distrai de dados que se leem.
- Cara de página de propaganda dentro de uma ferramenta de uso diário.
- Contraste, foco ou leitor de tela piores que hoje.

## Abordagens consideradas

| Abordagem                                | Como fica                                                                      | Troca                                                                |
| ---------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| A) A Arena em tudo                       | Fundo vinho escuro forçado e as águias em todas as telas.                      | Igual ao cadastro; perde o tema claro e pesa nas telas do dia a dia. |
| **B) A Arena sem o cenário (escolhida)** | Claro/escuro mantidos; águias, acabamento e movimento só onde fazem diferença. | Leve e coerente com o cadastro; menos impacto que a A.               |

Escolha do usuário: **B**.

## O desenho

### 1. Base (componentes que todas as telas usam)

- **Tela vazia (`Vazio`, usado em 18 telas):** passa a aceitar uma águia no lugar do ícone. As asas
  abertas para "nada ainda por aqui", a águia em mergulho para "comece agora", e o ícone atual
  continua como alternativa.
- **Cabeçalho de tela:** título em Archivo com o mesmo peso do cadastro, subtítulo curto e ações
  alinhadas à direita no desktop. Mesmo padrão em todas as telas.
- **Cartões e números (`CardKpi`, cartões de lista):** mesma borda, raio e realce da carta de
  jogador; números em Archivo com algarismos alinhados.
- **Saudação (menu e Início):** cartão com a cabeça da águia em marca-d'água, no vermelho da marca.
- **Confirmações:** o "pop" e o visto desenhado das escolhas do cadastro passam a valer ao confirmar
  presença, concluir tarefa e salvar.
- **Conquistas:** a águia com a estrela aparece uma vez, num aviso curto, em três momentos: completar
  os "Primeiros passos", confirmar a primeira presença e completar a ficha do Draft.

### 2. Telas mais usadas (ajuste fino)

- **Início:** saudação com a águia, o próximo encontro em destaque com o botão de presença, os
  indicadores e os "Primeiros passos" com a conquista ao completar.
- **Eventos:** cartão de evento com a data em bloco, como um ingresso; presença com "pop".
- **Perfil:** a carta de jogador do cadastro no topo, só para ver, ligando o cadastro ao app.
- **Menu (celular):** saudação nova acima da grade de módulos.
- **Notificações, Pessoas, Frequência, Tarefas e Escalas:** herdam a base, com ajustes pontuais de
  espaço e de telas vazias.

### 3. Desempenho

- Imagens das águias em WebP, com `loading="lazy"` e tamanho fixo (sem pulo de layout). Versões
  menores das imagens (no máximo 2× o tamanho exibido), até ~30 KB cada.
- Só CSS e o que o Svelte já tem; nenhuma biblioteca nova.
- O peso do JS inicial é medido no fim (`node deploy/peso-inicial.mjs`).

### 4. Verificação

- `format:check`, `check`, `npm test`, os dois builds, o peso e os E2E 01–07.
- Capturas em 360, 390 e 1440 px, tema claro e escuro, das telas tocadas; movimento reduzido.

## Decisões tomadas por quem constrói (para o usuário conferir)

1. O perfil mostra a carta de jogador do cadastro.
2. As conquistas são três (primeiros passos, primeira presença, ficha do Draft completa) e aparecem
   uma vez por pessoa neste aparelho.
3. A águia entra nas telas vazias, que hoje mostram só um ícone.
4. A parte mais aparente é o Início, os Eventos e o Perfil; o resto melhora pela base.

## Fica com quem constrói

Qual águia vai em cada tela vazia, tamanhos exatos e o ajuste fino de espaço e de tempo das
animações, dentro dos limites acima.
