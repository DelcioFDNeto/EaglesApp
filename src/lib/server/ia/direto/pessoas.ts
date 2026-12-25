/** Quantas pessoas há e quem faz aniversário. */
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { Database } from '$server/db';
import { groupMember, person, personProfile } from '$server/db/schema';
import { naoEhMaster } from '$server/lideranca/regras';
import { carregarPessoasAtivasDaEquipe } from '$server/pessoas/ativas';
import { listarEstagios } from '$server/pessoas/jornada';
import { nascimentoQueVale } from '$server/pessoas/nascimento';
import { can, groupsWhere, type Actor } from '$server/policy/policy';
import { diaDoEncontro } from '$shared/convite';
import { limitesDoMes, mesDe } from '$shared/financeiro/meses';
import { palavrasDe } from '../frase';
import { inicioDoDia, numeroDoDia } from '../periodos';
import { contar, enumerar, lista, pessoasCitadas, type Parte, type Pedido } from './comum';

const VER_PESSOAS = { rotulo: 'Ver pessoas', href: '/pessoas' };
const VER_ANIVERSARIANTES = { rotulo: 'Ver aniversariantes', href: '/aniversariantes' };

/** "Membros" também é jeito de dizer todo mundo; conselheiro e líder são papel, não estágio. */
const NAO_SAO_ESTAGIO = new Set(['conselheiro', 'lider']);

/** As pessoas que o ator vê na tela Pessoas; `null` quando ela não abre para ele. */
async function naTelaPessoas(banco: Database, actor: Actor) {
	const global = can(actor, 'person.view');
	const grupos = groupsWhere(actor, 'person.view');
	if (!global && grupos.length === 0) return null;

	const linhas = await banco
		.select({
			id: person.id,
			nome: person.fullName,
			status: personProfile.status,
			groupId: groupMember.groupId
		})
		.from(person)
		.leftJoin(personProfile, eq(personProfile.personId, person.id))
		.leftJoin(groupMember, eq(groupMember.personId, person.id))
		.where(and(eq(person.teamId, actor.teamId), isNull(person.deletedAt), naoEhMaster(person.id)));

	return global ? linhas : linhas.filter((l) => l.groupId !== null && grupos.includes(l.groupId));
}

export async function pessoas(p: Pedido): Promise<Parte | null> {
	const { l, actor } = p;
	// O número é o de agora: "quantos entraram em maio?" é outra pergunta.
	if (l.periodo || p.palavras.length > 0 || l.estagios.some((e) => NAO_SAO_ESTAGIO.has(e))) {
		return null;
	}
	const alcance = await naTelaPessoas(p.banco, actor);
	if (!alcance) {
		return { texto: 'Você não tem permissão para ver a lista de pessoas.', semPermissao: true };
	}
	const estagios = await listarEstagios(p.banco, actor.teamId);
	const doEstagio = new Map<string, typeof alcance>();
	for (const x of alcance) {
		const chave = x.status ?? 'visitante';
		doEstagio.set(chave, [...(doEstagio.get(chave) ?? []), x]);
	}
	const ordem = [
		...estagios.map((e) => ({ chave: e.key, rotulo: e.label })),
		...[...doEstagio.keys()]
			.filter((k) => !estagios.some((e) => e.key === k))
			.map((k) => ({ chave: k, rotulo: k }))
	];
	const citados = l.estagios.filter((e) => e !== 'integrante');
	const pedidos = ordem.filter(
		({ rotulo }) => citados.length === 0 || citados.some((c) => palavrasDe(rotulo).includes(c))
	);
	if (pedidos.length === 0) return null;

	const comGente = pedidos.filter((e) => citados.length > 0 || doEstagio.has(e.chave));
	const de = (chave: string) => doEstagio.get(chave) ?? [];
	const atalhos = [VER_PESSOAS];
	const onde = can(actor, 'person.view') ? '' : ' nos seus subgrupos';
	if (citados.length > 0 && !l.quantos) {
		return {
			texto: comGente
				.map(({ chave, rotulo }) => {
					const adultos = de(chave).filter((x) => !p.ehMenor(x.id));
					const menores = de(chave).length - adultos.length;
					const nomes = enumerar(adultos.map((x) => p.nomeDe(x.id, x.nome)));
					const resto =
						menores > 0
							? ` Mais ${contar(menores, 'menor', 'menores')} de idade, na tela Pessoas.`
							: '';
					return de(chave).length === 0
						? `${p.escrito(rotulo)}${onde}: ninguém.`
						: `${p.escrito(rotulo)}${onde} (${de(chave).length})${nomes ? `: ${nomes}` : ''}.${resto}`;
				})
				.join('\n'),
			atalhos
		};
	}
	if (citados.length > 0) {
		return {
			texto: comGente
				.map(
					(e) =>
						`${p.escrito(e.rotulo)}: ${contar(de(e.chave).length, 'pessoa', 'pessoas')}${onde}.`
				)
				.join('\n'),
			atalhos
		};
	}
	return {
		texto: lista(
			`São ${contar(alcance.length, 'pessoa', 'pessoas')}${onde}:`,
			comGente.map((e) => `${p.escrito(e.rotulo)}: ${de(e.chave).length}`)
		),
		atalhos
	};
}

// ---------------------------------------------------------------------------
// Aniversários
// ---------------------------------------------------------------------------

/** `data`: "27/12, domingo", ou só "29/02" no ano que não tem esse dia. */
type Aniversario = { id: string; nome: string; dia: number; data: string };

/** O próximo aniversário de cada pessoa ativa, contado a partir de `desde`. */
async function aniversariosDesde(p: Pedido, desde: number): Promise<Aniversario[]> {
	const { todosIds } = await carregarPessoasAtivasDaEquipe(p.banco, p.actor.teamId);
	if (todosIds.length === 0) return [];
	const linhas = await p.banco
		.select({
			id: person.id,
			nome: person.fullName,
			nascimento: nascimentoQueVale
		})
		.from(person)
		.leftJoin(personProfile, eq(personProfile.personId, person.id))
		.where(inArray(person.id, todosIds));
	const ano = new Date(desde * 86_400_000).getUTCFullYear();
	return linhas
		.flatMap((x) => {
			const m = /^\d{4}-(\d{2})-(\d{2})/.exec(x.nascimento ?? '');
			if (!m) return [];
			const [mes, doMes] = [Number(m[1]), Number(m[2])];
			// Como na tela, 29/02 é sempre de fevereiro: em ano comum, conta no último dia dele.
			const em = (a: number) =>
				Math.min(Date.UTC(a, mes - 1, doMes), Date.UTC(a, mes, 0)) / 86_400_000;
			const dia = em(ano) >= desde ? em(ano) : em(ano + 1);
			const [semana, noAno] = diaDoEncontro(inicioDoDia(dia)).split(', ');
			const data = `${m[2]}/${m[1]}`;
			return [{ id: x.id, nome: x.nome, dia, data: data === noAno ? `${data}, ${semana}` : data }];
		})
		.sort((a, b) => a.dia - b.dia || a.nome.localeCompare(b.nome, 'pt-BR'));
}

export async function aniversarios(p: Pedido): Promise<Parte | null> {
	const { l, actor, agora } = p;
	const pode =
		can(actor, 'person.view', { personId: actor.personId }) ||
		groupsWhere(actor, 'person.view').length > 0;
	if (!pode) {
		return {
			texto: 'Você não tem permissão para ver os aniversariantes.',
			semPermissao: true
		};
	}
	const hoje = numeroDoDia(agora);
	const atalhos = [VER_ANIVERSARIANTES];

	if (p.palavras.length > 0 || l.minhas) {
		const ids = new Set(
			l.minhas ? [actor.personId] : (await pessoasCitadas(p, p.palavras)).map((x) => x.id)
		);
		if (ids.size === 0) return null;
		const deles = (await aniversariosDesde(p, hoje)).filter((a) => ids.has(a.id));
		if (deles.length === 0)
			return { texto: 'A data de aniversário não está no cadastro.', usou: p.palavras };
		return {
			texto: deles
				.map((a) =>
					a.id === actor.personId
						? `Seu aniversário é em ${a.data}.`
						: `${p.nomeDe(a.id, a.nome)} faz aniversário em ${a.data}.`
				)
				.join('\n'),
			atalhos,
			usou: p.palavras
		};
	}

	if ((l.proximo || l.um) && !l.periodo) {
		const [primeiro, ...resto] = await aniversariosDesde(p, hoje);
		if (!primeiro) return { texto: 'Nenhuma data de aniversário no cadastro.', atalhos };
		const { data } = primeiro;
		const doDia = [primeiro, ...resto.filter((a) => a.data === data)];
		const adultos = doDia.filter((a) => !p.ehMenor(a.id));
		if (adultos.length === 0) {
			return {
				texto: `O próximo aniversário é em ${data}. Veja de quem na tela Aniversariantes.`,
				atalhos
			};
		}
		const soMeu = adultos.length === 1 && adultos[0]!.id === actor.personId;
		const deQuem = soMeu ? 'o seu' : `de ${enumerar(adultos.map((a) => p.nomeDe(a.id, a.nome)))}`;
		return { texto: `O próximo aniversário é ${deQuem}: ${data}.`, atalhos };
	}

	const { inicio, fim } = limitesDoMes(mesDe(agora));
	const periodo = l.periodo ?? { de: inicio, ate: fim, rotulo: 'neste mês' };
	const [de, ate] = [numeroDoDia(periodo.de), numeroDoDia(periodo.ate)];
	const noPeriodo = (await aniversariosDesde(p, de)).filter((a) => a.dia < ate);
	const adultos = noPeriodo.filter((a) => !p.ehMenor(a.id));
	const menores = noPeriodo.length - adultos.length;
	if (noPeriodo.length === 0) {
		return { texto: `Ninguém faz aniversário ${periodo.rotulo}.`, atalhos };
	}
	const resto = menores > 0 ? `\nE mais ${menores}, na tela Aniversariantes.` : '';
	if (adultos.length === 0) {
		return {
			texto: `${contar(menores, 'pessoa faz', 'pessoas fazem')} aniversário ${periodo.rotulo}. Veja na tela Aniversariantes.`,
			atalhos
		};
	}
	return {
		texto: `${lista(
			`Aniversariantes ${periodo.rotulo}:`,
			adultos.map((a) => `${a.data}: ${p.nomeDe(a.id, a.nome)}`),
			20
		)}${resto}`,
		atalhos
	};
}
