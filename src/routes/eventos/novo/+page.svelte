<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Aviso from '$ui/Aviso.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Icone from '$ui/Icone.svelte';
	import FormularioEvento, { type OpcoesFormulario } from '$lib/eventos/FormularioEvento.svelte';
	import {
		OPCOES_PADRAO,
		sugerirProximaSemana,
		type DadosFormulario
	} from '$lib/eventos/formulario';
	import { api } from '$lib/api';
	import { carregamento } from '$lib/carregamento.svelte';
	import { pedir, pedirSeExistir } from '$lib/pedir';
	import { toasts } from '$lib/toasts.svelte';

	let opcoes = $state<OpcoesFormulario | null>(null);
	let inicial = $state<DadosFormulario | null>(null);
	let duplicadoDe = $state<string | null>(null);
	let erroServidor = $state<string | undefined>(undefined);
	let salvando = $state(false);

	const tela = carregamento({
		formulario: true,
		buscar: async () => {
			const duplicarId = page.url.searchParams.get('duplicar')?.trim();
			const [doFormulario, base] = await Promise.all([
				pedir<any>(api.get('/api/eventos/opcoes')),
				duplicarId ? pedirSeExistir<any>(api.get(`/api/eventos/${duplicarId}`)) : null
			]);
			return { doFormulario, ev: base?.evento };
		},
		mostrar: ({ doFormulario, ev }) => {
			const tipos = [...(doFormulario.tipos ?? [])];
			const grupos = [...(doFormulario.grupos ?? [])];
			const pessoas = [...(doFormulario.pessoas ?? [])];
			if (ev) {
				if (ev.responsiblePersonId && !pessoas.some((p: any) => p.id === ev.responsiblePersonId)) {
					pessoas.push({
						id: ev.responsiblePersonId,
						nome: ev.responsavelNome ?? 'Responsável anterior'
					});
				}
				for (const g of ev.publico?.grupos ?? []) {
					if (!grupos.some((atual: any) => atual.id === g.id)) grupos.push(g);
				}
				for (const p of ev.publico?.pessoas ?? []) {
					if (!pessoas.some((atual: any) => atual.id === p.id)) pessoas.push(p);
				}
			}
			opcoes = { ...doFormulario, tipos, grupos, pessoas };

			const tipoPg = tipos.find((t: any) => t.slug === 'pg');
			const tipoPadrao = tipoPg?.id ?? (tipos.length === 1 ? tipos[0].id : '');
			const grupoPadrao = !doFormulario.podeSemGrupo && grupos.length === 1 ? grupos[0].id : '';

			if (ev) {
				duplicadoDe = ev.title;
				const datas = sugerirProximaSemana(ev.startsAt, ev.endsAt);
				const tipoValido = tipos.some((t: any) => t.id === ev.eventTypeId)
					? ev.eventTypeId
					: tipoPadrao;
				const grupoValido =
					ev.groupId && grupos.some((g: any) => g.id === ev.groupId) ? ev.groupId : grupoPadrao;
				inicial = {
					title: ev.title,
					eventTypeId: tipoValido,
					groupId: grupoValido,
					inicio: datas.inicio,
					fim: datas.fim,
					location: ev.location ?? '',
					locationUrl: ev.locationUrl ?? '',
					responsiblePersonId: ev.responsiblePersonId ?? '',
					description: ev.description ?? '',
					rsvpEnabled: Boolean(ev.rsvpEnabled),
					rsvpOptions:
						Array.isArray(ev.rsvpOptions) && ev.rsvpOptions.length > 0
							? ev.rsvpOptions.map((op: any) => ({
									key: op.key,
									label: op.label,
									...(op.confirma !== undefined ? { confirma: op.confirma } : {})
								}))
							: OPCOES_PADRAO.map((o) => ({ ...o })),
					audienceScope: ev.publico?.escopo ?? 'all',
					audienceGroupIds: (ev.publico?.grupos ?? []).map((g: any) => g.id),
					audiencePersonIds: (ev.publico?.pessoas ?? []).map((p: any) => p.id)
				};
			} else {
				inicial = {
					title: '',
					// Se existir o tipo "PG (Pequeno Grupo)", já vem selecionado por ser o encontro principal.
					eventTypeId: tipoPadrao,
					// Papel restrito a um único subgrupo: o subgrupo dele já vem escolhido.
					groupId: grupoPadrao,
					inicio: '',
					fim: '',
					location: '',
					locationUrl: '',
					responsiblePersonId: '',
					description: '',
					rsvpEnabled: true,
					rsvpOptions: OPCOES_PADRAO.map((o) => ({ ...o })),
					audienceScope: 'all',
					audienceGroupIds: [],
					audiencePersonIds: []
				};
			}
		}
	});
	onMount(tela.carregar);

	async function salvar(corpo: Record<string, unknown>) {
		salvando = true;
		erroServidor = undefined;
		try {
			const res = await api.post('/api/eventos', corpo);
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				toasts.sucesso('Evento criado.');
				await goto(`/eventos/${d.evento.id}`);
			} else {
				erroServidor = d.erro ?? 'Não foi possível criar o evento.';
			}
		} catch {
			erroServidor = 'Sem conexão. O evento não foi criado; tente de novo.';
		} finally {
			salvando = false;
		}
	}
</script>

<svelte:head>
	<title>{duplicadoDe ? 'Duplicar evento' : 'Novo evento'} · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<a href="/eventos" class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>Eventos</span>
		</a>

		<header>
			<h1>{duplicadoDe ? 'Duplicar evento' : 'Novo evento'}</h1>
		</header>

		{#if duplicadoDe}
			<Aviso tom="info">
				Dados copiados de “{duplicadoDe}” com sugestão de data para a próxima semana. Confira antes
				de criar, também em “Mais opções”.
			</Aviso>
		{/if}

		{#if tela.carregando}
			<Esqueleto variante="blocos" linhas={4} rotulo="Carregando formulário" />
		{:else if !tela.carregou}
			<FalhaAoCarregar
				icone="eventos"
				oQue="o formulário"
				motivo={tela.erro}
				aoTentar={tela.carregar}
			/>
		{:else if opcoes && inicial}
			<FormularioEvento
				modo="criar"
				{inicial}
				{opcoes}
				{salvando}
				{erroServidor}
				voltarHref="/eventos"
				onsalvar={salvar}
			/>
		{/if}
	</div>
</main>
