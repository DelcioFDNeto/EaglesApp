<script lang="ts">
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Gaveta from '$ui/Gaveta.svelte';
	import Interruptor from '$ui/Interruptor.svelte';
	import { api } from '$lib/api';
	import { toasts } from '$lib/toasts.svelte';
	import { CATALOGO_PROVEDORES_IA, metadadoProvedorIa, type ProvedorIa } from '$shared/integracoes';

	/**
	 * Configurar IA (só o Master): liga o Assistente, escolhe o provedor e
	 * testa a conexão. Usa as rotas de sempre de Integrações e das chaves.
	 * A chave de API nunca volta em aberto: só a versão mascarada.
	 */
	let { aberta = $bindable(false), onmudou }: { aberta: boolean; onmudou: () => void } = $props();

	let carregando = $state(true);
	let erroCarga = $state<string | undefined>();
	let ligado = $state(false);
	let alternando = $state(false);

	let provedor = $state<ProvedorIa>('deterministico');
	let modelo = $state('local');
	let baseUrl = $state('');
	let apiKey = $state('');
	let limparChave = $state(false);
	let temChave = $state(false);
	let chaveMascarada = $state<string | null>(null);
	let origem = $state<'banco' | 'ambiente' | 'padrao'>('padrao');
	let esforco = $state<'low' | 'medium' | 'high'>('medium');
	let timeoutMs = $state(30_000);
	let modelosRemotos = $state<string[]>([]);
	let salvando = $state(false);
	let testando = $state(false);
	let buscandoModelos = $state(false);
	let retorno = $state<{ tom: 'sucesso' | 'erro' | 'info'; texto: string } | null>(null);

	const meta = $derived(metadadoProvedorIa(provedor));
	const externo = $derived(provedor !== 'deterministico');

	$effect(() => {
		if (aberta) void carregar();
	});

	function aplicar(ia: any) {
		if (!ia) return;
		provedor = ia.provedor ?? 'deterministico';
		modelo = ia.modelo ?? metadadoProvedorIa(provedor).modeloPadrao;
		baseUrl = ia.baseUrl ?? '';
		temChave = Boolean(ia.temChave);
		chaveMascarada = ia.chaveMascarada ?? null;
		origem = ia.origem ?? 'padrao';
		esforco = ia.esforco === 'low' || ia.esforco === 'high' ? ia.esforco : 'medium';
		timeoutMs = Number(ia.timeoutMs ?? 30_000);
		apiKey = '';
		limparChave = false;
	}

	async function carregar() {
		carregando = true;
		erroCarga = undefined;
		retorno = null;
		modelosRemotos = [];
		try {
			const [ri, rf] = await Promise.all([
				api.get('/api/admin/integracoes'),
				api.get('/api/admin/flags')
			]);
			const di = await ri.json().catch(() => ({}));
			const df = await rf.json().catch(() => ({}));
			if (!ri.ok || !rf.ok) {
				erroCarga = di.erro ?? df.erro ?? 'Não foi possível carregar a configuração da IA.';
				return;
			}
			aplicar(di.ia);
			ligado = Boolean((df.flags ?? []).find((f: any) => f.key === 'ia_assistente')?.enabled);
		} catch {
			erroCarga = 'Sem conexão para carregar a configuração da IA.';
		} finally {
			carregando = false;
		}
	}

	async function alternar(valor: boolean) {
		if (alternando) return;
		alternando = true;
		try {
			const res = await api.put('/api/admin/flags', { key: 'ia_assistente', enabled: valor });
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				ligado = valor;
				toasts.sucesso(valor ? 'Assistente ligado.' : 'Assistente desligado.');
				onmudou();
			} else {
				toasts.erro(d.erro ?? 'Não foi possível mudar a chave do Assistente.');
			}
		} catch {
			toasts.erro('Sem conexão para mudar a chave do Assistente.');
		} finally {
			alternando = false;
		}
	}

	function escolher(novo: ProvedorIa) {
		if (novo === provedor) return;
		provedor = novo;
		const m = metadadoProvedorIa(novo);
		modelo = m.modeloPadrao;
		baseUrl = m.exigeBaseUrl ? (m.baseUrlPadrao ?? '') : '';
		apiKey = '';
		limparChave = false;
		modelosRemotos = [];
		retorno = null;
	}

	function payload() {
		return {
			provedor,
			modelo: modelo.trim() || meta.modeloPadrao,
			baseUrl: baseUrl.trim() || null,
			apiKey: apiKey.trim() || undefined,
			limparChave: limparChave || undefined,
			esforco,
			timeoutMs: Number(timeoutMs) || 30_000
		};
	}

	async function salvar() {
		salvando = true;
		retorno = null;
		try {
			const res = await api.put('/api/admin/integracoes/ia', payload());
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				aplicar(d.ia);
				const texto = d.mensagem ?? 'Configuração de IA salva.';
				retorno = { tom: 'sucesso', texto };
				toasts.sucesso(texto);
				onmudou();
			} else {
				retorno = { tom: 'erro', texto: d.erro ?? 'Não foi possível salvar a IA.' };
			}
		} catch {
			retorno = { tom: 'erro', texto: 'Sem conexão ao salvar a configuração de IA.' };
		} finally {
			salvando = false;
		}
	}

	async function testar() {
		testando = true;
		retorno = null;
		try {
			const res = await api.post('/api/admin/integracoes/ia/testar', payload());
			const d = await res.json().catch(() => ({}));
			retorno =
				res.ok && d.ok
					? {
							tom: 'sucesso',
							texto: `Conectado em ${d.latenciaMs} ms (${d.modelo}): “${d.resposta ?? 'OK'}”`
						}
					: { tom: 'erro', texto: d.erro ?? 'Falha ao conectar com o provedor de IA.' };
		} catch {
			retorno = { tom: 'erro', texto: 'Erro de rede ao testar o provedor de IA.' };
		} finally {
			testando = false;
		}
	}

	async function buscarModelos() {
		buscandoModelos = true;
		retorno = null;
		try {
			const res = await api.post('/api/admin/integracoes/ia/modelos', payload());
			const d = await res.json().catch(() => ({}));
			if (res.ok && d.ok) {
				const lista: string[] = Array.isArray(d.modelos) ? d.modelos : [];
				modelosRemotos = lista;
				if (lista.length === 0) {
					retorno = {
						tom: 'info',
						texto: 'A conta respondeu, mas não retornou modelos de texto ativos.'
					};
				} else {
					if (!lista.includes(modelo)) modelo = lista[0]!;
					retorno = {
						tom: 'sucesso',
						texto: `${lista.length} ${lista.length === 1 ? 'modelo disponível' : 'modelos disponíveis'} nesta conta. Escolha um e teste a conexão.`
					};
				}
			} else {
				retorno = {
					tom: 'erro',
					texto: d.erro ?? 'Não foi possível listar os modelos deste provedor.'
				};
			}
		} catch {
			retorno = { tom: 'erro', texto: 'Erro de rede ao consultar modelos do provedor.' };
		} finally {
			buscandoModelos = false;
		}
	}
</script>

<Gaveta bind:aberta titulo="Configurar IA">
	{#if carregando}
		<Esqueleto variante="blocos" linhas={3} rotulo="Carregando configuração da IA" />
	{:else if erroCarga}
		<Aviso tom="erro">{erroCarga}</Aviso>
		<Botao variante="secundario" onclick={carregar}>Tentar novamente</Botao>
	{:else}
		<form
			class="folha"
			onsubmit={(e) => {
				e.preventDefault();
				void salvar();
			}}
		>
			<div class="ligar">
				<Interruptor
					{ligado}
					rotulo="Assistente ligado"
					rotuloLigado="Sim"
					rotuloDesligado="Não"
					ocupado={alternando}
					onclick={() => void alternar(!ligado)}
				/>
				<p class="ajuda">Desligado, ninguém da equipe usa o Assistente.</p>
			</div>

			<fieldset class="provedores">
				<legend>Quem responde</legend>
				{#each CATALOGO_PROVEDORES_IA as p (p.id)}
					<label class="provedor" class:escolhido={provedor === p.id}>
						<input
							type="radio"
							name="ia-provedor"
							value={p.id}
							checked={provedor === p.id}
							onchange={() => escolher(p.id)}
						/>
						<span class="nome">{p.rotulo}</span>
						<span class="descricao">{p.descricao}</span>
					</label>
				{/each}
			</fieldset>

			{#if externo}
				<Campo
					id="ia-api-key"
					rotulo={meta.exigeChave ? 'Chave de API' : 'Chave ou token (opcional)'}
					tipo="password"
					autocomplete="new-password"
					bind:valor={apiKey}
					placeholder={temChave
						? `Chave salva (${chaveMascarada ?? '••••'}). Deixe em branco para manter`
						: meta.placeholderChave}
					ajuda={temChave
						? `Chave atual protegida (${chaveMascarada ?? '••••'}), ${origem === 'banco' ? 'salva no banco' : 'vinda do servidor'}.`
						: 'Nunca aparece de novo depois de salva.'}
				/>
				{#if temChave && !meta.exigeChave}
					<label class="check">
						<input type="checkbox" bind:checked={limparChave} />
						<span>Remover chave salva</span>
					</label>
				{/if}

				<div class="linha-modelo">
					<Campo
						id="ia-modelo"
						rotulo="Modelo"
						autocomplete="off"
						bind:valor={modelo}
						placeholder={meta.modeloPadrao}
						obrigatorio
					/>
					<Botao variante="secundario" onclick={buscarModelos} carregando={buscandoModelos}>
						Buscar modelos
					</Botao>
				</div>
				{#if modelosRemotos.length > 0}
					<div class="campo-livre">
						<label for="ia-modelo-remoto">Modelos desta conta ({modelosRemotos.length})</label>
						<select id="ia-modelo-remoto" bind:value={modelo}>
							{#each modelosRemotos as m (m)}
								<option value={m}>{m}</option>
							{/each}
						</select>
					</div>
				{:else if meta.modelosSugeridos.length > 0}
					<div class="sugeridos" role="group" aria-label="Modelos sugeridos">
						{#each meta.modelosSugeridos as s (s)}
							<button
								type="button"
								class="pilula"
								class:ativa={modelo === s}
								aria-pressed={modelo === s}
								onclick={() => (modelo = s)}
							>
								{s}
							</button>
						{/each}
					</div>
				{/if}

				{#if meta.exigeBaseUrl || meta.permiteBaseUrlPersonalizada}
					<Campo
						id="ia-base-url"
						rotulo={meta.exigeBaseUrl ? 'URL do servidor' : 'URL personalizada (opcional)'}
						autocomplete="off"
						bind:valor={baseUrl}
						placeholder={meta.baseUrlPadrao || 'https://api.exemplo.com/v1'}
						obrigatorio={meta.exigeBaseUrl}
						ajuda={provedor === 'ollama'
							? 'Na mesma VPS/Easypanel, use o serviço interno (ex.: http://ollama:11434) ou uma URL HTTPS com proxy.'
							: meta.exigeBaseUrl
								? undefined
								: `Em branco, usa o endereço oficial (${meta.baseUrlPadrao ?? '—'}).`}
					/>
				{/if}

				<details class="avancado">
					<summary>Avançado</summary>
					<div class="avancado-corpo">
						{#if provedor === 'anthropic'}
							<div class="campo-livre">
								<label for="ia-esforco">Esforço</label>
								<select id="ia-esforco" bind:value={esforco}>
									<option value="low">Baixo (mais rápido)</option>
									<option value="medium">Médio (padrão)</option>
									<option value="high">Alto</option>
								</select>
							</div>
						{/if}
						<div class="campo-livre">
							<label for="ia-timeout">Tempo limite de resposta</label>
							<select id="ia-timeout" bind:value={timeoutMs}>
								<option value={15000}>15 segundos</option>
								<option value={30000}>30 segundos (padrão)</option>
								<option value={60000}>60 segundos (modelos locais ou de raciocínio)</option>
								<option value={90000}>90 segundos</option>
							</select>
						</div>
					</div>
				</details>
			{/if}

			{#if retorno}
				<Aviso tom={retorno.tom}>{retorno.texto}</Aviso>
			{/if}

			<div class="acoes">
				{#if externo}
					<Botao variante="secundario" onclick={testar} carregando={testando}>Testar conexão</Botao>
				{/if}
				<Botao tipo="submit" carregando={salvando}>Salvar</Botao>
			</div>
		</form>
	{/if}
</Gaveta>

<style>
	.folha {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}
	.ligar {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}
	.ajuda {
		margin: 0;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	.provedores {
		margin: 0;
		padding: 0;
		border: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
	.provedores legend {
		margin-bottom: var(--esp-2);
		padding: 0;
		font-size: var(--texto-sm);
		font-weight: 700;
		color: var(--cor-texto-2);
	}
	.provedor {
		display: grid;
		grid-template-columns: auto 1fr;
		column-gap: var(--esp-3);
		row-gap: 2px;
		align-items: start;
		padding: var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		cursor: pointer;
	}
	.provedor.escolhido {
		border-color: var(--cor-marca-borda);
		background: var(--cor-marca-suave);
	}
	.provedor:focus-within {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}
	.provedor input {
		grid-row: 1 / span 2;
		width: 18px;
		height: 18px;
		margin: 2px 0 0;
		accent-color: var(--cor-marca);
	}
	.nome {
		font-weight: 600;
	}
	.descricao {
		grid-column: 2;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	.check {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		font-size: var(--texto-sm);
	}
	.linha-modelo {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: end;
		gap: var(--esp-2);
	}
	.campo-livre {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
	.campo-livre label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}
	.sugeridos {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}
	.pilula {
		min-height: var(--toque-min);
		padding: var(--esp-1) var(--esp-3);
		border-radius: var(--raio-cheio);
		border: 1px solid var(--cor-linha-forte);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font: inherit;
		font-size: var(--texto-xs);
		cursor: pointer;
		overflow-wrap: anywhere;
	}
	.pilula.ativa {
		border-color: var(--cor-marca-borda);
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
		font-weight: 700;
	}
	.pilula:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}
	.avancado summary {
		min-height: var(--toque-min);
		display: flex;
		align-items: center;
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
	}
	.avancado-corpo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding-top: var(--esp-2);
	}
	.acoes {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--esp-2);
	}
</style>
