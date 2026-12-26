<script lang="ts">
	import AsaInteiro from '$lib/assistente/AsaInteiro.svelte';
	import { sessao } from '$lib/sessao.svelte';
	import { ARTE } from '$ui/arte';
	import Botao from '$ui/Botao.svelte';
	import Icone from '$ui/Icone.svelte';
	import { motor, type Achado } from './motor.svelte';
	import { papelDasPermissoes, type PapelTour, type TelaTour } from './roteiro';

	/**
	 * A capa do tour completo, que também é o índice: diz o que o papel da
	 * pessoa abre, e dali se vai a qualquer módulo ou botão.
	 */
	let {
		telaDaqui,
		aoFechar
	}: {
		/** A tela em que a pessoa abriu o tour, quando o roteiro fala dela. */
		telaDaqui: TelaTour | null;
		aoFechar: () => void;
	} = $props();

	const PAPEL: Record<PapelTour, { nome: string; faz: string }> = {
		visitante: {
			nome: 'Visitante',
			faz: 'Como visitante, você vê a agenda, responde se vai aos encontros e lê os avisos da equipe.'
		},
		membro: {
			nome: 'Membro',
			faz: 'Como membro, você responde aos encontros, cuida das suas escalas e tarefas e tem a sua carta no Draft.'
		},
		conselheiro: {
			nome: 'Conselheiro',
			faz: 'Como conselheiro, você faz o que todo membro faz e ainda cuida de encontros, escalas, chamada e pessoas.'
		},
		lider: {
			nome: 'Líder',
			faz: 'Como líder, você abre o app inteiro: cuida da equipe, das contas de acesso, dos papéis e do que fica ligado.'
		}
	};

	let busca = $state('');
	let campo: HTMLInputElement | undefined = $state();
	const papel = $derived(PAPEL[papelDasPermissoes(sessao.dados?.permissoes ?? [])]);
	const botoes = $derived(
		motor.modulos.reduce((n, m) => n + m.telas.reduce((k, t) => k + t.botoes.length, 0), 0)
	);
	const vistos = $derived(motor.modulos.length - motor.porVer.length);
	const achados = $derived(motor.procurar(busca));
	const quantos = (m: (typeof motor.modulos)[number]) =>
		m.telas.reduce((n, t) => n + t.botoes.length, 0);
	const mexer = (e: MouseEvent) => ({ semMovimento: e.detail === 0 });
	const ondeFica = ({ modulo, tela }: Achado) =>
		!tela ? 'Módulo' : modulo.telas.length > 1 ? `${modulo.titulo}, ${tela.nome}` : modulo.titulo;

	function limpar() {
		busca = '';
		campo?.focus();
	}

	/** O primeiro Esc limpa a busca; com ela vazia, ele fecha o tour. */
	function aoTeclar(e: KeyboardEvent) {
		if (e.key !== 'Escape' || !busca) return;
		e.preventDefault();
		e.stopPropagation();
		busca = '';
	}
</script>

<div class="fundo" aria-hidden="true"></div>
<section class="capa">
	<button type="button" class="fechar" aria-label="Fechar o tour" onclick={aoFechar}>
		<Icone nome="fechar" tamanho={20} />
	</button>

	<div class="abertura">
		<div class="figura" aria-hidden="true">
			{#if sessao.dados?.assistente}<AsaInteiro gesto="oi" />
			{:else}<img src={ARTE.asas.src} alt="" width="120" height="75" />{/if}
		</div>
		<span class="papel">{papel.nome}</span>
		<h2>Tudo o que você pode fazer no app</h2>
		<p>{papel.faz}</p>
		<p class="numeros">
			São {motor.modulos.length} módulos e {botoes} botões, explicados um por um.
			{#if vistos === motor.modulos.length}Você já viu todos.
			{:else if vistos > 0}Você já viu {vistos}
				{vistos === 1 ? 'módulo' : 'módulos'}.{/if}
		</p>
		<div class="acoes">
			{#if motor.parada}
				<Botao largura="cheia" onclick={(e) => motor.continuar(mexer(e))} data-seguir>
					Continuar de onde parei
				</Botao>
				<Botao variante="secundario" largura="cheia" onclick={(e) => motor.comecar(mexer(e))}>
					Começar do início
				</Botao>
			{:else}
				<Botao largura="cheia" onclick={(e) => motor.comecar(mexer(e))} data-seguir>Começar</Botao>
			{/if}
			{#if telaDaqui}
				<Botao
					variante="secundario"
					largura="cheia"
					onclick={(e) => motor.irPara(telaDaqui.id, mexer(e))}
				>
					Explicar esta tela
				</Botao>
			{/if}
		</div>
	</div>

	<div class="indice">
		<div class="busca">
			<Icone nome="busca" tamanho={18} />
			<input
				type="search"
				bind:this={campo}
				bind:value={busca}
				onkeydown={aoTeclar}
				aria-label="Achar um botão ou uma tela"
				placeholder="Achar um botão ou uma tela"
				autocomplete="off"
				enterkeyhint="search"
			/>
			{#if busca}
				<button type="button" class="limpar" aria-label="Limpar a busca" onclick={limpar}>
					<Icone nome="fechar" tamanho={16} />
				</button>
			{/if}
		</div>

		{#if busca.trim()}
			<ul class="achados" aria-label="Resultados">
				{#each achados as a (a.id)}
					<li style:--mod="var(--mod-{a.modulo.tom})">
						<button type="button" onclick={(e) => motor.irPara(a.id, mexer(e))}>
							<span class="tile-mod tile"><Icone nome={a.modulo.icone} tamanho={17} /></span>
							<span class="achado">
								<strong>{a.nome}</strong>
								<span>{ondeFica(a)}</span>
							</span>
							<Icone nome="chevron_direita" tamanho={16} />
						</button>
					</li>
				{:else}
					<li class="nada">
						Nada com esse nome no que o seu papel abre. Tente o texto que está no botão.
					</li>
				{/each}
			</ul>
		{:else}
			<ul class="modulos" aria-label="Módulos">
				{#each motor.modulos as m, i (m.id)}
					{@const visto = motor.progresso.vistos.includes(m.id)}
					<li style:--mod="var(--mod-{m.tom})" style:--ordem={i}>
						<button type="button" onclick={(e) => motor.irPara(m.id, mexer(e))}>
							<span class="tile-mod tile grande">
								<Icone nome={m.icone} tamanho={22} />
								{#if visto}<span class="visto"><Icone nome="check" tamanho={11} /></span>{/if}
							</span>
							<strong>{m.titulo}</strong>
							<span class="quantos">
								{quantos(m)}
								{quantos(m) === 1 ? 'botão' : 'botões'}{#if visto}<span class="visualmente-oculto"
										>, visto</span
									>{/if}
							</span>
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</section>

<style>
	.fundo {
		position: fixed;
		inset: 0;
	}

	.capa {
		position: fixed;
		inset: auto 0 0;
		display: grid;
		align-content: start;
		gap: var(--esp-5);
		max-height: 93dvh;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: var(--esp-5) var(--esp-4) calc(var(--esp-5) + env(safe-area-inset-bottom, 0px));
		border-top: 1px solid var(--cor-linha);
		border-radius: 20px 20px 0 0;
		background: var(--cor-superficie-elevada);
		box-shadow: var(--sombra-3);
		color: var(--cor-texto);
		animation: subir var(--dur-etapa) var(--ease-saida) both;
	}

	@keyframes subir {
		from {
			opacity: 0;
			transform: translateY(20px);
		}
	}

	.fechar {
		position: absolute;
		top: var(--esp-3);
		right: var(--esp-3);
		z-index: 1;
		display: grid;
		place-items: center;
		width: var(--toque-min);
		height: var(--toque-min);
		border: 0;
		border-radius: var(--raio);
		background: transparent;
		color: var(--cor-texto-2);
		cursor: pointer;
	}

	.abertura {
		display: grid;
		justify-items: start;
		gap: var(--esp-2);
	}

	.figura {
		width: 104px;
		min-height: 80px;
	}

	.papel {
		padding: 4px 12px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
		font-size: var(--texto-xs);
		font-weight: 700;
	}

	h2 {
		font-size: var(--texto-2xl);
		font-weight: 800;
		line-height: 1.15;
		text-wrap: balance;
	}

	.abertura p {
		max-width: 46ch;
		line-height: 1.5;
		text-wrap: pretty;
	}

	.numeros {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.acoes {
		display: grid;
		gap: var(--esp-3);
		width: 100%;
		margin-top: var(--esp-2);
	}

	.indice {
		display: grid;
		align-content: start;
		gap: var(--esp-4);
		min-width: 0;
	}

	.busca {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: 48px;
		padding: 0 var(--esp-3);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto-2);
	}

	.busca:focus-within {
		border-color: var(--cor-foco);
		outline: 2px solid var(--cor-foco);
		outline-offset: 1px;
	}

	.busca input {
		flex: 1;
		min-width: 0;
		min-height: 46px;
		border: 0;
		outline: 0;
		background: transparent;
		color: var(--cor-texto);
		font: inherit;
		font-size: 1rem;
	}

	/* O "x" do navegador não tem a cor nem o tamanho de toque do app. */
	.busca input::-webkit-search-cancel-button {
		-webkit-appearance: none;
		appearance: none;
	}

	.limpar {
		display: grid;
		place-items: center;
		width: var(--toque-min);
		height: var(--toque-min);
		margin-right: calc(var(--esp-3) * -1);
		border: 0;
		border-radius: var(--raio);
		background: transparent;
		color: inherit;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li button {
		width: 100%;
		border: 0;
		border-radius: var(--raio);
		background: transparent;
		color: inherit;
		font: inherit;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		transition:
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	li button:active {
		transform: scale(0.96);
	}

	.modulos {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--esp-2) var(--esp-1);
	}

	.modulos li {
		animation: surgir-modulo var(--dur-entrada) var(--ease-saida) both;
		animation-delay: calc(60ms + var(--ordem) * 14ms);
	}

	@keyframes surgir-modulo {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}

	.modulos button {
		display: grid;
		justify-items: center;
		gap: 2px;
		padding: var(--esp-3) var(--esp-1);
		text-align: center;
	}

	.modulos strong {
		margin-top: 6px;
		font-size: var(--texto-sm);
		font-weight: 650;
		line-height: 1.2;
	}

	.quantos {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.tile {
		position: relative;
		width: 36px;
		height: 36px;
	}

	.tile.grande {
		width: 48px;
		height: 48px;
		border-radius: 13px;
	}

	.visto {
		position: absolute;
		right: -5px;
		bottom: -5px;
		display: grid;
		place-items: center;
		width: 20px;
		height: 20px;
		border: 2px solid var(--cor-superficie-elevada);
		border-radius: var(--raio-cheio);
		background: var(--cor-sucesso);
		color: var(--cor-superficie-elevada);
	}

	.achados button {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-height: 56px;
		padding: var(--esp-2);
		text-align: left;
	}

	.achados :global(svg) {
		flex: none;
	}

	.achado {
		flex: 1;
		min-width: 0;
		display: grid;
		line-height: 1.3;
	}

	.achado strong {
		font-size: 0.9375rem;
	}

	.achado span,
	.nada {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.nada {
		padding: var(--esp-3) var(--esp-2);
		line-height: 1.45;
	}

	button:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	@media (hover: hover) and (pointer: fine) {
		li button:hover,
		.fechar:hover {
			background: var(--cor-superficie-2);
		}
	}

	@media (min-width: 960px) {
		.fundo {
			display: grid;
		}

		.capa {
			inset: 50% auto auto 50%;
			grid-template-columns: 290px minmax(0, 1fr);
			gap: var(--esp-6);
			width: min(940px, calc(100vw - 64px));
			max-height: min(680px, calc(100dvh - 48px));
			margin: 0;
			padding: var(--esp-6);
			border: 1px solid var(--cor-linha);
			border-radius: 20px;
			translate: -50% -50%;
		}

		.abertura {
			align-content: start;
		}

		.figura {
			width: 148px;
			min-height: 120px;
		}

		.indice {
			padding-top: var(--esp-5);
		}

		.modulos {
			grid-template-columns: repeat(5, minmax(0, 1fr));
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.capa,
		.modulos li {
			animation: none;
		}
		li button:active {
			transform: none;
		}
	}
</style>
