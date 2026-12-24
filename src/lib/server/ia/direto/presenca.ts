/** Frequência e quem precisa de atenção. A conta é a da tela Frequência (`presenca/frequencia.ts`). */
import { and, asc, eq, inArray } from 'drizzle-orm';
import { groupMember, person, presence } from '$server/db/schema';
import { can, groupsWhere } from '$server/policy/policy';
import { acompanhar, noAlcance } from '$server/presenca/acompanhamento';
import {
	carregarDados,
	frequenciaDaEquipe,
	frequenciaDaPessoa,
	frequenciaDoSubgrupo,
	indexar,
	type DadosFrequencia
} from '$server/presenca/frequencia';
import type { Sinal } from '$shared/acompanhamento';
import { comMaiuscula } from '$shared/convite';
import {
	contar,
	dentro,
	dia,
	enumerar,
	lista,
	pessoasCitadas,
	type Citada,
	type Parte,
	type Pedido
} from './comum';
import {
	abrir,
	comLugar,
	daPagina,
	encontrosPedidos,
	semEncontro,
	type Encontro
} from './encontros';

const DIA_MS = 86_400_000;
const PERFIL = { rotulo: 'Ver meu perfil', href: '/perfil' };
const FREQUENCIA = { rotulo: 'Ver frequência', href: '/frequencia' };

/** O período perguntado até agora, ou os últimos 90 dias, como o Início e o Perfil. */
function janela(p: Pedido): { de: Date; ate: Date; rotulo: string } {
	return (
		p.l.periodo ?? {
			de: new Date(p.agora.getTime() - 90 * DIA_MS),
			ate: p.agora,
			rotulo: 'nos últimos 90 dias'
		}
	);
}

const vePorRelatorio = ({ actor }: Pedido, groupId: string | null) =>
	can(actor, 'attendance.report', { groupId });

export async function frequencia(p: Pedido): Promise<Parte | null> {
	const { actor, l } = p;
	const propria = can(actor, 'attendance.view', { personId: actor.personId });
	const global = can(actor, 'attendance.report');
	const grupos = groupsWhere(actor, 'attendance.report');
	if (!propria && !global && grupos.length === 0) return semAcesso(p, 'a frequência');

	const aberto = daPagina(p.com({ passado: true }), l.tipos);
	if (aberto && aberto.inicio > p.agora) {
		return {
			texto: `${comLugar(p, aberto)} ainda não aconteceu.`,
			atalhos: [abrir(p, aberto)],
			usou: p.palavras
		};
	}
	if (l.minhas) {
		if (l.sobra.length > 0) return null;
		if (aberto && propria) return daChamadaDele(p, aberto, actor.personId);
		if (l.tipos.length > 0) return null;
		return propria ? daPessoa(p, { id: actor.personId, nome: '' }) : semAcesso(p, 'a frequência');
	}

	const doEncontro = l.quem || l.quantos || l.um || l.ultimo || p.palavras.length > 0;
	if (doEncontro) {
		const pessoas = await pessoasCitadas(p, l.sobra);
		if (pessoas.length === 1 && l.tipos.length === 0) return deOutraPessoa(p, pessoas[0]!);
		const alvo = await chamadaPedida(pessoas.length > 0 ? p.com({ sobra: [] }) : p);
		if (alvo) return daChamada(p, alvo, pessoas);
		if (l.sobra.length > 0) return null;
		if (!global && grupos.length === 0) return soParaQuemAcompanha(p);
		if (l.tipos.length > 0) return semEncontro(p.com({ passado: true }));
		return { texto: `Nenhum encontro com chamada ${l.periodo?.rotulo ?? 'até aqui'}.` };
	}
	if (global || grupos.length > 0) return daEquipe(p, global ? null : grupos);
	return propria ? daPessoa(p, { id: actor.personId, nome: '' }) : null;
}

const soParaQuemAcompanha = (p: Pedido): Parte => ({
	texto: 'Quem veio e quem faltou só aparece para quem acompanha a frequência.',
	semPermissao: true,
	usou: p.palavras
});

const semAcesso = (p: Pedido, oque: string): Parte => ({
	texto: `Você não tem permissão para ver ${oque}.`,
	semPermissao: true,
	usou: p.l.tipos
});

async function daPessoa(p: Pedido, quem: Citada): Promise<Parte> {
	const { actor, l } = p;
	const periodo = janela(p);
	const dados = await carregarDados(p.banco, actor.teamId, periodo);
	const { pg, outrosEventos } = frequenciaDaPessoa(quem.id, dados);
	const eu = quem.id === actor.personId;
	const quando = comMaiuscula(periodo.rotulo);
	const nome = eu ? 'você' : p.nomeDe(quem.id, quem.nome);
	const faltou = pg.esperados - pg.presencas;
	const de = contar(pg.esperados, 'encontro com chamada', 'encontros com chamada');

	const linhas: string[] = [];
	if (pg.esperados === 0) linhas.push(`${quando} não houve chamada que conte para ${nome}.`);
	else if (l.faltas && faltou === 0) {
		linhas.push(`${quando} ${nome} não faltou: veio ${pg.esperados === 1 ? 'ao' : 'aos'} ${de}.`);
	} else if (l.faltas) {
		linhas.push(`${quando} ${nome} faltou a ${faltou} de ${de}.`);
	} else linhas.push(`${quando} ${nome} veio a ${pg.presencas} de ${de} (${pg.taxa}%).`);
	if (outrosEventos.length > 0 && !l.faltas) {
		linhas.push(
			`Também esteve em outros encontros: ${enumerar(outrosEventos.map((o) => `${p.escrito(o.tipo)} (${o.presencas})`))}.`
		);
	}
	return { texto: linhas.join('\n'), atalhos: [eu ? PERFIL : FREQUENCIA], usou: p.palavras };
}

async function deOutraPessoa(p: Pedido, quem: Citada): Promise<Parte> {
	const [vinculo] = await p.banco
		.select({ groupId: groupMember.groupId })
		.from(groupMember)
		.where(eq(groupMember.personId, quem.id))
		.limit(1);
	if (quem.id !== p.actor.personId && !vePorRelatorio(p, vinculo?.groupId ?? null)) {
		return { ...semAcesso(p, 'a frequência de outras pessoas'), usou: p.palavras };
	}
	return daPessoa(p, quem);
}

/** O encontro que já aconteceu de que a pergunta fala. */
async function chamadaPedida(p: Pedido): Promise<Encontro | null> {
	// Sem período, "quem veio no PG?" é o último que já teve chamada.
	const passados = await encontrosPedidos(p.com({ passado: true }));
	if (!passados || passados.length === 0) return null;
	const ordenados = [...passados]
		.filter((e) => e.inicio <= p.agora)
		.sort((a, b) => +b.inicio - +a.inicio);
	if (ordenados.length === 0) return null;
	const comChamada = new Set(
		(
			await p.banco
				.selectDistinct({ id: presence.eventId })
				.from(presence)
				.where(
					inArray(
						presence.eventId,
						ordenados.map((e) => e.id)
					)
				)
		).map((x) => x.id)
	);
	return ordenados.find((e) => comChamada.has(e.id)) ?? ordenados[0]!;
}

/** "Eu vim neste encontro?" */
async function daChamadaDele(p: Pedido, e: Encontro, personId: string): Promise<Parte> {
	const [r] = await p.banco
		.select({ status: presence.status })
		.from(presence)
		.where(and(eq(presence.eventId, e.id), eq(presence.personId, personId)));
	const dito = !r ? 'você não está na chamada' : veio(r) ? 'você veio' : 'você faltou';
	return { texto: `${comLugar(p, e)}: ${dito}.`, atalhos: [abrir(p, e)], usou: p.palavras };
}

async function daChamada(p: Pedido, e: Encontro, pessoas: readonly Citada[]): Promise<Parte> {
	const { l, actor } = p;
	const atalhos = [abrir(p, e)];
	if (!vePorRelatorio(p, e.groupId)) return soParaQuemAcompanha(p);
	const registros = await p.banco
		.select({ id: person.id, nome: person.fullName, status: presence.status })
		.from(presence)
		.innerJoin(person, eq(person.id, presence.personId))
		.where(eq(presence.eventId, e.id))
		.orderBy(asc(person.fullName));
	const onde = comLugar(p, e);
	const pronta = (texto: string): Parte => ({ texto, atalhos, usou: p.palavras });
	if (registros.length === 0) return pronta(`${onde} não teve chamada.`);

	// "O Fulano veio no último PG?"
	if (pessoas.length > 0) {
		const linhas = pessoas.map(({ id, nome }) => {
			const r = registros.find((x) => x.id === id);
			const dito = !r ? 'não está na chamada' : veio(r) ? 'veio' : 'faltou';
			return `${comMaiuscula(p.nomeDe(id, nome))} ${dito}.`;
		});
		return pronta([onde, ...linhas].join('\n'));
	}

	const vieram = registros.filter(veio);
	const soQuantos = l.quantos && !l.quem;
	if (!l.faltas && !soQuantos) return pronta(descrever(p, vieram, onde, 'veio', 'vieram'));

	const dados = await carregarDados(p.banco, actor.teamId, { de: e.inicio, ate: e.inicio });
	const so: DadosFrequencia = { ...dados, eventos: dados.eventos.filter((x) => x.id === e.id) };
	const r = e.groupId ? frequenciaDoSubgrupo(e.groupId, so) : frequenciaDaEquipe(so);
	const faltaram = r.pessoas.filter((x) => x.presencas === 0);
	if (!soQuantos) return pronta(descrever(p, faltaram, onde, 'faltou', 'faltaram'));
	return pronta(
		`${onde}: ${contar(vieram.length, 'pessoa veio', 'pessoas vieram')} e ${contar(faltaram.length, 'faltou', 'faltaram')}.`
	);
}

const veio = (r: { status: string }) => r.status === 'present' || r.status === 'late';

function descrever(
	p: Pedido,
	pessoas: readonly { id: string; nome: string }[],
	onde: string,
	um: string,
	varios: string
): string {
	if (pessoas.length === 0) return `${onde}: ninguém ${um}.`;
	const total = contar(pessoas.length, `pessoa ${um}`, `pessoas ${varios}`);
	const nomes = enumerar(pessoas.map((x) => p.nomeDe(x.id, x.nome)));
	return `${onde}: ${total}.\n${comMaiuscula(nomes)}.`;
}

/** O resumo da tela Frequência: os PGs da equipe, ou os encontros dos subgrupos de quem cuida. */
async function daEquipe(p: Pedido, grupos: readonly string[] | null): Promise<Parte> {
	const periodo = janela(p);
	const dados = await carregarDados(p.banco, p.actor.teamId, periodo);
	const indice = indexar(dados);
	const resumos = grupos
		? grupos.map((g) => ({
				nome: 'Encontros do seu subgrupo',
				r: frequenciaDoSubgrupo(g, dados, indice)
			}))
		: [{ nome: 'PGs', r: frequenciaDaEquipe(dados, indice, { tipoSlug: 'pg' }) }];

	const linhas = resumos.map(({ nome, r }) => {
		if (r.chamadas === 0) return `${nome} ${periodo.rotulo}: nenhuma chamada.`;
		const media = String(r.presencaMedia).replace('.', ',');
		const taxa = r.taxaPresenca === null ? '' : `, ${r.taxaPresenca}% dos membros`;
		return `${nome} ${periodo.rotulo}: ${r.chamadas} com chamada, média de ${media} presentes${taxa}.`;
	});
	const recentes = dados.eventos
		.filter((e) =>
			grupos
				? e.groupId !== null && grupos.includes(e.groupId)
				: e.groupId === null && e.tipoSlug === 'pg'
		)
		.filter((e) => indice.chamadaFeita(e.id) && dentro(e.inicio, periodo))
		.slice(-4)
		.reverse()
		.map(
			(e) =>
				`${dia(e.inicio, p.agora)}: ${contar(indice.presentesNoEvento(e.id).length, 'pessoa', 'pessoas')} em ${p.escrito(e.titulo)}`
		);
	return {
		texto: [
			linhas.join('\n'),
			...(recentes.length > 0 ? [lista('Os últimos:', recentes)] : [])
		].join('\n'),
		atalhos: [FREQUENCIA],
		usou: p.palavras
	};
}

// ---------------------------------------------------------------------------
// Quem precisa de atenção
// ---------------------------------------------------------------------------

const SINAL: Record<Sinal, string> = {
	visitante_pronto: 'visitante frequente (3+ vezes)',
	afastamento: 'sem presença em 60 dias'
};

export async function atencao(p: Pedido): Promise<Parte | null> {
	const global = can(p.actor, 'ai.use_analytics');
	if (!global && groupsWhere(p.actor, 'ai.use_analytics').length === 0) {
		return semAcesso(p, 'quem precisa de atenção');
	}
	const pronta = (texto: string): Parte => ({ texto, atalhos: [FREQUENCIA] });
	const equipe = await acompanhar(p.banco, p.actor.teamId, p.agora);
	const pessoas = noAlcance(p.actor, 'ai.use_analytics', equipe);
	if (pessoas.length > 0 && pessoas.every((x) => x.chamadas + x.vezes === 0)) {
		return pronta('Sem chamada nos últimos 60 dias, não dá para saber quem sumiu.');
	}
	const procurar = pessoas.filter((x) => x.sinal);
	if (procurar.length === 0) {
		const ninguem = `Ninguém${global ? '' : ' dos seus subgrupos'} com sinal de atenção nos últimos 60 dias.`;
		const cedo = pessoas.filter((x) => x.cedo).length;
		return pronta(
			cedo === 0
				? ninguem
				: `${ninguem} Ainda não dá para avaliar ${contar(cedo, 'pessoa', 'pessoas')}: cadastro recente ou menos de 3 encontros com chamada.`
		);
	}
	return pronta(
		lista(
			`Vale procurar${global ? '' : ' nos seus subgrupos'}:`,
			procurar.map((x) => `${p.nomeDe(x.id, x.nome)}: ${SINAL[x.sinal!]}`),
			15
		)
	);
}
