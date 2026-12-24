<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import BlocoData from '$ui/BlocoData.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Chips from '$ui/Chips.svelte';
	import { api } from '$lib/api';
	import LinhaFeriado from '$lib/eventos/LinhaFeriado.svelte';
	import { sessao } from '$lib/sessao.svelte';
	import type { AcaoProposta, EncontroProposto, ItemDeLista } from '$shared/acoes-ia';
	import { MAX_NOME_LIVRE } from '$shared/categorias';
	import { MAX_MOTIVO } from '$shared/escala';
	import { feriadosDoDia } from '$shared/feriados';
	import { acabaNoDiaSeguinte, diaCurto, encontroDaAcao, quando } from './acao';

	/**
	 * Os campos do cartão, editados no lugar: tudo o que vai está à vista, e o que não dá para mostrar
	 * não vai. `data-campo` é para onde vai o foco quando falta algo (`faltaNaAcao`).
	 */
	let {
		acao: preenchida,
		pronto = $bindable()
	}: {
		acao: AcaoProposta;
		/** Falso enquanto a lista de pessoas não chega: não dá para conferir quem foi escolhido. */
		pronto: boolean;
	} = $props();

	const id = $props.id();
	const acao = $derived(preenchida);

	// --- Pessoas ----------------------------------------------------------------
	let pessoas = $state.raw<ItemDeLista[]>([]);
	let semPessoas = $state(false);

	onMount(() => {
		if (acao.tipo === 'tarefa' || acao.tipo === 'escalar') void carregarPessoas();
	});

	async function carregarPessoas() {
		pronto = false;
		semPessoas = false;
		try {
			const res = await api.get('/api/pessoas');
			if (!res.ok) throw new Error();
			const lista: ItemDeLista[] = (await res.json()).pessoas ?? [];
			pessoas = comEscolhida(lista.map((p) => ({ id: p.id, nome: p.nome })));
			pronto = true;
		} catch {
			semPessoas = true;
		}
	}

	/** A escolhida que não está na lista sai do cartão, a não ser que seja a própria pessoa. */
	function comEscolhida(lista: ItemDeLista[]): ItemDeLista[] {
		const eu = sessao.dados;
		const escolhida =
			acao.tipo === 'tarefa' ? acao.responsavelId : acao.tipo === 'escalar' ? acao.pessoaId : null;
		if (!escolhida || lista.some((p) => p.id === escolhida)) return lista;
		if (escolhida === eu?.pessoaId) return [{ id: escolhida, nome: eu.nome }, ...lista];
		if (acao.tipo === 'tarefa') acao.responsavelId = null;
		if (acao.tipo === 'escalar') acao.pessoaId = null;
		return lista;
	}

	/** Quem não está no app entra só com o nome. */
	const SEM_CADASTRO = 'sem-cadastro';
	let semCadastro = $state(untrack(() => acao.tipo === 'escalar' && acao.nome !== ''));

	async function escolherPessoa(valor: string | null) {
		if (acao.tipo !== 'escalar') return;
		semCadastro = valor === SEM_CADASTRO;
		acao.pessoaId = semCadastro ? null : valor;
		if (!semCadastro) acao.nome = '';
		await tick();
		if (semCadastro) document.getElementById(`${id}-nome`)?.focus();
	}

	/** Vazia, a observação ocupa só um botão. */
	let comObs = $state(false);
	async function abrirObs() {
		comObs = true;
		await tick();
		document.getElementById(`${id}-obs`)?.focus();
	}
</script>

{#snippet encontro(
	a: { encontros: EncontroProposto[]; encontroId: string },
	aoEscolher?: () => void
)}
	{@const e = encontroDaAcao(a)}
	<div class="encontro">
		<BlocoData iso={e.inicio} compacto />
		{#if a.encontros.length > 1}
			<div class="campo">
				<label for="{id}-encontro">Encontro</label>
				<select id="{id}-encontro" bind:value={a.encontroId} onchange={aoEscolher}>
					{#each a.encontros as x (x.id)}
						<option value={x.id}>{x.titulo}, {diaCurto(x.inicio)}</option>
					{/each}
				</select>
				<span class="ajuda quando">{quando(e.inicio)}</span>
			</div>
		{:else}
			<p>
				<strong>{e.titulo}</strong>
				<span class="ajuda quando">{quando(e.inicio)}</span>
			</p>
		{/if}
	</div>
{/snippet}

{#snippet paraQuem(
	a: { grupos: ItemDeLista[]; semGrupo: boolean; grupoId: string | null },
	rotulo: string
)}
	{#if a.grupos.length + Number(a.semGrupo) > 1}
		<div class="campo">
			<label for="{id}-grupo">{rotulo}</label>
			<select id="{id}-grupo" bind:value={a.grupoId}>
				{#if a.semGrupo}<option value={null}>Equipe toda</option>{/if}
				{#each a.grupos as g (g.id)}
					<option value={g.id}>{g.nome}</option>
				{/each}
			</select>
		</div>
	{:else if a.grupos[0]}
		<!-- Um lugar só: diz qual é, sem campo. -->
		<p><span class="rotulo">{rotulo}</span> {a.grupos[0].nome}</p>
	{/if}
{/snippet}

{#snippet avisa(escolhida: string | null)}
	{#if escolhida && escolhida !== sessao.dados?.pessoaId}
		<p class="ajuda">Recebe um aviso.</p>
	{/if}
{/snippet}

<!-- Quem tem o nome dito vem primeiro. -->
{#snippet nomes(homonimos: string[])}
	{@const comONome = pessoas.filter((p) => homonimos.includes(p.id))}
	{#if comONome.length > 0}
		<optgroup label="Com esse nome">
			{#each comONome as p (p.id)}<option value={p.id}>{p.nome}</option>{/each}
		</optgroup>
		<hr />
	{/if}
	{#each pessoas.filter((p) => !homonimos.includes(p.id)) as p (p.id)}
		<option value={p.id}>{p.nome}</option>
	{/each}
{/snippet}

<div class="campos">
	{#if acao.tipo === 'presenca'}
		{@const e = encontroDaAcao(acao)}
		{@render encontro(acao)}
		<div data-campo="opcao">
			<Chips
				id="{id}-opcao"
				rotulo="Sua resposta"
				opcoes={e.opcoes.map((o) => ({ chave: o.key, rotulo: o.label }))}
				podeLimpar={false}
				bind:selecionada={e.opcao}
			/>
		</div>
		{#if e.opcao === 'nao_vou' && e.funcoes.length > 0}
			<p class="ajuda">
				Você está na escala dele ({e.funcoes.join(', ')}). Se não vai, a liderança procura outra
				pessoa.
			</p>
		{:else if e.opcao === 'convidado'}
			<div class="campo" data-campo="convidados">
				<label for="{id}-convidados">Quantos convidados?</label>
				<input
					id="{id}-convidados"
					class="numero"
					type="number"
					inputmode="numeric"
					min="1"
					max="50"
					bind:value={acao.convidados}
				/>
			</div>
		{/if}
		{#if comObs || e.obs}
			<div class="campo">
				<label for="{id}-obs">Observações (opcional)</label>
				<textarea
					id="{id}-obs"
					rows="2"
					maxlength="500"
					onfocus={() => (comObs = true)}
					bind:value={e.obs}
				></textarea>
			</div>
		{:else}
			<div class="rente">
				<Botao variante="texto" tamanho="compacto" onclick={abrirObs}>Adicionar observação</Botao>
			</div>
		{/if}
	{:else if acao.tipo === 'servir'}
		{@const { funcoes } = encontroDaAcao(acao)}
		<!-- As marcadas são do encontro escolhido: trocar de encontro marca as do outro. -->
		{@render encontro(acao, () => (acao.funcoes = encontroDaAcao(acao).funcoes.map((f) => f.id)))}
		{#if funcoes.length === 1}
			<p><span class="rotulo">Sua função</span> {funcoes[0]!.nome}</p>
		{:else}
			<div data-campo="funcoes">
				<Chips
					id="{id}-funcoes"
					rotulo="Suas funções"
					opcoes={funcoes.map((f) => ({ chave: f.id, rotulo: f.nome }))}
					multiplo
					bind:selecionadas={acao.funcoes}
				/>
			</div>
		{/if}
		<Chips
			id="{id}-posso"
			rotulo="Sua resposta"
			opcoes={[
				{ chave: 'posso', rotulo: 'Posso' },
				{ chave: 'nao_posso', rotulo: 'Não posso' }
			]}
			podeLimpar={false}
			bind:selecionada={
				() => (acao.posso ? 'posso' : 'nao_posso'), (v) => (acao.posso = v === 'posso')
			}
		/>
		{#if !acao.posso}
			<div class="campo">
				<label for="{id}-motivo">Por que você não pode? (opcional)</label>
				<textarea
					id="{id}-motivo"
					rows="2"
					maxlength={MAX_MOTIVO}
					aria-describedby="{id}-motivo-ajuda"
					bind:value={acao.motivo}
				></textarea>
				<p class="ajuda" id="{id}-motivo-ajuda">Só você e quem cuida da escala veem.</p>
			</div>
		{/if}
	{:else if acao.tipo === 'concluir'}
		<div class="tarefas" role="radiogroup" aria-label="Tarefa" data-campo="tarefaId">
			{#each acao.tarefas as t (t.id)}
				<label class="tarefa" class:escolhida={acao.tarefaId === t.id}>
					<input type="radio" name="{id}-tarefa" value={t.id} bind:group={acao.tarefaId} />
					<span>
						{t.titulo}
						{#if t.prazo || t.quem}
							<span class="ajuda">
								{[t.quem, t.prazo && `prazo ${diaCurto(`${t.prazo}T12:00`)}`]
									.filter(Boolean)
									.join(', ')}
							</span>
						{/if}
					</span>
				</label>
			{/each}
		</div>
	{:else if acao.tipo === 'tarefa'}
		<div data-campo="titulo">
			<Campo
				id="{id}-titulo"
				rotulo="O que precisa ser feito"
				maxlength="200"
				autocomplete="off"
				bind:valor={acao.titulo}
			/>
		</div>
		<div class="campo">
			<label for="{id}-responsavel">Responsável</label>
			<select id="{id}-responsavel" disabled={!pronto} bind:value={acao.responsavelId}>
				<option value={null}>{pronto ? 'Ninguém ainda' : 'Carregando…'}</option>
				{@render nomes(acao.homonimos)}
			</select>
			{@render avisa(acao.responsavelId)}
		</div>
		<div class="par">
			<Campo
				id="{id}-prazo"
				tipo="date"
				rotulo="Prazo (opcional)"
				bind:valor={() => acao.prazo ?? '', (v) => (acao.prazo = v || null)}
			/>
			{@render paraQuem(acao, 'Subgrupo')}
		</div>
		{#if acao.encontros.length > 0}
			<div class="campo">
				<label for="{id}-encontro">Encontro (opcional)</label>
				<select id="{id}-encontro" bind:value={acao.eventoId}>
					<option value={null}>Nenhum</option>
					{#each acao.encontros as x (x.id)}
						<option value={x.id}>{x.titulo}, {diaCurto(x.inicio)}</option>
					{/each}
				</select>
			</div>
		{/if}
	{:else if acao.tipo === 'escalar'}
		{@const { funcoes } = encontroDaAcao(acao)}
		{@render encontro(acao)}
		<div class="campo" data-campo="funcaoId">
			<label for="{id}-funcao">Função</label>
			<!-- A função que o encontro escolhido não tem volta a "Escolha a função". -->
			<select
				id="{id}-funcao"
				bind:value={
					() => (funcoes.some((f) => f.id === acao.funcaoId) ? acao.funcaoId : null),
					(v) => (acao.funcaoId = v)
				}
			>
				<option value={null} disabled>Escolha a função</option>
				{#each funcoes as f (f.id)}
					<option value={f.id}>{f.nome}</option>
				{/each}
			</select>
		</div>
		<div class="campo" data-campo={semCadastro ? undefined : 'pessoaId'}>
			<label for="{id}-pessoa">Pessoa</label>
			<select
				id="{id}-pessoa"
				disabled={!pronto}
				bind:value={() => (semCadastro ? SEM_CADASTRO : acao.pessoaId), escolherPessoa}
			>
				<option value={null} disabled>{pronto ? 'Escolha a pessoa' : 'Carregando…'}</option>
				<option value={SEM_CADASTRO}>Quem não tem cadastro</option>
				{@render nomes(acao.homonimos)}
			</select>
			{@render avisa(acao.pessoaId)}
		</div>
		{#if semCadastro}
			<div data-campo="pessoaId">
				<Campo
					id="{id}-nome"
					rotulo="Nome de quem não tem cadastro"
					maxlength={MAX_NOME_LIVRE}
					autocomplete="off"
					bind:valor={acao.nome}
				/>
			</div>
		{/if}
	{:else}
		<div data-campo="titulo">
			<Campo
				id="{id}-titulo"
				rotulo="Nome"
				maxlength="200"
				autocomplete="off"
				bind:valor={acao.titulo}
			/>
		</div>
		<div class="campo" data-campo="tipoId">
			<label for="{id}-tipo">Tipo</label>
			<select id="{id}-tipo" bind:value={acao.tipoId}>
				<option value={null} disabled>Escolha o tipo</option>
				{#each acao.tipos as t (t.id)}
					<option value={t.id}>{t.nome}</option>
				{/each}
			</select>
		</div>
		<div>
			<div class="par">
				<div data-campo="dia">
					<Campo
						id="{id}-dia"
						tipo="date"
						rotulo="Dia"
						bind:valor={() => acao.dia ?? '', (v) => (acao.dia = v || null)}
					/>
				</div>
				<div data-campo="hora">
					<Campo
						id="{id}-hora"
						tipo="time"
						rotulo="Começa"
						bind:valor={() => acao.hora ?? '', (v) => (acao.hora = v || null)}
					/>
				</div>
				<Campo
					id="{id}-fim"
					tipo="time"
					rotulo="Termina (opcional)"
					ajuda={acabaNoDiaSeguinte(acao) ? 'No dia seguinte.' : undefined}
					bind:valor={() => acao.fim ?? '', (v) => (acao.fim = v || null)}
				/>
			</div>
			<div role="status">
				{#each feriadosDoDia(acao.dia ?? '') as f (f.nome)}
					<div class="feriado"><LinhaFeriado feriado={f} /></div>
				{/each}
			</div>
		</div>
		<Campo
			id="{id}-local"
			rotulo="Local (opcional)"
			maxlength="200"
			autocomplete="off"
			bind:valor={acao.local}
		/>
		{@render paraQuem(acao, 'Para quem')}
	{/if}

	{#if semPessoas}
		<div class="sem-pessoas" role="alert">
			<p>Não foi possível carregar as pessoas.</p>
			<Botao variante="secundario" tamanho="compacto" onclick={carregarPessoas}>
				Tentar de novo
			</Botao>
		</div>
	{/if}
</div>

<style>
	.campos {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}
	p {
		margin: 0;
	}

	.encontro {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
	}
	.encontro > :last-child {
		flex: 1;
		min-width: 0;
	}
	.quando {
		display: block;
	}
	.quando::first-letter {
		text-transform: uppercase;
	}
	/* O texto do botão alinha com os campos: desconta a margem e a borda dele. */
	.rente {
		margin-inline: calc(-1px - var(--esp-3));
	}

	.campo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
	label,
	.rotulo {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}
	.rotulo {
		margin-right: var(--esp-1);
	}
	.ajuda {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}
	.feriado {
		margin-top: var(--esp-2);
	}
	.par {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(9rem, 100%), 1fr));
		gap: var(--esp-3);
	}
	.numero {
		width: 6rem;
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
	}

	.tarefas {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
	.tarefa {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-height: var(--toque-min);
		padding: var(--esp-2) var(--esp-3);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		color: var(--cor-texto);
		font-weight: 500;
		cursor: pointer;
	}
	.escolhida {
		border-color: var(--cor-marca);
		background: var(--cor-marca-suave);
	}
	.tarefa .ajuda {
		display: block;
		font-weight: 400;
	}

	.sem-pessoas {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2) var(--esp-3);
		font-size: var(--texto-sm);
		font-weight: 500;
		color: var(--cor-erro);
	}
</style>
