<!-- Os emblemas de alguém, na ficha: a liderança vê, entrega outro e tira o que entregou. -->
<script module lang="ts">
	import { api } from '$lib/api';
	import { pedir, pedirParte } from '$lib/pedir';
	import type { EmblemasDaPessoa } from '$shared/emblemas';

	/** Sem permissão, ou com a API de antes dos emblemas, a seção não aparece. */
	export const buscarEmblemas = (pessoaId: string) =>
		pedirParte<EmblemasDaPessoa>(api.get(`/api/pessoas/${pessoaId}/emblemas`));
</script>

<script lang="ts">
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import Gaveta from '$ui/Gaveta.svelte';
	import { toasts } from '$lib/toasts.svelte';
	import type { Emblema, EmblemaGanho } from '$shared/emblemas';
	import Detalhe from './Detalhe.svelte';
	import Grade from './Grade.svelte';

	let {
		dela,
		pessoaId,
		nome,
		aoMudar
	}: {
		dela: EmblemasDaPessoa | null;
		pessoaId: string;
		/** O primeiro nome. */
		nome: string;
		/** Entregou ou tirou um: a ficha busca de novo. */
		aoMudar: () => Promise<void>;
	} = $props();

	/** O que a folha mostra: um que ela tem, ou a escolha do próximo. */
	let visto = $state.raw<EmblemaGanho | null>(null);
	let novo = $state.raw<Emblema | null>(null);
	let aberta = $state(false);
	let confirmando = $state(false);
	let motivo = $state('');
	let ocupado = $state(false);
	let erro = $state('');

	function abrir(emblema: EmblemaGanho | null) {
		visto = emblema;
		novo = null;
		motivo = '';
		erro = '';
		aberta = true;
	}

	/** Faz, conta no toast e mostra a lista de novo. */
	async function fazer(pedido: Promise<Response>, falha: string, pronto: string) {
		ocupado = true;
		erro = '';
		try {
			await pedir(pedido, falha);
			aberta = false;
			confirmando = false;
			toasts.sucesso(pronto);
			await aoMudar();
		} catch (e) {
			erro = (e as Error).message;
		} finally {
			ocupado = false;
		}
	}

	const entregar = (e: SubmitEvent) => {
		e.preventDefault();
		if (ocupado || !novo) return;
		void fazer(
			api.post(`/api/emblemas/${novo.id}/pessoas`, { pessoas: [pessoaId], motivo }),
			'Não foi possível entregar o emblema.',
			`${nome} ganhou o emblema ${novo.nome}.`
		);
	};

	const tirar = () =>
		fazer(
			api.delete(`/api/emblemas/${visto!.id}/pessoas/${pessoaId}`),
			'Não foi possível tirar o emblema.',
			`${nome} não tem mais o emblema ${visto!.nome}.`
		);
</script>

{#if dela && (dela.ganhos.length > 0 || dela.podeEntregar)}
	<section aria-labelledby="titulo-emblemas">
		<div class="cabecalho">
			<h2 id="titulo-emblemas">Emblemas</h2>
			{#if dela.podeEntregar && dela.paraEntregar.length > 0}
				<Botao variante="texto" onclick={() => abrir(null)}>Entregar</Botao>
			{/if}
		</div>
		{#if dela.ganhos.length > 0}
			<Grade emblemas={dela.ganhos} rotulo="Emblemas de {nome}" aoEscolher={abrir} />
		{:else}
			<p class="sub">{nome} ainda não tem emblemas.</p>
		{/if}
	</section>

	<Gaveta bind:aberta titulo={visto?.nome ?? novo?.nome ?? `Entregar a ${nome}`}>
		<div class="folha">
			{#if visto}
				<Detalhe emblema={visto} />
				{#if visto.daLideranca && dela.podeEntregar}
					<Botao
						variante="texto"
						onclick={() => {
							aberta = false;
							confirmando = true;
						}}
					>
						Tirar de {nome}
					</Botao>
				{/if}
			{:else if novo}
				<form onsubmit={entregar}>
					<Detalhe emblema={novo} />
					<Campo
						id="motivo-do-emblema"
						rotulo="Por quê? (opcional)"
						ajuda="{nome} lê isto junto com o emblema."
						bind:valor={motivo}
						maxlength="140"
						autocomplete="off"
					/>
					{#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}
					<div class="botoes">
						<Botao tipo="submit" largura="cheia" carregando={ocupado}>Entregar a {nome}</Botao>
						<Botao variante="texto" desabilitado={ocupado} onclick={() => abrir(null)}>
							Escolher outro
						</Botao>
					</div>
				</form>
			{:else}
				<Grade
					emblemas={dela.paraEntregar}
					rotulo="Emblemas para entregar"
					aoEscolher={(emblema) => (novo = emblema)}
				/>
			{/if}
		</div>
	</Gaveta>

	<Confirmacao
		bind:aberta={confirmando}
		titulo="Tirar o emblema {visto?.nome}?"
		rotuloConfirmar="Tirar"
		tom="perigo"
		carregando={ocupado}
		erro={erro || undefined}
		aoConfirmar={tirar}
	>
		{nome} deixa de ter este emblema. Você pode entregar de novo depois.
	</Confirmacao>
{/if}

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	.cabecalho {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	h2 {
		font-size: var(--texto-lg);
	}

	.sub {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.folha,
	form {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.botoes {
		display: grid;
		gap: var(--esp-2);
	}
</style>
