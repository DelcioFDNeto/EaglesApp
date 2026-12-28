<!-- Um emblema: como se ganha, quem tem, e entregar, parar ou apagar. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { api } from '$lib/api';
	import { carregamento } from '$lib/carregamento.svelte';
	import Emblema from '$lib/emblemas/Emblema.svelte';
	import EntregarEmblema from '$lib/emblemas/EntregarEmblema.svelte';
	import { conferirRascunho, quantasPessoas, quemEntrega, rascunhoDe } from '$lib/emblemas/gestao';
	import { pedir, pedirSeExistir } from '$lib/pedir';
	import { toasts } from '$lib/toasts.svelte';
	import type { EmblemaDaEquipe, QuemTemOEmblema } from '$shared/emblemas';

	const rota = `/api/emblemas/${page.params.id}`;
	const dia = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium' });

	type Aberto = { emblema: EmblemaDaEquipe; pessoas: QuemTemOEmblema[]; podeEditar: boolean };

	let aberto = $state.raw<Aberto | null>(null);
	let ocupado = $state(false);
	let entregando = $state(false);
	/** O que a confirmação pergunta. */
	let pergunta = $state.raw<'apagar' | QuemTemOEmblema | null>(null);
	let confirmando = $state(false);

	const emblema = $derived(aberto?.emblema);

	const tela = carregamento({
		buscar: () => pedirSeExistir<Aberto>(api.get(rota)),
		mostrar: (veio) => (aberto = veio)
	});
	onMount(tela.carregar);

	async function fazer(pedido: Promise<Response>, falha: string, pronto: string) {
		ocupado = true;
		tela.erro = undefined;
		try {
			await pedir(pedido, falha);
			confirmando = false;
			toasts.sucesso(pronto);
			return true;
		} catch (e) {
			tela.erro = (e as Error).message;
			return false;
		} finally {
			ocupado = false;
		}
	}

	async function alternar() {
		const { ativo } = emblema!;
		const lido = conferirRascunho(rascunhoDe(emblema!), !ativo);
		if ('erros' in lido) return;
		const pronto = ativo ? 'Emblema parado.' : 'Emblema de volta.';
		if (await fazer(api.put(rota, lido.dados), 'Não foi possível mudar o emblema.', pronto))
			await tela.carregar();
	}

	function perguntar(sobre: NonNullable<typeof pergunta>) {
		pergunta = sobre;
		tela.erro = undefined;
		confirmando = true;
	}

	async function confirmar() {
		if (pergunta === 'apagar') {
			if (await fazer(api.delete(rota), 'Não foi possível apagar o emblema.', 'Emblema apagado.'))
				await goto('/emblemas', { replaceState: true });
		} else if (pergunta) {
			const { id, nome } = pergunta;
			const pronto = `${nome} não tem mais este emblema.`;
			if (
				await fazer(
					api.delete(`${rota}/pessoas/${id}`),
					'Não foi possível tirar o emblema.',
					pronto
				)
			)
				await tela.carregar();
		}
	}
</script>

<svelte:head>
	<title>{emblema?.nome ?? 'Emblema'} · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<a href="/emblemas" class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>Emblemas</span>
		</a>

		{#if tela.erro && tela.carregou && !confirmando}<Aviso tom="erro">{tela.erro}</Aviso>{/if}
		{#if aberto && emblema}
			<header>
				<Emblema {emblema} tamanho={112} apagado={!emblema.ativo} />
				<div>
					<h1>{emblema.nome}</h1>
					<p>{emblema.descricao}</p>
					<p class="sub">
						{emblema.ativo
							? quemEntrega(emblema)
							: 'Parado: ninguém mais ganha, e quem tem continua com ele.'}
					</p>
				</div>
			</header>

			<div class="botoes">
				{#if emblema.ativo}
					<Botao onclick={() => (entregando = true)}>Entregar</Botao>
				{/if}
				{#if aberto.podeEditar}
					<Botao variante="secundario" href="/emblemas/{emblema.id}/editar">Editar</Botao>
				{/if}
			</div>

			<section aria-labelledby="titulo-quem-tem">
				<h2 id="titulo-quem-tem">Quem tem</h2>
				<p class="sub">{quantasPessoas(aberto.pessoas.length)}</p>
				{#if aberto.pessoas.length > 0}
					<ul>
						{#each aberto.pessoas as p (p.id)}
							<li>
								<span class="texto">
									<a href="/pessoas/{p.id}">{p.nome}</a>
									{#if p.motivo}<span>“{p.motivo}”</span>{/if}
									<span>
										{#if p.em}{dia.format(new Date(p.em))}{/if}
										{#if p.daLideranca}{p.entreguePor
												? `por ${p.entreguePor}`
												: 'pela liderança'}{/if}
									</span>
								</span>
								{#if p.daLideranca}
									<Botao
										variante="texto"
										tamanho="compacto"
										aria-label="Tirar de {p.nome}"
										onclick={() => perguntar(p)}
									>
										Tirar
									</Botao>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
			</section>

			{#if aberto.podeEditar}
				<div class="botoes fim">
					<Botao variante="secundario" carregando={ocupado && !confirmando} onclick={alternar}>
						{emblema.ativo ? 'Parar de entregar' : 'Voltar a entregar'}
					</Botao>
					<Botao variante="destrutivo" onclick={() => perguntar('apagar')}>Apagar</Botao>
				</div>
			{/if}

			<EntregarEmblema
				bind:aberta={entregando}
				{emblema}
				jaTem={aberto.pessoas.map((p) => p.id)}
				aoEntregar={tela.carregar}
			/>

			<Confirmacao
				bind:aberta={confirmando}
				titulo={pergunta === 'apagar' ? `Apagar ${emblema.nome}?` : 'Tirar o emblema?'}
				rotuloConfirmar={pergunta === 'apagar' ? 'Apagar' : 'Tirar'}
				tom="perigo"
				carregando={ocupado}
				erro={tela.erro}
				aoConfirmar={confirmar}
			>
				{#if pergunta !== 'apagar'}
					{pergunta?.nome} deixa de ter este emblema. Você pode entregar de novo depois.
				{:else if aberto.pessoas.length > 0}
					Ele some do perfil de quem tem: {quantasPessoas(aberto.pessoas.length)}. Não dá para
					desfazer. Para ninguém mais ganhar sem tirar de quem tem, use “Parar de entregar”.
				{:else}
					Ninguém tem este emblema. Não dá para desfazer.
				{/if}
			</Confirmacao>
		{:else if tela.carregou}
			<Vazio
				icone="emblema"
				titulo="Emblema não encontrado"
				descricao="Ele pode ter sido apagado."
			/>
		{:else if tela.erro}
			<FalhaAoCarregar
				icone="emblema"
				oQue="o emblema"
				motivo={tela.erro}
				aoTentar={tela.carregar}
			/>
		{:else}
			<Esqueleto variante="perfil" rotulo="Carregando emblema" />
		{/if}
	</div>
</main>

<style>
	header {
		display: flex;
		align-items: center;
		gap: var(--esp-4);
	}

	header div {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.sub {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		text-wrap: pretty;
	}

	.botoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.fim {
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	section {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	h2 {
		font-size: var(--texto-lg);
	}

	ul {
		list-style: none;
		padding: 0;
		margin-top: var(--esp-1);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie);
	}

	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
	}

	li + li {
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.texto {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.texto a {
		color: var(--cor-texto);
		font-weight: 600;
	}

	.texto span {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
</style>
