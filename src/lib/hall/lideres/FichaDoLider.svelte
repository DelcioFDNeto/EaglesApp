<script lang="ts">
	import { tick, untrack } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import Gaveta from '$ui/Gaveta.svelte';
	import Icone from '$ui/Icone.svelte';
	import Segmentos from '$ui/Segmentos.svelte';
	import { FORMATOS_DA_FOTO, erroDoArquivo } from '$lib/foto/de-perfil';
	import { enquadramentoInicial, recorte, type FotoEmUso } from '$lib/foto/enquadrar';
	import QuadroDaFoto from '$lib/foto/QuadroDaFoto.svelte';
	import { FOTO_NAO_ABRE, abrirFoto, recorteEmArquivo } from '$lib/imagem';
	import {
		LIMITE_FRASE,
		LIMITE_LEGADO,
		LIMITE_NOME_LIDER,
		LIMITE_PERIODOS,
		OPCOES_DE_MES,
		type Quando
	} from '$shared/hall/lideres';
	import type { LiderApi, PessoaParaIndicarApi } from '$shared/hall/tipos';
	import { ErroHall, enviarFotoDoNome, pessoasParaIndicar, salvarLider, tirarLider } from '../api';
	import { paraBusca } from '../edicao-local';
	import { entradaDe, lerPeriodos, linhaVazia, paraLinhas } from './formulario';
	import Quadro from './Quadro.svelte';

	/**
	 * Põe um retrato no mural ou muda um que já está. Quem tem mandato no app entra sozinho: aqui só
	 * se acrescenta a foto, a frase, a história e o que veio antes do app.
	 *
	 * Fechar sem salvar não apaga o que foi escrito: abrir o mesmo retrato continua de onde parou.
	 */
	let {
		aberta = $bindable(false),
		lider,
		naHistoria = false,
		jaNoMural,
		aoMudar
	}: {
		aberta: boolean;
		/** O retrato a mudar; `null` para um novo. */
		lider: LiderApi | null;
		/** Abre já na frase e na história. */
		naHistoria?: boolean;
		/** As pessoas que já têm retrato, à mostra ou escondido. */
		jaNoMural: ReadonlySet<string>;
		/** `chave` é a do retrato salvo; `null` quando ele saiu do mural. */
		aoMudar: (chave: string | null, aviso: string) => void | Promise<void>;
	} = $props();

	type Quem = 'equipe' | 'nome';
	type Erro = { onde: 'quem' | 'periodos' | 'foto' | 'geral'; texto: string };

	const QUEM: { valor: Quem; rotulo: string }[] = [
		{ valor: 'equipe', rotulo: 'Da equipe' },
		{ valor: 'nome', rotulo: 'Só o nome' }
	];
	const MAX_RESULTADOS = 6;
	const uid = $props.id();

	let quem = $state<Quem>('equipe');
	let escolhida = $state.raw<PessoaParaIndicarApi | null>(null);
	let nome = $state('');
	let linhas = $state(paraLinhas([]));
	/** A foto enviada para o mural. Sem ela, vale a do perfil. */
	let fotoId = $state<string | null>(null);
	let fotoUrl = $state<string | null>(null);
	/** A foto escolhida agora, ainda no aparelho: vai ao servidor quando a pessoa salva. */
	let nova = $state.raw<FotoEmUso | null>(null);
	let abrindoFoto = $state(false);
	let frase = $state('');
	let legado = $state('');
	let historiaAberta = $state(false);

	let salvando = $state(false);
	let saindo = $state(false);
	let confirmando = $state(false);
	let erro = $state.raw<Erro | null>(null);
	let erroAoTirar = $state<string>();
	/** Abriu com o que ficou da última vez. */
	let retomado = $state(false);

	let campoFoto: HTMLInputElement | undefined = $state();
	let blocoPeriodos: HTMLElement | undefined = $state();

	const temMandato = $derived(lider?.edicao?.temMandato ?? false);
	const nomeAtual = $derived(quem === 'nome' ? nome.trim() : (escolhida?.nome ?? ''));
	const previa = $derived<LiderApi>({
		chave: 'previa',
		nome: nomeAtual || 'Eagles',
		fotoUrl,
		frase: null,
		legado: null,
		periodos: [],
		edicao: null
	});

	// --- Abrir ----------------------------------------------------------------------------

	/** De quem é o que está escrito aqui, e como estava quando a folha abriu. */
	let aberto: string | null = null;
	let comoEstava = '';
	const escrito = () =>
		JSON.stringify([
			quem,
			escolhida?.id,
			nome,
			linhas.map(({ id: _, ...l }) => l),
			fotoId,
			nova !== null,
			frase,
			legado
		]);

	$effect(() => {
		if (!aberta) return;
		const [l, historia] = [lider, naHistoria];
		untrack(() => {
			const agora = l?.chave ?? 'novo';
			retomado = aberto === agora && escrito() !== comoEstava;
			if (!retomado) comecar(l);
			erro = null;
			if (!l?.edicao?.temMandato) void buscarPessoas();
			if (historia) void irParaHistoria();
		});
	});

	function comecar(l: LiderApi | null) {
		const e = l?.edicao ?? null;
		quem = l && !e?.pessoaId ? 'nome' : 'equipe';
		escolhida = l && e?.pessoaId ? { id: e.pessoaId, nome: l.nome } : null;
		nome = quem === 'nome' ? l!.nome : '';
		busca = '';
		linhas = paraLinhas(e?.periodos ?? []);
		if (linhas.length === 0 && !e?.temMandato) linhas = [linhaVazia()];
		fotoId = e?.fotoId ?? null;
		fotoUrl = l?.fotoUrl ?? null;
		soltarNova();
		frase = l?.frase ?? '';
		legado = l?.legado ?? '';
		historiaAberta = Boolean(frase || legado);
		retomado = false;
		erro = null;
		aberto = l?.chave ?? 'novo';
		comoEstava = escrito();
	}

	async function irParaHistoria() {
		historiaAberta = true;
		await tick();
		const campo = document.getElementById(`${uid}-frase`);
		campo?.scrollIntoView({ block: 'center' });
		campo?.focus({ preventScroll: true });
	}

	// --- Quem -----------------------------------------------------------------------------

	let pessoas = $state.raw<PessoaParaIndicarApi[] | null>(null);
	let busca = $state('');
	const indice = $derived((pessoas ?? []).map((p) => ({ ...p, chave: paraBusca(p.nome) })));
	const resultados = $derived.by(() => {
		const termo = paraBusca(busca);
		return termo ? indice.filter((p) => p.chave.includes(termo)).slice(0, MAX_RESULTADOS) : [];
	});
	/** Quem já tem retrato não entra de novo; o do próprio retrato aberto pode voltar. */
	const ocupada = (id: string) => jaNoMural.has(id) && id !== lider?.edicao?.pessoaId;

	async function buscarPessoas() {
		if (pessoas) return;
		try {
			pessoas = await pessoasParaIndicar();
		} catch (e) {
			erro = { onde: 'quem', texto: mensagemDe(e) };
		}
	}

	function escolher(p: PessoaParaIndicarApi) {
		escolhida = { id: p.id, nome: p.nome };
		erro = null;
		// A do perfil só chega com o mural salvo; a de outra pessoa não vale para esta.
		if (!fotoId) fotoUrl = p.id === lider?.edicao?.pessoaId ? lider.fotoUrl : null;
		void tick().then(() => document.getElementById(`${uid}-tirar-pessoa`)?.focus());
	}

	async function desfazerEscolha() {
		escolhida = null;
		busca = '';
		if (!fotoId) fotoUrl = null;
		await tick();
		document.getElementById(`${uid}-busca`)?.focus();
	}

	function teclarNaBusca(e: KeyboardEvent) {
		// Enter escolhe o primeiro em vez de salvar pela metade.
		if (e.key !== 'Enter') return;
		e.preventDefault();
		const primeira = resultados.find((p) => !ocupada(p.id));
		if (primeira) escolher(primeira);
	}

	// --- Períodos -------------------------------------------------------------------------

	async function outroPeriodo() {
		linhas.push(linhaVazia());
		await tick();
		blocoPeriodos?.querySelector<HTMLElement>('fieldset:last-of-type select')?.focus();
	}

	async function tirarPeriodo(i: number) {
		linhas.splice(i, 1);
		erro = null;
		await tick();
		document.getElementById(`${uid}-outro`)?.focus();
	}

	// --- Foto -----------------------------------------------------------------------------

	/** Quem escolhe outra enquanto a primeira abre fica com a última. */
	let vez = 0;

	async function escolherFoto(e: Event & { currentTarget: HTMLInputElement }) {
		const arquivo = e.currentTarget.files?.[0];
		// Limpa para que escolher a mesma foto de novo também funcione.
		e.currentTarget.value = '';
		if (!arquivo) return;
		const problema = erroDoArquivo(arquivo);
		if (problema) {
			erro = { onde: 'foto', texto: problema };
			return;
		}
		const minha = ++vez;
		erro = null;
		abrindoFoto = true;
		try {
			const foto = await abrirFoto(arquivo);
			if (minha !== vez) return foto.fechar();
			nova?.aberta.fechar();
			nova = { aberta: foto, quadro: enquadramentoInicial(foto) };
		} catch {
			if (minha === vez) erro = { onde: 'foto', texto: FOTO_NAO_ABRE };
		}
		if (minha === vez) abrindoFoto = false;
	}

	function soltarNova() {
		vez++;
		nova?.aberta.fechar();
		nova = null;
		abrindoFoto = false;
	}

	function removerFoto() {
		fotoId = null;
		// Sem a do mural, volta a do perfil, que só o servidor sabe se dá para mostrar.
		fotoUrl = null;
	}

	// --- Salvar e tirar -------------------------------------------------------------------

	const mensagemDe = (e: unknown) =>
		e instanceof ErroHall ? e.message : 'Não foi possível salvar. Tente de novo.';

	/** O que ainda falta. Diz em que parte e leva o foco até lá. */
	function conferir(): { inicio: Quando; fim: Quando }[] | null {
		if (!nomeAtual) {
			const texto = quem === 'nome' ? 'Digite o nome.' : 'Escolha quem liderou.';
			erro = { onde: 'quem', texto };
			document.getElementById(quem === 'nome' ? `${uid}-nome` : `${uid}-busca`)?.focus();
			return null;
		}
		const lidos = lerPeriodos(linhas);
		if (!lidos.ok || (lidos.periodos.length === 0 && !temMandato)) {
			const texto = lidos.ok ? 'Diga quando essa pessoa liderou.' : lidos.erro;
			erro = { onde: 'periodos', texto };
			const linha = lidos.ok ? 0 : lidos.linha;
			blocoPeriodos?.querySelectorAll('fieldset')[linha]?.querySelector('input')?.focus();
			return null;
		}
		return lidos.periodos;
	}

	async function salvar(e: SubmitEvent) {
		e.preventDefault();
		if (salvando || abrindoFoto) return;
		const periodos = conferir();
		if (!periodos) return;
		salvando = true;
		erro = null;
		try {
			if (nova) {
				const arquivo = await recorteEmArquivo(nova.aberta, recorte(nova.quadro, nova.aberta));
				const enviada = await enviarFotoDoNome(arquivo, 'lider');
				// Já está no servidor: se o resto falhar, tentar de novo não a envia outra vez.
				fotoId = enviada.arquivoId;
				fotoUrl = enviada.url;
				soltarNova();
			}
			const pessoaId = quem === 'equipe' ? escolhida!.id : null;
			const { id } = await salvarLider(
				{
					pessoaId,
					nome: pessoaId ? null : nomeAtual,
					fotoId,
					frase: frase.trim() || null,
					legado: legado.trim() || null,
					oculto: false,
					periodos
				},
				lider?.edicao?.id
			);
			const aviso = lider ? 'Retrato atualizado.' : `${nomeAtual} está no mural.`;
			await sair(pessoaId ?? id, aviso);
		} catch (falha) {
			erro = { onde: 'geral', texto: mensagemDe(falha) };
		} finally {
			salvando = false;
		}
	}

	/** Fecha e esquece o que estava escrito: já está guardado. */
	async function sair(chave: string | null, aviso: string) {
		aberto = null;
		soltarNova();
		aberta = false;
		await aoMudar(chave, aviso);
	}

	async function esconder() {
		if (!lider || saindo) return;
		saindo = true;
		erro = null;
		try {
			await salvarLider(entradaDe(lider, { oculto: true }), lider.edicao?.id);
			await sair(null, 'Retrato escondido. Dá para mostrar de novo no fim do mural.');
		} catch (falha) {
			erro = { onde: 'geral', texto: mensagemDe(falha) };
		} finally {
			saindo = false;
		}
	}

	async function tirar() {
		const id = lider?.edicao?.id;
		if (!id || saindo) return;
		saindo = true;
		erroAoTirar = undefined;
		try {
			await tirarLider(id);
			confirmando = false;
			await sair(null, 'Retrato tirado do mural.');
		} catch (falha) {
			erroAoTirar = mensagemDe(falha);
		} finally {
			saindo = false;
		}
	}
</script>

{#snippet aviso(onde: Erro['onde'])}
	{#if erro?.onde === onde}
		<p class="erro" role="alert">{erro.texto}</p>
	{/if}
{/snippet}

{#snippet ponta(rotulo: string, verbo: string, l: (typeof linhas)[number], ladoFim: boolean)}
	<div class="ponta">
		<span>{rotulo}</span>
		<select
			aria-label="Mês em que {verbo}, opcional"
			bind:value={
				() => (ladoFim ? l.fimMes : l.inicioMes),
				(v) => {
					if (ladoFim) l.fimMes = v;
					else l.inicioMes = v;
				}
			}
		>
			<option value="">Mês</option>
			{#each OPCOES_DE_MES as [mes, nomeDoMes] (mes)}
				<option value={`${mes}`}>{nomeDoMes}</option>
			{/each}
		</select>
		<input
			type="text"
			inputmode="numeric"
			maxlength="4"
			placeholder="Ano"
			autocomplete="off"
			aria-label="Ano em que {verbo}"
			bind:value={
				() => (ladoFim ? l.fimAno : l.inicioAno),
				(v) => {
					const ano = v.replace(/\D/g, '');
					if (ladoFim) l.fimAno = ano;
					else l.inicioAno = ano;
				}
			}
		/>
	</div>
{/snippet}

<Gaveta bind:aberta titulo={lider ? `Retrato de ${lider.nome}` : 'Novo retrato'}>
	<form class="folha" novalidate onsubmit={salvar}>
		{#if retomado}
			<Aviso tom="info">
				Continuando de onde você parou.
				<button type="button" class="recomecar" onclick={() => comecar(lider)}>
					Começar de novo
				</button>
			</Aviso>
		{/if}

		{#if !temMandato}
			<div class="bloco">
				<Segmentos
					opcoes={QUEM}
					bind:valor={quem}
					rotuloGrupo="Quem liderou"
					papel="radiogroup"
					desabilitado={salvando}
				/>
				{#if quem === 'nome'}
					<Campo
						id="{uid}-nome"
						rotulo="Nome"
						bind:valor={nome}
						maxlength={LIMITE_NOME_LIDER}
						autocomplete="off"
						ajuda="Para quem liderou e não tem cadastro no app."
					/>
				{:else if escolhida}
					<div class="pilula">
						<span>{escolhida.nome}</span>
						<button
							type="button"
							id="{uid}-tirar-pessoa"
							class="tirar"
							aria-label="Trocar {escolhida.nome} por outra pessoa"
							onclick={desfazerEscolha}
						>
							<Icone nome="fechar" tamanho={14} />
						</button>
					</div>
				{:else}
					<Campo
						id="{uid}-busca"
						tipo="search"
						rotulo="Buscar pessoa"
						bind:valor={busca}
						autocomplete="off"
						onkeydown={teclarNaBusca}
					/>
					{#if resultados.length > 0}
						<ul class="resultados" aria-label="Pessoas encontradas">
							{#each resultados as p (p.id)}
								<li>
									<button
										type="button"
										class="resultado"
										disabled={ocupada(p.id)}
										onclick={() => escolher(p)}
									>
										{p.nome}
										{#if ocupada(p.id)}<span class="ajuda">já está no mural</span>{/if}
									</button>
								</li>
							{/each}
						</ul>
					{:else if busca.trim() && pessoas}
						<p class="ajuda" role="status">
							Ninguém com esse nome no app. Em “Só o nome”, dá para digitar.
						</p>
					{/if}
				{/if}
				{@render aviso('quem')}
			</div>
		{/if}

		<div class="bloco" bind:this={blocoPeriodos}>
			<h3>Quando liderou</h3>
			<p class="ajuda">
				{temMandato
					? 'O mandato no app já aparece sozinho. Aqui entra só o que veio antes dele.'
					: 'Só lembra o ano? Deixe o mês em branco.'}
			</p>
			{#each linhas as l, i (l.id)}
				<fieldset class="periodo">
					<legend class="visualmente-oculto">Período {i + 1}</legend>
					{@render ponta('Começou em', 'começou', l, false)}
					{@render ponta('Terminou em', 'terminou', l, true)}
					{#if linhas.length > 1 || temMandato}
						<button
							type="button"
							class="tirar canto"
							aria-label="Tirar o período {i + 1}"
							onclick={() => tirarPeriodo(i)}
						>
							<Icone nome="fechar" tamanho={14} />
						</button>
					{/if}
				</fieldset>
			{/each}
			{@render aviso('periodos')}
			{#if linhas.length < LIMITE_PERIODOS}
				<Botao id="{uid}-outro" variante="secundario" tamanho="compacto" onclick={outroPeriodo}>
					{linhas.length > 0 ? 'Acrescentar outro período' : 'Acrescentar um período'}
				</Botao>
			{/if}
		</div>

		<div class="bloco">
			<h3>Foto</h3>
			{#if nova}
				<QuadroDaFoto bind:foto={nova} mira="retrato" descricao="Prévia do retrato" />
				<div class="acoes centro">
					<Botao
						variante="secundario"
						tamanho="compacto"
						desabilitado={salvando}
						onclick={() => campoFoto?.click()}
					>
						Escolher outra
					</Botao>
					<Botao
						variante="texto"
						tamanho="compacto"
						desabilitado={salvando}
						onclick={() => soltarNova()}
					>
						Não usar esta foto
					</Botao>
				</div>
			{:else}
				<div class="foto-atual">
					<div class="mini"><Quadro lider={previa} aceso calmo imediata /></div>
					<div class="lado">
						{#if quem === 'equipe' && !fotoId}
							<p class="ajuda">O mural usa a foto do perfil. Para ter outra aqui, escolha uma.</p>
						{/if}
						<div class="acoes">
							<Botao
								variante="secundario"
								tamanho="compacto"
								carregando={abrindoFoto}
								onclick={() => campoFoto?.click()}
							>
								{fotoId ? 'Trocar foto' : 'Escolher foto'}
							</Botao>
							{#if fotoId}
								<Botao variante="texto" tamanho="compacto" onclick={removerFoto}>
									Remover foto
								</Botao>
							{/if}
						</div>
					</div>
				</div>
			{/if}
			<input
				bind:this={campoFoto}
				type="file"
				accept={FORMATOS_DA_FOTO}
				aria-label="Foto do retrato"
				hidden
				onchange={escolherFoto}
			/>
			{@render aviso('foto')}
		</div>

		<details class="historia" bind:open={historiaAberta}>
			<summary>
				Frase e história
				<span class="ajuda">Opcional. Aparecem com o retrato.</span>
			</summary>
			<div class="bloco">
				<Campo
					id="{uid}-frase"
					rotulo="Frase"
					bind:valor={frase}
					maxlength={LIMITE_FRASE}
					autocomplete="off"
					ajuda="Algo que a pessoa dizia, ou que a equipe lembra dela."
				/>
				<label class="texto" for="{uid}-legado">
					História
					<textarea
						id="{uid}-legado"
						rows="5"
						maxlength={LIMITE_LEGADO}
						aria-describedby="{uid}-legado-ajuda"
						bind:value={legado}
					></textarea>
				</label>
				<p class="ajuda" id="{uid}-legado-ajuda">
					O que marcou essa liderança. Cabem {LIMITE_LEGADO} letras{legado.length >
					LIMITE_LEGADO * 0.8
						? `; faltam ${LIMITE_LEGADO - legado.length}`
						: ''}.
				</p>
			</div>
		</details>

		{@render aviso('geral')}
		<Botao tipo="submit" largura="cheia" carregando={salvando} desabilitado={saindo}>
			{lider ? 'Salvar' : 'Pôr no mural'}
		</Botao>
		{#if temMandato}
			<Botao variante="texto" carregando={saindo} desabilitado={salvando} onclick={esconder}>
				Esconder do mural
			</Botao>
		{:else if lider}
			<Botao variante="texto" desabilitado={salvando} onclick={() => (confirmando = true)}>
				Tirar do mural
			</Botao>
		{/if}
	</form>
</Gaveta>

<Confirmacao
	bind:aberta={confirmando}
	titulo="Tirar {lider?.nome ?? 'o retrato'} do mural?"
	rotuloConfirmar="Tirar do mural"
	tom="perigo"
	carregando={saindo}
	erro={erroAoTirar}
	aoConfirmar={tirar}
>
	<p>A foto, a frase, a história e os períodos deste retrato são apagados. Não dá para desfazer.</p>
</Confirmacao>

<style>
	.folha,
	.bloco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-5);
	}

	.bloco {
		gap: var(--esp-3);
	}

	.bloco > :global(.botao) {
		align-self: flex-start;
	}

	h3 {
		margin: 0;
		font-size: var(--texto-md, 1rem);
	}

	.ajuda {
		margin: 0;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		font-weight: 400;
	}

	h3 + .ajuda {
		margin-top: calc(var(--esp-2) * -1);
	}

	.erro {
		margin: 0;
		color: var(--cor-erro);
		font-size: var(--texto-sm);
		font-weight: 600;
	}

	.recomecar {
		min-height: 32px;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		font-weight: 700;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}

	/* --- Quem --------------------------------------------------------------------- */

	.pilula {
		display: inline-flex;
		align-items: center;
		align-self: flex-start;
		gap: var(--esp-1);
		min-height: var(--toque-min);
		padding: 0 var(--esp-1) 0 var(--esp-4);
		border: 1px solid color-mix(in srgb, var(--mod-hall) 45%, transparent);
		border-radius: var(--raio-cheio);
		background: color-mix(in srgb, var(--mod-hall) 14%, var(--cor-superficie));
		font-weight: 600;
	}

	.tirar {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: var(--cor-texto-2);
		cursor: pointer;
		touch-action: manipulation;
		transition: transform var(--dur-toque) var(--ease-saida);
	}

	.tirar:active {
		transform: scale(0.92);
	}

	@media (hover: hover) {
		.tirar:hover {
			background: var(--cor-superficie-2);
		}

		.resultado:hover:not(:disabled) {
			background: var(--cor-superficie-2);
		}
	}

	.resultados {
		display: flex;
		flex-direction: column;
		margin: 0;
		padding: 0;
		overflow: hidden;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		list-style: none;
	}

	.resultados li + li {
		border-top: 1px solid var(--cor-linha);
	}

	.resultado {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		justify-content: center;
		width: 100%;
		min-height: var(--toque-min);
		padding: var(--esp-2) var(--esp-4);
		border: 0;
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font: inherit;
		font-weight: 600;
		text-align: left;
		cursor: pointer;
	}

	.resultado:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: -2px;
	}

	.resultado:disabled {
		color: var(--cor-texto-2);
		cursor: default;
	}

	/* --- Períodos ------------------------------------------------------------------ */

	.periodo {
		position: relative;
		display: grid;
		gap: var(--esp-2);
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	.periodo + .periodo {
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	.periodo:has(.canto) {
		padding-right: 44px;
	}

	.canto {
		position: absolute;
		right: -4px;
		bottom: 2px;
	}

	.ponta {
		display: grid;
		grid-template-columns: 6.2rem minmax(0, 1fr) 5rem;
		align-items: center;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
		font-weight: 600;
	}

	.ponta input {
		width: 100%;
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font-variant-numeric: tabular-nums;
	}

	.ponta input:focus-visible {
		border-color: var(--cor-foco);
		outline: 2px solid color-mix(in srgb, var(--cor-foco) 30%, transparent);
	}

	/* --- Foto ----------------------------------------------------------------------- */

	.foto-atual {
		display: flex;
		align-items: center;
		gap: var(--esp-4);
	}

	.mini {
		flex: none;
		width: 92px;
	}

	.lado {
		display: grid;
		gap: var(--esp-2);
		min-width: 0;
	}

	.acoes {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
	}

	.centro {
		justify-content: center;
	}

	/* --- Frase e história ------------------------------------------------------------- */

	.historia {
		padding-block: var(--esp-2);
		border-block: 1px solid var(--cor-linha);
	}

	summary {
		min-height: var(--toque-min);
		padding-block: var(--esp-2);
		font-weight: 700;
		cursor: pointer;
	}

	summary .ajuda {
		display: block;
	}

	.historia .bloco {
		padding-block: var(--esp-2) var(--esp-3);
	}

	.texto {
		display: grid;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
		font-weight: 600;
	}

	.texto textarea {
		font-weight: 400;
	}
</style>
