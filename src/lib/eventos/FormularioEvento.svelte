<script lang="ts">
	import { tick } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import {
		gerarChave,
		paraApi,
		validar,
		type DadosFormulario,
		type ErrosFormulario
	} from './formulario';
	import { opcaoConfirma } from '$shared/rsvp';

	export type OpcoesFormulario = {
		podeSemGrupo: boolean;
		/** `usaCategorias`: o tipo já organiza funções por categoria fixa (ex.: PG). */
		tipos: Array<{ id: string; name: string; slug?: string; usaCategorias?: boolean }>;
		grupos: Array<{ id: string; name: string }>;
		pessoas: Array<{ id: string; nome: string }>;
	};

	let {
		modo,
		inicial,
		opcoes,
		chavesComResposta = [],
		salvando = false,
		erroServidor = undefined,
		voltarHref,
		serie = null,
		onsalvar
	}: {
		modo: 'criar' | 'editar';
		inicial: DadosFormulario;
		opcoes: OpcoesFormulario;
		/** Opções de resposta que já têm respostas: o rótulo muda, mas não saem. */
		chavesComResposta?: string[];
		salvando?: boolean;
		erroServidor?: string;
		voltarHref: string;
		/** Editando uma ocorrência de série (Onda 4): oferece "esta e as próximas". */
		serie?: { frequenciaRotulo: string; proximas: number } | null;
		onsalvar: (corpo: Record<string, unknown>) => void;
	} = $props();

	// Repetição (Onda 4) — só na criação.
	let repetir = $state<'nao' | 'semanal' | 'quinzenal' | 'mensal'>('nao');
	let repetirAte = $state('');
	// Escopo da edição de uma ocorrência de série.
	let escopo = $state<'ocorrencia' | 'futuras'>('ocorrencia');

	// O formulário é montado uma vez com os dados já carregados; daí em diante
	// o estado é dele. (A página só o renderiza depois de ter `inicial`.)
	function copiaInicial(): DadosFormulario {
		// Cada opção chega com o "conta como vou" já resolvido, para a caixa mostrar o real.
		return {
			...inicial,
			rsvpOptions: inicial.rsvpOptions.map((o) => ({ ...o, confirma: opcaoConfirma(o) }))
		};
	}

	let dados = $state<DadosFormulario>(copiaInicial());
	// Tipo com categorias (ex.: PG): usado para orientar que o responsável geral é opcional.
	const tipoUsaCategorias = $derived(
		opcoes.tipos.find((t) => t.id === dados.eventTypeId)?.usaCategorias === true
	);
	let erros = $state<ErrosFormulario>({});
	let novaOpcao = $state('');
	let formEl: HTMLFormElement | undefined = $state();

	const comResposta = $derived(new Set(chavesComResposta));
	let buscaPublico = $state('');

	const semAcento = (t: string) =>
		t
			.normalize('NFD')
			.replace(/[\u0300-\u036f]/g, '')
			.toLowerCase();

	const pessoasPublico = $derived(
		buscaPublico.trim()
			? opcoes.pessoas.filter((p) => semAcento(p.nome).includes(semAcento(buscaPublico.trim())))
			: opcoes.pessoas
	);

	function alternarAlvo(lista: string[], id: string): string[] {
		return lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id];
	}

	function limparAlvos(escopo: 'all' | 'groups' | 'people') {
		if (escopo === 'all') {
			dados.audienceGroupIds = [];
			dados.audiencePersonIds = [];
		}
		erros.audience = undefined;
	}

	let grupoAnterior = $state(dados.groupId);

	/**
	 * O PG anfitrião é o padrão do público ao criar um evento: um encontro de
	 * PG não deve nascer aberto para a equipe inteira. Quem quiser ampliar
	 * escolhe “Toda a equipe” logo abaixo.
	 */
	function aoMudarGrupo() {
		if (modo === 'criar') {
			if (dados.groupId && dados.audienceScope === 'all') {
				dados.audienceScope = 'groups';
				dados.audienceGroupIds = [dados.groupId];
				erros.audience = undefined;
			} else if (
				!dados.groupId &&
				dados.audienceScope === 'groups' &&
				dados.audienceGroupIds.length === 1 &&
				dados.audienceGroupIds[0] === grupoAnterior
			) {
				dados.audienceScope = 'all';
				dados.audienceGroupIds = [];
			}
		}
		grupoAnterior = dados.groupId;
	}

	function adicionarOpcao() {
		const rotulo = novaOpcao.trim();
		if (!rotulo) return;
		const chave = gerarChave(
			rotulo,
			dados.rsvpOptions.map((o) => o.key)
		);
		dados.rsvpOptions.push({ key: chave, label: rotulo, confirma: opcaoConfirma({ key: chave }) });
		novaOpcao = '';
	}

	function removerOpcao(chave: string) {
		dados.rsvpOptions = dados.rsvpOptions.filter((o) => o.key !== chave);
	}

	async function enviar(e: SubmitEvent) {
		e.preventDefault();
		erros = validar(dados, { podeSemGrupo: opcoes.podeSemGrupo });
		if (Object.keys(erros).length > 0) {
			await tick();
			formEl?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
			return;
		}
		const corpo = paraApi(dados, modo);
		if (modo === 'criar' && repetir !== 'nao') {
			corpo.recorrencia = { frequencia: repetir, ate: repetirAte || null };
		}
		if (modo === 'editar' && serie) corpo.escopo = escopo;
		onsalvar(corpo);
	}
</script>

<form bind:this={formEl} class="formulario" onsubmit={enviar} novalidate>
	{#if erroServidor}
		<Aviso tom="erro">{erroServidor}</Aviso>
	{/if}

	<Campo
		id="titulo"
		rotulo="Nome do evento"
		bind:valor={dados.title}
		erro={erros.title}
		obrigatorio
		maxlength="200"
		placeholder="Ex.: PG de quinta-feira"
	/>

	<div class="campo-select">
		<label for="tipo">Tipo <span class="obrigatorio" aria-hidden="true">*</span></label>
		<select
			id="tipo"
			bind:value={dados.eventTypeId}
			aria-required="true"
			aria-invalid={erros.eventTypeId ? 'true' : undefined}
			aria-describedby={erros.eventTypeId ? 'tipo-erro' : undefined}
		>
			<option value="" disabled>Escolha o tipo</option>
			{#each opcoes.tipos as t (t.id)}
				<option value={t.id}>{t.name}</option>
			{/each}
		</select>
		{#if erros.eventTypeId}<p id="tipo-erro" class="erro" role="alert">{erros.eventTypeId}</p>{/if}
		{#if opcoes.tipos.length === 0}
			<p class="ajuda">
				Ainda não há tipos de evento. <a href="/eventos/tipos">Cadastre o primeiro</a>.
			</p>
		{/if}
	</div>

	<div class="campo-select">
		<label for="grupo">
			Subgrupo
			{#if !opcoes.podeSemGrupo}<span class="obrigatorio" aria-hidden="true">*</span>{/if}
		</label>
		<select
			id="grupo"
			bind:value={dados.groupId}
			onchange={aoMudarGrupo}
			aria-required={!opcoes.podeSemGrupo || undefined}
			aria-invalid={erros.groupId ? 'true' : undefined}
			aria-describedby={erros.groupId ? 'grupo-erro' : 'grupo-ajuda'}
		>
			{#if opcoes.podeSemGrupo}
				<option value="">Equipe toda (sem subgrupo)</option>
			{:else}
				<option value="" disabled>Escolha o subgrupo</option>
			{/if}
			{#each opcoes.grupos as g (g.id)}
				<option value={g.id}>{g.name}</option>
			{/each}
		</select>
		{#if erros.groupId}
			<p id="grupo-erro" class="erro" role="alert">{erros.groupId}</p>
		{:else}
			<p id="grupo-ajuda" class="ajuda">
				Onde o evento acontece. Não é o público-alvo: quem pode ver e responder fica em
				“Público-alvo”.
			</p>
		{/if}
	</div>

	<div class="duas-colunas">
		<Campo
			id="inicio"
			tipo="datetime-local"
			rotulo="Começa"
			bind:valor={dados.inicio}
			erro={erros.inicio}
			obrigatorio
		/>
		<Campo
			id="fim"
			tipo="datetime-local"
			rotulo="Termina"
			bind:valor={dados.fim}
			erro={erros.fim}
			ajuda="Opcional."
		/>
	</div>

	<Campo
		id="local"
		rotulo="Local"
		bind:valor={dados.location}
		maxlength="200"
		placeholder="Ex.: Casa da Ana, salão da igreja"
	/>

	<div class="campo-select">
		<label for="responsavel">Responsável</label>
		<select
			id="responsavel"
			bind:value={dados.responsiblePersonId}
			aria-describedby="responsavel-ajuda"
		>
			<option value="">Sem responsável</option>
			{#each opcoes.pessoas as p (p.id)}
				<option value={p.id}>{p.nome}</option>
			{/each}
		</select>
		<p id="responsavel-ajuda" class="ajuda">
			{#if tipoUsaCategorias}
				Opcional. Este tipo já divide funções por categoria; só escolha alguém se houver um
				responsável geral.
			{:else}
				Opcional. Deixe sem responsável quando o evento não tiver um único responsável.
			{/if}
		</p>
	</div>

	<div class="campo-select">
		<label for="descricao">Descrição</label>
		<textarea
			id="descricao"
			bind:value={dados.description}
			rows="3"
			maxlength="2000"
			placeholder="O que vai acontecer, o que levar, recados…"
		></textarea>
	</div>

	<fieldset class="publico" aria-describedby="publico-ajuda">
		<legend>Público-alvo</legend>
		<p id="publico-ajuda" class="ajuda">
			Quem pode ver o evento e confirmar presença. Quem fica de fora não recebe lembretes.
		</p>

		<div class="opcoes-escopo">
			<label class="alternar">
				<input
					type="radio"
					name="publico"
					value="all"
					bind:group={dados.audienceScope}
					onchange={() => limparAlvos('all')}
				/>
				<span>Toda a equipe</span>
			</label>
			<label class="alternar">
				<input
					type="radio"
					name="publico"
					value="groups"
					bind:group={dados.audienceScope}
					onchange={() => limparAlvos('groups')}
				/>
				<span>Subgrupos específicos</span>
			</label>
			<label class="alternar">
				<input
					type="radio"
					name="publico"
					value="people"
					bind:group={dados.audienceScope}
					onchange={() => limparAlvos('people')}
				/>
				<span>Pessoas específicas</span>
			</label>
		</div>

		{#if dados.audienceScope === 'groups'}
			{#if opcoes.grupos.length === 0}
				<p class="ajuda">Não há subgrupos disponíveis para você escolher.</p>
			{:else}
				<ul class="lista-publico">
					{#each opcoes.grupos as g (g.id)}
						<li>
							<label class="alvo">
								<input
									type="checkbox"
									checked={dados.audienceGroupIds.includes(g.id)}
									onchange={() =>
										(dados.audienceGroupIds = alternarAlvo(dados.audienceGroupIds, g.id))}
								/>
								<span>{g.name}</span>
							</label>
						</li>
					{/each}
				</ul>
			{/if}
		{:else if dados.audienceScope === 'people'}
			<div class="busca-publico">
				<label for="busca-publico">Buscar pessoa</label>
				<input
					id="busca-publico"
					type="search"
					bind:value={buscaPublico}
					placeholder="Digite parte do nome"
					autocomplete="off"
				/>
			</div>
			{#if pessoasPublico.length === 0}
				<p class="ajuda">Ninguém encontrado com esse nome.</p>
			{:else}
				<ul class="lista-publico lista-rolavel">
					{#each pessoasPublico as p (p.id)}
						<li>
							<label class="alvo">
								<input
									type="checkbox"
									checked={dados.audiencePersonIds.includes(p.id)}
									onchange={() =>
										(dados.audiencePersonIds = alternarAlvo(dados.audiencePersonIds, p.id))}
								/>
								<span>{p.nome}</span>
							</label>
						</li>
					{/each}
				</ul>
			{/if}
			{#if dados.audiencePersonIds.length > 0}
				<p class="ajuda" aria-live="polite">
					{dados.audiencePersonIds.length}
					{dados.audiencePersonIds.length === 1 ? 'pessoa escolhida' : 'pessoas escolhidas'}.
				</p>
			{/if}
		{/if}

		{#if erros.audience}
			<p id="publico-erro" class="erro" role="alert">{erros.audience}</p>
		{/if}
	</fieldset>

	<fieldset class="rsvp">
		<legend>Confirmação de presença</legend>

		<label class="alternar">
			<input type="checkbox" bind:checked={dados.rsvpEnabled} />
			<span>Pedir que as pessoas respondam se vão</span>
		</label>

		{#if dados.rsvpEnabled}
			<p class="ajuda" id="opcoes-ajuda">
				As respostas que as pessoas podem escolher. Uma opção que já tem respostas pode mudar de
				texto, mas não pode ser removida.
			</p>

			<ul class="opcoes" aria-describedby="opcoes-ajuda">
				{#each dados.rsvpOptions as opcao, i (opcao.key)}
					<li class="opcao">
						<div class="opcao-linha">
							<label class="visualmente-oculto" for={`opcao-${i}`}>Opção {i + 1}</label>
							<input
								id={`opcao-${i}`}
								type="text"
								bind:value={opcao.label}
								maxlength="80"
								aria-invalid={erros.rsvpOptions && !opcao.label.trim() ? 'true' : undefined}
							/>
							{#if comResposta.has(opcao.key)}
								<span class="tem-resposta">Tem respostas</span>
							{:else}
								<button
									type="button"
									class="remover"
									onclick={() => removerOpcao(opcao.key)}
									aria-label={`Remover a opção ${opcao.label || i + 1}`}
								>
									<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
										<path
											d="M4 4l8 8M12 4l-8 8"
											stroke="currentColor"
											stroke-width="1.6"
											stroke-linecap="round"
										/>
									</svg>
								</button>
							{/if}
						</div>
						<label class="conta-como">
							<input type="checkbox" bind:checked={opcao.confirma} />
							<span>Conta como “vou”</span>
						</label>
					</li>
				{/each}
			</ul>

			<div class="nova-opcao">
				<label class="visualmente-oculto" for="nova-opcao">Nova opção de resposta</label>
				<input
					id="nova-opcao"
					type="text"
					bind:value={novaOpcao}
					maxlength="80"
					placeholder="Ex.: Vou de carona"
					onkeydown={(e) => {
						if (e.key === 'Enter') {
							e.preventDefault();
							adicionarOpcao();
						}
					}}
				/>
				<Botao variante="secundario" onclick={adicionarOpcao} desabilitado={!novaOpcao.trim()}>
					Adicionar
				</Botao>
			</div>

			{#if erros.rsvpOptions}
				<p class="erro" role="alert">{erros.rsvpOptions}</p>
			{/if}
		{/if}
	</fieldset>

	{#if modo === 'criar'}
		<fieldset class="rsvp">
			<legend>Repetir</legend>
			<div class="campo-select">
				<label for="repetir">Frequência</label>
				<select id="repetir" bind:value={repetir}>
					<option value="nao">Não repete</option>
					<option value="semanal">Toda semana</option>
					<option value="quinzenal">A cada 15 dias</option>
					<option value="mensal">Todo mês (mesmo dia)</option>
				</select>
			</div>
			{#if repetir !== 'nao'}
				<Campo
					id="repetir-ate"
					tipo="date"
					rotulo="Repetir até (opcional)"
					bind:valor={repetirAte}
					ajuda="Sem data final, a agenda mostra os próximos 3 meses e vai se estendendo sozinha."
				/>
			{/if}
		</fieldset>
	{:else if serie}
		<fieldset class="rsvp">
			<legend>Este encontro se repete ({serie.frequenciaRotulo.toLowerCase()})</legend>
			<label class="alternar">
				<input type="radio" name="escopo" value="ocorrencia" bind:group={escopo} />
				<span>Mudar só este encontro</span>
			</label>
			<label class="alternar">
				<input type="radio" name="escopo" value="futuras" bind:group={escopo} />
				<span>
					Mudar este e os próximos ({serie.proximas}
					{serie.proximas === 1 ? 'encontro' : 'encontros'}). Os que já passaram ficam como estão.
				</span>
			</label>
		</fieldset>
	{/if}

	<div class="acoes">
		<Botao tipo="submit" largura="cheia" carregando={salvando}>
			{modo === 'criar' ? 'Criar evento' : 'Salvar alterações'}
		</Botao>
		<Botao variante="texto" largura="cheia" href={voltarHref}>Voltar sem salvar</Botao>
	</div>
</form>

<style>
	.formulario {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.duas-colunas {
		display: grid;
		gap: var(--esp-4);
	}

	@media (min-width: 480px) {
		.duas-colunas {
			grid-template-columns: 1fr 1fr;
		}
	}

	.campo-select {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.campo-select label,
	legend {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.obrigatorio {
		color: var(--cor-marca);
		margin-left: 2px;
	}

	.opcao-linha input,
	.nova-opcao input {
		background: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		/* 16px evita o zoom automático do Safari no iPhone. */
		font-size: 16px;
		font-family: inherit;
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		transition: border-color var(--transicao);
	}

	input[type='text']:focus-visible {
		border-color: var(--cor-foco);
		outline: 2px solid var(--cor-foco);
		outline-offset: 1px;
	}

	[aria-invalid='true'] {
		border-color: var(--cor-erro);
	}

	.ajuda {
		font-size: var(--texto-sm);
		color: var(--cor-texto-3);
	}

	.erro {
		font-size: var(--texto-sm);
		font-weight: 500;
		color: var(--cor-erro);
	}

	.rsvp {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		min-width: 0;
	}

	.publico {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		min-width: 0;
	}

	.opcoes-escopo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.lista-publico {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.lista-rolavel {
		max-height: 240px;
		overflow-y: auto;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		padding: var(--esp-2);
	}

	.alvo {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		font-size: var(--texto-sm);
		cursor: pointer;
	}

	.alvo input {
		width: 20px;
		height: 20px;
		accent-color: var(--cor-marca);
		flex: none;
	}

	.busca-publico {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.busca-publico label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.busca-publico input {
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		font-size: 16px;
		font-family: inherit;
	}

	legend {
		padding: 0 var(--esp-1);
	}

	.alternar {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		font-size: var(--texto-sm);
		font-weight: 500;
		cursor: pointer;
	}

	.alternar input {
		width: 20px;
		height: 20px;
		accent-color: var(--cor-marca);
		flex: none;
	}

	.opcoes {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.opcao {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.conta-como {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: 32px;
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
		cursor: pointer;
		align-self: flex-start;
	}

	.conta-como input {
		width: 18px;
		height: 18px;
		accent-color: var(--cor-marca);
	}

	.opcao-linha,
	.nova-opcao {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
	}

	.opcao-linha input,
	.nova-opcao input {
		flex: 1;
		min-width: 0;
	}

	.remover {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: var(--toque-min);
		height: var(--toque-min);
		background: none;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		color: var(--cor-texto-2);
		cursor: pointer;
		transition:
			color var(--transicao),
			border-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.remover:active {
		transform: scale(0.95);
	}

	@media (hover: hover) and (pointer: fine) {
		.remover:hover {
			color: var(--cor-erro);
			border-color: var(--cor-erro);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.remover:active {
			transform: none;
		}
	}

	.tem-resposta {
		flex: none;
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-texto-3);
		max-width: 9ch;
		text-align: center;
		line-height: 1.2;
	}

	.acoes {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
</style>
