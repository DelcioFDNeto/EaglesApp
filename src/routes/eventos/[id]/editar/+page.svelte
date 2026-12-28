<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Aviso from '$ui/Aviso.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Icone from '$ui/Icone.svelte';
	import FormularioEvento, { type OpcoesFormulario } from '$lib/eventos/FormularioEvento.svelte';
	import { paraInputLocal, type DadosFormulario } from '$lib/eventos/formulario';
	import { api } from '$lib/api';
	import { carregamento } from '$lib/carregamento.svelte';
	import { pedir, pedirSePuder } from '$lib/pedir';
	import { sessao } from '$lib/sessao.svelte';
	import { toasts } from '$lib/toasts.svelte';

	const eventoId = page.params.id ?? '';

	let opcoes = $state<OpcoesFormulario | null>(null);
	let inicial = $state<DadosFormulario | null>(null);
	let chavesComResposta = $state<string[]>([]);
	let serie = $state<{ frequenciaRotulo: string; proximas: number } | null>(null);
	let titulo = $state('');
	let naoPode = $state(false);
	let erroServidor = $state<string | undefined>(undefined);
	let salvando = $state(false);
	/** Notificações ligadas e encontro de pé: mudar dia, hora ou local avisa as pessoas. */
	let avisaMudancas = $state(false);

	const tela = carregamento({
		formulario: true,
		buscar: () =>
			Promise.all([
				pedir<any>(api.get(`/api/eventos/${eventoId}`)),
				pedirSePuder<any>(api.get('/api/eventos/opcoes'))
			]),
		mostrar: ([d, o]) => {
			naoPode = !o || !d.permissoesEvento?.podeGerenciarEvento;
			if (naoPode) return;

			const ev = d.evento;
			titulo = ev.title;

			// O que o evento já usa continua escolhível, mesmo que hoje não
			// estivesse na lista: tipo desativado depois, responsável de fora do PG.
			const tipos = [...o.tipos];
			if (ev.eventType && !tipos.some((t: any) => t.id === ev.eventTypeId)) {
				tipos.push({ id: ev.eventTypeId, name: `${ev.eventType.name} (desativado)` });
			}
			const pessoas = [...o.pessoas];
			if (ev.responsiblePersonId && !pessoas.some((p: any) => p.id === ev.responsiblePersonId)) {
				pessoas.push({
					id: ev.responsiblePersonId,
					nome: ev.responsavelNome ?? 'Responsável atual'
				});
			}
			// O público atual continua escolhível mesmo que o grupo tenha sido
			// arquivado ou a pessoa tenha saído do escopo de quem edita.
			const grupos = [...o.grupos];
			for (const g of ev.publico?.grupos ?? []) {
				if (!grupos.some((atual: any) => atual.id === g.id)) grupos.push(g);
			}
			for (const p of ev.publico?.pessoas ?? []) {
				if (!pessoas.some((atual: any) => atual.id === p.id)) pessoas.push(p);
			}
			opcoes = { ...o, tipos, grupos, pessoas };

			chavesComResposta = [...new Set<string>((d.inscricoes ?? []).map((i: any) => i.option))];
			serie = d.evento.serie ?? null;
			avisaMudancas = Boolean(d.avisaMudancas) && ev.status !== 'cancelled';

			inicial = {
				title: ev.title,
				eventTypeId: ev.eventTypeId,
				groupId: ev.groupId ?? '',
				inicio: paraInputLocal(ev.startsAt),
				fim: paraInputLocal(ev.endsAt),
				location: ev.location ?? '',
				locationUrl: ev.locationUrl ?? '',
				responsiblePersonId: ev.responsiblePersonId ?? '',
				description: ev.description ?? '',
				rsvpEnabled: ev.rsvpEnabled,
				rsvpOptions: ev.rsvpOptions ?? [],
				audienceScope: ev.publico?.escopo ?? 'all',
				audienceGroupIds: (ev.publico?.grupos ?? []).map((g: any) => g.id),
				audiencePersonIds: (ev.publico?.pessoas ?? []).map((p: any) => p.id)
			};
		}
	});
	onMount(tela.carregar);

	async function salvar(corpo: Record<string, unknown>) {
		salvando = true;
		erroServidor = undefined;
		try {
			const res = await api.patch(`/api/eventos/${eventoId}`, corpo);
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				toasts.sucesso('Evento atualizado.');
				void sessao.atualizar();
				// A página do encontro abre com o recado do grupo pronto, se houver o que avisar.
				await goto(`/eventos/${eventoId}`, { state: d.mudanca ? { mudanca: d.mudanca } : {} });
			} else {
				erroServidor = d.erro ?? 'Não foi possível salvar o evento.';
			}
		} catch {
			erroServidor = 'Sem conexão. Nada foi salvo; tente de novo.';
		} finally {
			salvando = false;
		}
	}
</script>

<svelte:head>
	<title>Editar {titulo || 'evento'} · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<a href={`/eventos/${eventoId}`} class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>Voltar ao evento</span>
		</a>

		<header>
			<h1>Editar evento</h1>
		</header>

		{#if tela.carregando}
			<Esqueleto variante="blocos" linhas={4} rotulo="Carregando formulário" />
		{:else if !tela.carregou}
			<FalhaAoCarregar
				icone="eventos"
				oQue="o evento"
				motivo={tela.erro}
				aoTentar={tela.carregar}
			/>
		{:else if naoPode}
			<Aviso tom="erro">Você não tem permissão para editar este evento.</Aviso>
		{:else if opcoes && inicial}
			<FormularioEvento
				modo="editar"
				{inicial}
				{opcoes}
				{chavesComResposta}
				{serie}
				{avisaMudancas}
				{salvando}
				{erroServidor}
				voltarHref={`/eventos/${eventoId}`}
				onsalvar={salvar}
			/>
		{/if}
	</div>
</main>
