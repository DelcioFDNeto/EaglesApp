<script lang="ts">
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import Icone from '$ui/Icone.svelte';
	import { api } from '$lib/api';
	import { toasts } from '$lib/toasts.svelte';
	import { dataHoraCurta, tempoRelativo } from '$shared/tempo';

	/**
	 * Pessoas removidas do cadastro, com "Restaurar". Fechado por padrão: é
	 * consulta rara, e a lista principal é a de quem está na equipe.
	 */
	type Removida = {
		id: string;
		nome: string;
		removidaEm: string;
		removidaPor: string | null;
		motivo: string | null;
		temConta: boolean;
	};

	let { versao = 0, aoRestaurar }: { versao?: number; aoRestaurar: () => void } = $props();

	let removidas = $state<Removida[] | null>(null);
	let ehMaster = $state(false);
	let aberto = $state(false);
	let erro = $state<string | undefined>(undefined);

	let alvo = $state<Removida | null>(null);
	let confirmacaoAberta = $state(false);
	let reativarAcesso = $state(false);
	let restaurando = $state(false);
	let erroRestaurar = $state<string | undefined>(undefined);

	let alvoExclusao = $state<Removida | null>(null);
	let exclusaoAberta = $state(false);
	let excluindo = $state(false);
	let anonimizando = $state(false);
	let oferecerAnonimizacao = $state(false);
	let erroExclusao = $state<string | undefined>(undefined);
	let motivoExclusao = $state('');

	function primeiroNome(nome: string) {
		return nome.trim().split(/\s+/)[0] ?? nome;
	}

	// Recarrega quando alguém é removido na lista de cima (versao muda).
	$effect(() => {
		versao;
		carregar();
	});

	async function carregar() {
		erro = undefined;
		try {
			const res = await api.get('/api/pessoas/removidas');
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				removidas = d.removidas ?? [];
				ehMaster = Boolean(d.ehMaster);
			} else erro = d.erro ?? 'Não foi possível carregar as pessoas removidas.';
		} catch {
			erro = 'Sem conexão para carregar as pessoas removidas.';
		}
	}

	function pedirRestauracao(r: Removida) {
		alvo = r;
		reativarAcesso = false;
		erroRestaurar = undefined;
		confirmacaoAberta = true;
	}

	function pedirExclusaoPermanente(r: Removida) {
		alvoExclusao = r;
		motivoExclusao = '';
		erroExclusao = undefined;
		oferecerAnonimizacao = false;
		exclusaoAberta = true;
	}

	async function excluirPermanentemente() {
		if (!alvoExclusao) return;
		excluindo = true;
		erroExclusao = undefined;
		oferecerAnonimizacao = false;
		try {
			const res = await api.post(`/api/pessoas/${alvoExclusao.id}/excluir-permanente`, {
				motivo: motivoExclusao.trim() || undefined
			});
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erroExclusao = d.erro ?? 'Não foi possível excluir permanentemente.';
				if (d.codigo === 'possui_historico') oferecerAnonimizacao = true;
				return;
			}
			exclusaoAberta = false;
			toasts.sucesso(d.mensagem ?? 'Pessoa excluída permanentemente.');
			await carregar();
		} catch {
			erroExclusao = 'Sem conexão. Tente de novo quando a internet voltar.';
		} finally {
			excluindo = false;
		}
	}

	async function anonimizarDefinitivamente() {
		if (!alvoExclusao) return;
		anonimizando = true;
		erroExclusao = undefined;
		try {
			const res = await api.post(`/api/pessoas/${alvoExclusao.id}/anonimizar`, {
				motivo: motivoExclusao.trim() || undefined
			});
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erroExclusao = d.erro ?? 'Não foi possível anonimizar o cadastro.';
				return;
			}
			exclusaoAberta = false;
			oferecerAnonimizacao = false;
			toasts.sucesso(d.mensagem ?? 'Cadastro anonimizado definitivamente.');
			await carregar();
		} catch {
			erroExclusao = 'Sem conexão. Tente de novo quando a internet voltar.';
		} finally {
			anonimizando = false;
		}
	}

	async function restaurar() {
		if (!alvo) return;
		restaurando = true;
		erroRestaurar = undefined;
		try {
			const res = await api.post(`/api/pessoas/${alvo.id}/restaurar`, {
				reativarAcesso: alvo.temConta && reativarAcesso
			});
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erroRestaurar = d.erro ?? 'Não foi possível restaurar.';
				return;
			}
			confirmacaoAberta = false;
			toasts.sucesso(d.mensagem ?? 'Pessoa restaurada.');
			await carregar();
			aoRestaurar();
		} catch {
			erroRestaurar = 'Sem conexão. Tente de novo quando a internet voltar.';
		} finally {
			restaurando = false;
		}
	}
</script>

{#if erro}
	<Aviso tom="erro">
		{erro}
		<Botao variante="texto" tamanho="compacto" onclick={carregar}>Tentar de novo</Botao>
	</Aviso>
{/if}

{#if removidas && removidas.length > 0}
	<details class="removidas" bind:open={aberto}>
		<summary>
			<Icone nome="lixeira" tamanho={17} />
			<span>Pessoas removidas</span>
			<span class="total">{removidas.length}</span>
			<Icone nome="chevron_direita" tamanho={16} class="seta-detalhe" />
		</summary>

		<ul>
			{#each removidas as r (r.id)}
				<li>
					<div class="info">
						<strong>{r.nome}</strong>
						<span title={dataHoraCurta(r.removidaEm) ?? undefined}>
							Removida {tempoRelativo(r.removidaEm)}{r.removidaPor ? ` por ${r.removidaPor}` : ''}
						</span>
						{#if r.motivo}<span class="motivo">“{r.motivo}”</span>{/if}
					</div>
					<div class="acoes-item">
						<Botao variante="secundario" tamanho="compacto" onclick={() => pedirRestauracao(r)}>
							<span class="com-icone"><Icone nome="restaurar" tamanho={16} />Restaurar</span>
						</Botao>
						{#if ehMaster}
							<Botao
								variante="destrutivo"
								tamanho="compacto"
								onclick={() => pedirExclusaoPermanente(r)}
							>
								<span class="com-icone"
									><Icone nome="lixeira" tamanho={16} />Excluir permanentemente</span
								>
							</Botao>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	</details>
{/if}

{#if alvo}
	<Confirmacao
		bind:aberta={confirmacaoAberta}
		titulo="Restaurar {alvo.nome}?"
		rotuloConfirmar="Restaurar"
		carregando={restaurando}
		erro={erroRestaurar}
		aoConfirmar={restaurar}
	>
		<p>
			A pessoa volta às listas da equipe. O subgrupo não volta sozinho: coloque num subgrupo depois,
			se for o caso.
		</p>
		{#if alvo.temConta}
			<label class="opcao">
				<input type="checkbox" bind:checked={reativarAcesso} />
				<span>Reativar o acesso ao app (entra com a senha de antes)</span>
			</label>
		{/if}
	</Confirmacao>
{/if}

{#if alvoExclusao}
	<Confirmacao
		bind:aberta={exclusaoAberta}
		titulo="Excluir {alvoExclusao.nome} permanentemente?"
		rotuloConfirmar="Excluir permanentemente"
		tom="perigo"
		exigirTexto={primeiroNome(alvoExclusao.nome)}
		carregando={excluindo || anonimizando}
		erro={erroExclusao}
		aoConfirmar={excluirPermanentemente}
	>
		<p>
			Esta ação não pode ser desfeita: apaga definitivamente {alvoExclusao.nome}, a conta de acesso
			e todos os dados pessoais do banco. Só é permitida quando não há histórico financeiro,
			registros na auditoria nem vínculos operacionais.
		</p>
		<label class="motivo-campo" for="motivo-exc-{alvoExclusao.id}">
			<span>Motivo (opcional, fica na auditoria)</span>
			<textarea
				id="motivo-exc-{alvoExclusao.id}"
				rows="2"
				maxlength="300"
				bind:value={motivoExclusao}
			></textarea>
		</label>
		{#if oferecerAnonimizacao}
			<div class="alt-anonimizar surgir">
				<p>
					<strong>Alternativa LGPD (irreversível):</strong> apaga conta, senha, telefone, e-mail, perfil
					e foto — liberando o contato para reuso e removendo da lista — enquanto mantém íntegros o caixa
					e a auditoria sem dados pessoais.
				</p>
				<Botao
					variante="destrutivo"
					tamanho="compacto"
					carregando={anonimizando}
					desabilitado={excluindo}
					onclick={anonimizarDefinitivamente}
				>
					Anonimizar definitivamente
				</Botao>
			</div>
		{/if}
	</Confirmacao>
{/if}

<style>
	.removidas {
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
	}

	summary {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: 52px;
		padding: 0 var(--esp-4);
		font-size: var(--texto-sm);
		font-weight: 700;
		color: var(--cor-texto-2);
		cursor: pointer;
		list-style: none;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	summary > span:first-of-type {
		flex: 1;
	}

	.total {
		min-width: 24px;
		padding: 1px 8px;
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-2);
		text-align: center;
		font-variant-numeric: tabular-nums;
	}

	summary :global(.seta-detalhe) {
		color: var(--cor-texto-3);
		transition: transform var(--dur-entrada) var(--ease-saida);
	}

	.removidas[open] summary :global(.seta-detalhe) {
		transform: rotate(90deg);
	}

	ul {
		list-style: none;
		padding: 0 var(--esp-4) var(--esp-3);
		display: flex;
		flex-direction: column;
	}

	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--esp-2) var(--esp-3);
		padding: var(--esp-3) 0;
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.info {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
		font-size: var(--texto-xs);
		color: var(--cor-texto-3);
	}

	.info strong {
		font-size: var(--texto-sm);
		color: var(--cor-texto);
	}

	.motivo {
		color: var(--cor-texto-2);
		font-style: italic;
	}

	.com-icone {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
	}

	.acoes-item {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.motivo-campo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.motivo-campo textarea {
		width: 100%;
		resize: vertical;
	}

	.alt-anonimizar {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--esp-2);
		padding: var(--esp-3);
		border-radius: var(--raio);
		border: 1px solid var(--cor-aviso);
		background: var(--cor-aviso-suave);
		color: var(--cor-texto);
		font-size: var(--texto-xs);
		line-height: 1.45;
	}

	.opcao {
		display: flex;
		align-items: flex-start;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		padding-top: var(--esp-2);
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto);
		cursor: pointer;
	}

	.opcao input {
		margin-top: 3px;
		width: 18px;
		height: 18px;
	}

	@media (prefers-reduced-motion: reduce) {
		summary :global(.seta-detalhe) {
			transition: none;
		}
	}
</style>
