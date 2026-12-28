<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import { recentes } from '$lib/recentes.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Icone from '$ui/Icone.svelte';
	import { carregamento } from '$lib/carregamento.svelte';
	import EmblemasDaFicha, { buscarEmblemas } from '$lib/emblemas/EmblemasDaFicha.svelte';
	import { pedir, pedirParte } from '$lib/pedir';
	import ResumoAtributos from '$lib/pessoas/ResumoAtributos.svelte';
	import EditorAtributos from '$lib/pessoas/EditorAtributos.svelte';
	import ResumoFrequencia, { buscarFrequencia } from '$lib/pessoas/ResumoFrequencia.svelte';
	import CamposPersonalizados, {
		buscarCampos,
		type CamposDaPessoa
	} from '$lib/pessoas/CamposPersonalizados.svelte';
	import ConsentimentosPessoa, {
		buscarConsentimentos,
		type ConsentimentosDaPessoa
	} from '$lib/pessoas/ConsentimentosPessoa.svelte';
	import type { EmblemasDaPessoa } from '$shared/emblemas';
	import SeletorEntradaEquipe from '$lib/pessoas/SeletorEntradaEquipe.svelte';
	import { NOME_DO_ASSISTENTE } from '$shared/assistente';
	import { ATRIBUTOS_VAZIOS, type AtributosPessoa } from '$shared/atributos';
	import { api } from '$lib/api';
	import { toasts } from '$lib/toasts.svelte';
	import {
		COMO_CONHECEU,
		DIAS,
		TALENTOS,
		TURNOS,
		formatarCep,
		formatarEntradaEquipe,
		entradaGuardada,
		modoDeEntrada,
		montarPayloadEntrada,
		rotuloDe,
		type EdicaoOutside,
		type EntradaEquipe,
		type ModoEntradaEquipe
	} from '$shared/cadastro';
	import { idadeEm } from '$shared/idade';

	type Estagio = string;
	type EstagioInfo = {
		key: string;
		label: string;
		color: string;
		baseRole: 'visitante' | 'membro';
	};
	type Dados = {
		dataNascimento: string | null;
		idade: number | null;
		telefone: string | null;
		whatsapp: string | null;
		email: string | null;
		relacionamento: string | null;
		irmaos: string | null;
		vinculosFamiliares: string | null;
		observacoes: string | null;
		entradaAno?: number | null;
		entradaOutsideId?: string | null;
		entradaOutsideNome?: string | null;
		aindaSemOutside?: boolean | null;
	};

	// Estágios configuráveis (Onda 3): rótulo, cor e acesso vêm do servidor.
	let estagios = $state<EstagioInfo[]>([]);
	const infoEstagio = (key: string) => estagios.find((e) => e.key === key);
	const rotulo = (key: string | null | undefined, reserva?: string) =>
		(key && infoEstagio(key)?.label) || reserva || key || '';

	/** O que muda no acesso, dito antes de confirmar. */
	function efeitoNoAcesso(de: string, para: Estagio): string | null {
		const paraMembro = infoEstagio(para)?.baseRole === 'membro';
		const deMembro =
			infoEstagio(de)?.baseRole === 'membro' || de === 'conselheiro' || de === 'lider';
		if (paraMembro && !deMembro) {
			return 'Passa a ver os subgrupos, as escalas e o próprio financeiro.';
		}
		if (deMembro && !paraMembro) return 'Perde o acesso de membro: volta a ver só os eventos.';
		return null;
	}

	const pessoaId = $derived(page.params.id ?? '');

	let pessoa = $state<any>(null);
	let permissoes = $state<{
		podeEditar: boolean;
		podeEditarAtributos?: boolean;
		estagiosPermitidos: Estagio[];
		podeGerirConsentimento?: boolean;
		podeRemover?: boolean;
		podeGerirAcesso?: boolean;
		podeGerirConselheiro?: boolean;
		conselheiro?: {
			ativo: boolean;
			papelId: string;
			atribuicoes: Array<{
				id: string;
				scopeType: string;
				scopeId: string | null;
				grupoNome: string | null;
			}>;
		} | null;
		mudarDePg?: { destinos: Array<{ id: string; nome: string }>; podeTirarDeTodos: boolean };
	}>({
		podeEditar: false,
		podeEditarAtributos: false,
		estagiosPermitidos: []
	});
	let editandoAtributos = $state(false);
	let historico = $state<any[]>([]);
	let frequencia = $state.raw<any>(null);
	let emblemas = $state.raw<EmblemasDaPessoa | null>(null);
	let campos = $state.raw<CamposDaPessoa | null>(null);
	let consentimentos = $state.raw<ConsentimentosDaPessoa | null>(null);

	// Remover do cadastro (exclusão lógica, restaurável em Administração → Contas).
	let removerAberto = $state(false);
	let removendo = $state(false);
	let erroRemover = $state<string | undefined>(undefined);
	let motivoRemocao = $state('');
	const primeiroNomePessoa = $derived(
		((pessoa?.nome as string) ?? '').trim().split(/\s+/)[0] ?? ''
	);

	async function removerPessoa() {
		removendo = true;
		erroRemover = undefined;
		try {
			const res = await api.post(`/api/pessoas/${pessoaId}/remover`, {
				motivo: motivoRemocao.trim() || undefined
			});
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erroRemover = d.erro ?? 'Não foi possível remover.';
				return;
			}
			removerAberto = false;
			recentes.esquecer(`/pessoas/${pessoaId}`);
			toasts.sucesso(d.mensagem ?? 'Pessoa removida.');
			await goto('/pessoas');
		} catch {
			erroRemover = 'Sem conexão. Tente de novo quando a internet voltar.';
		} finally {
			removendo = false;
		}
	}
	// Gestão rápida do cargo de Conselheiro
	let escopoConselheiro = $state<'global' | 'group'>('global');
	let conselheiroAberto = $state(false);
	let salvandoConselheiro = $state(false);
	let erroConselheiro = $state<string | undefined>(undefined);

	function descreverEscopoConselheiro(a: { scopeType: string; grupoNome: string | null }) {
		if (a.scopeType === 'global') return 'Toda a equipe';
		if (a.scopeType === 'group')
			return a.grupoNome ? `Subgrupo ${a.grupoNome}` : 'Subgrupo específico';
		return 'Próprio';
	}

	async function confirmarConselheiro() {
		const info = permissoes.conselheiro;
		if (!info) return;
		salvandoConselheiro = true;
		erroConselheiro = undefined;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			if (!info.ativo) {
				const usarGrupo = escopoConselheiro === 'group' && Boolean(pessoa?.grupo?.id);
				const res = await api.post('/api/admin/atribuicoes', {
					personId: pessoaId,
					roleId: info.papelId,
					scopeType: usarGrupo ? 'group' : 'global',
					scopeId: usarGrupo ? pessoa.grupo.id : null
				});
				const d = await res.json().catch(() => ({}));
				if (!res.ok) {
					erroConselheiro = d.erro ?? 'Não foi possível atribuir o cargo de conselheiro.';
					return;
				}
				conselheiroAberto = false;
				const msg = `${primeiroNomePessoa} agora é conselheiro(a).`;
				mensagem = msg;
				toasts.sucesso(msg);
				await tela.carregar();
			} else {
				for (const atrib of info.atribuicoes) {
					const res = await api.delete(`/api/admin/atribuicoes/${atrib.id}`);
					const d = await res.json().catch(() => ({}));
					if (!res.ok) {
						erroConselheiro = d.erro ?? 'Não foi possível remover o cargo de conselheiro.';
						return;
					}
				}
				conselheiroAberto = false;
				const msg = `Cargo de conselheiro removido de ${primeiroNomePessoa}.`;
				mensagem = msg;
				toasts.sucesso(msg);
				await tela.carregar();
			}
		} catch {
			erroConselheiro = 'Sem conexão. Tente de novo quando a internet voltar.';
		} finally {
			salvandoConselheiro = false;
		}
	}

	let historicoGrupos = $state<any[]>([]);

	// Mudar de PG
	const SEM_PG = '__sem_pg__';
	let novoPg = $state('');
	let motivoPg = $state('');
	let mudandoPg = $state(false);
	const podeMudarPg = $derived(
		(permissoes.mudarDePg?.destinos.length ?? 0) > 0 ||
			Boolean(permissoes.mudarDePg?.podeTirarDeTodos)
	);
	let mensagem = $state<string | undefined>(undefined);

	// Jornada
	let destino = $state<Estagio | null>(null);
	let motivo = $state('');
	let movendo = $state(false);

	// Edição
	let editando = $state(false);
	let salvando = $state(false);
	let erroEdicao = $state<string | undefined>(undefined);
	let campoComErro = $state<string | null>(null);
	let form = $state({
		nome: '',
		dataNascimento: '',
		telefone: '',
		whatsapp: '',
		email: '',
		relacionamento: '',
		irmaos: '',
		vinculosFamiliares: '',
		observacoes: ''
	});
	let edicoesOutside = $state<EdicaoOutside[]>([]);
	let formEntradaModo = $state<ModoEntradaEquipe | ''>('');
	let formEntradaOutsideId = $state('');
	let formEntradaAno = $state('');
	let erroEntrada = $state<string | undefined>(undefined);

	// Os dados já têm o que acabou de ser salvo. Quem não os vê lê só a entrada.
	const entradaSalva = $derived.by((): EntradaEquipe | null => {
		const d: Dados | null = pessoa?.dados ?? null;
		if (!d) return pessoa?.entradaEquipe ?? null;
		return {
			ano: d.entradaAno ?? null,
			outsideId: d.entradaOutsideId ?? null,
			outsideNome: d.entradaOutsideNome ?? null,
			aindaSemOutside: d.aindaSemOutside ?? null
		};
	});
	const textoEntradaPessoa = $derived(formatarEntradaEquipe(entradaSalva, { comTempo: true }));

	// Tudo junto: a parte que chegasse depois empurraria o que a pessoa já está lendo.
	const tela = carregamento({
		buscar: async () => {
			const id = pessoaId;
			const [ficha, outside, ...partes] = await Promise.all([
				pedir<any>(api.get(`/api/pessoas/${id}`)),
				pedirParte<{ edicoes?: EdicaoOutside[] }>(api.get('/api/cadastro/outside')),
				buscarFrequencia(id),
				buscarEmblemas(id),
				buscarCampos(id),
				buscarConsentimentos(id)
			]);
			return { ficha, outside, partes };
		},
		mostrar: ({ ficha, outside, partes }) => {
			pessoa = ficha.pessoa;
			permissoes = ficha.permissoes;
			historico = ficha.historico ?? [];
			historicoGrupos = ficha.historicoGrupos ?? [];
			estagios = ficha.estagios ?? [];
			if (outside) edicoesOutside = outside.edicoes ?? [];
			const [aFrequencia, osEmblemas, osCampos, osConsentimentos] = partes;
			if (aFrequencia !== undefined) frequencia = aFrequencia;
			if (osEmblemas !== undefined) emblemas = osEmblemas;
			if (osCampos !== undefined) campos = osCampos;
			if (osConsentimentos !== undefined) consentimentos = osConsentimentos;
		},
		podeAtualizar: () => !editando && !editandoAtributos
	});

	$effect(() => {
		void pessoaId;
		// Ao navegar direto entre fichas (ex.: Visitados recentemente), limpa estados da ficha anterior.
		untrack(() => {
			editando = false;
			editandoAtributos = false;
			removerAberto = false;
			erroRemover = undefined;
			motivoRemocao = '';
			conselheiroAberto = false;
			erroConselheiro = undefined;
			escopoConselheiro = 'global';
			mensagem = undefined;
			pessoa = null;
			frequencia = emblemas = campos = consentimentos = null;
			void tela.recomecar();
		});
	});

	async function contarEAtualizar(oQueMudou: string) {
		mensagem = oQueMudou;
		await tela.carregar();
	}

	function abrirEdicao() {
		const dados: Dados = pessoa.dados;
		form = {
			nome: pessoa.nome,
			dataNascimento: dados.dataNascimento ?? '',
			telefone: dados.telefone ?? '',
			whatsapp: dados.whatsapp ?? '',
			email: dados.email ?? '',
			relacionamento: dados.relacionamento ?? '',
			irmaos: dados.irmaos ?? '',
			vinculosFamiliares: dados.vinculosFamiliares ?? '',
			observacoes: dados.observacoes ?? ''
		};
		formEntradaModo = modoDeEntrada(entradaSalva) ?? '';
		formEntradaOutsideId = dados.entradaOutsideId ?? '';
		formEntradaAno = dados.entradaAno != null ? String(dados.entradaAno) : '';
		erroEntrada = undefined;
		erroEdicao = undefined;
		campoComErro = null;
		mensagem = undefined;
		editando = true;
	}

	async function salvar(e: SubmitEvent) {
		e.preventDefault();
		erroEdicao = undefined;
		erroEntrada = undefined;
		campoComErro = null;

		const id = pessoaId;
		let entradaPayload = {};
		let entradaNova = {};
		if (!restrito) {
			const resEntrada = montarPayloadEntrada({
				modo: formEntradaModo,
				outsideId: formEntradaOutsideId,
				ano: formEntradaAno
			});
			if (!resEntrada.ok) {
				erroEntrada = resEntrada.erro;
				return;
			}
			entradaPayload = resEntrada.payload;
			entradaNova = entradaGuardada(resEntrada.payload, edicoesOutside);
		}

		salvando = true;

		// Menor sem consentimento: só nome e nascimento vão (os demais nem aparecem).
		const corpo = restrito
			? { nome: form.nome, dataNascimento: form.dataNascimento || null }
			: {
					...form,
					dataNascimento: form.dataNascimento || null,
					...entradaPayload
				};

		try {
			const res = await api.patch(`/api/pessoas/${id}`, corpo);
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				if (d.mensagem) toasts.sucesso(d.mensagem);
				// Quem salvou já pode ter ido para outra ficha.
				if (id !== pessoaId) return;
				mensagem = d.mensagem;
				editando = false;
				// Já aparece: a releitura pode demorar.
				const { nome, ...dados } = corpo;
				const idade = dados.dataNascimento ? idadeEm(dados.dataNascimento) : null;
				pessoa = {
					...pessoa,
					nome,
					dados: { ...pessoa.dados, ...dados, idade, ...entradaNova }
				};
				void tela.carregar();
			} else {
				erroEdicao = d.erro ?? 'Não foi possível salvar.';
				campoComErro = d.campo ?? null;
			}
		} catch {
			erroEdicao = 'Sem conexão. Nada foi salvo.';
		} finally {
			salvando = false;
		}
	}

	async function mudarPg() {
		if (!novoPg) return;
		mudandoPg = true;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post('/api/grupos/transferencias', {
				pessoas: [pessoaId],
				paraGrupoId: novoPg === SEM_PG ? null : novoPg,
				motivo: motivoPg.trim() || null
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = d.mensagem;
				if (d.mensagem) toasts.sucesso(d.mensagem);
				novoPg = '';
				motivoPg = '';
				await tela.carregar();
			} else {
				tela.erro = d.erro ?? 'Não foi possível mudar de subgrupo.';
			}
		} catch {
			tela.erro = 'Sem conexão. A pessoa continua no mesmo subgrupo.';
		} finally {
			mudandoPg = false;
		}
	}

	/** Estágios e subgrupos numa linha do tempo só, do mais recente ao mais antigo. */
	const linhaDoTempo = $derived(
		[
			...historico.map((h) => ({
				id: `e-${h.id}`,
				em: h.em as string,
				titulo: h.paraRotulo as string,
				detalhe: [h.de ? `de ${h.deRotulo}` : null, h.por ? `por ${h.por}` : null],
				motivo: h.motivo as string | null
			})),
			...historicoGrupos.map((g) => ({
				id: `g-${g.id}`,
				em: g.em as string,
				titulo: g.para
					? g.de
						? `Mudou para ${g.para}`
						: `Entrou em ${g.para}`
					: 'Saiu dos subgrupos',
				detalhe: [
					g.de && g.para ? `vindo de ${g.de}` : g.de ? `estava em ${g.de}` : null,
					g.por ? `por ${g.por}` : null,
					g.origem === 'ia' ? `sugestão do ${NOME_DO_ASSISTENTE} aceita` : null
				],
				motivo: g.motivo as string | null
			}))
		].sort((a, b) => new Date(b.em).getTime() - new Date(a.em).getTime())
	);

	async function mover() {
		if (!destino) return;
		movendo = true;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post(`/api/pessoas/${pessoaId}/estagio`, {
				estagio: destino,
				motivo: motivo.trim() || null
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = d.mensagem;
				if (d.mensagem) toasts.sucesso(d.mensagem);
				destino = null;
				motivo = '';
				await tela.carregar();
			} else {
				tela.erro = d.erro ?? 'Não foi possível mudar o estágio.';
			}
		} catch {
			tela.erro = 'Sem conexão. O estágio não mudou.';
		} finally {
			movendo = false;
		}
	}

	function data(iso: string | null, comHora = false) {
		if (!iso) return '';
		const d = iso.length === 10 ? new Date(`${iso}T12:00:00`) : new Date(iso);
		return d.toLocaleDateString('pt-BR', {
			day: '2-digit',
			month: 'short',
			year: 'numeric',
			...(comHora && { hour: '2-digit', minute: '2-digit' })
		});
	}

	const linhasDados = $derived.by((): Array<[string, string | null]> => {
		const d: Dados | null = pessoa?.dados ?? null;
		if (!d) return [];
		return [
			['Nascimento', d.dataNascimento ? `${data(d.dataNascimento)} (${d.idade} anos)` : null],
			['WhatsApp', d.whatsapp],
			['Telefone', d.telefone],
			['E-mail', d.email],
			['Relacionamento', d.relacionamento],
			['Irmãos', d.irmaos],
			['Vínculos familiares', d.vinculosFamiliares],
			['Entrada nos Eagles', textoEntradaPessoa],
			['Observações', d.observacoes]
		];
	});

	/** Menor sem consentimento de dados cadastrais: cadastro mínimo (RN-30). */
	const restrito = $derived(
		Boolean(pessoa?.ehMenor) && !(pessoa?.consentimentos ?? []).includes('dados_cadastrais')
	);

	const cargosPessoa = $derived<Array<{ chave: string; nome: string }>>(
		pessoa?.cargos ?? (pessoa?.lider ? [{ chave: 'lider', nome: 'Líder' }] : [])
	);

	const erroDe = (campo: string) => (campoComErro === campo ? erroEdicao : undefined);
</script>

<svelte:head>
	<title>{pessoa?.nome ?? 'Pessoa'} · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<a href="/pessoas" class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>Pessoas</span>
		</a>

		{#if tela.erro && tela.carregou}<Aviso tom="erro">{tela.erro}</Aviso>{/if}
		{#if mensagem}<Aviso tom="sucesso">{mensagem}</Aviso>{/if}

		{#if tela.carregando}
			<Esqueleto variante="perfil" rotulo="Carregando ficha" />
		{:else if !tela.carregou}
			<FalhaAoCarregar icone="pessoas" oQue="a ficha" motivo={tela.erro} aoTentar={tela.carregar} />
		{:else if pessoa}
			<header class="cabecalho">
				<h1>{pessoa.nome}</h1>
				<div class="chips">
					<span
						class="chip chip-{pessoa.estagio}"
						style:border-color={pessoa.estagioCor ?? undefined}
						style:color={pessoa.estagioCor ?? undefined}>{pessoa.estagioRotulo}</span
					>
					{#each cargosPessoa as cargo (cargo.chave)}
						<span class="chip chip-cargo chip-{cargo.chave}">{cargo.nome}</span>
					{/each}
				</div>
				<p class="sub">
					{pessoa.grupo ? pessoa.grupo.nome : 'Sem subgrupo'}
					{#if textoEntradaPessoa}· {textoEntradaPessoa}{:else if pessoa.dataEntrada}· nos Eagles
						desde {data(pessoa.dataEntrada)}{/if}
				</p>
			</header>

			<!-- Jornada -->
			{#if permissoes.estagiosPermitidos.length > 0}
				<section class="bloco" aria-labelledby="titulo-jornada">
					<h2 id="titulo-jornada">Caminhada</h2>

					{#if !destino}
						<p class="sub">Mover {pessoa.nome.split(' ')[0]} para:</p>
						<div class="botoes">
							{#each permissoes.estagiosPermitidos as e (e)}
								<Botao variante="secundario" onclick={() => (destino = e)}>{rotulo(e)}</Botao>
							{/each}
						</div>
					{:else}
						<p>
							De <strong>{pessoa.estagioRotulo}</strong> para
							<strong>{rotulo(destino)}</strong>.
						</p>
						{#if efeitoNoAcesso(pessoa.estagio, destino)}
							<Aviso tom="info">{efeitoNoAcesso(pessoa.estagio, destino)}</Aviso>
						{/if}
						<div class="campo-texto">
							<label for="motivo">Motivo (opcional, fica no histórico)</label>
							<textarea
								id="motivo"
								bind:value={motivo}
								rows="2"
								maxlength="500"
								placeholder="Ex.: vem ao PG há dois meses"
							></textarea>
						</div>
						<div class="botoes">
							<Botao carregando={movendo} onclick={mover}>Confirmar</Botao>
							<Botao variante="texto" desabilitado={movendo} onclick={() => (destino = null)}>
								Voltar
							</Botao>
						</div>
					{/if}
				</section>
			{/if}

			<!-- Frequência -->
			<ResumoFrequencia {frequencia} pessoaId={pessoa.id} />

			<EmblemasDaFicha
				dela={emblemas}
				pessoaId={pessoa.id}
				nome={primeiroNomePessoa}
				aoMudar={tela.carregar}
			/>

			<!-- Perfil de Atributos (Draft) -->
			<section class="bloco" aria-labelledby="titulo-atributos">
				<div class="cabecalho-bloco">
					<h2 id="titulo-atributos">Atributos (Draft)</h2>
					<div class="acoes-bloco">
						<a href="/draft" class="link-sutil">Abrir Draft</a>
						{#if permissoes.podeEditarAtributos && !restrito && !editandoAtributos}
							<Botao variante="texto" onclick={() => (editandoAtributos = true)}>Avaliar</Botao>
						{/if}
					</div>
				</div>

				{#if restrito}
					<Aviso tom="info" titulo="Menor de 18 anos">
						Perfil de atributos e medidas ficam indisponíveis até o responsável dar consentimento
						(LGPD) — registre em "Consentimentos" abaixo.
					</Aviso>
				{:else if editandoAtributos}
					<EditorAtributos
						pessoaId={pessoa.id}
						pessoaNome={pessoa.nome}
						inicial={(pessoa.atributos ?? ATRIBUTOS_VAZIOS) as AtributosPessoa}
						onSalvo={(atributosAtualizados, msg) => {
							pessoa = { ...pessoa, atributos: atributosAtualizados };
							mensagem = msg;
							editandoAtributos = false;
						}}
						onCancelar={() => (editandoAtributos = false)}
					/>
				{:else}
					<ResumoAtributos
						nome={pessoa.nome}
						atributos={(pessoa.atributos ?? ATRIBUTOS_VAZIOS) as AtributosPessoa}
					/>
				{/if}
			</section>

			<!-- Subgrupo -->
			{#if podeMudarPg}
				<section class="bloco" aria-labelledby="titulo-pg">
					<h2 id="titulo-pg">Subgrupo</h2>
					<p class="sub">Hoje: {pessoa.grupo ? pessoa.grupo.nome : 'sem subgrupo'}</p>
					<div class="campo-texto">
						<label for="novo-pg">Mudar para</label>
						<select id="novo-pg" bind:value={novoPg}>
							<option value="" disabled>Escolha o subgrupo</option>
							{#each permissoes.mudarDePg?.destinos ?? [] as g (g.id)}
								<option value={g.id}>{g.nome}</option>
							{/each}
							{#if permissoes.mudarDePg?.podeTirarDeTodos}
								<option value={SEM_PG}>Tirar de todos os subgrupos</option>
							{/if}
						</select>
					</div>
					{#if novoPg}
						<div class="campo-texto">
							<label for="motivo-pg">Motivo (opcional, fica no histórico)</label>
							<textarea id="motivo-pg" bind:value={motivoPg} rows="2" maxlength="500"></textarea>
						</div>
						<div class="botoes">
							<Botao carregando={mudandoPg} onclick={mudarPg}>Mudar de subgrupo</Botao>
							<Botao variante="texto" desabilitado={mudandoPg} onclick={() => (novoPg = '')}>
								Cancelar
							</Botao>
						</div>
					{/if}
				</section>
			{/if}

			<!-- Do cadastro pelo link: região, disponibilidade, talentos, responsável -->
			{#if pessoa.cadastro && (pessoa.cadastro.cidade || pessoa.cadastro.cep || pessoa.cadastro.talentos?.length || pessoa.cadastro.dias?.length || pessoa.cadastro.comoConheceu || pessoa.cadastro.responsavel || textoEntradaPessoa)}
				{@const c = pessoa.cadastro}
				<section class="bloco" aria-labelledby="titulo-cadastro">
					<h2 id="titulo-cadastro">Do cadastro</h2>
					<dl class="lista-cadastro">
						{#if c.responsavel}
							<div>
								<dt>Responsável</dt>
								<dd>{c.responsavel.nome} · {c.responsavel.telefone}</dd>
							</div>
						{/if}
						{#if c.cep}
							<div>
								<dt>Região</dt>
								<dd>
									{[c.bairro, c.cidade && `${c.cidade}/${c.uf}`].filter(Boolean).join(' · ') || '—'} (CEP
									{formatarCep(c.cep)})
								</dd>
							</div>
						{/if}
						{#if c.comoConheceu}
							<div>
								<dt>Como chegou</dt>
								<dd>
									{rotuloDe(COMO_CONHECEU, c.comoConheceu)}{c.convidadoPor
										? ` · convite de ${c.convidadoPor}`
										: ''}
								</dd>
							</div>
						{/if}
						{#if textoEntradaPessoa}
							<div>
								<dt>Entrada</dt>
								<dd>{textoEntradaPessoa}</dd>
							</div>
						{/if}
						{#if c.dias.length || c.turnos.length}
							<div>
								<dt>Disponível</dt>
								<dd>
									{[
										c.dias.map((d: string) => rotuloDe(DIAS, d)).join(', '),
										c.turnos.map((t: string) => rotuloDe(TURNOS, t)).join(', ')
									]
										.filter(Boolean)
										.join(' · ')}
								</dd>
							</div>
						{/if}
						{#if c.temConducao !== null}
							<div>
								<dt>Condução</dt>
								<dd>
									{c.temConducao ? 'Tem' : 'Não tem'}{c.podeDarCarona ? ' · pode dar carona' : ''}
								</dd>
							</div>
						{/if}
						{#if c.talentos.length}
							<div>
								<dt>Talentos</dt>
								<dd>{c.talentos.map((t: string) => rotuloDe(TALENTOS, t)).join(', ')}</dd>
							</div>
						{/if}
					</dl>
				</section>
			{/if}

			<!-- Dados -->
			{#if pessoa.dados}
				<section class="bloco" aria-labelledby="titulo-dados">
					<div class="cabecalho-bloco">
						<h2 id="titulo-dados">Dados</h2>
						{#if permissoes.podeEditar && !editando}
							<Botao variante="texto" onclick={abrirEdicao}>Editar</Botao>
						{/if}
					</div>

					{#if restrito}
						<Aviso tom="info" titulo="Menor de 18 anos">
							Fica só com nome e presença até o responsável dar consentimento (LGPD). Registre o
							consentimento de dados cadastrais em "Consentimentos" para liberar o restante.
						</Aviso>
					{/if}

					{#if editando}
						<form class="formulario" onsubmit={salvar} novalidate>
							{#if erroEdicao && !campoComErro}<Aviso tom="erro">{erroEdicao}</Aviso>{/if}

							<Campo
								id="nome"
								rotulo="Nome"
								bind:valor={form.nome}
								erro={erroDe('nome')}
								obrigatorio
								maxlength="120"
							/>
							<Campo
								id="dataNascimento"
								tipo="date"
								rotulo="Data de nascimento"
								bind:valor={form.dataNascimento}
								erro={erroDe('dataNascimento')}
								ajuda="Idade mínima: 16 anos."
							/>

							{#if !restrito}
								<Campo
									id="whatsapp"
									tipo="tel"
									inputmode="tel"
									rotulo="WhatsApp"
									bind:valor={form.whatsapp}
									erro={erroDe('whatsapp')}
								/>
								<Campo
									id="telefone"
									tipo="tel"
									inputmode="tel"
									rotulo="Telefone"
									bind:valor={form.telefone}
									erro={erroDe('telefone')}
								/>
								<Campo
									id="email"
									tipo="email"
									inputmode="email"
									rotulo="E-mail"
									bind:valor={form.email}
									erro={erroDe('email')}
									ajuda="Contato para falar com a pessoa. O acesso ao app muda pelo convite."
								/>
								<Campo
									id="relacionamento"
									rotulo="Relacionamento"
									bind:valor={form.relacionamento}
									maxlength="80"
									placeholder="Ex.: solteiro(a), namorando, casado(a)"
								/>
								<Campo id="irmaos" rotulo="Irmãos" bind:valor={form.irmaos} maxlength="250" />
								<div class="campo-texto">
									<label for="vinculos">Vínculos familiares na comunidade</label>
									<textarea
										id="vinculos"
										bind:value={form.vinculosFamiliares}
										rows="2"
										maxlength="500"
									></textarea>
								</div>
								<div class="campo-texto">
									<label for="observacoes">Observações</label>
									<textarea
										id="observacoes"
										bind:value={form.observacoes}
										rows="3"
										maxlength="1000"
										aria-describedby="observacoes-ajuda"
									></textarea>
									<p id="observacoes-ajuda" class="ajuda">
										Só quem cuida da pessoa vê. Escreva o que você diria a ela.
									</p>
								</div>
								<SeletorEntradaEquipe
									edicoes={edicoesOutside}
									atual={entradaSalva}
									bind:modo={formEntradaModo}
									bind:outsideId={formEntradaOutsideId}
									bind:ano={formEntradaAno}
									erro={erroEntrada ?? erroDe('entradaOutsideId') ?? erroDe('entradaAno')}
									idPrefix="ficha-entrada"
								/>
							{/if}

							<div class="botoes">
								<Botao tipo="submit" carregando={salvando}>Salvar</Botao>
								<Botao variante="texto" desabilitado={salvando} onclick={() => (editando = false)}>
									Cancelar
								</Botao>
							</div>
						</form>
					{:else}
						<dl class="dados">
							{#each linhasDados as [rotulo, valor] (rotulo)}
								{#if valor}
									<div class="dado">
										<dt>{rotulo}</dt>
										<dd>{valor}</dd>
									</div>
								{/if}
							{/each}
						</dl>
						{#if !linhasDados.some(([, v]) => v)}
							<p class="sub">
								Nada preenchido ainda. O cadastro é progressivo: complete quando souber.
							</p>
						{/if}
					{/if}
				</section>
			{/if}

			{#if pessoa.dados}
				<CamposPersonalizados dados={campos} pessoaId={pessoa.id} aoSalvar={contarEAtualizar} />
				<ConsentimentosPessoa
					dados={consentimentos}
					pessoaId={pessoa.id}
					aoMudar={contarEAtualizar}
				/>
			{/if}

			<!-- Histórico -->
			<section class="bloco" aria-labelledby="titulo-historico">
				<h2 id="titulo-historico">Histórico</h2>
				{#if linhaDoTempo.length === 0}
					<p class="sub">Nenhuma mudança registrada ainda.</p>
				{:else}
					<ol class="linha-do-tempo">
						{#each linhaDoTempo as h (h.id)}
							<li>
								<strong>{h.titulo}</strong>
								<span class="detalhe">
									{[h.detalhe[0], data(h.em, true), ...h.detalhe.slice(1)]
										.filter(Boolean)
										.join(' · ')}
								</span>
								{#if h.motivo}<span class="motivo">{h.motivo}</span>{/if}
							</li>
						{/each}
					</ol>
				{/if}
			</section>

			{#if permissoes.podeGerirConselheiro && permissoes.conselheiro}
				<section class="bloco" aria-labelledby="titulo-cargo">
					<div class="cabecalho-bloco">
						<h2 id="titulo-cargo">Cargo na equipe</h2>
						<a href="/admin?aba=rbac" class="link-sutil">Papéis e permissões</a>
					</div>
					{#if permissoes.conselheiro.ativo}
						<p class="sub">
							{primeiroNomePessoa} tem cargo de <strong>Conselheiro</strong>
							({permissoes.conselheiro.atribuicoes.map(descreverEscopoConselheiro).join(', ')}).
						</p>
						<div class="botoes">
							<Botao
								variante="secundario"
								onclick={() => {
									erroConselheiro = undefined;
									conselheiroAberto = true;
								}}
							>
								Remover cargo de conselheiro
							</Botao>
						</div>
					{:else}
						<p class="sub">
							Conselheiros ajudam a acompanhar pessoas, registrar presença, organizar escalas e
							revisar solicitações da equipe.
						</p>
						{#if pessoa.grupo}
							<div class="campo-texto">
								<label for="escopo-conselheiro">Alcance do cargo</label>
								<select id="escopo-conselheiro" bind:value={escopoConselheiro}>
									<option value="global">Toda a equipe (recomendado)</option>
									<option value="group">Apenas o subgrupo {pessoa.grupo.nome}</option>
								</select>
							</div>
						{/if}
						<div class="botoes">
							<Botao
								variante="secundario"
								onclick={() => {
									erroConselheiro = undefined;
									conselheiroAberto = true;
								}}
							>
								Tornar conselheiro
							</Botao>
						</div>
					{/if}
				</section>
			{/if}

			{#if permissoes.podeGerirAcesso || permissoes.podeRemover}
				<section class="bloco" aria-labelledby="titulo-acesso">
					<h2 id="titulo-acesso">Acesso e cadastro</h2>
					<p class="sub">
						Senha esquecida, conta bloqueada, celular perdido ou saída da equipe: o suporte fica na
						Administração, e tudo vai para a auditoria.
					</p>
					<div class="acoes-suporte">
						{#if permissoes.podeGerirAcesso}
							<Botao variante="secundario" href="/admin?aba=contas&pessoa={pessoaId}">
								<span class="com-icone"><Icone nome="chave" tamanho={16} />Gerenciar acesso</span>
							</Botao>
						{/if}
						{#if permissoes.podeRemover}
							<Botao
								variante="destrutivo"
								onclick={() => {
									motivoRemocao = '';
									erroRemover = undefined;
									removerAberto = true;
								}}
							>
								<span class="com-icone"
									><Icone nome="lixeira" tamanho={16} />Remover do cadastro</span
								>
							</Botao>
						{/if}
					</div>
				</section>
			{/if}
		{/if}
	</div>
</main>

{#if permissoes.podeGerirConselheiro && permissoes.conselheiro && pessoa}
	<Confirmacao
		bind:aberta={conselheiroAberto}
		titulo={permissoes.conselheiro.ativo
			? `Remover cargo de conselheiro de ${pessoa.nome}?`
			: `Tornar ${pessoa.nome} conselheiro(a)?`}
		rotuloConfirmar={permissoes.conselheiro.ativo ? 'Remover cargo' : 'Confirmar conselheiro'}
		tom={permissoes.conselheiro.ativo ? 'perigo' : 'padrao'}
		carregando={salvandoConselheiro}
		erro={erroConselheiro}
		aoConfirmar={confirmarConselheiro}
	>
		<p>
			{#if permissoes.conselheiro.ativo}
				{primeiroNomePessoa} perde imediatamente as permissões de conselheiro e mantém o estágio atual
				na jornada. A alteração fica registrada na auditoria.
			{:else if escopoConselheiro === 'group' && pessoa.grupo}
				{primeiroNomePessoa} passará a ter permissões de conselheiro no subgrupo
				<strong>{pessoa.grupo.nome}</strong>. A atribuição fica registrada na auditoria e pode ser
				ajustada depois em Administração → Papéis e permissões.
			{:else}
				{primeiroNomePessoa} passará a ter permissões de conselheiro em toda a equipe. A atribuição fica
				registrada na auditoria e pode ser ajustada depois em Administração → Papéis e permissões.
			{/if}
		</p>
	</Confirmacao>
{/if}

{#if permissoes.podeRemover && pessoa}
	<Confirmacao
		bind:aberta={removerAberto}
		titulo="Remover {pessoa.nome} do cadastro?"
		rotuloConfirmar="Remover do cadastro"
		tom="perigo"
		exigirTexto={primeiroNomePessoa}
		carregando={removendo}
		erro={erroRemover}
		aoConfirmar={removerPessoa}
	>
		<p>
			{primeiroNomePessoa} some das listas, escalas e subgrupos e perde o acesso ao app. Presença, financeiro
			e histórico ficam guardados, e dá para restaurar depois em Administração → Contas.
		</p>
		<label class="motivo-remocao" for="motivo-remocao">
			<span>Motivo (opcional, fica na auditoria)</span>
			<textarea id="motivo-remocao" rows="2" maxlength="300" bind:value={motivoRemocao}></textarea>
		</label>
	</Confirmacao>
{/if}

<style>
	.lista-cadastro {
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.lista-cadastro div {
		display: grid;
		grid-template-columns: 112px 1fr;
		gap: var(--esp-3);
		font-size: var(--texto-sm);
	}

	.lista-cadastro dt {
		color: var(--cor-texto-2);
	}

	.lista-cadastro dd {
		margin: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.cabecalho {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.chip {
		font-size: var(--texto-xs);
		font-weight: 700;
		padding: 2px 10px;
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
	}

	.chip-recorrente {
		background: var(--cor-aviso-suave);
		color: var(--cor-aviso);
	}

	.chip-membro {
		background: var(--cor-sucesso-suave);
		color: var(--cor-sucesso);
		border: 1px solid var(--cor-sucesso);
	}

	.chip-cargo {
		background: var(--cor-superficie-2);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
	}

	.chip-conselheiro {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
		border: 1px solid var(--cor-marca-borda, var(--cor-marca));
	}

	.chip-lider {
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
		border: 1px solid var(--cor-marca);
	}

	.sub {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.bloco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	.bloco h2 {
		font-size: var(--texto-lg);
	}

	.acoes-suporte {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.com-icone {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
	}

	.motivo-remocao {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.motivo-remocao textarea {
		width: 100%;
		resize: vertical;
	}

	.cabecalho-bloco {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	.acoes-bloco {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-3);
	}

	.link-sutil {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-marca);
		min-height: var(--toque-min);
		display: inline-flex;
		align-items: center;
	}

	.botoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.formulario {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.campo-texto {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.campo-texto label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.ajuda {
		font-size: var(--texto-sm);
		color: var(--cor-texto-3);
	}

	.dados {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.dado {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.dado dt {
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-texto-3);
	}

	.dado dd {
		margin: 0;
		overflow-wrap: anywhere;
		white-space: pre-line;
	}

	.linha-do-tempo {
		list-style: none;
		padding: 0 0 0 var(--esp-4);
		border-left: 2px solid var(--cor-linha);
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.linha-do-tempo li {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.linha-do-tempo li::before {
		content: '';
		position: absolute;
		left: calc(-1 * var(--esp-4) - 6px);
		top: 6px;
		width: 10px;
		height: 10px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca);
		border: 2px solid var(--cor-fundo);
	}

	.detalhe {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.motivo {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
		font-style: italic;
	}
</style>
