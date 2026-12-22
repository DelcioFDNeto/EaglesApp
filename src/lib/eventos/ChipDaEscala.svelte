<script lang="ts">
	import BadgeStatus, { type TomBadge } from '$ui/BadgeStatus.svelte';
	import type { SituacaoNaEscala } from '$shared/escala';

	/**
	 * Como está um item da escala. Quem pode ver a resposta da pessoa vê a resposta; os demais, e
	 * todos numa proposta, veem o status.
	 */
	let {
		status,
		situacao = null,
		tamanho = 'padrao'
	}: {
		status: string;
		situacao?: SituacaoNaEscala | null;
		tamanho?: 'padrao' | 'compacto';
	} = $props();

	const STATUS: Record<string, [texto: string, tom: TomBadge]> = {
		proposta: ['Proposta', 'aviso'],
		confirmada: ['Confirmada', 'sucesso'],
		cumprida: ['Cumprida', 'sucesso'],
		trocada: ['Trocada', 'neutro']
	};
	const SITUACAO: Record<SituacaoNaEscala, [texto: string, tom: TomBadge]> = {
		pode: ['Pode', 'sucesso'],
		nao_pode: ['Não pode', 'erro'],
		nao_vai: ['Não vai ao encontro', 'erro'],
		sem_resposta: ['Sem resposta', 'neutro']
	};

	const chips = $derived([
		...(!situacao || status === 'proposta'
			? [STATUS[status] ?? ([status, 'neutro'] as const)]
			: []),
		...(situacao ? [SITUACAO[situacao]] : [])
	]);
</script>

{#each chips as [texto, tom] (texto)}
	<BadgeStatus {texto} {tom} {tamanho} />
{/each}
