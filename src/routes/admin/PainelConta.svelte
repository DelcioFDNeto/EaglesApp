<script lang="ts">
	import { onMount } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Icone from '$ui/Icone.svelte';
	import { api } from '$lib/api';
	import { recentes } from '$lib/recentes.svelte';
	import { toasts } from '$lib/toasts.svelte';
	import { rotuloAuditoria } from '$shared/auditoria';
	import {
		ACOES_PERMITIDAS_NO_TOPO,
		AJUDA_ESTADO_CONTA,
		VALIDADE_LINK_SUPORTE_HORAS,
		sugerirSenhaProvisoria,
		type AcaoConta,
		type EstadoConta
	} from '$shared/contas';
	import { dataHoraCurta, tempoRelativo, ultimoUso } from '$shared/tempo';
	import { faltaNaSenha, PASSWORD_PROBLEM_MESSAGE } from '$shared/senha';
	import GuiaSenha from '$ui/GuiaSenha.svelte';

	/**
	 * Painel de suporte de UMA conta (Administração → Contas).
	 *
	 * Cada botão faz uma coisa e diz o que vai acontecer antes; o que derruba
	 * o acesso de alguém pede confirmação, e o que não se desfaz pede que se
	 * digite o nome. O resultado aparece aqui mesmo (link para copiar, senha
	 * provisória para ditar), sem trocar de tela.
	 */
	type Resumo = {
		personId: string;
		nome: string;
		estado: EstadoConta;
		topo: boolean;
		eu: boolean;
	};

	type Detalhe = {
		conta: {
			email: string | null;
			telefone: string | null;
			temSenha: boolean;
			ultimoAcesso: string | null;
			senhaAlteradaEm: string | null;
			trocaObrigatoria: boolean;
			tentativasFalhas: number;
			bloqueadaAte: string | null;
			desativadaEm: string | null;
			/** Só vem para quem pode mandar o link. A API anterior não manda. */
			pediuSenhaEm?: string | null;
		} | null;
		sessoes: Array<{ id: string; aparelho: string; criadaEm: string }>;
		eventos: Array<{ id: string; acao: string; em: string; por: string | null }>;
	};

	let {
		conta,
		ehMaster,
		podeRemoverPessoas,
		whatsappDiretoAtivo = false,
		aoMudar,
		aoRemover
	}: {
		conta: Resumo;
		ehMaster: boolean;
		podeRemoverPessoas: boolean;
		whatsappDiretoAtivo?: boolean;
		/** Algo mudou na conta: a lista recarrega os números. */
		aoMudar: () => void;
		/** A pessoa saiu do cadastro. */
		aoRemover: () => void;
	} = $props();

	let detalhe = $state<Detalhe | null>(null);
	let carregando = $state(true);
	let erro = $state<string | undefined>(undefined);
	let ocupado = $state<
		AcaoConta | 'remover' | 'excluir_permanente' | 'anonimizar' | 'retirar_lideranca' | null
	>(null);

	// Resultados mostrados no próprio painel.
	let link = $state<{
		link: string;
		expiraEm: string;
		whatsapp: string;
		whatsappEnviado?: boolean;
		whatsappErro?: string | null;
	} | null>(null);
	let senhaDefinida = $state<string | null>(null);

	// Formulários que abrem no lugar.
	let formSenha = $state(false);
	let senha = $state('');
	let erroSenha = $state<string | undefined>(undefined);
	let formContato = $state(false);
	let email = $state('');
	let telefone = $state('');
	let erroContato = $state<string | undefined>(undefined);

	// Confirmação.
	type Pedido = {
		acao: AcaoConta | 'remover' | 'excluir_permanente' | 'retirar_lideranca';
		titulo: string;
		texto: string;
		rotulo: string;
		perigo?: boolean;
		exigir?: string;
	};
	let pedido = $state<Pedido | null>(null);
	let confirmacaoAberta = $state(false);
	let erroConfirmacao = $state<string | undefined>(undefined);
	let oferecerAnonimizacao = $state(false);
	let motivo = $state('');

	const primeiroNome = $derived(conta.nome.trim().split(/\s+/)[0] ?? conta.nome);
	const c = $derived(detalhe?.conta ?? null);
	const restrito = (acao: AcaoConta) =>
		conta.topo && !ehMaster && !ACOES_PERMITIDAS_NO_TOPO.includes(acao);
	const bloqueada = $derived(Boolean(c?.bloqueadaAte && new Date(c.bloqueadaAte) > new Date()));
	const desativada = $derived(Boolean(c?.desativadaEm));
	const temAcoesSenha = $derived(
		Boolean(c && ((c.temSenha && !restrito('link_senha')) || !restrito('senha_provisoria')))
	);
	const temAcoesAcesso = $derived(
		Boolean(
			c &&
			(bloqueada ||
				c.tentativasFalhas > 0 ||
				(detalhe?.sessoes.length ?? 0) > 0 ||
				!restrito('contato') ||
				(desativada && !restrito('reativar')) ||
				(!desativada && !restrito('desativar')) ||
				!restrito('remover_acesso'))
		)
	);

	onMount(() => {
		if (!conta.eu) carregar();
		else carregando = false;
	});

	async function carregar() {
		carregando = true;
		erro = undefined;
		try {
			const res = await api.get(`/api/admin/contas/${conta.personId}`);
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				detalhe = d;
				email = d.conta?.email ?? '';
				telefone = d.conta?.telefone ?? '';
			} else {
				erro = d.erro ?? 'Não foi possível carregar esta conta.';
			}
		} catch (e: any) {
			erro =
				e?.message === 'sem_conexao'
					? 'Sem conexão. O suporte a contas precisa de internet.'
					: 'Não foi possível carregar esta conta.';
		} finally {
			carregando = false;
		}
	}

	async function executar(acao: AcaoConta, extra: Record<string, unknown> = {}) {
		ocupado = acao;
		erroConfirmacao = undefined;
		try {
			const res = await api.post(`/api/admin/contas/${conta.personId}`, { acao, ...extra });
			const d = await res.json().catch(() => ({}));
			if (!res.ok)
				return {
					ok: false as const,
					erro: d.erro ?? 'Não deu certo. Tente de novo.',
					campo: d.campo
				};
			toasts.sucesso(d.mensagem ?? 'Feito.');
			await carregar();
			aoMudar();
			return { ok: true as const, dados: d };
		} catch {
			return { ok: false as const, erro: 'Sem conexão. Tente de novo quando a internet voltar.' };
		} finally {
			ocupado = null;
		}
	}

	async function gerarLink(enviarDireto = false) {
		link = null;
		const r = await executar('link_senha', enviarDireto ? { enviarWhatsappDireto: true } : {});
		if (r.ok) {
			link = {
				link: r.dados.link,
				expiraEm: r.dados.expiraEm,
				whatsapp: r.dados.whatsapp,
				whatsappEnviado: Boolean(r.dados.whatsappEnviado),
				whatsappErro: r.dados.whatsappErro ?? null
			};
		} else toasts.erro(r.erro);
	}

	async function copiar(texto: string, aviso: string) {
		try {
			await navigator.clipboard.writeText(texto);
			toasts.sucesso(aviso);
		} catch {
			toasts.aviso('Não deu para copiar. Selecione e copie o texto.');
		}
	}

	function abrirSenha() {
		formSenha = !formSenha;
		erroSenha = undefined;
		if (formSenha && !senha) senha = sugerirSenhaProvisoria();
	}

	function pedirSenha(e: SubmitEvent) {
		e.preventDefault();
		erroSenha = undefined;
		const falta = faltaNaSenha(senha);
		if (falta) {
			erroSenha = PASSWORD_PROBLEM_MESSAGE[falta];
			return;
		}
		pedir({
			acao: 'senha_provisoria',
			titulo: `Definir senha provisória para ${primeiroNome}?`,
			texto: `A senha atual deixa de valer e ${primeiroNome} sai de todos os aparelhos. Ao entrar com a provisória, será levado(a) a criar a própria senha.`,
			rotulo: 'Definir senha'
		});
	}

	function pedirContato(e: SubmitEvent) {
		e.preventDefault();
		erroContato = undefined;
		if (!email.trim() && !telefone.trim()) {
			erroContato = 'Informe o telefone ou o e-mail com que a pessoa vai entrar.';
			return;
		}
		pedir({
			acao: 'contato',
			titulo: 'Trocar o contato de login?',
			texto: `${primeiroNome} passa a entrar com ${[telefone.trim(), email.trim()].filter(Boolean).join(' ou ')}. A senha continua a mesma.`,
			rotulo: 'Trocar contato'
		});
	}

	function pedir(p: Pedido) {
		pedido = p;
		motivo = '';
		erroConfirmacao = undefined;
		oferecerAnonimizacao = false;
		confirmacaoAberta = true;
	}

	async function confirmar() {
		if (!pedido) return;
		if (pedido.acao === 'remover') return removerPessoa();
		if (pedido.acao === 'excluir_permanente') return excluirPermanente();
		if (pedido.acao === 'retirar_lideranca') return retirarLideranca();

		const extra: Record<string, unknown> =
			pedido.acao === 'senha_provisoria'
				? { senha: senha.trim() }
				: pedido.acao === 'contato'
					? { email: email.trim(), telefone: telefone.trim() }
					: {};
		const r = await executar(pedido.acao, extra);
		if (!r.ok) {
			if (pedido.acao === 'senha_provisoria' && r.campo === 'senha') {
				confirmacaoAberta = false;
				erroSenha = r.erro;
			} else if (pedido.acao === 'contato' && r.campo) {
				confirmacaoAberta = false;
				erroContato = r.erro;
			} else {
				erroConfirmacao = r.erro;
			}
			return;
		}
		confirmacaoAberta = false;
		if (pedido.acao === 'senha_provisoria') {
			senhaDefinida = senha.trim();
			formSenha = false;
			senha = '';
		}
		if (pedido.acao === 'contato') formContato = false;
		if (pedido.acao === 'remover_acesso' || pedido.acao === 'desativar') link = null;
	}

	async function removerPessoa() {
		ocupado = 'remover';
		erroConfirmacao = undefined;
		try {
			const res = await api.post(`/api/pessoas/${conta.personId}/remover`, {
				motivo: motivo.trim() || undefined
			});
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erroConfirmacao = d.erro ?? 'Não foi possível remover.';
				return;
			}
			confirmacaoAberta = false;
			recentes.esquecer(`/pessoas/${conta.personId}`);
			toasts.sucesso(d.mensagem ?? 'Pessoa removida.');
			aoRemover();
		} catch {
			erroConfirmacao = 'Sem conexão. Tente de novo quando a internet voltar.';
		} finally {
			ocupado = null;
		}
	}

	async function excluirPermanente() {
		ocupado = 'excluir_permanente';
		erroConfirmacao = undefined;
		oferecerAnonimizacao = false;
		try {
			const res = await api.post(`/api/pessoas/${conta.personId}/excluir-permanente`, {
				motivo: motivo.trim() || undefined
			});
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erroConfirmacao = d.erro ?? 'Não foi possível excluir permanentemente.';
				if (d.codigo === 'possui_historico') oferecerAnonimizacao = true;
				return;
			}
			confirmacaoAberta = false;
			recentes.esquecer(`/pessoas/${conta.personId}`);
			toasts.sucesso(d.mensagem ?? 'Pessoa excluída permanentemente.');
			aoRemover();
		} catch {
			erroConfirmacao = 'Sem conexão. Tente de novo quando a internet voltar.';
		} finally {
			ocupado = null;
		}
	}

	async function anonimizarPessoa() {
		ocupado = 'anonimizar';
		erroConfirmacao = undefined;
		try {
			const res = await api.post(`/api/pessoas/${conta.personId}/anonimizar`, {
				motivo: motivo.trim() || undefined
			});
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erroConfirmacao = d.erro ?? 'Não foi possível anonimizar o cadastro.';
				return;
			}
			confirmacaoAberta = false;
			oferecerAnonimizacao = false;
			recentes.esquecer(`/pessoas/${conta.personId}`);
			toasts.sucesso(d.mensagem ?? 'Cadastro anonimizado definitivamente.');
			aoRemover();
		} catch {
			erroConfirmacao = 'Sem conexão. Tente de novo quando a internet voltar.';
		} finally {
			ocupado = null;
		}
	}

	async function retirarLideranca() {
		ocupado = 'retirar_lideranca';
		erroConfirmacao = undefined;
		try {
			const res = await api.post('/api/lideranca/retirar', { personId: conta.personId });
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erroConfirmacao = d.erro ?? 'Não foi possível retirar a liderança.';
				return;
			}
			confirmacaoAberta = false;
			toasts.sucesso(d.mensagem ?? 'Liderança retirada.');
			await carregar();
			aoMudar();
		} catch {
			erroConfirmacao = 'Sem conexão. Tente de novo quando a internet voltar.';
		} finally {
			ocupado = null;
		}
	}
</script>

<div class="painel surgir" id="painel-{conta.personId}">
	{#if conta.eu}
		<p class="nota">
			Esta é a sua conta. Para cuidar dela, use
			<a href="/conta/senha">Alterar senha</a> e
			<a href="/conta/sessoes">Aparelhos conectados</a>.
		</p>
	{:else if carregando && !detalhe}
		<Esqueleto variante="lista" linhas={2} rotulo="Carregando a conta" />
	{:else if erro}
		<Aviso tom="erro">{erro}</Aviso>
		<Botao variante="texto" onclick={carregar}>Tentar de novo</Botao>
	{:else}
		{#if c?.pediuSenhaEm}
			<div class="pedido">
				<Aviso tom="aviso" titulo="Pediu senha nova {tempoRelativo(c.pediuSenhaEm)}">
					{#if c.temSenha}
						Gere o link abaixo e mande para {primeiroNome}. Se não foi {primeiroNome} que pediu, dispense:
						a senha continua a mesma.
					{:else}
						{primeiroNome} ainda não criou a primeira senha:
						<a href="/pessoas/{conta.personId}">reenvie o convite pela ficha</a>.
					{/if}
				</Aviso>
				<Botao
					variante="texto"
					tamanho="compacto"
					carregando={ocupado === 'dispensar_pedido'}
					desabilitado={ocupado !== null && ocupado !== 'dispensar_pedido'}
					onclick={async () => {
						const r = await executar('dispensar_pedido');
						if (!r.ok) toasts.erro(r.erro);
					}}
				>
					Dispensar pedido
				</Botao>
			</div>
		{/if}
		<p class="ajuda-estado">{AJUDA_ESTADO_CONTA[conta.estado]}</p>

		{#if c}
			<dl class="fatos">
				<div>
					<dt>Entra com</dt>
					<dd>{[c.telefone, c.email].filter(Boolean).join(' · ') || '—'}</dd>
				</div>
				<div>
					<dt>Último acesso</dt>
					<dd>{ultimoUso(c.ultimoAcesso) ?? 'Nunca entrou'}</dd>
				</div>
				<div>
					<dt>Senha criada</dt>
					<dd title={dataHoraCurta(c.senhaAlteradaEm) ?? undefined}>
						{c.temSenha ? (tempoRelativo(c.senhaAlteradaEm) ?? 'Data não registrada') : 'Ainda não'}
					</dd>
				</div>
				<div>
					<dt>Senhas erradas</dt>
					<dd>{c.tentativasFalhas}</dd>
				</div>
				<div>
					<dt>Aparelhos</dt>
					<dd>{detalhe?.sessoes.length ?? 0}</dd>
				</div>
			</dl>

			{#if c.trocaObrigatoria}
				<Aviso tom="info">
					Senha provisória ativa: ao entrar, {primeiroNome} será levado(a) a criar a própria.
				</Aviso>
			{/if}
			{#if conta.topo && !ehMaster}
				<Aviso tom="info">
					{primeiroNome} é da liderança: daqui você pode desbloquear ou desconectar aparelhos. Link de
					nova senha, senha provisória ou desligar o acesso ficam com o suporte técnico.
				</Aviso>
			{/if}

			{#if temAcoesSenha}
				<section class="bloco" aria-labelledby="senha-{conta.personId}">
					<h3 id="senha-{conta.personId}">Senha</h3>
					<div class="acoes">
						{#if c.temSenha && !restrito('link_senha')}
							{#if whatsappDiretoAtivo && c.telefone}
								<Botao
									tamanho="compacto"
									carregando={ocupado === 'link_senha'}
									desabilitado={desativada || (ocupado !== null && ocupado !== 'link_senha')}
									onclick={() => gerarLink(true)}
								>
									<span class="com-icone"
										><Icone nome="enviar" tamanho={16} />Enviar link no WhatsApp</span
									>
								</Botao>
							{/if}
							<Botao
								variante="secundario"
								tamanho="compacto"
								carregando={ocupado === 'link_senha'}
								desabilitado={desativada || (ocupado !== null && ocupado !== 'link_senha')}
								onclick={() => gerarLink(false)}
							>
								<span class="com-icone"
									><Icone nome="link" tamanho={16} />Gerar link de nova senha</span
								>
							</Botao>
						{/if}
						{#if !restrito('senha_provisoria')}
							<Botao
								variante="secundario"
								tamanho="compacto"
								desabilitado={desativada || ocupado !== null}
								aria-expanded={formSenha}
								onclick={abrirSenha}
							>
								<span class="com-icone"
									><Icone nome="chave" tamanho={16} />Definir senha provisória</span
								>
							</Botao>
						{/if}
					</div>
					{#if desativada}
						<p class="nota">Reative o acesso para mexer na senha.</p>
					{/if}

					{#if link}
						<div class="resultado surgir">
							{#if link.whatsappEnviado}
								<Aviso tom="sucesso">Link enviado diretamente pelo WhatsApp da equipe.</Aviso>
							{:else if link.whatsappErro}
								<Aviso tom="aviso">
									Não foi possível enviar automaticamente ({link.whatsappErro}). Envie pelo link
									abaixo.
								</Aviso>
							{/if}
							<p>
								Link pronto. Vale por {VALIDADE_LINK_SUPORTE_HORAS} horas (até {dataHoraCurta(
									link.expiraEm
								)}) e funciona uma vez.
							</p>
							<code class="link">{link.link}</code>
							<div class="acoes">
								<Botao
									tamanho="compacto"
									href={link.whatsapp}
									target="_blank"
									rel="noopener noreferrer"
								>
									<span class="com-icone"
										><Icone nome="enviar" tamanho={16} />Enviar pelo WhatsApp<span
											class="visualmente-oculto"
										>
											(abre em nova aba)</span
										></span
									>
								</Botao>
								<Botao
									variante="secundario"
									tamanho="compacto"
									onclick={() => copiar(link!.link, 'Link copiado.')}
								>
									<span class="com-icone"><Icone nome="copiar" tamanho={16} />Copiar link</span>
								</Botao>
							</div>
						</div>
					{/if}

					{#if formSenha}
						<form class="formulario surgir" onsubmit={pedirSenha}>
							<Campo
								id="provisoria-{conta.personId}"
								rotulo="Senha provisória"
								bind:valor={senha}
								erro={erroSenha}
								ajuda="Sugerimos uma fácil de ditar. Pode trocar se quiser."
								autocomplete="off"
							/>
							<GuiaSenha {senha} />
							<div class="acoes">
								<Botao tipo="submit" tamanho="compacto" desabilitado={ocupado !== null}>
									Definir senha
								</Botao>
								<Botao
									variante="texto"
									tamanho="compacto"
									desabilitado={ocupado !== null}
									onclick={() => (senha = sugerirSenhaProvisoria())}
								>
									Sugerir outra
								</Botao>
							</div>
						</form>
					{/if}

					{#if senhaDefinida}
						<div class="resultado surgir">
							<p>
								Passe a senha para {primeiroNome} pessoalmente ou por mensagem. Ela vale por 24 horas
								ou até a primeira entrada.
							</p>
							<code class="link senha">{senhaDefinida}</code>
							<div class="acoes">
								<Botao
									variante="secundario"
									tamanho="compacto"
									onclick={() => copiar(senhaDefinida!, 'Senha copiada.')}
								>
									<span class="com-icone"><Icone nome="copiar" tamanho={16} />Copiar senha</span>
								</Botao>
								<Botao variante="texto" tamanho="compacto" onclick={() => (senhaDefinida = null)}>
									Pronto, já passei
								</Botao>
							</div>
						</div>
					{/if}
				</section>
			{/if}

			{#if temAcoesAcesso}
				<section class="bloco" aria-labelledby="acesso-{conta.personId}">
					<h3 id="acesso-{conta.personId}">Acesso</h3>
					<div class="acoes">
						{#if bloqueada || c.tentativasFalhas > 0}
							<Botao
								variante="secundario"
								tamanho="compacto"
								carregando={ocupado === 'desbloquear'}
								desabilitado={ocupado !== null && ocupado !== 'desbloquear'}
								onclick={async () => {
									const r = await executar('desbloquear');
									if (!r.ok) toasts.erro(r.erro);
								}}
							>
								<span class="com-icone"
									><Icone nome="cadeado_aberto" tamanho={16} />Desbloquear</span
								>
							</Botao>
						{/if}
						{#if (detalhe?.sessoes.length ?? 0) > 0}
							<Botao
								variante="secundario"
								tamanho="compacto"
								desabilitado={ocupado !== null}
								onclick={() =>
									pedir({
										acao: 'desconectar',
										titulo: `Desconectar ${primeiroNome} de todos os aparelhos?`,
										texto: `Útil se perdeu o celular ou entrou num aparelho emprestado. ${primeiroNome} entra de novo com a mesma senha.`,
										rotulo: 'Desconectar'
									})}
							>
								<span class="com-icone"
									><Icone nome="sessoes" tamanho={16} />Desconectar aparelhos</span
								>
							</Botao>
						{/if}
						{#if !restrito('contato')}
							<Botao
								variante="secundario"
								tamanho="compacto"
								desabilitado={ocupado !== null}
								aria-expanded={formContato}
								onclick={() => {
									formContato = !formContato;
									erroContato = undefined;
								}}
							>
								<span class="com-icone"
									><Icone nome="comunicacao" tamanho={16} />Trocar contato de login</span
								>
							</Botao>
						{/if}
						{#if desativada && !restrito('reativar')}
							<Botao
								variante="secundario"
								tamanho="compacto"
								carregando={ocupado === 'reativar'}
								desabilitado={ocupado !== null && ocupado !== 'reativar'}
								onclick={async () => {
									const r = await executar('reativar');
									if (!r.ok) toasts.erro(r.erro);
								}}
							>
								<span class="com-icone"><Icone nome="restaurar" tamanho={16} />Reativar acesso</span
								>
							</Botao>
						{:else if !desativada && !restrito('desativar')}
							<Botao
								variante="destrutivo"
								tamanho="compacto"
								desabilitado={ocupado !== null}
								onclick={() =>
									pedir({
										acao: 'desativar',
										titulo: `Desativar o acesso de ${primeiroNome}?`,
										texto: `${primeiroNome} sai de todos os aparelhos e não consegue mais entrar. O cadastro, a presença e o histórico continuam. Dá para reativar depois.`,
										rotulo: 'Desativar acesso',
										perigo: true
									})}
							>
								<span class="com-icone"><Icone nome="desligar" tamanho={16} />Desativar acesso</span
								>
							</Botao>
						{/if}
						{#if !restrito('remover_acesso')}
							<Botao
								variante="destrutivo"
								tamanho="compacto"
								desabilitado={ocupado !== null}
								onclick={() =>
									pedir({
										acao: 'remover_acesso',
										titulo: `Remover o acesso de ${primeiroNome}?`,
										texto: `A conta (login e senha) é apagada; ${primeiroNome} continua no cadastro. Para voltar a entrar, será preciso um novo convite.`,
										rotulo: 'Remover acesso',
										perigo: true,
										exigir: primeiroNome
									})}
							>
								<span class="com-icone"><Icone nome="lixeira" tamanho={16} />Remover acesso</span>
							</Botao>
						{/if}
					</div>

					{#if formContato}
						<form class="formulario surgir" onsubmit={pedirContato}>
							<div class="grade-2">
								<Campo
									id="tel-{conta.personId}"
									rotulo="Telefone (com DDD)"
									tipo="tel"
									inputmode="tel"
									bind:valor={telefone}
									autocomplete="off"
								/>
								<Campo
									id="email-{conta.personId}"
									rotulo="E-mail"
									tipo="email"
									inputmode="email"
									bind:valor={email}
									autocomplete="off"
								/>
							</div>
							{#if erroContato}<Aviso tom="erro">{erroContato}</Aviso>{/if}
							<div class="acoes">
								<Botao tipo="submit" tamanho="compacto" desabilitado={ocupado !== null}>
									Salvar contato
								</Botao>
							</div>
						</form>
					{/if}
				</section>
			{/if}
		{:else}
			<div class="sem-conta">
				<p>
					{primeiroNome} ainda não tem acesso ao app. O convite é enviado pela ficha da pessoa, e o link
					já abre o WhatsApp.
				</p>
				<Botao variante="secundario" tamanho="compacto" href="/pessoas/{conta.personId}">
					<span class="com-icone"
						><Icone nome="enviar" tamanho={16} />Abrir ficha para convidar</span
					>
				</Botao>
			</div>
		{/if}

		{#if ehMaster && conta.topo}
			<section class="bloco" aria-labelledby="lid-{conta.personId}">
				<h3 id="lid-{conta.personId}">Liderança</h3>
				<div class="acoes">
					<Botao
						variante="destrutivo"
						tamanho="compacto"
						desabilitado={ocupado !== null}
						onclick={() =>
							pedir({
								acao: 'retirar_lideranca',
								titulo: `Retirar a liderança de ${conta.nome}?`,
								texto: `${primeiroNome} deixa de ser líder agora (sem sucessor) e volta a ter acesso de membro. A vaga ficará aberta em Liderança.`,
								rotulo: 'Retirar liderança',
								perigo: true,
								exigir: primeiroNome
							})}
					>
						<span class="com-icone"><Icone nome="lideranca" tamanho={16} />Retirar liderança</span>
					</Botao>
				</div>
			</section>
		{/if}

		{#if detalhe && detalhe.eventos.length > 0}
			<section class="bloco" aria-labelledby="hist-{conta.personId}">
				<h3 id="hist-{conta.personId}">Histórico de acesso</h3>
				<ol class="historico">
					{#each detalhe.eventos as ev (ev.id)}
						{@const r = rotuloAuditoria(ev.acao)}
						<li class="tom-{r.tom}">
							<span class="marca-evento" aria-hidden="true"></span>
							<span class="ev-texto">
								<strong>{r.rotulo}</strong>
								<span title={dataHoraCurta(ev.em) ?? undefined}>
									{tempoRelativo(ev.em)}{ev.por ? ` · por ${ev.por}` : ''}
								</span>
							</span>
						</li>
					{/each}
				</ol>
			</section>
		{/if}

		<div class="rodape">
			<Botao variante="texto" tamanho="compacto" href="/pessoas/{conta.personId}">
				<span class="com-icone">Abrir ficha<Icone nome="chevron_direita" tamanho={15} /></span>
			</Botao>
			{#if podeRemoverPessoas && !conta.topo}
				<div class="rodape-acoes">
					<Botao
						variante="destrutivo"
						tamanho="compacto"
						desabilitado={ocupado !== null}
						onclick={() =>
							pedir({
								acao: 'remover',
								titulo: `Remover ${conta.nome} do cadastro?`,
								texto: `${primeiroNome} some das listas, escalas e subgrupos e perde o acesso ao app. Presença, financeiro e histórico ficam guardados, e dá para restaurar depois em "Pessoas removidas".`,
								rotulo: 'Remover do cadastro',
								perigo: true,
								exigir: primeiroNome
							})}
					>
						<span class="com-icone"><Icone nome="lixeira" tamanho={16} />Remover do cadastro</span>
					</Botao>
					{#if ehMaster}
						<Botao
							variante="destrutivo"
							tamanho="compacto"
							desabilitado={ocupado !== null}
							onclick={() =>
								pedir({
									acao: 'excluir_permanente',
									titulo: `Excluir ${conta.nome} permanentemente?`,
									texto: `Esta ação não pode ser desfeita: apaga definitivamente ${conta.nome}, a conta de acesso e todos os dados pessoais do banco. Só é permitida quando não há histórico financeiro, registros na auditoria nem vínculos operacionais.`,
									rotulo: 'Excluir permanentemente',
									perigo: true,
									exigir: primeiroNome
								})}
						>
							<span class="com-icone"
								><Icone nome="lixeira" tamanho={16} />Excluir permanentemente</span
							>
						</Botao>
					{/if}
				</div>
			{/if}
		</div>
	{/if}
</div>

{#if pedido}
	<Confirmacao
		bind:aberta={confirmacaoAberta}
		titulo={pedido.titulo}
		rotuloConfirmar={pedido.rotulo}
		tom={pedido.perigo ? 'perigo' : 'padrao'}
		exigirTexto={pedido.exigir}
		carregando={ocupado !== null}
		erro={erroConfirmacao}
		aoConfirmar={confirmar}
	>
		<p>{pedido.texto}</p>
		{#snippet campos()}
			{#if pedido?.acao === 'remover' || pedido?.acao === 'excluir_permanente'}
				<label class="motivo" for="motivo-{conta.personId}">
					<span>Motivo (opcional, fica na auditoria)</span>
					<textarea id="motivo-{conta.personId}" rows="2" maxlength="300" bind:value={motivo}
					></textarea>
				</label>
			{/if}
			{#if pedido?.acao === 'excluir_permanente' && oferecerAnonimizacao}
				<div class="alt-anonimizar surgir">
					<p>
						<strong>Alternativa LGPD (irreversível):</strong> apaga conta, senha, telefone, e-mail, perfil
						e foto — liberando o contato para reuso e removendo da lista — enquanto mantém íntegros o
						caixa e a auditoria sem dados pessoais.
					</p>
					<Botao
						variante="destrutivo"
						tamanho="compacto"
						carregando={ocupado === 'anonimizar'}
						desabilitado={ocupado !== null && ocupado !== 'anonimizar'}
						onclick={anonimizarPessoa}
					>
						Anonimizar definitivamente
					</Botao>
				</div>
			{/if}
		{/snippet}
	</Confirmacao>
{/if}

<style>
	.painel {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
		padding: var(--esp-4);
		border-top: 1px solid var(--cor-linha-sutil);
		background: color-mix(in srgb, var(--cor-superficie-2) 45%, var(--cor-superficie));
	}

	.ajuda-estado,
	.nota {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.fatos {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
		gap: var(--esp-3);
	}

	.fatos div {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.fatos dt {
		font-size: var(--texto-xs);
		font-weight: 700;
		color: var(--cor-texto-3);
	}

	.fatos dd {
		margin: 0;
		font-size: var(--texto-sm);
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.bloco,
	.pedido {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.pedido {
		align-items: flex-start;
	}

	h3 {
		font-family: var(--fonte);
		font-size: var(--texto-xs);
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: var(--cor-texto-3);
	}

	.acoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.com-icone {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
	}

	.com-icone :global(svg) {
		flex: none;
	}

	.resultado,
	.formulario,
	.sem-conta {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		font-size: var(--texto-sm);
	}

	.link {
		display: block;
		padding: var(--esp-2) var(--esp-3);
		border-radius: var(--raio-sm);
		background: var(--cor-superficie-2);
		font-family: var(--fonte-mono);
		font-size: var(--texto-xs);
		overflow-wrap: anywhere;
		user-select: all;
	}

	.link.senha {
		font-size: var(--texto-lg);
		font-weight: 700;
		letter-spacing: 0.02em;
	}

	.grade-2 {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
		gap: var(--esp-3);
	}

	.historico {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
	}

	.historico li {
		position: relative;
		display: flex;
		gap: var(--esp-3);
		padding: var(--esp-1) 0 var(--esp-2);
	}

	/* Linha do tempo: um ponto por evento, ligado ao seguinte. */
	.historico li:not(:last-child)::after {
		content: '';
		position: absolute;
		left: 4px;
		top: 18px;
		bottom: -4px;
		width: 1px;
		background: var(--cor-linha);
	}

	.marca-evento {
		flex: none;
		width: 9px;
		height: 9px;
		margin-top: 6px;
		border-radius: var(--raio-cheio);
		background: var(--cor-linha-forte);
	}

	.tom-bom .marca-evento {
		background: var(--cor-sucesso);
	}
	.tom-atencao .marca-evento {
		background: var(--cor-aviso);
	}
	.tom-perigo .marca-evento {
		background: var(--cor-erro);
	}

	.ev-texto {
		display: flex;
		flex-direction: column;
		line-height: 1.35;
	}

	.ev-texto strong {
		font-size: var(--texto-sm);
	}

	.ev-texto span {
		font-size: var(--texto-xs);
		color: var(--cor-texto-3);
	}

	.rodape {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--esp-2);
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.rodape-acoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.motivo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.motivo textarea {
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
</style>
