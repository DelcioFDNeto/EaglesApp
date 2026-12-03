<script lang="ts">
	import { onMount } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Interruptor from '$ui/Interruptor.svelte';
	import { api } from '$lib/api';
	import { toasts } from '$lib/toasts.svelte';
	import {
		CATALOGO_PROVEDORES_IA,
		CATALOGO_PROVEDORES_WHATSAPP,
		metadadoProvedorIa,
		metadadoProvedorWhatsapp,
		type ProvedorIa,
		type ProvedorWhatsapp
	} from '$shared/integracoes';

	/**
	 * Administração → Integrações (exclusivo do administrador do sistema / Master).
	 *
	 * Gerencia:
	 *   1. Provedores de IA (Gemini, OpenAI, Anthropic, Groq, OpenRouter, Ollama, OpenAI-compatível);
	 *   2. Conexão direta com WhatsApp (Evolution API, Meta Cloud API, UAZAPI, Webhook);
	 *   3. Chaves Web Push (VAPID) para alertas reais no navegador/PWA.
	 *
	 * Chaves e tokens são cifrados no servidor e nunca retornam em aberto.
	 */

	type GrupoEquipe = { id: string; name: string };
	type GrupoWppRemoto = { jid: string; nome: string; participantes?: number };
	type LogWpp = {
		id: string;
		provider: string;
		kind: string;
		targetMasked: string;
		status: string;
		errorMessage: string | null;
		createdAt: string;
	};

	let carregando = $state(true);
	let erroGeral = $state<string | undefined>(undefined);
	let gruposEquipe = $state<GrupoEquipe[]>([]);

	// --- IA ----------------------------------------------------------------
	let iaProvedor = $state<ProvedorIa>('deterministico');
	let iaModelo = $state('local');
	let iaBaseUrl = $state('');
	let iaApiKey = $state('');
	let iaLimparChave = $state(false);
	let iaTemChave = $state(false);
	let iaChaveMascarada = $state<string | null>(null);
	let iaOrigem = $state<'banco' | 'ambiente' | 'padrao'>('padrao');
	let iaAtivo = $state(false);
	let iaTimeoutMs = $state(30_000);
	let salvandoIa = $state(false);
	let testandoIa = $state(false);
	let carregandoModelosIa = $state(false);
	let modelosRemotosIa = $state<string[]>([]);
	let feedbackIa = $state<{ tom: 'sucesso' | 'erro' | 'info'; texto: string } | null>(null);

	const metaIa = $derived(metadadoProvedorIa(iaProvedor));

	// --- WhatsApp ----------------------------------------------------------
	let wppProvedor = $state<ProvedorWhatsapp>('desativado');
	let wppBaseUrl = $state('');
	let wppInstancia = $state('');
	let wppPhoneNumberId = $state('');
	let wppApiKey = $state('');
	let wppLimparChave = $state(false);
	let wppTemChave = $state(false);
	let wppChaveMascarada = $state<string | null>(null);
	let wppAtivo = $state(false);
	let wppGrupoGeralJid = $state('');
	let wppGruposSub = $state<Record<string, string>>({});
	let wppEnviarLembretes = $state(true);
	let wppEnviarAvisos = $state(true);
	let wppEnviarConvites = $state(true);
	let wppEnviarModelos = $state(true);

	let salvandoWpp = $state(false);
	let acaoWpp = $state<'status' | 'qr' | 'grupos' | 'teste' | null>(null);
	let feedbackWpp = $state<{ tom: 'sucesso' | 'erro' | 'info'; texto: string } | null>(null);
	let qrCodeBase64 = $state<string | null>(null);
	let pairingCode = $state<string | null>(null);
	let gruposWppRemotos = $state<GrupoWppRemoto[]>([]);
	let destinoTesteWpp = $state('');
	let logsWhatsapp = $state<LogWpp[]>([]);

	const metaWpp = $derived(metadadoProvedorWhatsapp(wppProvedor));

	// --- Web Push (VAPID) --------------------------------------------------
	let pushConfigurado = $state(false);
	let pushOrigem = $state<string | null>(null);
	let pushPublicKey = $state<string | null>(null);
	let pushSubject = $state('mailto:suporte@eagles.local');
	let pushTotalAssinaturas = $state(0);
	let gerandoVapid = $state(false);
	let salvandoPush = $state(false);
	let testandoPush = $state(false);
	let feedbackPush = $state<{ tom: 'sucesso' | 'erro' | 'info'; texto: string } | null>(null);

	const ROTULO_TIPO_WPP: Record<string, string> = {
		lembrete: 'Lembrete',
		aviso: 'Aviso',
		convite: 'Convite',
		link_senha: 'Nova senha',
		modelo: 'Modelo',
		teste: 'Teste'
	};

	onMount(() => {
		carregar();
	});

	function aplicarIa(ia: any) {
		if (!ia) return;
		iaProvedor = ia.provedor ?? 'deterministico';
		iaModelo = ia.modelo ?? metadadoProvedorIa(iaProvedor).modeloPadrao;
		iaBaseUrl = ia.baseUrl ?? '';
		iaTemChave = Boolean(ia.temChave);
		iaChaveMascarada = ia.chaveMascarada ?? null;
		iaOrigem = ia.origem ?? 'padrao';
		iaAtivo = Boolean(ia.ativo);
		iaTimeoutMs = Number(ia.timeoutMs ?? 30_000);
		iaApiKey = '';
		iaLimparChave = false;
	}

	function aplicarWhatsapp(w: any) {
		if (!w) return;
		wppProvedor = w.provedor ?? 'desativado';
		wppBaseUrl = w.baseUrl ?? '';
		wppInstancia = w.instancia ?? '';
		wppPhoneNumberId = w.phoneNumberId ?? '';
		wppTemChave = Boolean(w.temChave);
		wppChaveMascarada = w.chaveMascarada ?? null;
		wppAtivo = Boolean(w.ativo);
		wppGrupoGeralJid = w.grupoGeralJid ?? '';
		wppGruposSub = { ...(w.gruposPorSubgrupo ?? {}) };
		wppEnviarLembretes = w.enviarLembretes !== false;
		wppEnviarAvisos = w.enviarAvisos !== false;
		wppEnviarConvites = w.enviarConvitesESenha !== false;
		wppEnviarModelos = w.enviarModelos !== false;
		wppApiKey = '';
		wppLimparChave = false;
	}

	function aplicarPush(p: any) {
		if (!p) return;
		pushConfigurado = Boolean(p.configurado);
		pushOrigem = p.origem ?? null;
		pushPublicKey = p.publicKey ?? null;
		pushSubject = p.subject ?? 'mailto:suporte@eagles.local';
		pushTotalAssinaturas = Number(p.totalAssinaturas ?? 0);
	}

	async function carregar() {
		carregando = true;
		erroGeral = undefined;
		try {
			const res = await api.get('/api/admin/integracoes');
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erroGeral = d.erro ?? 'Não foi possível carregar as integrações do sistema.';
				return;
			}
			aplicarIa(d.ia);
			aplicarWhatsapp(d.whatsapp);
			aplicarPush(d.push);
			logsWhatsapp = d.logsWhatsapp ?? [];
			gruposEquipe = d.grupos ?? [];
		} catch (e: any) {
			erroGeral =
				e?.message === 'sem_conexao'
					? 'As integrações exigem conexão com a internet.'
					: 'Não foi possível carregar as integrações.';
		} finally {
			carregando = false;
		}
	}

	function aoTrocarProvedorIa(novo: ProvedorIa) {
		iaProvedor = novo;
		const meta = metadadoProvedorIa(novo);
		iaModelo = meta.modeloPadrao;
		iaBaseUrl = meta.exigeBaseUrl ? (meta.baseUrlPadrao ?? '') : '';
		iaApiKey = '';
		iaLimparChave = false;
		modelosRemotosIa = [];
		feedbackIa = null;
	}

	function payloadIa() {
		return {
			provedor: iaProvedor,
			modelo: iaModelo.trim() || metaIa.modeloPadrao,
			baseUrl: iaBaseUrl.trim() || null,
			apiKey: iaApiKey.trim() || undefined,
			limparChave: iaLimparChave || undefined,
			esforco: 'medium' as const,
			timeoutMs: Number(iaTimeoutMs) || 30_000
		};
	}

	async function salvarIa() {
		salvandoIa = true;
		feedbackIa = null;
		try {
			const res = await api.put('/api/admin/integracoes/ia', payloadIa());
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				aplicarIa(d.ia);
				const texto = d.mensagem ?? 'Configuração de IA salva.';
				feedbackIa = { tom: 'sucesso', texto };
				toasts.sucesso(texto);
			} else {
				feedbackIa = { tom: 'erro', texto: d.erro ?? 'Não foi possível salvar a IA.' };
			}
		} catch {
			feedbackIa = { tom: 'erro', texto: 'Sem conexão ao salvar a configuração de IA.' };
		} finally {
			salvandoIa = false;
		}
	}

	async function testarIa() {
		testandoIa = true;
		feedbackIa = null;
		try {
			const res = await api.post('/api/admin/integracoes/ia/testar', payloadIa());
			const d = await res.json().catch(() => ({}));
			if (res.ok && d.ok) {
				feedbackIa = {
					tom: 'sucesso',
					texto: `Conectado em ${d.latenciaMs} ms (${d.modelo}): “${d.resposta ?? 'OK'}”`
				};
			} else {
				feedbackIa = {
					tom: 'erro',
					texto: d.erro ?? 'Falha ao conectar com o provedor de IA.'
				};
			}
		} catch {
			feedbackIa = { tom: 'erro', texto: 'Erro de rede ao testar o provedor de IA.' };
		} finally {
			testandoIa = false;
		}
	}

	async function carregarModelosIa() {
		carregandoModelosIa = true;
		feedbackIa = null;
		try {
			const res = await api.post('/api/admin/integracoes/ia/modelos', payloadIa());
			const d = await res.json().catch(() => ({}));
			if (res.ok && d.ok) {
				const lista: string[] = Array.isArray(d.modelos) ? d.modelos : [];
				modelosRemotosIa = lista;
				if (lista.length === 0) {
					feedbackIa = {
						tom: 'info',
						texto: 'A conta respondeu, mas não retornou modelos de texto ativos.'
					};
				} else {
					if (!lista.includes(iaModelo)) {
						iaModelo = lista[0]!;
					}
					feedbackIa = {
						tom: 'sucesso',
						texto: `${lista.length} ${lista.length === 1 ? 'modelo disponível' : 'modelos disponíveis'} nesta conta. Selecione abaixo e clique em Testar conexão.`
					};
				}
			} else {
				feedbackIa = {
					tom: 'erro',
					texto: d.erro ?? 'Não foi possível listar os modelos deste provedor.'
				};
			}
		} catch {
			feedbackIa = { tom: 'erro', texto: 'Erro de rede ao consultar modelos do provedor.' };
		} finally {
			carregandoModelosIa = false;
		}
	}

	function payloadWhatsapp() {
		const mapaLimpo: Record<string, string> = {};
		for (const [k, v] of Object.entries(wppGruposSub)) {
			if (v && v.trim()) mapaLimpo[k] = v.trim();
		}
		return {
			provedor: wppProvedor,
			baseUrl: wppBaseUrl.trim() || null,
			instancia: wppInstancia.trim() || null,
			phoneNumberId: wppPhoneNumberId.trim() || null,
			apiKey: wppApiKey.trim() || undefined,
			limparChave: wppLimparChave || undefined,
			grupoGeralJid: wppGrupoGeralJid.trim() || null,
			gruposPorSubgrupo: mapaLimpo,
			enviarLembretes: wppEnviarLembretes,
			enviarAvisos: wppEnviarAvisos,
			enviarConvitesESenha: wppEnviarConvites,
			enviarModelos: wppEnviarModelos
		};
	}

	async function salvarWhatsapp() {
		salvandoWpp = true;
		feedbackWpp = null;
		try {
			const res = await api.put('/api/admin/integracoes/whatsapp', payloadWhatsapp());
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				aplicarWhatsapp(d.whatsapp);
				const texto = d.mensagem ?? 'Configuração do WhatsApp salva.';
				feedbackWpp = { tom: 'sucesso', texto };
				toasts.sucesso(texto);
			} else {
				feedbackWpp = { tom: 'erro', texto: d.erro ?? 'Não foi possível salvar o WhatsApp.' };
			}
		} catch {
			feedbackWpp = { tom: 'erro', texto: 'Sem conexão ao salvar a configuração do WhatsApp.' };
		} finally {
			salvandoWpp = false;
		}
	}

	async function executarAcaoWhatsapp(acao: 'status' | 'qr' | 'grupos' | 'teste') {
		acaoWpp = acao;
		feedbackWpp = null;
		if (acao === 'qr') {
			qrCodeBase64 = null;
			pairingCode = null;
		}
		try {
			const body =
				acao === 'teste'
					? {
							acao: 'enviar_teste',
							destino: destinoTesteWpp.trim(),
							config: payloadWhatsapp()
						}
					: { acao, config: payloadWhatsapp() };
			const res = await api.post('/api/admin/integracoes/whatsapp/testar', body);
			const d = await res.json().catch(() => ({}));

			if (acao === 'status') {
				feedbackWpp = {
					tom: d.conectado ? 'sucesso' : d.ok ? 'info' : 'erro',
					texto: d.detalhe ?? d.erro ?? 'Não foi possível verificar o status.'
				};
			} else if (acao === 'qr') {
				if (res.ok && d.ok) {
					qrCodeBase64 = d.qrBase64 ?? null;
					pairingCode = d.pairingCode ?? null;
					feedbackWpp = {
						tom: 'info',
						texto:
							'Escaneie o QR Code no WhatsApp (Aparelhos conectados) e depois clique em Verificar conexão.'
					};
				} else {
					feedbackWpp = { tom: 'erro', texto: d.erro ?? 'Não foi possível obter o QR Code.' };
				}
			} else if (acao === 'grupos') {
				if (res.ok && d.ok) {
					gruposWppRemotos = d.grupos ?? [];
					feedbackWpp = {
						tom: 'sucesso',
						texto:
							gruposWppRemotos.length === 0
								? 'Nenhum grupo encontrado nesta instância do WhatsApp.'
								: `${gruposWppRemotos.length} ${gruposWppRemotos.length === 1 ? 'grupo carregado' : 'grupos carregados'}. Selecione abaixo e salve.`
					};
				} else {
					feedbackWpp = { tom: 'erro', texto: d.erro ?? 'Não foi possível listar grupos.' };
				}
			} else {
				if (res.ok && d.ok) {
					const texto = d.mensagem ?? 'Mensagem de teste enviada.';
					feedbackWpp = { tom: 'sucesso', texto };
					toasts.sucesso(texto);
					await carregar();
				} else {
					feedbackWpp = { tom: 'erro', texto: d.erro ?? 'Falha ao enviar mensagem de teste.' };
				}
			}
		} catch {
			feedbackWpp = { tom: 'erro', texto: 'Erro de rede ao falar com o servidor WhatsApp.' };
		} finally {
			acaoWpp = null;
		}
	}

	async function gerarChavesPush() {
		gerandoVapid = true;
		feedbackPush = null;
		try {
			const res = await api.post('/api/admin/integracoes/push', {
				acao: 'gerar',
				subject: pushSubject.trim() || undefined
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				aplicarPush(d.push);
				const texto = d.mensagem ?? 'Chaves VAPID geradas.';
				feedbackPush = { tom: 'sucesso', texto };
				toasts.sucesso(texto);
			} else {
				feedbackPush = { tom: 'erro', texto: d.erro ?? 'Não foi possível gerar as chaves VAPID.' };
			}
		} catch {
			feedbackPush = { tom: 'erro', texto: 'Sem conexão ao gerar chaves VAPID.' };
		} finally {
			gerandoVapid = false;
		}
	}

	async function salvarSubjectPush() {
		salvandoPush = true;
		feedbackPush = null;
		try {
			const res = await api.post('/api/admin/integracoes/push', {
				acao: 'salvar',
				subject: pushSubject.trim()
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				aplicarPush(d.push);
				const texto = d.mensagem ?? 'Identificador Web Push salvo.';
				feedbackPush = { tom: 'sucesso', texto };
				toasts.sucesso(texto);
			} else {
				feedbackPush = { tom: 'erro', texto: d.erro ?? 'Não foi possível salvar.' };
			}
		} catch {
			feedbackPush = { tom: 'erro', texto: 'Sem conexão ao salvar.' };
		} finally {
			salvandoPush = false;
		}
	}

	async function testarPushNesteAparelho() {
		testandoPush = true;
		feedbackPush = null;
		try {
			const res = await api.put('/api/notificacoes/push', {});
			const d = await res.json().catch(() => ({}));
			if (res.ok && d.ok) {
				const texto = d.mensagem ?? 'Push de teste enviado.';
				feedbackPush = { tom: 'sucesso', texto };
				toasts.sucesso(texto);
			} else {
				feedbackPush = { tom: 'erro', texto: d.erro ?? 'Não foi possível enviar push de teste.' };
			}
		} catch {
			feedbackPush = { tom: 'erro', texto: 'Sem conexão ao testar Web Push.' };
		} finally {
			testandoPush = false;
		}
	}

	function formatarDataCurta(iso: string) {
		return new Date(iso).toLocaleDateString('pt-BR', {
			day: '2-digit',
			month: '2-digit',
			hour: '2-digit',
			minute: '2-digit'
		});
	}
</script>

<section class="integracoes" aria-label="Integrações do sistema">
	<Aviso tom="info">
		Área exclusiva do <strong>administrador do sistema (Master)</strong>. Chaves de API, tokens do
		WhatsApp e chaves privadas VAPID ficam criptografados no banco e nunca são exibidos para outros
		usuários.
	</Aviso>

	{#if carregando}
		<Esqueleto variante="blocos" linhas={3} rotulo="Carregando integrações" />
	{:else if erroGeral}
		<Aviso tom="erro">{erroGeral}</Aviso>
		<Botao variante="secundario" onclick={carregar}>Tentar novamente</Botao>
	{:else}
		<!-- 1. PROVEDORES DE IA -->
		<article class="bloco" aria-labelledby="sec-ia">
			<div class="bloco-topo">
				<div>
					<h2 id="sec-ia">Provedores de Inteligência Artificial</h2>
					<p class="desc">
						Escolha qual modelo alimenta as perguntas, redação de avisos e resumo de atas do
						Assistente. Se o provedor ficar indisponível, o motor local responde automaticamente.
					</p>
				</div>
				<span class="chip" class:chip-ativo={iaAtivo}>
					{iaAtivo ? metaIa.rotulo : 'Motor local'}
				</span>
			</div>

			<form
				class="form-bloco"
				onsubmit={(e) => {
					e.preventDefault();
					salvarIa();
				}}
			>
				<div class="campo-select">
					<label for="ia-provedor">Provedor de IA</label>
					<select
						id="ia-provedor"
						value={iaProvedor}
						onchange={(e) => aoTrocarProvedorIa(e.currentTarget.value as ProvedorIa)}
					>
						{#each CATALOGO_PROVEDORES_IA as p (p.id)}
							<option value={p.id}>{p.rotulo}</option>
						{/each}
					</select>
					<p class="ajuda">{metaIa.descricao}</p>
				</div>

				{#if iaProvedor !== 'deterministico'}
					<Campo
						id="ia-api-key"
						rotulo={metaIa.exigeChave ? 'Chave de API (API Key)' : 'Chave / Token (opcional)'}
						tipo="password"
						autocomplete="new-password"
						bind:valor={iaApiKey}
						placeholder={iaTemChave
							? `Chave salva (${iaChaveMascarada ?? '••••'}) — deixe em branco para manter`
							: metaIa.placeholderChave}
						ajuda={iaTemChave
							? `Chave atual protegida (${iaChaveMascarada ?? '••••'}). Origem: ${iaOrigem === 'banco' ? 'salva no banco' : 'variável de ambiente'}.`
							: 'Nunca exibida após salvar.'}
					/>

					{#if iaTemChave && !metaIa.exigeChave}
						<label class="check-linha">
							<input type="checkbox" bind:checked={iaLimparChave} />
							<span>Remover chave salva</span>
						</label>
					{/if}

					{#if metaIa.exigeBaseUrl}
						<Campo
							id="ia-base-url"
							rotulo="URL do servidor"
							autocomplete="off"
							bind:valor={iaBaseUrl}
							placeholder={metaIa.baseUrlPadrao || 'https://api.exemplo.com/v1'}
							obrigatorio
							ajuda={iaProvedor === 'ollama'
								? 'Na mesma VPS/Easypanel, use o serviço interno (ex.: http://ollama:11434) ou URL HTTPS com proxy.'
								: undefined}
						/>
					{/if}

					<div class="linha-teste">
						<Campo
							id="ia-modelo"
							rotulo="Modelo"
							autocomplete="off"
							bind:valor={iaModelo}
							placeholder={metaIa.modeloPadrao}
							obrigatorio
						/>
						<Botao
							variante="secundario"
							onclick={carregarModelosIa}
							carregando={carregandoModelosIa}
						>
							Carregar modelos da conta
						</Botao>
					</div>

					{#if modelosRemotosIa.length > 0}
						<div class="campo-select">
							<label for="ia-modelo-remoto"
								>Modelos liberados nesta chave ({modelosRemotosIa.length})</label
							>
							<select id="ia-modelo-remoto" bind:value={iaModelo}>
								{#each modelosRemotosIa as m (m)}
									<option value={m}>{m}</option>
								{/each}
							</select>
						</div>
					{:else if metaIa.modelosSugeridos.length > 0}
						<div class="sugestoes" role="group" aria-label="Modelos sugeridos">
							{#each metaIa.modelosSugeridos as sugestao (sugestao)}
								<button
									type="button"
									class="pill"
									class:pill-ativa={iaModelo === sugestao}
									onclick={() => (iaModelo = sugestao)}
								>
									{sugestao}
								</button>
							{/each}
						</div>
					{/if}

					{#if !metaIa.exigeBaseUrl && metaIa.permiteBaseUrlPersonalizada}
						<details class="avancado" open={Boolean(iaBaseUrl.trim())}>
							<summary>URL base personalizada (opcional — usa o endpoint oficial se vazio)</summary>
							<div class="avancado-corpo">
								<Campo
									id="ia-base-url"
									rotulo="URL base personalizada"
									autocomplete="off"
									bind:valor={iaBaseUrl}
									placeholder={metaIa.baseUrlPadrao || 'https://api.exemplo.com/v1'}
									ajuda={`Padrão oficial: ${metaIa.baseUrlPadrao ?? '—'}. Deixe em branco salvo se usar proxy.`}
								/>
							</div>
						</details>
					{/if}

					<div class="campo-select">
						<label for="ia-timeout">Tempo limite de resposta</label>
						<select id="ia-timeout" bind:value={iaTimeoutMs}>
							<option value={15000}>15 segundos</option>
							<option value={30000}>30 segundos (padrão)</option>
							<option value={60000}>60 segundos (modelos locais / raciocínio)</option>
							<option value={90000}>90 segundos</option>
						</select>
					</div>
				{/if}

				{#if feedbackIa}
					<Aviso tom={feedbackIa.tom}>{feedbackIa.texto}</Aviso>
				{/if}

				<div class="acoes">
					<Botao tipo="submit" carregando={salvandoIa}>Salvar provedor de IA</Botao>
					{#if iaProvedor !== 'deterministico'}
						<Botao variante="secundario" onclick={testarIa} carregando={testandoIa}>
							Testar conexão
						</Botao>
					{/if}
				</div>
			</form>
		</article>

		<!-- 2. CONEXÃO DIRETA COM WHATSAPP -->
		<article class="bloco" aria-labelledby="sec-wpp">
			<div class="bloco-topo">
				<div>
					<h2 id="sec-wpp">Conexão direta com WhatsApp</h2>
					<p class="desc">
						Envia lembretes automáticos, avisos da equipe, convites, links de nova senha e modelos
						diretamente pelo servidor — mantendo o fallback para links <code>wa.me</code> se estiver offline.
					</p>
				</div>
				<span class="chip" class:chip-ativo={wppAtivo}>
					{wppAtivo ? metaWpp.rotulo : 'Somente wa.me'}
				</span>
			</div>

			<form
				class="form-bloco"
				onsubmit={(e) => {
					e.preventDefault();
					salvarWhatsapp();
				}}
			>
				<div class="campo-select">
					<label for="wpp-provedor">Motor do WhatsApp</label>
					<select
						id="wpp-provedor"
						bind:value={wppProvedor}
						onchange={() => {
							feedbackWpp = null;
							qrCodeBase64 = null;
							pairingCode = null;
						}}
					>
						{#each CATALOGO_PROVEDORES_WHATSAPP as p (p.id)}
							<option value={p.id}>{p.rotulo}</option>
						{/each}
					</select>
					<p class="ajuda">{metaWpp.descricao}</p>
				</div>

				{#if wppProvedor !== 'desativado'}
					{#if wppProvedor === 'evolution' || wppProvedor === 'uazapi' || wppProvedor === 'webhook'}
						<Campo
							id="wpp-url"
							rotulo={wppProvedor === 'webhook' ? 'URL do Webhook (POST JSON)' : 'URL do servidor'}
							bind:valor={wppBaseUrl}
							placeholder={wppProvedor === 'evolution'
								? 'https://evolution.seudominio.com ou http://evolution:8080'
								: wppProvedor === 'uazapi'
									? 'https://sua-instancia.uazapi.com'
									: 'https://n8n.seudominio.com/webhook/eagles-whatsapp'}
							obrigatorio
						/>
					{/if}

					{#if wppProvedor === 'evolution'}
						<Campo
							id="wpp-instancia"
							rotulo="Nome da instância"
							bind:valor={wppInstancia}
							placeholder="Ex.: eagles"
							obrigatorio
						/>
					{/if}

					{#if wppProvedor === 'meta_cloud'}
						<Campo
							id="wpp-phone-id"
							rotulo="Phone Number ID (Meta Business)"
							bind:valor={wppPhoneNumberId}
							placeholder="Ex.: 123456789012345"
							obrigatorio
						/>
					{/if}

					<Campo
						id="wpp-api-key"
						rotulo={wppProvedor === 'meta_cloud'
							? 'Token de acesso permanente (Bearer)'
							: wppProvedor === 'webhook'
								? 'Bearer Token (opcional)'
								: 'API Key / Token da instância'}
						tipo="password"
						autocomplete="new-password"
						bind:valor={wppApiKey}
						placeholder={wppTemChave
							? `Credencial salva (${wppChaveMascarada ?? '••••'}) — deixe em branco para manter`
							: 'Cole a chave ou token'}
						ajuda={wppTemChave
							? `Credencial atual protegida (${wppChaveMascarada ?? '••••'}).`
							: undefined}
					/>

					{#if wppTemChave && wppProvedor === 'webhook'}
						<label class="check-linha">
							<input type="checkbox" bind:checked={wppLimparChave} />
							<span>Remover token salvo</span>
						</label>
					{/if}

					<!-- Diagnóstico / QR Code / Grupos -->
					<div class="acoes">
						<Botao
							variante="secundario"
							onclick={() => executarAcaoWhatsapp('status')}
							carregando={acaoWpp === 'status'}
						>
							Verificar conexão
						</Botao>
						{#if metaWpp.suportaQrCode}
							<Botao
								variante="secundario"
								onclick={() => executarAcaoWhatsapp('qr')}
								carregando={acaoWpp === 'qr'}
							>
								Gerar QR Code
							</Botao>
						{/if}
						{#if metaWpp.suportaGrupos && (wppProvedor === 'evolution' || wppProvedor === 'uazapi')}
							<Botao
								variante="secundario"
								onclick={() => executarAcaoWhatsapp('grupos')}
								carregando={acaoWpp === 'grupos'}
							>
								Carregar grupos do WhatsApp
							</Botao>
						{/if}
					</div>

					{#if qrCodeBase64 || pairingCode}
						<div class="qr-box">
							{#if qrCodeBase64}
								<img src={qrCodeBase64} alt="QR Code para conectar o WhatsApp" class="qr-img" />
							{/if}
							{#if pairingCode}
								<p class="ajuda">
									Código de pareamento: <strong><code>{pairingCode}</code></strong>
								</p>
							{/if}
						</div>
					{/if}

					<!-- Mapeamento de grupos (quando suportado) -->
					{#if metaWpp.suportaGrupos}
						<fieldset class="subpainel">
							<legend>Grupos do WhatsApp para avisos e modelos</legend>
							{#if gruposWppRemotos.length > 0}
								<div class="campo-select">
									<label for="wpp-grupo-geral-sel">Grupo geral dos Eagles</label>
									<select id="wpp-grupo-geral-sel" bind:value={wppGrupoGeralJid}>
										<option value="">Nenhum (enviar individualmente)</option>
										{#each gruposWppRemotos as gr (gr.jid)}
											<option value={gr.jid}>{gr.nome}</option>
										{/each}
									</select>
								</div>
							{:else}
								<Campo
									id="wpp-grupo-geral"
									rotulo="Grupo geral dos Eagles (JID @g.us — opcional)"
									bind:valor={wppGrupoGeralJid}
									placeholder="Ex.: 120363012345678901@g.us"
									ajuda="Clique em “Carregar grupos do WhatsApp” para escolher pelo nome."
								/>
							{/if}

							{#if gruposEquipe.length > 0}
								<div class="grade-grupos">
									{#each gruposEquipe as ge (ge.id)}
										{#if gruposWppRemotos.length > 0}
											<div class="campo-select">
												<label for="wpp-sub-{ge.id}">Subgrupo {ge.name}</label>
												<select
													id="wpp-sub-{ge.id}"
													value={wppGruposSub[ge.id] ?? ''}
													onchange={(e) => {
														wppGruposSub = { ...wppGruposSub, [ge.id]: e.currentTarget.value };
													}}
												>
													<option value="">Sem grupo vinculado</option>
													{#each gruposWppRemotos as gr (gr.jid)}
														<option value={gr.jid}>{gr.nome}</option>
													{/each}
												</select>
											</div>
										{:else}
											<Campo
												id="wpp-sub-{ge.id}"
												rotulo={`Grupo WhatsApp — ${ge.name}`}
												valor={wppGruposSub[ge.id] ?? ''}
												placeholder="Opcional (...@g.us)"
												oninput={(e: Event) => {
													const alvo = e.currentTarget as HTMLInputElement;
													wppGruposSub = { ...wppGruposSub, [ge.id]: alvo.value };
												}}
											/>
										{/if}
									{/each}
								</div>
							{/if}
						</fieldset>
					{/if}

					<!-- O que enviar automaticamente -->
					<fieldset class="subpainel">
						<legend>Canais habilitados no WhatsApp</legend>
						<div class="linha-toggle">
							<div>
								<strong>Lembretes automáticos</strong>
								<p class="ajuda">
									Encontros, RSVP, escalas e tarefas (respeita horário de silêncio, preferência
									individual e LGPD).
								</p>
							</div>
							<Interruptor
								ligado={wppEnviarLembretes}
								rotuloAria="Ativar lembretes automáticos no WhatsApp"
								onclick={() => (wppEnviarLembretes = !wppEnviarLembretes)}
							/>
						</div>
						<div class="linha-toggle">
							<div>
								<strong>Avisos da equipe</strong>
								<p class="ajuda">
									Permite disparar avisos publicados para o grupo do WhatsApp ou público elegível.
								</p>
							</div>
							<Interruptor
								ligado={wppEnviarAvisos}
								rotuloAria="Ativar envio de avisos no WhatsApp"
								onclick={() => (wppEnviarAvisos = !wppEnviarAvisos)}
							/>
						</div>
						<div class="linha-toggle">
							<div>
								<strong>Convites e links de nova senha</strong>
								<p class="ajuda">
									Permite enviar links de acesso diretamente pela tela de Pessoas e Contas.
								</p>
							</div>
							<Interruptor
								ligado={wppEnviarConvites}
								rotuloAria="Ativar envio direto de convites e links de senha"
								onclick={() => (wppEnviarConvites = !wppEnviarConvites)}
							/>
						</div>
						<div class="linha-toggle">
							<div>
								<strong>Modelos e WhatsApp</strong>
								<p class="ajuda">
									Permite disparar textos montados na aba Modelos direto para grupos ou pessoas.
								</p>
							</div>
							<Interruptor
								ligado={wppEnviarModelos}
								rotuloAria="Ativar envio direto pela aba Modelos"
								onclick={() => (wppEnviarModelos = !wppEnviarModelos)}
							/>
						</div>
					</fieldset>

					<!-- Teste de envio real -->
					<div class="subpainel">
						<strong>Enviar mensagem de teste</strong>
						<div class="linha-teste">
							<Campo
								id="wpp-destino-teste"
								rotulo="Número (DDD + telefone) ou JID do grupo"
								bind:valor={destinoTesteWpp}
								placeholder="Ex.: (91) 98492-8535"
							/>
							<Botao
								variante="secundario"
								onclick={() => executarAcaoWhatsapp('teste')}
								carregando={acaoWpp === 'teste'}
								desabilitado={destinoTesteWpp.trim().length < 8}
							>
								Enviar teste
							</Botao>
						</div>
					</div>
				{/if}

				{#if feedbackWpp}
					<Aviso tom={feedbackWpp.tom}>{feedbackWpp.texto}</Aviso>
				{/if}

				<div class="acoes">
					<Botao tipo="submit" carregando={salvandoWpp}>Salvar WhatsApp</Botao>
				</div>
			</form>

			{#if logsWhatsapp.length > 0}
				<div class="logs-box">
					<h3>Últimos envios pelo WhatsApp</h3>
					<ul class="logs-lista">
						{#each logsWhatsapp.slice(0, 8) as log (log.id)}
							<li class="log-item">
								<span
									class="chip"
									class:chip-ativo={log.status === 'enviado'}
									class:chip-erro={log.status === 'erro'}
								>
									{log.status === 'enviado'
										? 'Enviado'
										: log.status === 'erro'
											? 'Erro'
											: 'Ignorado'}
								</span>
								<span>
									<strong>{ROTULO_TIPO_WPP[log.kind] ?? log.kind}</strong> · {log.targetMasked}
									{#if log.errorMessage}
										<small class="log-erro"> — {log.errorMessage}</small>
									{/if}
								</span>
								<time class="log-data">{formatarDataCurta(log.createdAt)}</time>
							</li>
						{/each}
					</ul>
				</div>
			{/if}
		</article>

		<!-- 3. WEB PUSH (VAPID) -->
		<article class="bloco" aria-labelledby="sec-push">
			<div class="bloco-topo">
				<div>
					<h2 id="sec-push">Alertas Web Push (VAPID)</h2>
					<p class="desc">
						Permite entregar notificações em segundo plano no celular e no computador mesmo com o
						app fechado.
					</p>
				</div>
				<span class="chip" class:chip-ativo={pushConfigurado}>
					{pushConfigurado ? 'Configurado' : 'Pendente'}
				</span>
			</div>

			<p class="ajuda">
				Aparelhos inscritos na equipe: <strong>{pushTotalAssinaturas}</strong>
				{#if pushOrigem}
					· Origem das chaves: <strong
						>{pushOrigem === 'banco' ? 'banco (criptografado)' : 'variável de ambiente'}</strong
					>
				{/if}
			</p>

			<Campo
				id="push-subject"
				rotulo="Identificador de contato VAPID"
				bind:valor={pushSubject}
				placeholder="mailto:suporte@eagles.local"
				ajuda="Exigido pelos servidores de push dos navegadores (mailto:... ou https://...)."
			/>

			{#if pushPublicKey}
				<div class="chave-pub">
					<span class="ajuda">Chave pública ativa:</span>
					<code>{pushPublicKey}</code>
				</div>
			{/if}

			{#if feedbackPush}
				<Aviso tom={feedbackPush.tom}>{feedbackPush.texto}</Aviso>
			{/if}

			<div class="acoes">
				<Botao onclick={gerarChavesPush} carregando={gerandoVapid}>
					{pushConfigurado ? 'Regerar chaves VAPID' : 'Gerar chaves VAPID agora'}
				</Botao>
				{#if pushConfigurado}
					<Botao variante="secundario" onclick={salvarSubjectPush} carregando={salvandoPush}>
						Salvar identificador
					</Botao>
					<Botao variante="secundario" onclick={testarPushNesteAparelho} carregando={testandoPush}>
						Testar push neste aparelho
					</Botao>
				{/if}
			</div>
		</article>
	{/if}
</section>

<style>
	.integracoes {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.bloco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
	}

	.bloco-topo {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--esp-3);
	}

	.bloco-topo > div {
		flex: 1 1 260px;
	}

	.bloco-topo h2 {
		font-size: var(--texto-lg);
		margin-bottom: var(--esp-1);
	}

	.desc,
	.ajuda {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		line-height: 1.45;
	}

	.form-bloco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.campo-select {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.campo-select label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto);
	}

	.campo-select select {
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font-size: 16px;
		font-family: inherit;
	}

	.sugestoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.pill {
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio-cheio);
		background: var(--cor-fundo);
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
		font-weight: 600;
		cursor: pointer;
		transition:
			border-color var(--transicao),
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.pill:active {
		transform: scale(0.97);
	}

	.pill-ativa {
		border-color: var(--cor-marca);
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
	}

	@media (hover: hover) and (pointer: fine) {
		.pill:hover {
			border-color: var(--cor-marca);
			color: var(--cor-texto);
		}
	}

	.check-linha {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
		cursor: pointer;
	}

	.subpainel {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie-2);
	}

	.avancado {
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie-2);
		padding: var(--esp-2) var(--esp-3);
	}

	.avancado summary {
		min-height: var(--toque-min);
		display: flex;
		align-items: center;
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
		cursor: pointer;
	}

	.avancado-corpo {
		padding-top: var(--esp-2);
	}

	.subpainel legend {
		padding: 0 var(--esp-1);
		font-size: var(--texto-sm);
		font-weight: 700;
		color: var(--cor-texto);
	}

	.grade-grupos {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
		gap: var(--esp-3);
	}

	.linha-toggle {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
	}

	.linha-toggle + .linha-toggle {
		padding-top: var(--esp-2);
		border-top: 1px solid var(--cor-linha);
	}

	.linha-teste {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--esp-2);
	}

	.linha-teste > :global(:first-child) {
		flex: 1 1 220px;
	}

	.qr-box {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--esp-2);
		padding: var(--esp-4);
		border: 1px dashed var(--cor-linha-forte);
		border-radius: var(--raio);
		background: var(--cor-superficie-2);
	}

	.qr-img {
		width: 220px;
		height: 220px;
		border-radius: var(--raio);
		background: #fff;
		padding: 8px;
	}

	.acoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.chip {
		display: inline-flex;
		align-items: center;
		padding: 3px 10px;
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-3);
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
		font-weight: 700;
		white-space: nowrap;
	}

	.chip-ativo {
		background: var(--cor-sucesso-suave);
		color: var(--cor-sucesso);
	}

	.chip-erro {
		background: var(--cor-erro-suave);
		color: var(--cor-erro);
	}

	.chave-pub {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: var(--esp-2) var(--esp-3);
		border-radius: var(--raio);
		background: var(--cor-superficie-2);
		overflow-x: auto;
	}

	.chave-pub code {
		font-size: var(--texto-xs);
		word-break: break-all;
	}

	.logs-box {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	.logs-box h3 {
		font-size: var(--texto-base);
	}

	.logs-lista {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.log-item {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
		padding: var(--esp-2);
		border-radius: var(--raio);
		background: var(--cor-superficie-2);
	}

	.log-erro {
		color: var(--cor-erro);
	}

	.log-data {
		margin-left: auto;
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	@media (prefers-reduced-motion: reduce) {
		.pill:active {
			transform: none;
		}
	}
</style>
