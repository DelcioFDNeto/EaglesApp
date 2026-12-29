<script lang="ts">
	import { onMount, tick } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import AvisoDaCopia from '$ui/AvisoDaCopia.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Icone from '$ui/Icone.svelte';
	import Marca from '$ui/Marca.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { carregamento } from '$lib/carregamento.svelte';
	import { SEM_CONEXAO, pedirParte } from '$lib/pedir';
	import { sessao } from '$lib/sessao.svelte';
	import { toasts } from '$lib/toasts.svelte';
	import { fichaDraftCompleta } from '$lib/conquistas/regras';
	import { emblemas } from '$lib/emblemas/estado.svelte';
	import MeusEmblemas from '$lib/emblemas/MeusEmblemas.svelte';
	import NaCarta from '$lib/emblemas/NaCarta.svelte';
	import CartaoEagles from '$lib/cadastro/CartaoEagles.svelte';
	import { ehMenor as fichaDeMenor } from '$lib/cadastro/estado';
	import { fichaDoPerfil } from '$lib/cadastro/ficha-do-perfil';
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
	import OndeServiu from '$lib/pessoas/OndeServiu.svelte';
	import SeletorEntradaEquipe from '$lib/pessoas/SeletorEntradaEquipe.svelte';
	import {
		entradaGuardada,
		formatarEntradaEquipe,
		modoDeEntrada,
		montarPayloadEntrada,
		type EdicaoOutside,
		type EntradaEquipe,
		type ModoEntradaEquipe
	} from '$shared/cadastro';
	import {
		ATRIBUTOS_VAZIOS,
		LATERALIDADES,
		ROTULO_LATERALIDADE,
		TAMANHOS_CAMISETA,
		formatarAltura,
		parsePesoTexto,
		type AtributosPessoa,
		type Lateralidade,
		type TamanhoCamiseta
	} from '$shared/atributos';
	import { MAIORIDADE, idadeEm } from '$shared/idade';
	import { api, apiCache, buscarBlobUrl, type Perfil } from '$lib/api';
	import { maisNovo } from '$lib/cache/sync';
	import { FORMATOS_DA_FOTO } from '$lib/foto/de-perfil';
	import FolhaDaFoto from '$lib/foto/FolhaDaFoto.svelte';

	const ehMaster = $derived((sessao.dados?.papeis ?? []).includes('master'));
	// O perfil é de quem entrou para a equipe (EM-13): por aqui, o visitante cuida só da conta.
	const semPerfil = $derived(
		sessao.dados !== null && !sessao.dados.permissoes.includes('person.view')
	);
	let perfil = $state<Perfil | null>(null);
	let frequencia = $state.raw<any>(null);
	let campos = $state.raw<CamposDaPessoa | null>(null);
	let consentimentos = $state.raw<ConsentimentosDaPessoa | null>(null);
	// A carta de jogador do cadastro, no topo do perfil, só para ver.
	const fichaCarta = $derived(perfil ? fichaDoPerfil(perfil) : null);
	let editando = $state(false);
	let editandoAtributos = $state(false);
	let mensagem = $state<string | undefined>(undefined);
	/** Do formulário. O de carregar é da tela. */
	let erro = $state<string | undefined>(undefined);
	let salvando = $state(false);
	let folhaDaFoto = $state<FolhaDaFoto>();
	let erroFoto = $state<string | undefined>(undefined);
	let fotoExibida = $state<string | null>(null);
	/** A foto com que o formulário abriu: só vai junto se mudar nele. */
	let fotoAoAbrir = '';

	let formNome = $state('');
	let formTelefone = $state('');
	let formWhatsapp = $state('');
	let formEmail = $state('');
	let formDataNascimento = $state('');
	let formFotoUrl = $state('');
	let formRelacionamento = $state('');
	let formIrmaos = $state('');
	let formVinculosFamiliares = $state('');
	let formObservacoes = $state('');
	let formApelido = $state('');
	let formAltura = $state('');
	let formPeso = $state('');
	let formLateralidade = $state<Lateralidade | ''>('');
	let formCamiseta = $state<TamanhoCamiseta | ''>('');
	let formPontosFortes = $state('');
	let edicoesOutside = $state<EdicaoOutside[]>([]);
	let formEntradaModo = $state<ModoEntradaEquipe | ''>('');
	let formEntradaOutsideId = $state('');
	let formEntradaAno = $state('');
	let erroEntrada = $state<string | undefined>(undefined);

	const entradaSalva = $derived<EntradaEquipe>({
		ano: perfil?.perfil?.entradaAno ?? null,
		outsideId: perfil?.perfil?.entradaOutsideId ?? null,
		outsideNome: perfil?.perfil?.entradaOutsideNome ?? null,
		aindaSemOutside: perfil?.perfil?.aindaSemOutside ?? null
	});
	const textoEntradaPerfil = $derived(
		formatarEntradaEquipe(entradaSalva, { comTempo: true, primeiraPessoa: true })
	);

	const previewAltura = $derived.by(() => {
		const n = Number(formAltura.trim());
		if (!formAltura.trim() || !Number.isInteger(n) || n < 100 || n > 250) return null;
		return formatarAltura(n);
	});

	// A data de quem é menor só muda pela liderança: dela depende o consentimento do responsável.
	const nascimentoSalvo = $derived(perfil?.perfil?.dataNascimento);
	const ehMenor = $derived(Boolean(nascimentoSalvo) && idadeEm(nascimentoSalvo!) < MAIORIDADE);

	// Fora da edição, quem mostra a foto é a carta (que já a baixa, com cache).
	const fotoOrigem = $derived(editando ? formFotoUrl.trim() : '');
	const temDadosPerfil = $derived(
		Boolean(
			perfil?.perfil?.telefone ||
			perfil?.perfil?.whatsapp ||
			perfil?.perfil?.email ||
			perfil?.perfil?.dataNascimento ||
			perfil?.perfil?.relacionamento ||
			perfil?.perfil?.irmaos ||
			perfil?.perfil?.vinculosFamiliares ||
			perfil?.perfil?.observacoes ||
			textoEntradaPerfil
		)
	);

	$effect(() => {
		const origem = fotoOrigem;
		if (!origem) {
			fotoExibida = null;
			return;
		}
		if (!origem.startsWith('/api/')) {
			fotoExibida = origem;
			return;
		}

		let cancelado = false;
		let urlCriada: string | null = null;
		fotoExibida = null;

		buscarBlobUrl(origem)
			.then((url) => {
				if (cancelado) {
					if (url && url.startsWith('blob:')) URL.revokeObjectURL(url);
					return;
				}
				urlCriada = url;
				fotoExibida = url;
			})
			.catch(() => {
				if (!cancelado) fotoExibida = null;
			});

		return () => {
			cancelado = true;
			if (urlCriada && urlCriada.startsWith('blob:')) {
				URL.revokeObjectURL(urlCriada);
			}
		};
	});

	/** Só a foto guardada no app se ajusta: a de um link externo o navegador mostra, mas não recorta. */
	const fotoAjustavel = $derived(fotoExibida?.startsWith('blob:') ? fotoExibida : null);

	function escolherFoto(e: Event & { currentTarget: HTMLInputElement }) {
		const campo = e.currentTarget;
		const arquivo = campo.files?.[0];
		// Limpa para que escolher a mesma foto de novo também funcione.
		campo.value = '';
		if (arquivo) erroFoto = folhaDaFoto!.abrir(arquivo) ?? undefined;
	}

	async function fotoNoPerfil(url: string) {
		erro = undefined;
		erroFoto = undefined;
		formFotoUrl = fotoAoAbrir = url;
		mensagem = 'Foto atualizada no seu perfil.';
		toasts.sucesso('Foto atualizada.');
		// Só a leitura se refaz: o que já foi digitado nos outros campos fica.
		const novo = await apiCache.perfil().catch(() => null);
		if (novo && !novo.copiaDe) perfil = novo.dados;
	}

	/** O formulário parte do que está na tela. Daí em diante, só quem edita mexe nele. */
	function abrirEdicao() {
		const meus = perfil?.perfil;
		const fisico = perfil?.atributos;
		formNome = perfil?.nome ?? '';
		formTelefone = meus?.telefone ?? '';
		formWhatsapp = meus?.whatsapp ?? '';
		formEmail = meus?.email ?? '';
		formDataNascimento = meus?.dataNascimento ?? '';
		formFotoUrl = fotoAoAbrir = meus?.fotoUrl ?? '';
		formRelacionamento = meus?.relacionamento ?? '';
		formIrmaos = meus?.irmaos ?? '';
		formVinculosFamiliares = meus?.vinculosFamiliares ?? '';
		formObservacoes = meus?.observacoes ?? '';
		formApelido = meus?.apelido ?? '';
		formAltura = fisico?.alturaCm != null ? String(fisico.alturaCm) : '';
		formPeso =
			fisico?.pesoKg != null
				? fisico.pesoKg.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
				: '';
		formLateralidade = fisico?.lateralidade ?? '';
		formCamiseta = fisico?.tamanhoCamiseta ?? '';
		formPontosFortes = fisico?.pontosFortes ?? '';
		formEntradaModo = modoDeEntrada(entradaSalva) ?? '';
		formEntradaOutsideId = entradaSalva.outsideId ?? '';
		formEntradaAno = entradaSalva.ano != null ? String(entradaSalva.ano) : '';
		limparErros();
		editando = true;
	}

	function limparErros() {
		erro = erroFoto = erroEntrada = undefined;
		campoErro = null;
	}

	async function editarOCampo(campo: string) {
		if (copiaDe) {
			toasts.erro('Só dá para editar depois de atualizar o perfil.');
			return;
		}
		abrirEdicao();
		await tick();
		const alvo = document.getElementById(campo);
		alvo?.focus({ preventScroll: true });
		alvo?.scrollIntoView({ block: 'center' });
	}

	/** Como a ficha nasce no banco. Só não tem uma quem entrou como o primeiro Master. */
	const FICHA_NOVA = { status: 'visitante', dataEntrada: null, frequencia: 0 };

	const STATUS_ROTULO: Record<string, string> = {
		visitante: 'Visitante',
		recorrente: 'Participante recorrente',
		membro: 'Membro',
		conselheiro: 'Conselheiro',
		lider: 'Líder'
	};

	/**
	 * De quando é a cópia que está na tela. Com ela não se edita: salvar em cima de dados antigos
	 * desfaria o que mudou depois, em outro aparelho.
	 */
	let copiaDe = $state<number>();

	// Estágios configuráveis (Onda 3): rótulos vêm do servidor quando há conexão.
	let rotulosEstagio = $state<Record<string, string>>({});

	const tela = carregamento({
		buscar: async () => {
			const meu = apiCache.perfil().catch(async (falha) => {
				// Aberto direto por esta tela, o app ainda não sabia se a pessoa tem perfil.
				await sessao.carregar();
				throw falha;
			});
			if (!sessao.dados) await Promise.all([meu, sessao.carregar()]);
			const id = sessao.dados?.pessoaId ?? (await meu).dados.id;
			const [novo, estagios, outside, partes] = await Promise.all([
				meu.then((veio) => maisNovo(veio, perfil !== null && !copiaDe)),
				pedirParte<{ estagios?: Array<{ key: string; label: string }> }>(
					api.get('/api/jornada/estagios')
				),
				pedirParte<{ edicoes?: EdicaoOutside[] }>(api.get('/api/cadastro/outside')),
				// O Master não aparece para a equipe: não tem frequência, campos nem consentimentos.
				ehMaster
					? undefined
					: Promise.all([buscarFrequencia(id), buscarCampos(id), buscarConsentimentos(id)])
			]);
			return { novo, estagios, outside, partes };
		},
		mostrar: ({ novo, estagios, outside, partes }) => {
			copiaDe = novo.copiaDe;
			perfil = novo.dados;
			if (estagios?.estagios) {
				rotulosEstagio = Object.fromEntries(estagios.estagios.map((e) => [e.key, e.label]));
			}
			if (outside) edicoesOutside = outside.edicoes ?? [];
			const [aFrequencia, osCampos, osConsentimentos] = partes ?? [];
			if (aFrequencia !== undefined) frequencia = aFrequencia;
			if (osCampos !== undefined) campos = osCampos;
			if (osConsentimentos !== undefined) consentimentos = osConsentimentos;
		},
		podeAtualizar: () => !semPerfil && !editando && !editandoAtributos
	});
	onMount(() => {
		if (!semPerfil) void tela.carregar();
	});

	async function contarEAtualizar(oQueMudou: string) {
		mensagem = oQueMudou;
		await tela.carregar();
	}

	let campoErro = $state<string | null>(null);

	async function salvarPerfil() {
		mensagem = undefined;
		limparErros();

		const entradaRes = montarPayloadEntrada({
			modo: formEntradaModo,
			outsideId: formEntradaOutsideId,
			ano: formEntradaAno
		});
		if (!entradaRes.ok) {
			erroEntrada = entradaRes.erro;
			erro = entradaRes.erro;
			campoErro = 'entrada';
			return;
		}

		let alturaCm: number | null = null;
		if (formAltura.trim()) {
			const n = Number(formAltura.trim());
			if (!Number.isInteger(n) || n < 100 || n > 250) {
				erro = 'Informe a altura em centímetros inteiros entre 100 e 250 (ex.: 178).';
				campoErro = 'altura';
				return;
			}
			alturaCm = n;
		}

		let pesoKg: number | null = null;
		if (formPeso.trim()) {
			const p = parsePesoTexto(formPeso);
			if (p === null || Number.isNaN(p) || p < 30 || p > 250) {
				erro = 'Informe um peso válido entre 30 e 250 kg (ex.: 72,5).';
				campoErro = 'peso';
				return;
			}
			pesoKg = p;
		}

		salvando = true;
		const fichaCompletaAntes = fichaDraftCompleta(perfil?.atributos);

		const nome = formNome.trim() || undefined;
		const fotoUrl = formFotoUrl.trim() || null;
		const pessoais = {
			telefone: formTelefone.trim() || null,
			whatsapp: formWhatsapp.trim() || null,
			email: formEmail.trim() || null,
			dataNascimento: formDataNascimento.trim() || null,
			relacionamento: formRelacionamento.trim() || null,
			irmaos: formIrmaos.trim() || null,
			vinculosFamiliares: formVinculosFamiliares.trim() || null,
			observacoes: formObservacoes.trim() || null,
			apelido: formApelido.trim() || null
		};
		const doDraft = {
			alturaCm,
			pesoKg,
			lateralidade: formLateralidade || null,
			tamanhoCamiseta: formCamiseta || null,
			pontosFortes: formPontosFortes.trim() || null
		};

		try {
			const res = await api.put('/api/pessoas/me', {
				nome,
				...pessoais,
				// Só vai se mudou aqui: um formulário aberto antes não traz de volta a foto já trocada.
				fotoUrl: formFotoUrl.trim() === fotoAoAbrir ? undefined : fotoUrl,
				...entradaRes.payload,
				...doDraft
			});
			const dados = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = 'Perfil atualizado.';
				toasts.sucesso('Perfil atualizado.');
				editando = false;
				// Já aparece: a releitura pode demorar.
				if (perfil) {
					perfil = {
						...perfil,
						nome: nome ?? perfil.nome,
						perfil: {
							...FICHA_NOVA,
							...perfil.perfil,
							...pessoais,
							fotoUrl,
							...entradaGuardada(entradaRes.payload, edicoesOutside)
						},
						atributos: { ...(perfil.atributos ?? ATRIBUTOS_VAZIOS), ...doDraft }
					};
				}
				void tela.carregar();
				if (!fichaCompletaAntes && fichaDraftCompleta(perfil?.atributos)) {
					emblemas.fez('ficha-draft');
				}
			} else {
				erro = dados.erro ?? 'Não foi possível atualizar o perfil.';
			}
		} catch {
			erro = SEM_CONEXAO;
		} finally {
			salvando = false;
		}
	}

	function rotuloStatus(s: string | null | undefined) {
		const chave = s ?? 'visitante';
		return rotulosEstagio[chave] ?? STATUS_ROTULO[chave] ?? chave;
	}
</script>

<svelte:head>
	<title>Meu perfil · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<header class="cabecalho-tela">
			<h1>{editando ? 'Editar perfil' : 'Meu perfil'}</h1>
			{#if !semPerfil}
				<p class="sub">
					Preencha apenas o que fizer sentido agora. Seu cadastro evolui aos poucos.
				</p>
			{/if}
		</header>

		{#if !editando}
			<nav class="atalhos-conta" aria-label="Segurança da conta">
				<a href="/conta/senha" class="atalho-conta">
					<Icone nome="chave" tamanho={16} />
					Alterar senha
				</a>
				<a href="/conta/sessoes" class="atalho-conta">
					<Icone nome="sessoes" tamanho={16} />
					Aparelhos conectados
				</a>
			</nav>
		{/if}

		{#if erro}
			<Aviso tom="erro" id="perfil-erro" role="alert">{erro}</Aviso>
		{:else if tela.erro && tela.carregou}
			<Aviso tom="erro">{tela.erro}</Aviso>
		{/if}
		{#if mensagem}
			<Aviso tom="sucesso">{mensagem}</Aviso>
		{/if}
		{#if copiaDe}
			<AvisoDaCopia de={copiaDe} aoTentar={tela.carregar}>
				Só dá para editar depois de atualizar.
			</AvisoDaCopia>
		{/if}

		{#if semPerfil}
			<Vazio
				aguia="asas"
				titulo="Seu perfil abre quando você virar membro"
				texto="Nele ficam a sua carta de jogador, os emblemas que você ganha, a sua frequência e os seus dados. Quem muda o seu estágio é a liderança, e o acesso abre sozinho."
			/>
		{:else if tela.carregando}
			<Esqueleto variante="perfil" rotulo="Carregando perfil" />
		{:else if !tela.carregou}
			<FalhaAoCarregar icone="perfil" oQue="o perfil" motivo={tela.erro} aoTentar={tela.carregar} />
		{:else if perfil}
			{#if editando}
				<form
					onsubmit={(e) => {
						e.preventDefault();
						salvarPerfil();
					}}
				>
					<Campo
						id="nome"
						rotulo="Nome completo"
						bind:valor={formNome}
						obrigatorio
						autocomplete="name"
						aria-invalid={erro && !campoErro ? 'true' : undefined}
						aria-describedby={erro && !campoErro ? 'perfil-erro' : undefined}
					/>
					<Campo
						id="apelido"
						rotulo="Como gosta de ser chamado"
						ajuda="Apelido ou nome abreviado. Se deixar em branco, usa seu primeiro nome."
						autocomplete="nickname"
						bind:valor={formApelido}
					/>
					<Campo
						id="telefone"
						rotulo="Telefone"
						tipo="tel"
						bind:valor={formTelefone}
						autocomplete="tel"
					/>
					<Campo
						id="whatsapp"
						rotulo="WhatsApp"
						tipo="tel"
						bind:valor={formWhatsapp}
						autocomplete="tel"
					/>
					<Campo
						id="email"
						rotulo="E-mail"
						tipo="email"
						bind:valor={formEmail}
						autocomplete="email"
					/>
					<Campo
						id="dataNascimento"
						rotulo="Data de nascimento"
						tipo="date"
						autocomplete="bday"
						ajuda={ehMenor ? 'Para corrigir a data, fale com a liderança.' : undefined}
						disabled={ehMenor}
						bind:valor={formDataNascimento}
					/>
					<div class="campo-foto">
						<span class="rotulo-foto">Foto de perfil</span>
						<div class="foto-upload-linha">
							{#if fotoExibida}
								<img src={fotoExibida} alt="Prévia da foto de perfil" class="foto-perfil" />
							{:else}
								<div class="foto-perfil placeholder" aria-hidden="true">
									<Marca tamanho={44} />
								</div>
							{/if}

							<div class="foto-upload-controles">
								<div class="foto-upload-botoes">
									<label class="botao-arquivo">
										<input
											id="fotoArquivo"
											type="file"
											accept={FORMATOS_DA_FOTO}
											onchange={escolherFoto}
										/>
										<span>Escolher imagem</span>
									</label>
									{#if fotoAjustavel}
										<Botao
											variante="secundario"
											tamanho="compacto"
											onclick={() => folhaDaFoto!.abrir(fotoAjustavel)}
										>
											Ajustar enquadramento
										</Botao>
									{/if}
									{#if formFotoUrl.trim()}
										<Botao
											variante="texto"
											tamanho="compacto"
											onclick={() => {
												formFotoUrl = '';
												erroFoto = undefined;
											}}
										>
											Remover foto
										</Botao>
									{/if}
								</div>
								<p class="ajuda-foto">JPEG, PNG ou WebP.</p>
							</div>
						</div>
						{#if erroFoto}
							<Aviso tom="erro">{erroFoto}</Aviso>
						{/if}
						<details class="foto-url-externa">
							<summary>Ou informar link externo da imagem</summary>
							<Campo
								id="fotoUrl"
								rotulo="URL da foto (https://)"
								tipo="text"
								bind:valor={formFotoUrl}
							/>
						</details>
					</div>
					<Campo
						id="relacionamento"
						rotulo="Estado civil / relacionamento"
						bind:valor={formRelacionamento}
					/>
					<Campo id="irmaos" rotulo="Irmãos na comunidade" bind:valor={formIrmaos} />
					<Campo
						id="vinculosFamiliares"
						rotulo="Vínculos familiares"
						bind:valor={formVinculosFamiliares}
					/>

					<Campo id="observacoes" rotulo="Observações" bind:valor={formObservacoes} />

					<SeletorEntradaEquipe
						edicoes={edicoesOutside}
						atual={entradaSalva}
						bind:modo={formEntradaModo}
						bind:outsideId={formEntradaOutsideId}
						bind:ano={formEntradaAno}
						primeiraPessoa
						erro={erroEntrada}
						idPrefix="perfil-entrada"
					/>

					<fieldset class="bloco-draft-form">
						<legend>Dados para o Draft (opcionais)</legend>
						<p class="sub">
							As notas de Físico, Bíblico, Mental e Coordenação Motora são avaliadas pela liderança
							e conselheiros.
						</p>
						<div class="par">
							<Campo
								id="altura"
								rotulo="Altura (cm)"
								inputmode="numeric"
								placeholder="Ex.: 178"
								ajuda={previewAltura ? `Equivale a ${previewAltura}.` : 'Entre 100 e 250 cm.'}
								bind:valor={formAltura}
								aria-invalid={campoErro === 'altura' ? 'true' : undefined}
								aria-describedby={campoErro === 'altura' ? 'perfil-erro' : undefined}
							/>
							<Campo
								id="peso"
								rotulo="Peso (kg)"
								placeholder="Ex.: 72,5"
								ajuda="Entre 30 e 250 kg."
								bind:valor={formPeso}
								aria-invalid={campoErro === 'peso' ? 'true' : undefined}
								aria-describedby={campoErro === 'peso' ? 'perfil-erro' : undefined}
							/>
						</div>
						<div class="par">
							<div class="campo-select">
								<label for="lateralidade">Mão / pé dominante</label>
								<select id="lateralidade" bind:value={formLateralidade}>
									<option value="">Não informado</option>
									{#each LATERALIDADES as l (l)}
										<option value={l}>{ROTULO_LATERALIDADE[l]}</option>
									{/each}
								</select>
							</div>
							<div class="campo-select">
								<label for="camiseta">Tamanho de camiseta</label>
								<select id="camiseta" bind:value={formCamiseta}>
									<option value="">Não informado</option>
									{#each TAMANHOS_CAMISETA as t (t)}
										<option value={t}>{t}</option>
									{/each}
								</select>
							</div>
						</div>
						<Campo
							id="pontosFortes"
							rotulo="Pontos fortes e especialidades"
							maxlength="280"
							placeholder="Ex.: corrida, memória bíblica, estratégia"
							bind:valor={formPontosFortes}
						/>
					</fieldset>

					<div class="acoes">
						<Botao tipo="submit" largura="cheia" carregando={salvando}>Salvar alterações</Botao>
						<Botao
							variante="texto"
							largura="cheia"
							onclick={() => {
								editando = false;
								limparErros();
							}}
						>
							Cancelar
						</Botao>
					</div>
				</form>
			{:else}
				<section class="perfil-visual">
					<div class="topo-perfil">
						<div class="cabecalho-perfil">
							{#if fichaCarta}
								<CartaoEagles
									ficha={fichaCarta}
									contexto="perfil"
									semDraft={fichaDeMenor(fichaCarta)}
									premio={perfil.premio ?? null}
									cargos={perfil.cargos ?? []}
									emblemas={perfil.emblemasNaCarta?.length ? naCarta : undefined}
								/>
							{/if}
							<div class="chips-perfil">
								<span class={`chip chip-${perfil.perfil?.status ?? 'visitante'}`}>
									{rotuloStatus(perfil.perfil?.status)}
								</span>
								{#each (perfil.cargos ?? []).filter((c) => c.chave !== perfil?.perfil?.status) as cargo (cargo.chave)}
									<span class={`chip chip-cargo chip-${cargo.chave}`}>{cargo.nome}</span>
								{/each}
							</div>
						</div>

						{#if temDadosPerfil}
							<dl class="dados">
								{#if perfil.perfil?.telefone}
									<div>
										<dt>Telefone</dt>
										<dd>{perfil.perfil.telefone}</dd>
									</div>
								{/if}
								{#if perfil.perfil?.whatsapp}
									<div>
										<dt>WhatsApp</dt>
										<dd>{perfil.perfil.whatsapp}</dd>
									</div>
								{/if}
								{#if perfil.perfil?.email}
									<div>
										<dt>E-mail</dt>
										<dd>{perfil.perfil.email}</dd>
									</div>
								{/if}
								{#if perfil.perfil?.dataNascimento}
									<div>
										<dt>Nascimento</dt>
										<dd>
											{new Date(`${perfil.perfil.dataNascimento}T12:00:00`).toLocaleDateString(
												'pt-BR'
											)}
										</dd>
									</div>
								{/if}
								{#if perfil.perfil?.apelido}
									<div>
										<dt>Como gosta de ser chamado</dt>
										<dd>{perfil.perfil.apelido}</dd>
									</div>
								{/if}
								{#if perfil.perfil?.relacionamento}
									<div>
										<dt>Relacionamento</dt>
										<dd>{perfil.perfil.relacionamento}</dd>
									</div>
								{/if}
								{#if perfil.perfil?.irmaos}
									<div>
										<dt>Irmãos na comunidade</dt>
										<dd>{perfil.perfil.irmaos}</dd>
									</div>
								{/if}
								{#if perfil.perfil?.vinculosFamiliares}
									<div>
										<dt>Vínculos familiares</dt>
										<dd>{perfil.perfil.vinculosFamiliares}</dd>
									</div>
								{/if}
								{#if perfil.perfil?.observacoes}
									<div>
										<dt>Observações</dt>
										<dd>{perfil.perfil.observacoes}</dd>
									</div>
								{/if}
								{#if textoEntradaPerfil}
									<div>
										<dt>Entrada nos Eagles</dt>
										<dd>{textoEntradaPerfil}</dd>
									</div>
								{/if}
							</dl>
						{/if}
					</div>

					{#if !copiaDe}
						<div class="acoes">
							<Botao onclick={abrirEdicao} largura="cheia">Editar perfil</Botao>
						</div>
					{/if}

					<section class="bloco-atributos" aria-labelledby="titulo-meus-atributos">
						<div class="cabecalho-bloco">
							<h2 id="titulo-meus-atributos">Perfil de atributos (Draft)</h2>
							<div class="acoes-bloco">
								<a href="/draft" class="link-draft">Ver Draft</a>
								{#if perfil.podeAvaliarAtributos && !editandoAtributos && !copiaDe}
									<Botao variante="texto" onclick={() => (editandoAtributos = true)}>Avaliar</Botao>
								{/if}
							</div>
						</div>

						{#if editandoAtributos}
							<EditorAtributos
								pessoaId={perfil.id}
								pessoaNome={perfil.nome}
								inicial={(perfil.atributos ?? ATRIBUTOS_VAZIOS) as AtributosPessoa}
								onSalvo={(atributosAtualizados, msg) => {
									if (perfil) perfil = { ...perfil, atributos: atributosAtualizados };
									mensagem = msg;
									toasts.sucesso(msg);
									editandoAtributos = false;
									void tela.carregar();
								}}
								onCancelar={() => (editandoAtributos = false)}
							/>
						{:else}
							<ResumoAtributos
								nome={perfil.nome}
								atributos={(perfil.atributos ?? ATRIBUTOS_VAZIOS) as AtributosPessoa}
							/>
						{/if}
					</section>

					{#if sessao.dados && !ehMaster}
						<ResumoFrequencia {frequencia} pessoaId={perfil.id} titulo="Minha frequência" />

						{#if perfil.ondeServiu?.length}
							<OndeServiu servicos={perfil.ondeServiu} />
						{/if}

						{#if perfil.emblemasNaCarta}
							<MeusEmblemas
								aoEditar={editarOCampo}
								aoMudarACarta={(emblemasNaCarta) => {
									if (perfil) perfil = { ...perfil, emblemasNaCarta };
								}}
							/>
						{:else if perfil.conquistas}
							{#await import('$lib/conquistas/MinhasConquistas.svelte') then { default: MinhasConquistas }}
								<MinhasConquistas pessoaId={perfil.id} guardadas={perfil.conquistas} />
							{/await}
						{/if}

						<CamposPersonalizados
							dados={campos}
							pessoaId={perfil.id}
							proprio
							aoSalvar={contarEAtualizar}
						/>

						<ConsentimentosPessoa
							dados={consentimentos}
							pessoaId={perfil.id}
							proprio
							aoMudar={contarEAtualizar}
						/>
					{/if}

					{#if perfil.historico && perfil.historico.length > 0}
						<section class="historico">
							<h2>Histórico na comunidade</h2>
							<ul>
								{#each perfil.historico as h (h.id)}
									<li>
										<strong>{rotuloStatus(h.paraStatus)}</strong>
										{#if h.deStatus}
											<span class="detalhe">de {rotuloStatus(h.deStatus)}</span>
										{/if}
										{#if h.motivo}
											<span class="detalhe">· {h.motivo}</span>
										{/if}
										<span class="data">{new Date(h.ocorridoEm).toLocaleDateString('pt-BR')}</span>
									</li>
								{/each}
							</ul>
						</section>
					{/if}
				</section>
			{/if}
		{/if}
	</div>
</main>

{#snippet naCarta()}
	<NaCarta emblemas={perfil?.emblemasNaCarta ?? []} />
{/snippet}

<FolhaDaFoto bind:this={folhaDaFoto} aoEnviar={fotoNoPerfil} />

<style>
	.atalhos-conta {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.atalho-conta {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font-size: var(--texto-sm);
		font-weight: 600;
		text-decoration: none;
		transition:
			border-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.atalho-conta :global(svg) {
		color: var(--cor-texto-2);
	}

	.atalho-conta:active {
		transform: scale(0.97);
	}

	@media (hover: hover) and (pointer: fine) {
		.atalho-conta:hover {
			border-color: var(--cor-linha-forte);
			opacity: 1;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.atalho-conta:active {
			transform: none;
		}
	}

	.sub {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		margin: 0;
	}

	form {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.campo-select {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.campo-select label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.acoes {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		margin-top: var(--esp-2);
	}

	.perfil-visual {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	/* A carta de jogador e os dados: empilhados no celular; lado a lado a partir de 720px. */
	.topo-perfil {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.cabecalho-perfil {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--esp-2);
	}

	.chips-perfil {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--esp-2);
	}

	@media (min-width: 720px) {
		.topo-perfil {
			display: grid;
			grid-template-columns: minmax(0, 340px) minmax(0, 1fr);
			align-items: start;
			gap: var(--esp-5);
		}
	}

	.foto-perfil {
		width: 72px;
		height: 72px;
		flex: none;
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-2);
		border: 1px solid var(--cor-linha);
		object-fit: cover;
		object-position: center 25%;
		display: block;
	}

	.foto-perfil.placeholder {
		color: var(--cor-marca);
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.chip {
		display: inline-flex;
		align-items: center;
		padding: 2px 8px;
		border-radius: var(--raio-cheio);
		font-size: var(--texto-xs);
		font-weight: 700;
	}

	.chip-visitante {
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
		border: 1px solid var(--cor-linha);
	}

	.chip-recorrente {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
		border: 1px solid var(--cor-marca);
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

	.dados {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding: var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
	}

	.dados div {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding-bottom: var(--esp-2);
		border-bottom: 1px solid var(--cor-linha);
	}

	.dados div:last-child {
		padding-bottom: 0;
		border-bottom: none;
	}

	.dados dt {
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-texto-3);
	}

	.dados dd {
		font-size: var(--texto-sm);
		color: var(--cor-texto);
		overflow-wrap: anywhere;
	}

	.historico {
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.historico h2 {
		font-size: var(--texto-base);
	}

	.historico ul {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.historico li {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--esp-2);
		padding: var(--esp-3);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		font-size: var(--texto-sm);
	}

	.detalhe {
		color: var(--cor-texto-2);
	}

	.data {
		margin-left: auto;
		font-size: var(--texto-xs);
		color: var(--cor-texto-3);
		font-variant-numeric: tabular-nums;
	}

	.bloco-draft-form {
		border: 0;
		border-top: 1px solid var(--cor-linha);
		padding: var(--esp-4) 0 0;
		margin: var(--esp-2) 0 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.bloco-draft-form legend {
		font-family: var(--fonte-titulo);
		font-size: var(--texto-base);
		font-weight: 700;
		color: var(--cor-texto);
		padding: 0;
	}

	.par {
		display: grid;
		gap: var(--esp-3);
	}

	@media (min-width: 34rem) {
		.par {
			grid-template-columns: 1fr 1fr;
		}
	}

	.bloco-atributos {
		padding-top: var(--esp-4);
		border-top: 1px solid var(--cor-linha);
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.cabecalho-bloco {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	.cabecalho-bloco h2 {
		font-size: var(--texto-base);
		margin: 0;
	}

	.acoes-bloco {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-3);
	}

	.link-draft {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-marca);
		min-height: var(--toque-min);
		display: inline-flex;
		align-items: center;
	}

	.campo-foto {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.rotulo-foto {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.foto-upload-linha {
		display: flex;
		align-items: center;
		gap: var(--esp-4);
		padding: var(--esp-3);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		flex-wrap: wrap;
	}

	.foto-upload-controles {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
		flex: 1;
		min-width: 180px;
	}

	.foto-upload-botoes {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
	}

	.botao-arquivo {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: var(--toque-min);
		padding: 0 var(--esp-4);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
		transition:
			border-color var(--transicao),
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.botao-arquivo:active {
		transform: scale(0.97);
	}

	.botao-arquivo input[type='file'] {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	.botao-arquivo:focus-within {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	@media (hover: hover) and (pointer: fine) {
		.botao-arquivo:hover {
			border-color: var(--cor-marca);
			color: var(--cor-marca);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.botao-arquivo:active {
			transform: none;
		}
	}

	.ajuda-foto {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
		margin: 0;
	}

	.foto-url-externa {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.foto-url-externa summary {
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-texto-2);
		cursor: pointer;
		min-height: var(--toque-min);
		display: inline-flex;
		align-items: center;
	}

	.foto-url-externa summary:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}
</style>
