# PLANEJAMENTO DE IA — EAGLES APP

## Estratégia Zero Cost, Desempenho Máximo e Assistente Popup Integrado

**Versão:** 1.0  
**Data:** 23 de dezembro de 2026  
**Status:** Proposta para aderência imediata  
**Aplicável a:** Módulo M10 — Assistente de IA do Eagles App

---

## Sumário

1. [Contexto e Objetivos](#1-contexto-e-objetivos)
2. [Estado Atual do Módulo IA (M10)](#2-estado-atual-do-módulo-ia-m10)
3. [Estratégia Zero Cost — Por Que e Como](#3-estratégia-zero-cost—por-que-e-como)
4. [Arquitetura de Desempenho Máximo](#4-arquitetura-de-desempenho-máximo)
5. [Assistente Popup no Canto da Tela](#5-assistente-popup-no-canto-da-tela)
6. [Agente n8n Self-Hosted](#6-agente-n8n-self-hosted)
7. [Modelo Opensource via Ollama (Hugging Face)](#7-modelo-opensource-via-ollama-hugging-face)
8. [Roadmap de Implementação em 4 Fases](#8-roadmap-de-implementação-em-4-fases)
9. [Otimizações de Desempenho do Modelo](#9-otimizações-de-desempenho-do-modelo)
10. [Segurança, Privacidade e LGPD](#10-segurança-privacidade-e-lgpd)
11. [Monitoramento e Métricas de Desempenho](#11-monitoramento-e-métricas-de-desempenho)
12. [Exemplos de Configuração Pronta](#12-exemplos-de-configuração-pronta)
13. [Riscos e Mitigações](#13-riscos-e-mitigações)
14. [Anexos](#14-anexos)

---

## 1. Contexto e Objetivos

O Eagles App já possui um módulo de IA (M10) maduro, seguro e determinístico, mas atualmente restrito a uma tela cheia (`/assistente`) e dependente de configuração externa para respostas gerativas. O objetivo deste plano é:

- **Extrair o máximo de desempenho** do modelo de IA dentro do aplicativo, sem adicionar custos operacionais.
- **Tornar o assistente acessível em qualquer tela** por meio de um popup flutuante no canto da tela.
- **Construir um agente capaz de agir**, não apenas responder, integrando o app ao n8n self-hosted.
- **Manter custo zero** usando apenas a infraestrutura já existente (VPS, PostgreSQL, Docker) e modelos opensource do Hugging Face rodados localmente via Ollama.

O princípio norteador continua o mesmo do escopo original: _IA sugere, humano revisa, sistema executa_. Nada acontece sem intervenção humana em ações administrativas sensíveis.

---

## 2. Estado Atual do Módulo IA (M10)

### 2.1 O que já está entregue

O módulo de IA está implementado em `src/lib/server/ia/` e exposto por rotas em `src/routes/api/ia/`. Seus componentes são:

| Componente     | Função                                                                                                                                                                                                                      |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `motor.ts`     | Motor **determinístico local**: redação de avisos, resumo de ata, sugestão de divisão de grupos, detecção de sinais de atenção, resumo financeiro, geração local de textos de evento. Zero custo, zero dependência externa. |
| `provedor.ts`  | Cliente multi-provedor LLM: Gemini, OpenAI, Anthropic, Groq, OpenRouter, **Ollama**, OpenAI-compatível. Fallback automático para o motor local se o provedor falhar.                                                        |
| `conversa.ts`  | Estrutura do chat: pseudonimização `[P1]`, `[P2]`, instruções do sistema, neutralização de HTML.                                                                                                                            |
| `perguntas.ts` | Classificação de tópicos (agenda, escalas, tarefas, frequência, atenção, financeiro, pessoas), coleta de dados com RBAC por tópico, resposta determinística.                                                                |
| `config.ts`    | Configuração persistida no banco (`setting` com `ia_config`), chave cifrada AES-256-GCM, prioridade banco > variáveis de ambiente.                                                                                          |

**Rotas da API existentes:**

- `POST /api/ia/conversa` — chat principal (exige flag `ia_assistente` + `ai.use_basic`)
- `POST /api/ia/redigir` — redação de aviso ou resumo de ata
- `POST /api/ia/analisar` — sinais de atenção, divisão de grupos, resumo financeiro
- `POST /api/ia/sugestoes/[id]/decidir` — decisão humana sobre sugestão da IA
- `GET /api/ia/status` — status da feature flag, provedor ativo, permissões

### 2.2 Pontos fortes

1. **Segurança por design**: pseudonimização obrigatória de menores e adultos (`[P1]`), RBAC por tópico (a IA só vê o que o usuário já vê nas telas), nada é gravado em texto plano no servidor, auditoria de uso (`aiInteractionLog`) registra só tópicos e tokens estimados.
2. **Determinístico por padrão**: funciona sem chave de API, sem custo, sem dependência externa. Fallback imediato se o LLM falhar.
3. **Decisão humana obrigatória**: sugestões de divisão de grupos viram `aiSuggestion` com status `pendente`, exigindo confirmação explícita (RN-27).
4. **Multi-provedor já preparado**: suporta Ollama self-hosted na VPS, OpenRouter, Groq, Gemini, OpenAI, Anthropic — sem mudar código.

### 2.3 Limitações atuais

| Limite                                | Impacto                                                                                                         |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| **Tela cheia apenas** (`/assistente`) | Alta fricção: o usuário precisa navegar até o assistente para perguntar algo rápido.                            |
| **Sem memória persistente**           | Conversa some ao recarregar a página ou sair da conta.                                                          |
| **Sem RAG**                           | A IA não conhece documentos da equipe (atas, manuais, estatuto) além do que é enviado na mensagem.              |
| **Sem ações autônomas**               | A IA só responde texto; não pode criar tarefas, responder RSVPs ou lançar no financeiro sem intervenção humana. |
| **Classificação por palavra-chave**   | Frases complexas podem não classificar corretamente se não baterem nas regex.                                   |
| **Sem popup / widget flutuante**      | Não há acesso rápido no contexto de outra tela.                                                                 |

---

## 3. Estratégia Zero Cost — Por Que e Como

O Eagles App já opera em uma VPS própria com PostgreSQL 16, Docker e Easypanel. Não há justificativa para pagar por API de IA externa quando é possível rodar modelos opensource localmente com desempenho suficiente para o uso da equipe.

### 3.1 Pilares da estratégia zero cost

| Pilar                    | Solução                                                                                                        | Custo mensal   |
| ------------------------ | -------------------------------------------------------------------------------------------------------------- | -------------- |
| Modelo LLM               | **Ollama** + modelo opensource do Hugging Face (`qwen2.5:3b`, `llama3.2:3b`, `gemma3:4b`) rodando na mesma VPS | R$ 0           |
| Orquestração de agente   | **n8n** self-hosted via Docker (edição fair-code gratuita para auto-hospedagem)                                | R$ 0           |
| Banco de dados / memória | PostgreSQL existente (já usado pelo app) + pgvector para embeddings (extensão nativa)                          | R$ 0           |
| Armazenamento de vetores | `pgvector` no Postgres já instalado — não precisa de novo banco                                                | R$ 0           |
| WhatsApp                 | Links `wa.me` (já implementados) ou Evolution API self-hosted                                                  | R$ 0           |
| Hospedagem               | VPS já existente (Oracle Cloud / Easypanel)                                                                    | R$ 0 adicional |

### 3.2 Por que Ollama + modelo local?

- **Privacidade total**: dados de membros, financeiro e menores nunca saem da VPS. Essencial para uma igreja e para LGPD.
- **Zero custo por token**: não há cobrança por requisição, independentemente do volume.
- **Baixa latência local**: sem ida e volta para servidores externos, as respostas são mais rápidas para perguntas simples.
- **Controle total**: você escolhe o modelo, a versão, a quantização e pode trocar a qualquer momento.

### 3.3 Por que n8n?

O n8n permite criar **agentes com ferramentas**: o modelo de IA não apenas responde texto, pode chamar endpoints da API do EaglesApp (consultar saldo, criar tarefa, listar eventos), disparar notificações e até enviar mensagens pelo WhatsApp via webhook. Tudo visual, sem necessidade de escrever código complexo para cada novo fluxo.

---

## 4. Arquitetura de Desempenho Máximo

Para extrair o máximo de desempenho de um modelo rodando localmente em uma VPS modesta, a arquitetura deve ser cuidadosamente projetada. Abaixo o diagrama conceitual e os componentes.

### 4.1 Diagrama de arquitetura

```text
┌─────────────────────────────────────────────────────────────────────┐
│                    NAVEGADOR / PWA / APK (CLIENTE)                   │
│  ┌─────────────┐                                                    │
│  │  Popup IA   │◄── Assistente flutuante em todas as telas autenticadas │
│  │  (canto)    │                                                    │
│  └──────┬──────┘                                                    │
└─────────┼───────────────────────────────────────────────────────────┘
          │ HTTPS / fetch (JWT)
          ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    EAGLES APP (SvelteKit + Node)                     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐              │
│  │ Rotas /api/ia│  │  Policy/RBAC │  │ Pseudonimiza │              │
│  │   (conversa) │  │   por tópico │  │   [P1],[P2]  │              │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘              │
└─────────┼─────────────────┼─────────────────┼───────────────────────┘
          │                 │                 │
          │        ┌────────▼────────┐        │
          │        │  Roteador de IA │        │
          │        │  (Ollama local) │        │
          │        └────────┬────────┘        │
          │                 │                 │
          ▼                 ▼                 ▼
┌─────────────────────────────────────────────────────────────────────┐
│                 INFRAESTRUTURA ZERO COST (VPS / Easypanel)          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐              │
│  │   Ollama     │  │    n8n       │  │ PostgreSQL   │              │
│  │  (LLM local) │  │  (Agente)    │  │  + pgvector  │              │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘              │
│         │                 │                 │                        │
│         ▼                 ▼                 ▼                        │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐              │
│  │  Modelo      │  │  Workflows   │  │ Embeddings   │              │
│  │  qwen2.5:3b  │  │  (memória,   │  │  (RAG de     │              │
│  │  (Hugging    │  │   alertas,   │  │  atas,       │              │
│  │   Face)      │  │   WhatsApp)  │  │  estatuto)   │              │
│  └──────────────┘  └──────────────┘  └──────────────┘              │
└─────────────────────────────────────────────────────────────────────┘
```

### 4.2 Componentes críticos de desempenho

1. **Roteador híbrido de IA**: perguntas simples (agenda, frequência) vão para o modelo leve local (`qwen2.5:3b`). Perguntas complexas (análise financeira, divisão de grupos) podem ser roteadas para um modelo maior ou para o motor determinístico existente.
2. **Cache de respostas frequentes**: perguntas como "qual é o próximo PG?" ou "qual o saldo do caixa?" são respondidas com base em dados estruturados do banco, não precisam de LLM a cada vez.
3. **Contexto enxuto**: o sistema envia apenas os tópicos classificados e o mínimo de dados necessário (pseudonimizados), reduzindo o número de tokens processados pelo modelo local.
4. **Streaming opcional**: se a VPS tiver recursos, usar streaming de tokens no Ollama para percepção de resposta mais rápida.

---

## 5. Assistente Popup no Canto da Tela

O popup é um componente Svelte leve que fica fixo no canto inferior direito de **todas as telas autenticadas**. Ele reutiliza 100% das rotas de IA já existentes (`/api/ia/conversa`, `/api/ia/status`).

### 5.1 Especificação funcional

- **Disparo**: botão flutuante (FAB) visível quando o usuário está autenticado e a flag `ia_assistente` está ativa.
- **Abertura**: clique no FAB abre um painel lateral compacto (largura ~360px, altura ~520px).
- **Contexto consciente**: ao abrir, o popup pode enviar automaticamente a rota atual (ex: "Estou na tela de financeiro — posso ajudar com saldo ou contribuições?").
- **Persistência de sessão da conversa**: a conversa atual sobrevive à navegação entre telas (não some ao mudar de página).
- **Fechamento**: clique fora do painel ou tecla `Esc`.

### 5.2 Localização do componente

Criar: `src/lib/ui/PopupAssistente.svelte`  
Integrar em: `src/lib/ui/Moldura.svelte` (ou layout principal), logo antes de fechar o `<main>`.

### 5.3 Exemplo de código (resumo)

```svelte
<script lang="ts">
	import { page } from '$app/state';
	import { api } from '$lib/api';
	import Botao from '$ui/Botao.svelte';

	let aberto = $state(false);
	let digitando = $state('');
	let mensagens = $state<{ papel: string; texto: string }[]>([]);
	let enviando = $state(false);
	let conversaId = $state('');

	const podeVer = $derived(
		!page.url.pathname.startsWith('/entrar') &&
			!page.url.pathname.startsWith('/convite') &&
			!page.url.pathname.startsWith('/cadastro')
	);

	async function carregarStatus() {
		try {
			const res = await api.get('/api/ia/status');
			if (!res.ok) return;
			const d = await res.json();
			if (!d.iaAtiva) {
				// popup desabilitado silenciosamente
			}
		} catch {
			// silencioso: não quebra o app
		}
	}

	async function enviar() {
		if (!digitando.trim() || enviando) return;
		const texto = digitando.trim();
		digitando = '';
		enviando = true;

		mensagens.push({ papel: 'usuario', texto });
		if (!conversaId) conversaId = crypto.randomUUID();

		try {
			const res = await api.post('/api/ia/conversa', {
				conversa: conversaId,
				mensagens: [...mensagens, { papel: 'pessoa', texto }].map((m) => ({
					papel: m.papel === 'usuario' ? 'pessoa' : 'assistente',
					texto: m.texto
				}))
			});
			const d = await res.json();
			mensagens.push({
				papel: 'assistente',
				texto: d.resposta ?? 'Sem resposta.'
			});
		} catch {
			mensagens.push({ papel: 'assistente', texto: 'Sem conexão. Tente novamente.' });
		} finally {
			enviando = false;
		}
	}
</script>

<!-- Estilos e markup do popup ... -->
```

### 5.4 Comportamento contextual (diferencial de desempenho)

Quando o popup é aberto na tela `/eventos/[id]`, o sistema pode injetar no system prompt:

```
O usuário está na página do evento "Encontro de Quinta".
Ele pode perguntar sobre data, local, quem está escalado, próximos passos.
Responda apenas com base nos dados do evento e na permissão do usuário.
```

Isso faz o modelo parecer muito mais inteligente sem precisar de um modelo maior.

---

## 6. Agente n8n Self-Hosted

O n8n transforma o assistente de "responde texto" para **agente que executa ações**.

### 6.1 Arquitetura do agente

```
App (popup) ──▶ Webhook n8n ──▶ Agente LLM (Ollama) ──▶ Ferramentas ──▶ Resposta
                                      │
                                      ├──▶ HTTP Request: GET /api/inicio
                                      ├──▶ HTTP Request: GET /api/financeiro
                                      ├──▶ HTTP Request: POST /api/tarefas
                                      └──▶ Webhook: WhatsApp (Evolution API)
```

### 6.2 Workflows sugeridos para o EaglesApp

| Workflow                     | Trigger                              | Funcionamento                                                                                 | Valor                                                                             |
| ---------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| **Agente de Atendimento**    | Webhook `/webhook/ia-eagles`         | LLM recebe pergunta → consulta API Eagles via HTTP Request → responde com dados reais         | O usuário pergunta "qual o saldo?" e o agente consulta o financeiro de verdade    |
| **Resumo de Ata Automático** | Webhook (texto da ata colado no app) | LLM extrai decisões e tarefas → cria tarefas em `/api/tarefas` → notifica responsáveis        | Após uma reunião, a ata vira tarefas automaticamente (sujeito a aprovação humana) |
| **Alerta de Afastamento**    | Cron (diário 08:00)                  | Consulta presenças 60 dias → LLM identifica sumidos → envia aviso para conselheiros           | Acompanhamento pastoral proativo sem trabalho manual                              |
| **Convite Inteligente**      | Webhook (novo evento criado)         | LLM redige convite com tom escolhido → salva no evento → opcional envia WhatsApp              | Convite pronto em segundos, sem digitação manual                                  |
| **Aprovação de Despesa**     | Webhook (nova despesa pendente)      | LLM analisa categoria e valor → sugere aprovação/rejeição com base em regras → notifica líder | Fluxo financeiro mais rápido, com decisão humana final                            |

### 6.3 Configuração do n8n na VPS

Docker Compose sugerido (`deploy/n8n/docker-compose.yml`):

```yaml
version: '3.8'
services:
  n8n:
    image: n8nio/n8n
    container_name: n8n-eagles
    ports:
      - '127.0.0.1:5678:5678' # apenas acesso interno, sem porta pública
    environment:
      - N8N_HOST=localhost
      - N8N_PORT=5678
      - N8N_PROTOCOL=http
      - N8N_BASIC_AUTH_ACTIVE=true
      - N8N_BASIC_AUTH_USER=admin
      - N8N_BASIC_AUTH_PASSWORD=troque-esta-senha
      - N8N_ENCRYPTION_KEY=troque-por-uma-chave-longa-aleatoria
    volumes:
      - ./n8n-data:/home/node/.n8n
    restart: unless-stopped
    networks:
      - eagles-internal

networks:
  eagles-internal:
    driver: bridge
```

O n8n acessa a API do EaglesApp via `http://eagles-app:5173` (mesma rede Docker) ou pela URL pública interna, com o JWT do usuário passado no webhook.

---

## 7. Modelo Opensource via Ollama (Hugging Face)

O Ollama já é suportado nativamente pelo módulo de IA (`src/lib/server/ia/provedor.ts`). Basta configurar as variáveis de ambiente.

### 7.1 Modelos recomendados (Hugging Face → Ollama)

| Modelo        | Tamanho | Uso ideal                                         | RAM mínima | Desempenho                  |
| ------------- | ------- | ------------------------------------------------- | ---------- | --------------------------- |
| `qwen2.5:3b`  | ~1.9 GB | Chat rápido, redação de avisos, perguntas simples | 4 GB       | Excelente custo-benefício   |
| `llama3.2:3b` | ~2 GB   | Chat geral, resumo de ata, classificação          | 4 GB       | Muito rápido, bom português |
| `gemma3:4b`   | ~2.6 GB | Seguimento de instruções, RAG simples             | 6 GB       | Boa razão e instruções      |
| `qwen2.5:7b`  | ~4.4 GB | Análise financeira, divisão de grupos             | 8 GB       | Mais capaz, mais lento      |
| `llama3.1:8b` | ~4.7 GB | Agente com ferramentas (n8n)                      | 8 GB       | Melhor para agente n8n      |

**Recomendação para início:** `qwen2.5:3b` (leve, rápido, suficiente para 90% das perguntas da equipe).  
**Para o agente n8n:** `llama3.1:8b` ou `qwen2.5:7b` (melhor raciocínio para chamar ferramentas).

### 7.2 Deploy do Ollama na VPS

Docker Compose (`deploy/ollama/docker-compose.yml`):

```yaml
version: '3.8'
services:
  ollama:
    image: ollama/ollama:latest
    container_name: ollama-eagles
    ports:
      - '127.0.0.1:11434:11434' # apenas localhost, sem exposição pública
    volumes:
      - ./ollama-data:/root/.ollama
    deploy:
      resources:
        reservations:
          devices:
            - driver: nvidia
              count: 1
              capabilities: [gpu] # remover se não tiver GPU
    restart: unless-stopped
```

Depois de subir, baixar o modelo:

```bash
docker exec ollama-eagles ollama pull qwen2.5:3b
docker exec ollama-eagles ollama pull llama3.1:8b  # opcional, para agente n8n
```

### 7.3 Configuração do EaglesApp (`.env` ou Easypanel)

```env
IA_PROVEDOR=ollama
IA_BASE_URL=http://localhost:11434
IA_MODELO=qwen2.5:3b
IA_ESFORCO=medium
IA_TIMEOUT_MS=30000
```

Se quiser usar dois modelos (leve para chat, pesado para agente), o roteador pode ser implementado no backend escolhendo o modelo com base no tópico da pergunta.

---

## 8. Roadmap de Implementação em 4 Fases

### Fase 1 — Fundação Zero Cost e Popup (Dias 0–15)

**Objetivo:** Assistente flutuante funcionando em todas as telas, modelo local rodando na VPS, custo zero.

| Tarefa                                    | Detalhe                                                    | Responsável    |
| ----------------------------------------- | ---------------------------------------------------------- | -------------- |
| Criar componente `PopupAssistente.svelte` | FAB no canto inferior direito, painel de chat compacto     | Frontend       |
| Integrar popup na `Moldura.svelte`        | Aparece em todas as telas autenticadas                     | Frontend       |
| Subir Ollama na VPS                       | Docker Compose, rede interna, sem porta pública            | DevOps / Infra |
| Baixar modelo `qwen2.5:3b`                | Via `ollama pull`                                          | DevOps         |
| Configurar `IA_PROVEDOR=ollama`           | No `.env` / Easypanel                                      | DevOps         |
| Testar ponta a ponta                      | Perguntas simples: "qual o próximo PG?", "qual meu saldo?" | QA             |

**Entregável da Fase 1:** Popup IA acessível em qualquer tela, respondendo com modelo local, custo zero.

### Fase 2 — Agente n8n e Ferramentas (Dias 15–30)

**Objetivo:** O assistente pode consultar dados reais do app e disparar ações simples.

| Tarefa                                 | Detalhe                                                | Responsável          |
| -------------------------------------- | ------------------------------------------------------ | -------------------- |
| Subir n8n na VPS                       | Docker Compose, mesmo host/rede do Ollama              | DevOps               |
| Criar workflow "Agente de Atendimento" | Webhook → LLM → HTTP Request API Eagles → resposta     | Automação            |
| Conectar popup ao n8n                  | Rota alternativa quando se quer agente com ferramentas | Frontend + Automação |
| Criar workflow "Alerta de Afastamento" | Cron diário → presenças 60d → LLM → aviso conselheiros | Automação            |
| Testar ações simples                   | Consultar saldo, listar eventos próximos               | QA                   |

**Entregável da Fase 2:** Agente que consulta a API do EaglesApp e responde com dados reais, não apenas texto genérico.

### Fase 3 — Memória, RAG e Ações Assistidas (Dias 30–60)

**Objetivo:** O assistente conhece documentos da equipe e sugere ações que exigem aprovação humana.

| Tarefa                                   | Detalhe                                                             | Responsável  |
| ---------------------------------------- | ------------------------------------------------------------------- | ------------ |
| Ativar `pgvector` no PostgreSQL          | Extensão nativa, sem novo banco                                     | DevOps / DBA |
| Ingestão de documentos                   | Atas, estatuto, manuais → embeddings no pgvector                    | Conteúdo     |
| Criar workflow RAG                       | Pergunta → buscar chunks no pgvector → contexto para LLM → resposta | Automação    |
| Criar workflow "Resumo de Ata → Tarefas" | LLM extrai tarefas → `aiSuggestion` pendente → líder aprova         | Automação    |
| Persistir histórico de conversa          | Opcional, com consentimento LGPD                                    | Backend      |

**Entregável da Fase 3:** Assistente que conhece documentos da equipe e sugere tarefas a partir de atas (com aprovação humana).

### Fase 4 — Otimização e Escala (Dias 60–90)

**Objetivo:** Máximo desempenho, monitoramento, ajuste fino.

| Tarefa                        | Detalhe                                                         | Responsável  |
| ----------------------------- | --------------------------------------------------------------- | ------------ |
| Implementar roteador híbrido  | Perguntas simples → modelo leve; complexas → modelo maior       | Backend      |
| Cache de respostas frequentes | Reduzir chamadas ao LLM para perguntas repetidas                | Backend      |
| Monitor de desempenho         | Latência, tokens, taxa de erro, uso de RAM da VPS               | DevOps       |
| Ajuste de quantização         | Testar modelos quantizados (Q4_K_M, Q8_0) para melhor custo/RAM | DevOps       |
| Documentação do operador      | Como trocar modelo, como adicionar workflow n8n                 | Documentação |

**Entregável da Fase 4:** Sistema otimizado, monitorado e pronto para uso intensivo pela equipe.

---

## 9. Otimizações de Desempenho do Modelo

Para extrair o máximo de um modelo rodando localmente em hardware modesto, aplicar as seguintes otimizações:

### 9.1 Escolha do modelo e quantização

- **Comece com `qwen2.5:3b` quantizado (Q4_K_M)**: cabe em ~4 GB de RAM, responde rápido o suficiente para chat.
- **Se a VPS tiver 8 GB+ RAM**: usar `qwen2.5:7b` ou `llama3.1:8b` para o agente n8n (melhor raciocínio para chamar ferramentas).
- **Evite modelos grandes (70B)** numa VPS sem GPU dedicada: a latência será inaceitável para uso interativo.

### 9.2 Redução de tokens de entrada

O módulo já envia apenas o necessário (tópicos classificados, dados pseudonimizados). Reforçar:

- **Limite o histórico da conversa**: já existe `MAX_HISTORICO = 12` e `CORTE_ANTERIOR = 3000`. Manter esses limites no popup.
- **Não envie documentos inteiros**: use RAG com pgvector para enviar apenas chunks relevantes.
- **System prompt enxuto**: instruções curtas e diretas, sem texto de exemplo desnecessário.

### 9.3 Roteador híbrido (backlog)

Implementar no backend um roteador que escolha o modelo com base na complexidade:

```typescript
function escolherModelo(topicos: Topico[], tamanhoContexto: number): 'leve' | 'pesado' {
	const simples = ['agenda', 'frequencia', 'pessoas'];
	const complexo = ['financeiro', 'divisao_grupos', 'resumo_financeiro', 'atencao'];

	if (topicos.some((t) => complexo.includes(t)) || tamanhoContexto > 4000) {
		return 'pesado'; // qwen2.5:7b ou llama3.1:8b
	}
	return 'leve'; // qwen2.5:3b
}
```

### 9.4 Cache semântico simples

Perguntas como "qual é o próximo PG?" não precisam de LLM a cada vez. O sistema pode:

1. Verificar se a pergunta é idêntica (ou muito similar) a uma feita recentemente pelo mesmo usuário.
2. Se sim, retornar a resposta em cache (válida por, ex., 10 minutos).
3. Caso contrário, chamar o LLM normalmente.

Isso reduz drasticamente o uso da CPU da VPS para perguntas repetitivas.

### 9.5 Streaming de tokens

Se o Ollama estiver na mesma rede/local, habilitar streaming no frontend para que o usuário veja o texto sendo digitado em tempo real, melhorando a percepção de desempenho mesmo que o tempo total seja o mesmo.

---

## 10. Segurança, Privacidade e LGPD

O plano zero cost **não reduz** os padrões de segurança existentes. Pelo contrário, reforça-os.

### 10.1 Princípios mantidos

- **Dados nunca saem da VPS**: modelo local, nenhum dado enviado para APIs externas.
- **Pseudonimização obrigatória**: menores e adultos continuam como `[P1]`, `[P2]` no contexto enviado ao modelo.
- **RBAC por tópico**: a IA só acessa o que o usuário já tem permissão de ver nas telas.
- **Decisão humana obrigatória**: nenhuma ação administrativa (criar tarefa, mover grupo, aprovar despesa) acontece sem confirmação explícita via `aiSuggestion`.
- **Auditoria de uso**: `aiInteractionLog` continua registrando provedor, tópicos e tokens estimados (nunca o texto da conversa).

### 10.2 Cuidados específicos com o modelo local

- **O modelo não armazena memória permanente**: Ollama não "aprende" com as conversas do EaglesApp. Cada chamada é stateless.
- **Não incluir dados sensíveis no system prompt**: o system prompt deve ser genérico; os dados específicos vêm apenas do contexto da pergunta do usuário autorizado.
- **Logs do Ollama**: desabilitar ou anonimizar logs de requisição se contiverem dados do usuário.

### 10.3 LGPD e menores de idade

Conforme ADR 0003:

- Menores de 18 anos aparecem como código no contexto da IA.
- Nome de menor nunca vai ao modelo, mesmo com exceções de palavras bíblicas.
- Revogação de consentimento remove dados imediatamente (já implementado no motor).

---

## 11. Monitoramento e Métricas de Desempenho

Como não há serviço externo para alertar, o próprio EaglesApp deve monitorar a IA.

### 11.1 Métricas sugeridas

| Métrica                          | Como coletar                                           | Alvo                    |
| -------------------------------- | ------------------------------------------------------ | ----------------------- |
| Latência média de resposta       | `Date.now()` antes/depois da chamada ao Ollama         | < 3s para modelo leve   |
| Taxa de erro (falha no provedor) | Contar respostas `{ ok: false }` de `/api/ia/conversa` | < 5%                    |
| Tokens estimados por dia         | `aiInteractionLog.tokensEstimated`                     | Acompanhar tendência    |
| Uso de RAM da VPS (Ollama)       | `docker stats` ou métricas do Easypanel                | < 70% da RAM disponível |
| Uso de CPU da VPS                | Métricas do container Ollama                           | < 80% em pico           |
| Satisfação implícita             | Taxa de "Nova conversa" após resposta                  | Acompanhar              |

### 11.2 Alertas simples

- Se o Ollama estiver fora do ar → fallback automático para motor determinístico (já existe no `provedor.ts`).
- Se a latência ultrapassar 10s → logar aviso para revisão do modelo ou hardware.
- Se o uso de RAM ultrapassar 85% → notificar o Master para considerar modelo menor ou upgrade da VPS.

Esses alertas podem ser enviados pelo próprio n8n (workflow de monitoramento) ou por e-mail simples via Nodemailer (já usado pelo app).

---

## 12. Exemplos de Configuração Pronta

### 12.1 `.env` do EaglesApp (produção)

```env
# IA — Ollama local (Zero Cost)
IA_PROVEDOR=ollama
IA_BASE_URL=http://localhost:11434
IA_MODELO=qwen2.5:3b
IA_ESFORCO=medium
IA_TIMEOUT_MS=30000

# Segurança da sessão (já existentes)
SESSION_TTL_DAYS=30
MAX_LOGIN_ATTEMPTS=5

# Backup externo (já planejado no roadmap)
BACKUP_B2_KEY_ID=sua_chave
BACKUP_B2_KEY_SECRET=seu_segredo
BACKUP_DESTINO=b2://bucket/eagles-backup
```

### 12.2 Docker Compose unificado (Ollama + n8n)

```yaml
version: '3.8'
services:
  ollama:
    image: ollama/ollama:latest
    container_name: ollama-eagles
    ports:
      - '127.0.0.1:11434:11434'
    volumes:
      - ./ollama-data:/root/.ollama
    restart: unless-stopped
    networks:
      - eagles-internal

  n8n:
    image: n8nio/n8n
    container_name: n8n-eagles
    ports:
      - '127.0.0.1:5678:5678'
    environment:
      - N8N_HOST=localhost
      - N8N_PORT=5678
      - N8N_PROTOCOL=http
      - N8N_BASIC_AUTH_ACTIVE=true
      - N8N_BASIC_AUTH_USER=admin
      - N8N_BASIC_AUTH_PASSWORD=TROQUE_ISSO
      - N8N_ENCRYPTION_KEY=TROQUE_ISSO_POR_CHAVE_LONGA
    volumes:
      - ./n8n-data:/home/node/.n8n
    restart: unless-stopped
    networks:
      - eagles-internal

networks:
  eagles-internal:
    driver: bridge
```

Subir com:

```bash
docker compose -f deploy/ia/docker-compose.yml up -d
```

### 12.3 Payload do webhook (EaglesApp → n8n)

```json
{
	"evento": "pergunta_ia",
	"pessoaId": "uuid-da-pessoa",
	"teamId": "uuid-eagles",
	"pergunta": "Qual o saldo do caixa este mês?",
	"contexto": {
		"telaAtual": "/financeiro",
		"permissoes": ["finance.view_all", "ai.use_finance"],
		"timestamp": "2026-12-23T10:00:00-03:00"
	}
}
```

### 12.4 Resposta do n8n para o app

```json
{
	"resposta": "Nos últimos 90 dias, o caixa está positivo em R$ 3.450,00. Arrecadado: R$ 8.200,00 | Despesas: R$ 4.750,00.",
	"provedor": "ollama",
	"modelo": "qwen2.5:3b",
	"tokens": 145,
	"acaoExecutada": "consulta_financeiro"
}
```

---

## 13. Riscos e Mitigações

| Risco                                  | Probabilidade | Impacto                      | Mitigação                                                                                 |
| -------------------------------------- | ------------- | ---------------------------- | ----------------------------------------------------------------------------------------- |
| Ollama fica sem memória (OOM)          | Média         | Alta (assistente fora do ar) | Usar modelo menor (`qwen2.5:3b`), limitar contexto, monitorar RAM                         |
| Resposta incorreta do LLM (alucinação) | Média         | Média                        | Fallback para motor determinístico, decisões humanas obrigatórias, system prompt rigoroso |
| VPS fica lenta com Ollama + n8n + app  | Média         | Média                        | Separar containers, limitar CPU/RAM no Docker, usar modelo quantizado                     |
| Usuário envia dado sensível no chat    | Baixa         | Alta                         | Pseudonimização já existente, avisar no popup que dados de menores vão como código        |
| n8n exposto acidentalmente na internet | Baixa         | Alta                         | Ouvir apenas em `127.0.0.1`, não publicar porta, usar rede interna do Docker              |

---

## 14. Anexos

### Anexos A — Código completo do Popup Assistente

Ver seção 5 acima. O arquivo final deve ser criado em `src/lib/ui/PopupAssistente.svelte`.

### Anexo B — Exemplo de workflow n8n (JSON para importar)

Estrutura sugerida para importar no n8n:

1. Webhook (`n8n-nodes-base.webhook`) → path: `ia-eagles`
2. LLM Chat Ollama (`@n8n/n8n-nodes-langchain.lmChatOllama`) → modelo: `qwen2.5:3b`
3. Agente com ferramentas HTTP Request
4. HTTP Request (`n8n-nodes-base.httpRequest`) → consultar `https://api.eagles.local/api/inicio`
5. Responder Webhook (`n8n-nodes-base.respondToWebhook`)

### Anexo C — Comandos rápidos de deploy

```bash
# 1. Subir Ollama
docker compose -f deploy/ollama/docker-compose.yml up -d
docker exec ollama-eagles ollama pull qwen2.5:3b

# 2. Configurar no EaglesApp (Easypanel ou .env)
IA_PROVEDOR=ollama
IA_BASE_URL=http://localhost:11434
IA_MODELO=qwen2.5:3b

# 3. Subir n8n
docker compose -f deploy/n8n/docker-compose.yml up -d

# 4. Reiniciar API do EaglesApp para pegar novas variáveis
```

### Anexo D — Perguntas de validação (teste de aceitação)

- [ ] O FAB do assistente aparece em todas as telas autenticadas?
- [ ] O popup abre e fecha corretamente?
- [ ] Pergunta "qual é o próximo PG?" retorna resposta com dados reais?
- [ ] Pergunta "qual o meu saldo?" respeita RBAC (membro vê só o próprio)?
- [ ] Se o Ollama cair, o app responde com o motor determinístico sem quebrar?
- [ ] Menores aparecem como `[P1]` no contexto da IA?
- [ ] O n8n consegue consultar a API do EaglesApp com sucesso?

---

**Fim do documento.**

Este plano está pronto para execução imediata. Toda a infraestrutura necessária (VPS, PostgreSQL, Docker) já existe no projeto; basta adicionar Ollama e n8n, criar o componente popup e configurar as variáveis de ambiente. Custo operacional mensal: **R$ 0 adicional**.
