<script lang="ts">
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Gaveta from '$ui/Gaveta.svelte';
	import Interruptor from '$ui/Interruptor.svelte';
	import { api } from '$lib/api';
	import { toasts } from '$lib/toasts.svelte';
	import {
		CATALOGO_PROVEDORES_IA,
		metadadoProvedorIa,
		tempoLimitePadraoMs,
		type MetadadoProvedorIa,
		type ProvedorIa
	} from '$shared/integracoes';
	import { NOME_DO_ASSISTENTE } from '$shared/assistente';
	import { textoDoTeste } from '$shared/modelo-local';
	import ModeloLocal from './ModeloLocal.svelte';

	/**
	 * Configurar IA (só o Master): liga o Assistente, escolhe quem responde e testa. O que roda aqui
	 * (o próprio app e o modelo do nosso servidor) vem antes dos serviços de fora.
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
	let retorno = $state<{
		tom: 'sucesso' | 'aviso' | 'erro' | 'info';
		texto: string;
		resposta?: string;
	} | null>(null);
	let modeloLocal = $state<ReturnType<typeof ModeloLocal>>();
	/** O modelo local escolhido já está no servidor. */
	let baixado = $state<boolean | null>(null);
	let procurando = $state(false);

	const daqui = CATALOGO_PROVEDORES_IA.filter((p) => !p.sai);
	const deFora = CATALOGO_PROVEDORES_IA.filter((p) => p.sai);
	const meta = $derived(metadadoProvedorIa(provedor));
	const tempos = $derived(
		[...new Set([15_000, 30_000, 60_000, 90_000, 120_000, Number(timeoutMs)])].sort((a, b) => a - b)
	);
	const textoDoTempo = (ms: number) =>
		`${ms === 120_000 ? '2 minutos' : `${ms / 1000} segundos`}${ms === tempoLimitePadraoMs(provedor) ? ' (padrão)' : ''}`;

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
		timeoutMs = Number(ia.timeoutMs ?? tempoLimitePadraoMs(provedor));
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
				toasts.erro(d.erro ?? 'Não foi possível ligar ou desligar o assistente.');
			}
		} catch {
			toasts.erro('Sem conexão para ligar ou desligar o assistente.');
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
		timeoutMs = tempoLimitePadraoMs(novo);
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
			timeoutMs: Number(timeoutMs) || undefined
		};
	}

	async function salvar() {
		if (provedor === 'ollama' && baixado === false) {
			retorno = { tom: 'erro', texto: 'Baixe o modelo antes de salvar.' };
			return;
		}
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
			if (!res.ok || !d.ok) {
				retorno = { tom: 'erro', texto: d.erro ?? 'Falha ao conectar com o provedor de IA.' };
			} else if (provedor === 'ollama') {
				const { lento, texto } = textoDoTeste(d);
				retorno = { tom: lento ? 'aviso' : 'sucesso', texto, resposta: d.resposta };
			} else {
				retorno = {
					tom: 'sucesso',
					texto: `Conectado em ${d.latenciaMs} ms (${d.modelo}): “${d.resposta ?? 'OK'}”`
				};
			}
		} catch {
			retorno = { tom: 'erro', texto: 'Erro de rede ao testar o provedor de IA.' };
		} finally {
			testando = false;
		}
	}

	async function procurarOllama() {
		procurando = true;
		await modeloLocal?.olhar();
		procurando = false;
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

{#snippet opcao(p: MetadadoProvedorIa)}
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
{/snippet}

{#snippet removerChave()}
	<label class="check">
		<input type="checkbox" bind:checked={limparChave} />
		<span>Remover chave salva</span>
	</label>
{/snippet}

{#snippet doServidor()}
	<div class="configuracao">
		<ModeloLocal
			bind:this={modeloLocal}
			bind:modelo
			bind:pronto={baixado}
			pedido={payload}
			avisar={(texto) => (retorno = texto ? { tom: 'sucesso', texto } : null)}
		/>
		<details>
			<summary>Avançado</summary>
			<div class="avancado-corpo">
				<Campo
					id="ia-base-url"
					rotulo="Endereço do Ollama"
					autocomplete="off"
					bind:valor={baseUrl}
					placeholder={meta.baseUrlPadrao ?? ''}
					ajuda="Com a instalação do DEPLOY.md, fica como está."
				/>
				<Campo
					id="ia-api-key"
					rotulo="Token (opcional)"
					tipo="password"
					autocomplete="new-password"
					bind:valor={apiKey}
					placeholder={temChave
						? `Token salvo (${chaveMascarada ?? '••••'}). Em branco, continua`
						: ''}
					ajuda="Só se houver um proxy com senha na frente do Ollama."
				/>
				{#if temChave}{@render removerChave()}{/if}
				<Botao variante="secundario" onclick={procurarOllama} carregando={procurando}>
					Procurar neste endereço
				</Botao>
				{@render tempoLimite()}
			</div>
		</details>
	</div>
{/snippet}

{#snippet doServico()}
	<div class="configuracao">
		{#if meta.cuidado}<Aviso tom="aviso">{meta.cuidado}</Aviso>{/if}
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
		{#if temChave && !meta.exigeChave}{@render removerChave()}{/if}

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
				ajuda={meta.exigeBaseUrl
					? undefined
					: `Em branco, usa o endereço oficial (${meta.baseUrlPadrao}).`}
			/>
		{/if}

		<details>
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
				{@render tempoLimite()}
			</div>
		</details>
	</div>
{/snippet}

{#snippet tempoLimite()}
	<div class="campo-livre">
		<label for="ia-timeout">Tempo limite de resposta</label>
		<select id="ia-timeout" bind:value={timeoutMs}>
			{#each tempos as ms (ms)}
				<option value={ms}>{textoDoTempo(ms)}</option>
			{/each}
		</select>
	</div>
{/snippet}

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
				<p class="ajuda">Desligado, ninguém da equipe conversa com o {NOME_DO_ASSISTENTE}.</p>
			</div>

			<fieldset class="provedores">
				<legend>Quem responde</legend>
				{#each daqui as p (p.id)}{@render opcao(p)}{/each}
				{#if provedor === 'ollama'}{@render doServidor()}{/if}
				<details open={meta.sai}>
					<summary>Usar um serviço de fora</summary>
					<div class="de-fora">
						<p class="ajuda">
							As mensagens saem do nosso servidor. Os nomes que o app conhece, telefone, e-mail,
							documento, endereço e link vão como códigos. A voz não sai: quem ouve é sempre um
							modelo do nosso servidor, se houver um baixado que ouça.
						</p>
						{#each deFora as p (p.id)}{@render opcao(p)}{/each}
						{#if meta.sai}{@render doServico()}{/if}
					</div>
				</details>
			</fieldset>

			{#if testando && provedor === 'ollama'}
				<p class="ajuda" role="status">
					Fazendo uma pergunta ao modelo. A primeira vez pode levar cerca de um minuto.
				</p>
			{/if}
			{#if retorno}
				<Aviso tom={retorno.tom}>{retorno.texto}</Aviso>
				{#if retorno.resposta}
					<details>
						<summary>Ver a resposta do teste</summary>
						<p class="resposta">{retorno.resposta}</p>
					</details>
				{/if}
			{/if}

			<div class="acoes">
				{#if provedor === 'ollama' ? baixado : meta.sai}
					<Botao variante="secundario" onclick={testar} carregando={testando}>
						{provedor === 'ollama' ? 'Testar' : 'Testar conexão'}
					</Botao>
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
	.de-fora {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding-top: var(--esp-1);
	}
	.resposta {
		margin: 0;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.configuracao {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
		padding: var(--esp-2) 0;
	}
	summary {
		min-height: var(--toque-min);
		display: flex;
		align-items: center;
		font-size: var(--texto-sm);
		gap: var(--esp-2);
		width: fit-content;
		font-weight: 600;
		cursor: pointer;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary::after {
		content: '';
		width: 7px;
		height: 7px;
		margin-top: -4px;
		border: solid currentColor;
		border-width: 0 2px 2px 0;
		transform: rotate(45deg);
		transition: transform var(--dur-rapida) var(--ease-saida);
	}
	details[open] > summary::after {
		margin-top: 3px;
		transform: rotate(-135deg);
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
