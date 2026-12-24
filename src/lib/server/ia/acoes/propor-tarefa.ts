/** Tarefas: a que a pessoa terminou e a que ela quer criar. */
import { listarTarefas } from '$server/tarefas/regras';
import { BOTAO_DA_ACAO } from '$shared/acoes-ia';
import { diaDe } from '$shared/financeiro/meses';
import type { Pedido } from '../direto/comum';
import { VER_TAREFAS, podeVerServico } from '../direto/servico';
import { palavrasDe } from '../frase';
import { ehUmDia } from '../periodos';
import { LIGACAO, citaEncontro, type Concluir, type Tarefa } from './pedido';
import {
	MAX_ENCONTROS,
	alvos,
	comoProposto,
	frases,
	ondePode,
	quemPode,
	soTexto,
	type Proposta
} from './proposta';

// ---------------------------------------------------------------------------
// Terminei
// ---------------------------------------------------------------------------

/** Tarefas que o cartão oferece para escolher. */
const MAX_TAREFAS = 12;

const IRREGULARES: Readonly<Record<string, string>> = {
	fiz: 'fazer',
	feito: 'fazer',
	feita: 'fazer',
	trouxe: 'trazer',
	pago: 'pagar',
	paga: 'pagar',
	entregue: 'entregar',
	limpo: 'limpar',
	limpa: 'limpar',
	impresso: 'imprimir',
	impressa: 'imprimir',
	pus: 'por',
	dei: 'dar',
	li: 'ler',
	vi: 'ver'
};
const JA_FEITO = /^(.{2,}?)(?:ei|i|[ai]d[oa])$/;
const A_FAZER = /^(.{2,})[aei]r$/;
/** "Ligu" e "lig", "marqu" e "marc": a mesma raiz antes de "e" e de "a". */
const semGrafia = (radical: string) => radical.replace(/gu$/, 'g').replace(/qu$/, 'c');

/** A mesma palavra, ou o mesmo verbo contado e por fazer: "comprei" e "comprar". */
function mesmaPalavra(dita: string, doTitulo: string): boolean {
	if (dita === doTitulo || IRREGULARES[dita] === doTitulo) return true;
	const [feito, aFazer] = [dita.match(JA_FEITO)?.[1], doTitulo.match(A_FAZER)?.[1]];
	return !!feito && !!aFazer && semGrafia(feito) === semGrafia(aFazer);
}

type TarefaAberta = Awaited<ReturnType<typeof listarTarefas>>[number];

/** Tudo o que a pessoa disse está na tarefa, ou a tarefa inteira está no que ela disse. */
function falaDela(ditas: readonly string[], { titulo, evento, grupo }: TarefaAberta): boolean {
	const doTitulo = palavrasDe(titulo).filter((w) => !LIGACAO.has(w));
	const dela = [...doTitulo, ...[evento?.titulo, grupo?.nome].flatMap((x) => palavrasDe(x ?? ''))];
	// "Já comprei o gelo", e a tarefa é só "Gelo": o verbo não tem com o que combinar.
	const temVerbo = doTitulo.some((w) => A_FAZER.test(w));
	const contam = temVerbo
		? ditas
		: ditas.filter((w) => !JA_FEITO.test(w) && !Object.hasOwn(IRREGULARES, w));
	return (
		(contam.length > 0 && contam.every((w) => dela.some((x) => mesmaPalavra(w, x)))) ||
		(doTitulo.length > 1 && doTitulo.every((x) => ditas.some((w) => mesmaPalavra(w, x))))
	);
}

export async function proporConclusao(p: Pedido, pedido: Concluir): Promise<Proposta | null> {
	const { palavras, explicito } = pedido;
	if (!podeVerServico(p)) {
		return explicito ? soTexto('Você não tem permissão para ver as tarefas.') : null;
	}
	const minha = (t: TarefaAberta) => t.responsavel?.id === p.actor.personId;
	const abertas = (await listarTarefas(p.banco, p.actor, { status: 'aberta' }))
		.filter((t) => t.podeConcluir)
		.sort((a, b) => Number(minha(b)) - Number(minha(a)));
	const citadas = palavras.length > 0 ? abertas.filter((t) => falaDela(palavras, t)) : [];
	if (citadas.length === 0 && !explicito) return null;
	if (abertas.length === 0) {
		return soTexto('Você não tem tarefa aberta para concluir.', VER_TAREFAS);
	}

	const naoAchou = palavras.length > 0 && citadas.length === 0;
	const minhas = abertas.filter(minha);
	// "Terminei a tarefa" fala das dela.
	const lista = citadas.length > 0 ? citadas : minhas.length > 0 ? minhas : abertas;
	const certas = lista.some(minha) ? lista.filter(minha) : lista;
	const escolhida = !naoAchou && certas.length === 1 ? certas[0]! : null;
	const botao = BOTAO_DA_ACAO.concluir;
	return {
		texto: escolhida
			? `É esta a tarefa? Toque em ${botao}.`
			: naoAchou
				? 'Não achei essa tarefa entre as abertas. É alguma destas?'
				: `Qual destas foi feita? Escolha e toque em ${botao}.`,
		acao: {
			tipo: 'concluir',
			tarefas: lista.slice(0, MAX_TAREFAS).map((t) => ({
				id: t.id,
				titulo: p.escrito(t.titulo),
				prazo: t.prazo,
				quem: t.responsavel && !minha(t) ? p.nomeDe(t.responsavel.id, t.responsavel.nome) : null
			})),
			tarefaId: escolhida?.id ?? null
		}
	};
}

// ---------------------------------------------------------------------------
// Tarefa nova
// ---------------------------------------------------------------------------

/** O dia do encontro ou o que foi dito dele, se ainda não passou. */
function prazoDoEncontro(p: Pedido, inicio: Date | undefined): string | null {
	const { periodo } = p.l;
	const dia = inicio ?? (periodo && ehUmDia(periodo) ? periodo.de : null);
	return dia && diaDe(dia) >= diaDe(p.agora) ? diaDe(dia) : null;
}

export async function proporTarefa(p: Pedido, pedido: Tarefa): Promise<Proposta> {
	const onde = await ondePode(p, 'responsibility.manage');
	if (!onde) {
		return soTexto(
			pedido.lembrete
				? 'Ainda não guardo lembretes, e criar tarefa é com a liderança.'
				: 'Criar tarefa é com a liderança.'
		);
	}
	const { titulo, prazo, quem } = pedido;
	const cita = citaEncontro(p.l) || p.l.daTela;
	const [responsavel, achados] = await Promise.all([
		quemPode(p, quem),
		cita ? alvos(p) : Promise.resolve(null)
	]);
	const encontros = (achados ?? []).slice(0, MAX_ENCONTROS);
	const encontro = encontros[0];
	const doEncontro = onde.grupos.find((g) => g.id === encontro?.groupId);

	const semNome = quem !== null && responsavel.id === null;
	const oQueFalta = semNome
		? responsavel.homonimos.length > 0
			? 'Há mais de uma pessoa com esse nome: escolha quem é.'
			: 'Não encontrei essa pessoa entre as que podem receber.'
		: null;
	const temTitulo = titulo.length >= 3;
	const botao = BOTAO_DA_ACAO.tarefa;
	return {
		texto: temTitulo
			? frases('Preenchi a tarefa.', oQueFalta, `Confira e toque em ${botao}.`)
			: frases(oQueFalta, `Escreva o que precisa ser feito e toque em ${botao}.`),
		acao: {
			tipo: 'tarefa',
			titulo,
			prazo: prazo ? diaDe(prazo.de) : cita ? prazoDoEncontro(p, encontro?.inicio) : null,
			responsavelId: responsavel.id,
			homonimos: responsavel.homonimos,
			encontros: encontros.map((e) => comoProposto(p, e)),
			eventoId: encontro?.id ?? null,
			...onde,
			grupoId: (doEncontro ?? (onde.semGrupo ? null : onde.grupos[0]))?.id ?? null
		}
	};
}
