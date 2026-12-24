<script lang="ts">
	import Aviso from '$ui/Aviso.svelte';
	import type { EdicaoOutside } from '$shared/cadastro';
	import AvisoInterno from '../AvisoInterno.svelte';
	import Caixinha from '../Caixinha.svelte';
	import { conferencia } from '../conferencia';
	import { ehMenor, idadeDa, type Erros, type Etapa, type Ficha } from '../estado';

	/**
	 * Tudo o que a pessoa respondeu, por etapa, com "Mudar" em cada uma. O que
	 * ficou em branco também aparece. Depois, para onde vão os dados e a
	 * autorização: é a última coisa lida antes de enviar.
	 */
	let {
		ficha = $bindable(),
		erros,
		edicoes,
		aoMudar
	}: {
		ficha: Ficha;
		erros: Erros;
		edicoes: EdicaoOutside[];
		aoMudar: (etapa: Etapa) => void;
	} = $props();

	const menor = $derived(ehMenor(ficha));
	const secoes = $derived(conferencia(ficha, edicoes));
</script>

<div class="secoes">
	{#each secoes as s (s.etapa)}
		{@const acao = s.emBranco ? 'Preencher' : 'Mudar'}
		<section aria-labelledby="secao-{s.etapa}">
			<div class="cabeca">
				<h2 id="secao-{s.etapa}">{s.titulo}</h2>
				<button
					type="button"
					id="mudar-{s.etapa}"
					aria-label="{acao}: {s.titulo}"
					onclick={() => aoMudar(s.etapa)}>{acao}</button
				>
			</div>
			{#if s.etapa === 'foto'}
				<img src={ficha.foto} alt="Sua foto" width="72" height="72" />
			{:else if s.emBranco}
				<p>Em branco.</p>
			{:else}
				<dl>
					{#each s.itens as item (item.rotulo)}
						<div>
							<dt>{item.rotulo}</dt>
							<dd>{item.valor}</dd>
						</div>
					{/each}
				</dl>
			{/if}
		</section>
	{/each}
</div>

<AvisoInterno {menor} />

{#if menor}
	<Aviso tom="info">
		Como você tem {idadeDa(ficha)} anos, a liderança vai combinar com seu responsável o uso dos seus dados
		antes de completar a ficha.
	</Aviso>
{:else}
	<div class="autoriza">
		<h2>O que você autoriza</h2>
		<ul aria-label="O que você autoriza">
			<li>
				<strong>Dados cadastrais</strong>
				<span>
					O que você preencheu, para a equipe cuidar de você e organizar agenda e escalas.
				</span>
			</li>
			<li>
				<strong>Foto</strong>
				<span>Na sua carta, nas listas e no Hall, só dentro do app.</span>
			</li>
		</ul>
		<p>Você pode retirar a autorização quando quiser, em Perfil.</p>
		<Caixinha
			destaque
			bind:marcada={ficha.aceite}
			aria-invalid={erros.aceite ? 'true' : undefined}
			aria-describedby={erros.aceite ? 'aceite-erro' : undefined}
		>
			Estou ciente e autorizo o uso dos meus dados cadastrais e da minha foto pela equipe, como
			explicado acima.
		</Caixinha>
		{#if erros.aceite}
			<p id="aceite-erro" class="erro surgir" role="alert">{erros.aceite}</p>
		{/if}
	</div>
{/if}

<style>
	h2 {
		font-size: var(--texto-base);
	}

	/* Uma lista só, separada por linhas: nove caixas iguais cansariam mais. */
	.secoes {
		display: flex;
		flex-direction: column;
	}

	section {
		padding: var(--esp-2) 0 var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	section:last-child {
		border-bottom: 1px solid var(--cor-linha);
	}

	.cabeca {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
	}

	button {
		flex: none;
		min-width: var(--toque-min);
		min-height: var(--toque-min);
		padding: 0 var(--esp-2);
		margin-right: calc(-1 * var(--esp-2));
		border: 0;
		border-radius: var(--raio);
		background: none;
		color: var(--cor-marca);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}

	dl {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
		margin: 0;
	}

	dl div {
		display: grid;
		grid-template-columns: 7.5rem minmax(0, 1fr);
		gap: var(--esp-3);
	}

	dt,
	section > p {
		font-size: var(--texto-sm);
		line-height: 1.5rem;
		color: var(--cor-texto-3);
	}

	dd {
		margin: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	img {
		display: block;
		border: 2px solid #ef5a66;
		border-radius: 50%;
		object-fit: cover;
	}

	.autoriza {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	ul {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--texto-sm);
	}

	li strong {
		display: block;
	}

	li span,
	.autoriza p {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.autoriza .erro {
		font-weight: 500;
		color: var(--cor-erro);
	}
</style>
