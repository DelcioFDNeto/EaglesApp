/**
 * Feriados e pontos facultativos: as datas do calendário do app, que não dependem de permissão. O
 * que ele não tem, como o feriado da cidade, a resposta diz: "não é feriado" sem isso seria falso.
 */
import { comMaiuscula } from '$shared/convite';
import { PRIMEIRO_ANO, PRIMEIRO_ANO_COM_FACULTATIVOS, type Feriado } from '$shared/feriados';
import { datasDoNome, datasDosAnos, vezDoNome, type Data } from '../feriados-citados';
import { palavrasDe } from '../frase';
import { diaEmTexto, ehUmDia, numeroDoDia, type Periodo } from '../periodos';
import { contar, dia, diasAte, enumerar, lista, quando, type Parte, type Pedido } from './comum';
import { abrir, comPalavras, encontros, podeVerEncontros } from './encontros';

type Tipo = Feriado['tipo'];

const COMO_SE_CHAMA: Record<Tipo, string> = {
	nacional: 'feriado nacional',
	facultativo: 'ponto facultativo'
};
const SO_FEDERAIS =
	'O calendário do app tem os feriados nacionais e os pontos facultativos do governo federal. Os do estado e da cidade, não.';
const SEM_OS_DO_LUGAR = 'Os feriados do estado e da cidade não estão no app.';
const FORA_DO_APP = `Essa data não está no app: ele tem os feriados desde ${PRIMEIRO_ANO} e os pontos facultativos desde ${PRIMEIRO_ANO_COM_FACULTATIVOS}.`;
const SEM_FACULTATIVOS = `Os pontos facultativos estão no app desde ${PRIMEIRO_ANO_COM_FACULTATIVOS}.`;

const emData = (texto: string) => new Date(`${texto}T12:00:00-03:00`);
const hojeEm = ({ agora }: Pedido) => diaEmTexto(numeroDoDia(agora));
const anoDe = (texto: string) => Number(texto.slice(0, 4));

/** "hoje, sexta-feira, 25/12", "amanhã, …" ou "segunda-feira, 08/02/2027". */
function quandoCai({ agora }: Pedido, texto: string): string {
	const dias = diasAte(emData(texto), agora);
	return `${dias === 0 ? 'hoje, ' : dias === 1 ? 'amanhã, ' : ''}${dia(emData(texto), agora)}`;
}
function faltam({ agora }: Pedido, texto: string): string {
	const dias = diasAte(emData(texto), agora);
	return dias > 1 ? ` Faltam ${dias} dias.` : '';
}
const linhas = (p: Pedido, datas: readonly Data[]) =>
	datas.map((d) => `${quandoCai(p, d.dia)}: ${d.texto}`);

/** O calendário aberto no dia. */
const verNoCalendario = (p: Pedido, texto: string) =>
	podeVerEncontros(p) ? [{ rotulo: 'Ver no calendário', href: `/eventos?dia=${texto}` }] : [];

export async function feriados(p: Pedido): Promise<Parte | null> {
	const { feriados: citados, periodo, um } = p.l;
	if (citados.includes('local')) return { texto: SO_FEDERAIS };
	const nomes = citados.filter((c) => c !== COMO_SE_CHAMA.facultativo);
	if (nomes.length > 0) return pelosNomes(p, nomes);
	const tipo = citados.length > 0 ? 'facultativo' : undefined;
	if (periodo) return noPeriodo(p, periodo, tipo);
	return um ? umSo(p, tipo ?? 'nacional') : emLista(p, tipo);
}

/** O próximo de um tipo, depois de hoje. */
function oProximo(p: Pedido, tipo: Tipo) {
	const hoje = hojeEm(p);
	const doTipo = datasDosAnos(anoDe(hoje), anoDe(hoje) + 1, tipo);
	const deHoje = doTipo.find((d) => d.dia === hoje);
	const proximo = doTipo.find((d) => d.dia > hoje)!;
	const dito = (d: Data) => (tipo === 'nacional' ? d.nome : d.texto);
	const comeco = deHoje
		? `Hoje é ${COMO_SE_CHAMA[tipo]}: ${dito(deHoje)}. O próximo é`
		: `O próximo ${COMO_SE_CHAMA[tipo]} é`;
	const texto = `${comeco} ${quandoCai(p, proximo.dia)}: ${dito(proximo)}.${faltam(p, proximo.dia)}`;
	return { texto, dia: proximo.dia };
}

function umSo(p: Pedido, tipo: Tipo): Parte {
	const hoje = hojeEm(p);
	const ano = anoDe(hoje);
	if (p.l.passado) {
		const ultimo = datasDosAnos(ano - 1, ano, tipo).findLast((d) => d.dia < hoje)!;
		return {
			texto: `O último ${COMO_SE_CHAMA[tipo]} foi ${quandoCai(p, ultimo.dia)}: ${ultimo.nome}.`,
			atalhos: verNoCalendario(p, ultimo.dia)
		};
	}
	const proximo = oProximo(p, tipo);
	// No Carnaval ninguém trabalha, e ele não é feriado nacional: vem dito também.
	const antes =
		tipo === 'nacional'
			? datasDosAnos(ano, ano + 1, 'facultativo').filter(
					(d) => d.dia >= hoje && d.dia < proximo.dia
				)
			: [];
	return {
		texto: [
			proximo.texto,
			...(antes.length > 0 ? [lista('Antes dele:', linhas(p, antes))] : [])
		].join('\n'),
		atalhos: verNoCalendario(p, proximo.dia)
	};
}

function emLista(p: Pedido, tipo: Tipo | undefined): Parte {
	const hoje = hojeEm(p);
	const ano = anoDe(hoje);
	const { passado } = p.l;
	const datas = passado
		? datasDosAnos(ano - 1, ano, tipo).filter((d) => d.dia < hoje)
		: datasDosAnos(ano, ano + 1, tipo).filter((d) => d.dia >= hoje);
	if (passado) datas.reverse();
	const quais = tipo ? 'pontos facultativos' : 'feriados';
	return {
		texto: lista(`${passado ? 'Últimos' : 'Próximos'} ${quais}:`, linhas(p, datas)),
		atalhos: verNoCalendario(p, datas[0]!.dia)
	};
}

function noPeriodo(p: Pedido, periodo: Periodo, tipo: Tipo | undefined): Parte {
	const de = diaEmTexto(numeroDoDia(periodo.de));
	const ate = diaEmTexto(numeroDoDia(periodo.ate) - 1);
	if (anoDe(ate) < PRIMEIRO_ANO) return { texto: FORA_DO_APP };
	const temFacultativos = anoDe(ate) >= PRIMEIRO_ANO_COM_FACULTATIVOS;
	if (tipo === 'facultativo' && !temFacultativos) return { texto: FORA_DO_APP };
	const notas = temFacultativos ? [] : [SEM_FACULTATIVOS];
	const datas = datasDosAnos(anoDe(de), anoDe(ate), tipo).filter(
		(d) => d.dia >= de && d.dia <= ate
	);

	if (datas.length === 0) {
		const nome = tipo
			? COMO_SE_CHAMA[tipo]
			: `feriado nacional${temFacultativos ? ' nem ponto facultativo' : ''}`;
		const nada = ehUmDia(periodo)
			? `${comMaiuscula(quandoCai(p, de))}, não ${p.l.passado ? 'foi' : 'é'} ${nome}.`
			: `Nenhum ${nome} ${periodo.rotulo}.`;
		const proximo = oProximo(p, tipo ?? 'nacional');
		return {
			texto: [`${nada} ${proximo.texto}`, ...notas, SEM_OS_DO_LUGAR].join('\n'),
			atalhos: verNoCalendario(p, proximo.dia)
		};
	}

	const atalhos = verNoCalendario(p, datas[0]!.dia);
	if (ehUmDia(periodo)) {
		return {
			texto: `${comMaiuscula(quandoCai(p, de))}: ${datas.map((d) => d.texto).join('; ')}.`,
			atalhos
		};
	}
	const quantos = (t: Tipo) => datas.filter((d) => d.tipo === t).length;
	const contagem = [
		[quantos('nacional'), 'feriado nacional', 'feriados nacionais'] as const,
		[quantos('facultativo'), 'ponto facultativo', 'pontos facultativos'] as const
	].flatMap(([n, singular, plural]) => (n > 0 ? [contar(n, singular, plural)] : []));
	const titulo = p.l.quantos
		? `${comMaiuscula(periodo.rotulo)}, ${enumerar(contagem)}:`
		: `${tipo ? 'Pontos facultativos' : 'Feriados'} ${periodo.rotulo}:`;
	return { texto: [lista(titulo, linhas(p, datas), 20), ...notas].join('\n'), atalhos };
}

/** As datas do feriado citado: as do ano pedido, ou as mais perto de hoje. */
function datasPedidas(p: Pedido, citado: string): Data[] {
	const { periodo, passado } = p.l;
	if (!periodo || ehUmDia(periodo)) return vezDoNome(citado, hojeEm(p), passado);
	const de = diaEmTexto(numeroDoDia(periodo.de));
	const ate = diaEmTexto(numeroDoDia(periodo.ate) - 1);
	const anos = [...new Set([anoDe(de), anoDe(ate)])];
	const todas = anos.flatMap((a) => datasDoNome(citado, a));
	const dentro = todas.filter((d) => d.dia >= de && d.dia <= ate);
	if (dentro.length > 0) return dentro;
	// "Carnaval em maio de 2027?": a resposta é a data dele naquele ano.
	return anos.length === 1 ? todas : vezDoNome(citado, hojeEm(p), passado);
}

/** "Quando é o Natal?": a data, e o encontro que tem esse nome. */
async function pelosNomes(p: Pedido, citados: readonly string[]): Promise<Parte> {
	const pedidas = citados.map((c) => datasPedidas(p, c)).filter((d) => d.length > 0);
	if (pedidas.length === 0) return { texto: FORA_DO_APP };
	const texto = pedidas.map((datas) =>
		[...new Set(datas.map((d) => d.texto))]
			.map((t, i) => {
				const dias = datas.filter((d) => d.texto === t).map((d) => d.dia);
				const falta = i === 0 && pedidas.length === 1 ? faltam(p, dias[0]!) : '';
				return `${t}: ${enumerar(dias.map((d) => quandoCai(p, d)))}.${falta}`;
			})
			.join('\n')
	);
	const partes: Parte = {
		texto: texto.join('\n'),
		atalhos: verNoCalendario(p, pedidas[0]![0]!.dia)
	};
	if (p.l.periodo || p.l.passado || !podeVerEncontros(p)) return partes;
	const proximos = await encontros(p, 'proximos');
	const comONome = citados.flatMap((c) => comPalavras(proximos, palavrasDe(c)).slice(0, 1));
	return {
		texto: [
			partes.texto,
			...comONome.map((e) => `${p.escrito(e.titulo)}: ${quando(e.inicio, p.agora)}.`)
		].join('\n'),
		atalhos: [...partes.atalhos!, ...comONome.map((e) => abrir(p, e))]
	};
}
