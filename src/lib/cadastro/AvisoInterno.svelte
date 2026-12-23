<script lang="ts">
	/**
	 * Para onde vão os dados: dito na abertura e de novo antes do envio.
	 *
	 * O que está aqui é uma promessa, e cada linha tem regra no servidor:
	 *   - contato, CEP, nascimento completo, horários, talentos e responsável só saem para quem
	 *     tem `person.view_sensitive` (liderança) ou para a própria pessoa;
	 *   - nome, foto e aniversário (dia e mês) aparecem para os membros, e também o perfil do
	 *     Draft. A foto de menor não sai (ADR 0003);
	 *   - o papel Visitante só tem `event.view`: vê os encontros, quem respondeu e a escala.
	 * Mudou a permissão, muda o texto (docs/08, C-31).
	 */
	let { menor = false }: { menor?: boolean } = $props();
</script>

<section class="interno" aria-labelledby="interno-titulo">
	<svg viewBox="0 0 24 24" aria-hidden="true">
		<path d="M12 3l7.5 3v5.5c0 4.6-3 8-7.5 9.5-4.5-1.5-7.5-4.9-7.5-9.5V6ZM8.8 12l2.3 2.3 4.2-4.6" />
	</svg>
	<div>
		<h2 id="interno-titulo">Uso 100% interno</h2>
		<p>
			Suas informações ficam guardadas só com a liderança, para organizar a equipe e registrar os
			membros. Nada aqui é público: no app só entram membros e, no máximo, visitantes da equipe.
		</p>
		<details>
			<summary>Quem vê o quê</summary>
			<ul>
				{#if menor}
					<li><strong>A liderança</strong> vê a ficha inteira e o contato do seu responsável.</li>
					<li>
						<strong>Os membros</strong> veem seu nome e o dia do seu aniversário.
					</li>
				{:else}
					<li>
						<strong>A liderança</strong> vê a ficha inteira. Celular, e-mail, CEP, data de nascimento
						completa, horários e talentos, só ela vê.
					</li>
					<li>
						<strong>Os membros</strong> veem seu nome, sua foto, o dia do seu aniversário e seus dados
						do Draft: altura, peso, lado, camiseta, pontos fortes e notas.
					</li>
				{/if}
				<li>
					<strong>Os visitantes</strong> veem só os encontros, com o nome de quem respondeu e de quem
					vai servir.
				</li>
			</ul>
		</details>
	</div>
</section>

<style>
	.interno {
		display: flex;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4) 0 var(--esp-3);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio-lg);
		background: rgb(244 238 238 / 0.05);
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	svg {
		flex: none;
		width: 26px;
		height: 26px;
		fill: none;
		stroke: #ef5a66;
		stroke-width: 1.75;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	h2 {
		font-size: var(--texto-base);
		color: var(--cor-texto);
	}

	p {
		margin-top: 2px;
	}

	summary {
		display: flex;
		align-items: center;
		gap: 6px;
		width: fit-content;
		min-height: var(--toque-min);
		font-weight: 600;
		color: var(--cor-marca);
		cursor: pointer;
		list-style: none;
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

	details[open] summary::after {
		margin-top: 3px;
		transform: rotate(-135deg);
	}

	summary:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
		border-radius: 4px;
	}

	ul {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		margin: 0;
		padding: 0 0 var(--esp-3);
		list-style: none;
	}

	li strong {
		color: var(--cor-texto);
	}

	@media (prefers-reduced-motion: reduce) {
		summary::after {
			transition: none;
		}
	}
</style>
