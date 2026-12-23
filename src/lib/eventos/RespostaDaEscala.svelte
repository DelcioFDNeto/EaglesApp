<script lang="ts">
	import { tick } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Icone from '$ui/Icone.svelte';
	import VistoDesenhado from '$ui/VistoDesenhado.svelte';
	import { api } from '$lib/api';
	import ChipDaEscala from '$lib/eventos/ChipDaEscala.svelte';
	import { MAX_MOTIVO, type MinhaFuncao } from '$shared/escala';

	/** A pessoa diz num toque se pode fazer a função que recebeu. O motivo do "Não posso" é opcional. */
	let {
		funcao,
		comNome = true,
		aoResponder
	}: {
		funcao: MinhaFuncao;
		/** Falso onde o nome da função já está ao lado. */
		comNome?: boolean;
		/** Chamado depois que o servidor guardou a resposta. */
		aoResponder: (funcao: MinhaFuncao) => void;
	} = $props();

	type Envio = 'posso' | 'nao_posso' | 'motivo';

	let raiz = $state<HTMLElement>();
	let mudando = $state(false);
	let escrevendoMotivo = $state(false);
	let motivo = $state('');
	let enviando = $state<Envio | null>(null);
	let anuncio = $state('');
	let erro = $state<string | undefined>(undefined);

	const id = $props.id();
	const perguntando = $derived(funcao.situacao === 'sem_resposta' || mudando);

	/** Os botões trocam de lugar, então o foco vai para o primeiro controle do que apareceu. */
	async function mostrar(o: { mudando?: boolean; motivo?: boolean } = {}) {
		mudando = o.mudando ?? false;
		escrevendoMotivo = o.motivo ?? false;
		motivo = funcao.motivo ?? '';
		erro = undefined;
		anuncio = '';
		await tick();
		raiz?.querySelector<HTMLElement>('textarea, button')?.focus();
	}

	async function enviar(oque: Envio) {
		enviando = oque;
		erro = undefined;
		try {
			const res = await api.post(
				`/api/escalas/${funcao.escalaId}/resposta`,
				oque === 'motivo' ? { resposta: 'nao_posso', motivo } : { resposta: oque }
			);
			const dados = await res.json().catch(() => ({}));
			if (!res.ok) {
				erro = dados.erro ?? 'Não foi possível enviar sua resposta.';
				return;
			}
			aoResponder(dados.funcao);
			await mostrar();
			anuncio =
				oque === 'posso'
					? `Anotado: você pode fazer ${funcao.funcao}.`
					: oque === 'nao_posso'
						? `Anotado: você não pode fazer ${funcao.funcao}.`
						: 'Motivo enviado.';
		} catch {
			erro = 'Sem conexão. Sua resposta não foi enviada; tente de novo.';
		} finally {
			enviando = null;
		}
	}

	function enviarMotivo(e: SubmitEvent) {
		e.preventDefault();
		if (motivo.trim() === (funcao.motivo ?? '')) void mostrar();
		else void enviar('motivo');
	}
</script>

{#snippet abrir(texto: string, o: { mudando?: boolean; motivo?: boolean })}
	<Botao variante="texto" tamanho="compacto" onclick={() => mostrar(o)}>{texto}</Botao>
{/snippet}

{#snippet botao(oque: 'posso' | 'nao_posso', texto: string)}
	<Botao
		variante="secundario"
		carregando={enviando === oque}
		desabilitado={enviando !== null && enviando !== oque}
		onclick={() => enviar(oque)}
	>
		{texto}
	</Botao>
{/snippet}

<div class="funcao" role="group" aria-label={`Sua função: ${funcao.funcao}`} bind:this={raiz}>
	<!-- Sempre na página: o leitor de tela só anuncia o que muda dentro de uma região que já existia. -->
	<p class="visualmente-oculto" role="status">{anuncio}</p>

	{#if comNome}
		<div class="topo">
			<p class="nome">
				<span class="rotulo">Sua função</span>
				<strong>{funcao.funcao}</strong>
			</p>
			{#if !funcao.podeResponder}
				<ChipDaEscala status={funcao.status} situacao={funcao.situacao} minha />
			{/if}
		</div>
		{#if funcao.status === 'proposta'}
			<p class="ajuda">A liderança ainda vai confirmar.</p>
		{/if}
	{/if}

	{#if funcao.podeResponder}
		{#if perguntando}
			<div class="botoes">
				{@render botao('posso', 'Posso')}
				{@render botao('nao_posso', 'Não posso')}
				{#if mudando}
					<Botao variante="texto" desabilitado={enviando !== null} onclick={() => mostrar()}>
						Cancelar
					</Botao>
				{/if}
			</div>
		{:else if funcao.situacao === 'pode'}
			<div class="linha">
				<p class="dito">
					{#if anuncio}
						<VistoDesenhado tamanho={20} />
					{:else}
						<span class="visto"><Icone nome="check" tamanho={18} /></span>
					{/if}
					Você disse que pode.
				</p>
				{@render abrir('Mudar resposta', { mudando: true })}
			</div>
		{:else if funcao.situacao === 'nao_vai'}
			<p class="dito">
				Você disse que não vai ao encontro, então a liderança procura outra pessoa.
			</p>
			<div class="botoes">
				{@render botao('posso', 'Consigo fazer mesmo assim')}
			</div>
		{:else}
			<div class="dito">
				<p>Você avisou que não pode. A liderança vê aqui no app e procura outra pessoa.</p>
				{#if funcao.motivo && !escrevendoMotivo}
					<p class="motivo">Motivo: {funcao.motivo}</p>
				{/if}
			</div>
			{#if escrevendoMotivo}
				<form onsubmit={enviarMotivo}>
					<label for={`${id}-motivo`}>Por que você não pode? (opcional)</label>
					<textarea
						id={`${id}-motivo`}
						rows="2"
						maxlength={MAX_MOTIVO}
						aria-describedby={`${id}-ajuda`}
						bind:value={motivo}
					></textarea>
					<p class="ajuda" id={`${id}-ajuda`}>Só você e quem cuida da escala veem.</p>
					<div class="botoes">
						<Botao tipo="submit" carregando={enviando === 'motivo'}>Enviar</Botao>
						<Botao variante="texto" desabilitado={enviando !== null} onclick={() => mostrar()}>
							Cancelar
						</Botao>
					</div>
				</form>
			{:else}
				<div class="depois">
					{@render abrir(funcao.motivo ? 'Mudar motivo' : 'Dizer por quê', { motivo: true })}
					{@render abrir('Mudar resposta', { mudando: true })}
				</div>
			{/if}
		{/if}
	{/if}

	{#if erro}
		<p class="erro" role="alert">{erro}</p>
	{/if}
</div>

<style>
	.funcao,
	form {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.topo,
	.linha {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-1) var(--esp-4);
	}

	.nome {
		display: flex;
		flex-direction: column;
		overflow-wrap: anywhere;
	}

	.rotulo,
	.ajuda {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.dito {
		font-size: var(--texto-sm);
	}

	.linha > :global(.botao) {
		margin-right: calc(-1 * var(--esp-3));
	}

	.linha .dito {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
	}

	.visto {
		display: inline-flex;
		color: var(--cor-sucesso);
	}

	.motivo {
		margin-top: var(--esp-1);
		color: var(--cor-texto-2);
		overflow-wrap: anywhere;
	}

	.botoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.botoes > :global(.botao) {
		flex: 1 1 8rem;
	}

	/* O texto dos botões alinha com o parágrafo de cima. */
	.depois {
		display: flex;
		flex-wrap: wrap;
		margin-inline: calc(-1 * var(--esp-3));
	}

	label {
		font-size: var(--texto-sm);
		font-weight: 600;
	}

	.erro {
		font-size: var(--texto-sm);
		color: var(--cor-erro);
	}
</style>
