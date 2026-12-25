import { itensNavegacao } from '$lib/navegacao';
import type {
	Ausentes,
	BotaoEscrito,
	BotaoTour,
	Condicao,
	ModuloEscrito,
	ModuloTour,
	PapelTour,
	PassoTour,
	PlataformaTour,
	SoPara,
	TelaEscrita,
	TelaTour,
	Texto
} from './tipos';

/**
 * O papel mais baixo que recebe cada permissão usada no roteiro. Serve só para
 * dizer de quem é o botão ("Só para líderes"); quem decide se ele aparece é a
 * permissão da pessoa. O teste do roteiro confere contra os papéis do sistema.
 */
export const NIVEL_DA_PERMISSAO: Readonly<Record<string, PapelTour>> = {
	'person.view': 'membro',
	'group.view': 'membro',
	'responsibility.view': 'membro',
	'finance.view_own': 'membro',
	'finance.request': 'membro',
	'ai.use_basic': 'membro',
	'hall.view': 'membro',
	'person.create': 'conselheiro',
	'person.update': 'conselheiro',
	'person.invite': 'conselheiro',
	'person.view_sensitive': 'conselheiro',
	'group.assign_member': 'conselheiro',
	'group.update': 'conselheiro',
	'event.manage': 'conselheiro',
	'attendance.record': 'conselheiro',
	'attendance.report': 'conselheiro',
	'responsibility.manage': 'conselheiro',
	'finance.view_group': 'conselheiro',
	'finance.create': 'conselheiro',
	'finance.review': 'conselheiro',
	'announcement.create': 'conselheiro',
	'announcement.send': 'conselheiro',
	'ai.use_analytics': 'conselheiro',
	'hall.manage': 'conselheiro',
	'emblem.manage': 'conselheiro',
	'person.delete': 'lider',
	'group.manage': 'lider',
	'finance.view_all': 'lider',
	'finance.approve': 'lider',
	'finance.reverse': 'lider',
	'ai.use_finance': 'lider',
	'settings.manage': 'lider',
	'rbac.manage': 'lider',
	'account.manage': 'lider',
	'audit.view': 'lider'
};

const ORDEM: readonly PapelTour[] = ['visitante', 'membro', 'conselheiro', 'lider'];

const lista = (v: string | readonly string[] | undefined): readonly string[] =>
	v === undefined ? [] : typeof v === 'string' ? [v] : v;

export type Quem = { permissoes: readonly string[]; plataforma: PlataformaTour };

function vale(c: Condicao, quem: Quem): boolean {
	const tem = (p: string) => quem.permissoes.includes(p);
	if (c.em && c.em !== quem.plataforma) return false;
	const precisa = lista(c.se);
	if (precisa.length > 0 && !precisa.some(tem)) return false;
	return !lista(c.seNao).some(tem);
}

/** O primeiro texto que serve para a pessoa. */
export function escolher(texto: Texto | undefined, quem: Quem): string | undefined {
	if (texto === undefined || typeof texto === 'string') return texto;
	return texto.find((t) => vale(t, quem))?.texto;
}

/** De quem é, pelo papel mais baixo entre as permissões que abrem aquilo. */
function soPara(c: Condicao): SoPara | undefined {
	const niveis = lista(c.se).map((p) => ORDEM.indexOf(NIVEL_DA_PERMISSAO[p] ?? 'visitante'));
	if (niveis.length === 0) return undefined;
	const menor = ORDEM[Math.min(...niveis)];
	return menor === 'conselheiro' || menor === 'lider' ? menor : undefined;
}

function montarBotao(b: BotaoEscrito, numero: number, quem: Quem, tela: TelaEscrita): BotaoTour {
	return {
		id: b.id,
		nome: b.nome,
		faz: escolher(b.faz, quem) ?? '',
		quando: escolher(b.quando, quem),
		rotulos: b.rotulos ?? (b.alvo ? [] : [b.nome]),
		alvo: b.alvo,
		todos: b.todos,
		dentro: b.dentro,
		abre: b.abre,
		parte: Boolean(b.alvo) && !b.rotulos,
		soPara: soPara(b) ?? soPara(tela),
		numero
	};
}

function montarTela(t: TelaEscrita, quem: Quem): TelaTour {
	return {
		id: t.id,
		nome: t.nome,
		resumo: escolher(t.resumo, quem) ?? '',
		rota: t.rota,
		aba: t.aba,
		alvo: t.alvo,
		quando: t.quando,
		gaveta: t.gaveta ?? false,
		botoes: t.botoes.filter((b) => vale(b, quem)).map((b, i) => montarBotao(b, i + 1, quem, t))
	};
}

/** Os módulos que a pessoa abre, na ordem do menu, com o que ela pode em cada um. */
export function montar(
	escritos: readonly ModuloEscrito[],
	permissoes: readonly string[],
	plataforma: PlataformaTour
): ModuloTour[] {
	const quem: Quem = { permissoes, plataforma };
	const doMenu = new Map(itensNavegacao(permissoes).map((i) => [i.href, i]));
	return escritos.flatMap((m): ModuloTour[] => {
		const item = doMenu.get(m.href);
		const cara = m.proprio ?? (item && { titulo: item.rotulo, icone: item.icone, tom: item.tom });
		// Fora do menu da pessoa, fora do tour dela.
		if (!cara || !vale(m, quem)) return [];
		return [
			{
				id: m.id,
				href: m.href,
				...cara,
				serve: escolher(m.serve, quem) ?? '',
				pode: m.pode.flatMap((p) => (typeof p === 'string' ? [p] : vale(p, quem) ? [p.texto] : [])),
				comOutros: escolher(m.comOutros, quem),
				soPara: soPara(m),
				telas: m.telas.filter((t) => vale(t, quem)).map((t) => montarTela(t, quem))
			}
		];
	});
}

/**
 * Os passos em fila: a abertura do módulo, a apresentação de cada tela (quando
 * há mais de uma), um passo por botão e, no fim de tudo, o fechamento. O botão
 * que não está na tela agora sai da fila e vai para um passo só, no fim dela.
 */
export function montarPassos(
	modulos: readonly ModuloTour[],
	ausentes: Ausentes = new Map()
): PassoTour[] {
	type SemConta = Omit<PassoTour, 'posicao' | 'totalDoModulo'>;
	const passos = modulos.flatMap((modulo, indiceModulo) => {
		const dentro: SemConta[] = [
			{
				id: modulo.id,
				tipo: 'modulo',
				titulo: modulo.titulo,
				texto: modulo.serve,
				modulo,
				indiceModulo,
				tela: modulo.telas[0]!
			}
		];
		for (const tela of modulo.telas) {
			const fora = ausentes.get(tela.id);
			const daTela = { modulo, indiceModulo, tela };
			if (modulo.telas.length > 1) {
				dentro.push({
					...daTela,
					id: tela.id,
					tipo: 'tela',
					titulo: tela.nome,
					texto: tela.resumo,
					quando: tela.quando
				});
			}
			for (const botao of tela.botoes) {
				if (fora?.has(botao.id)) continue;
				dentro.push({
					...daTela,
					id: botao.id,
					tipo: 'botao',
					titulo: botao.nome,
					texto: botao.faz,
					quando: botao.quando,
					botao
				});
			}
			const emOutraHora = tela.botoes.filter((b) => fora?.has(b.id));
			if (emOutraHora.length > 0) {
				dentro.push({
					...daTela,
					id: `${tela.id}+`,
					tipo: 'mais',
					titulo: 'Também aparece aqui',
					texto: 'O que não está na tela agora, e quando surge.',
					ausentes: emOutraHora
				});
			}
		}
		return dentro.map((p, i) => ({ ...p, posicao: i + 1, totalDoModulo: dentro.length }));
	});

	const ultimo = passos.at(-1);
	if (!ultimo) return [];
	return [
		...passos,
		{
			id: 'fim',
			tipo: 'fim',
			titulo: 'Fim do tour',
			texto: 'Você passou por tudo o que o seu papel abre.',
			modulo: ultimo.modulo,
			indiceModulo: ultimo.indiceModulo,
			tela: ultimo.tela,
			posicao: 1,
			totalDoModulo: 1
		}
	];
}

/** Todas as permissões citadas no roteiro (para o teste conferir se existem). */
export function permissoesCitadas(escritos: readonly ModuloEscrito[]): string[] {
	const citadas = new Set<string>();
	const juntar = (c: Condicao) => {
		for (const p of [...lista(c.se), ...lista(c.seNao)]) citadas.add(p);
	};
	const doTexto = (t: Texto | undefined) => {
		if (t && typeof t !== 'string') t.forEach(juntar);
	};
	for (const m of escritos) {
		juntar(m);
		doTexto(m.serve);
		doTexto(m.comOutros);
		for (const p of m.pode) if (typeof p !== 'string') juntar(p);
		for (const t of m.telas) {
			juntar(t);
			doTexto(t.resumo);
			for (const b of t.botoes) {
				juntar(b);
				doTexto(b.faz);
				doTexto(b.quando);
			}
		}
	}
	return [...citadas];
}
