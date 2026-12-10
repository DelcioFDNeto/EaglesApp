<script lang="ts">
	import { onMount } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import { api, buscarBlobUrl } from '$lib/api';
	import { reduzirFoto } from '$lib/imagem';

	/**
	 * Consentimento LGPD (ADR 0003, RN-30 a RN-35) — Onda 3.
	 *
	 * Para menor: o conselheiro registra o consentimento dado pelo responsável
	 * (nome obrigatório, termo assinado opcional). Revogar remove os dados
	 * cobertos na hora (RN-34). Para adulto, aparece quando há algo registrado
	 * (ex.: a foto que ele mesmo enviou), para poder revogar.
	 */

	type Ato = {
		id: string;
		tipo: string;
		rotulo: string;
		acao: 'concedido' | 'revogado';
		concedidoPor: 'responsavel' | 'titular';
		responsavelNome: string | null;
		responsavelParentesco: string | null;
		evidenciaUrl: string | null;
		observacao: string | null;
		registradoPor: string | null;
		em: string;
	};
	type Estado = {
		tipo: string;
		rotulo: string;
		vigente: boolean;
		recoletar: boolean;
		ultimo: Ato | null;
	};

	let {
		pessoaId,
		proprio = false,
		aoMudar
	}: { pessoaId: string; proprio?: boolean; aoMudar?: (mensagem: string) => void } = $props();

	let carregado = $state(false);
	let ehMenor = $state<boolean | null>(null);
	let estados = $state<Estado[]>([]);
	let historico = $state<Ato[]>([]);
	let recoletar = $state(false);
	let permissoes = $state({ podeConceder: false, podeRevogar: false, exigeResponsavel: false });
	let erro = $state<string | undefined>();

	let concedendo = $state<string | null>(null);
	let responsavelNome = $state('');
	let responsavelParentesco = $state('');
	let observacao = $state('');
	let termo = $state<File | null>(null);
	let enviando = $state(false);
	let revogando = $state<string | null>(null);
	let confirmarRevogar = $state<string | null>(null);

	const visivel = $derived(carregado && (ehMenor === true || historico.length > 0 || recoletar));

	const EFEITO_REVOGAR: Record<string, string> = {
		dados_cadastrais:
			'Apaga agora contato, família, observações, foto, atributos e campos extras. Para menor, também encerra o acesso ao app.',
		foto: 'Apaga agora a foto de perfil.'
	};

	const O_QUE_COBRE: Record<string, string> = {
		dados_cadastrais:
			'O que a pessoa informou no cadastro, como contato, família e região, para a equipe cuidar dela e organizar agenda e escalas.',
		foto: 'A foto de perfil, que aparece no cartão, nas listas e no Hall, só dentro do app.'
	};

	const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

	onMount(carregar);

	async function carregar() {
		try {
			const res = await api.get(`/api/pessoas/${pessoaId}/consentimentos`);
			if (!res.ok) return;
			const d = await res.json();
			ehMenor = d.pessoa.ehMenor;
			estados = d.estados ?? [];
			historico = d.historico ?? [];
			recoletar = d.recoletarComTitular ?? false;
			permissoes = d.permissoes;
		} catch {
			// Sem conexão: a seção simplesmente não aparece.
		} finally {
			carregado = true;
		}
	}

	function quando(iso: string) {
		return new Date(iso).toLocaleDateString('pt-BR', {
			day: '2-digit',
			month: 'short',
			year: 'numeric'
		});
	}

	function quem(a: Ato) {
		if (a.concedidoPor === 'titular') return 'pelo próprio titular';
		const parentesco = a.responsavelParentesco ? ` (${a.responsavelParentesco})` : '';
		return a.responsavelNome ? `por ${a.responsavelNome}${parentesco}` : 'pelo responsável';
	}

	async function abrirTermo(url: string) {
		const blob = await buscarBlobUrl(url);
		if (blob) window.open(blob, '_blank', 'noopener');
	}

	function iniciarConcessao(tipo: string) {
		concedendo = tipo;
		responsavelNome = '';
		responsavelParentesco = '';
		observacao = '';
		termo = null;
		erro = undefined;
	}

	async function conceder() {
		if (!concedendo) return;
		enviando = true;
		erro = undefined;
		try {
			let evidenciaArquivoId: string | null = null;
			if (termo) {
				const fd = new FormData();
				fd.append('file', await reduzirFoto(termo));
				fd.append('scope', 'consentimento');
				const up = await api.upload('/api/arquivos', fd);
				const du = await up.json().catch(() => ({}));
				if (!up.ok) {
					erro = du.erro ?? 'Não foi possível enviar o termo.';
					return;
				}
				evidenciaArquivoId = du.arquivo.id;
			}
			const res = await api.post(`/api/pessoas/${pessoaId}/consentimentos`, {
				tipo: concedendo,
				acao: 'conceder',
				responsavelNome: responsavelNome.trim() || null,
				responsavelParentesco: responsavelParentesco.trim() || null,
				observacao: observacao.trim() || null,
				evidenciaArquivoId
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				concedendo = null;
				await carregar();
				aoMudar?.(d.mensagem ?? 'Consentimento registrado.');
			} else {
				erro = d.erro ?? 'Não foi possível registrar.';
			}
		} catch {
			erro = 'Sem conexão. Nada foi registrado.';
		} finally {
			enviando = false;
		}
	}

	async function revogar(tipo: string) {
		revogando = tipo;
		erro = undefined;
		try {
			const res = await api.post(`/api/pessoas/${pessoaId}/consentimentos`, {
				tipo,
				acao: 'revogar'
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				confirmarRevogar = null;
				await carregar();
				aoMudar?.(d.mensagem ?? 'Consentimento revogado.');
			} else {
				erro = d.erro ?? 'Não foi possível revogar.';
			}
		} catch {
			erro = 'Sem conexão. Nada mudou.';
		} finally {
			revogando = null;
		}
	}
</script>

{#if visivel}
	<section class="bloco" aria-labelledby="titulo-consent-{pessoaId}">
		<h2 id="titulo-consent-{pessoaId}">Consentimentos (LGPD)</h2>

		{#if ehMenor}
			<p class="sub">
				Menor de 18 anos: cada uso de dado depende do consentimento do responsável, colhido
				pessoalmente. Recomendado: termo em papel assinado, fotografado e anexado.
			</p>
		{/if}
		{#if recoletar}
			<Aviso tom="aviso" titulo="Fez 18 anos">
				O consentimento dado pelo responsável não vale mais.
				{proprio
					? 'Com 18 anos, quem autoriza é você.'
					: 'Converse com a própria pessoa e registre de novo o que ela autorizar.'}
			</Aviso>
		{/if}
		{#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}

		<ul class="lista">
			{#each estados as e (e.tipo)}
				<li class="item">
					<div class="topo">
						<div class="info">
							<strong>{e.rotulo}</strong>
							{#if O_QUE_COBRE[e.tipo]}
								<span class="cobre">{O_QUE_COBRE[e.tipo]}</span>
								<span class="cobre">Se revogar: {minuscula(EFEITO_REVOGAR[e.tipo] ?? '')}</span>
							{/if}
							<span class="estado" class:vigente={e.vigente}>
								{e.vigente ? 'Autorizado' : e.recoletar ? 'Precisa recolher' : 'Sem autorização'}
							</span>
							{#if e.ultimo}
								<span class="meta">
									{e.ultimo.acao === 'concedido' ? 'Autorizado' : 'Revogado'}
									{e.ultimo.acao === 'concedido' ? quem(e.ultimo) : ''} em {quando(e.ultimo.em)}
									{#if e.ultimo.registradoPor}· registrado por {e.ultimo.registradoPor}{/if}
								</span>
								{#if e.ultimo.evidenciaUrl}
									<button
										type="button"
										class="link"
										onclick={() => abrirTermo(e.ultimo!.evidenciaUrl!)}>Ver termo assinado</button
									>
								{/if}
							{/if}
						</div>
						<div class="acoes">
							{#if !e.vigente && permissoes.podeConceder && concedendo !== e.tipo}
								<Botao variante="secundario" onclick={() => iniciarConcessao(e.tipo)}>
									Registrar
								</Botao>
							{/if}
							{#if e.ultimo?.acao === 'concedido' && permissoes.podeRevogar}
								<Botao
									variante="texto"
									onclick={() => (confirmarRevogar = confirmarRevogar === e.tipo ? null : e.tipo)}
								>
									Revogar
								</Botao>
							{/if}
						</div>
					</div>

					{#if confirmarRevogar === e.tipo}
						<div class="caixa-acao">
							<Aviso tom="aviso" titulo="Revogar remove o dado, não só esconde">
								{EFEITO_REVOGAR[e.tipo]} Não dá para desfazer.
							</Aviso>
							<div class="acoes">
								<Botao
									variante="destrutivo"
									carregando={revogando === e.tipo}
									onclick={() => revogar(e.tipo)}
								>
									Revogar e apagar
								</Botao>
								<Botao variante="texto" onclick={() => (confirmarRevogar = null)}>Cancelar</Botao>
							</div>
						</div>
					{/if}

					{#if concedendo === e.tipo}
						<div class="caixa-acao">
							{#if permissoes.exigeResponsavel}
								<Campo
									id="resp-nome-{e.tipo}"
									rotulo="Nome do responsável"
									bind:valor={responsavelNome}
									obrigatorio
									maxlength="120"
								/>
								<Campo
									id="resp-par-{e.tipo}"
									rotulo="Parentesco"
									bind:valor={responsavelParentesco}
									maxlength="60"
									placeholder="Ex.: mãe, pai, avó"
								/>
								<div class="campo">
									<label for="termo-{e.tipo}">Termo assinado (foto, ou PDF de até 3 MB)</label>
									<input
										id="termo-{e.tipo}"
										type="file"
										accept="image/jpeg,image/png,image/webp,application/pdf"
										onchange={(ev) =>
											(termo = (ev.currentTarget as HTMLInputElement).files?.[0] ?? null)}
									/>
								</div>
							{/if}
							<Campo
								id="obs-{e.tipo}"
								rotulo="Observação (opcional)"
								bind:valor={observacao}
								maxlength="500"
							/>
							<div class="acoes">
								<Botao carregando={enviando} onclick={conceder}>Registrar autorização</Botao>
								<Botao variante="texto" desabilitado={enviando} onclick={() => (concedendo = null)}>
									Cancelar
								</Botao>
							</div>
						</div>
					{/if}
				</li>
			{/each}
		</ul>

		{#if historico.length > 0}
			<details>
				<summary>Histórico ({historico.length})</summary>
				<ul class="historico">
					{#each historico as a (a.id)}
						<li>
							<strong>{a.acao === 'concedido' ? 'Autorizou' : 'Revogou'}</strong>
							{a.rotulo.toLowerCase()} · {quando(a.em)}
							{#if a.acao === 'concedido'}· {quem(a)}{/if}
							{#if a.observacao}<br /><span class="meta">{a.observacao}</span>{/if}
						</li>
					{/each}
				</ul>
			</details>
		{/if}
	</section>
{/if}

<style>
	.bloco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}
	h2 {
		font-size: var(--texto-lg);
	}
	.sub {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	.meta {
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
	}
	.cobre {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		line-height: 1.4;
	}
	.lista,
	.historico {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
	.historico {
		margin-top: var(--esp-2);
		font-size: var(--texto-sm);
	}
	.item {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
	}
	.topo {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--esp-3);
		flex-wrap: wrap;
	}
	.info {
		flex: 1;
		min-width: 180px;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.estado {
		align-self: flex-start;
		font-size: var(--texto-xs);
		font-weight: 700;
		padding: 2px 8px;
		border-radius: 999px;
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
	}
	.estado.vigente {
		background: var(--cor-sucesso-suave);
		color: var(--cor-sucesso);
	}
	.acoes {
		display: flex;
		gap: var(--esp-2);
		flex-wrap: wrap;
	}
	.caixa-acao {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}
	.campo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
	.campo label {
		font-size: var(--texto-sm);
		font-weight: 600;
	}
	.link {
		align-self: flex-start;
		background: none;
		border: none;
		padding: 0;
		min-height: var(--toque-min);
		color: var(--cor-marca);
		text-decoration: underline;
		font-size: var(--texto-sm);
		cursor: pointer;
	}
	summary {
		cursor: pointer;
		font-size: var(--texto-sm);
		font-weight: 600;
		min-height: var(--toque-min);
		display: flex;
		align-items: center;
	}
</style>
