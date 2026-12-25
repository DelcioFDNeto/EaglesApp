<script lang="ts">
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Icone from '$ui/Icone.svelte';
	import { ROTULO_FOCO_DRAFT } from '$shared/atributos';
	import { NAIPES, naipesDe, timeDaPessoa } from '$shared/draft';
	import AcoesDoDraft from './AcoesDoDraft.svelte';
	import CartaDraft from './CartaDraft.svelte';
	import Estreia from './Estreia.svelte';
	import ResultadoDoDraft from './ResultadoDoDraft.svelte';
	import type { EstadoDoDraft } from './estado.svelte';
	import type { DraftSalvo } from './tipos';

	/**
	 * Em que time caí? O Draft mais recente abre a tela, fechado até a pessoa ver; depois, a carta
	 * dela e os Drafts anteriores. Para quem lidera, o próximo passo vem antes de tudo.
	 */
	let {
		estado,
		pedido = null,
		revelando = null,
		aoRevelar,
		aoAvaliar,
		aoMontar,
		aoAbrirCarta,
		aoAbrirNaMesa
	}: {
		estado: EstadoDoDraft;
		/** O Draft do link do convite (`?draft=`). */
		pedido?: string | null;
		/** O Draft cuja cena está sendo baixada. */
		revelando?: string | null;
		aoRevelar: (draft: DraftSalvo, apresentar?: boolean) => void;
		aoAvaliar: () => void;
		aoMontar: () => void;
		/** `lista` são as pessoas do mesmo time, para passar de uma carta à outra. */
		aoAbrirCarta: (id: string, origem: HTMLElement, lista: string[]) => void;
		aoAbrirNaMesa: (draft: DraftSalvo) => void;
	} = $props();

	const doLink = $derived(estado.salvos.find((d) => d.id === pedido));
	const atual = $derived(doLink ?? estado.salvos[0]);
	const anteriores = $derived(estado.salvos.filter((d) => d.id !== atual?.id));
	const linkVencido = $derived(Boolean(pedido) && !doLink);
	const meusNaipes = $derived(estado.eu ? naipesDe(estado.eu.atributos) : []);

	const totalDe = (d: DraftSalvo) => d.times.reduce((n, t) => n + t.membros.length, 0);
	const estou = (d: DraftSalvo) => timeDaPessoa(d.times, estado.euId) !== -1;

	function abrirDoTime(d: DraftSalvo, id: string, origem: HTMLElement) {
		const time = d.times[timeDaPessoa(d.times, id)];
		aoAbrirCarta(id, origem, time?.membros.map((m) => m.personId) ?? [id]);
	}

	function quando(iso: string) {
		return new Date(iso).toLocaleDateString('pt-BR', {
			day: 'numeric',
			month: 'long',
			year: 'numeric'
		});
	}
</script>

{#if linkVencido}
	<Aviso tom="aviso">
		O Draft desse link foi removido.{#if atual}{' '}Este é o mais recente.{/if}
	</Aviso>
{/if}

{#if estado.podeAvaliar && estado.porAvaliar.length > 0}
	{@const n = estado.porAvaliar.length}
	<section class="passo">
		<p>
			<strong>{n === 1 ? 'Falta avaliar 1 pessoa.' : `Falta avaliar ${n} pessoas.`}</strong>
			Sem as quatro notas, a pessoa entra nos times com peso neutro e o equilíbrio fica menos certo.
		</p>
		<Botao variante="secundario" onclick={aoAvaliar}>
			{n === 1 ? 'Avaliar agora' : 'Avaliar em sequência'}
		</Botao>
	</section>
{/if}

{#if !atual}
	{#if estado.podeSalvar}
		<Estreia
			titulo="Monte o primeiro Draft"
			detalhe="Você escolhe quem joga e quantos times; o app divide todo mundo por igual. Depois, cada um descobre o próprio time numa revelação."
		>
			<Botao onclick={aoMontar}>Montar os times</Botao>
		</Estreia>
	{:else}
		<Estreia
			titulo="Nenhum Draft por enquanto"
			detalhe="Quando a liderança montar os times da próxima gincana, é aqui que você descobre em qual caiu."
		>
			<Botao variante="secundario" onclick={aoMontar}>Montar uns times de teste</Botao>
		</Estreia>
	{/if}
{:else if !estado.jaViu(atual.id)}
	<Estreia
		titulo={atual.titulo}
		cartas={atual.times.length}
		detalhe={estou(atual)
			? `${atual.times.length} times, ${totalDe(atual)} pessoas. O seu já está decidido.`
			: `${atual.times.length} times, ${totalDe(atual)} pessoas.`}
	>
		<Botao carregando={revelando === atual.id} onclick={() => aoRevelar(atual)}>
			{estou(atual) ? 'Revelar meu time' : 'Ver a revelação'}
		</Botao>
		<Botao variante="secundario" onclick={() => estado.marcarVisto(atual.id)}>Ver os times</Botao>
	</Estreia>
	{#if estado.podeSalvar}
		<AcoesDoDraft
			draft={atual}
			{estado}
			discretas
			aoRevelar={(apresentar) => aoRevelar(atual, apresentar)}
			aoAbrirNaMesa={() => aoAbrirNaMesa(atual)}
		/>
	{/if}
{:else}
	<section class="draft surgir" aria-label={atual.titulo}>
		<header>
			<h2>{atual.titulo}</h2>
			<p>
				{quando(atual.criadoEm)}. {ROTULO_FOCO_DRAFT[atual.foco] ??
					atual.foco}{#if atual.criadoPor}, por {atual.criadoPor}{/if}.
				{#if atual.observacao}<span class="recado">{atual.observacao}</span>{/if}
			</p>
		</header>
		<ResultadoDoDraft
			draft={atual}
			pessoas={estado.porId}
			euId={estado.euId}
			aoAbrir={(id, origem) => abrirDoTime(atual, id, origem)}
		/>
		<AcoesDoDraft
			draft={atual}
			{estado}
			aoRevelar={(apresentar) => aoRevelar(atual, apresentar)}
			aoAbrirNaMesa={() => aoAbrirNaMesa(atual)}
		/>
	</section>
{/if}

{#if estado.eu}
	{@const eu = estado.eu}
	<section class="minha" aria-labelledby="titulo-minha-carta">
		<button
			type="button"
			class="carta-botao tema-escuro"
			aria-label="Abrir a sua carta"
			onclick={(e) => aoAbrirCarta(eu.id, e.currentTarget, [eu.id])}
		>
			<CartaDraft pessoa={eu} imediata />
		</button>
		<div>
			<h2 id="titulo-minha-carta">Sua carta</h2>
			{#if meusNaipes.length}
				<p>
					Seu naipe é <strong>{meusNaipes.map((n) => NAIPES[n].rotulo).join(' e ')}</strong>.
					{meusNaipes.map((n) => NAIPES[n].explica).join(' ')}
				</p>
				<Botao
					variante="secundario"
					onclick={(e) => aoAbrirCarta(eu.id, e.currentTarget as HTMLElement, [eu.id])}
				>
					Ver minha carta
				</Botao>
			{:else}
				<p>
					Ela ainda não tem naipe. Quando a liderança avaliar os seus quatro atributos, a carta
					ganha cor e mostra no que você é melhor.
				</p>
				<Botao variante="secundario" href="/perfil">Completar meus dados</Botao>
			{/if}
		</div>
	</section>
{/if}

{#if anteriores.length}
	<section aria-labelledby="titulo-anteriores">
		<h2 id="titulo-anteriores">Drafts anteriores</h2>
		<ul class="anteriores">
			{#each anteriores as d (d.id)}
				{@const meu = d.times[timeDaPessoa(d.times, estado.euId)]}
				<li>
					<details>
						<summary>
							<span class="qual">
								<strong>{d.titulo}</strong>
								<span>{quando(d.criadoEm)}. {d.times.length} times.</span>
							</span>
							{#if meu}<span class="meu-time">{meu.nome}</span>{/if}
							<Icone nome="chevron_direita" tamanho={16} />
						</summary>
						<div class="dentro">
							{#if d.observacao}<p class="recado">{d.observacao}</p>{/if}
							<ResultadoDoDraft
								draft={d}
								pessoas={estado.porId}
								euId={estado.euId}
								aoAbrir={(id, origem) => abrirDoTime(d, id, origem)}
							/>
							<AcoesDoDraft
								draft={d}
								{estado}
								aoRevelar={(apresentar) => aoRevelar(d, apresentar)}
								aoAbrirNaMesa={() => aoAbrirNaMesa(d)}
							/>
						</div>
					</details>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	h2 {
		margin: 0;
		font-size: var(--texto-xl);
	}

	p {
		margin: 0;
	}

	.passo {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3) var(--esp-5);
		padding: var(--esp-4);
		border: 1px solid var(--cor-marca-borda);
		border-radius: var(--raio-lg);
		background: var(--cor-marca-suave);
	}

	.passo p {
		flex: 1 1 300px;
	}

	.draft {
		display: flex;
		flex-direction: column;
		gap: var(--esp-5);
	}

	.draft header p {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.recado {
		display: block;
		margin-top: var(--esp-1);
		color: var(--cor-texto);
		overflow-wrap: anywhere;
	}

	.minha {
		display: grid;
		grid-template-columns: minmax(108px, 150px) minmax(0, 1fr);
		align-items: center;
		gap: var(--esp-4);
		padding-block: var(--esp-5);
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.minha div {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--esp-2);
	}

	.minha p {
		max-width: 56ch;
		color: var(--cor-texto-2);
		text-wrap: pretty;
	}

	.minha strong {
		color: var(--cor-texto);
	}

	.carta-botao {
		display: block;
		width: 100%;
		padding: 0;
		border: 0;
		border-radius: 7% / 5%;
		background: none;
		cursor: pointer;
		transition: transform var(--dur-toque) var(--ease-saida);
	}

	.carta-botao:active {
		transform: scale(0.97);
	}

	.anteriores {
		margin: var(--esp-3) 0 0;
		padding: 0;
		border-top: 1px solid var(--cor-linha-sutil);
		list-style: none;
	}

	.anteriores li {
		border-bottom: 1px solid var(--cor-linha-sutil);
	}

	summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
		min-height: 60px;
		padding-block: var(--esp-2);
		cursor: pointer;
	}

	.qual {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	summary > :global(svg) {
		flex: none;
		color: var(--cor-texto-3);
		transition: transform var(--dur-rapida) var(--ease-saida);
	}

	details[open] summary > :global(svg) {
		transform: rotate(90deg);
	}

	.qual span {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.meu-time {
		flex: none;
		max-width: 45%;
		padding: 4px 12px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca-suave);
		color: var(--cor-texto);
		font-size: var(--texto-sm);
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.dentro {
		display: flex;
		flex-direction: column;
		gap: var(--esp-5);
		padding-block: var(--esp-3) var(--esp-5);
	}
</style>
