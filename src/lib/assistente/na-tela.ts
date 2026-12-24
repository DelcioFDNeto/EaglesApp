/** O que o painel do assistente sabe da tela em que a pessoa está. Puro. */
import { estaAtivo } from '$lib/navegacao';

const DO_ENCONTRO =
	/^(?:\/financeiro)?\/eventos\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:\/|$)/i;

/** O encontro da página aberta: "quem vai?" é dele. */
export const encontroDaRota = (caminho: string): string | null =>
	caminho.match(DO_ENCONTRO)?.[1] ?? null;

type Sugestoes = (tem: (permissao: string) => boolean) => Array<string | false>;

const GERAIS: Sugestoes = (tem) => [
	'Como está a minha semana?',
	tem('event.view') && 'Confirmar minha presença',
	tem('responsibility.view') && 'Tenho alguma tarefa pendente?'
];
const CONTRIBUICAO: Sugestoes = (tem) => [
	(tem('finance.view_own') || tem('finance.view_group')) && 'Estou em dia com a contribuição?'
];
const NO_ENCONTRO: Sugestoes = (tem) => [
	'Quem vai?',
	tem('responsibility.view') && 'Quem está na escala?',
	tem('responsibility.view') && 'Tarefas deste encontro'
];

/** Todas têm resposta na hora, sem modelo (tests/integration/ia-direto.test.ts). */
const POR_TELA: Record<string, Sugestoes> = {
	'/eventos': (tem) => [
		tem('event.manage') && 'Marcar um encontro',
		tem('event.view') && 'Confirmar minha presença',
		'Quem vai no próximo encontro?',
		'O que tem no mês que vem?'
	],
	'/responsabilidades': (tem) => [
		tem('responsibility.manage') && 'Falta alguém na escala?',
		tem('responsibility.manage') && 'Colocar alguém na escala',
		'Quais são as minhas escalas?',
		'Quem está na escala do próximo encontro?'
	],
	'/tarefas': (tem) => [
		tem('responsibility.manage') && 'Criar uma tarefa',
		'Quais são as minhas tarefas?',
		'Quais tarefas estão atrasadas?',
		'Quais tarefas vencem esta semana?'
	],
	'/pessoas': (tem) => [
		'Quantos membros temos?',
		'Quem faz aniversário este mês?',
		tem('ai.use_analytics') && 'Quem está sumido?'
	],
	'/aniversariantes': () => [
		'Quem faz aniversário esta semana?',
		'Quem faz aniversário no mês que vem?'
	],
	'/frequencia': (tem) => [
		'Como está a frequência este mês?',
		tem('ai.use_analytics') && 'Quem está sumido?',
		'Quando é o próximo encontro?'
	],
	'/financeiro': (tem) =>
		tem('ai.use_finance') && tem('finance.view_all')
			? ['Qual o saldo do caixa?', 'Quanto gastamos este mês?', 'Quem está devendo a contribuição?']
			: [...CONTRIBUICAO(tem), ...GERAIS(tem)],
	'/perfil': (tem) => [
		tem('responsibility.view') && 'Quais são as minhas escalas?',
		...CONTRIBUICAO(tem),
		...GERAIS(tem)
	]
};

/** Até três perguntas ou pedidos que combinam com a tela e com o que a pessoa pode. */
export function sugestoesDaTela(caminho: string, permissoes: readonly string[]): string[] {
	const daTela = caminho.startsWith('/eventos/') && encontroDaRota(caminho) !== null;
	const rota = Object.keys(POR_TELA).find((r) => estaAtivo(caminho, r));
	const sugestoes = daTela ? NO_ENCONTRO : rota ? POR_TELA[rota]! : GERAIS;
	return sugestoes((p) => permissoes.includes(p))
		.filter((s) => s !== false)
		.slice(0, 3);
}
