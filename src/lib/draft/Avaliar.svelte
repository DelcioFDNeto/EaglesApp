<script lang="ts">
	import Gaveta from '$ui/Gaveta.svelte';
	import EditorAtributos from '$lib/pessoas/EditorAtributos.svelte';
	import { toasts } from '$lib/toasts.svelte';
	import type { NotasAtributos } from '$shared/atributos';
	import { NAIPES, naipesDe } from '$shared/draft';
	import CartaDraft from './CartaDraft.svelte';
	import type { EstadoDoDraft } from './estado.svelte';

	/**
	 * As notas de uma pessoa, ou de várias em seguida. A carta ao lado ganha o naipe conforme as
	 * notas mudam, antes de salvar.
	 */
	let {
		estado,
		fila,
		aoFechar
	}: {
		estado: EstadoDoDraft;
		/** Quem avaliar, em ordem. Vale a do momento em que abriu. */
		fila: string[];
		aoFechar: () => void;
	} = $props();

	let aberta = $state(true);
	let i = $state(0);
	let notas = $state.raw<NotasAtributos | null>(null);
	let salvas = $state(0);

	const pessoa = $derived(estado.porId.get(fila[i]!));
	const emSequencia = $derived(fila.length > 1);
	const primeiroNome = $derived(pessoa?.nome.split(' ')[0] ?? '');
	const previa = $derived(
		pessoa && { ...pessoa, atributos: { ...pessoa.atributos, ...(notas ?? {}) } }
	);
	const naipes = $derived(previa ? naipesDe(previa.atributos) : []);

	$effect(() => {
		if (!aberta || !pessoa) aoFechar();
	});

	function seguir() {
		notas = null;
		if (i < fila.length - 1) {
			i += 1;
			return;
		}
		if (emSequencia && salvas) {
			toasts.sucesso(salvas === 1 ? '1 pessoa avaliada.' : `${salvas} pessoas avaliadas.`);
		}
		aberta = false;
	}
</script>

{#if pessoa && previa}
	<Gaveta bind:aberta titulo={emSequencia ? `Avaliar: ${i + 1} de ${fila.length}` : 'Avaliar'}>
		{#key pessoa.id}
			<div class="avaliar surgir">
				<div class="quem">
					<div class="carta tema-escuro"><CartaDraft pessoa={previa} imediata /></div>
					<div>
						<h3>{pessoa.nome}</h3>
						<p role="status">
							{#if naipes.length}
								Naipe <strong>{naipes.map((n) => NAIPES[n].rotulo).join(' e ')}</strong>.
								{NAIPES[naipes[0]!].explica}
							{:else}
								Com as quatro notas, a carta ganha naipe.
							{/if}
						</p>
					</div>
				</div>
				<EditorAtributos
					pessoaId={pessoa.id}
					pessoaNome={pessoa.nome}
					inicial={pessoa.atributos}
					rotuloCancelar={emSequencia ? `Pular ${primeiroNome}` : 'Cancelar'}
					onNotas={(n) => (notas = n)}
					onSalvo={(atributos, mensagem) => {
						estado.atualizarAtributos(pessoa.id, atributos);
						salvas += 1;
						if (!emSequencia) toasts.sucesso(`${primeiroNome}: ${mensagem}`);
						seguir();
					}}
					onCancelar={seguir}
				/>
			</div>
		{/key}
	</Gaveta>
{/if}

<style>
	.avaliar {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	/* Fica à vista enquanto se mexe nas notas de baixo: é nela que o naipe aparece. */
	.quem {
		position: sticky;
		z-index: 2;
		top: calc(-1 * var(--esp-4));
		display: grid;
		grid-template-columns: 66px minmax(0, 1fr);
		align-items: center;
		gap: var(--esp-3);
		margin: calc(-1 * var(--esp-4)) calc(-1 * var(--esp-4)) 0;
		padding: var(--esp-3) var(--esp-4);
		border-bottom: 1px solid var(--cor-linha-sutil);
		background: var(--cor-superficie-elevada);
	}

	h3 {
		margin: 0;
		font-size: var(--texto-lg);
		overflow-wrap: anywhere;
	}

	p {
		margin: 2px 0 0;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	strong {
		color: var(--cor-texto);
	}
</style>
