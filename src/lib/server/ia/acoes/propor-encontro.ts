/** Para quem organiza: um encontro novo na agenda e alguém na escala. */
import { and, asc, eq } from 'drizzle-orm';
import { eventType } from '$server/db/schema';
import { BOTAO_DA_ACAO } from '$shared/acoes-ia';
import { MAX_NOME_LIVRE } from '$shared/categorias';
import { horaDoEncontro } from '$shared/convite';
import { diaDe } from '$shared/financeiro/meses';
import { enumerar, type Pedido } from '../direto/comum';
import {
	aindaAberto,
	comLugar,
	encontros as encontrosDo,
	type Encontro
} from '../direto/encontros';
import { VER_ESCALAS, cuidaDaEscala, funcoesCitadas, type Funcao } from '../direto/servico';
import { palavrasDe } from '../frase';
import { deNoite } from '../horas';
import type { Escalar, EncontroNovo, Quem } from './pedido';
import {
	MAX_ENCONTROS,
	alvos,
	comoProposto,
	frases,
	naoAchei,
	ondePode,
	pode,
	quemPode,
	semAlvo,
	soTexto,
	type Proposta
} from './proposta';

// ---------------------------------------------------------------------------
// Alguém na escala
// ---------------------------------------------------------------------------

/** As que servem no encontro: as do tipo dele primeiro, as gerais e as que o pedido cita. */
const funcoesDe = (e: Encontro, todas: readonly Funcao[], citadas: readonly Funcao[]) => {
	const doTipo = (f: Funcao) => f.tipoEventoId === e.tipoId;
	return todas
		.filter((f) => f.ativo && (doTipo(f) || f.tipoEventoId === null || citadas.includes(f)))
		.sort((a, b) => Number(doTipo(b)) - Number(doTipo(a)));
};

export async function proporEscala(cru: Pedido, pedido: Escalar): Promise<Proposta | null> {
	let quem: Quem | null = pedido.quem;
	let p = cru;
	// "Coloca a dinâmica no PG": o nome que ninguém tem é o de uma função.
	if (quem && !quem.eu && quem.ids.length === 0) {
		const comoFuncao = cru.com({ sobra: [...palavrasDe(quem.nome), ...cru.l.sobra] });
		if ((await funcoesCitadas(cru.com({ sobra: palavrasDe(quem.nome) }))).funcoes.length > 0) {
			[p, quem] = [comoFuncao, null];
		}
	}
	const { funcoes: citadas, todas, usou } = await funcoesCitadas(p);
	// "Me coloca pra cima" e "coloca o pão no forno" não são da escala.
	const conhecido = quem === null || (!quem.eu && quem.ids.length > 0);
	if (!conhecido && citadas.length === 0 && !pedido.naEscala) return null;
	if (!pode(p.actor, 'responsibility.manage')) return soTexto('Montar a escala é com a liderança.');

	const doEncontro = p.com({ sobra: p.l.sobra.filter((w) => !usou.has(w)) });
	const achados = await alvos(doEncontro);
	if (!achados) return naoAchei(doEncontro, true);
	const vem = achados.filter((e) => aindaAberto(p, e));
	if (vem.length === 0) return semAlvo(doEncontro, achados);
	const dela = vem.filter((e) => cuidaDaEscala(p, e));
	if (dela.length === 0) {
		return soTexto(`Você não cuida da escala de ${comLugar(p, vem[0]!)}.`, VER_ESCALAS);
	}
	// "Escala alguém na dinâmica": só há dinâmica em PG.
	const doTipo = (e: Encontro) => citadas.some((f) => f.ativo && f.tipoEventoId === e.tipoId);
	const servem = doEncontro.palavras.length === 0 && dela.some(doTipo) ? dela.filter(doTipo) : dela;
	const encontro = servem[0]!;
	const noEncontro = funcoesDe(encontro, todas, citadas);
	const funcao = noEncontro.find((f) => citadas.includes(f));
	const escolhida = await quemPode(p, quem);
	// Quem a pessoa não pode escolher entra como quem não está no app: só com o nome.
	const nome =
		quem && !quem.eu && escolhida.id === null && escolhida.homonimos.length === 0
			? quem.nome.slice(0, MAX_NOME_LIVRE)
			: '';

	const falta = [
		!funcao && 'a função',
		!nome && !escolhida.id && escolhida.homonimos.length === 0 && 'a pessoa'
	].filter((x): x is string => Boolean(x));
	return {
		texto: frases(
			'Preenchi a escala.',
			escolhida.homonimos.length > 0 && 'Há mais de uma pessoa com esse nome: escolha quem é.',
			falta.length > 0
				? `Escolha ${enumerar(falta)} e toque em ${BOTAO_DA_ACAO.escalar}.`
				: `Confira e toque em ${BOTAO_DA_ACAO.escalar}.`
		),
		acao: {
			tipo: 'escalar',
			encontros: servem.slice(0, MAX_ENCONTROS).map((e) => ({
				...comoProposto(p, e),
				funcoes: funcoesDe(e, todas, citadas).map((f) => ({ id: f.id, nome: p.escrito(f.nome) }))
			})),
			encontroId: encontro.id,
			funcaoId: funcao?.id ?? null,
			pessoaId: escolhida.id,
			homonimos: escolhida.homonimos,
			nome
		}
	};
}

// ---------------------------------------------------------------------------
// Encontro novo
// ---------------------------------------------------------------------------

const PG = 'pg';

export async function proporEncontro(p: Pedido, pedido: EncontroNovo): Promise<Proposta> {
	const onde = await ondePode(p, 'event.manage');
	if (!onde) return soTexto('Marcar encontro é com a liderança.');
	const tipos = await p.banco
		.select({ id: eventType.id, nome: eventType.name, slug: eventType.slug })
		.from(eventType)
		.where(and(eq(eventType.teamId, p.actor.teamId), eq(eventType.active, true)))
		.orderBy(asc(eventType.name));
	// O PG é o mais comum: vem primeiro, como na tela Novo evento.
	tipos.sort((a, b) => Number(b.slug === PG) - Number(a.slug === PG));

	const { titulo, dia, hora, fim, local } = pedido;
	const doTitulo = new Set(palavrasDe(`${pedido.tipo ?? ''} ${titulo}`));
	const tipo =
		tipos.find(
			(t) =>
				(pedido.tipo !== null && [t.slug, ...palavrasDe(t.nome)].includes(pedido.tipo)) ||
				(pedido.tipo === null && palavrasDe(t.nome).every((w) => doTitulo.has(w)))
		) ??
		// "Marca um encontro", sem mais nada: vale o que a tela Novo evento já traz escolhido.
		(tipos.length === 1 || (pedido.tipo === null && titulo === '')
			? tipos.find((t) => t.slug === PG || tipos.length === 1)
			: undefined);
	const grupo = onde.grupos.find((g) => palavrasDe(g.nome).every((w) => doTitulo.has(w)));

	const horaCerta = hora && 'hora' in hora ? hora.hora : null;
	const duvida = hora && 'duvida' in hora ? hora.duvida : null;
	const falta = [!titulo && 'o nome', !dia && 'o dia', !horaCerta && 'a hora'].filter(
		(x): x is string => Boolean(x)
	);
	const passos = [
		falta.length > 0 && `Preencha ${enumerar(falta)}`,
		!tipo && (falta.length > 0 ? 'escolha o tipo' : 'Escolha o tipo'),
		falta.length === 0 && tipo && 'Confira',
		`toque em ${BOTAO_DA_ACAO.encontro}.`
	].filter((x): x is string => Boolean(x));

	return {
		texto: frases(
			'Preenchi o encontro.',
			duvida && `Às ${duvida} da manhã ou da noite?`,
			enumerar(passos)
		),
		acao: {
			tipo: 'encontro',
			titulo,
			tipos: tipos.map(({ id, nome }) => ({ id, nome })),
			tipoId: tipo?.id ?? null,
			dia: dia && diaDe(dia.de),
			hora: horaCerta,
			fim: horaCerta && fim && acaba(horaCerta, fim) ? fim : null,
			local,
			...onde,
			grupoId: (grupo ?? (onde.semGrupo ? null : onde.grupos[0]))?.id ?? null
		},
		aviso: (await jaMarcado(p, pedido, tipo?.id)) ?? undefined
	};
}

/** No mesmo dia, ou na manhã seguinte ao que começa à noite. O resto é engano de quem escreveu. */
const acaba = (hora: string, fim: string) => fim > hora || (deNoite(hora) && fim <= '12:00');

/** Um encontro do mesmo tipo ou na mesma hora, no mesmo dia: pode ser o que ela quer marcar. */
async function jaMarcado(
	p: Pedido,
	{ dia, hora }: EncontroNovo,
	tipoId: string | undefined
): Promise<string | null> {
	if (!dia) return null;
	const doDia = await encontrosDo(p.com({ periodo: dia }), 'periodo');
	const parecidos = doDia.filter(
		(e) =>
			e.tipoId === tipoId ||
			(hora && 'hora' in hora && horaDoEncontro(e.inicio) === escrita(hora.hora))
	);
	if (parecidos.length === 0) return null;
	const nomes = parecidos.map((e) => `${p.escrito(e.titulo)}, às ${horaDoEncontro(e.inicio)}`);
	return `Já está marcado nesse dia: ${enumerar(nomes)}.`;
}

/** "19:30" como `horaDoEncontro` escreve: "19h30"; "19:00", "19h". */
const escrita = (hora: string) => {
	const [h, min] = hora.split(':');
	return `${Number(h)}h${min === '00' ? '' : min}`;
};
