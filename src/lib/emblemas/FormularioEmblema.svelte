<!-- Cria ou muda um emblema. O desenho no topo acompanha cada escolha. -->
<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import Segmentos from '$ui/Segmentos.svelte';
	import { api } from '$lib/api';
	import { pedir } from '$lib/pedir';
	import { toasts } from '$lib/toasts.svelte';
	import {
		CORES,
		FORMAS,
		REGRAS,
		SIMBOLOS,
		type Cor,
		type EmblemaDaEquipe,
		type Forma,
		type Regra,
		type Simbolo
	} from '$shared/emblemas';
	import Emblema from './Emblema.svelte';
	import { COR, TRACO } from './desenhos';
	import {
		comRegra,
		conferirRascunho,
		emBranco,
		quantasPessoas,
		rascunhoDe,
		type ErrosDoRascunho
	} from './gestao';

	let { inicial = null }: { inicial?: EmblemaDaEquipe | null } = $props();

	const ini = untrack(() => inicial);
	const deAntes = ini ? rascunhoDe(ini) : emBranco();
	let dados = $state(deAntes);
	let erros = $state<ErrosDoRascunho>({});
	let erro = $state('');
	let salvando = $state(false);
	let form = $state<HTMLFormElement>();

	const contada = $derived(dados.regra && REGRAS[dados.regra].conta);
	const mudou = $derived(JSON.stringify(dados) !== JSON.stringify(deAntes));

	function mudar(mudanca: Partial<typeof dados>) {
		dados = { ...dados, ...mudanca };
		for (const campo of Object.keys(mudanca) as Array<keyof typeof dados>) delete erros[campo];
	}
	const mudarRegra = (mudanca: Parameters<typeof comRegra>[1]) => mudar(comRegra(dados, mudanca));

	async function salvar(e: SubmitEvent) {
		e.preventDefault();
		if (salvando) return;
		erro = '';
		const lido = conferirRascunho(dados, ini?.ativo ?? true);
		if ('erros' in lido) {
			erros = lido.erros;
			await tick();
			form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
			return;
		}
		salvando = true;
		try {
			const { id, pessoas } = await pedir<{ id: string; pessoas: number }>(
				ini
					? api.put(`/api/emblemas/${ini.id}`, lido.dados)
					: api.post('/api/emblemas', lido.dados),
				'Não foi possível salvar o emblema.'
			);
			const pronto = ini ? 'Emblema salvo.' : 'Emblema criado.';
			toasts.sucesso(pessoas > 0 ? `${pronto} Já ganharam: ${quantasPessoas(pessoas)}.` : pronto);
			saindo = true;
			await goto(`/emblemas/${id}`, { replaceState: true });
		} catch (e) {
			erro = (e as Error).message;
		} finally {
			salvando = false;
		}
	}

	/** Sair sem salvar pergunta antes. */
	let saindo = false;
	let destino = $state<string | null>(null);
	let confirmando = $state(false);
	beforeNavigate((nav) => {
		if (!mudou || saindo) return;
		nav.cancel();
		if (nav.type === 'leave' || !nav.to) return;
		destino = nav.to.url.pathname + nav.to.url.search + nav.to.url.hash;
		confirmando = true;
	});
</script>

{#snippet escolha(campo: 'simbolo' | 'forma' | 'cor', chave: string, rotulo: string)}
	<label class="tato" title={rotulo}>
		<input
			type="radio"
			class="visualmente-oculto"
			name={campo}
			value={chave}
			checked={dados[campo] === chave}
			onchange={() => mudar({ [campo]: chave })}
		/>
		{#if campo === 'simbolo'}
			<svg viewBox="0 0 24 24" width="28" height="28" fill="none" aria-hidden="true">
				<path
					d={TRACO[chave as Simbolo]}
					stroke="currentColor"
					stroke-width="1.6"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			</svg>
			<span class="visualmente-oculto">{rotulo}</span>
		{:else if campo === 'forma'}
			<Emblema emblema={{ ...dados, forma: chave as Forma }} tamanho={44} />
			<span>{rotulo}</span>
		{:else}
			{@const { fundo, borda } = COR[chave as Cor]}
			<span class="cor" style:background={fundo} style:border-color={borda}></span>
			<span class="visualmente-oculto">{rotulo}</span>
		{/if}
	</label>
{/snippet}

<form bind:this={form} onsubmit={salvar} novalidate>
	<div class="previa">
		<Emblema emblema={dados} tamanho={72} />
		<div>
			<strong>{dados.nome.trim() || 'Emblema novo'}</strong>
			<span>{dados.descricao}</span>
		</div>
	</div>

	<Campo
		id="nome"
		rotulo="Nome"
		bind:valor={() => dados.nome, (nome) => mudar({ nome })}
		erro={erros.nome}
		maxlength="40"
		autocomplete="off"
		obrigatorio
	/>

	<fieldset>
		<legend>Quem entrega</legend>
		<Segmentos
			papel="radiogroup"
			rotuloGrupo="Quem entrega"
			opcoes={[
				{ valor: 'lideranca', rotulo: 'A liderança' },
				{ valor: 'app', rotulo: 'O app, sozinho' }
			]}
			valor={dados.regra ? 'app' : 'lideranca'}
			aoTrocar={(quem) => mudarRegra({ regra: quem === 'app' ? 'presencas' : null })}
		/>
		{#if dados.regra}
			<div class="regra">
				<div class="campo-select">
					<label for="regra">Por qual motivo</label>
					<select
						id="regra"
						value={dados.regra}
						onchange={(e) => mudarRegra({ regra: e.currentTarget.value as Regra })}
					>
						{#each Object.entries(REGRAS) as [chave, { rotulo }] (chave)}
							<option value={chave}>{rotulo}</option>
						{/each}
					</select>
				</div>
				{#if contada}
					<Campo
						id="meta"
						rotulo="A partir de quantos {contada.varios}"
						inputmode="numeric"
						bind:valor={() => dados.meta, (meta) => mudarRegra({ meta })}
						erro={erros.meta}
						maxlength="3"
						autocomplete="off"
					/>
				{/if}
			</div>
			<p class="ajuda">Quem já fez isso ganha na hora em que você salvar.</p>
		{:else}
			<p class="ajuda">Para o que acontece fora do app: você escolhe quem ganha.</p>
		{/if}
	</fieldset>

	<Campo
		id="descricao"
		rotulo="Como se ganha"
		ajuda="Todos leem esta frase no perfil."
		bind:valor={() => dados.descricao, (descricao) => mudar({ descricao })}
		erro={erros.descricao}
		maxlength="160"
		autocomplete="off"
		obrigatorio
	/>

	<fieldset>
		<legend>Símbolo</legend>
		<div class="opcoes simbolos">
			{#each Object.entries(SIMBOLOS) as [chave, rotulo] (chave)}
				{@render escolha('simbolo', chave, rotulo)}
			{/each}
		</div>
	</fieldset>
	<fieldset>
		<legend>Forma</legend>
		<div class="opcoes formas">
			{#each Object.entries(FORMAS) as [chave, rotulo] (chave)}
				{@render escolha('forma', chave, rotulo)}
			{/each}
		</div>
	</fieldset>
	<fieldset>
		<legend>Cor</legend>
		<div class="opcoes cores">
			{#each Object.entries(CORES) as [chave, rotulo] (chave)}
				{@render escolha('cor', chave, rotulo)}
			{/each}
		</div>
	</fieldset>

	{#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}
	<div class="botoes">
		<Botao tipo="submit" largura="cheia" carregando={salvando}>
			{ini ? 'Salvar' : 'Criar emblema'}
		</Botao>
		<Botao
			variante="texto"
			largura="cheia"
			desabilitado={salvando}
			onclick={() => goto(ini ? `/emblemas/${ini.id}` : '/emblemas')}
		>
			Cancelar
		</Botao>
	</div>
</form>

<Confirmacao
	bind:aberta={confirmando}
	titulo="Sair sem salvar?"
	rotuloConfirmar="Sair"
	tom="perigo"
	aoConfirmar={() => {
		confirmando = false;
		saindo = true;
		void goto(destino!);
	}}
>
	O que você mudou neste emblema se perde.
</Confirmacao>

<style>
	form {
		--topo: calc(env(safe-area-inset-top, 0px) + 56px);
		display: flex;
		flex-direction: column;
		gap: var(--esp-5);
	}

	@media (min-width: 960px) {
		form {
			--topo: var(--esp-4);
		}
	}

	/* Fica à vista enquanto a pessoa escolhe o desenho, lá embaixo. */
	.previa {
		position: sticky;
		top: var(--topo);
		z-index: 2;
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		box-shadow: var(--realce-cartao), var(--sombra-1);
	}

	/* O campo em foco não para atrás da prévia. */
	form :global(:is(input, select, [role='radio'])) {
		scroll-margin-top: calc(var(--topo) + 136px);
	}

	.previa div {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.previa strong {
		font-family: var(--fonte-titulo);
		font-size: var(--texto-lg);
		font-weight: 800;
		letter-spacing: -0.02em;
		line-height: 1.2;
		overflow-wrap: anywhere;
	}

	.previa div span {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		overflow-wrap: anywhere;
	}

	fieldset {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: var(--esp-2);
		padding: 0;
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.regra {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--esp-3);
	}

	@media (min-width: 34rem) {
		.regra {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			align-items: start;
		}
	}

	.campo-select {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.campo-select label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.ajuda {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		text-wrap: pretty;
	}

	.opcoes {
		display: grid;
		gap: var(--esp-2);
	}

	.simbolos {
		grid-template-columns: repeat(auto-fill, minmax(48px, 1fr));
	}

	.formas {
		grid-template-columns: repeat(auto-fill, minmax(88px, 1fr));
	}

	.cores {
		grid-template-columns: repeat(auto-fill, 52px);
	}

	.opcoes label {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--esp-1);
		min-height: 52px;
		padding: var(--esp-2);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
		font-weight: 600;
		cursor: pointer;
	}

	.opcoes label:has(:checked) {
		border-color: var(--cor-marca);
		box-shadow: inset 0 0 0 1px var(--cor-marca);
		background: var(--cor-marca-suave);
		color: var(--cor-texto);
	}

	.opcoes label:has(:focus-visible) {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	@media (hover: hover) and (pointer: fine) {
		.opcoes label:hover {
			border-color: var(--cor-linha-forte);
		}

		.opcoes label:has(:checked):hover {
			border-color: var(--cor-marca);
		}
	}

	.cor {
		width: 30px;
		height: 30px;
		border: 4px solid;
		border-radius: 50%;
	}

	.botoes {
		display: grid;
		gap: var(--esp-2);
	}
</style>
