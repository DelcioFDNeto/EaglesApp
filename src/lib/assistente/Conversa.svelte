<script lang="ts">
	import { onDestroy, tick, type Snippet } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Icone from '$ui/Icone.svelte';
	import { NOME_DO_ASSISTENTE } from '$shared/assistente';
	import { MAX_MENSAGEM } from '$shared/conversa-ia';
	import AsaInteiro from './AsaInteiro.svelte';
	import BarraDaVoz from './BarraDaVoz.svelte';
	import { conversa } from './estado-conversa.svelte';
	import { painel } from './estado-painel.svelte';
	import { Voz } from './estado-voz.svelte';
	import { naSuaFrente, podeEnviar } from './historico';
	import MensagemChat from './MensagemChat.svelte';
	import RostoDoAsa from './RostoDoAsa.svelte';

	/**
	 * A conversa com o assistente: mensagens, sugestões e campo. Na tela do
	 * Assistente ela cresce com a página; no painel (`embutida`), as mensagens
	 * rolam por dentro e o campo fica embaixo.
	 */
	let {
		sugestoes,
		podeConversar,
		encontro = undefined,
		embutida = false,
		atalhos = undefined
	}: {
		sugestoes: readonly string[];
		podeConversar: boolean;
		/** O da página aberta por baixo do painel: "quem vai?" é dele. */
		encontro?: string;
		embutida?: boolean;
		/** Entre a conversa e o campo. */
		atalhos?: Snippet;
	} = $props();

	let texto = $state('');
	let campo: HTMLTextAreaElement | undefined = $state();
	let microfone: HTMLButtonElement | undefined = $state();
	let compositor: HTMLElement | undefined = $state();
	let lista: HTMLElement | undefined = $state();
	let fim: HTMLElement | undefined = $state();

	// Fallback para Safari iOS < 18.2, onde `field-sizing: content` ainda não existe.
	const suportaFieldSizing =
		typeof CSS !== 'undefined' && typeof CSS.supports === 'function'
			? CSS.supports('field-sizing', 'content')
			: true;

	$effect(() => {
		void texto;
		if (!campo || suportaFieldSizing) return;
		campo.style.height = 'auto';
		campo.style.height = `${Math.min(campo.scrollHeight, 160)}px`;
	});

	const avisoRestantes = $derived.by(() => {
		const n = conversa.restantes;
		if (n === null || n > 5) return null;
		if (n === 0) return 'Acabaram as mensagens de hoje. Volte amanhã.';
		return n === 1 ? 'Resta 1 mensagem hoje.' : `Restam ${n} mensagens hoje.`;
	});

	// --- A espera ---------------------------------------------------------------
	let segundos = $state(0);
	$effect(() => {
		if (!conversa.enviando) return;
		const relogio = setInterval(() => segundos++, 1000);
		return () => {
			clearInterval(relogio);
			segundos = 0;
		};
	});
	/** Depois de 1 segundo: antes disso, o segundo toque em "Enviar" pararia a resposta. */
	const daParaParar = $derived(conversa.enviando && segundos >= 1);
	const espera = $derived.by(() => {
		const n = conversa.naFrente;
		if (n > 0) return naSuaFrente(n);
		return segundos < 8 ? 'Pensando…' : 'Ainda pensando… Pode usar o app enquanto isso.';
	});

	// --- Rolagem ----------------------------------------------------------------
	// O fim da conversa fica à vista, menos para quem subiu para ler.
	let noFim = true;
	const alvo = $derived(embutida ? fim : compositor);
	$effect.pre(() => {
		void [conversa.mensagens.length, conversa.enviando, conversa.chegando];
		const limite = (embutida ? lista?.getBoundingClientRect().bottom : undefined) ?? innerHeight;
		noFim = !alvo || alvo.getBoundingClientRect().top <= limite + 32;
	});
	$effect(() => {
		const ultima = conversa.mensagens.at(-1);
		const escrevendo = conversa.chegando !== '';
		void conversa.enviando;
		if (!ultima || !(noFim || (ultima.papel === 'pessoa' && !escrevendo))) return;
		const suave = !escrevendo && !matchMedia('(prefers-reduced-motion: reduce)').matches;
		const behavior = suave ? 'smooth' : 'auto';
		const cartao = ultima.papel === 'assistente' && ultima.tipo === 'acao';
		void tick().then(() => {
			const maior = cartao && !conversa.enviando ? cartaoQueNaoCabe() : null;
			if (maior) maior.scrollIntoView({ block: 'start', behavior });
			else alvo?.scrollIntoView({ block: 'nearest', behavior });
		});
	});

	/** O cabeçalho e a barra do celular, com as margens. */
	const MOLDURA = 140;
	/** O cartão mais alto que o espaço aparece desde o começo, para ler de cima para baixo. */
	function cartaoQueNaoCabe(): Element | null {
		const ultimo = lista?.querySelector('.mensagens > :last-child');
		if (!ultimo || !alvo || !lista) return null;
		const altura = alvo.getBoundingClientRect().bottom - ultimo.getBoundingClientRect().top;
		return altura > (embutida ? lista.clientHeight : innerHeight - MOLDURA) ? ultimo : null;
	}

	/** Quem abre um encontro no meio da conversa vê o que dá para perguntar dele. */
	const chegouAoEncontro = $derived(
		encontro !== undefined &&
			!conversa.enviando &&
			conversa.mensagens.findLast((m) => m.papel === 'pessoa')?.encontro !== encontro
	);

	/** Quem usa teclado continua no campo. No celular não: abriria o teclado por cima da resposta. */
	const temTeclado = () => matchMedia('(pointer: fine)').matches;
	function voltarAoCampo() {
		if (temTeclado()) campo?.focus();
	}

	// --- A voz ------------------------------------------------------------------
	/** O que veio da voz e a pessoa ainda não enviou: nome de gente é onde o Asa mais erra. */
	let daVoz = $state(false);
	const voz = new Voz((dito) => {
		texto = [texto.trim(), dito].filter(Boolean).join(' ');
		daVoz = true;
	});
	const aVista = $derived(!embutida || painel.aberto);
	$effect(() => {
		if (aVista) void voz.conferir();
		else voz.cancelar();
	});
	onDestroy(() => voz.cancelar());

	/** Quando a barra sai, o foco volta a quem está no lugar dela. */
	let falando = false;
	$effect(() => {
		const parou = voz.situacao === 'parada';
		if (parou && falando && aVista) {
			void tick().then(() => (temTeclado() ? campo : microfone)?.focus({ preventScroll: true }));
		}
		falando = !parou;
	});

	const nota = $derived.by(() => {
		if (voz.situacao !== 'parada') return 'Sua voz vai só ao nosso servidor e não fica guardada.';
		const letras = texto.trim().length;
		if (letras > MAX_MENSAGEM) {
			return `Ficou com ${letras} letras, e cabem ${MAX_MENSAGEM}. Encurte antes de enviar.`;
		}
		return daVoz && letras > 0 ? 'Confira antes de enviar.' : null;
	});

	async function enviar(mensagem: string) {
		if (!podeConversar || !podeEnviar(mensagem, conversa.enviando)) return;
		texto = '';
		daVoz = false;
		voltarAoCampo();
		await conversa.enviar(mensagem, encontro);
	}

	function parar(e: MouseEvent) {
		// O botão vira "Enviar" ainda neste toque, e mandaria de volta a pergunta que voltou ao campo.
		e.preventDefault();
		const pergunta = conversa.parar();
		if (pergunta && !texto) texto = pergunta;
		voltarAoCampo();
	}

	function aoTeclar(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
			e.preventDefault();
			void enviar(texto);
		}
	}
</script>

{#snippet perguntas(rotulo: string)}
	{#if podeConversar}
		<ul class="sugestoes" aria-label={rotulo}>
			{#each sugestoes as s (s)}
				<li>
					<button type="button" class="sugestao" onclick={() => enviar(s)}>{s}</button>
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}

<div class="conversa" class:embutida>
	<div class="lista" bind:this={lista} aria-live="polite" aria-relevant="additions">
		{#if conversa.mensagens.length === 0}
			<div class="oi">
				<div class="figura"><AsaInteiro gesto="oi" /></div>
				<h2>Oi, sou o {NOME_DO_ASSISTENTE}</h2>
				<p>
					Pergunte sobre o app, a Bíblia ou a equipe, ou peça: “confirma que eu vou”.
					{#if voz.disponivel}Se preferir falar, toque no microfone.{/if}
				</p>
			</div>
			{@render perguntas('Sugestões de pergunta')}
		{:else}
			<ol class="mensagens" aria-label="Conversa com o {NOME_DO_ASSISTENTE}">
				{#each conversa.mensagens as m (m.id)}
					<MensagemChat mensagem={m} />
				{/each}
				{#if conversa.chegando}
					<MensagemChat
						mensagem={{
							id: 'chegando',
							papel: 'assistente',
							tipo: 'resposta',
							texto: conversa.chegando,
							aviso: null
						}}
						chegando
					/>
				{:else if conversa.enviando}
					<li class="pensando">
						<RostoDoAsa tamanho={32} />
						<span class="pontos" aria-hidden="true"></span>{espera}
					</li>
				{/if}
			</ol>
		{/if}
		<div bind:this={fim}></div>
	</div>

	{@render atalhos?.()}
	{#if conversa.mensagens.length > 0 && chegouAoEncontro}
		{@render perguntas('Sobre este encontro')}
	{/if}

	{#if avisoRestantes}
		<p class="restantes" role="status" aria-live="polite">{avisoRestantes}</p>
	{/if}

	<form
		class="compositor"
		bind:this={compositor}
		onsubmit={(e) => {
			e.preventDefault();
			void enviar(texto);
		}}
	>
		{#if voz.situacao !== 'parada'}
			<BarraDaVoz {voz} />
		{:else}
			<textarea
				bind:this={campo}
				aria-label="Mensagem"
				placeholder="Escreva sua mensagem"
				rows="1"
				maxlength={MAX_MENSAGEM}
				bind:value={texto}
				onkeydown={aoTeclar}
				disabled={!podeConversar}
				data-foco-inicial={temTeclado() ? '' : undefined}
			></textarea>
			{#if voz.disponivel && podeConversar}
				<button
					type="button"
					class="falar"
					bind:this={microfone}
					aria-label="Falar"
					title="Falar"
					disabled={conversa.enviando}
					onclick={() => void voz.comecar()}
				>
					<Icone nome="microfone" />
				</button>
			{/if}
			<Botao
				tipo={daParaParar ? 'button' : 'submit'}
				variante={daParaParar ? 'secundario' : 'primario'}
				onclick={daParaParar ? parar : undefined}
				desabilitado={!podeConversar || (!conversa.enviando && !podeEnviar(texto, false))}
				carregando={conversa.enviando && !daParaParar}
			>
				{daParaParar ? 'Parar' : 'Enviar'}
			</Botao>
		{/if}
	</form>
	{#if voz.erro}
		<Aviso tom="erro">
			<div class="falhou">
				<p>{voz.erro}</p>
				{#if voz.daParaRepetir}
					<Botao variante="secundario" tamanho="compacto" onclick={() => void voz.repetir()}>
						Tentar de novo
					</Botao>
				{/if}
			</div>
		</Aviso>
	{:else if nota}
		<p class="nota" role="status">{nota}</p>
	{/if}
</div>

<style>
	.conversa {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}
	.embutida {
		min-height: 0;
		flex: 1;
		gap: var(--esp-3);
	}
	.embutida .lista {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding-block: var(--esp-4) var(--esp-1);
	}
	/* No meio do espaço que sobra; sem espaço, rola desde o começo. */
	.embutida .oi {
		margin-top: auto;
	}
	.embutida .lista .sugestoes {
		margin-bottom: auto;
	}
	.oi {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		padding-top: var(--esp-2);
	}
	.figura {
		width: clamp(72px, 21dvh, 160px);
	}
	.oi h2 {
		margin-top: var(--esp-2);
		font-size: var(--texto-lg);
		font-weight: 700;
	}
	.oi p {
		margin: 0;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	.lista .sugestoes {
		margin-top: var(--esp-4);
	}
	.sugestoes {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--esp-2);
	}
	.sugestao {
		min-height: var(--toque-min);
		padding: var(--esp-2) var(--esp-4);
		border-radius: var(--raio-cheio);
		border: 1px solid var(--cor-linha-forte);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font: inherit;
		font-size: var(--texto-sm);
		cursor: pointer;
		transition:
			background var(--dur-rapida) var(--ease-movimento),
			border-color var(--dur-rapida) var(--ease-movimento);
	}
	.sugestao:hover {
		border-color: var(--cor-marca-borda);
		background: var(--cor-marca-suave);
	}
	.sugestao:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}
	.mensagens {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}
	/* Abaixo do cabeçalho do celular. */
	.mensagens > :global(li) {
		scroll-margin-top: calc(56px + var(--esp-2));
	}
	.embutida .mensagens > :global(li) {
		scroll-margin-top: var(--esp-2);
	}
	.pensando {
		align-self: flex-start;
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	.pontos {
		flex: none;
		width: 1.5rem;
		height: 0.5rem;
		background: radial-gradient(circle, var(--mod-assistente) 2px, transparent 3px) 0 50% / 0.5rem
			0.5rem repeat-x;
		animation: pulsar 1.2s ease-in-out infinite;
	}
	@keyframes pulsar {
		50% {
			opacity: 0.35;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.pontos {
			animation: none;
		}
	}
	.restantes {
		margin: 0;
		text-align: center;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	.compositor {
		display: flex;
		align-items: flex-end;
		gap: var(--esp-2);
		padding: var(--esp-2);
		/* Acima da barra inferior do celular. */
		scroll-margin-bottom: calc(
			var(--altura-barra, 0px) + env(safe-area-inset-bottom, 0px) + var(--esp-3)
		);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio-lg);
	}
	.compositor:focus-within {
		border-color: var(--cor-foco);
	}
	.compositor textarea {
		flex: 1;
		min-width: 0;
		min-height: var(--toque-min);
		max-height: 10rem;
		padding: var(--esp-2);
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		resize: none;
		field-sizing: content;
	}
	.compositor textarea:focus {
		outline: none;
	}
	.falar {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: var(--toque-min);
		height: var(--toque-min);
		border: 0;
		border-radius: var(--raio);
		background: transparent;
		color: var(--cor-texto-2);
		cursor: pointer;
		transition:
			background-color var(--transicao),
			color var(--transicao);
	}
	.falar:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}
	.falar:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	@media (hover: hover) and (pointer: fine) {
		.falar:hover:not(:disabled) {
			background: var(--cor-superficie-2);
			color: var(--cor-texto);
		}
	}
	/* Perto do campo a que se refere. */
	.nota {
		margin: calc(-1 * var(--esp-1)) 0 0;
		padding-inline: var(--esp-2);
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	.falhou {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--esp-2);
	}
	.falhou p {
		margin: 0;
	}

	@media (forced-colors: active) {
		.compositor textarea:focus {
			outline: 1px solid CanvasText;
			outline-offset: 0;
		}
	}
</style>
