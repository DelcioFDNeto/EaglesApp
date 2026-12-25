/** O que as telas de quem cuida dos emblemas resolvem sem a API. */
import {
	REGRAS,
	comoSeGanha,
	metaDaRegra,
	type EmblemaDaEquipe,
	type Regra
} from '$shared/emblemas';
import { emblemaEntrada, type EmblemaEntrada } from '$shared/emblemas-esquemas';

/** O formulário como está na tela. */
export type Rascunho = {
	nome: string;
	descricao: string;
	simbolo: string;
	forma: string;
	cor: string;
	/** Nula: quem entrega é a liderança. */
	regra: Regra | null;
	/** Como a pessoa digitou. */
	meta: string;
};
export type ErrosDoRascunho = Partial<Record<keyof Rascunho, string>>;

export const emBranco = (): Rascunho => ({
	nome: '',
	descricao: '',
	simbolo: 'estrela',
	forma: 'redondo',
	cor: 'vermelho',
	regra: null,
	meta: '1'
});

export const rascunhoDe = (e: EmblemaDaEquipe): Rascunho => ({
	nome: e.nome,
	descricao: e.descricao,
	simbolo: e.simbolo,
	forma: e.forma,
	cor: e.cor,
	regra: e.regra,
	meta: String(e.meta ?? 1)
});

/** Vazio não vira zero. */
const numero = (texto: string) => (texto.trim() ? Number(texto) : Number.NaN);

/** Troca a regra ou o número. A frase vai junto, enquanto ninguém escreveu outra. */
export function comRegra(
	antes: Rascunho,
	mudanca: Partial<Pick<Rascunho, 'regra' | 'meta'>>
): Rascunho {
	const agora = { ...antes, ...mudanca };
	const daRegra = Object.keys(REGRAS).some((regra) => ehDaRegra(antes.descricao, regra as Regra));
	if (antes.descricao.trim() && !daRegra) return agora;
	if (!agora.regra) return { ...agora, descricao: '' };
	const meta = metaDaRegra(agora.regra, numero(agora.meta));
	const pelaMetade = meta !== null && !(Number.isInteger(meta) && meta >= 1);
	return pelaMetade ? agora : { ...agora, descricao: comoSeGanha(agora.regra, meta ?? 1) };
}

/** Com qualquer número: a pessoa pode ter apagado o dela para digitar outro. */
function ehDaRegra(frase: string, regra: Regra): boolean {
	const meta = Number(/\d+/.exec(frase)?.[0] ?? 1);
	return frase === comoSeGanha(regra, meta);
}

/** O que vai para a API, ou o que falta em cada campo. */
export function conferirRascunho(
	rascunho: Rascunho,
	ativo: boolean
): { dados: EmblemaEntrada } | { erros: ErrosDoRascunho } {
	const meta = metaDaRegra(rascunho.regra, numero(rascunho.meta));
	const lido = emblemaEntrada.safeParse({ ...rascunho, meta, ativo });
	if (lido.success) return { dados: lido.data };
	const erros: ErrosDoRascunho = {};
	for (const { path, message } of lido.error.issues) {
		erros[path[0] as keyof Rascunho] ??= message;
	}
	return { erros };
}

export function emGrupos(
	emblemas: EmblemaDaEquipe[]
): Array<{ titulo: string; emblemas: EmblemaDaEquipe[] }> {
	return [
		{ titulo: 'O app entrega sozinho', emblemas: emblemas.filter((e) => e.ativo && e.regra) },
		{ titulo: 'A liderança entrega', emblemas: emblemas.filter((e) => e.ativo && !e.regra) },
		{ titulo: 'Parados', emblemas: emblemas.filter((e) => !e.ativo) }
	].filter((grupo) => grupo.emblemas.length > 0);
}

const semAcento = (texto: string) =>
	texto
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLocaleLowerCase('pt-BR')
		.trim();

/** Quem pode receber. Na busca, os já escolhidos continuam à vista. */
export function paraReceber<P extends { id: string; nome: string }>(
	pessoas: P[],
	{
		jaTem = [],
		busca = '',
		escolhidas = []
	}: { jaTem?: string[]; busca?: string; escolhidas?: string[] }
): P[] {
	const procurado = semAcento(busca);
	return pessoas.filter(
		(p) =>
			!jaTem.includes(p.id) && (escolhidas.includes(p.id) || semAcento(p.nome).includes(procurado))
	);
}

export const quantasPessoas = (n: number): string =>
	n === 0 ? 'Ninguém ainda' : n === 1 ? '1 pessoa' : `${n} pessoas`;

/** `novas`: quem ganhou agora. Quem já tinha não conta. */
export const entregueA = (emblema: string, novas: number): string =>
	novas === 0
		? 'Quem você escolheu já tinha este emblema.'
		: `${emblema} entregue a ${quantasPessoas(novas)}.`;

export function quemEntrega({ regra, meta }: EmblemaDaEquipe): string {
	if (!regra) return 'Quem entrega é a liderança.';
	const { rotulo } = REGRAS[regra];
	return `O app entrega sozinho. ${rotulo}${meta === null ? '' : `: ${meta} ou mais`}.`;
}
