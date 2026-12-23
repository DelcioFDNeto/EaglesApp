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
		minha = false,
		tamanho = 'padrao'
	}: {
		status: string;
		situacao?: SituacaoNaEscala | null;
		/** A função é de quem está usando o app: o chip repete as palavras dos botões. */
		minha?: boolean;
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
	const MINHA: Record<SituacaoNaEscala, [texto: string, tom: TomBadge]> = {
		pode: ['Posso', 'sucesso'],
		nao_pode: ['Não posso', 'neutro'],
		nao_vai: ['Não vou', 'neutro'],
		sem_resposta: ['Falta responder', 'aviso']
	};

	const chips = $derived([
		...(!situacao || status === 'proposta'
			? [STATUS[status] ?? ([status, 'neutro'] as const)]
			: []),
		...(situacao ? [(minha ? MINHA : SITUACAO)[situacao]] : [])
	]);
</script>

{#each chips as [texto, tom] (texto)}
	<BadgeStatus {texto} {tom} {tamanho} />
{/each}
