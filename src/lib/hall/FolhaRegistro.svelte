<script lang="ts">
	import { tick, untrack } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Gaveta from '$ui/Gaveta.svelte';
	import Icone from '$ui/Icone.svelte';
	import Segmentos from '$ui/Segmentos.svelte';
	import { LIMITE_MEMBROS } from '$shared/hall/regras';
	import type { PessoaParaIndicarApi } from '$shared/hall/tipos';
	import FotoDoNome from './FotoDoNome.svelte';
	import {
		chaveDoNome,
		fotoAoDigitar,
		paraBusca,
		type EstadoFotoDoNome,
		type FotoLocal,
		type MembroLocal,
		type RegistroLocal
	} from './edicao-local';

	let {
		aberta = $bindable(false),
		registro,
		pessoas,
		jaNaCategoria = [],
		fotosDosNomes,
		aoSalvar
	}: {
		aberta: boolean;
		/** O registro a editar; `null` para um registro novo. */
		registro: RegistroLocal | null;
		pessoas: PessoaParaIndicarApi[];
		/** Pessoas que já estão em outro registro da mesma categoria. */
		jaNaCategoria?: string[];
		/** A foto de cada nome digitado da premiação (por `chaveDoNome`), para trazer junto. */
		fotosDosNomes: ReadonlyMap<string, FotoLocal>;
		aoSalvar: (dados: { nomeGrupo: string; membros: MembroLocal[] }) => void;
	} = $props();

	type Modo = 'pessoa' | 'nome' | 'grupo';
	type Escolhida = { pessoaId: string; nome: string };

	const MODOS: { valor: Modo; rotulo: string }[] = [
		{ valor: 'pessoa', rotulo: 'Pessoa' },
		{ valor: 'nome', rotulo: 'Nome digitado' },
		{ valor: 'grupo', rotulo: 'Grupo' }
	];
	const MAX_RESULTADOS = 8;
	const uid = $props.id();

	let modo = $state<Modo>('pessoa');
	let busca = $state('');
	let escolhida = $state<Escolhida | null>(null);
	let nomeDigitado = $state('');
	let membros = $state<MembroLocal[]>([]);
	let nomeAvulso = $state('');
	let nomeGrupo = $state('');
	let erro = $state<string | null>(null);

	// A foto do nome digitado (modo "Nome digitado") e os envios em andamento.
	const SEM_FOTO: EstadoFotoDoNome = { foto: null, origem: null, chave: '' };
	let estadoFoto = $state<EstadoFotoDoNome>(SEM_FOTO);
	let enviandoNome = $state(false);
	let enviandoGrupo = $state<boolean[]>([]);
	const enviandoFoto = $derived(enviandoNome || enviandoGrupo.some(Boolean));
	// Conta as aberturas da folha: a foto que chega de uma abertura anterior (a folha foi
	// fechada no meio do envio) é descartada, e não cai no registro aberto agora.
	let abertura = $state(0);

	let abridor: HTMLElement | null = null;

	// Cada abertura começa do registro escolhido (ou do zero) e, ao fechar, o foco volta para
	// quem abriu: a gaveta não faz isso sozinha.
	$effect(() => {
		if (aberta) {
			untrack(() => {
				abridor = document.activeElement instanceof HTMLElement ? document.activeElement : null;
				comecar(registro);
			});
		} else if (abridor) {
			const el = abridor;
			abridor = null;
			void tick().then(() => {
				if (el.isConnected) el.focus();
			});
		}
	});

	function comecar(r: RegistroLocal | null) {
		busca = '';
		nomeAvulso = '';
		erro = null;
		escolhida = null;
		nomeDigitado = '';
		membros = [];
		nomeGrupo = '';
		estadoFoto = SEM_FOTO;
		enviandoNome = false;
		enviandoGrupo = [];
		abertura += 1;
		if (!r) {
			modo = 'pessoa';
			return;
		}
		if (r.membros.length > 1) {
			modo = 'grupo';
			membros = r.membros.map((m) => ({ ...m }));
			nomeGrupo = r.nomeGrupo;
			return;
		}
		const [m] = r.membros;
		if (m && 'pessoaId' in m) {
			modo = 'pessoa';
			escolhida = { pessoaId: m.pessoaId, nome: m.nome };
		} else {
			modo = 'nome';
			nomeDigitado = m?.nome ?? '';
			// A foto que o registro já tem fica, mesmo que o nome mude.
			const foto = m?.foto ?? null;
			estadoFoto = { foto, origem: foto ? 'enviada' : null, chave: chaveDoNome(nomeDigitado) };
		}
	}

	/** A cada letra: traz a foto do mesmo nome em outro registro, sem desfazer a escolha à mão. */
	function digitarNome(e: Event) {
		estadoFoto = fotoAoDigitar(
			estadoFoto,
			(e.currentTarget as HTMLInputElement).value,
			fotosDosNomes
		);
	}

	function mudarFotoDoNome(foto: FotoLocal | null) {
		estadoFoto = {
			foto,
			origem: foto ? 'enviada' : 'removida',
			chave: chaveDoNome(nomeDigitado)
		};
	}

	function mudarFotoDoMembro(m: MembroLocal, foto: FotoLocal | null) {
		if (!('pessoaId' in m)) m.foto = foto;
	}

	/**
	 * Quem já estava no registro vira o primeiro membro quando ele passa a ser um grupo: o nome
	 * digitado (com a foto) ou a pessoa escolhida. Durante um envio de foto, o modo não muda.
	 */
	function trocarModo(novo: Modo) {
		if (novo === modo || enviandoFoto) return;
		erro = null;
		if (novo === 'grupo' && membros.length === 0) {
			const nome = nomeDigitado.trim();
			if (modo === 'nome' && nome) membros = [{ nome, foto: estadoFoto.foto }];
			else if (escolhida) membros = [{ ...escolhida }];
		}
		modo = novo;
	}

	// ---- Busca --------------------------------------------------------------------------
	const indice = $derived(pessoas.map((p) => ({ ...p, chave: paraBusca(p.nome) })));
	const noGrupo = $derived(new Set(membros.flatMap((m) => ('pessoaId' in m ? [m.pessoaId] : []))));
	const ocupadas = $derived(new Set(jaNaCategoria));
	const resultados = $derived.by(() => {
		const termo = paraBusca(busca);
		if (!termo) return [];
		return indice
			.filter((p) => p.chave.includes(termo) && !(modo === 'grupo' && noGrupo.has(p.id)))
			.slice(0, MAX_RESULTADOS);
	});
	const grupoCheio = $derived(membros.length >= LIMITE_MEMBROS);

	async function voltarParaBusca() {
		busca = '';
		await tick();
		document.getElementById(`${uid}-busca`)?.focus();
	}

	function tocarPessoa(p: PessoaParaIndicarApi) {
		erro = null;
		if (modo === 'grupo') {
			if (grupoCheio) return;
			membros = [...membros, { pessoaId: p.id, nome: p.nome }];
		} else {
			escolhida = { pessoaId: p.id, nome: p.nome };
		}
		void voltarParaBusca();
	}

	function teclarNaBusca(e: KeyboardEvent) {
		// Enter escolhe o primeiro resultado em vez de salvar o registro pela metade.
		if (e.key !== 'Enter') return;
		e.preventDefault();
		const primeiro = resultados.find((p) => !ocupadas.has(p.id));
		if (primeiro) tocarPessoa(primeiro);
	}

	// ---- Grupo --------------------------------------------------------------------------
	function adicionarNomeAvulso(): boolean {
		const nome = nomeAvulso.trim();
		if (!nome) {
			erro = 'Digite o nome antes de adicionar.';
			return false;
		}
		if (grupoCheio) return false;
		// O mesmo nome já com foto em outro registro da premiação traz a foto junto.
		membros = [...membros, { nome, foto: fotosDosNomes.get(chaveDoNome(nome)) ?? null }];
		nomeAvulso = '';
		erro = null;
		return true;
	}

	function teclarNoAvulso(e: KeyboardEvent) {
		if (e.key !== 'Enter') return;
		e.preventDefault();
		adicionarNomeAvulso();
	}

	async function tirarMembro(i: number) {
		membros = membros.filter((_, j) => j !== i);
		await tick();
		document.getElementById(`${uid}-busca`)?.focus();
	}

	// ---- Salvar -------------------------------------------------------------------------
	function salvar(e: SubmitEvent) {
		e.preventDefault();
		if (enviandoFoto) return;
		let dados: { nomeGrupo: string; membros: MembroLocal[] } | null = null;
		if (modo === 'pessoa') {
			if (!escolhida) erro = 'Escolha a pessoa.';
			else if (ocupadas.has(escolhida.pessoaId)) erro = 'Esta pessoa já está nesta categoria.';
			else dados = { nomeGrupo: '', membros: [{ ...escolhida }] };
		} else if (modo === 'nome') {
			const nome = nomeDigitado.trim();
			if (!nome) erro = 'Digite o nome.';
			else dados = { nomeGrupo: '', membros: [{ nome, foto: estadoFoto.foto }] };
		} else {
			// Um nome digitado e não adicionado entra junto: é o que a pessoa quis.
			if (nomeAvulso.trim() && !grupoCheio) adicionarNomeAvulso();
			const repetida = membros.find((m) => 'pessoaId' in m && ocupadas.has(m.pessoaId));
			if (membros.length < 2) erro = 'Um grupo tem ao menos 2 pessoas.';
			else if (repetida) erro = `${repetida.nome} já está nesta categoria.`;
			else dados = { nomeGrupo: nomeGrupo.trim(), membros: membros.map((m) => ({ ...m })) };
		}
		if (!dados) return;
		aoSalvar(dados);
		aberta = false;
	}
</script>

<Gaveta bind:aberta titulo={registro ? 'Editar registro' : 'Novo registro'}>
	<form class="folha" novalidate onsubmit={salvar}>
		<Segmentos
			opcoes={MODOS}
			bind:valor={() => modo, trocarModo}
			rotuloGrupo="Quem está no registro"
			papel="radiogroup"
			desabilitado={enviandoFoto}
		/>

		{#if modo === 'nome'}
			<Campo
				id="{uid}-nome"
				rotulo="Nome"
				bind:valor={nomeDigitado}
				maxlength={60}
				autocomplete="off"
				ajuda="Para quem não tem cadastro no app, como alguém que já saiu."
				oninput={digitarNome}
			/>
			<FotoDoNome
				nome={nomeDigitado.trim()}
				foto={estadoFoto.foto}
				{abertura}
				bind:enviando={enviandoNome}
				aoMudar={mudarFotoDoNome}
				aoErro={(mensagem) => (erro = mensagem)}
			/>
		{:else}
			{#if modo === 'pessoa' && escolhida}
				<ul class="escolhidos" aria-label="Pessoa escolhida">
					<li class="pilula">
						<span>{escolhida.nome}</span>
						<button
							type="button"
							class="tirar"
							aria-label="Tirar {escolhida.nome}"
							onclick={() => {
								escolhida = null;
								void voltarParaBusca();
							}}
						>
							<Icone nome="fechar" tamanho={14} />
						</button>
					</li>
				</ul>
			{:else if modo === 'grupo' && membros.length > 0}
				<ul class="escolhidos" aria-label="Pessoas do grupo">
					{#each membros as m, i ('pessoaId' in m ? m.pessoaId : `nome-${i}-${m.nome}`)}
						<li class="pilula" class:sem-cadastro={!('pessoaId' in m)}>
							<span>{m.nome}</span>
							<button
								type="button"
								class="tirar"
								aria-label="Tirar {m.nome}"
								disabled={enviandoFoto}
								onclick={() => tirarMembro(i)}
							>
								<Icone nome="fechar" tamanho={14} />
							</button>
						</li>
					{/each}
				</ul>
				{#if membros.some((m) => !('pessoaId' in m))}
					<ul class="fotos" aria-label="Fotos de quem não tem cadastro">
						{#each membros as m, i ('pessoaId' in m ? m.pessoaId : `nome-${i}-${m.nome}`)}
							{#if !('pessoaId' in m)}
								<li>
									<FotoDoNome
										comNome
										nome={m.nome}
										foto={m.foto ?? null}
										{abertura}
										bind:enviando={
											() => enviandoGrupo[i] ?? false, (valor) => (enviandoGrupo[i] = valor)
										}
										aoMudar={(foto) => mudarFotoDoMembro(m, foto)}
										aoErro={(mensagem) => (erro = mensagem)}
									/>
								</li>
							{/if}
						{/each}
					</ul>
				{/if}
			{/if}

			<div class="busca">
				<Campo
					id="{uid}-busca"
					tipo="search"
					rotulo="Buscar pessoa"
					bind:valor={busca}
					autocomplete="off"
					disabled={modo === 'grupo' && grupoCheio}
					onkeydown={teclarNaBusca}
				/>
				{#if resultados.length > 0}
					<ul class="resultados" aria-label="Pessoas encontradas">
						{#each resultados as p (p.id)}
							{@const ocupada = ocupadas.has(p.id)}
							<li>
								<button
									type="button"
									class="resultado"
									disabled={ocupada}
									onclick={() => tocarPessoa(p)}
								>
									<span class="nome">{p.nome}</span>
									{#if ocupada}<span class="nota">já está nesta categoria</span>{/if}
								</button>
							</li>
						{/each}
					</ul>
				{:else if busca.trim()}
					<p class="ajuda" role="status">Ninguém com esse nome no app.</p>
				{/if}
			</div>

			{#if modo === 'grupo'}
				<div class="nome-avulso">
					<Campo
						id="{uid}-avulso"
						rotulo="Nome de quem não tem cadastro"
						bind:valor={nomeAvulso}
						maxlength={60}
						autocomplete="off"
						disabled={grupoCheio}
						onkeydown={teclarNoAvulso}
					/>
					<Botao
						variante="secundario"
						tamanho="compacto"
						desabilitado={grupoCheio}
						onclick={adicionarNomeAvulso}
					>
						Adicionar nome digitado
					</Botao>
				</div>
				<p class="ajuda">Até {LIMITE_MEMBROS} pessoas por registro.</p>
				<Campo
					id="{uid}-grupo"
					rotulo="Nome do grupo (opcional)"
					bind:valor={nomeGrupo}
					maxlength={40}
					autocomplete="off"
					ajuda="Sem nome, o registro mostra os nomes das pessoas."
				/>
			{/if}
		{/if}

		{#if erro}
			<p class="erro" role="alert">{erro}</p>
		{/if}

		<Botao tipo="submit" largura="cheia" desabilitado={enviandoFoto}>Salvar registro</Botao>
	</form>
</Gaveta>

<style>
	.folha {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.busca {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.resultados {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		overflow: hidden;
	}

	.resultados li + li {
		border-top: 1px solid var(--cor-linha);
	}

	.resultado {
		width: 100%;
		min-height: var(--toque-min);
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		justify-content: center;
		padding: var(--esp-2) var(--esp-4);
		border: 0;
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font: inherit;
		font-weight: 600;
		text-align: left;
		cursor: pointer;
	}

	.resultado:hover:not(:disabled) {
		background: var(--cor-superficie-2);
	}

	.resultado:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: -2px;
	}

	.resultado:disabled {
		cursor: default;
		color: var(--cor-texto-3);
	}

	.nota {
		font-size: var(--texto-sm);
		font-weight: 400;
	}

	.escolhidos {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.pilula {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-1);
		min-height: var(--toque-min);
		padding: 0 var(--esp-1) 0 var(--esp-3);
		border-radius: 999px;
		background: color-mix(in srgb, var(--mod-hall) 14%, var(--cor-superficie));
		border: 1px solid color-mix(in srgb, var(--mod-hall) 45%, transparent);
		color: var(--cor-texto);
		font-weight: 600;
	}

	/* Nome digitado: quem não tem cadastro, de borda tracejada. */
	.pilula.sem-cadastro {
		border-style: dashed;
	}

	.tirar {
		position: relative;
		width: 38px;
		height: 38px;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: var(--cor-texto-2);
		cursor: pointer;
		touch-action: manipulation;
		transition:
			background-color 140ms var(--ease-saida),
			transform var(--dur-toque) var(--ease-saida);
	}

	.tirar::after {
		content: '';
		position: absolute;
		inset: -3px;
	}

	@media (hover: hover) {
		.tirar:hover {
			background: var(--cor-superficie-2);
		}
	}

	.tirar:active {
		transform: scale(0.92);
	}

	.tirar:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 1px;
	}

	.fotos {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.nome-avulso {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.nome-avulso :global(.botao) {
		align-self: flex-start;
	}

	.ajuda {
		margin: 0;
		font-size: var(--texto-sm);
		color: var(--cor-texto-3);
	}

	.erro {
		margin: 0;
		font-size: var(--texto-sm);
		color: var(--cor-erro);
	}
</style>
