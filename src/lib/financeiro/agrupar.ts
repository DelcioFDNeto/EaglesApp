/**
 * A lista de lançamentos por dia (spec do painel, seção 8): o dia é o de Brasília, do
 * mais recente para o mais antigo, e os dois lados de um "entre contas" viram uma linha.
 */
import { diaDe } from '$shared/financeiro/meses';
import type { LinhaMovimentacao } from '$shared/financeiro/tipos';

export type ItemLista =
	| { tipo: 'movimentacao'; mov: LinhaMovimentacao }
	| {
			tipo: 'entre_contas';
			de: string;
			para: string;
			amountCents: number;
			movs: [LinhaMovimentacao, LinhaMovimentacao];
	  };

export type DiaDaLista = { dia: string; rotulo: string; itens: ItemLista[] };

const rotuloDia = new Intl.DateTimeFormat('pt-BR', {
	weekday: 'long',
	day: 'numeric',
	month: 'long',
	timeZone: 'America/Sao_Paulo'
});

/** `Sábado, 5 de dezembro` */
function rotular(dia: string): string {
	const texto = rotuloDia.format(new Date(`${dia}T12:00:00-03:00`));
	return texto.charAt(0).toUpperCase() + texto.slice(1);
}

const maisRecentePrimeiro = (a: LinhaMovimentacao, b: LinhaMovimentacao) =>
	b.occurredAt.localeCompare(a.occurredAt) || b.createdAt.localeCompare(a.createdAt);

export function agruparPorDia(movs: readonly LinhaMovimentacao[]): DiaDaLista[] {
	// Os lados de cada "entre contas" visíveis (um filtro por conta pode deixar só um).
	const lados = new Map<string, LinhaMovimentacao[]>();
	for (const m of movs) {
		if (m.transferId) lados.set(m.transferId, [...(lados.get(m.transferId) ?? []), m]);
	}

	const porDia = new Map<string, { item: ItemLista; mov: LinhaMovimentacao }[]>();
	for (const m of [...movs].sort(maisRecentePrimeiro)) {
		let item: ItemLista = { tipo: 'movimentacao', mov: m };
		const par = m.transferId ? lados.get(m.transferId) : undefined;
		const saida = par?.find((l) => l.kind === 'saida');
		const entrada = par?.find((l) => l.kind === 'entrada');
		if (par?.length === 2 && saida && entrada) {
			// A linha do par entra uma vez, pelo lado da saída.
			if (m !== saida) continue;
			item = {
				tipo: 'entre_contas',
				de: saida.accountName ?? 'Sem conta',
				para: entrada.accountName ?? 'Sem conta',
				amountCents: saida.amountCents,
				movs: [saida, entrada]
			};
		}
		const dia = diaDe(new Date(m.occurredAt));
		porDia.set(dia, [...(porDia.get(dia) ?? []), { item, mov: m }]);
	}

	return [...porDia.entries()]
		.sort(([a], [b]) => b.localeCompare(a))
		.map(([dia, linhas]) => ({ dia, rotulo: rotular(dia), itens: linhas.map((l) => l.item) }));
}

// ---- O que a linha mostra abaixo do título ---------------------------------------

/** Os textos que o servidor escreve sozinho e que só repetiriam o título da linha. */
const AUTOMATICA_SALDO_INICIAL = /^Saldo inicial: /;
const AUTOMATICA_ENTRE_CONTAS = /^Entre contas: .+ → .+$/;

function descricaoDizAlgo(m: LinhaMovimentacao): boolean {
	if (!m.description || m.description === m.categoryName) return false;
	if (m.systemKind === 'saldo_inicial' && AUTOMATICA_SALDO_INICIAL.test(m.description))
		return false;
	// "Vendas: Bazar" só repete a categoria e o evento.
	if (m.eventTitle && m.description === `${m.categoryName}: ${m.eventTitle}`) return false;
	return true;
}

/**
 * `Conta · de Marina · Bazar · PG Centro · <descrição>`: a conta, a pessoa, o evento (a
 * tela do evento esconde o nome dele), o subgrupo e a descrição, quando diz algo novo.
 */
export function detalhesDaLinha(m: LinhaMovimentacao, ocultarEvento = false): string {
	const partes = [m.accountName ?? 'Sem conta'];
	if (m.contributorName)
		partes.push(`${m.kind === 'entrada' ? 'de' : 'para'} ${m.contributorName}`);
	if (m.eventTitle && !ocultarEvento) partes.push(m.eventTitle);
	if (m.groupName) partes.push(m.groupName);
	if (descricaoDizAlgo(m)) partes.push(m.description);
	return partes.join(' · ');
}

/** `Entre contas`, ou `Entre contas · <descrição>` quando a descrição diz algo novo. */
export function metaEntreContas(movs: readonly LinhaMovimentacao[]): string {
	const descricao = movs[0]?.description ?? '';
	return descricao && !AUTOMATICA_ENTRE_CONTAS.test(descricao)
		? `Entre contas · ${descricao}`
		: 'Entre contas';
}
